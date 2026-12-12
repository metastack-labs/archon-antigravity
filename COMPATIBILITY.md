# Archon compatibility

This document records the original protocol update validation. The subsequent
Linux release is `metastack-v0.1.0-protocol6`; see [MACOS.md](MACOS.md) for the
macOS extension and its separate native candidate/release process. Historical
pre-publication and platform caveats below describe that original check.

Validated on Linux x64, 2026-12-12. No global binaries, provider registrations,
account selections or model defaults were changed. No model turn was sent.

## Three separate versions

| Component | Pinned identity | Meaning |
| --- | --- | --- |
| Latest stable and locally installed Archon | [v0.19.0](https://github.com/coleam00/Archon/releases/tag/v0.19.0), commit `f94d0e8e400abdd44dd9cbfdc1fe65e7faf582fc` | Host application release, published 2026-12-10 |
| Provider plugin API | [protocol 6](https://github.com/coleam00/Archon/blob/f94d0e8e400abdd44dd9cbfdc1fe65e7faf582fc/packages/provider-contract/src/plugin/wire.ts) | Internal Archon wire contract; ACP itself remains version 1 |
| Installed Antigravity CLI | `agy --version`: `1.5.25` | Independent Google subprocess CLI version |

The plugin's own package version remains `0.1.0`; this checkout is not a published
protocol-6 release. Archon and `agy` version numbers do not identify the provider API.
The installed Archon already matches latest stable, so no alternate host binary or
global upgrade was needed. A separate pinned official source tree was used for validation.

## Failure and fix

The upstream plugin at `8500adc720923fb4725c4cef731495f94560c581` uses a protocol-5
contract. Archon 0.19.0 refuses it during installation, before any turn:

```text
PluginProtocolMismatchError: Plugin agy, line 1: plugin speaks protocol 5; this Archon speaks protocol 6
```

The [0.19 upgrade guide](https://github.com/coleam00/Archon/blob/f94d0e8e400abdd44dd9cbfdc1fe65e7faf582fc/packages/docs-web/src/content/docs/upgrading/0-19.md)
requires third-party providers to rebuild against protocol 6. The
[community-provider guide](https://github.com/coleam00/Archon/blob/f94d0e8e400abdd44dd9cbfdc1fe65e7faf582fc/packages/docs-web/src/content/docs/contributing/adding-a-community-provider.mdx)
permits vendoring the contract until a versioned SDK ships.

The kept contract source is now an unmodified copy of v0.19.0. Protocol 6 adds
request `userCredentials` and the `_archon/credential_rotated` exchange. This
provider declares no credential vendors and continues to use `agy`'s native login;
request credential data is never placed in its subprocess environment or prompt.
The updated diagnostics request also carries the host-resolved `model`, which now
takes precedence over the assistant default when checking the model catalog.

System prompts and output schemas already used the request-level fields introduced
in protocol 5. Multi-part prompt joining, schema precedence and session resume are
covered through compiled stdio tests. Comparing the old and new official contracts
found no changes to event, capability, conformance, cancellation or settlement shapes
requiring adapter changes. Existing behavior remains: a normal result then one final
`settled`, cancellation without settlement, closed tool calls, structured failure classes,
no container fallback, and honest `backgroundWork: unobserved`.

## Tested compatibility

| Host | Evidence |
| --- | --- |
| Archon 0.19.0 / protocol 6 | Official installer function against compiled before/after binaries; native conformance in process, over streams and compiled stdio |
| Archon 0.18.0 / protocol 4 | Independent release fixture at `92f03ef6db1817fd582d862fd78bbd1dafaacc3d`; original host and conformance suite, plus compiled stdio |
| Historical development protocol 5 | Independent fixture at `6885e41343c07b5f67fe893e369e1fb017071af9`; host, conformance, cancellation and compiled stdio |

Protocols 4 and 5 are bridged only at initialization. Old request fields are still
read where needed. This provider emits no protocol-5-only refused-tool update and
uses no protocol-6 credential rotation, so the exercised legacy subset remains valid.
Protocols 2, 3 and 7 are explicitly rejected. No claim is made for future releases,
or for every release permitted by the inherited `>=0.15.0` manifest minimum.

## Reproduce validation

Use Bun **1.4.0** (the existing CI version), with no Google account needed:

```sh
bun install --frozen-lockfile
bun run check
bun run build --host
```

The machine's global Bun 1.3.11 cannot parse lockfile version 2. Validation used
Bun 1.4.0 installed under `/tmp/archon-agy-compat/tools`; the global tool was unchanged.
No dependency versions were changed; the lockfile changes only the vendored workspace version.

To exercise Archon's actual installer handshake, obtain its source at the pinned
v0.19.0 commit and make its `provider-contract` and `paths` package dependencies
available. Then run the following in an empty temporary home and environment:

```sh
env -i HOME=/tmp/agy-check-home ARCHON_HOME=/tmp/agy-check-home/.archon \
  PATH=/usr/bin:/bin AGY_BIN_PATH=/tmp/no-agy \
  /absolute/path/to/bun scripts/check-archon-handshake.ts \
  /absolute/path/to/Archon /absolute/path/to/archon-provider-agy-linux-x64
```

The script calls the pinned official `inspectProviderPlugin` used by installation;
it does not register a provider. The baseline compiled from the original commit exits
1 with the mismatch above; the rebuilt fork exits 0 with `protocol: 6`, `id: agy`,
and an empty credential catalog, despite `agy` being unavailable.

Optional ordinary information checks with the real, signed-in CLI:

```sh
bun run smoke --no-turns
```

On this machine those checks passed: handshake 6, usable native sign-in, four
diagnostic checks OK, 25 models, clean plugin exit. No account details are retained.
The default `bun run smoke` sends three model turns and needs separate authorization.

Test turns remain synthetic. Live generation, resume, tools, cancellation, quota
exhaustion and expired sign-in were not validated against a real model account.
macOS, Windows and cross-platform release assets were not tested in this update.
Review and a fork release are still required before `archon plugin add` can obtain
the updated binary. Roll back by reverting the compatibility commit; that restores
the original incompatibility with Archon 0.19.0.
