import importlib.util
from importlib.machinery import SourceFileLoader
import json
from pathlib import Path
import sys
import tempfile
import unittest
import zipfile
from unittest.mock import patch
import os

ROOT=Path(__file__).resolve().parents[2]
path=ROOT/'installer/linux-installer.run'
spec=importlib.util.spec_from_loader('installer',SourceFileLoader('installer',str(path)))
installer=importlib.util.module_from_spec(spec);spec.loader.exec_module(installer)
extract=installer.safe_extract

class Archive(unittest.TestCase):
    def valid(self,prefix):
        with tempfile.TemporaryDirectory() as d:
            archive=Path(d)/'archive.zip'
            with zipfile.ZipFile(archive,'w') as z:
                for item in installer.ITEMS:
                    for file in (ROOT/item).rglob('*'):
                        if file.is_file() and '__pycache__' not in file.parts:z.write(file,prefix+file.relative_to(ROOT).as_posix())
            result=extract(archive,Path(d)/'out');self.assertEqual(result['version'],'2.1.1');self.assertTrue(Path(result['root']).is_dir())
    def test_flat(self):self.valid('')
    def test_wrapped(self):self.valid('Hostman-v2/Linux/')
    def test_invalid(self):
        for name in ('../outside','/absolute','C:/escape','a/../../outside'):
            with tempfile.TemporaryDirectory() as d:
                archive=Path(d)/'bad.zip'
                with zipfile.ZipFile(archive,'w') as z:z.writestr(name,'bad')
                with self.assertRaises(ValueError):extract(archive,Path(d)/'out')
    def test_duplicates(self):
        with tempfile.TemporaryDirectory() as d:
            archive=Path(d)/'bad.zip'
            with zipfile.ZipFile(archive,'w') as z:z.writestr('file','one');z.writestr('FILE','two')
            with self.assertRaises(ValueError):extract(archive,Path(d)/'out')
    def test_links(self):
        with tempfile.TemporaryDirectory() as d:
            archive=Path(d)/'bad.zip';item=zipfile.ZipInfo('link');item.external_attr=0o120777<<16
            with zipfile.ZipFile(archive,'w') as z:z.writestr(item,'/etc/hosts')
            with self.assertRaises(ValueError):extract(archive,Path(d)/'out')
    def test_incomplete(self):
        with tempfile.TemporaryDirectory() as d:
            archive=Path(d)/'bad.zip'
            with zipfile.ZipFile(archive,'w') as z:z.writestr('app/package.json',json.dumps({'name':'@bydt-softwares/hostman','version':'2.0.0','os':['linux']}))
            with self.assertRaises(ValueError):extract(archive,Path(d)/'out')

class Releases(unittest.TestCase):
    def setUp(self):
        repo=patch.object(installer,'REPO','example/Hostman')
        repo.start()
        self.addCleanup(repo.stop)

    def test_one_release_two_editions(self):
        item=self.release('2.1.1')
        base=item['assets'][0]
        item['assets']=[]
        for name in ['Hostman-v2.1.1-CLI.zip','Hostman-v2.1.1-Desktop.zip','install-cli.sh','install-desktop.sh']:
            item['assets'].append(dict(base,name=name,browser_download_url=base['browser_download_url'].rsplit('/',1)[0]+'/'+name))
        for index,edition in enumerate(['CLI','Desktop']):
            with patch.object(installer,'EDITION',edition):
                self.assertEqual(installer.select_asset(item),item['assets'][index])
        item['assets'].pop(1)
        with self.assertRaises(ValueError): installer.select_asset(item)

    def test_wrong_repo_or_tag(self):
        for wrong in ('other/Hostman/releases/download/v2.0.0','example/Hostman/releases/download/v2.0.1'):
            item=self.release()
            item['assets'][0]['browser_download_url']='https://github.com/'+wrong+'/Hostman-v2.0.0-Linux.zip'
            with self.assertRaises(ValueError): installer.select_asset(item)

    def release(self,v='2.0.0',target='linux',**extra):
        return {'tag_name':'v'+v,'target_commitish':target,'published_at':'2026-10-14T00:00:00Z','assets':[{'state':'uploaded','name':'Hostman-v'+v+'-Linux.zip','size':100,'browser_download_url':'https://github.com/example/Hostman/releases/download/v'+v+'/Hostman-v'+v+'-Linux.zip'}],**extra}
    def test_select_only_stable_linux_v2(self):
        candidate=self.release();main=self.release('3.0.0','main');pre=self.release('4.0.0',prerelease=True);draft=self.release('5.0.0',draft=True)
        selected,asset=installer.select_release([main,pre,draft,self.release('1.2.0'),candidate]);self.assertEqual(selected['tag_name'],'v2.0.0')
        with self.assertRaises(ValueError):installer.select_release([main])
    def test_tag_ancestry_can_resolve_a_commit_target(self):
        candidate=self.release(target='a'*40)
        self.assertEqual(installer.select_release([candidate],lambda r:True)[0],candidate)
    def test_newest_published_linux_release(self):
        first=self.release();new=self.release('2.1.0',published_at='2026-11-01T00:00:00Z')
        self.assertEqual(installer.select_release([first,new])[0]['tag_name'],'v2.1.0')
    def test_no_fallback_to_wrong_asset(self):
        item=self.release();item['assets'][0]['name']='other-platform.zip'
        with self.assertRaises(ValueError):installer.select_release([item])
        item=self.release();item['assets'][0]['browser_download_url']='https://evil.test/app.zip'
        with self.assertRaises(ValueError):installer.select_release([item])

