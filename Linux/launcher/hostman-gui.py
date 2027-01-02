#!/usr/bin/env python3
"""Open Hostman's dashboard in its own Chromium application window."""
import fcntl
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
import urllib.request

def browser():
    for name in ('chromium', 'chromium-browser'):
        path = shutil.which(name)
        if path: return path
    if Path('/snap/bin/chromium').is_file(): return '/snap/bin/chromium'
    raise RuntimeError('Chromium is missing. Run the Hostman installer again to install it.')

def profile_path(home=None):
    home = Path(home or Path.home())
    # Ubuntu's Chromium Snap can write here without disabling its sandbox.
    if Path('/snap/bin/chromium').exists(): return home/'snap/chromium/common/hostman-profile'
    return home/'.local/share/hostman/chromium-profile'

def healthy(url):
    try:
        opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(url+'/api/health', timeout=1) as response:
            return json.load(response).get('service')=='hostman-dashboard'
    except Exception: return False

def error_window(message):
    import tkinter as tk
    from tkinter import ttk
    win=tk.Tk(className='Hostman');win.title('Hostman');win.geometry('540x210')
    ttk.Label(win,text='Hostman could not open',font=('Sans',17,'bold')).pack(padx=24,pady=(22,12),anchor='w')
    ttk.Label(win,text=message,wraplength=485).pack(padx=24,anchor='w')
    ttk.Button(win,text='Close',command=win.destroy).pack(pady=20);win.mainloop()

def main():
    if os.geteuid()==0: raise RuntimeError('Open Hostman from your application menu as your normal user.')
    if not (os.environ.get('DISPLAY') or os.environ.get('WAYLAND_DISPLAY')): raise RuntimeError('A GNOME or KDE graphical session is required.')
    state=json.loads(Path('/var/lib/hostman/state.json').read_text())
    url='http://127.0.0.1:'+str(state['dashboard']['port'])
    exe=browser();profile=profile_path();profile.mkdir(parents=True,exist_ok=True,mode=0o700)
    lock=(profile.parent/'hostman-window.lock').open('a')
    try: fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    except BlockingIOError: return
    if not healthy(url):
        pkexec=shutil.which('pkexec')
        if not pkexec: raise RuntimeError('The dashboard is stopped. Run sudo hostman dashboard start, then reopen Hostman.')
        if subprocess.run([pkexec,'/usr/local/bin/hostman','dashboard','start']).returncode: raise RuntimeError('Dashboard start was cancelled or failed.')
        for _ in range(30):
            if healthy(url): break
            time.sleep(.2)
        else: raise RuntimeError('Dashboard is unavailable. Check journalctl -u hostman-dashboard.')
    state_dir=profile.parent;log=(state_dir/'app.log').open('w')
    with log:
        subprocess.run([exe,'--app='+url,'--user-data-dir='+str(profile),
            '--class=hostman','--name=hostman','--window-size=1180,800',
            '--no-first-run','--no-default-browser-check','--disable-sync'],stdout=log,stderr=log)

if __name__=='__main__':
    try: main()
    except Exception as exc:
        if os.environ.get('DISPLAY') or os.environ.get('WAYLAND_DISPLAY'):
            try: error_window(str(exc))
            except Exception: print('Hostman: '+str(exc),file=sys.stderr)
        else: print('Hostman: '+str(exc),file=sys.stderr)
        sys.exit(1)
