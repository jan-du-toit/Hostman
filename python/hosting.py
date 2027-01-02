"""Hostman's fixed service catalog, SQLite collection and local Docker adapter."""
from collections import deque
import json
from threading import Timer
from progress import Progress, STAGES
import os
import sqlite3
import policies
import subprocess
import sys
import urllib.request

from hosts import paths, domain

LABEL = 'io.bydt.hostman.app'


def app(name, repo, license, image, port, target, volumes, category, description):
    return dict(name=name, repo=repo, license=license, image=image, port=port,
                target=target, volumes=volumes, category=category, description=description)


# Only these recipes can supply Docker arguments. GitHub data is display-only.
CATALOG = {
    'uptime-kuma': app('Uptime Kuma', 'louislam/uptime-kuma', 'MIT', 'louislam/uptime-kuma:2-slim',
                       13001, 3001, ['/app/data'], 'Monitoring', 'Check availability and publish status pages.'),
    'memos': app('Memos', 'usememos/memos', 'MIT', 'neosmemo/memos:stable',
                 15230, 5230, ['/var/opt/memos'], 'Productivity', 'Capture quick notes in a private timeline.'),
    'gitea': app('Gitea', 'go-gitea/gitea', 'MIT', 'gitea/gitea:latest',
                 13000, 3000, ['/data'], 'Development', 'Host Git repositories, pull requests and issues.'),
    'home-assistant': app('Home Assistant', 'home-assistant/core', 'Apache-2.0',
                          'ghcr.io/home-assistant/home-assistant:stable', 18123, 8123, ['/config'],
                          'Automation', 'Control smart devices. Linux only, with limited network discovery.'),
    'synapse': app('Synapse', 'element-hq/synapse', 'AGPL-3.0-or-later', 'matrixdotorg/synapse:latest',
                   18008, 8008, ['/data'], 'Communication', 'Run a Matrix homeserver for your chat clients.'),
    'nextcloud': app('Nextcloud', 'nextcloud/server', 'AGPL-3.0-or-later', 'nextcloud:stable-apache',
                     18080, 80, ['/var/www/html'], 'Productivity', 'Sync files and collaborate on shared folders.'),
    'grafana': app('Grafana OSS', 'grafana/grafana', 'AGPL-3.0-only', 'grafana/grafana:latest',
                   13002, 3000, ['/var/lib/grafana'], 'Monitoring', 'Visualize metrics and build dashboards.'),
    'prometheus': app('Prometheus', 'prometheus/prometheus', 'Apache-2.0', 'prom/prometheus:latest',
                      19090, 9090, ['/prometheus'], 'Monitoring', 'Collect time series and query service metrics.'),
    'gotify': app('Gotify', 'gotify/server', 'MIT', 'gotify/server:latest',
                  18081, 80, ['/app/data'], 'Communication', 'Send push notifications to your own devices.'),
    'actual': app('Actual Budget', 'actualbudget/actual', 'MIT', 'actualbudget/actual-server:latest',
                  15006, 5006, ['/data'], 'Productivity', 'Organize expenses and plan a budget.'),
    'jellyfin': app('Jellyfin', 'jellyfin/jellyfin', 'GPL-2.0', 'jellyfin/jellyfin:latest',
                    18096, 8096, ['/config', '/cache', '/media'], 'Media', 'Stream your own films, music and shows.'),
    'linkding': app('linkding', 'sissbruecker/linkding', 'MIT', 'sissbruecker/linkding:latest',
                    19091, 9090, ['/etc/linkding/data'], 'Productivity', 'Save, tag and search your bookmarks.'),
    'freshrss': app('FreshRSS', 'FreshRSS/FreshRSS', 'AGPL-3.0', 'freshrss/freshrss:latest',
                    18082, 80, ['/var/www/FreshRSS/data','/var/www/FreshRSS/extensions'],
                    'Productivity', 'Read and organize RSS and Atom subscriptions.'),
    'it-tools': app('IT-Tools', 'corentinth/it-tools', 'GPL-3.0', 'corentinth/it-tools:latest',
                    18083, 80, [], 'Development', 'Use browser-based formatters, converters and developer tools.'),
    'caddy': app('Caddy', 'caddyserver/caddy', 'Apache-2.0', 'caddy:2',
                 18181, 80, ['/data', '/config'], 'Networking', 'Reverse proxy a running Hostman service over local HTTP.'),
}


