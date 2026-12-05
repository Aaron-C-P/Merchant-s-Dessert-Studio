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
  Answers: ['Date', 'Session', 'Question id', 'Question', 'Answer', 'Used on the website'],
  Conversation: ['Date', 'Session', 'Who', 'Message'],
  Menu: ['Item', 'Price', 'Description', 'Sold out', 'Photo', 'Added'],
  Gallery: ['Date', 'Photo', 'Caption', 'Show'],
  Suggestions: ['Date', 'From', 'Suggestion', 'Photo', 'Status'],
  Agreements: ['Date', 'Name', 'Business', 'Plan', 'Payment day', 'Commitment fee', 'Version', 'Fingerprint', 'Signature', 'Device', 'Session', 'Signed copy'],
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
  ['Website', 'https://merchant-desserts.vercel.app/'],
  ['Bank', ''],
  ['Account name', ''],
  ['Account number', ''],
  ['Account type', 'Savings'],
  ['Branch', ''],
  ['Payment note', 'A 50% deposit confirms your order. Send your proof of payment on WhatsApp with your order number.'],
  ['Notify email', ''],
  ['Designer email', ''],
];

/**
 * What each assistant answer changes on the website. Prices go into the Menu tab; everything else into Settings, which
 * the website reads (see doGet). So the owner answers once and the site updates by itself.
 */
const APPLY = {
  p_banana: { menu: 'Banana bread' },
  p_loaf: { menu: 'Strawberry cheesecake loaf' },
  p_jelly: { menu: 'Strawberry jelly cream cake' },
  p_classic: { menu: 'Classic cheesecake loaf' },
  christmas: { setting: 'Online ordering', value: (v) => (/^yes/i.test(v) ? 'On' : 'Off') },
  fulfil: { setting: 'Pickup or delivery' },
  delivery: { setting: 'Delivery areas and fee' },
  notice: { setting: 'Notice needed' },
  deposit: { setting: 'Payment note', value: (v) => (/^yes/i.test(v) ? 'A 50% deposit confirms your order. Send your proof of payment on WhatsApp with your order number.'
    : /full/i.test(v) ? 'Small items are paid in full and cakes need a 50% deposit. Send your proof of payment on WhatsApp with your order number.' : null) },
  location: { setting: 'Area' },
  hours: { setting: 'Opening hours' },
  story: { setting: 'Our story' },
  instagram: { setting: 'Social' },
  plan: { setting: 'Website payment plan' },
  pay_day: { setting: 'Website payment day' },
  agree: { setting: 'Website plan agreed', email: true },
  contract: { setting: 'Website agreement' },
};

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
  Logger.log('Admin password: ' + adminKey_() + '  (to choose your own: Project Settings > Script properties > ADMIN_KEY)');
}

/** Run from the editor if you need the admin key again. */
function showAdminKey() { Logger.log('Admin password: ' + adminKey_()); }
function adminKey_() {
  const props = PropertiesService.getScriptProperties();
  let key = props.getProperty('ADMIN_KEY');
  if (!key) { key = Utilities.getUuid().replace(/-/g, '').slice(0, 20); props.setProperty('ADMIN_KEY', key); }
  return key;
}

/** Everything the admin page shows, as JSON. Only with the admin key; bank account numbers are masked. */
function admin_(p) {
  const out = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  const key = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  if (!key || String(p.key || '') !== key) { Utilities.sleep(800); return out({ ok: false, error: key ? 'Wrong admin password.' : 'Run setup in the Apps Script editor first: it makes the admin password.' }); }
  let cleared = null;
  if (p.action === 'clear') cleared = clear_(p.what, p.session);
  let done = null;
  if (/^(product|photo|suggestion|hide_photo|suggestion_status)$/.test(p.action || '')) {
    try { done = upload_(p); } catch (err) { return out({ ok: false, error: err.message }); }
  }
  const rows = (name, limit) => {
    const v = sheet_(name).getDataRange().getValues();
    const head = v.shift() || [];
    const body = limit ? v.slice(-limit) : v;
    return body.filter((r) => r.some((c) => c !== '')).map((r) => { const o = {}; head.forEach((h, i) => (o[h] = r[i] instanceof Date ? r[i].toISOString() : r[i])); return o; });
  };
  const settings = settings_();
  if (settings['Account number']) settings['Account number'] = '•••• ' + String(settings['Account number']).slice(-4);
  return out({ ok: true, business: businessName_(), at: new Date().toISOString(), sheet: ss_().getUrl(),
    orders: rows('Orders'), answers: rows('Answers'), conversation: rows('Conversation', 3000), menu: menu_(), settings: settings, cleared: cleared, done: done,
    gallery: rows('Gallery'), suggestions: rows('Suggestions'), agreements: rows('Agreements') });
}

