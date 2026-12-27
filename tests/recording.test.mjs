import { describe, it, expect, vi, afterEach } from 'vitest';
import { clock, fileProblem, pickType, sendProblem, typeOf } from '../src/scripts/recording.ts';
import { send } from '../src/scripts/forms.ts';

describe('recording', () => {
  it('shows time as m:ss', () => {
    expect([0, 9_900, 65_000, 180_000].map(clock)).toEqual(['0:00', '0:09', '1:05', '3:00']);
  });
  it('records webm where it can, mp4 on older iPhones, and lets the browser choose otherwise', () => {
    expect(pickType(() => true)).toBe('audio/webm;codecs=opus');
    expect(pickType((t) => t === 'audio/mp4')).toBe('audio/mp4');
    expect(pickType(() => false)).toBe('');
  });
  it('takes a voice memo that arrives without a type', () => {
    expect(typeOf({ name: 'New Recording 4.M4A', type: '' })).toBe('audio/mp4');
    expect(typeOf({ name: 'x', type: 'audio/x-m4a' })).toBe('audio/x-m4a');
  });
  it('turns away files we could not play', () => {
    expect(fileProblem({ name: 'cv.pdf', type: 'application/pdf', size: 10 })).toMatch(/sound file/);
    expect(fileProblem({ name: 'a.m4a', type: '', size: 0 })).toMatch(/empty/);
    expect(fileProblem({ name: 'a.m4a', type: '', size: 16 * 1024 * 1024 })).toMatch(/too big/);
    expect(fileProblem({ name: 'a.m4a', type: '', size: 900_000 })).toBe('');
  });
  it('always has something to say when sending fails', () => {
    expect(sendProblem('busy')).toMatch(/hour/);
    expect(sendProblem('anything else')).toMatch(/still here/);
  });
});

describe('send', () => {
  afterEach(() => vi.unstubAllGlobals());
  const answer = (body) => vi.stubGlobal('fetch', vi.fn(async () => new Response(body)));

  it('is happy only when the script says it is saved', async () => {
    answer('{"ok":true}');
    await expect(send('https://x', {})).resolves.toBeUndefined();
  });
  it.each([['{"ok":false,"error":"busy"}', 'busy'], ['{}', 'server'], ['<html>Google error page</html>', 'network']])(
    'fails on %s', async (body, code) => {
      answer(body);
      await expect(send('https://x', {})).rejects.toMatchObject({ code });
    });
  it('fails when there is no connection', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    await expect(send('https://x', {})).rejects.toMatchObject({ code: 'network' });
  });
});
