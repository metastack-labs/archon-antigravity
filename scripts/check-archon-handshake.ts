/** Run the real Archon installer's initialize check without installing a plugin or running a turn.
 * The supplied Archon checkout must have its provider-contract and paths dependencies available.
 * Usage: bun scripts/check-archon-handshake.ts /path/to/Archon /absolute/plugin/executable
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [source, executable] = process.argv.slice(2);
if (!source || !executable) {
  throw new Error('Usage: bun scripts/check-archon-handshake.ts <Archon checkout> <plugin executable>');
}
const installer = await import(pathToFileURL(resolve(
  source, 'packages/core/src/providers/inspect-provider-plugin.ts'
)).href);
const descriptor: unknown = await installer.inspectProviderPlugin(resolve(executable));
console.log(JSON.stringify(descriptor, null, 2));
