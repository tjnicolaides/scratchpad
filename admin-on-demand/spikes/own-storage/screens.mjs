// HTML for the three screens people use: the editing form, review, and undo.
// No model is involved in producing any of them.

const LOW_CONFIDENCE = 0.8;
const MIN_GROUP = 3;

export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );
const show = (v) =>
  esc(
    v === null || v === undefined
      ? '(empty)'
      : Array.isArray(v)
        ? v.join(', ') || '(none)'
        : typeof v === 'object'
          ? JSON.stringify(v)
          : v,
  );
const isEmpty = (v) =>
  v === null || v === undefined || (Array.isArray(v) && v.length === 0);
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const label = (name) =>
  name.charAt(0).toUpperCase() + name.slice(1).replace(/_/g, ' ');
const nameOf = (cur, c) => cur?.title ?? cur?.name ?? `#${c.item}`;
const SOURCE_FIELDS = ['description', 'body'];
const sourceField = (cur) => SOURCE_FIELDS.find((f) => cur?.[f]);
const diffable = (a, b) =>
  typeof a === 'string' &&
  typeof b === 'string' &&
  Math.max(a.length, b.length) > 40;

function wordDiff(a, b) {
  const x = a.split(/(\s+)/);
  const y = b.split(/(\s+)/);
  const lcs = Array.from(
    { length: x.length + 1 },
    () => new Int32Array(y.length + 1),
  );
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--)
      lcs[i][j] =
        x[i] === y[j]
          ? lcs[i + 1][j + 1] + 1
          : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  let out = '';
  let i = 0;
  let j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) {
      out += esc(x[i++]);
      j++;
    } else if (
      i < x.length &&
      (j === y.length || lcs[i + 1][j] >= lcs[i][j + 1])
    )
      out += `<del>${esc(x[i++])}</del>`;
    else out += `<ins>${esc(y[j++])}</ins>`;
  }
  return out;
}
const TYPE_WORDS = {
  'text[]': 'a list of names or words',
  text: 'text',
  int: 'a number',
  date: 'a date',
  boolean: 'yes or no',
  jsonb: 'structured data',
};

