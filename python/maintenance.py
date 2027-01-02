"""Daily, opt-in Docker image updates for Hostman-managed Linux containers."""
from datetime import datetime, timezone
import json
import os
import secrets
import sqlite3
import sys
import time
from hosting import CATALOG, LABEL, docker, install, paths, policies, services


def ready(cid):
    for attempt in range(60):
        state = json.loads(docker('inspect','--format','{{json .State}}',cid))
        if not state['Running'] or state.get('Restarting'):
            break
        health = state.get('Health',{}).get('Status')
        if health=='healthy' or (not health and attempt>=5):
            return
        if health=='unhealthy':
            break
        time.sleep(1)
    raise ValueError('Replacement failed its startup check.')


def update_one(key, option):
    installed = services()
    app = installed.pop(key, None)
    if not app or app['state']!='running':
        return 'Skipped while stopped or missing'
    cid = app['container']
    image = CATALOG[key]['image']
    if docker('inspect','--format','{{.Config.Image}}',cid)!=image:
        raise ValueError('Image differs from the catalog. Review manually.')
    if key=='caddy':
        networks = json.loads(docker('inspect','--format','{{json .NetworkSettings.Networks}}',cid))
        targets = [name for name in installed if 'hostman-proxy-'+name in networks]
        if len(targets)!=1 or installed[targets[0]]['state']!='running':
            return 'Skipped while proxy target is unavailable'
        option = targets[0]
    docker('pull',image,timeout=900)
    if docker('inspect','--format','{{.Image}}',cid)==docker('image','inspect','--format','{{.Id}}',image):
        return 'Up to date'
    if services().get(key)!=app:
        return 'Skipped because container changed'
    name = 'hostman-'+key
    token = secrets.token_hex(12)
    renamed = False
    docker('stop',cid,timeout=90)
    try:
        docker('rename',cid,name+'-previous-'+token)
        renamed = True
        new_id = install(key,option,installed,updating=token)
        ready(new_id)
    except Exception:
        if renamed:
            # Docker run can leave a stopped container even when it exits with an error.
            failed = docker('ps','-aq','--no-trunc','--filter','label='+LABEL+'.update='+token)
            if failed:
                docker('rm','--force',failed,timeout=90)
            docker('rename',cid,name)
        docker('start',cid,timeout=90)
        raise
    docker('rm',cid,timeout=90)
    return 'Updated'


def main():
    os.umask(0o077)
    root,_ = paths()
    database = root/'library.sqlite3'
    if not database.exists():
        return 0
    failures = 0
    with sqlite3.connect(database) as db:
        policies.initialize(db)
        keys = [key for key, in db.execute('SELECT id FROM policies WHERE auto=1') if key in CATALOG]
        for key in keys:
            try:
                with policies.lock(root,key):
                    row = db.execute('SELECT option FROM policies WHERE id=? AND auto=1',(key,)).fetchone()
                    if not row:
                        continue
                    try:
                        result = update_one(key,row[0])
                    except Exception as error:
                        result = 'Update failed. Check the service journal.'
                        print(key,error,file=sys.stderr)
                        failures += 1
                    stamp = datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')
                    db.execute('UPDATE policies SET status=? WHERE id=?',(result+' · '+stamp,key))
                    db.commit()
                    print(key,result)
            except ValueError as error:
                print(key,error,file=sys.stderr)
    return int(bool(failures))


if __name__=='__main__':
    sys.exit(main())
