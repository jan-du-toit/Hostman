#!/usr/bin/env python3
"""Create the repository archive, Linux packages and versioned release installers."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from tempfile import TemporaryDirectory
import argparse
import hashlib
import json
import re
import shutil

root=Path(__file__).resolve().parents[2]
version=json.loads((root/'Linux/app/package.json').read_text())['version']
base='Hostman-v'+version
dest=root/'dist'

def cli(folder):
    """Keep systemd services and optional localhost dashboard, omit desktop integration."""
    p=folder/'Linux/installer/linux-installer.run'
    s=p.read_text()
    def cut(a,b,replace=''):
        nonlocal s
        i=s.index(a)
        s=s[:i]+replace+s[s.index(b,i):]
    cut('#!/bin/sh','from __future__', '#!/usr/bin/python3\n')
    s=s.replace("'app','assets','installer','launcher','scripts','services'","'app','installer','scripts','services'")
    s=s.replace("'launcher/hostman-gui.py',",'').replace("'assets/hostman.svg',",'')
    cut('def dependencies(', 'def node_runtime(')
    cut('def desktop_entry(', 'def install_source(')
    s=s.replace("        fields={'op':'dashboard-config','enabled':True}", "        fields={'op':'dashboard-config','enabled':states['hostman-dashboard.service']['enabled']}")
    cut('        gui=COMMAND_DIR/', '        for unit in UNITS:')
    cut('        menu=MENU_FILE;', "        if states['hostman-dns.service']", """        if shutil.which('restorecon'): run(['restorecon','-RF',INSTALL,DATA,PAM_FILE,*[SYSTEMD_DIR/u for u in UNITS]])
        run(['systemctl','daemon-reload'])
        if states['hostman-dashboard.service']['active']:
            run(['/usr/bin/python3',stage/'app/python/system.py','dashboard-restart'])
""")
    s=s.replace('running systemd desktop installation','running systemd installation')
    s=s.replace("EDITION='Desktop'", "EDITION='CLI'")
    s=s.replace('dependencies(distro);install_source(', 'install_source(')
    s=s[:s.index('def create_shortcut()')]+'''if __name__=='__main__':
    try:
        parser=argparse.ArgumentParser(description='Install Hostman CLI on Linux.')
        parser.add_argument('--release-info',action='store_true',help='Show release metadata and exit')
        args=parser.parse_args()
        if args.release_info:
            release,asset=latest_release()
            print(json.dumps({'release':release,'asset':asset}))
            sys.exit(0)
        if (COMMAND_DIR/'hostman-gui').exists():
            raise ValueError('Use the Desktop package to update an existing desktop installation.')
        worker(argparse.Namespace(port=None,source=None if PINNED_TAG else SELF.parent.parent,offline=None))
    except Exception as exc:
        emit('error',str(exc))
        sys.exit(1)
'''
    compile(s,str(p),'exec')
    p.write_text(s)
    p=folder/'Linux/app/bin/hostman.mjs'
    s=p.read_text()
    cut('hostman gui ', '\n')
    cut("    case 'gui':", "    case 'proxy':")
    s=s.replace('   18 Open app','').replace("        else if(choice==='18')await execute(['gui']);",'')
    s=s.replace('Download and install the latest GitHub Release ZIP?', 'Check for updates?').replace('await update({yes:true})','await update({check:true})').replace('hostman update [--check] [--yes]  Install the latest Release ZIP','hostman update --check            Check for updates')
    p.write_text(s)
    p=folder/'Linux/app/lib/update.mjs'
    s=p.read_text()
    s=s[:s.index('  if(flags.check)return;')]+"""  console.log('Install updates from the CLI ZIP using sudo bash install-cli.sh.');
}
"""
    p.write_text(s)
    p=folder/'Linux/scripts/uninstall-linux.sh'
    s=p.read_text().replace(' /usr/local/bin/hostman-gui','')
    p.write_text('\n'.join(line for line in s.splitlines() if not any(x in line for x in ('--remove-shortcuts','Chromium','update-desktop-database','hostman.desktop'))).replace('systemctl daemon-reload','rm -f /etc/pam.d/hostman\nsystemctl daemon-reload')+'\n')
    p=folder/'install-cli.sh'
    p.write_text("""#!/bin/bash
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
if [[ ${1:-} == --check ]]; then
  node -e 'if (+process.versions.node.split(".")[0]<22) process.exit(1)'
  exec node Linux/app/bin/hostman.mjs version
fi
if [[ ${1:-} == --help ]]; then
  echo 'Run sudo bash install-cli.sh to install, or bash install-cli.sh --check to test.'
  exit 0
