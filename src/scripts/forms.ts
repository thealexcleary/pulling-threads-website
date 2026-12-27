// Sends to our Google Apps Script (apps-script/Code.gs). Resolves only when it says the thing is saved.
export class SendError extends Error {
  constructor(public code: string) { super(code); }
}

export async function send(endpoint: string, payload: object, timeoutMs = 120_000): Promise<void> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  try {
    // text/plain on purpose: anything else makes the browser ask permission first, which Apps Script can't answer
    const res = await fetch(endpoint, { method: 'POST', body: JSON.stringify(payload), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: abort.signal });
    const answer = await res.json();
    if (answer?.ok !== true) throw new SendError(String(answer?.error ?? 'server'));
  } catch (e) {
    throw e instanceof SendError ? e : new SendError('network');
  } finally {
    clearTimeout(timer);
  }
}
