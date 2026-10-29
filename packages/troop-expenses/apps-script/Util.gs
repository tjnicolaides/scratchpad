// Pure helpers (no Apps Script services), so they can be tested with plain Node.

/** "(555) 123-4567" / "5551234567" / "+1 555..." -> "+15551234567". Empty if unusable. */
function normalizePhone_(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10) return '+1' + digits;
  if (digits.length === 11 && digits[0] === '1') return '+' + digits;
  return '';
}

/**
 * First dollar amount in a caption: "$42 gas" -> 42, "gas 41.18 reimburse" -> 41.18.
 * Prefers a $-prefixed number; otherwise the first number with cents. Null if none.
 */
function parseAmount_(text) {
  const s = String(text || '');
  let m = s.match(/\$\s*(\d{1,5}(?:,\d{3})*(?:\.\d{1,2})?)/);
  if (!m) m = s.match(/(?:^|\s)(\d{1,5}\.\d{2})(?:\s|$)/);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ''));
  return n > 0 ? n : null;
}

function wantsReimbursement_(text) {
  return /reimburs|pay me back|paid out of pocket/i.test(String(text || ''));
}

/**
 * Text from outside senders must never be read as a formula ("=IMPORTXML(...)").
 * Prefix risky leading characters with an apostrophe so Sheets stores it as text.
 */
function safeText_(value) {
  const s = String(value == null ? '' : value);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function expenseId_(n) {
  return 'E' + String(n).padStart(4, '0');
}

/** Map header row to {name: columnIndex}. */
function headerIndex_(headerRow) {
  const idx = {};
  headerRow.forEach(function (h, i) { idx[h] = i; });
  return idx;
}

/** Build a row array in header order from an object. */
function rowFromObject_(headers, obj) {
  return headers.map(function (h) { return obj[h] === undefined ? '' : obj[h]; });
}

if (typeof module !== 'undefined') {
  module.exports = {
    normalizePhone_, parseAmount_, wantsReimbursement_, safeText_, expenseId_,
    headerIndex_, rowFromObject_,
  };
}
