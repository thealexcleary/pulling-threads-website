// The parts of the voice note recorder that don't need a page, so they can be tested.
export const MAX_MS = 3 * 60_000;
export const MIN_MS = 2_000;
export const WARN_MS = 15_000;
export const MAX_BYTES = 15 * 1024 * 1024;

const BY_EXT: Record<string, string> = {
  m4a: 'audio/mp4', mp4: 'video/mp4', mp3: 'audio/mpeg', wav: 'audio/wav', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg',
  opus: 'audio/ogg', webm: 'audio/webm', mov: 'video/quicktime', qta: 'audio/quicktime', caf: 'audio/x-caf', amr: 'audio/amr', '3gp': 'video/3gpp', flac: 'audio/flac',
};

export const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// Chrome and Android record webm, iPhones mp4. An empty answer lets the browser choose.
export const pickType = (supported: (t: string) => boolean) =>
  ['audio/webm;codecs=opus', 'audio/mp4'].find(supported) ?? '';

const ext = (name: string) => name.toLowerCase().split('.').pop() ?? '';

// Phones often hand over a voice memo with no type at all, so fall back to its name.
export const typeOf = (file: { name: string; type: string }) =>
  /^(audio\/|video\/(mp4|webm|quicktime|3gpp))/.test(file.type) ? file.type : BY_EXT[ext(file.name)] ?? '';

export function fileProblem(file: { name: string; type: string; size: number }): string {
  if (!typeOf(file)) return "That isn't a sound file. A voice memo, MP3 or M4A will work.";
  if (!file.size) return 'That file is empty. Try another one.';
  if (file.size > MAX_BYTES) return "That one's too big. Keep it under 15 MB, about 3 minutes.";
  return '';
}

export const saveName = (type: string) =>
  `pulling-threads-voice-note.${/webm/.test(type) ? 'webm' : /mp4|m4a/.test(type) ? 'm4a' : 'audio'}`;

export const micProblem = (errorName: string) =>
  errorName === 'NotAllowedError' || errorName === 'SecurityError'
    ? 'We need your microphone for this. Allow it in your browser settings, or open this page in Safari or Chrome. You can also upload a voice memo.'
    : errorName === 'NotFoundError'
      ? "We can't find a microphone on this device. Upload a voice memo instead."
      : "The microphone wouldn't start. Close anything else that's using it and try again, or upload a voice memo.";

export const sendProblem = (code: string) =>
  ({
    busy: "Heaps of these are coming in right now. Give it an hour and try again.",
    size: "That one's too big to send. Keep it under 3 minutes.",
    format: "We can't read that kind of file. Try an M4A or MP3.",
    consent: 'Tick the box so we can play it.',
  } as Record<string, string>)[code] ?? "It didn't send. Your recording is still here, so try again or save it to your phone.";
