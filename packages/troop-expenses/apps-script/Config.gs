// Tab names, column headers, and Script Properties. See ../SPEC.md §3.

const TABS = {
  EXPENSES: 'Expenses',
  INBOX: 'Inbox',
  OUTBOX: 'Outbox',
  PEOPLE: 'People',
  TRIPS: 'Trips',
  CATEGORIES: 'Categories',
};

const HEADERS = {
  Expenses: [
    'id', 'received_at', 'submitter', 'channel', 'expense_date', 'vendor', 'amount',
    'category', 'trip_code', 'description', 'reimburse_requested', 'reimbursed',
    'reimbursed_date', 'reimbursed_method', 'status', 'confidence', 'flags',
    'receipt_link', 'caption', 'inbox_id',
  ],
  Inbox: [
    'inbox_id', 'received_at', 'channel', 'from', 'body', 'media_urls', 'provider_id',
    'state', 'expense_id', 'error', 'raw_json',
  ],
  Outbox: ['sent_at', 'to', 'body', 'status', 'provider_id', 'error', 'inbox_id'],
  People: ['name', 'mobile', 'email', 'role', 'active'],
  Trips: ['code', 'name', 'start', 'end', 'active'],
  Categories: ['category'],
};

// Columns stored as plain text so Sheets doesn't turn "+15551234567" into a number.
const TEXT_COLUMNS = {
  Inbox: ['from', 'provider_id', 'body'],
  Outbox: ['to', 'provider_id', 'body'],
  People: ['mobile'],
  Expenses: ['caption'],
};

const CATEGORIES = [
  'Campouts & Trips',
  'Food',
  'Gear & Equipment',
  'Transportation',
  'Advancement & Awards',
  'Training',
  'Fundraising Costs',
  'Charter, Registration & Admin',
  'Other',
];

// Script Properties (Project Settings -> Script properties).
const REQUIRED_PROPS = [
  'TWILIO_ACCOUNT_SID',
  'TWILIO_AUTH_TOKEN',
  'TWILIO_FROM',   // the toll-free number, E.164, e.g. +18005551234
  'OWNER_NAME',
  'OWNER_PHONE',   // your mobile, E.164
];
// Set by setup(): WEBHOOK_KEY, RECEIPTS_FOLDER_ID.
// Optional: SEND_SMS = "true" once toll-free verification is approved.

function prop_(name) {
  return PropertiesService.getScriptProperties().getProperty(name) || '';
}

function requireProp_(name) {
  const v = prop_(name);
  if (!v) throw new Error('Missing Script Property ' + name + ' (see README).');
  return v;
}
