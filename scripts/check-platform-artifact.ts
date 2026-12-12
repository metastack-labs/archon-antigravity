/** Compare with the pinned official installer's asset selector and initialize probe.
 * Usage: bun scripts/check-platform-artifact.ts <official Archon source> <dist directory>
 * This never registers a provider, reads an account, or runs a model turn.
 */
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { assetName, hostTarget } from './build';

const [source, directory] = process.argv.slice(2);
if (!source || !directory) throw new Error('Expected official source and artifact directory');
const load = (path: string): Promise<Record<string, (...args: string[]) => any>> => import(pathToFileURL(resolve(source, path)).href);
const { releaseAsset } = await load('packages/paths/src/release-asset.ts');
const { inspectProviderPlugin } = await load('packages/core/src/providers/inspect-provider-plugin.ts');
const target = hostTarget();
const name = assetName(target);
assert.equal(name, releaseAsset('archon-provider-agy', `bun-${target}`));
// Check both Mac names even when this runs on Linux. Native acceptance is host-only.
for (const mac of ['darwin-arm64', 'darwin-x64'] as const) {
  assert.equal(assetName(mac), releaseAsset('archon-provider-agy', `bun-${mac}`));
}
const executable = resolve(directory, name);
const digest = createHash('sha256').update(readFileSync(executable)).digest('hex');
assert.ok(readFileSync(join(directory, 'checksums.txt'), 'utf8').split('\n')
  .includes(`${digest}  ${basename(executable)}`));
const descriptor = await inspectProviderPlugin(executable);
assert.equal(descriptor.protocol, 6);
assert.equal(descriptor.id, 'agy');
console.log(JSON.stringify({ target, name, sha256: digest, descriptor }, null, 2));
