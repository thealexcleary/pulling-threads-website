import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('../src/data/transcripts/', import.meta.url);
const registry = JSON.parse(readFileSync(new URL('../src/data/registry.json', import.meta.url)));
const files = readdirSync(dir);

describe('transcripts', () => {
  it('has none for a hidden episode', () => {
    for (const r of registry.filter((r) => r.hidden)) expect(files).not.toContain(`${r.number}.json`);
    expect(files).not.toContain('59.json');
  });
  it('are named by episode number and hold [seconds, speaker, text]', () => {
    expect(files.length).toBeGreaterThan(90);
    for (const f of files) {
      expect(f).toMatch(/^[1-9]\d*\.json$/);
      let last = 0;
      for (const [t, who, text] of JSON.parse(readFileSync(new URL(f, dir)))) {
        if (t !== null) { expect(t).toBeGreaterThanOrEqual(last); last = t; }
        expect(typeof who).toBe('string');
        expect(text.trim()).not.toBe('');
      }
    }
  });
});
