# Hostman v2.1.1

Choose **CLI** for a terminal or **Desktop** for the graphical dashboard. Each edition has a full ZIP and a separate installer that fetches this version from GitHub.

| Edition | Extracted ZIP or standalone script | Run |
| --- | --- | --- |
| CLI | `Hostman-v2.1.1-CLI.zip` or `install-cli.sh` | `sudo bash install-cli.sh` |
| Desktop | `Hostman-v2.1.1-Desktop.zip` or `install-desktop.sh` | `bash install-desktop.sh` |

Use Ubuntu or Fedora with systemd. For ZIP installs, run the command inside the extracted folder. Choose **Included package** in Desktop. Back up your settings before upgrading. If the old updater expects a single Linux ZIP, install your edition manually.

## Changes

- DNS priority now refreshes the resolver link after a backend reload and repairs a stale link on repeated enable. A new setup prefers active systemd-resolved on mixed Linux desktops. The installer restarts active DNS after replacing the code.
- The dashboard checks the resolver used by Linux applications and warns if system nameservers changed. A separate refresh failure now tells you the action already completed.
- The new doctor command compares Hostman with application lookups. It also checks a specified TCP port or the configured HTTP proxy port.
- The log command combines the Hostman system journal with available recent DNS activity. Login events contain status only. Prior releases cannot supply historical events they never recorded.
- The internal health probe reserves check.hostman.internal. It is excluded from activity metrics.

Support is available at [info@bydt-softwares.co.za](mailto:info@bydt-softwares.co.za).
