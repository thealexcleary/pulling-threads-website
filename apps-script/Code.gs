// Receives voice notes and merch emails from pullingthreads.com.au. Runs in alex@alexcleary.com's Google account.
// Setup: docs/forms-setup.md. It can only add: a file to the _Inbox folder, or a row to the merch sheet.
// The site shows "sent" only when this answers {ok: true}, so never say ok unless it's really saved.
const VOICE_FOLDER = 'Pulling Threads Voice Notes';
const SHEET_ID = '1yMZrN3Q5LouYh8VR9RlhoN7NSG9VIL8j369yjU578TM';
const HOURLY_CAP = 30;
const MAX_BYTES = 15 * 1024 * 1024;
const RECORDING = /^(audio\/[\w.+-]+|video\/(mp4|webm|quicktime|3gpp))$/;

// Run this once from the toolbar: it approves the permissions and finds the folder.
function setup() {
  const found = DriveApp.getFoldersByName(VOICE_FOLDER);
  if (!found.hasNext()) throw new Error('No folder called "' + VOICE_FOLDER + '" in this Drive. Is this alex@alexcleary.com?');
  const inboxes = found.next().getFoldersByName('_Inbox');
  if (!inboxes.hasNext()) throw new Error('There is no _Inbox folder inside "' + VOICE_FOLDER + '".');
  PropertiesService.getScriptProperties().setProperty('INBOX_ID', inboxes.next().getId());
  Logger.log('All good. Merch sheet: ' + sheet_().getName() + '. Now deploy it.');
}

function doPost(e) {
  let answer;
  try {
    const p = JSON.parse(e.postData.contents);
    if (p.website) answer = no_('spam');   // a hidden field people never see
    else if (p.type === 'voice') answer = locked_(function () { return voice_(p); });
    else if (p.type === 'merch') answer = locked_(function () { return merch_(p); });
    else answer = no_('type');
  } catch (err) {
    console.error(err);
    answer = no_('server');
  }
  return ContentService.createTextOutput(JSON.stringify(answer)).setMimeType(ContentService.MimeType.JSON);
}

function voice_(p) {
  const id = String(p.id || '');
  const mime = String(p.mime || '').split(';')[0].trim().toLowerCase();
  const data = String(p.data || '');
  if (!/^[\w-]{8,40}$/.test(id)) return no_('id');
  if (p.consent !== true) return no_('consent');
  if (!RECORDING.test(mime)) return no_('format');
  if (!data) return no_('empty');
  if (data.length * 0.75 > MAX_BYTES) return no_('size');

  const cache = CacheService.getScriptCache();
  if (cache.get('v:' + id)) return { ok: true, id: id };   // sent again after a dropped connection: already saved
  if (full_('voice')) return no_('busy');

  const inbox = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('INBOX_ID'));
  const file = inbox.createFile(Utilities.newBlob(Utilities.base64Decode(data), mime, id));
  file.setDescription(JSON.stringify({
    id: id, name: text_(p.name, 60), contact: text_(p.contact, 120), consent: true, sent: new Date().toISOString(),
  }));
  cache.put('v:' + id, '1', 21600);
  count_('voice');
  return { ok: true, id: id };
}

function merch_(p) {
  const email = text_(p.email, 200).toLowerCase();
  if (!/^[^\s@=+]+(\+[^\s@]*)?@[^\s@]+\.[^\s@]{2,}$/.test(email)) return no_('email');
  const sheet = sheet_();
  const rows = sheet.getLastRow();
  const have = rows ? sheet.getRange(1, 2, rows, 1).getValues() : [];
  if (have.some(function (r) { return String(r[0]).toLowerCase() === email; })) return { ok: true };
  if (full_('merch')) return no_('busy');
  sheet.appendRow([new Date(), email]);
  count_('merch');
  return { ok: true };
}

function sheet_() { return SpreadsheetApp.openById(SHEET_ID).getSheetByName('Signups'); }
function no_(error) { return { ok: false, error: error }; }
function text_(v, max) { return String(v || '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, max); }
function hour_(what) { return what + ':' + Math.floor(Date.now() / 3600000); }
function full_(what) { return Number(CacheService.getScriptCache().get(hour_(what)) || 0) >= HOURLY_CAP; }
function count_(what) {
  const cache = CacheService.getScriptCache();
  cache.put(hour_(what), String(Number(cache.get(hour_(what)) || 0) + 1), 3600);
}
function locked_(work) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try { return work(); } finally { lock.releaseLock(); }
}