def docker(*args, timeout=35, on_line=None):
    command = ['docker']
    if sys.platform == 'linux':
        command += ['--host=unix:///var/run/docker.sock']
    try:
        if on_line:
            # Keep CLI registry credentials and stream layer events without a shell.
            with subprocess.Popen(command + list(args), stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                  stderr=subprocess.STDOUT, encoding='utf-8', errors='replace') as child:
                deadline = Timer(timeout, child.kill)
                deadline.start()
                recent = deque(maxlen=5)
                try:
                    for line in child.stdout:
                        recent.append(line)
                        on_line(line)
                    if child.wait():
                        raise ValueError(''.join(recent).strip()[-700:] or 'Docker pull failed or timed out.')
                finally:
                    deadline.cancel()
                return ''
        result = subprocess.run(command + list(args), capture_output=True, encoding='utf-8',
                                errors='replace', timeout=timeout, stdin=subprocess.DEVNULL)
    except FileNotFoundError:
        raise ValueError('Docker is missing. Install Docker Engine and start its service.')
    if result.returncode:
        raise ValueError(result.stderr.strip()[-700:] or 'Docker command failed.')
    return result.stdout.strip()


def services(stats=False):
    # Resolve immutable IDs before sending any lifecycle action, never a user-supplied name.
    lines = docker('ps', '-a', '--no-trunc', '--filter', 'label='+LABEL, '--format',
                   '{{.ID}} {{.Names}} {{.State}} {{.Label "'+LABEL+'"}}')
    result = {}
    running = []
    for row in lines.splitlines():
        cid, name, state, key = row.split(' ', 3)
        if key not in CATALOG or name != 'hostman-'+key:
            continue
        result[key] = dict(container=cid, state=state)
        if state == 'running':
            running.append(cid)
    if stats and running:
        rows = docker('stats', '--no-stream', '--format', '{{json .}}', *running)
        for line in rows.splitlines():
            item = json.loads(line)
            key = item['Name'].removeprefix('hostman-')
            if key in result:
                result[key]['metrics'] = dict(cpu=item['CPUPerc'], memory=item['MemUsage'],
                                              network=item['NetIO'], disk=item['BlockIO'])
    return result


def details(key):
    def github(path):
        req = urllib.request.Request('https://api.github.com/repos/'+CATALOG[key]['repo']+path,
                                     headers={'User-Agent': 'ByDT-Hostman'})
        with urllib.request.urlopen(req, timeout=6) as response:
            return json.loads(response.read(1024*1024))
    result = {}
    try:
        repo = github('')
        result.update(description=(repo.get('description') or '')[:500], stars=repo.get('stargazers_count'))
        release = github('/releases/latest')
        result.update(version=release['tag_name'][:100], published=release['published_at'][:10])
    except (OSError, ValueError, KeyError, TypeError):
        result['offline'] = True
    return result


