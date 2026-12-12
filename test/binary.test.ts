import { expect, test } from 'bun:test';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveAgyBinary } from '../src/binary';

test('resolves explicit files/directories with spaces and refuses a bad pin', () => {
  const home = mkdtempSync(join(tmpdir(), 'agy home '));
  try {
    const directory = join(home, 'cli folder');
    mkdirSync(directory);
    const binary = join(directory, process.platform === 'win32' ? 'agy.exe' : 'agy');
    writeFileSync(binary, 'synthetic executable');
    expect(resolveAgyBinary(undefined, { AGY_BIN_PATH: binary })).toEqual({ path: binary, source: 'env' });
    expect(resolveAgyBinary(directory, {})).toEqual({ path: binary, source: 'config' });
    expect(() => resolveAgyBinary(binary, { AGY_BIN_PATH: join(home, 'missing') })).toThrow('does not exist');
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test.skipIf(process.platform === 'win32')('finds agy on PATH or the POSIX default install under HOME', () => {
  const home = mkdtempSync(join(tmpdir(), 'agy home '));
  try {
    const directory = join(home, '.local', 'bin');
    mkdirSync(directory, { recursive: true });
    const binary = join(directory, 'agy');
    writeFileSync(binary, '#!/bin/sh\nexit 0\n');
    chmodSync(binary, 0o755);
    expect(resolveAgyBinary(undefined, { HOME: home, PATH: '' })).toEqual({ path: binary, source: 'default-install' });
    expect(resolveAgyBinary(undefined, { HOME: home, PATH: directory })).toEqual({ path: binary, source: 'path' });
  } finally { rmSync(home, { recursive: true, force: true }); }
});
