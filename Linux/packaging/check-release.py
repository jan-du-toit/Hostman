#!/usr/bin/env python3
"""Exercise the four release assets locally without network, root or systemd changes."""
from importlib.machinery import SourceFileLoader
from importlib.util import module_from_spec, spec_from_loader
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import hashlib
import json
import subprocess
import sys

root=Path(__file__).resolve().parents[2]
dist=root/'dist'
version=json.loads((root/'Linux/app/package.json').read_text())['version']
tag='v'+version
sys.dont_write_bytecode=True


def load(path):
    loader=SourceFileLoader('setup_test',str(path))
    mod=module_from_spec(spec_from_loader(loader.name,loader))
    loader.exec_module(mod)
    return mod


def check(edition):
    script=dist/('install-'+edition.lower()+'.sh')
    setup=load(script)
    assert setup.REPO and setup.EDITION==edition and setup.PINNED_TAG==tag
    subprocess.run(['bash',script,'--help'],check=True,stdout=subprocess.DEVNULL)
    release={'tag_name':tag,'target_commitish':'linux','assets':[]}
    for name in ['Hostman-'+tag+'-CLI.zip','Hostman-'+tag+'-Desktop.zip','install-cli.sh','install-desktop.sh']:
        data=(dist/name).read_bytes()
        release['assets'].append(dict(name=name,state='uploaded',size=len(data),
            digest='sha256:'+hashlib.sha256(data).hexdigest(),
            browser_download_url=f'https://github.com/{setup.REPO}/releases/download/{tag}/{name}'))
    with patch.object(setup,'api',return_value=release) as api:
        _,asset=setup.latest_release()
        api.assert_called_once_with('/releases/tags/'+tag)
    assert asset['name']==f'Hostman-{tag}-{edition}.zip'
    with TemporaryDirectory() as tmp:
        dest=Path(tmp)
        info=setup.safe_extract(dist/asset['name'],dest)
        package=Path(info['root'])
        assert info['version']==version
        inner=load(package/'installer/linux-installer.run')
        assert inner.PINNED_TAG is None and inner.REPO==setup.REPO
        assert inner.select_release([release])[1]==asset
        assert (package/'launcher').is_dir()==(edition=='Desktop')
        args=['--check'] if edition=='CLI' else ['--help']
        subprocess.run(['bash',package.parent/script.name,*args],check=True,stdout=subprocess.DEVNULL)
        subprocess.run(['bash','-n',package/'scripts/uninstall-linux.sh'],check=True)
        for file in (package/'app').rglob('*.mjs'):
            subprocess.run(['node','--check',file],check=True)
        actual=subprocess.check_output(['node',package/'app/bin/hostman.mjs','version'],text=True)
        assert actual.strip()==version
    print(edition,version,'OK')


if __name__=='__main__':
    if not __debug__:
        sys.exit('Run with Python assertions enabled.')
    subprocess.run(['sha256sum','--check','SHA256SUMS'],cwd=dist,check=True)
    for edition in ('CLI','Desktop'):
        check(edition)