const STYLE = `<style>
body{font:14px system-ui;margin:0;color:#222}main{padding:20px 24px;max-width:1100px}
nav{background:#222;color:#ddd;padding:10px 24px;display:flex;gap:18px}nav a{color:#fff;text-decoration:none}nav .me{margin-left:auto;color:#aaa}
table{border-collapse:collapse;width:100%;margin:6px 0 14px}td,th{border-bottom:1px solid #e3e3e3;padding:6px;text-align:left;vertical-align:top}
.flag{background:#fff6e8}.tag{display:inline-block;background:#e8920c;color:#fff;border-radius:3px;padding:1px 6px;margin:0 4px 2px 0;font-size:12px}
.muted{color:#666}.src{color:#555;max-width:360px}.banner{border:2px solid #222;padding:10px 12px;margin:0 0 14px}
.err{border:2px solid #c22;background:#fdeeee;padding:10px 12px;margin:0 0 14px}.ok{border:2px solid #2a7;background:#eefaf3;padding:10px 12px;margin:0 0 14px}
.group{border:1px solid #ddd;border-radius:6px;padding:10px 12px;margin:0 0 10px}.group details{margin-top:6px}
button{font:inherit;padding:6px 14px;border-radius:5px;border:1px solid #444;background:#222;color:#fff;cursor:pointer}button.secondary{background:#fff;color:#222}
label.f{display:block;font-weight:600;margin:14px 0 4px}input[type=text],input[type=date],input[type=number],textarea{font:inherit;width:100%;max-width:640px;padding:6px;border:1px solid #bbb;border-radius:4px}
.hint{color:#666;font-size:12px;margin-top:2px}.side{background:#f6f6f6;border-radius:6px;padding:10px 12px}.cols{display:grid;grid-template-columns:1fr 320px;gap:24px}
.fieldpreview{border:1px dashed #aaa;border-radius:6px;padding:8px 10px;max-width:420px;margin-top:6px;background:#fafafa}
del{background:#fdd;color:#922}ins{background:#d6f5df;text-decoration:none;font-weight:600}
nav a.saved{background:#3a3a3a;border-radius:4px;padding:0 8px}
.screenhead{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap}.screenhead h2{margin:0 0 10px}.kept{color:#2a7;font-weight:600}
.card{background:#fff;border:1px solid #ccc;border-radius:6px;padding:6px 8px;margin:0 0 6px;cursor:grab;font-size:13px}.card.dirty{border-color:#e8920c;box-shadow:0 0 0 2px #fde3b8}
.card .sub{color:#666;font-size:12px}.drop{background:#f4f4f4;border-radius:6px;padding:6px;min-height:60px}.drop.over{background:#e6f0ff}
.board{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(200px,1fr);gap:10px}.board h4{margin:0 0 6px;text-transform:capitalize}
.cal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}.cal .day{min-height:90px}.cal .num{font-size:12px;color:#888}.cal .dow{font-size:12px;color:#888;text-align:center}
.calwrap{display:grid;grid-template-columns:1fr 220px;gap:12px}.calbar{display:flex;gap:10px;align-items:center;margin-bottom:8px}
.triage{max-width:640px}.triage .entry{border:1px solid #ccc;border-radius:8px;padding:14px 16px;margin:8px 0}.triage .entry:focus{outline:2px solid #4a7dff}
.chip{display:inline-block;border:1px solid #999;border-radius:14px;padding:4px 10px;margin:4px 6px 4px 0;cursor:pointer;user-select:none}.chip.on{background:#222;color:#fff;border-color:#222}.chip .k{color:#999;font-size:11px;margin-right:4px}.chip.sug{border-style:dashed}
.savebar{position:sticky;bottom:0;background:#fff;border-top:1px solid #ddd;padding:10px 0;margin-top:12px;display:flex;gap:10px;align-items:center}
td.dirty input{border-color:#e8920c;background:#fffaf0}
</style>`;

const GROUP_SCRIPT = `<script>
document.querySelectorAll('.gbox').forEach(g=>{
  const kids=[...document.querySelectorAll('.g-'+g.dataset.g)];
  g.addEventListener('change',()=>kids.forEach(k=>k.checked=g.checked));
  kids.forEach(k=>k.addEventListener('change',()=>{const n=kids.filter(x=>x.checked).length;g.checked=n===kids.length;g.indeterminate=n>0&&n<kids.length;}));
});
</script>`;

export function layout(s, title, body) {
  return `<!doctype html><meta charset=utf-8><title>${esc(title)}</title>${STYLE}
<nav><a href="/">Waiting for review</a>${(s.collections ?? []).map((c) => `<a href="/entries/${esc(c)}">${esc(label(c))}</a>`).join('')}${(s.screens ?? []).map((sc) => `<a class=saved href="/s/${esc(sc.id)}">${esc(sc.title)}</a>`).join('')}<span class=me>Signed in as ${esc(s.creds.user)}</span></nav>
<main>${body}</main>`;
}

// ---- screens composed by the agent (drawn by view.js) ----

export function screenPage(s, sc, { rows, columns }) {
  const data = JSON.stringify({
    id: sc.id,
    title: sc.title,
    spec: sc.spec,
    rows,
    columns,
    csrf: s.csrf,
  }).replace(/</g, '\\u003c');
  return layout(
    s,
    sc.title,
    `<div class=screenhead><h2>${esc(sc.title)}</h2>
<span class=muted>Made by ${esc(sc.created_by)} for this task. Edits here are saved as one changeset by you.</span>
${sc.saved ? '<span class=kept>In your menu</span>' : `<form method=post action="/s/${esc(sc.id)}/keep"><input type=hidden name=csrf value="${s.csrf}"><button class=secondary>Keep in menu</button></form>`}</div>
<div id=view></div><script type=application/json id=view-data>${data}</script>
<script src=/view.js></script>`,
  );
}

// ---- inbox ----