/**
 * Clears the owner's assistant records from the admin page: what = 'answers', 'conversation' or 'both'; with a session id,
 * only that session's rows. Orders are never touched. Prices and settings already put on the website stay as they are.
 */
function clear_(what, session) {
  const tabs = what === 'answers' ? ['Answers'] : what === 'conversation' ? ['Conversation'] : what === 'both' ? ['Answers', 'Conversation'] : [];
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    let removed = 0;
    tabs.forEach((name) => {
      const sh = sheet_(name);
      const last = sh.getLastRow();
      if (last < 2) return;
      const width = TABS[name].length;
      const body = sh.getRange(2, 1, last - 1, width).getValues();
      const keep = session ? body.filter((r) => String(r[1]) !== String(session)) : [];
      removed += body.length - keep.length;
      sh.getRange(2, 1, last - 1, width).clearContent();
      if (keep.length) sh.getRange(2, 1, keep.length, width).setValues(keep);
    });
    return { what: what, session: session || '', removed: removed };
  } finally { lock.releaseLock(); }
}

/**
 * Uploads from the admin page. Photos are saved in a Drive folder (shared as "anyone with the link can view", so the
 * website can show them) and the link goes in the Sheet:
 *   product     → Menu tab (adds the item, or updates its price, description and photo); it appears on the website
 *   photo       → Gallery tab; it appears on the website's gallery
 *   suggestion  → Suggestions tab, for Aaron (an idea, a change, with or without a photo)
 */
