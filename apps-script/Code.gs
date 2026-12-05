/**
 * Merchant's Dessert Studio: order and assistant inbox.
 *
 * The website's order form and the owner's assistant both send here, and everything is recorded in the Google Sheet
 * this script belongs to:
 *   Orders    one row per order, with a reference, items, total and a Status column to update
 *   Answers   the owner's assistant answers (one row per question, updated if answered again)
 *   Menu      items and prices. Change a price or tick Sold out here and the website follows.
 *   Settings  WhatsApp number, bank details shown after an order, and an email to notify
 *
 * Setup (once):
 *   1. Open the Google Sheet, Extensions → Apps Script, paste this file as Code.gs and save.
 *   2. Run the function `setup` once (it creates the four tabs) and accept the permissions.
 *   3. Deploy → Manage deployments → edit the web app → Version: New version → Deploy.
 *      Execute as: Me. Who has access: Anyone. The web app URL stays the same.
 */

const CURRENCY = 'J$';
const MAX_PER_ITEM = 10;
const TABS = {
  Orders: ['Date', 'Reference', 'Status', 'Name', 'Phone', 'Email', 'Pickup / delivery', 'Address', 'Wanted', 'Items', 'Total', 'Notes'],
  Answers: ['Date', 'Session', 'Question id', 'Question', 'Answer'],
  Menu: ['Item', 'Price', 'Description', 'Sold out'],
  Settings: ['Setting', 'Value'],
};
const DEFAULT_MENU = [
  ['Banana bread', '', 'Our best seller', false],
  ['Strawberry cheesecake loaf', '', 'Whipped cream and fresh strawberry topping', false],
  ['Strawberry jelly cream cake', '', 'Soft sponge, cream and a strawberry jelly top', false],
  ['Classic cheesecake loaf', '', 'Rich and creamy', false],
  ['Custom cake', '', 'Write the flavour, colour, topping and occasion in the notes and we will quote you', false],
];
const DEFAULT_SETTINGS = [
  ['Business name', "Merchant's Dessert Studio"],
  ['WhatsApp', '18765987831'],
  ['Website', 'https://aaron-c-p.github.io/Merchant-s-Dessert-Studio/'],
  ['Bank', ''],
  ['Account name', ''],
  ['Account number', ''],
  ['Account type', 'Savings'],
  ['Branch', ''],
  ['Payment note', 'A 50% deposit confirms your order. Send your proof of payment on WhatsApp with your order number.'],
  ['Notify email', ''],
];

/**
 * The Google Sheet everything is recorded in. If this script is attached to a Sheet, that Sheet. If it is a standalone
 * script (made at script.google.com), setup creates a Sheet in your Drive and remembers it.
 */
function ss_() {
  const bound = SpreadsheetApp.getActiveSpreadsheet();
  if (bound) return bound;
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('Run setup once in the Apps Script editor first.');
  return SpreadsheetApp.openById(id);
}

/** Run once from the editor: creates (or finds) the Sheet, then the tabs with headings, the menu and the settings. */
function setup() {
  const props = PropertiesService.getScriptProperties();
  let ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss && props.getProperty('SHEET_ID')) ss = SpreadsheetApp.openById(props.getProperty('SHEET_ID'));
  if (!ss) {
    ss = SpreadsheetApp.create("Merchant's Dessert Studio · Orders and answers");
    props.setProperty('SHEET_ID', ss.getId());
  }
  Object.keys(TABS).forEach((name) => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.appendRow(TABS[name]);
      sh.getRange(1, 1, 1, TABS[name].length).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  });
  const menu = ss.getSheetByName('Menu');
  if (menu.getLastRow() === 1) {
    menu.getRange(2, 1, DEFAULT_MENU.length, 4).setValues(DEFAULT_MENU);
    menu.getRange(2, 4, DEFAULT_MENU.length, 1).insertCheckboxes();
  }
  const settings = ss.getSheetByName('Settings');
  if (settings.getLastRow() === 1) settings.getRange(2, 1, DEFAULT_SETTINGS.length, 2).setValues(DEFAULT_SETTINGS);
  const status = SpreadsheetApp.newDataValidation().requireValueInList(['New', 'Waiting for payment', 'Paid', 'Ready', 'Completed', 'Cancelled']).build();
  ss.getSheetByName('Orders').getRange('C2:C').setDataValidation(status);
  const blank = ss.getSheetByName('Sheet1');
  if (blank && ss.getSheets().length > 1 && blank.getLastRow() === 0) ss.deleteSheet(blank);
  Logger.log('Ready. Your Sheet: ' + ss.getUrl());
}