fi
[[ $# == 0 ]] || exit 2
exec /usr/bin/python3 -I Linux/installer/linux-installer.run
""")
    p.chmod(0o755)
    (folder/'README.md').write_text("""# Hostman CLI for Linux

Run `sudo bash install-cli.sh` inside this extracted folder on Ubuntu or Fedora with systemd, Python 3.9+ and CA certificates. Setup uses system Node.js 22+ or downloads the verified Node.js 22 runtime. Run `hostman help` after installation. No desktop or Chromium is required. The optional local web dashboard remains off on a fresh install. Use `sudo hostman dashboard enable` to start it.

Use the Desktop ZIP to upgrade an existing desktop installation. For CLI updates, extract a new CLI ZIP and repeat the install command. With Node.js 22+ already installed, `bash install-cli.sh --check` checks the CLI without making changes. See [the user guide](USER-GUIDE.md) for shared commands and DNS troubleshooting.

Contact [ByDT Softwares](mailto:info@bydt-softwares.co.za).
""")


def put(archive, name, data, executable=False):
    # Avoid host-specific timestamps, account IDs and extra fields.
    entry=ZipInfo(str(name))
    entry.create_system=3
    entry.external_attr=(0o100755 if executable else 0o100644)<<16
    archive.writestr(entry,data,compress_type=ZIP_DEFLATED,compresslevel=9)


def make_zip(folder):
    path=dest/(folder.name+'.zip')
    with ZipFile(path,'w') as archive:
        for f in sorted(folder.rglob('*')):
            if f.is_file():
                put(archive,f.relative_to(folder.parent).as_posix(),f.read_bytes(),bool(f.stat().st_mode & 0o111))
    return path


def stage(folder, edition, repo):
    manifest=root/'Linux/packaging/files.txt'
    for entry in manifest.read_text().splitlines():
        rel=Path(entry)
        if rel.is_absolute() or '..' in rel.parts:
            raise ValueError('Invalid file in packaging manifest')
        src=root/rel
        if src.is_symlink() or src.resolve()!=src or not src.is_file():
            raise ValueError('Expected a regular file at '+entry)
        if edition!='Source':
            if entry.startswith(('Linux/packaging/','Linux/app/test/','.github/','.git')) or entry=='PUBLISHING.md':
                continue
            if edition=='CLI' and entry.startswith(('Linux/launcher/','Linux/assets/')):
                continue
        target=folder/rel
        target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copy2(src,target)
    if edition=='Source':
        return
    installer=folder/'Linux/installer/linux-installer.run'
    if repo:
        text=installer.read_text()
        assert text.count("REPO=''")==1
        installer.write_text(text.replace("REPO=''","REPO="+repr(repo)))
        package=folder/'Linux/app/package.json'
        metadata=json.loads(package.read_text())
        metadata['repository']={'type':'git','url':'https://github.com/'+repo+'.git'}
        package.write_text(json.dumps(metadata,indent=2)+'\n')
    if edition=='CLI':
        cli(folder)
    else:
        script=folder/'install-desktop.sh'
        script.write_text('''#!/bin/bash
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
exec /bin/sh Linux/installer/linux-installer.run "$@"
''')
        script.chmod(0o755)
        (folder/'README.md').write_text("""# Hostman Desktop for Linux

From this extracted folder, run `bash install-desktop.sh` as your normal user.
Choose **Included package** and approve the system prompt. Use Ubuntu or Fedora
with systemd and a graphical session. Back up your hosts file and settings first.

See [the user guide](USER-GUIDE.md) for setup, DNS checks and updates.
Contact [ByDT Softwares](mailto:info@bydt-softwares.co.za).
""")
    if not repo:
        with (folder/'README.md').open('a') as f:
            f.write('\nThis local build has no GitHub repository configured. Use the extracted ZIP for updates.\n')
        return
    # The separate scripts install the tag they came from. Installed copies
    # stay unpinned so that update checks can find later releases.
    script=dest/('install-'+edition.lower()+'.sh')
    text=installer.read_text().replace('PINNED_TAG=None','PINNED_TAG='+repr('v'+version))
    if edition=='CLI':
        text=text.replace('#!/usr/bin/python3\n','''#!/bin/sh
""":"
exec /usr/bin/python3 -I "$0" "$@"
": """
''',1)
    compile(text,str(script),'exec')
    script.write_text(text)
    script.chmod(0o755)
    return script


def main():
    global dest
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo',help='Public GitHub owner/repository for downloads and updates')
    args=parser.parse_args()
    if args.repo is not None and not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}',args.repo):
        parser.error('Use a GitHub owner/repository name.')
    if not args.repo:
        dest=dest/'local'
    dest.mkdir(parents=True,exist_ok=True)
    archives=[]
    assets=[]
    with TemporaryDirectory() as tmp:
        for edition in ('Source','CLI','Desktop'):
            folder=Path(tmp)/(base+'-'+edition)
            script=stage(folder,edition,args.repo)
            archives.append(make_zip(folder))
            if script:
                assets.extend([archives[-1],script])
    bundle=dest/(base+'-Bundle.zip')
    with ZipFile(bundle,'w') as z:
        for path in archives:
            put(z,path.name,path.read_bytes())
    if assets:
        notes=(root/'RELEASE-NOTES.md').read_text().split('\n# ',1)[0].strip()
        sums=''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+p.name+'\n' for p in assets)
        (dest/'SHA256SUMS').write_text(sums)
        (dest/'release.md').write_text(notes+'\n\n## SHA-256\n\n```text\n'+sums+'```\n')
        for path in assets:
            print(path.relative_to(root))
    else:
        print('Local packages only. Supply --repo OWNER/Hostman for online release assets.')
    print(bundle.relative_to(root))


if __name__=='__main__':
    main()
