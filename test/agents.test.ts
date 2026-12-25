import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('AGENTS.md', () => {
  // Codex reads no CLAUDE.md, and Claude Code reads AGENTS.md only where there
  // is none; both follow a short file better, and Codex stops at 32 KiB. The
  // apps are held to the same by ci-tools' check-app.
  it('is the one short file of instructions', () => {
    expect(existsSync('CLAUDE.md')).toBe(false);
    const text = readFileSync('AGENTS.md', 'utf8');
    expect(text.split('\n').length).toBeLessThanOrEqual(200);
    expect(Buffer.byteLength(text)).toBeLessThanOrEqual(25_000);
  });
});