def install(key, option, installed, progress=None, *, updating=False):
    spec = CATALOG[key]
    if key in installed:
        raise ValueError('Already installed. Use Start or Restart.')
    if key == 'home-assistant':
        if sys.platform != 'linux' or int(docker('version','--format','{{.Server.Version}}').split('.')[0]) < 23:
            raise ValueError('Home Assistant requires Linux with Docker Engine 23 or later.')
    if key == 'synapse' and not updating:
        option = domain(option)
    if key == 'caddy' and (option not in installed or installed[option]['state'] != 'running'):
        raise ValueError('Choose a running Hostman service to proxy.')
    name = 'hostman-'+key
    mounts = []
    for index, path in enumerate(spec['volumes']):
        mounts.extend(['--volume', f'{name}-{index}:{path}'])
    if progress:
        progress.advance()
    if not updating:
        docker('pull', spec['image'], timeout=900, on_line=progress.layer if progress else None)
    if progress:
        progress.advance()
    args = ['--name', name, '--label', LABEL+'='+key, '--restart', 'unless-stopped',
            '--publish', f'127.0.0.1:{spec["port"]}:{spec["target"]}', *mounts]
    if key == 'synapse' and not updating:
        docker('run', '--rm', *mounts, '-e', 'SYNAPSE_SERVER_NAME='+option,
               '-e', 'SYNAPSE_REPORT_STATS=no', spec['image'], 'generate', timeout=120)
    if updating:
        args += ['--label', LABEL+'.update='+updating]
    command = []
    if key == 'caddy':
        # Only Caddy and its selected upstream share this dedicated bridge.
        network = 'hostman-proxy-'+option
        if not docker('network', 'ls', '--filter', 'name=^'+network+'$', '--format', '{{.Name}}'):
            docker('network', 'create', '--label', LABEL+'=caddy', network)
        owned = docker('network', 'inspect', network, '--format', '{{index .Labels "'+LABEL+'"}}')
        if owned != 'caddy':
            raise ValueError('The proxy network name is already in use.')
        upstream = installed[option]['container']
        members = json.loads(docker('network', 'inspect', network, '--format', '{{json .Containers}}'))
        if upstream not in (members or {}):
            docker('network', 'connect', network, upstream)
        # Keep traffic to this local container on the private Docker bridge.
        args += ['--network', network, '-e', 'NO_PROXY=hostman-'+option, '-e', 'no_proxy=hostman-'+option]
        command = ['caddy', 'reverse-proxy', '--from', ':80', '--to',
                   'hostman-'+option+':'+str(CATALOG[option]['target'])]
    elif 'caddy' in installed:
        # A reinstalled upstream needs to rejoin its existing proxy bridge.
        network = 'hostman-proxy-'+key
        networks = docker('inspect', '--format', '{{json .NetworkSettings.Networks}}',
                          installed['caddy']['container'])
        if network in (json.loads(networks) or {}):
            owned = docker('network', 'inspect', network, '--format', '{{index .Labels "'+LABEL+'"}}')
            if owned != 'caddy':
                raise ValueError('The proxy network name is already in use.')
            args += ['--network', network]
    if progress:
        progress.advance()
    cid = docker('run', '-d', *args, spec['image'], *command, timeout=120)
    if progress:
        progress.advance()
        if docker('inspect', '--format', '{{.State.Running}}', cid) != 'true':
            raise ValueError('The container exited during startup. Check its Docker logs.')
    return cid


