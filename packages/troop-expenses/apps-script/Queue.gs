// Runs every minute (installed by setup()). Turns queued Inbox rows into Expenses rows.
// Phase 1: no Claude extraction yet. Amount comes from the caption only.

const TIME_BUDGET_MS = 4 * 60 * 1000; // stay well under the 6-minute execution limit

function processQueue() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // previous run still going
  const started = Date.now();
  try {
    const values = sheet_(TABS.INBOX).getDataRange().getValues();
    const idx = headerIndex_(values[0]);
    for (let r = 1; r < values.length; r++) {
      if (Date.now() - started > TIME_BUDGET_MS) break;
      const row = values[r];
      if (row[idx.state] !== 'queued') continue;
      const msg = {
        rowNumber: r + 1,
        inboxId: row[idx.inbox_id],
        from: String(row[idx.from]),
        body: String(row[idx.body]),
        media: JSON.parse(row[idx.media_urls] || '[]'),
        receivedAt: row[idx.received_at],
      };
      try {
        handleInbound_(msg);
      } catch (err) {
        updateRow_(TABS.INBOX, msg.rowNumber, { state: 'error', error: safeText_(String(err)) });
      }
    }
  } finally {
    lock.releaseLock();
  }
}

function handleInbound_(msg) {
  const person = findPersonByPhone_(msg.from);
  if (!person) {
    // Phase 4 adds the one-a-day "who are you?" reply and the committee email.
    updateRow_(TABS.INBOX, msg.rowNumber, { state: 'quarantined' });
    return;
  }

  const links = msg.media.map(function (m, i) {
    return saveReceipt_(fetchTwilioMedia_(m.url), m.type, msg, i);
  });

  const amount = parseAmount_(msg.body);
  const id = expenseId_(sheet_(TABS.EXPENSES).getLastRow()); // header is row 1, so E0001 first
  const flags = ['phase1: not extracted'];
  if (links.length > 1) flags.push('extra images: ' + links.slice(1).join(' '));
  if (!links.length) flags.push('no receipt photo');

  appendObject_(TABS.EXPENSES, {
    id: id,
    received_at: msg.receivedAt,
    submitter: safeText_(person.name),
    channel: 'sms',
    expense_date: msg.receivedAt,
    amount: amount === null ? '' : amount,
    reimburse_requested: wantsReimbursement_(msg.body),
    reimbursed: false,
    status: amount === null ? 'needs_review' : 'logged',
    flags: flags.join('; '),
    receipt_link: links[0] || '',
    caption: safeText_(msg.body),
    inbox_id: msg.inboxId,
  });

  sendSms_(person.mobile, 'Got it - logged as ' + id + '. Details coming soon.', msg.inboxId);
  updateRow_(TABS.INBOX, msg.rowNumber, { state: 'done', expense_id: id });
}

/** Save a receipt image under Receipts/YYYY-MM/ and return its Drive URL. */
function saveReceipt_(blob, contentType, msg, index) {
  const root = DriveApp.getFolderById(requireProp_('RECEIPTS_FOLDER_ID'));
  const month = Utilities.formatDate(new Date(msg.receivedAt), Session.getScriptTimeZone(), 'yyyy-MM');
  const it = root.getFoldersByName(month);
  const folder = it.hasNext() ? it.next() : root.createFolder(month);
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif',
    'image/heic': 'heic', 'application/pdf': 'pdf' }[contentType] || 'bin';
  blob.setName(msg.inboxId + (index ? '_' + index : '') + '.' + ext);
  return folder.createFile(blob).getUrl();
}
