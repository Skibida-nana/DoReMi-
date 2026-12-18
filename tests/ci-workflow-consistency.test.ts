import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const readWorkflow = (name: string) =>
  fs.readFileSync(path.join(root, '.github', 'workflows', name), 'utf8');

test('All Windows CI workflows use shared SQLite verification and avoid obsolete inline probes', () => {
  const workflows = ['build-windows.yml', 'release-windows.yml'];

  for (const wf of workflows) {
    const content = readWorkflow(wf);
    assert.match(content, /npm run verify:sqlite/, `${wf} must use shared npm run verify:sqlite`);
    assert.match(content, /npm run ensure:electron/, `${wf} must run npm run ensure:electron`);
    assert.match(content, /npm run doctor/, `${wf} must run npm run doctor`);
    assert.match(content, /npm run lint/, `${wf} must run npm run lint`);
    assert.match(content, /npm run build/, `${wf} must run npm run build`);

    assert.doesNotMatch(content, /\$electronExe\s*=/, `${wf} must not contain obsolete inline $electronExe probe`);
    assert.doesNotMatch(content, /SQLITE_ELECTRON_ABI_OK/, `${wf} must not contain obsolete SQLITE_ELECTRON_ABI_OK probe`);
    assert.doesNotMatch(
      content,
      /better-sqlite3 still failed to load in Electron after rebuild/,
      `${wf} must not contain obsolete inline rebuild error`
    );
  }
});

test('Build Windows and Release Windows enforce separation of responsibilities', () => {
  const buildWf = readWorkflow('build-windows.yml');
  const releaseWf = readWorkflow('release-windows.yml');

  assert.doesNotMatch(buildWf, /softprops\/action-gh-release/, 'build-windows.yml must never publish GitHub Releases');
  assert.match(releaseWf, /sync-version\.mjs --check/, 'release-windows.yml must validate version/lockfile sync');
  assert.match(releaseWf, /release-preflight\.mjs/, 'release-windows.yml must run release-preflight.mjs');
  assert.match(
    releaseWf,
    /if:\s*github\.event_name == 'push' && startsWith\(github\.ref, 'refs\/tags\/'\)/,
    'release-windows.yml must only create Draft Release on tag-triggered runs'
  );
});
