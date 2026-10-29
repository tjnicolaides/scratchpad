// One-time (and safe-to-rerun) setup: tabs, formats, Drive folder, secret, trigger.

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Expenses')
    .addItem('Process queue now', 'processQueue')
    .addItem('Show webhook URL', 'showWebhookUrl')
    .addSeparator()
    .addItem('Setup / repair', 'setup')
    .addToUi();
}

function setup() {
  const missing = REQUIRED_PROPS.filter(function (p) { return !prop_(p); });
  if (missing.length) {
    throw new Error('Set these Script Properties first (see README): ' + missing.join(', '));
  }
  const ss = SpreadsheetApp.getActive();
  const props = PropertiesService.getScriptProperties();

  Object.keys(HEADERS).forEach(function (name) {
    const sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, HEADERS[name].length).setValues([HEADERS[name]]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
    (TEXT_COLUMNS[name] || []).forEach(function (col) {
      const c = HEADERS[name].indexOf(col) + 1;
      sh.getRange(2, c, sh.getMaxRows() - 1, 1).setNumberFormat('@');
    });
  });

  // Categories dropdown source.
  const cats = ss.getSheetByName(TABS.CATEGORIES);
  if (cats.getLastRow() === 1) {
    cats.getRange(2, 1, CATEGORIES.length, 1).setValues(CATEGORIES.map(function (c) { return [c]; }));
  }

  // Expenses formatting: money, dates, checkboxes, category dropdown.
  const ex = ss.getSheetByName(TABS.EXPENSES);
  const col = function (h) { return HEADERS.Expenses.indexOf(h) + 1; };
  const rows = ex.getMaxRows() - 1;
  ex.getRange(2, col('amount'), rows, 1).setNumberFormat('$#,##0.00');
  ['received_at', 'expense_date', 'reimbursed_date'].forEach(function (h) {
    ex.getRange(2, col(h), rows, 1).setNumberFormat('yyyy-mm-dd');
  });
  // Checkbox validation (not insertCheckboxes): it leaves cells empty, so appendRow still
  // lands right after the last real row instead of after row 1000.
  ex.getRange(2, col('reimburse_requested'), rows, 2).setDataValidation(
    SpreadsheetApp.newDataValidation().requireCheckbox().build());
  ex.getRange(2, col('category'), rows, 1).setDataValidation(
    SpreadsheetApp.newDataValidation()
      .requireValueInRange(cats.getRange('A2:A'), true)
      .setAllowInvalid(true)
      .build());

  // Seed People with the owner so Phase 1 accepts your texts.
  if (!findPersonByPhone_(prop_('OWNER_PHONE'))) {
    appendObject_(TABS.PEOPLE, {
      name: prop_('OWNER_NAME'), mobile: normalizePhone_(prop_('OWNER_PHONE')),
      role: 'Committee Chair', active: true,
    });
  }

  if (!prop_('WEBHOOK_KEY')) {
    props.setProperty('WEBHOOK_KEY', Utilities.getUuid().replace(/-/g, ''));
  }
  if (!prop_('RECEIPTS_FOLDER_ID')) {
    const folder = DriveApp.createFolder('Troop Expenses - Receipts');
    props.setProperty('RECEIPTS_FOLDER_ID', folder.getId());
  }

  // Exactly one queue trigger, owned by whoever runs setup.
  ScriptApp.getProjectTriggers()
    .filter(function (t) { return t.getHandlerFunction() === 'processQueue'; })
    .forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('processQueue').timeBased().everyMinutes(1).create();

  SpreadsheetApp.getActive().toast('Setup done. Next: Deploy as web app, then Expenses -> Show webhook URL.');
}

function showWebhookUrl() {
  const url = ScriptApp.getService().getUrl();
  const ui = SpreadsheetApp.getUi();
  if (!url) {
    ui.alert('Not deployed yet. In the Apps Script editor: Deploy -> New deployment -> Web app.');
    return;
  }
  ui.alert('Paste this into Twilio (phone number -> Messaging -> "A message comes in", HTTP POST):\n\n'
    + url + '?k=' + prop_('WEBHOOK_KEY'));
}
