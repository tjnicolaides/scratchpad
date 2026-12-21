// The shop's public site, read live from the content schema as the read-only
// `site` role. An applied changeset shows up on the next page load.
import http from 'node:http';
import { connect, CREDS } from './db.mjs';
import { esc } from './screens.mjs';

const PORT = Number(process.env.SITE_PORT ?? 8790);
const PUBLISHED = `status = 'published'`;
const LIVE_POST = `${PUBLISHED} and (published_on is null or published_on <= current_date)`;

const paras = (s) =>
  String(s ?? '')
    .split(/\n\s*\n/)
    .filter(Boolean)
    .map((p) => `<p>${esc(p)}</p>`)
    .join('');
const firstSentence = (s) => /^.*?[.!?](\s|$)/.exec(s ?? '')?.[0] ?? s ?? '';
const date = (d) =>
  d
    ? new Date(d).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '';
const price = (p) => (p == null ? '' : `$${p}`);
const tags = (t) =>
  (t ?? [])
    .map(
      (x) =>
        `<a class="tag" href="/journal?tag=${encodeURIComponent(x)}">${esc(x)}</a>`,
    )
    .join(' ');

const postCard = (p) => `<article class="card">
  <p class="meta">${esc(date(p.published_on))}${p.author ? ` · ${esc(p.author)}` : ''}</p>
  <h3><a href="/journal/${esc(p.slug)}">${esc(p.title)}</a></h3>
  <p>${esc(p.excerpt ?? firstSentence(p.body))}</p>
  ${tags(p.tags)}
</article>`;

const productCard = (p) => `<article class="card product">
  <h3><a href="/gear/${esc(p.slug)}">${esc(p.name)}</a></h3>
  <p class="price">${price(p.price)}${p.in_stock ? '' : ' <span class="out">Out of stock</span>'}</p>
  <p>${esc(firstSentence(p.description))}</p>
</article>`;