export function inbox(s, waiting) {
  const rows = waiting
    .map(
      (
        w,
      ) => `<tr><td><a href="/review/${esc(w.id)}">${esc(w.title)}</a></td><td>${esc(w.proposed_by)}</td>
<td>${w.n}</td><td>${new Date(w.created_at).toLocaleString()}</td></tr>`,
    )
    .join('');
  return layout(
    s,
    'Waiting for review',
    `<h2>Waiting for review</h2>${
      waiting.length
        ? `<table><tr><th>Changeset</th><th>Proposed by</th><th>Changes</th><th>Proposed</th></tr>${rows}</table>`
        : '<p class=muted>Nothing is waiting.</p>'
    }`,
  );
}

// ---- review ----

function changedSince(c, cur) {
  if (!c.base || !cur) return false;
  return Object.entries(c.base).some(([k, v]) => !same(cur[k], v));
}

function flags(c, cur, isRevert) {
  const out = [];
  if (c.kind === 'add_field' || c.kind === 'insert') return out;
  if (c.kind === 'drop_field')
    return isRevert ? (c.note ? [c.note] : []) : ['deletes data'];
  if (!cur) return ['already gone'];
  if (changedSince(c, cur) && !(isRevert && c.note))
    out.push('changed since proposed');
  if (
    !isRevert &&
    c.kind === 'update' &&
    Object.entries(c.base ?? {}).some(
      ([k, v]) => !isEmpty(v) && !diffable(v, c.patch[k]),
    )
  )
    out.push('overwrites a value');
  if (c.confidence !== null && c.confidence < LOW_CONFIDENCE)
    out.push('agent says unsure');
  if (c.note) out.push(c.note);
  const src = sourceField(cur);
  if (c.kind === 'update' && src && !(src in c.patch)) {
    const words = Object.values(c.patch)
      .flat()
      .filter((v) => typeof v === 'string');
    if (words.some((w) => !cur[src].includes(w)))
      out.push('not found in source text');
  }
  return out;
}

function schemaRow(c, open, checked = open, tags = []) {
  const f = c.patch.field;
  const text =
    c.kind === 'add_field'
      ? `Add a <b>${esc(label(f))}</b> field to ${esc(label(c.collection))}. It holds ${esc(TYPE_WORDS[c.patch.type] ?? c.patch.type)}.
<div class=fieldpreview><span class=muted>How it will look on the ${esc(c.collection)} form:</span><label class=f>${esc(label(f))}</label><input type=text disabled placeholder="${c.patch.type === 'text[]' ? 'Name, Name' : ''}"></div>`
      : `Remove the <b>${esc(label(f))}</b> field from ${esc(label(c.collection))}, with every value stored in it.`;
  return `<tr class="${tags.length ? 'flag' : ''}"><td><input type=checkbox name=c value=${c.id} ${checked ? 'checked' : ''} ${open ? '' : 'disabled'}></td><td>${text}</td>
<td>${tags.map((x) => `<span class=tag>${esc(x)}</span>`).join('')}</td><td>${esc(c.result ?? '')}</td></tr>`;
}

function changeRow({ c, cur, f }, open, cls = '') {
  const keys = Object.keys(c.patch);
  const what =
    c.kind === 'insert'
      ? `New in ${esc(c.collection)}`
      : c.kind === 'delete'
        ? `Delete <b>${esc(nameOf(cur, c))}</b>`
        : `<a href="/entries/${esc(c.collection)}/${esc(c.item)}">${esc(nameOf(cur, c))}</a>`;
  const prefix = (k) => (keys.length > 1 ? esc(label(k)) + ': ' : '');
  const diffed = (k) => c.kind === 'update' && diffable(cur?.[k], c.patch[k]);
  const from =
    c.kind === 'update'
      ? keys
          .filter((k) => !diffed(k))
          .map((k) => `${prefix(k)}${show(cur?.[k])}`)
          .join('<br>')
      : '';
  const to =
    c.kind === 'delete'
      ? ''
      : keys
          .map((k) =>
            diffed(k)
              ? `${prefix(k)}${wordDiff(cur[k], c.patch[k])}`
              : `${prefix(k)}<b>${show(c.patch[k])}</b>`,
          )
          .join('<br>');
  const src = sourceField(cur);
  const source = src && !(src in c.patch) ? cur[src] : '';
  return `<tr class="${f.length ? 'flag' : ''}"><td><input type=checkbox name=c value=${c.id} class="${cls}" ${!f.length && open ? 'checked' : ''} ${open ? '' : 'disabled'}></td>
<td>${what}</td><td class=src>${esc(source)}</td><td>${from}</td><td>${to}</td>
<td>${f.map((x) => `<span class=tag>${esc(x)}</span>`).join('')}</td><td>${esc(c.result ?? '')}</td></tr>`;
}

