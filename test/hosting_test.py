import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import call, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'python'))
import hosting
import branding
import json
import maintenance
import policies
from progress import Progress


class HostingTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        data = patch.dict(os.environ, HOSTMAN_DATA_DIR=folder.name)
        data.start()
        self.addCleanup(data.stop)
        docker = patch.object(hosting, 'docker', return_value='')
        self.docker = docker.start()
        self.addCleanup(docker.stop)

    def test_collection_requires_get_and_persists_while_offline(self):
        with self.assertRaisesRegex(ValueError, 'Get'):
            hosting.dispatch(dict(action='install', id='memos'))
        for _ in range(2):
            hosting.dispatch(dict(action='get', id='memos'))
        hosting.dispatch(dict(action='dns', enabled=False))
        self.docker.assert_not_called()
        with sqlite3.connect(self.root/'library.sqlite3') as db:
            self.assertEqual(db.execute('SELECT id FROM collection').fetchall(), [('memos',)])
        self.docker.side_effect = ValueError('engine down')
        state = hosting.dispatch(dict(action='state'))
        self.assertEqual(state['collection'], ['memos'])
        self.assertFalse(state['dns'])
        self.assertEqual(state['error'], 'engine down')

    def test_local_install_uses_only_fixed_recipe(self):
        hosting.dispatch(dict(action='get', id='memos'))
        hosting.dispatch(dict(action='install', id='memos', option='arbitrary'))
        args = self.docker.call_args.args
        self.assertIn('127.0.0.1:15230:5230', args)
        self.assertIn('hostman-memos-0:/var/opt/memos', args)
        self.assertNotIn('arbitrary', args)
        self.assertNotIn('--privileged', args)
        self.assertEqual(args[-1], 'neosmemo/memos:stable')

    def test_only_manage_labeled_catalog_containers(self):
        for request in (dict(action='get', id='not-an-app'), dict(action='exec', id='memos')):
            with self.assertRaises(ValueError):
                hosting.dispatch(request)
        self.docker.assert_not_called()
        self.docker.return_value = 'abc wrong-name running memos'
        with self.assertRaisesRegex(ValueError, 'No matching'):
            hosting.dispatch(dict(action='stop', id='memos'))
        self.docker.return_value = 'abc hostman-memos running memos'
        hosting.dispatch(dict(action='stop', id='memos'))
        self.docker.assert_called_with('stop', 'abc', timeout=90)

    def test_stats_and_stopped_container(self):
        self.docker.side_effect = ['abc hostman-memos running memos\ndef hostman-gitea exited gitea',
            '{"Name":"hostman-memos","CPUPerc":"3%","MemUsage":"10MiB / 2GiB","NetIO":"2B / 3B","BlockIO":"0B / 4B"}']
        rows = hosting.services(True)
        self.assertEqual(rows['memos']['metrics'], dict(cpu='3%', memory='10MiB / 2GiB',
                                                        network='2B / 3B', disk='0B / 4B'))
        self.assertNotIn('metrics', rows['gitea'])
        self.assertNotIn('def', self.docker.call_args.args)

    def test_special_recipes_validate_before_pulling(self):
        with self.assertRaises(ValueError):
            hosting.install('synapse', 'invalid name!', {})
        with self.assertRaises(ValueError):
            hosting.install('caddy', 'other', {})
        self.docker.assert_not_called()

    def test_delete_requires_confirmation_and_matching_container(self):
        hosting.dispatch(dict(action='get', id='memos'))
        request = dict(action='delete', id='memos')
        with self.assertRaisesRegex(ValueError, 'Confirm'):
            hosting.dispatch(request)
        self.docker.assert_not_called()
        self.docker.return_value = 'abc hostman-memos running memos'
        with self.assertRaisesRegex(ValueError, 'changed'):
            hosting.dispatch(dict(request, confirm=True, container='old'))
        self.assertEqual(self.docker.call_count, 1)
        self.assertEqual(self.docker.call_args.args[0], 'ps')
        self.docker.reset_mock()
        hosting.dispatch(dict(request, confirm=True, container='abc'))
        self.assertEqual(self.docker.call_args_list[1:], [
            call('stop', 'abc', timeout=90), call('rm', 'abc', timeout=90)])
        self.docker.return_value = ''
        self.assertEqual(hosting.dispatch(dict(action='state'))['collection'], ['memos'])

    def test_reinstall_rejoins_owned_proxy_network(self):
        caddy = {'caddy': {'container': 'abc'}}
        self.docker.side_effect = ['', '{"hostman-proxy-memos":{}}', 'caddy', 'def']
        hosting.install('memos', '', caddy)
        args = self.docker.call_args.args
        self.assertEqual(args[args.index('--network')+1], 'hostman-proxy-memos')
        self.docker.side_effect = ['', '{"hostman-proxy-memos":{}}', 'unrelated']
        with self.assertRaisesRegex(ValueError, 'already in use'):
            hosting.install('memos', '', caddy)

    def test_layer_progress_and_eta(self):
        events = []
        now = 0
        progress = Progress('install', events.append, clock=lambda: now)
        self.assertIsNone(events[-1]['eta'])
        progress.advance()
        progress.layer('abcabc123abc: Pulling fs layer')
        now = 5
        progress.layer('abcabc123abc: Download complete')
        self.assertEqual(events[-1]['current'], 60)
        self.assertGreater(events[-1]['eta'], 0)
        progress.layer('abcabc123def: Waiting')
        progress.layer('abcabc123abc: Pull complete')
        progress.layer('abcabc123def: Already exists')
        for _ in range(4):
            progress.advance()
        values = [event['overall'] for event in events]
        self.assertEqual(values, sorted(values))
        self.assertLess(values[-2], 100)
        self.assertEqual(values[-1], 100)
        self.assertEqual(events[-1]['eta'], 0)

    def test_logo_cache_and_offline_fallback(self):
        self.assertEqual(set(branding.SOURCES), set(hosting.CATALOG))
        with patch('urllib.request.urlopen') as fetch:
            fetch.return_value.__enter__.return_value.read.return_value = b'<svg/>'
            logo = branding.logo('memos', self.root)
            self.assertTrue(logo['data'])
            self.assertEqual(branding.logo('memos', self.root), logo)
            fetch.assert_called_once()
            os.utime(self.root/'logos'/'memos.svg', (0, 0))
            fetch.side_effect = OSError('offline')
            self.assertEqual(branding.logo('memos', self.root), logo)
            self.assertIsNone(branding.logo('caddy', self.root)['data'])

    def test_app_record_settings_survive_restart_but_not_delete(self):
        hosting.dispatch(dict(action='get',id='home-assistant'))
        self.docker.side_effect = ['', '29.1.0', '', 'abc']
        if sys.platform != 'linux':
            self.skipTest('Linux Docker service')
        hosting.dispatch(dict(action='install',id='home-assistant',dnsRecord=True,autoUpdate=True))
        self.docker.side_effect = None
        self.docker.return_value = 'abc hostman-home-assistant running home-assistant'
        def routes():
            return json.loads((self.root/'network.json').read_text())['routes']
        self.assertEqual(routes(),{'home-assistant.hostman':18123})
        hosting.dispatch(dict(action='stop',id='home-assistant'))
        self.assertEqual(routes(),{})
        hosting.dispatch(dict(action='start',id='home-assistant'))
        self.assertEqual(routes(),{'home-assistant.hostman':18123})
        state = hosting.dispatch(dict(action='state'))
        self.assertTrue(state['policies']['home-assistant']['autoUpdate'])
        hosting.dispatch(dict(action='preferences',id='home-assistant',autoUpdate=False,dnsRecord=False))
        self.assertEqual(routes(),{})
        hosting.dispatch(dict(action='delete',id='home-assistant',confirm=True))
        self.assertFalse(hosting.dispatch(dict(action='state'))['policies'])

    def test_lan_requires_private_interface_and_nonempty_explicit_clients(self):
        with patch.object(policies,'interfaces',return_value={'192.168.1.2':'eth0'}):
            for clients in ([],['0.0.0.0'],['8.8.8.8'],['192.168.1.0/24'],['192.168.1.2'],
                            ['192.168.1.4 bad'],['192.168.1.4','192.168.1.4']):
                with self.assertRaises(ValueError):
                    policies.validate_lan(dict(address='192.168.1.2',clients=clients))
            lan=dict(address='192.168.1.2',clients=['192.168.1.3 02:01:02:03:04:AA'])
            hosting.dispatch(dict(action='lan',lan=lan))
            saved = hosting.dispatch(dict(action='lan'))['lan']
            self.assertEqual(saved['rules'],{'192.168.1.3':'02:01:02:03:04:aa'})
            hosting.dispatch(dict(action='lan',lan=None))
            self.assertIsNone(json.loads((self.root/'network.json').read_text())['lan'])

    def test_update_preserves_previous_container_until_ready(self):
        running = {'container':'abc','state':'running'}
        with patch.object(maintenance,'services',side_effect=lambda: {'memos':running}), \
             patch.object(maintenance,'docker') as engine, patch.object(maintenance,'install',return_value='new'), \
             patch.object(maintenance,'ready') as check:
            engine.side_effect = ['neosmemo/memos:stable','','image','image']
            self.assertEqual(maintenance.update_one('memos',''),'Up to date')
            check.assert_not_called()
            engine.side_effect = ['neosmemo/memos:stable','','old','new','','','']
            self.assertEqual(maintenance.update_one('memos',''),'Updated')
            check.assert_called_once_with('new')
            engine.assert_called_with('rm','abc',timeout=90)
            engine.side_effect = ['neosmemo/memos:stable','','old','new','','','new','','','']
            check.side_effect = ValueError('unhealthy')
            with self.assertRaisesRegex(ValueError,'unhealthy'):
                maintenance.update_one('memos','')
            self.assertEqual(engine.call_args_list[-3:],[call('rm','--force','new',timeout=90),
                call('rename','abc','hostman-memos'),call('start','abc',timeout=90)])

    def test_offline_details(self):
        with patch('urllib.request.urlopen', side_effect=OSError('offline')):
            self.assertEqual(hosting.details('memos'), {'offline': True})


if __name__ == '__main__':
    unittest.main()
