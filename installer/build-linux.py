"""Build standalone Linux source packages with the edition preselected."""
import json
from pathlib import Path
import sys
import zipfile

root = Path(__file__).resolve().parents[1]
destination = Path(sys.argv[1] if len(sys.argv) > 1 else 'dist')
destination.mkdir(parents=True, exist_ok=True)
version = json.loads((root/'package.json').read_text())['version']
files = ['LICENSE', 'README.md', 'CHANGELOG.md', 'package.json', 'installer/THIRD-PARTY-NOTICES.md']
for directory in ['bin', 'dashboard', 'docs', 'lib', 'python', 'scripts', 'test']:
    for file in sorted((root/directory).rglob('*')):
        if file.suffix in {'.mjs','.js','.css','.png','.html','.md','.txt','.py','.sh','.ps1'} and file.is_file():
            files.append(file.relative_to(root).as_posix())

for edition in ['desktop', 'cli']:
    name = f'Hostman-{version}-linux-{edition}'
    package = destination/(name+'.zip')
    with zipfile.ZipFile(package, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
        for file in files:
            archive.write(root/file, name+'/'+file)
        launcher = (root/'setup-linux.sh').read_text().replace('"$@"', f'--{edition} "$@"')
        archive.writestr(name+'/setup-linux.sh', launcher)
        # Keep both common entry points local to the package.
        archive.writestr(name+'/install.sh', '''#!/usr/bin/env bash
set -euo pipefail
if [[ -n "${HOSTMAN_REF:-}" ]]; then echo 'Use the latest Release without HOSTMAN_REF.' >&2; exit 1; fi
exec bash "$(dirname -- "${BASH_SOURCE[0]}")/setup-linux.sh" "$@"
''')
    print(package)
