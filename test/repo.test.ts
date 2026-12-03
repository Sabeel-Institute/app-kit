import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');
const json = (path: string) => JSON.parse(read(path)) as Record<string, Record<string, string>>;

describe('the repository', () => {
  // npm prepares a git dependency (installs every devDependency in a clone,
  // React Native included) when its manifest has workspaces or one of these
  // scripts. The apps install app-kit from git; they must get its files only.
  it('gives npm nothing to prepare when an app installs it from git', () => {
    const root = json('package.json');
    expect(root.workspaces).toBeUndefined();
    const lifecycle = ['preinstall', 'install', 'postinstall', 'build', 'prepack', 'prepare'];
    expect(Object.keys(root.scripts).filter((s) => lifecycle.includes(s))).toEqual([]);
  });

  // The harness lists its packages for autolinking; npm installs them from
  // the root. One version of each, or the harness builds what it does not test.
  it("lists the harness's packages at the root's versions", () => {
    const root = json('package.json').devDependencies;
    const harness = json('harness/package.json').dependencies;
    for (const [name, version] of Object.entries(harness)) expect([name, root[name]]).toEqual([name, version]);
  });

  // `npm run setup` applies patches/; a bare `npm ci` does not, and every
  // phone check would then run the library unpatched.
  it('runs the library with patches/ applied', () => {
    const parser = read(
      'node_modules/react-native-enriched-html/android/src/main/java/com/swmansion/enriched/common/parser/EnrichedParser.java',
    );
    expect(parser).toContain('public static synchronized <T> Spanned fromHtml(');
  });
});
