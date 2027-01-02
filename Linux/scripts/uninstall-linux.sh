#!/usr/bin/env bash
set -euo pipefail
if ((EUID != 0)); then echo 'Run sudo hostman uninstall.' >&2; exit 1; fi
if [[ -n "${HOSTMAN_DATA_DIR:-}" || -n "${HOSTMAN_HOSTS_FILE:-}" ]]; then echo 'Unset test path overrides before uninstalling.' >&2; exit 1; fi
/usr/bin/python3 /opt/hostman/current/app/python/system.py disable
/usr/bin/python3 /opt/hostman/current/installer/linux-installer.run --remove-shortcuts
systemctl disable --now hostman-dashboard.service hostman-proxy.service
rm -f /etc/systemd/system/hostman-dns.service /etc/systemd/system/hostman-dashboard.service /etc/systemd/system/hostman-proxy.service
rm -f /usr/local/bin/hostman /usr/local/bin/hostmanager /usr/local/bin/hostman-gui
rm -f /usr/share/applications/hostman.desktop /usr/share/icons/hicolor/scalable/apps/hostman.svg /etc/pam.d/hostman
systemctl daemon-reload
if command -v update-desktop-database >/dev/null; then update-desktop-database /usr/share/applications; fi
if [[ -L /opt/hostman ]]; then echo 'Refusing to remove a symlinked installation folder.' >&2; exit 1; fi
rm -rf -- /opt/hostman
echo 'Hostman removed. Managed hosts and /var/lib/hostman backups are kept.'
echo 'Chromium is kept because other applications may use it.'
