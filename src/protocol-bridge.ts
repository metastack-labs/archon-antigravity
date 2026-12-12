import type { PluginIO } from '@archon/provider-contract/plugin';
import { PROVIDER_PLUGIN_PROTOCOL } from '@archon/provider-contract/plugin/wire';

/**
 * Protocol 6 is native. Protocol 5 lacks credential request data and rotation, which
 * this provider does not consume (its credential catalog is empty). Protocol 4 also
 * carries node prompts and output schemas in nodeConfig; args.ts handles those copies.
 * No protocol-5-only refused tool update is emitted. Independent pinned hosts exercise
 * these subsets over streams and compiled stdio. Only initialize is rewritten.
 */
export const BRIDGED_PROTOCOLS: readonly number[] = [4, 5];

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonObject)
    : undefined;
}

/** The `_meta.archon` object under `params.clientCapabilities` or `result.agentCapabilities`. */
function archonMeta(message: JsonObject, body: 'params' | 'result', key: string): JsonObject | undefined {
  return asObject(asObject(asObject(asObject(message[body])?.[key])?._meta)?.archon);
}

/** Rewrites complete lines of a byte stream; a line `rewrite` leaves alone passes unchanged. */
function lineRewriter(
  rewrite: (line: string) => string | undefined
): TransformStream<Uint8Array, Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffered: Uint8Array[] = [];
  const emit = (controller: TransformStreamDefaultController<Uint8Array>, line: Uint8Array): void => {
    let replaced: string | undefined;
    try {
      replaced = rewrite(decoder.decode(line));
    } catch {
      replaced = undefined;
    }
    controller.enqueue(replaced === undefined ? line : encoder.encode(replaced));
  };
  const join = (parts: Uint8Array[]): Uint8Array => {
    const joined = new Uint8Array(parts.reduce((size, part) => size + part.byteLength, 0));
    let offset = 0;
    for (const part of parts) {
      joined.set(part, offset);
      offset += part.byteLength;
    }
    return joined;
  };
  return new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller): void {
      let start = 0;
      for (let index = 0; index < chunk.length; index++) {
        if (chunk[index] !== 10) continue;
        // The newline stays with its line.
        buffered.push(chunk.subarray(start, index + 1));
        emit(controller, buffered.length === 1 && buffered[0] ? buffered[0] : join(buffered));
        buffered = [];
        start = index + 1;
      }
      if (start < chunk.length) buffered.push(chunk.subarray(start));
    },
    flush(controller): void {
      if (buffered.length > 0) controller.enqueue(join(buffered));
    },
  });
}

/**
 * Wraps the plugin's stdio so a host on a bridged protocol completes the handshake. A host
 * on the plugin's own protocol, or on one that is not bridged, sees no change.
 */
export function bridgeProtocol(io: PluginIO): PluginIO {
  /** JSON-RPC ids of `initialize` requests from a bridged host, with the protocol each named. */
  const bridged = new Map<string | number, number>();

  const incoming = lineRewriter(line => {
    if (!line.includes('"initialize"')) return undefined;
    const message = asObject(JSON.parse(line));
    if (message?.method !== 'initialize') return undefined;
    const id = message.id;
    const meta = archonMeta(message, 'params', 'clientCapabilities');
    const protocol = meta?.protocol;
    if (
      meta === undefined ||
      typeof protocol !== 'number' ||
      !BRIDGED_PROTOCOLS.includes(protocol) ||
      (typeof id !== 'string' && typeof id !== 'number')
    ) {
      return undefined;
    }
    bridged.set(id, protocol);
    meta.protocol = PROVIDER_PLUGIN_PROTOCOL;
    return `${JSON.stringify(message)}\n`;
  });

  const outgoing = lineRewriter(line => {
    if (bridged.size === 0 || !line.includes('"agentCapabilities"')) return undefined;
    const message = asObject(JSON.parse(line));
    const id = message?.id;
    if (message === undefined || (typeof id !== 'string' && typeof id !== 'number')) return undefined;
    const protocol = bridged.get(id);
    const meta = archonMeta(message, 'result', 'agentCapabilities');
    if (protocol === undefined || meta === undefined) return undefined;
    bridged.delete(id);
    meta.protocol = protocol;
    return `${JSON.stringify(message)}\n`;
  });

  // Each pipe ends when its source does; a failure reaches the reader of the other end.
  void (io.readable as ReadableStream<Uint8Array>).pipeTo(incoming.writable).catch(() => undefined);
  void outgoing.readable.pipeTo(io.writable).catch(() => undefined);
  return { readable: incoming.readable, writable: outgoing.writable };
}
