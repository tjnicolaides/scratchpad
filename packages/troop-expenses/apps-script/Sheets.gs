// Small wrappers around the bound spreadsheet.

function sheet_(name) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error('Missing tab "' + name + '". Run Expenses -> Setup.');
  return sh;
}

/** Append an object as a row in header order. Returns the new row number. */
function appendObject_(tabName, obj) {
  const sh = sheet_(tabName);
  sh.appendRow(rowFromObject_(HEADERS[tabName], obj));
  return sh.getLastRow();
}

/** Update named columns of one row. */
function updateRow_(tabName, rowNumber, fields) {
  const sh = sheet_(tabName);
  const idx = headerIndex_(HEADERS[tabName]);
  Object.keys(fields).forEach(function (name) {
    if (!(name in idx)) throw new Error('Unknown column ' + name + ' in ' + tabName);
    sh.getRange(rowNumber, idx[name] + 1).setValue(fields[name]);
  });
}

/** Active People row matching a phone number, or null. */
function findPersonByPhone_(phone) {
  const target = normalizePhone_(phone);
  if (!target) return null;
  const values = sheet_(TABS.PEOPLE).getDataRange().getValues();
  const idx = headerIndex_(values[0]);
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    const active = row[idx.active] === true || String(row[idx.active]).toLowerCase() === 'true';
    if (active && normalizePhone_(row[idx.mobile]) === target) {
      return { name: row[idx.name], mobile: target, email: row[idx.email] };
    }
  }
  return null;
}

/** True if an Inbox row already holds this provider id (Twilio MessageSid). */
function inboxHasProviderId_(providerId) {
  if (!providerId) return false;
  const idx = headerIndex_(HEADERS.Inbox);
  const col = sheet_(TABS.INBOX).getRange(1, idx.provider_id + 1, sheet_(TABS.INBOX).getLastRow(), 1);
  return !!col.createTextFinder(providerId).matchEntireCell(true).findNext();
}
