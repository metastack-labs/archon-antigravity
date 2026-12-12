"""Normal public released Archon installs, with no tokens, account, agy or source build."""
import hashlib
import json
import os
import platform
from pathlib import Path
import subprocess
import tempfile
import urllib.request

TAG = 'metastack-v0.1.0-protocol6-macos.1'
SOURCE = 'da4a58768b0f0754a7b8d4c40ae146d8c9d3c4ef'
REPO = 'metastack-labs/archon-antigravity'
ARCHON_HASHES = {
    'darwin-arm64': '0687d7b8c66ecd78decfaa726cbd916cffdc7080fbcacca0d7c5bacc130d1c71',
    'darwin-x64': '606e4f44fd8ffd505ea47266c06c6b7c4a00d5367be65444e3c01edfcb026b20',
}
PLUGIN_HASHES = {
    'darwin-arm64': '4ad7751ce187867e73c382fc4cb2104a5aee8a573b935b78ac138f24d6f68d65',
    'darwin-x64': '2a821fa4a580b3627e96206899b08f882bdc7fb757807cfbf5afc800dc36979d',
}
target = 'darwin-' + {'arm64': 'arm64', 'x86_64': 'x64'}[platform.machine()]
assert platform.system() == 'Darwin' and target == os.environ['EXPECTED_TARGET']
evidence = Path('delivery-evidence')
evidence.mkdir()

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def command(args, env, name):
    result = subprocess.run(args, env=env, capture_output=True, text=True, timeout=120)
    (evidence / f'{name}.log').write_text(result.stdout + result.stderr)
    print(name, 'exit', result.returncode, result.stdout, result.stderr, flush=True)
    assert result.returncode == 0, f'{name} failed'
    return result.stdout

with tempfile.TemporaryDirectory(prefix='archon-delivery-') as scratch:
    run = Path(scratch)
    archon = run / 'archon'
    url = f'https://github.com/coleam00/Archon/releases/download/v0.19.0/archon-{target}'
    urllib.request.urlretrieve(url, archon)
    assert digest(archon) == ARCHON_HASHES[target], 'official CLI digest mismatch'
    archon.chmod(0o755)
    # No inherited credentials or owner home; PATH excludes runner-installed agy.
    base = {'PATH': '/usr/bin:/bin', 'AGY_BIN_PATH': str(run / 'no-agy')}
    modes = ['pinned', 'latest'] if os.environ.get('VERIFY_LATEST') == 'true' else ['pinned']
    for mode in modes:
        home = run / mode
        home.mkdir()
        env = {**base, 'HOME': str(home), 'ARCHON_HOME': str(home / '.archon')}
        version = command([str(archon), '--version'], env, f'{mode}-version')
        assert '0.19.0' in version
        reference = REPO + '@' + TAG if mode == 'pinned' else REPO
        command([str(archon), 'plugin', 'add', reference], env, f'{mode}-add')
        receipt = json.loads((home / '.archon/plugins/installed' / REPO / 'receipt.json').read_text())
        binary = home / '.archon/plugins/archon-provider-agy'
        assert receipt['id'] == REPO and receipt['tag'] == TAG and receipt['commit'] == SOURCE
        assert receipt['descriptor']['protocol'] == 6 and receipt['descriptor']['id'] == 'agy'
        assert digest(binary) == PLUGIN_HASHES[target]
        assert receipt['files'] == [{'path': 'archon-provider-agy', 'sha256': PLUGIN_HASHES[target]}]
        command(['/usr/bin/codesign', '--verify', '--verbose=2', str(binary)], env, f'{mode}-signature')
        command([str(archon), 'plugin', 'list'], env, f'{mode}-list')
        (evidence / f'{mode}-receipt.json').write_text(json.dumps(receipt, indent=2) + '\n')
        (evidence / f'{mode}-summary.json').write_text(json.dumps({
            'target': target, 'macOS': platform.mac_ver()[0],
            'source': SOURCE, 'reference': reference, 'tag': TAG,
            'officialArchonVersion': version.strip(), 'officialArchonSHA256': digest(archon),
            'installedPluginSHA256': digest(binary), 'protocol': 6,
        }, indent=2) + '\n')
print('Normal released installation passed:', target, modes)
