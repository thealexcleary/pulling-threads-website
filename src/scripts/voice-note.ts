import { send, SendError } from './forms';
import { MAX_MS, MIN_MS, WARN_MS, clock, fileProblem, micProblem, pickType, saveName, sendProblem, typeOf } from './recording';

const root = document.querySelector<HTMLElement>('.vn')!;
const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
const form = $<HTMLFormElement>('form');
const audio = $<HTMLAudioElement>('audio');
const err = $('.vn-err');
const upload = $('.vn-upload');
const sendBtn = $<HTMLButtonElement>('.vn-send');
const saveLink = $<HTMLAnchorElement>('.vn-save');
const canRecord = !!navigator.mediaDevices?.getUserMedia && 'MediaRecorder' in window;

let note: { blob: Blob; type: string; id: string } | null = null;
let recorder: MediaRecorder | null = null;
let asking = false;
let sending = false;

const say = (message = '') => { err.textContent = message; };

function show(step: string) {
  root.querySelectorAll<HTMLElement>('.vn-step').forEach((el) => { el.hidden = el.dataset.step !== step; });
  upload.hidden = step !== 'start';
  root.dataset.at = step;
}

function start() {
  note = null;
  audio.pause();
  if (audio.src) URL.revokeObjectURL(audio.src);
  audio.removeAttribute('src');
  saveLink.hidden = true;
  say(canRecord ? '' : "This browser won't let us use your microphone. Open this page in Safari or Chrome, or upload a voice memo.");
  show('start');
  root.classList.toggle('no-mic', !canRecord);
}

function review(blob: Blob, type: string, what: string, name: string) {
  note = { blob, type, id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 12)}` };
  audio.src = URL.createObjectURL(blob);
  saveLink.href = audio.src;
  saveLink.download = name;
  $('.vn-what').textContent = what;
  show('review');
}

async function record() {
  if (!canRecord || recorder || asking) return;
  say();
  asking = true;
  $('[data-step="start"] .vn-big').textContent = 'Allow the microphone';
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
  } catch (e) {
    say(micProblem((e as Error).name));
    return;
  } finally {
    asking = false;
    $('[data-step="start"] .vn-big').textContent = 'Tap to record';
  }
  const mimeType = pickType((t) => MediaRecorder.isTypeSupported(t));
  const chunks: Blob[] = [];
  const rec = new MediaRecorder(stream, { ...(mimeType && { mimeType }), audioBitsPerSecond: 128_000 });
  recorder = rec;
  const began = performance.now();
  const tick = setInterval(() => {
    const ms = performance.now() - began;
    const left = Math.ceil((MAX_MS - ms) / 1000);
    $('.vn-time').textContent = clock(Math.min(ms, MAX_MS));
    $('.vn-left').textContent = left * 1000 <= WARN_MS ? `${Math.max(left, 0)} seconds left` : 'Tap to stop';
    if (ms >= MAX_MS && rec.state !== 'inactive') rec.stop();
  }, 200);
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  // also runs when the phone takes the microphone away (a call, a locked screen), so nothing said is lost
  rec.onstop = () => {
    clearInterval(tick);
    stream.getTracks().forEach((t) => t.stop());
    recorder = null;
    const ms = performance.now() - began;
    const type = rec.mimeType || mimeType || 'audio/mp4';
    const blob = new Blob(chunks, { type });
    if (ms < MIN_MS || !blob.size) {
      start();
      say('That was a bit short. Have another go.');
      return;
    }
    review(blob, type, `Listen back (${clock(Math.min(ms, MAX_MS))})`, saveName(type));
  };
  $('.vn-time').textContent = '0:00';
  $('.vn-left').textContent = 'Tap to stop';
  rec.start();
  show('recording');
  $('.vn-rec.is-on').focus();
}

const toBase64 = (blob: Blob) => new Promise<string>((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => done(String(reader.result).split(',')[1] ?? '');
  reader.onerror = () => fail(new SendError('network'));
  reader.readAsDataURL(blob);
});

$('.vn-open').addEventListener('click', () => {
  $('.vn-intro').hidden = true;
  $('.vn-panel').hidden = false;
  $('.vn-open').setAttribute('aria-expanded', 'true');
  $('.vn-rec').focus();
});
$('.vn-rec:not(.is-on)').addEventListener('click', record);
$('.vn-rec.is-on').addEventListener('click', () => { if (recorder && recorder.state !== 'inactive') recorder.stop(); });
$('.vn-again').addEventListener('click', () => { if (!sending) start(); });
$('.vn-another').addEventListener('click', () => { form.reset(); start(); });

$<HTMLInputElement>('.vn-upload input').addEventListener('change', (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const problem = fileProblem(file);
  say(problem);
  if (!problem) review(file, typeOf(file), file.name, file.name);
  input.value = '';
});

$('.vn-playbtn').addEventListener('click', () => {
  if (audio.paused) audio.play().catch(() => say("This browser can't play that file, but you can still send it."));
  else { audio.pause(); audio.currentTime = 0; }
});
for (const ev of ['play', 'pause', 'ended']) audio.addEventListener(ev, () => {
  $('.vn-playbtn').classList.toggle('is-playing', !audio.paused);
  $('.vn-playbtn').setAttribute('aria-label', audio.paused ? 'Play your recording' : 'Stop');
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!note || sending) return;
  const data = new FormData(form);
  sending = true;
  say();
  audio.pause();
  sendBtn.disabled = true;
  sendBtn.textContent = 'Sending, hang on';
  try {
    if (!root.dataset.endpoint) throw new SendError('off');
    await send(root.dataset.endpoint, {
      type: 'voice', id: note.id, mime: note.type, data: await toBase64(note.blob), consent: data.get('consent') === 'on',
      name: data.get('name'), contact: data.get('contact'), website: data.get('website'),
    });
    note = null;
    show('sent');
    $('[data-step="sent"]').focus();
  } catch (e2) {
    say(sendProblem((e2 as SendError).code));
    saveLink.hidden = false;
  } finally {
    sending = false;
    sendBtn.disabled = false;
    sendBtn.textContent = 'Send it';
  }
});

window.addEventListener('beforeunload', (e) => { if (note || recorder) e.preventDefault(); });

start();
