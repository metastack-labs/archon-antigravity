# macOS validation and release delivery

The protocol-6 implementation at `ec6bc9df9882cce4b913a9e118e85eb7582e9c25`
already has Darwin targets, POSIX subprocess handling, pipe-based stdio, and
`AGY_BIN_PATH` / assistant config / PATH / `~/.local/bin/agy` lookup. No
Mac-specific runtime change has been demonstrated. Native validation did reveal
that Bun 1.4.0 leaves invalid embedded signatures after appending the bundle
(linker ad-hoc on arm64, inherited Bun publisher signature on Intel);
`scripts/build.ts` now repairs it with keyless `codesign --force --sign -`
on Mac before testing and hashing, and requires signature verification. The original
`metastack-v0.1.0-protocol6` contains Linux x64 only and stays unchanged. The
[successor release](https://github.com/metastack-labs/archon-antigravity/releases/tag/metastack-v0.1.0-protocol6-macos.1)
is published at reviewed source `da4a58768b0f0754a7b8d4c40ae146d8c9d3c4ef`,
with both Mac architectures and the identical working Linux x64 bytes.

Normal pinned installs using official released Archon 0.19.0 binaries passed on
macOS **15.8.3** arm64 and Intel in [delivery CI](https://github.com/metastack-labs/archon-antigravity/actions/runs/49020556869).
Each downloaded the public release through ordinary `archon plugin add`, verified
checksums, initialized protocol 6 and wrote a receipt with the reviewed SHA/hash.
The delivery harness runs on `kamescg/macos-antigravity-delivery`; it downloads
reviewed assets without rebuilding provider code. Empty homes and a minimal
environment exclude agy and account credentials. This is released-install
evidence, separate from the earlier draft byte comparison and source inspector.
After selecting the complete successor as latest, normal unpinned installation
also passed on both Mac architectures in [latest-resolution CI](https://github.com/metastack-labs/archon-antigravity/actions/runs/49020642031),
and in a disposable local Linux home. The working user Linux install was preserved.

## Native candidate pipeline

`.github/workflows/platform-validation.yml` builds and runs the exact candidate
on `macos-15` (arm64), `macos-15-intel` (x64), and `ubuntu-24.04` (x64).
These are [standard GitHub runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners),
not purchased larger runners. Each job has a 15-minute bound and read-only
repository permission, does not persist checkout credentials, and cannot publish
a release. It uses Bun 1.4.0, matching the lockfile and earlier validation.

[Official Bun compiler targets](https://bun.sh/docs/compiler/executables) are
`bun-darwin-arm64` and `bun-darwin-x64`. Archon 0.19.0's pinned official
`releaseAsset` selector expects `archon-provider-agy-darwin-arm64` and
`archon-provider-agy-darwin-x64`, respectively. There is no `.exe` suffix.
The pipeline checks both names against that helper and runs the official
`inspectProviderPlugin` on each native candidate with no agy/account available.
It does not simulate a GitHub release download or register a provider.

The full suite includes compiled synthetic agy turns, protocol 4/5/6, resume,
structured results, cancellation, PID disappearance and active-turn shutdown.
`AGY_TEST_EXECUTABLE=/absolute/path` makes executable tests exercise the retained
candidate instead of compiling a second copy. Tests also cover binary pins,
directories and HOME paths containing spaces, PATH lookup and POSIX fallback.
This establishes plugin transport with a fake agy; it does not establish real
Google sign-in, model availability or model/tool behavior on the owner's Mac.

Each uploaded tar archive preserves executable mode and contains `dist/` with
the candidate, SHA-256 checksums, official installer result, platform inspection,
both MIT licenses and the vendored-contract notice. Download these before their
14-day retention expires. Read the run conclusion and all three jobs before
treating an artifact as tested; artifact existence alone is insufficient.

## Runtime and signing limits

[Bun currently requires macOS 13 or newer](https://bun.sh/docs/installation).
The actual binaries' Mach-O deployment commands, linked system libraries, CPU
slice, native OS version and signature diagnostics are retained in `platform.txt`.
A deployment minimum describes the linker target; it is not execution evidence
for that OS. Native CI on macOS 15 does not prove macOS 13/14 or 26 compatibility.
The compiled plugin embeds Bun; end users need Archon and native agy, not a
separate Bun install. Building/tests need Bun; inspection uses standard macOS
`file`, `lipo`, `otool`, `codesign` and `sw_vers` from the runner image.

Native builds now produce a verified ad-hoc signature using no signing identity
or key. That does not identify a trusted publisher
and is not Developer ID signing or Apple notarization. Record verification output
without turning off Gatekeeper, deleting quarantine attributes or using signing
keys. CI execution is not proof that a browser-downloaded, quarantined binary
will pass Gatekeeper. If trusted distribution is required, Developer ID signing
and notarization are a separate authorized delivery task, followed by new hashes
and native acceptance of the final signed bytes.

## Reviewed release procedure

Delivered tag: `metastack-v0.1.0-protocol6-macos.1`, on reviewed source
`da4a58768b0f0754a7b8d4c40ae146d8c9d3c4ef`. The procedure below describes the
gates used for this delivery and future successors. Keep the old tag, release
and installed Linux plugin unchanged. Never
publish the Mac-only candidates as latest: normal Linux installs resolve latest.

1. Download the successful pipeline's three archives and inspect their run SHA,
   native evidence and `installer.json`. Extract each in a separate directory.
2. Copy the three tested binaries into a fresh release directory, preserving
   executable mode. Retain Linux x64 along with Darwin x64 and arm64. Do not
   advertise Windows/Linux arm64 artifacts as tested in this release.
3. Run `bun scripts/build.ts --checksums-only` only in the appropriate checkout
   with that release directory as `dist/`, or call exported `writeChecksums` with
   the absolute staging directory. Verify with `sha256sum -c checksums.txt`
   (macOS: `shasum -a 256 -c checksums.txt`). Check hashes against each job receipt.
4. Include `LICENSE.txt`, `provider-contract-LICENSE.txt`, `PROVENANCE.md` with
   original plugin base, protocol source pin, exact candidate SHA, Bun version,
   workflow URL and native OS/architecture matrix; include validation limits.
   The contract notice is `vendor/provider-contract/VENDORED.md`.
5. Coordinator reviews source, green native run and final asset hashes before
   creating the successor draft. Do not push a `v*` tag: inherited `release.yml`
   auto-publishes all six targets and lacks this native artifact acceptance gate.
   The delivered `metastack-*` tag does not trigger it.
6. In release delivery, upload all assets to a new draft, download and
   compare them, and test normal official CLI installation in disposable native
   homes on each Mac architecture before claiming full download/install readiness.
   Publish the completed multi-platform release as latest only after review.

The pinned install command is
`archon plugin add metastack-labs/archon-antigravity@metastack-v0.1.0-protocol6-macos.1`.
On a real authorized Mac, native agy login and a bounded actual model turn/resume remain acceptance
work; no Mac host/account route is presently available in this task.
