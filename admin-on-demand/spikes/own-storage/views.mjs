// Screens an agent composes for one task: a view of one collection, built
// from a small set of view types. The spec only names fields; the server
// builds the query, and every edit made on a screen becomes one changeset.

export const VIEW_TYPES = {
  table: 'rows with editable cells; view.columns, view.editable',
  board: 'cards in columns by the value of view.field; view.columns',
  calendar: 'cards on a month grid by the date in view.field; view.month',
  triage:
    'one entry at a time; choose values for view.field from view.options, with keys',
};

const quoteIdent = (name) => `"${name.replace(/"/g, '""')}"`;
const fail = (msg) => {
  throw Object.assign(new Error(msg), { status: 400 });
};

async function columnsOf(db, coll) {
  const { rows } = await db.query(
    `select column_name, data_type, udt_name from information_schema.columns
     where table_schema = 'content' and table_name = $1 order by ordinal_position`,
    [coll],
  );
  if (!rows.length) fail(`unknown collection ${coll}`);
  return rows;
}

export function editableFields(spec) {
  const v = spec.view;
  return v.type === 'table' ? (v.editable ?? []) : [v.field];
}

export async function validate(db, spec) {
  const v = spec.view ?? fail('view is required');
  if (!VIEW_TYPES[v.type]) fail(`unknown view type ${v.type}`);
  const columns = await columnsOf(db, spec.collection);
  const names = new Set(columns.map((c) => c.column_name));
  const check = (f) => names.has(f) || fail(`unknown field ${f}`);
  const label = spec.label ?? (names.has('title') ? 'title' : 'name');
  [
    label,
    ...(spec.show ?? []),
    ...Object.keys(spec.filter ?? {}),
    ...(v.type === 'table' ? (v.columns ?? []) : [v.field]),
    ...editableFields(spec),
  ].forEach(check);
  if (editableFields(spec).some((f) => ['id', 'rev'].includes(f)))
    fail('id and rev cannot be edited');
  const type = (f) => columns.find((c) => c.column_name === f);
  if (v.type === 'calendar' && type(v.field).data_type !== 'date')
    fail(`${v.field} is not a date`);
  if (v.type === 'triage' && !v.options?.length) fail('triage needs options');
  if (v.type === 'board' && !v.columns?.length) fail('board needs columns');
  return { ...spec, label };
}

export async function load(db, spec) {
  const params = [];
  const where = Object.entries(spec.filter ?? {}).map(([f, value]) => {
    if (value === null) return `${quoteIdent(f)} is null`;
    params.push(Array.isArray(value) ? value : [value]);
    return `${quoteIdent(f)}::text = any($${params.length})`;
  });
  const { rows } = await db.query(
    `select to_jsonb(t) as j from content.${quoteIdent(spec.collection)} t
     ${where.length ? `where ${where.join(' and ')}` : ''}
     order by ${quoteIdent(spec.order ?? 'id')} nulls last, id`,
    params,
  );
  return {
    rows: rows.map((r) => r.j),
    columns: await columnsOf(db, spec.collection),
  };
}

export async function save(db, screen, user, changes) {
  const allowed = new Set(editableFields(screen.spec));
  const byItem = new Map();
  for (const { item, field, from, to } of changes) {
    if (!allowed.has(field)) fail(`this screen does not edit ${field}`);
    const c = byItem.get(item) ?? { patch: {}, expected: {} };
    c.patch[field] = to;
    c.expected[field] = from;
    byItem.set(item, c);
  }
  if (!byItem.size) return { saved: 0 };
  const n = changes.length;
  const {
    rows: [{ id }],
  } = await db.query('select aod.propose($1) as id', [
    {
      title: `${screen.title}: ${n} change${n === 1 ? '' : 's'}`,
      rationale: `Edited on the screen "${screen.title}"`,
      acting_for: user,
      changes: [...byItem].map(([item, c]) => ({
        kind: 'update',
        collection: screen.spec.collection,
        item: String(item),
        ...c,
      })),
    },
  ]);
  try {
    await db.query('select aod.apply($1)', [id]);
    return { saved: n, changeset: id };
  } catch (e) {
    if (!e.detail) throw e;
    await db.query('select aod.reject($1)', [id]);
    const items = JSON.parse(e.detail).map((x) => x.item);
    const { rows } = await load(db, {
      ...screen.spec,
      filter: { id: items },
    });
    return { conflict: items, rows };
  }
}
