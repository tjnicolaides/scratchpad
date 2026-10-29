// Twilio "A message comes in" webhook. Must answer fast (Twilio waits ~15 s), so it only
// records the raw message; processQueue() does the real work on a 1-minute trigger.
//
// Apps Script can't read request headers, so Twilio's signature can't be checked here.
// Instead the webhook URL carries a secret (?k=WEBHOOK_KEY) and AccountSid must match.

function doPost(e) {
  const p = (e && e.parameter) || {};
  if (!p.k || p.k !== prop_('WEBHOOK_KEY') || p.AccountSid !== prop_('TWILIO_ACCOUNT_SID')) {
    return twiml_(); // say nothing to strangers
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (inboxHasProviderId_(p.MessageSid)) return twiml_(); // Twilio retry; already queued

    const media = [];
    const count = parseInt(p.NumMedia || '0', 10) || 0;
    for (let i = 0; i < count; i++) {
      media.push({ url: p['MediaUrl' + i], type: p['MediaContentType' + i] });
    }

    const raw = Object.assign({}, p);
    delete raw.k;
    const nextRow = sheet_(TABS.INBOX).getLastRow() + 1;
    appendObject_(TABS.INBOX, {
      inbox_id: 'IN' + String(nextRow - 1).padStart(5, '0'),
      received_at: new Date(),
      channel: 'sms',
      from: safeText_(p.From),
      body: safeText_(p.Body),
      media_urls: JSON.stringify(media),
      provider_id: safeText_(p.MessageSid),
      state: 'queued',
      raw_json: JSON.stringify(raw),
    });
  } finally {
    lock.releaseLock();
  }
  return twiml_();
}

/** Empty TwiML: we reply later through the REST API, not inline. */
function twiml_() {
  return ContentService.createTextOutput('<?xml version="1.0" encoding="UTF-8"?><Response></Response>')
    .setMimeType(ContentService.MimeType.XML);
}
