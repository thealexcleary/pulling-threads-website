// Runs apps-script/Code.gs against a pretend Drive and sheet.
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync('apps-script/Code.gs', 'utf8');
let files, rows, runs, broken, gs;

beforeEach(() => {
  files = []; rows = [['When', 'Email']]; runs = null; broken = false;
  const cache = new Map();
  gs = vm.createContext({
    console: { error() {} },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ setMimeType: () => JSON.parse(t) }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'inbox' }) },
    Utilities: { base64Decode: (d) => Buffer.from(d, 'base64'), newBlob: (data, mime, name) => ({ data, mime, name }) },
    DriveApp: { getFolderById: () => ({ createFile: (blob) => {
      if (broken) throw new Error('Drive is down');
      const f = { ...blob, setDescription: (d) => { f.about = JSON.parse(d); } };
      files.push(f);
      return f;
    } }) },
    SpreadsheetApp: { openById: () => ({ insertSheet: () => { runs = []; return runSheet(); }, getSheetByName: (n) => n === 'Run club' ? (runs && runSheet()) : ({
      getLastRow: () => rows.length, getRange: () => ({ getValues: () => rows.map((r) => [r[1]]) }), appendRow: (r) => rows.push(r) }) }) },
  });
  vm.runInContext(code, gs);
});

const runSheet = () => ({
  getLastRow: () => runs.length, appendRow: (r) => runs.push(r),
  getRange: (r) => ({ getValues: () => runs.map((x) => [x[1]]), setValues: (v) => { runs[r - 1] = v[0]; } }),
});
const post = (p) => gs.doPost({ postData: { contents: typeof p === 'string' ? p : JSON.stringify(p) } });
const note = (extra) => ({ type: 'voice', id: 'abcd1234-1', mime: 'audio/webm;codecs=opus', data: Buffer.from('hello').toString('base64'), consent: true, name: 'Dave', contact: '', website: '', ...extra });

describe('voice notes', () => {
  it('saves the recording and who sent it', () => {
    expect(post(note())).toEqual({ ok: true, id: 'abcd1234-1' });
    expect(files[0].data.toString()).toBe('hello');
    expect(files[0].mime).toBe('audio/webm');
    expect(files[0].about).toMatchObject({ id: 'abcd1234-1', name: 'Dave', consent: true });
  });
  it('saves it once when the phone sends it twice', () => {
    post(note());
    expect(post(note()).ok).toBe(true);
    expect(files).toHaveLength(1);
  });
  it.each([
    ['consent', { consent: false }], ['consent', { consent: 'yes' }], ['format', { mime: 'text/html' }], ['format', { mime: 'image/png' }],
    ['empty', { data: '' }], ['size', { data: 'A'.repeat(21 * 1024 * 1024) }], ['spam', { website: 'http://spam' }], ['id', { id: '../x' }],
  ])('turns away: %s', (error, extra) => {
    expect(post(note(extra))).toEqual({ ok: false, error });
    expect(files).toHaveLength(0);
  });
  it('never says ok when Drive fails', () => {
    broken = true;
    expect(post(note())).toEqual({ ok: false, error: 'server' });
    broken = false;
    expect(post(note()).ok).toBe(true);
  });
  it('stops at 30 an hour', () => {
    for (let i = 0; i < 30; i++) expect(post(note({ id: `note-number-${i}` })).ok).toBe(true);
    expect(post(note({ id: 'one-too-many' }))).toEqual({ ok: false, error: 'busy' });
  });
  it('survives rubbish', () => {
    expect(post('not json')).toEqual({ ok: false, error: 'server' });
    expect(post({ type: 'other' })).toEqual({ ok: false, error: 'type' });
  });
});

describe('merch emails', () => {
  it('adds an email once', () => {
    expect(post({ type: 'merch', email: ' Dave@Example.com ' })).toEqual({ ok: true });
    expect(post({ type: 'merch', email: 'dave@example.com' })).toEqual({ ok: true });
    expect(rows).toHaveLength(2);
    expect(rows[1][1]).toBe('dave@example.com');
  });
  it('takes a plus address, turns away nonsense and spreadsheet formulas', () => {
    expect(post({ type: 'merch', email: 'dave+pt@example.com' }).ok).toBe(true);
    for (const email of ['', 'dave', '=HYPERLINK("x")@a.com', '+1@a.com']) expect(post({ type: 'merch', email })).toEqual({ ok: false, error: 'email' });
  });
});

describe('run club', () => {
  const runner = (extra) => ({ type: 'runclub', name: 'Dave', mobile: '0400 000 000', email: 'Dave@example.com', contact: 'Shaz', contactMobile: '+61 400 000 001', website: '', ...extra });
  it('makes the tab the first time and keeps the 0 on the mobile', () => {
    expect(post(runner())).toEqual({ ok: true });
    expect(runs[0]).toContain('Emergency contact');
    expect(runs[1].slice(1)).toEqual(['dave@example.com', "'Dave", "'0400 000 000", "'Shaz", "'+61 400 000 001"]);
    expect(rows).toHaveLength(1);
  });
  it('signing up again fixes the details instead of adding a second row', () => {
    post(runner());
    post(runner({ mobile: '0400 000 009' }));
    expect(runs).toHaveLength(2);
    expect(runs[1][3]).toBe("'0400 000 009");
  });
  it.each([['name', { name: ' ' }], ['mobile', { mobile: '123' }], ['mobile', { mobile: 'call me 0400000000' }], ['email', { email: 'dave' }],
    ['contact', { contact: '' }], ['contactMobile', { contactMobile: '' }], ['spam', { website: 'x' }]])('turns away: %s', (error, extra) => {
    expect(post(runner(extra))).toEqual({ ok: false, error });
    expect(runs).toBe(null);
  });
  it("a name can't be a spreadsheet formula", () => {
    post(runner({ name: '=IMPORTXML("x")' }));
    expect(runs[1][2][0]).toBe("'");
  });
});
