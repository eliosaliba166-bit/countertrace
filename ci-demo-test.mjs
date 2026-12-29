import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('CI demo creates local branches and CLI blocks bad change then accepts repair', () => {
  const root = path.dirname(fileURLToPath(import.meta.url));
  const bash = 'C:/Program Files/Git/usr/bin/bash.exe';
  const cli = path.join(root, 'countertrace-cli.mjs').replaceAll('\\', '/');
  const command = `demo=$(bash ci-demo/make-demo-branches.sh) || exit 9; cd "$demo" || exit 9; node "$(cygpath -u '${cli}')" scan . --all; main=$?; git switch -q bad-change; node "$(cygpath -u '${cli}')" scan . --all; bad=$?; git switch -q fixed-change; node "$(cygpath -u '${cli}')" scan . --all; fixed=$?; printf 'DEMO_CODES main=%s bad=%s fixed=%s\\n' "$main" "$bad" "$fixed"; test "$main" -eq 0 && test "$bad" -eq 1 && test "$fixed" -eq 0`;
  const result = spawnSync(bash, ['-c', command], { cwd: root, encoding: 'utf8', timeout: 30000, windowsHide: true });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /"COUNTEREXAMPLE_FOUND": 1/);
  assert.match(result.stdout, /"VERIFIED_WITHIN_BOUNDS": 1/);
  assert.match(result.stdout, /DEMO_CODES main=0 bad=1 fixed=0/);
});
