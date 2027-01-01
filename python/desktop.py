"""Unprivileged Linux desktop window for the local Hostman service."""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit

import gi

gi.require_version('Gtk', '3.0')
try:
    gi.require_version('WebKit2', '4.1')
except ValueError:
    gi.require_version('WebKit2', '4.0')
from gi.repository import Gtk, WebKit2

if os.geteuid() == 0:
    raise SystemExit('Open Hostman as your desktop user, without sudo.')

port = int(json.loads(Path('/var/lib/hostman/state.json').read_text())['dashboard']['port'])
origin = f'http://localhost:{port}'
window = Gtk.Window(title='Hostman')
window.set_default_size(1250, 820)
window.connect('destroy', Gtk.main_quit)
view = WebKit2.WebView.new_with_context(WebKit2.WebContext.new_ephemeral())


def navigate(webview, decision, kind):
    if kind not in (WebKit2.PolicyDecisionType.NAVIGATION_ACTION, WebKit2.PolicyDecisionType.NEW_WINDOW_ACTION):
        return False
    uri = decision.get_navigation_action().get_request().get_uri()
    if uri.startswith(origin+'/'):
        return False
    decision.ignore()
    dest = urlsplit(uri)
    if (dest.scheme == 'https' and dest.hostname == 'github.com') or (dest.scheme == 'http' and (dest.hostname == '127.0.0.1' or (dest.hostname or '').endswith('.hostman'))):
        Gtk.show_uri_on_window(window, uri, 0)
    return True


view.connect('decide-policy', navigate)
window.add(view)
window.show_all()
view.load_uri(origin+'/')
Gtk.main()
