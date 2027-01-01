"""Service preferences and the read-only routing snapshot for hostman-dns."""
import contextlib
import ipaddress
import json
import os
import re
import socket
import sqlite3
import struct
import subprocess
import sys

from hosts import atomic

PRIVATE = [ipaddress.ip_network(cidr) for cidr in ('10.0.0.0/8','172.16.0.0/12','192.168.0.0/16')]


def private(value):
    address = ipaddress.IPv4Address(value)
    if not any(address in block for block in PRIVATE):
        raise ValueError('Choose a private IPv4 address.')
    return str(address)


def interfaces():
    if sys.platform != 'linux':
        return {}
    import fcntl
    result = {}
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        for _, name in socket.if_nameindex():
            try:
                data = fcntl.ioctl(sock, 0x8915, struct.pack('256s', name.encode()[:15]))
                result[private(socket.inet_ntoa(data[20:24]))] = name
            except (OSError, ValueError):
                continue
    return result


def validate_lan(value):
    if value is None:
        return None
    if not isinstance(value, dict) or not isinstance(value.get('address'), str):
        raise ValueError('Choose a LAN interface.')
    address = private(value['address'])
    interface = interfaces().get(address)
    if not interface:
        raise ValueError('Select a private IPv4 address assigned to this computer.')
    clients = value.get('clients')
    if not isinstance(clients, list) or not 1 <= len(clients) <= 128:
        raise ValueError('Allow between 1 and 128 clients. No device is allowed by default.')
    rules = {}
    for line in clients:
        parts = line.split() if isinstance(line, str) else []
        if len(parts) not in (1,2):
            raise ValueError('Use one IPv4 address per line with an optional MAC after a space.')
        ip = private(parts[0])
        if ip == address or ip in rules:
            raise ValueError('Use unique client addresses, excluding this server.')
        mac = parts[1].lower() if len(parts)==2 else ''
        if mac and (not re.fullmatch(r'(?:[0-9a-f]{2}:){5}[0-9a-f]{2}', mac)
                    or int(mac[:2],16)&1 or mac=='00:00:00:00:00:00'):
            raise ValueError('Enter a unicast MAC such as 02:11:22:33:44:55.')
        rules[ip] = mac
    return dict(address=address, interface=interface, rules=rules)


@contextlib.contextmanager
def lock(root, key):
    # The daily timer, CLI and dashboard run in separate processes.
    with (root/('service-'+key+'.lock')).open('a') as file:
        if sys.platform == 'linux':
            import fcntl
            try:
                fcntl.flock(file, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                raise ValueError('This service already has an operation in progress.')
        yield


def initialize(db):
    db.execute('CREATE TABLE IF NOT EXISTS policies (id TEXT PRIMARY KEY, dns INTEGER, auto INTEGER, '
               'option TEXT, status TEXT, active INTEGER)')
    db.execute('CREATE TABLE IF NOT EXISTS network (id INTEGER PRIMARY KEY, lan TEXT)')


def read(db):
    saved = db.execute('SELECT lan FROM network WHERE id=1').fetchone()
    prefs = {key: dict(dnsRecord=bool(dns), autoUpdate=bool(auto), updateStatus=status)
             for key,dns,auto,status in db.execute('SELECT id,dns,auto,status FROM policies')}
    return dict(lan=json.loads(saved[0]) if saved else None, policies=prefs, interfaces=interfaces())


def publish(root, db, catalog):
    # Called inside a SQLite write transaction. Only the unprivileged resolver
    # needs the routes and client rules. It never gets Docker or database access.
    state = read(db)
    routes = {key+'.hostman':catalog[key]['port'] for key, in
              db.execute('SELECT id FROM policies WHERE dns=1 AND active=1') if key in catalog}
    path = root/'network.json'
    data = json.dumps(dict(lan=state['lan'], routes=routes)).encode()
    installed = sys.platform=='linux' and not os.environ.get('HOSTMAN_DATA_DIR')
    atomic(path, data, 0o640 if installed else 0o644)
    if installed:
        import grp
        try:
            group = grp.getgrnam('hostman')
        except KeyError:
            # Source-only use has no dedicated resolver account.
            return
        os.chown(path, 0, group.gr_gid)


def enable_dns():
    if sys.platform=='linux' and not os.environ.get('HOSTMAN_DATA_DIR'):
        subprocess.run(['systemctl','enable','--now','hostman-dns.service'], check=True, timeout=60,
                       stdout=subprocess.DEVNULL)


def flags(request):
    dns, auto = request.get('dnsRecord',False), request.get('autoUpdate',False)
    if type(dns) is not bool or type(auto) is not bool:
        raise ValueError('Choose on or off for each service setting.')
    if auto and sys.platform!='linux':
        raise ValueError('Automatic updates require the Linux systemd timer.')
    return dns, auto


def save(root, catalog, request, running):
    key = request['id']
    action = request['action']
    with sqlite3.connect(root/'library.sqlite3') as db:
        if action=='delete':
            db.execute('DELETE FROM policies WHERE id=?',(key,))
        elif action in ('install','preferences'):
            dns, auto = flags(request)
            db.execute('INSERT INTO policies VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET '
                       'dns=excluded.dns, auto=excluded.auto, active=excluded.active, '
                       'option=CASE WHEN ? THEN excluded.option ELSE policies.option END, '
                       'status=CASE WHEN policies.auto=excluded.auto AND ? THEN policies.status ELSE NULL END',
                       (key,dns,auto,request.get('option',''),None,running,action=='install',action!='install'))
            if dns:
                db.execute("INSERT OR REPLACE INTO settings VALUES ('dns',1)")
        else:
            db.execute('UPDATE policies SET active=? WHERE id=?',(running,key))
        publish(root,db,catalog)