const HEAD =
  '<tr><th></th><th>Entry</th><th>Source text</th><th>Now</th><th>Proposed</th><th>Checks</th><th>Result</th></tr>';

export function analyse(cs, changes, current) {
  const isRevert = Boolean(cs.reverts);
  return changes.map((c) => {
    const cur = current.get(`${c.collection}/${c.item}`);
    return { c, cur, f: flags(c, cur, isRevert) };
  });
}

export function review(s, cs, rows, { error, retryIds, quick, original }) {
  const open = cs.status === 'in_review';
  const schema = rows.filter((r) => r.c.kind.endsWith('_field'));
  const entries = rows.filter((r) => !r.c.kind.endsWith('_field'));
  const flagged = entries.filter((r) => r.f.length);
  const routine = entries.filter((r) => !r.f.length);

  if (quick && open) return quickUndo(s, cs, rows, original, error);

  const groups = Object.entries(
    Object.groupBy(routine, (r) => (r.c.kind === 'update' && r.c.rule) || ''),
  );
  const grouped = groups.filter(([rule, g]) => rule && g.length >= MIN_GROUP);
  const ungrouped = groups
    .filter(([rule, g]) => !(rule && g.length >= MIN_GROUP))
    .flatMap(([, g]) => g);
  const created = ungrouped.filter((r) => r.c.kind === 'insert');
  const loose = ungrouped.filter((r) => r.c.kind !== 'insert');

  const kinds = Object.entries(
    Object.groupBy(
      rows.map((r) => r.c),
      (c) => `${c.kind.replace('_', ' ')} (${c.collection})`,
    ),
  )
    .map(([k, v]) => `${v.length} ${k}`)
    .join(', ');

  const conflictBox = error
    ? `<div class=err><b>Nothing was applied.</b> ${esc(error.message)}
${error.items?.length ? `<br>Changed while you were reviewing: ${esc(error.items.join(', '))}. Those rows are now flagged and unchecked below.` : ''}
${retryIds?.length ? `<form method=post action="/review/${esc(cs.id)}/apply" style="margin-top:8px"><input type=hidden name=csrf value="${s.csrf}">${retryIds.map((id) => `<input type=hidden name=c value=${id}>`).join('')}<button>Apply the other ${retryIds.length}</button></form>` : ''}</div>`
    : '';

  return layout(
    s,
    `Review: ${cs.title}`,
    `<div class=banner><b>${open ? 'Approval' : label(cs.status)}</b>: ${esc(cs.title)}. ${rows.length} changes: ${esc(kinds)}.
${open ? 'The changes you leave checked apply together, or not at all.' : `Decided by ${esc(cs.decided_by)}.`}</div>
${conflictBox}
<p>Proposed by <b>${esc(cs.proposed_by)}</b>, which says it acts for ${esc(cs.acting_for)}.<br>
<span class=muted>Its stated purpose:</span> <q>${esc(cs.rationale)}</q></p>
<form method=post action="/review/${esc(cs.id)}/apply"><input type=hidden name=csrf value="${s.csrf}">
${schema.length ? `<h3>Schema</h3><table>${schema.map((r) => schemaRow(r.c, open, open && !r.f.length, r.f)).join('')}</table>` : ''}
${flagged.length ? `<h3>Check these first (${flagged.length})</h3><p class=muted>Flagged changes start unchecked.</p><table>${HEAD}${flagged.map((r) => changeRow(r, open)).join('')}</table>` : ''}
${grouped.length ? `<h3>Routine changes, grouped by the agent's stated rule</h3>` : ''}
${grouped
  .map(([rule, g], i) => {
    const ex = g.slice(0, 2);
    return `<div class=group><label><input type=checkbox class=gbox data-g=${i} ${open ? 'checked' : 'disabled'}> <b>${esc(rule)}</b>: ${g.length} changes, none flagged</label>
<table>${HEAD}${ex.map((r) => changeRow(r, false).replace(/<input[^>]*>/, '')).join('')}</table>
<details><summary>Show all ${g.length}, or leave some out</summary><table>${HEAD}${g.map((r) => changeRow(r, open, `g-${i}`)).join('')}</table></details></div>`;
  })
  .join('')}
${created.length ? `<h3>New entries (${created.length})</h3><table>${HEAD}${created.map((r) => changeRow(r, open)).join('')}</table>` : ''}
${loose.length ? `<h3>Other changes (${loose.length})</h3><table>${HEAD}${loose.map((r) => changeRow(r, open)).join('')}</table>` : ''}
${open ? `<p><button>Apply checked changes</button> <button class=secondary formaction="/review/${esc(cs.id)}/reject">Reject all</button></p>` : ''}
</form>
${cs.status === 'applied' ? `<form method=post action="/review/${esc(cs.id)}/revert"><input type=hidden name=csrf value="${s.csrf}"><button class=secondary>Undo this changeset</button></form>` : ''}
${GROUP_SCRIPT}`,
  );
}

function quickUndo(s, cs, rows, original, error) {
  const needs = rows.filter((r) => r.f.length);
  const rest = rows.filter((r) => !r.f.length);
  const needsSchema = needs.filter((r) => r.c.kind.endsWith('_field'));
  const needsEntries = needs.filter((r) => !r.c.kind.endsWith('_field'));
  return layout(
    s,
    `Undo: ${original.title}`,
    `<h2>Undo "${esc(original.title)}"</h2>
${error ? `<div class=err><b>Nothing was undone.</b> ${esc(error.message)}</div>` : ''}
<p>You approved this on ${new Date(original.decided_at).toLocaleString()}. Undoing it reverses ${rest.length} change${rest.length === 1 ? '' : 's'}.
${needs.length ? `The ${needs.length === 1 ? 'one' : needs.length} below ${needs.length === 1 ? 'touches' : 'touch'} later work, so ${needs.length === 1 ? 'it is' : 'they are'} left alone unless you check ${needs.length === 1 ? 'it' : 'them'}.` : ''}</p>
<form method=post action="/review/${esc(cs.id)}/apply?quick=1"><input type=hidden name=csrf value="${s.csrf}">
${rest.map((r) => `<input type=hidden name=c value=${r.c.id}>`).join('')}
${needsSchema.length ? `<table>${needsSchema.map((r) => schemaRow(r.c, true, false, r.f)).join('')}</table>` : ''}
${needsEntries.length ? `<table>${HEAD}${needsEntries.map((r) => changeRow(r, true)).join('')}</table>` : ''}
<p><button>Undo ${rest.length} change${rest.length === 1 ? '' : 's'}</button> <a href="/review/${esc(cs.id)}">Review every change instead</a></p>
</form>`,
  );
}

// ---- entries ----

export function entryList(s, coll, columns, rows) {
  const cols = columns
    .filter((c) => !['rev', ...SOURCE_FIELDS].includes(c.column_name))
    .slice(0, 6);
  return layout(
    s,
    label(coll),
    `<h2>${esc(label(coll))}</h2><table><tr>${cols.map((c) => `<th>${esc(label(c.column_name))}</th>`).join('')}</tr>
${rows
  .map(
    (r) =>
      `<tr>${cols.map((c, i) => `<td>${i === 1 ? `<a href="/entries/${esc(coll)}/${r.id}">${show(r[c.column_name])}</a>` : show(r[c.column_name])}</td>`).join('')}</tr>`,
  )
  .join('')}</table>`,
  );
}

function input(col, value) {
  const n = esc(col.column_name);
  if (col.udt_name === '_text')
    return `<input type=text name="${n}" value="${esc((value ?? []).join(', '))}"><div class=hint>Separate with commas.</div>`;
  if (col.data_type === 'date')
    return `<input type=date name="${n}" value="${esc(value ?? '')}">`;
  if (col.data_type === 'integer')
    return `<input type=number name="${n}" value="${esc(value ?? '')}">`;
  if (col.data_type === 'boolean')
    return `<input type=checkbox name="${n}" ${value ? 'checked' : ''}>`;
  if (SOURCE_FIELDS.includes(col.column_name))
    return `<textarea name="${n}" rows=5>${esc(value ?? '')}</textarea>`;
  return `<input type=text name="${n}" value="${esc(value ?? '')}">`;
}

export function parseField(col, raw) {
  if (col.udt_name === '_text') {
    const list = (raw ?? '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    return list.length ? list : null;
  }
  if (col.data_type === 'boolean') return raw === 'on';
  if (raw === undefined || raw === '')
    return col.data_type === 'text' ? (raw ?? '') : null;
  if (col.data_type === 'integer') return Number(raw);
  return raw;
}

export function editable(columns) {
  return columns.filter((c) => !['id', 'rev'].includes(c.column_name));
}

export function entryForm(
  s,
  coll,
  columns,
  row,
  { saved, conflict, mine, history, pending },
) {
  const values = mine ?? row;
  const conflictNote = conflict
    ? `<div class=err><b>Not saved.</b> Someone else changed ${Object.keys(
        conflict,
      )
        .map((k) => `<b>${esc(label(k))}</b> to "${show(conflict[k].current)}"`)
        .join(
          ' and ',
        )} while you were editing. Your version is still in the form.
<br><button form=f name=force value=1>Save mine anyway</button> <a href="/entries/${esc(coll)}/${row.id}">Discard mine and reload</a></div>`
    : '';
  return layout(
    s,
    nameOf(row, {}),
    `<p><a href="/entries/${esc(coll)}">${esc(label(coll))}</a></p><h2>${esc(nameOf(row, {}))}</h2>
${saved ? '<div class=ok>Saved.</div>' : ''}${conflictNote}
<div class=cols><form id=f method=post><input type=hidden name=csrf value="${s.csrf}">
<input type=hidden name=seen value="${esc(JSON.stringify(row))}">
${editable(columns)
  .map(
    (c) =>
      `<label class=f>${esc(label(c.column_name))}</label>${input(c, values[c.column_name])}`,
  )
  .join('')}
<p><button>Save</button></p></form>
<div class=side>${
      pending.length
        ? `<p><b>Waiting for review</b></p>${pending
            .map(
              (p) =>
                `<p><a href="/review/${esc(p.changeset)}">${esc(p.title)}</a><br><span class=muted>${esc(p.proposed_by)} proposes ${esc(Object.keys(p.patch).map(label).join(', '))}</span></p>`,
            )
            .join('')}`
        : ''
    }<p><b>History</b></p>${
      history.length
        ? history
            .map(
              (h) =>
                `<p>${Object.keys(h.patch)
                  .map((k) =>
                    diffable(h.base?.[k], h.patch[k])
                      ? `${esc(label(k))}: ${wordDiff(h.base[k], h.patch[k])}`
                      : `${esc(label(k))}: ${show(h.base?.[k])} → <b>${show(h.patch[k])}</b>`,
                  )
                  .join(
                    '<br>',
                  )}<br><span class=muted>${h.proposed_by === h.decided_by ? `edited by ${esc(h.decided_by)}` : `proposed by ${esc(h.proposed_by)}, approved by ${esc(h.decided_by)}`}, ${new Date(h.decided_at).toLocaleString()}</span> <a href="/review/${esc(h.changeset)}">changeset</a></p>`,
            )
            .join('')
        : '<p class=muted>No changes yet.</p>'
    }</div></div>`,
  );
}
