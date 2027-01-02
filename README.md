# Hostman

**Linux hosts, DNS and reverse proxy management for Ubuntu and Fedora.**

Give local services readable names, check how applications resolve them, and route
HTTP requests to the right port. Hostman works in a terminal or through a desktop
dashboard. Both editions use the same hosts records and service settings.

## Install 2.1.1

Open **Releases** on GitHub and select **Hostman v2.1.1**. Pick one edition and
one installation method. The standalone scripts download the matching ZIP and
check its size, SHA-256 digest and package version before installation.

| Edition | Best for | Full package | Standalone installer |
| --- | --- | --- | --- |
| CLI | Servers and terminal users | `Hostman-v2.1.1-CLI.zip` | `install-cli.sh` |
| Desktop | Workstations with a graphical session | `Hostman-v2.1.1-Desktop.zip` | `install-desktop.sh` |

For a ZIP, extract it and open a terminal in the extracted folder. For a
standalone installer, open a terminal in the download folder. Check the SHA-256
value in the release notes and review the script before running it.

**CLI**

```bash
sudo bash install-cli.sh
hostman version
```

**Desktop**

```bash
bash install-desktop.sh
```

Start Desktop as your normal user. Choose **Included package** in the extracted
ZIP or use the download option in the standalone script. Approve the system
prompt, then open **Hostman** from the applications menu.

Both editions require a running systemd installation, Bash, Python 3.9+, CA
certificates and administrator access. Setup uses an installed Node.js 22+ or
downloads a verified Node.js 22 runtime. Desktop uses Tk, Polkit and Chromium.
Internet access is required for downloads and any missing dependencies.

## Optional DNS setup

For a development server already listening on port 3000, run the following.

```bash
sudo hostman add app.test 127.0.0.1
hostman doctor app.test --port 3000
```

Open [app.test:3000](http://app.test:3000) in your browser. To remove the entry,
run `sudo hostman remove app.test`.

## Everyday tasks

| Task | Command |
| --- | --- |
| Review managed records | `hostman list` |
| Configure local DNS and blocking | `sudo hostman dns setup` |
| Route a local HTTP hostname | `sudo hostman proxy add api.test http://127.0.0.1:3000` |
| Check the local Tailscale client | `hostman tailscale status` |
| Follow service errors | `sudo hostman log -error -tail` |
| See all commands | `hostman help` |

The dashboard listens on [127.0.0.1:8090](http://127.0.0.1:8090) by default.
Sign in with a Linux administrator account. On a fresh CLI installation, enable
the optional dashboard with `sudo hostman dashboard enable`. System DNS changes
only when you enable DNS priority.

With DNS tools enabled, the dashboard lets you manage names, groups, upstream servers, blocking rules and
DNS controls. It also shows recent activity when query logging is enabled. You
can rerun the setup command whenever you want to change your choices.

Back up your hosts file and settings before upgrading. Use the same edition as
your current installation. Run `hostman update --check` on a GitHub release
build, then follow the [update instructions](USER-GUIDE.md#update-and-uninstall).

[User guide](USER-GUIDE.md) · [Release notes](RELEASE-NOTES.md) · [Build and publish](PUBLISHING.md)

| What you want to do | Command |
| --- | --- |
| See your names and addresses | `hostman list` |
| See all hosts-file entries | `hostman list --all` |
| Add a name for a network device | `hostman add files.test 192.168.1.50` |
| Change its address | `hostman set files.test --ip 192.168.1.60` |
| Temporarily turn off a name | `hostman disable files.test` |
| Turn it back on | `hostman enable files.test` |
| Remove a name | `hostman remove files.test` |
| Check your installation | `hostman doctor` |
| Check for an update | `hostman update --check` |
| Install the latest update | `hostman update` |
| Remove Hostman | `hostman uninstall` |
| See every command | `hostman help` |

Replace the sample IP addresses with the addresses of your own devices. For
custom local names, use an ending such as `.test` to avoid replacing a real
website's address.

## Updates and backups

`hostman update` checks the latest published Hostman release and asks before
installing it. Your names, groups, settings and backups are kept. You cannot use
this command to choose an older version.

Hostman automatically backs up changes to your hosts and saved settings. Restore
only when you want to return to an earlier state: a backup restores the **whole
hosts file and Hostman's saved settings**, not just one name. The
`hostman help` command lists the export and restore options.

Collection membership, app preferences and LAN access rules live in
`/var/lib/hostman/library.sqlite3` on Linux. Back up that file and the Docker
volumes separately. Also retain the matching `network.json` routing snapshot.
Hosts backups only cover hosts and resolver configuration.

## Remove Hostman

Run `hostman uninstall` from an Administrator terminal on Windows, or
`sudo hostman uninstall` on Fedora/Ubuntu. Confirm when asked.

Hostman restores the previous DNS settings before removing itself. It leaves
Docker Engine, containers, volumes and the SQLite collection in place. Stop
services you no longer want running before uninstalling. Your saved
hosts entries and backups remain unless you choose to remove managed entries
with `--remove-hosts`. Windows users can also remove Hostman through
**Settings → Apps → Installed apps**.

## More help

- [Installation guide](docs/INSTALLERS.md)
- [Library and self-hosting guide](docs/LIBRARY.md)
- [What's new](CHANGELOG.md)
- [Report a problem](https://github.com/jan-du-toit/Hostman/issues)

Hostman is made by **ByDT Softwares** and distributed under the [MIT License](LICENSE).

## Library licensing review

The [Library guide](docs/LIBRARY.md) covers fifteen services and links to upstream container instructions.

See [project credits and licenses](docs/THIRD-PARTY-NOTICES.md) for the
upstream terms. Hostman's MIT license permits modification and redistribution,
including commercial use, provided you keep its copyright and permission notice.