class InstallTransaction(unittest.TestCase):
    def exercise(self,fail):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);install=root/'opt';data=root/'data';hosts=root/'hosts';systemd=root/'units';commands=root/'bin'
            old=install/'releases/old';old.mkdir(parents=True);(old/'previous.txt').write_text('old program');(install/'current').symlink_to(old)
            data.mkdir();hosts.write_text('127.0.0.1 localhost\n# Keep my entries\n')
            sys.path.insert(0,str(ROOT/'app/python'));from hosts import defaults
            original=defaults();original['entries']=[{'host':'old.test','ip':'10.0.0.2','id':'123456abcdef','group':'default','enabled':True,'comment':'kept'}]
            (data/'state.json').write_text(json.dumps(original));state_before=(data/'state.json').read_bytes();hosts_before=hosts.read_bytes()
            systemd.mkdir();(systemd/'hostman-dashboard.service').write_text('old unit')
            node=Path(__import__('shutil').which('node'));menu=root/'menu/hostman.desktop';icon=root/'icons/hostman.svg';pam=root/'pam/hostman'
            def fake_run(args,check=True):
                if fail and len(args)>2 and str(args[-1])=='dashboard-restart':raise RuntimeError('simulated health-check failure')
                return 0
            with patch.multiple(installer,INSTALL=install,DATA=data,HOSTS_FILE=hosts,SYSTEMD_DIR=systemd,COMMAND_DIR=commands,MENU_FILE=menu,ICON_FILE=icon,PAM_FILE=pam),patch.object(installer,'node_runtime',return_value=node),patch.object(installer,'run',side_effect=fake_run),patch.object(installer,'emit'),patch.object(installer,'is_active',return_value=False),patch.object(installer,'is_enabled',return_value=False),patch.dict(os.environ,HOSTMAN_DATA_DIR=str(data),HOSTMAN_HOSTS_FILE=str(hosts)):
                if fail:
                    with self.assertRaisesRegex(RuntimeError,'simulated'):installer.install_source(ROOT,root,'fedora')
                    self.assertEqual((install/'current').resolve(),old)
                    self.assertEqual((systemd/'hostman-dashboard.service').read_text(),'old unit')
                    self.assertEqual((data/'state.json').read_bytes(),state_before);self.assertEqual(hosts.read_bytes(),hosts_before)
                    self.assertFalse(menu.exists())
                else:
                    installer.install_source(ROOT,root,'fedora')
                    self.assertFalse(old.exists());state=json.loads((data/'state.json').read_text());self.assertEqual(state['entries'],original['entries']);self.assertTrue(state['dashboard']['enabled'])
                    self.assertIn('Terminal=false',menu.read_text());self.assertTrue(icon.exists());self.assertTrue(list((data/'install-backups').glob('*/hosts')))
    def test_upgrade_preserves_data_and_removes_old_program(self):self.exercise(False)
    def test_failed_upgrade_rolls_back(self):self.exercise(True)

if __name__=='__main__':unittest.main()
