// Draws a screen spec. Runs in the browser (/view.js) and inside the chat
// (inlined into app.html); `io.save` is the only difference between them.
(function () {
  const esc = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (c) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[c],
    );
  const text = (v) =>
    v === null || v === undefined
      ? ''
      : Array.isArray(v)
        ? v.join(', ')
        : String(v);
  const clip = (s, n = 90) => (s.length > n ? s.slice(0, n) + '…' : s);
  const same = (a, b) =>
    JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const MONTHS =
    'January February March April May June July August September October November December'.split(
      ' ',
    );

  function renderView(root, data, io) {
    const { spec } = data;
    const v = spec.view;
    let rows = data.rows;
    const pending = new Map();
    let message = '';
    let month =
      v.month ??
      rows.find((r) => r[v.field])?.[v.field]?.slice(0, 7) ??
      new Date().toISOString().slice(0, 7);
    const firstEmpty = rows.findIndex((r) => !text(r[v.field]));
    let index = v.type === 'triage' && firstEmpty > 0 ? firstEmpty : 0;
    const choices = new Map();

    const col = (f) => data.columns.find((c) => c.column_name === f);
    const key = (r, f) => `${r.id}|${f}`;
    const valueOf = (r, f) =>
      pending.has(key(r, f)) ? pending.get(key(r, f)).to : r[f];
    const isDirty = (r, f) => pending.has(key(r, f));
    const row = (id) => rows.find((r) => String(r.id) === String(id));

    function set(r, f, to) {
      if (same(r[f], to)) pending.delete(key(r, f));
      else
        pending.set(key(r, f), {
          item: String(r.id),
          field: f,
          from: r[f] ?? null,
          to,
        });
    }

    function parse(f, raw) {
      const c = col(f);
      if (c.udt_name === '_text') {
        const list = raw
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean);
        return list.length ? list : null;
      }
      if (raw === '') return c.data_type === 'text' ? '' : null;
      if (c.data_type === 'integer') return Number(raw);
      return raw;
    }

    const card = (r, f) =>
      `<div class="card ${isDirty(r, f) ? 'dirty' : ''}" draggable="true" data-id="${esc(r.id)}"><b>${esc(r[spec.label])}</b>${(
        spec.show ?? []
      )
        .filter((x) => x !== f)
        .map((x) => `<div class=sub>${esc(clip(text(valueOf(r, x))))}</div>`)
        .join('')}</div>`;

    const views = {
      table() {
        const cols = v.columns ?? [spec.label, ...(spec.show ?? [])];
        const editable = new Set(v.editable ?? []);
        return `<table><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>${rows
          .map(
            (r) =>
              `<tr>${cols
                .map((c) =>
                  editable.has(c)
                    ? `<td class="${isDirty(r, c) ? 'dirty' : ''}"><input data-id="${esc(r.id)}" data-f="${esc(c)}" ${col(c).data_type === 'date' ? 'type=date' : ''} value="${esc(text(valueOf(r, c)))}"></td>`
                    : `<td>${esc(clip(text(r[c]), 140))}</td>`,
                )
                .join('')}</tr>`,
          )
          .join('')}</table>`;
      },

      board() {
        const known = v.columns.map((c) => JSON.stringify(c));
        const other = rows.filter(
          (r) => !known.includes(JSON.stringify(valueOf(r, v.field) ?? null)),
        );
        const column = (title, value, items) =>
          `<div><h4>${esc(title)} <span class=muted>${items.length}</span></h4><div class=drop data-to="${esc(JSON.stringify(value))}">${items.map((r) => card(r, v.field)).join('')}</div></div>`;
        return `<div class=board>${v.columns
          .map((c) =>
            column(
              text(c),
              c,
              rows.filter((r) => same(valueOf(r, v.field), c)),
            ),
          )
          .join(
            '',
          )}${other.length ? `<div><h4>Other</h4><div class=drop>${other.map((r) => card(r, v.field)).join('')}</div></div>` : ''}</div>`;
      },

      calendar() {
        const [y, m] = month.split('-').map(Number);
        const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
        const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
        const date = (d) => `${month}-${String(d).padStart(2, '0')}`;
        const on = (d) => rows.filter((r) => valueOf(r, v.field) === d);
        const unscheduled = rows.filter((r) => !valueOf(r, v.field));
        const elsewhere = rows.filter(
          (r) => valueOf(r, v.field) && !valueOf(r, v.field).startsWith(month),
        );
        const cells = [
          ...'Mon Tue Wed Thu Fri Sat Sun'
            .split(' ')
            .map((d) => `<div class=dow>${d}</div>`),
          ...Array.from({ length: lead }, () => '<div></div>'),
          ...Array.from({ length: days }, (_, i) => {
            const d = date(i + 1);
            return `<div class="drop day" data-to="${esc(JSON.stringify(d))}"><div class=num>${i + 1}</div>${on(
              d,
            )
              .map((r) => card(r, v.field))
              .join('')}</div>`;
          }),
        ];
        return `<div class=calbar><button class=secondary data-act=prev>‹</button><b>${MONTHS[m - 1]} ${y}</b><button class=secondary data-act=next>›</button></div>
<div class=calwrap><div class=cal>${cells.join('')}</div><div>
<h4>Not scheduled</h4><div class=drop data-to="null">${unscheduled.map((r) => card(r, v.field)).join('')}</div>
${elsewhere.length ? `<h4>Other months</h4><div class=drop>${elsewhere.map((r) => `${card(r, v.field)}`).join('')}</div>` : ''}</div></div>`;
      },

      triage() {
        if (index >= rows.length)
          return `<div class=triage><p><b>All ${rows.length} done.</b> ${pending.size ? 'Save to keep your choices.' : ''}</p><button class=secondary data-act=back>‹ Back</button></div>`;
        const r = rows[index];
        const choice = currentChoice(r);
        const suggested = [].concat(spec.suggest?.[r.id] ?? []);
        return `<div class=triage><div class=muted>${index + 1} of ${rows.length} · press 1–${v.options.length} to choose, Enter to accept and go on, ← to go back</div>
<div class=entry tabindex=0><h3 style="margin:0 0 6px">${esc(r[spec.label])}</h3>${(
          spec.show ?? []
        )
          .map((x) => `<p class=sub>${esc(text(r[x]))}</p>`)
          .join('')}
<div>${v.options
          .map(
            (o, i) =>
              `<span class="chip ${[].concat(choice ?? []).includes(o) ? 'on' : ''} ${suggested.includes(o) ? 'sug' : ''}" data-opt="${i}"><span class=k>${i + 1}</span>${esc(o)}</span>`,
          )
          .join('')}</div>
${suggested.length ? `<div class=muted style="margin-top:6px">The agent suggested ${esc(suggested.join(', '))}</div>` : ''}</div>
<button class=secondary data-act=back>‹ Back</button> <button data-act=accept>Accept and next</button></div>`;
      },
    };

    function currentChoice(r) {
      if (!choices.has(r.id))
        choices.set(
          r.id,
          isDirty(r, v.field)
            ? valueOf(r, v.field)
            : (r[v.field] ?? spec.suggest?.[r.id] ?? (v.multi ? [] : null)),
        );
      return choices.get(r.id);
    }

    function toggle(i) {
      const r = rows[index];
      const o = v.options[i];
      if (!r || o === undefined) return;
      let c = currentChoice(r);
      if (v.multi) {
        c = [].concat(c ?? []);
        c = c.includes(o) ? c.filter((x) => x !== o) : [...c, o];
      } else c = c === o ? null : o;
      choices.set(r.id, c);
      draw();
    }

    function accept() {
      const r = rows[index];
      if (!r) return;
      let c = currentChoice(r);
      if (v.multi && Array.isArray(c) && !c.length) c = null;
      set(r, v.field, c);
      index++;
      draw();
    }

    function bar() {
      if (pending.size)
        return `<div class=savebar><b>${pending.size} unsaved change${pending.size === 1 ? '' : 's'}</b><button data-act=save>Save</button><button class=secondary data-act=discard>Discard</button>${message ? `<span>${message}</span>` : ''}</div>`;
      return message ? `<div class=savebar>${message}</div>` : '';
    }

    function draw() {
      root.innerHTML = views[v.type]() + bar();
      root.querySelector('.entry')?.focus();
      io.resized?.();
    }

    async function save() {
      const changes = [...pending.values()];
      const names = (ids) =>
        ids.map((id) => row(id)?.[spec.label] ?? `#${id}`).join(', ');
      try {
        const r = await io.save(changes);
        if (r.conflict) {
          const fresh = new Map(r.rows.map((x) => [String(x.id), x]));
          rows = rows.map((x) => fresh.get(String(x.id)) ?? x);
          for (const [k, p] of pending)
            if (r.conflict.includes(p.item)) pending.delete(k);
          message = `Nothing was saved: someone else changed ${esc(names(r.conflict))} while you worked, and their version is shown now.${pending.size ? ` Save again to keep your other ${pending.size}.` : ''}`;
        } else {
          for (const p of changes) row(p.item)[p.field] = p.to;
          pending.clear();
          choices.clear();
          message = `Saved ${r.saved} change${r.saved === 1 ? '' : 's'} as one changeset. <a href="/review/${esc(r.changeset)}">See it or undo it</a>`;
        }
      } catch (e) {
        message = `Not saved: ${esc(e.message)}`;
      }
      draw();
    }

    root.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      const opt = e.target.closest('[data-opt]')?.dataset.opt;
      if (opt !== undefined) return toggle(Number(opt));
      if (!act) return;
      if (act === 'save') return save();
      if (act === 'discard') {
        pending.clear();
        choices.clear();
        message = '';
      }
      if (act === 'prev' || act === 'next') {
        const [y, m] = month.split('-').map(Number);
        const d = new Date(Date.UTC(y, m - 1 + (act === 'next' ? 1 : -1), 1));
        month = d.toISOString().slice(0, 7);
      }
      if (act === 'back') index = Math.max(0, index - 1);
      if (act === 'accept') return accept();
      draw();
    });

    root.addEventListener('keydown', (e) => {
      if (v.type !== 'triage' || e.target.tagName === 'INPUT') return;
      if (/^[1-9]$/.test(e.key)) toggle(Number(e.key) - 1);
      else if (e.key === 'Enter') accept();
      else if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
        index = Math.max(0, index - 1);
        draw();
      } else return;
      e.preventDefault();
    });

    root.addEventListener('change', (e) => {
      const t = e.target.closest('input[data-f]');
      if (!t) return;
      set(row(t.dataset.id), t.dataset.f, parse(t.dataset.f, t.value));
      draw();
    });

    root.addEventListener('dragstart', (e) => {
      const c = e.target.closest('.card');
      if (c) e.dataTransfer.setData('text/plain', c.dataset.id);
    });
    root.addEventListener('dragover', (e) => {
      const d = e.target.closest('.drop[data-to]');
      if (!d) return;
      e.preventDefault();
      d.classList.add('over');
    });
    root.addEventListener('dragleave', (e) =>
      e.target.closest('.drop')?.classList.remove('over'),
    );
    root.addEventListener('drop', (e) => {
      const d = e.target.closest('.drop[data-to]');
      if (!d) return;
      e.preventDefault();
      const r = row(e.dataTransfer.getData('text/plain'));
      if (r) set(r, v.field, JSON.parse(d.dataset.to));
      draw();
    });

    draw();
  }

  window.renderView = renderView;

  const el = document.getElementById('view-data');
  if (!window.AOD_APP && el) {
    const data = JSON.parse(el.textContent);
    renderView(document.getElementById('view'), data, {
      save: async (changes) => {
        const res = await fetch(`/s/${data.id}/save`, {
          method: 'POST',
          body: new URLSearchParams({
            csrf: data.csrf,
            json: JSON.stringify(changes),
          }),
        });
        const out = await res.json();
        if (!res.ok) throw new Error(out.error);
        return out;
      },
    });
  }
})();