function upload_(p) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (p.action === 'hide_photo') {
      const sh = sheet_('Gallery'); const v = sh.getDataRange().getValues();
      const at = v.findIndex((r, i) => i > 0 && String(r[1]) === String(p.photo));
      if (at > 0) sh.getRange(at + 1, 4).setValue(false);
      return { action: p.action };
    }
    if (p.action === 'suggestion_status') {
      const sh = sheet_('Suggestions'); const v = sh.getDataRange().getValues();
      const at = v.findIndex((r, i) => i > 0 && (r[0] instanceof Date ? r[0].toISOString() : String(r[0])) === String(p.date));
      if (at > 0) sh.getRange(at + 1, 5).setValue(clean_(p.status, 30));
      return { action: p.action };
    }
    const photo = p.image ? savePhoto_(p.image, p.action + ' ' + (p.name || p.caption || '')) : '';
    if (p.action === 'product') {
      const name = clean_(p.name, 80);
      if (!name) throw new Error('Give the product a name.');
      const sh = sheet_('Menu');
      if (!sh.getRange(1, 5).getValue()) sh.getRange(1, 5, 1, 2).setValues([['Photo', 'Added']]).setFontWeight('bold');
      const v = sh.getDataRange().getValues();
      const at = v.findIndex((r, i) => i > 0 && String(r[0]).trim().toLowerCase() === name.toLowerCase());
      const price = Number(String(p.price || '').replace(/[^0-9.]/g, '')) || '';
      if (at > 0) {
        if (price) sh.getRange(at + 1, 2).setValue(price);
        if (p.desc) sh.getRange(at + 1, 3).setValue(safe_(clean_(p.desc, 300)));
        if (photo) sh.getRange(at + 1, 5).setValue(photo);
      } else {
        sh.appendRow([safe_(name), price, safe_(clean_(p.desc, 300)), false, photo, new Date()]);
        sh.getRange(sh.getLastRow(), 4).insertCheckboxes();
      }
      return { action: p.action, name: name, photo: photo };
    }
    if (p.action === 'photo') {
      if (!photo) throw new Error('Choose a photo.');
      sheet_('Gallery').appendRow([new Date(), photo, safe_(clean_(p.caption, 200)), true]);
      return { action: p.action, photo: photo };
    }
    const text = clean_(p.text, 3000);
    if (!text && !photo) throw new Error('Write the suggestion or add a photo.');
    sheet_('Suggestions').appendRow([new Date(), safe_(clean_(p.from, 40) || 'Admin'), safe_(text), photo, 'New']);
    const to = settings_()['Designer email'];
    if (to) { try { MailApp.sendEmail(to, businessName_() + ': new suggestion', text + (photo ? '\n\nPhoto: ' + photo : '')); } catch (err) { /* saved anyway */ } }
    return { action: p.action };
  } finally { lock.releaseLock(); }
}
/** Saves a data: URL image (already made small by the admin page) into the website photos folder; returns its link. */
function savePhoto_(dataUrl, name) {
  const file = saveFile_(dataUrl, name, /^image\/(jpeg|png|webp)$/, 'PHOTO_FOLDER', ' · Website photos', 8);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); // public, so the website can show it
  return 'https://lh3.googleusercontent.com/d/' + file.getId() + '=w1600';
}
/** Signatures and signed agreements: kept private in Aaron's Drive (only he can open the link). */
function savePrivate_(dataUrl, name, types, maxMb) {
  return saveFile_(dataUrl, name, types, 'AGREEMENT_FOLDER', ' · Signed agreements (private)', maxMb).getUrl();
}
function saveFile_(dataUrl, name, types, folderKey, folderName, maxMb) {
  const m = String(dataUrl).match(/^data:([\w.+\/-]+);base64,([\s\S]+)$/);
  if (!m || !types.test(m[1])) throw new Error('That file type is not allowed here.');
  if (m[2].length > maxMb * 1024 * 1024 * 1.37) throw new Error('That file is too big.');
  const props = PropertiesService.getScriptProperties();
  let folder = null;
  try { folder = props.getProperty(folderKey) && DriveApp.getFolderById(props.getProperty(folderKey)); } catch (err) { folder = null; }
  if (!folder) { folder = DriveApp.createFolder(businessName_() + folderName); props.setProperty(folderKey, folder.getId()); }
  const ext = m[1].split('/')[1].replace('jpeg', 'jpg');
  return folder.createFile(Utilities.newBlob(Utilities.base64Decode(m[2].replace(/\s/g, '')), m[1], clean_(name, 80).replace(/[^\w ·.-]/g, '') + '.' + ext));
}

// ---------- reading the sheet ----------
function sheet_(name) {
  const ss = ss_();
  let sh = ss.getSheetByName(name);
  if (!sh && TABS[name]) { // a tab added in a later version: make it rather than fail
    sh = ss.insertSheet(name);
    sh.appendRow(TABS[name]);
    sh.getRange(1, 1, 1, TABS[name].length).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  if (!sh) throw new Error('Run setup once: the "' + name + '" tab is missing.');
  return sh;
}
function setSetting_(name, value) {
  const sh = sheet_('Settings');
  const rows = sh.getDataRange().getValues();
  const at = rows.findIndex((r, i) => i > 0 && String(r[0]).trim() === name);
  if (at > 0) sh.getRange(at + 1, 2).setValue(safe_(value));
  else sh.appendRow([name, safe_(value)]);
}
function setPrice_(item, value) {
  const n = Number(String(value).replace(/[^0-9.]/g, ''));
  if (!n) return false;
  const sh = sheet_('Menu');
  const rows = sh.getDataRange().getValues();
  const at = rows.findIndex((r, i) => i > 0 && String(r[0]).trim().toLowerCase() === item.toLowerCase());
  if (at > 0) sh.getRange(at + 1, 2).setValue(n);
  else sh.appendRow([item, n, '', false]);
  return true;
}
/** Puts one answer onto the website. Returns a note for the Answers tab saying where it went. */
function apply_(id, answer) {
  const rule = APPLY[id];
  if (!rule) return '';
  if (rule.menu) return setPrice_(rule.menu, answer) ? 'Menu price: ' + rule.menu : '';
  const value = rule.value ? rule.value(answer) : answer;
  if (value == null) return '';
  setSetting_(rule.setting, value);
  if (rule.email) {
    const to = settings_()['Designer email'];
    if (to) { try { MailApp.sendEmail(to, businessName_() + ': website payment plan agreed', answer); } catch (err) { /* recorded anyway */ } }
  }
  return 'Settings: ' + rule.setting;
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
    photo: /^https:\/\//.test(String(r[4] || '')) ? String(r[4]) : '',
    added: !!r[5],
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
    const info = {};
    ['Online ordering', 'Pickup or delivery', 'Delivery areas and fee', 'Notice needed', 'Payment note', 'Area', 'Opening hours', 'Our story', 'Social'].forEach((k) => { if (s[k]) info[k] = s[k]; });
    const gallery = sheet_('Gallery').getDataRange().getValues().slice(1).filter((r) => r[1] && r[3] !== false && !/^(no|false)$/i.test(String(r[3])))
      .map((r) => ({ photo: String(r[1]), caption: String(r[2] || '') }));
    return ContentService.createTextOutput(JSON.stringify({ currency: CURRENCY, whatsapp: s['WhatsApp'] || '', items: menu_(), info: info, gallery: gallery })).setMimeType(ContentService.MimeType.JSON);
  }
  return page_('Inbox is running', '<p>This address records orders and answers for ' + esc_(businessName_()) + '.</p>');
}