function layout(title, nav, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Northwind Outfitters</title>
<style>
  :root { --ink: #1d2a24; --muted: #5d6b64; --line: #d9ded8; --accent: #2f6b4f; --bg: #f7f6f1; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 17px/1.6 Georgia, 'Iowan Old Style', serif; color: var(--ink); background: var(--bg); }
  a { color: var(--accent); }
  header, main, footer { max-width: 60rem; margin: 0 auto; padding: 0 1.25rem; }
  header { display: flex; align-items: baseline; gap: 1.5rem; flex-wrap: wrap; padding-top: 1.25rem; padding-bottom: 1rem; border-bottom: 1px solid var(--line); }
  header .brand { font: 700 1.25rem system-ui, sans-serif; color: var(--ink); text-decoration: none; margin-right: auto; }
  header nav a { font: 500 .95rem system-ui, sans-serif; margin-left: 1rem; text-decoration: none; }
  h1, h2, h3 { font-family: system-ui, sans-serif; line-height: 1.25; }
  h1 { font-size: 2rem; margin: 2rem 0 .5rem; }
  h3 { margin: .25rem 0; font-size: 1.1rem; }
  h3 a { color: var(--ink); text-decoration: none; }
  .hero { padding: 2.5rem 0 1rem; }
  .hero p { font-size: 1.2rem; color: var(--muted); max-width: 36rem; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr)); gap: 1rem; }
  .card { background: #fff; border: 1px solid var(--line); border-radius: 8px; padding: 1rem 1.1rem; }
  .card p { margin: .4rem 0; }
  .meta { font: .85rem system-ui, sans-serif; color: var(--muted); }
  .price { font: 600 1rem system-ui, sans-serif; }
  .out { font-weight: 500; color: #9a3b2b; margin-left: .5rem; }
  .tag { font: .8rem system-ui, sans-serif; background: #e6ece6; border-radius: 999px; padding: .1rem .55rem; text-decoration: none; color: var(--ink); }
  .prose { max-width: 38rem; }
  footer { margin-top: 3rem; padding-top: 1rem; padding-bottom: 2rem; border-top: 1px solid var(--line); font: .9rem system-ui, sans-serif; color: var(--muted); }
  footer a { margin-right: 1rem; }
</style></head><body>
<header><a class="brand" href="/">Northwind Outfitters</a>
<nav><a href="/gear">Gear</a><a href="/journal">Journal</a><a href="/about">About</a></nav></header>
<main>${body}</main>
<footer>${nav.map((p) => `<a href="/${esc(p.slug)}">${esc(p.title)}</a>`).join('')}</footer>
</body></html>`;
}

const notFound = () => ({
  status: 404,
  title: 'Not found',
  body: '<h1>Not found</h1><p><a href="/">Back to the shop</a></p>',
});

async function render(db, path, query) {
  const all = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args) => (await all(sql, args))[0];

  if (path === '/') {
    const posts = await all(
      `select * from content.posts where ${LIVE_POST} order by published_on desc nulls last limit 3`,
    );
    const gear = await all(
      `select * from content.products where ${PUBLISHED} and in_stock order by id limit 3`,
    );
    return {
      title: 'Home',
      body: `<section class="hero"><h1>Gear, repairs and advice for the hills</h1>
<p>Two shops, a repair bench and a crew who walk the trails they talk about.</p></section>
<h2>From the journal</h2><div class="grid">${posts.map(postCard).join('')}</div>
<h2>In the shop</h2><div class="grid">${gear.map(productCard).join('')}</div>
<p><a href="/gear">All gear</a> · <a href="/journal">All posts</a></p>`,
    };
  }

  if (path === '/journal') {
    const tag = query.get('tag');
    const posts = await all(
      `select * from content.posts where ${LIVE_POST} and ($1::text is null or $1 = any(tags)) order by published_on desc nulls last`,
      [tag],
    );
    return {
      title: 'Journal',
      body: `<h1>Journal${tag ? `: ${esc(tag)}` : ''}</h1>${tag ? '<p><a href="/journal">All posts</a></p>' : ''}
<div class="grid">${posts.map(postCard).join('') || '<p>Nothing here yet.</p>'}</div>`,
    };
  }

  if (path === '/gear') {
    const gear = await all(
      `select * from content.products where ${PUBLISHED} order by category nulls last, name`,
    );
    const groups = Map.groupBy(gear, (p) => p.category ?? 'Other');
    return {
      title: 'Gear',
      body: `<h1>Gear</h1>${[...groups]
        .map(
          ([cat, ps]) =>
            `<h2>${esc(cat)}</h2><div class="grid">${ps.map(productCard).join('')}</div>`,
        )
        .join('')}`,
    };
  }

  let m = /^\/journal\/([a-z0-9-]+)$/.exec(path);
  if (m) {
    const p = await one(
      `select * from content.posts where ${LIVE_POST} and slug = $1`,
      [m[1]],
    );
    if (!p) return notFound();
    return {
      title: p.title,
      body: `<article class="prose"><h1>${esc(p.title)}</h1>
<p class="meta">${esc(date(p.published_on))}${p.author ? ` · ${esc(p.author)}` : ''}</p>
${paras(p.body)}<p>${tags(p.tags)}</p></article>`,
    };
  }

  m = /^\/gear\/([a-z0-9-]+)$/.exec(path);
  if (m) {
    const p = await one(
      `select * from content.products where ${PUBLISHED} and slug = $1`,
      [m[1]],
    );
    if (!p) return notFound();
    return {
      title: p.name,
      body: `<article class="prose"><p class="meta"><a href="/gear">Gear</a>${p.category ? ` · ${esc(p.category)}` : ''}</p>
<h1>${esc(p.name)}</h1><p class="price">${price(p.price)}${p.in_stock ? '' : ' <span class="out">Out of stock</span>'}</p>
${paras(p.description)}</article>`,
    };
  }

  m = /^\/([a-z0-9-]+)$/.exec(path);
  if (m) {
    const p = await one(
      `select * from content.pages where ${PUBLISHED} and slug = $1`,
      [m[1]],
    );
    if (!p) return notFound();
    return {
      title: p.title,
      body: `<article class="prose"><h1>${esc(p.title)}</h1>${paras(p.body)}</article>`,
    };
  }

  return notFound();
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const db = await connect(CREDS.site);
    try {
      const page = await render(db, url.pathname, url.searchParams);
      const nav = (
        await db.query(
          `select title, slug from content.pages where ${PUBLISHED} order by id`,
        )
      ).rows;
      res.writeHead(page.status ?? 200, {
        'content-type': 'text/html; charset=utf-8',
      });
      res.end(layout(page.title, nav, page.body));
    } catch (e) {
      console.error(e);
      res.writeHead(500, { 'content-type': 'text/plain' });
      res.end('error');
    } finally {
      await db.end();
    }
  })
  .listen(PORT, () => console.log(`site on http://localhost:${PORT}`));