// ---------- reading the sheet ----------
function sheet_(name) {
  const sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('Run setup once: the "' + name + '" tab is missing.');
  return sh;
}
function settings_() {
  const out = {};
  sheet_('Settings').getDataRange().getValues().slice(1).forEach((r) => { if (r[0]) out[String(r[0]).trim()] = String(r[1] == null ? '' : r[1]).trim(); });
  return out;
}
function menu_() {
  return sheet_('Menu').getDataRange().getValues().slice(1).filter((r) => r[0]).map((r) => ({
    name: String(r[0]).trim(),
    price: Number(String(r[1]).replace(/[^0-9.]/g, '')) || 0,
    desc: String(r[2] || ''),
    soldOut: r[3] === true || /^(yes|true|x)$/i.test(String(r[3])),
  }));
}
const clean_ = (v, n) => String(v == null ? '' : v).trim().slice(0, n || 300);
const money_ = (n) => CURRENCY + Number(n).toLocaleString('en-US');
const esc_ = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Stops a spreadsheet from treating text like "=SUM(...)" as a formula.
const safe_ = (v) => (/^[=+\-@]/.test(String(v)) ? "'" + v : v);

// ---------- web app ----------
/** GET ?menu=1 gives the menu as JSON, so the website shows the prices from this sheet. */
function doGet(e) {
  if (e && e.parameter && e.parameter.menu) {
    const s = settings_();
    return ContentService.createTextOutput(JSON.stringify({ currency: CURRENCY, whatsapp: s['WhatsApp'] || '', items: menu_() })).setMimeType(ContentService.MimeType.JSON);
  }
  return page_('Inbox is running', '<p>This address records orders and answers for ' + esc_(businessName_()) + '.</p>');
}

function doPost(e) {
  const p = (e && e.parameter) || {};
  if (p.website) return page_('Thank you', '<p>Thank you.</p>'); // hidden field only bots fill in
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (p.form === 'assistant') return saveAnswers_(p);
    return saveOrder_(p);
  } catch (err) {
    return page_('Something went wrong', '<p>' + esc_(err.message) + '</p><p>Please go back and try again, or message us on WhatsApp.</p>');
  } finally {
    lock.releaseLock();
  }
}

// ---------- orders ----------
function saveOrder_(p) {
  const s = settings_();
  const back = s['Website'] || '';
  const fail = (msg) => page_('Your order wasn’t sent', '<p>' + esc_(msg) + '</p>' + (back ? '<p><a class="btn" target="_top" href="' + esc_(back) + '#order">Go back and fix it</a></p>' : '<p>Please go back and fix it.</p>'));
  const name = clean_(p.name, 80), phone = clean_(p.phone, 40);
  if (!name) return fail('Please add your name.');
  if (String(phone).replace(/\D/g, '').length < 7) return fail('Please add a phone number we can reach you on.');
  const fulfilment = /deliver/i.test(p.fulfilment) ? 'Delivery' : 'Pickup';
  const address = clean_(p.address, 300);
  if (fulfilment === 'Delivery' && !address) return fail('Please add the delivery address.');

  // Prices come from the Menu tab, never from the form.
  const menu = menu_();
  const lines = [];
  Object.keys(p).forEach((k) => {
    if (!/^q_/.test(k)) return;
    const qty = Math.floor(Number(p[k]) || 0);
    if (qty <= 0) return;
    const itemName = clean_(p['n_' + k.slice(2)], 80);
    const item = menu.find((m) => m.name.toLowerCase() === itemName.toLowerCase());
    if (!item) return;
    if (item.soldOut) throw new Error(item.name + ' is sold out.');
    if (qty > MAX_PER_ITEM) throw new Error('You can order up to ' + MAX_PER_ITEM + ' of each item.');
    lines.push({ name: item.name, qty: qty, price: item.price });
  });
  if (!lines.length) return fail('Please choose at least one item.');
  const unpriced = lines.some((l) => !l.price);
  const total = lines.reduce((t, l) => t + l.qty * l.price, 0);
  const totalText = unpriced ? (total ? money_(total) + ' + items to confirm' : 'To confirm') : money_(total);

  const initials = (s['Business name'] || 'MDS').split(/\s+/).map((w) => w[0]).join('').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3) || 'ORD';
  const ref = initials + '-' + Math.floor(1000 + Math.random() * 9000);
  const items = lines.map((l) => l.qty + ' × ' + l.name).join('; ');
  sheet_('Orders').appendRow([new Date(), ref, 'New', safe_(name), safe_(phone), safe_(clean_(p.email, 120)), fulfilment, safe_(address), safe_(clean_(p.wanted, 120)), items, totalText, safe_(clean_(p.notes, 1000))]);

  if (s['Notify email']) {
    try {
      MailApp.sendEmail(s['Notify email'], 'New order ' + ref + ' from ' + name, [
        'Order ' + ref, 'Name: ' + name, 'Phone: ' + phone, fulfilment + (address ? ': ' + address : ''), 'Wanted: ' + clean_(p.wanted, 120),
        'Items: ' + items, 'Total: ' + totalText, 'Notes: ' + clean_(p.notes, 1000)].join('\n'));
    } catch (err) { /* the order is saved even if the email cannot be sent */ }
  }

  const bank = s['Account number']
    ? '<dl>' + [['Bank', s['Bank']], ['Account name', s['Account name']], ['Account number', s['Account number']], ['Account type', s['Account type']], ['Branch', s['Branch']], ['Reference', ref]]
      .filter((r) => r[1]).map((r) => '<dt>' + r[0] + '</dt><dd>' + esc_(r[1]) + '</dd>').join('') + '</dl>'
    : '<p>We’ll send you the payment details on WhatsApp.</p>';
  const wa = String(s['WhatsApp'] || '').replace(/\D/g, '');
  const msg = unpriced ? 'Hi, I just placed order ' + ref + '. Please confirm the total.' : 'Hi, I just placed order ' + ref + ' (' + totalText + '). Here is my proof of payment:';
  return page_('Order ' + ref, '<h1>Thank you, ' + esc_(name.split(' ')[0]) + '! Your order is in.</h1>' +
    '<p>Your reference is <span class="ref">' + esc_(ref) + '</span> Keep it for payment and pickup.</p>' +
    '<div class="card"><table>' + lines.map((l) => '<tr><td>' + l.qty + ' × ' + esc_(l.name) + '</td><td>' + (l.price ? money_(l.qty * l.price) : 'to confirm') + '</td></tr>').join('') +
    '<tr class="t"><td>Total</td><td>' + esc_(totalText) + '</td></tr></table><p class="muted">' + fulfilment + (address ? ': ' + esc_(address) : '') + (p.wanted ? ' · Wanted: ' + esc_(clean_(p.wanted, 120)) : '') + '</p></div>' +
    '<div class="card"><h2>How to pay</h2>' + bank + (s['Payment note'] ? '<p class="muted">' + esc_(s['Payment note']) + '</p>' : '') + '</div>' +
    (wa ? '<p><a class="btn" target="_top" href="https://wa.me/' + wa + '?text=' + encodeURIComponent(msg) + '">' + (unpriced ? 'Confirm my order on WhatsApp' : 'Send proof of payment on WhatsApp') + '</a></p>' : '') +
    (back ? '<p><a class="btn ghost" target="_top" href="' + esc_(back) + '">Back to the website</a></p>' : ''));
}