function doPost(e) {
  const p = (e && e.parameter) || {};
  if (p.website) return page_('Thank you', '<p>Thank you.</p>'); // hidden field only bots fill in
  if (p.form === 'admin') return admin_(p);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (p.form === 'assistant') return saveAnswers_(p);
    if (p.form === 'log') return saveLog_(p);
    if (p.form === 'agreement') return saveAgreement_(p);
    if (p.form === 'agreement_copy') return saveAgreementCopy_(p);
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
  const fail = (msg) => page_('Your order wasn’t sent', '<p>' + esc_(msg) + '</p>' + (back ? '<p><a class="btn" target="_top" href="' + esc_(back) + 'order.html">Go back and fix it</a></p>' : '<p>Please go back and fix it.</p>'));
  if (/^off$/i.test(s['Online ordering'] || '')) return fail('Online ordering is closed right now. Please message us on WhatsApp to order.');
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
  // A reference no other order has (the lock in doPost stops two orders taking the same one at once).
  const used = {};
  sheet_('Orders').getDataRange().getValues().forEach((r) => (used[r[1]] = true));
  let ref = '';
  for (let tries = 0; !ref || used[ref]; tries++) ref = initials + '-' + Math.floor((tries < 50 ? 1000 : 10000) + Math.random() * (tries < 50 ? 9000 : 90000));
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
    let used = '';
    try { used = apply_(id, answer); } catch (err) { used = 'Not applied: ' + err.message; }
    const row = [new Date(), session, id, ask, safe_(answer), used];
    const at = rows.findIndex((r, i) => i > 0 && r[1] === session && r[2] === id);
    if (at > 0) sh.getRange(at + 1, 1, 1, 6).setValues([row]);
    else { sh.appendRow(row); rows.push([null, session, id]); }
  });
  if (!sh.getRange(1, 6).getValue()) sh.getRange(1, 6).setValue('Used on the website').setFontWeight('bold');
  return page_('Thank you', '<h1>Thank you!</h1><p>We received ' + count + ' answer' + (count === 1 ? '' : 's') + '. Aaron will use them to finish your website.</p><p class="muted">You can open the link again any time to change an answer.</p>');
}

/** The whole conversation with the assistant, message by message, in the Conversation tab. */
function saveLog_(p) {
  const session = clean_(p.session, 40) || 'unknown';
  let lines = [];
  try { lines = JSON.parse(p.lines || '[]'); } catch (err) { lines = []; }
  const rows = lines.slice(0, 200).map((l) => [l.at ? new Date(l.at) : new Date(), session, clean_(l.who, 20) === 'me' ? 'Owner' : 'Assistant', safe_(clean_(l.text, 1500))]);
  if (rows.length) {
    const sh = sheet_('Conversation');
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, 4).setValues(rows);
  }
  return page_('Saved', '<p>Saved ' + rows.length + ' messages.</p>');
}

