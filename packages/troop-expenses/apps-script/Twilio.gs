// Twilio REST calls: download MMS media, send replies.

function twilioAuthHeader_() {
  return 'Basic ' + Utilities.base64Encode(
    requireProp_('TWILIO_ACCOUNT_SID') + ':' + requireProp_('TWILIO_AUTH_TOKEN'));
}

/**
 * Twilio media URLs redirect to a signed storage URL. Send credentials to Twilio only,
 * then follow the redirect without them (the storage host rejects a second auth method).
 */
function fetchTwilioMedia_(url) {
  let res = UrlFetchApp.fetch(url, {
    headers: { Authorization: twilioAuthHeader_() },
    followRedirects: false,
    muteHttpExceptions: true,
  });
  let code = res.getResponseCode();
  if (code >= 300 && code < 400) {
    const headers = res.getHeaders();
    const location = headers.Location || headers.location;
    res = UrlFetchApp.fetch(location, { muteHttpExceptions: true });
    code = res.getResponseCode();
  }
  if (code !== 200) throw new Error('Media download failed (' + code + ') for ' + url);
  return res.getBlob();
}

/**
 * Send an SMS and record it in Outbox. Until SEND_SMS=true (toll-free verification
 * approved), replies are only written to Outbox, since carriers would block them anyway.
 */
function sendSms_(to, body, inboxId) {
  const row = { sent_at: new Date(), to: safeText_(to), body: safeText_(body), inbox_id: inboxId };
  if (prop_('SEND_SMS') !== 'true') {
    row.status = 'not_sent (SEND_SMS off)';
    appendObject_(TABS.OUTBOX, row);
    return;
  }
  const sid = requireProp_('TWILIO_ACCOUNT_SID');
  const res = UrlFetchApp.fetch(
    'https://api.twilio.com/2010-04-01/Accounts/' + sid + '/Messages.json', {
      method: 'post',
      headers: { Authorization: twilioAuthHeader_() },
      payload: { From: requireProp_('TWILIO_FROM'), To: to, Body: body },
      muteHttpExceptions: true,
    });
  const json = JSON.parse(res.getContentText() || '{}');
  if (res.getResponseCode() >= 300) {
    row.status = 'error';
    row.error = safeText_(json.message || res.getContentText());
  } else {
    row.status = json.status || 'queued';
    row.provider_id = json.sid || '';
  }
  appendObject_(TABS.OUTBOX, row);
}
