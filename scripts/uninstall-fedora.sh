#!/usr/bin/env bash
set -euo pipefail
if ((EUID != 0)); then echo 'Run this script with sudo.' >&2; exit 1; fi
systemctl disable --now hostman-app-updates.timer || true
if systemctl is-active --quiet hostman-app-updates.service; then
  echo 'An app update is running. Wait for it to finish and retry uninstall.' >&2
  exit 1
fi
rm -f /etc/systemd/system/hostman-app-updates.timer /etc/systemd/system/hostman-app-updates.service
/opt/hostman/current/bin/hostman.mjs dns disable
systemctl disable --now hostman-dashboard.service || true
systemctl disable --now hostman-dns.service
rm -f /etc/systemd/system/hostman-dns.service /etc/systemd/system/hostman-dashboard.service /usr/local/bin/hostman /usr/local/bin/hostmanager
systemctl daemon-reload
rm -f /etc/pam.d/hostman /usr/local/share/applications/bydt-hostman.desktop
rm -rf /opt/hostman
echo 'Hostman uninstalled. Managed hosts and /var/lib/hostman backups are retained.'
echo 'Before uninstalling, run hostman clear --yes if you want to remove managed hosts.'