/**
 * The website agreement, signed on the owner's phone (owner/agreement.html). The drawn signature is kept privately in
 * Aaron's Drive; the row keeps the name, plan, the wording's fingerprint and the time, and Aaron gets an email. A phone
 * that sends the same signing twice (it retries when offline) does not make a second row.
 */
function agreementRow_(name, signedAt) {
  const sh = sheet_('Agreements');
  if (!sh.getRange(1, 12).getValue()) sh.getRange(1, 12).setValue('Signed copy').setFontWeight('bold');
  const v = sh.getDataRange().getValues();
  const at = v.findIndex((r, i) => i > 0 && String(r[1]) === name && r[0] instanceof Date && Math.abs(r[0] - new Date(signedAt)) < 1000);
  return { sh: sh, row: at > 0 ? at + 1 : 0 };
}
function saveAgreement_(p) {
  const name = clean_(p.name, 80);
  if (!name) return page_('Not signed', '<p>Please type your name.</p>');
  const when = p.signed_at && !isNaN(new Date(p.signed_at)) ? new Date(p.signed_at) : new Date();
  const found = agreementRow_(safe_(name), when);
  if (found.row) return page_('Signed', '<p>Already saved. Thank you.</p>');
  let sig = '';
  try { sig = p.signature ? savePrivate_(p.signature, 'Signature ' + name, /^image\/png$/, 1) : ''; } catch (err) { sig = 'Not saved: ' + err.message; }
  found.sh.appendRow([when, safe_(name), safe_(clean_(p.business, 80)), safe_(clean_(p.plan, 120)),
    safe_(clean_(p.pay_day, 60)), Number(p.commitment) || 15000, 'v' + clean_(p.version, 10), clean_(p.fingerprint, 64), sig, clean_(p.device, 200), clean_(p.session, 40), 'Waiting for the copy']);
  setSetting_('Website agreement', 'Signed by ' + name + ' on ' + Utilities.formatDate(when, Session.getScriptTimeZone(), 'd MMM yyyy'));
  const to = settings_()['Designer email'];
  if (to) { try { MailApp.sendEmail(to, businessName_() + ': website agreement signed', name + ' signed the website agreement (version ' + clean_(p.version, 10) + ').\nPlan: ' + clean_(p.plan, 120) + '\nNext: send the invoice for the J$15,000 commitment fee.\nSignature: ' + sig + '\nThe signed PDF follows in a second email.'); } catch (err) { /* saved anyway */ } }
  return page_('Signed', '<p>Thank you. Your agreement is signed.</p>');
}
/** The signed agreement as a PDF, made on the owner's phone: saved privately in Drive, linked in the row, emailed to Aaron. */
function saveAgreementCopy_(p) {
  const name = clean_(p.name, 80);
  const when = p.signed_at && !isNaN(new Date(p.signed_at)) ? new Date(p.signed_at) : new Date();
  const found = agreementRow_(safe_(name), when);
  if (found.row && /^https?:\/\//.test(String(found.sh.getRange(found.row, 12).getValue()))) return page_('Saved', '<p>Already saved.</p>');
  const file = saveFile_(p.pdf, 'Website agreement - ' + name + ' - signed ' + Utilities.formatDate(when, Session.getScriptTimeZone(), 'yyyy-MM-dd'), /^application\/pdf$/, 'AGREEMENT_FOLDER', ' · Signed agreements (private)', 20);
  if (found.row) found.sh.getRange(found.row, 12).setValue(file.getUrl());
  else found.sh.appendRow([when, safe_(name), '', '', '', '', '', clean_(p.fingerprint, 64), '', '', '', file.getUrl()]);
  const to = settings_()['Designer email'];
  if (to) { try { MailApp.sendEmail(to, businessName_() + ': signed website agreement (PDF)', 'The signed agreement from ' + name + ' is attached, and saved in your Drive: ' + file.getUrl(), { attachments: [file.getBlob()] }); } catch (err) { /* saved anyway */ } }
  return page_('Saved', '<p>Saved.</p>');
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