def dispatch(request, notify=None):
    action = request['action']
    key = request.get('id')
    if action == 'catalog':
        return [dict(id=k, **v) for k, v in CATALOG.items()]
    if action == 'logo' and key in CATALOG:
        from branding import logo
        return logo(key, paths()[0])
    if action not in ('state', 'dns', 'lan', 'preferences', 'get', 'details', 'install', 'start', 'stop', 'restart', 'delete'):
        raise ValueError('Unknown hosting action.')
    if action not in ('state', 'dns', 'lan') and key not in CATALOG:
        raise ValueError('Unknown library service.')
    if action == 'details':
        return details(key)
    root, _ = paths()
    root.mkdir(mode=0o755, parents=True, exist_ok=True)
    os.umask(0o077)
    with sqlite3.connect(root/'library.sqlite3') as db:
        db.execute('CREATE TABLE IF NOT EXISTS collection (id TEXT PRIMARY KEY, acquired TEXT DEFAULT CURRENT_TIMESTAMP)')
        db.execute('CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, enabled INTEGER NOT NULL)')
        policies.initialize(db)
        if action == 'lan':
            if 'lan' not in request:
                return policies.read(db)
            lan = policies.validate_lan(request['lan'])
            if lan:
                policies.enable_dns()
            db.execute('INSERT OR REPLACE INTO network VALUES (1,?)', (json.dumps(lan),))
            if lan:
                db.execute("INSERT OR REPLACE INTO settings VALUES ('dns',1)")
            policies.publish(root,db,CATALOG)
            return {'message':'LAN access saved.' if lan else 'LAN access disabled.'}
        if action == 'get':
            db.execute('INSERT OR IGNORE INTO collection(id) VALUES (?)', (key,))
            return {'message': 'Added to My stuff.'}
        if action == 'dns':
            if type(request.get('enabled')) is not bool:
                raise ValueError('Choose on or off.')
            db.execute("INSERT OR REPLACE INTO settings VALUES ('dns', ?)", (request['enabled'],))
            return {'message': 'DNS visibility saved.'}
        collection = [row[0] for row in db.execute('SELECT id FROM collection')]
        if action == 'state':
            pref = db.execute("SELECT enabled FROM settings WHERE name='dns'").fetchone()
            result = dict(collection=collection, dns=bool(pref[0]) if pref else None, services={}, **policies.read(db))
            try:
                result['services'] = services(request.get('stats') is True)
            except (ValueError, subprocess.TimeoutExpired) as exc:
                result['error'] = str(exc)
            return result
    if action == 'install' and key not in collection:
        raise ValueError('Get the service from Library before installing.')
    if action == 'delete' and request.get('confirm') is not True:
        raise ValueError('Confirm removal of this Hostman container first.')
    if action in ('install','preferences'):
        policies.flags(request)
    with policies.lock(root,key):
        return change_service(root,key,action,request,notify)


def change_service(root,key,action,request,notify):
    progress = Progress(action, notify) if notify and action in STAGES else None
    try:
        installed = services()
    except ValueError:
        if action not in ('start', 'install') or sys.platform != 'linux' or os.environ.get('HOSTMAN_DATA_DIR'):
            raise
        subprocess.run(['systemctl', 'start', 'docker.service'], check=True, timeout=60)
        installed = services()
    if action == 'install' and key in installed:
        raise ValueError('Already installed. Use Start or Restart.')
    if action in ('install','preferences') and request.get('dnsRecord'):
        policies.enable_dns()
    if action == 'install':
        install(key, request.get('option', ''), installed, progress)
    else:
        if key not in installed:
            raise ValueError('No matching Hostman container.')
        cid = installed[key]['container']
        if progress:
            progress.advance()
        if action == 'preferences':
            policies.save(root,CATALOG,request,installed[key]['state']=='running')
            return {'message':'Service settings saved.'}
        if action == 'delete':
            # Never pass -v or --force. Bind the user's confirmation to the same container.
            if request.get('container') and request['container'] != cid:
                raise ValueError('The container changed. Refresh Hosting and confirm again.')
            if installed[key]['state'] in ('running', 'restarting'):
                docker('stop', cid, timeout=90)
            if progress:
                progress.advance()
            docker('rm', cid, timeout=90)
            policies.save(root,CATALOG,request,False)
            if progress:
                progress.advance()
            return {'message': CATALOG[key]['name']+' deleted. Saved data and My stuff were kept.'}
        docker(action, cid, timeout=90)
    policies.save(root,CATALOG,request,action!='stop')
    if progress:
        progress.advance()
    return {'message': CATALOG[key]['name']+' · '+action+' complete.'}


if __name__ == '__main__':
    try:
        def notify(event):
            print(json.dumps({'progress': event}), flush=True)
        print(json.dumps(dispatch(json.load(sys.stdin), notify)))
    except Exception as exc:
        print(json.dumps({'failure': str(exc)}))
        sys.exit(1)