// ---------- owner's assistant ----------
function saveAnswers_(p) {
  const sh = sheet_('Answers');
  const session = clean_(p.session, 40) || 'unknown';
  const rows = sh.getDataRange().getValues();
  let count = 0;
  Object.keys(p).forEach((k) => {
    if (!/^a_/.test(k)) return;
    const id = k.slice(2), answer = clean_(p[k], 1500);
    if (!answer) return;
    count++;
    const ask = clean_(p['ask_' + id], 300);
    const at = rows.findIndex((r, i) => i > 0 && r[1] === session && r[2] === id);
    if (at > 0) sh.getRange(at + 1, 1, 1, 5).setValues([[new Date(), session, id, ask, safe_(answer)]]);
    else { sh.appendRow([new Date(), session, id, ask, safe_(answer)]); rows.push([null, session, id]); }
  });
  return page_('Thank you', '<h1>Thank you!</h1><p>We received ' + count + ' answer' + (count === 1 ? '' : 's') + '. Aaron will use them to finish your website.</p><p class="muted">You can open the link again any time to change an answer.</p>');
}

// ---------- page ----------
function businessName_() {
  try { return settings_()['Business name'] || ''; } catch (err) { return "Merchant's Dessert Studio"; }
}
function page_(title, body) {
  const html = '<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>' +
    'body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f6f3ee;color:#1d1a16;margin:0;line-height:1.5}main{max-width:36rem;margin:0 auto;padding:2rem 1.1rem}' +
    'h1{font-size:1.7rem;line-height:1.2}h2{font-size:1.15rem;margin:0 0 .5rem}.card{background:#fff;border:1px solid #e7e1d8;border-radius:1rem;padding:1rem 1.1rem;margin:1rem 0}' +
    'table{width:100%;border-collapse:collapse}td{padding:.45rem 0;border-bottom:1px solid #eee}td+td{text-align:right}.t td{font-weight:800;border:0}' +
    '.ref{display:inline-block;background:#b8892f;color:#fff;font-weight:800;border-radius:999px;padding:.15rem .7rem}.muted{color:#6b645a;font-size:.92rem}' +
    'dl{display:grid;grid-template-columns:auto 1fr;gap:.3rem 1rem;margin:0}dt{color:#6b645a}dd{margin:0;font-weight:700}' +
    '.btn{display:block;text-align:center;background:#b8892f;color:#fff;text-decoration:none;font-weight:700;border-radius:999px;padding:.85rem 1.2rem}.btn.ghost{background:transparent;color:#1d1a16;border:1px solid #d9d1c5}' +
    '</style></head><body><main><p class="muted">' + esc_(businessName_()) + '</p>' + body + '</main></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle(title).addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
