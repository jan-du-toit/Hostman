"""On-demand upstream icons. Only catalog entries can select a resource."""
import base64
import time
import urllib.request

from hosts import atomic

MAX_BYTES = 256 * 1024
SOURCES = {
    "linkding": "sissbruecker/linkding/HEAD/bookmarks/static/logo-192.png",
    "freshrss": "FreshRSS/FreshRSS/HEAD/p/themes/icons/favicon-256.png",
    "it-tools": "corentinth/it-tools/HEAD/public/favicon-32x32.png",
    "uptime-kuma": "louislam/uptime-kuma/HEAD/public/icon-192x192.png",
    "memos": "usememos/memos/HEAD/web/public/logo.svg",
    "gitea": "go-gitea/gitea/HEAD/public/assets/img/logo.svg",
    "home-assistant": "home-assistant/frontend/HEAD/public/static/icons/favicon-192x192.png",
    "synapse": "element-hq/synapse/HEAD/docs/favicon.png",
    "nextcloud": "nextcloud/server/HEAD/core/img/favicon-touch.png",
    "grafana": "grafana/grafana/HEAD/public/img/grafana_icon.svg",
    "prometheus": "prometheus/prometheus/HEAD/web/ui/mantine-ui/public/favicon.svg",
    "gotify": "gotify/logo/HEAD/gotify-logo-small.png",
    "actual": "actualbudget/actual/HEAD/packages/desktop-client/public/apple-touch-icon.png",
    "jellyfin": "jellyfin/jellyfin-ux/HEAD/branding/SVG/icon-transparent.svg",
    "caddy": "caddyserver/website/HEAD/src/resources/images/favicon.png"
}


def logo(key, root):
    source = SOURCES[key]
    png = source.endswith('.png')
    path = root / 'logos' / (key + ('.png' if png else '.svg'))
    data = None
    try:
        if path.is_file() and path.stat().st_size <= MAX_BYTES:
            data = path.read_bytes()
        if not data or time.time() - path.stat().st_mtime > 7 * 86400:
            request = urllib.request.Request('https://raw.githubusercontent.com/' + source,
                                             headers={'User-Agent': 'ByDT-Hostman'})
            with urllib.request.urlopen(request, timeout=6) as response:
                raw = response.read(MAX_BYTES + 1)
            valid = raw.startswith(b'\x89PNG\r\n\x1a\n') if png else b'<svg' in raw[:1024]
            if valid and len(raw) <= MAX_BYTES:
                data = raw
                atomic(path, data, 0o600)
    except OSError:
        pass  # Offline or read-only machines can still use previously fetched marks.
    return {'png': png, 'data': base64.b64encode(data).decode('ascii') if data else None}
