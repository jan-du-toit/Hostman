# Hostman

**Self-host apps on Linux and give them a name on your network.**

[Install](#install-on-linux) · [App catalog](docs/LIBRARY.md) · [Network setup](docs/NETWORK.md) · [Command reference](#common-commands) · [MIT license](LICENSE)

Hostman runs open-source apps using Docker Engine. Pick an app, install it,
and watch live CPU, memory, network and disk charts. Give it a private address
like `http://uptime-kuma.hostman/` and choose which devices can connect.

![Hostman showing two live services, their private addresses and resource usage](docs/images/hosting.png)

**2.1.0 development build** · ByDT Softwares · Fedora and Ubuntu

| Workspace | What you can do |
| --- | --- |
| **Hosting** | Open, start, stop, restart or delete apps. Manage DNS names and daily updates. |
| **My stuff** | Save apps in a local SQLite collection and reinstall them later. |
| **Library** | Browse 15 apps, check upstream releases and review licenses. |
| **DNS** | Manage hosts, groups, blocking rules, allowed devices and query activity. Show this tab in Settings. |

## Install on Linux

Use a systemd-based Fedora or Ubuntu host. Extract the Linux Desktop or CLI
ZIP, enter its folder and run `sudo bash setup-linux.sh`. In a source checkout
the same command asks which edition to install.

| Edition | Source install command | What opens |
| --- | --- | --- |
| Desktop | `sudo bash setup-linux.sh --desktop` | A Hostman launcher opens the local dashboard in a GTK/WebKit window. |
| CLI | `sudo bash setup-linux.sh --cli` | Run `sudo hostman` in a terminal. Setup asks whether to enable the local web GUI. |

Use `--cli --web-gui` or `--cli --no-web-gui` for unattended installs. A fresh
unattended install defaults to CLI with the GUI off. Updates keep your edition
and dashboard choice. Both editions install missing Docker Engine packages,
enable the local daemon and use its system socket. No Docker Desktop subscription
is needed on Linux. The installer leaves system DNS priority unchanged.

When enabled, the GUI listens on **http://localhost:8090** by default. Sign
in with a system administrator account. Run the Desktop launcher as your normal
user. To enable the GUI later, run `sudo hostman dashboard enable`.
The dashboard controls the local Docker daemon with administrative privileges.
Keep it on loopback. To use the GUI from another computer, forward the port
over SSH.

## Start your first service

1. Open **Library**, select Memos and review the GitHub release and license.
2. Select **Get**. This adds Memos to **My stuff** without downloading an image.
3. Choose whether to enable **Auto updates** and **Add Hostman DNS record**.
   Both start off. Select **Install** to pull the image and create its persistent volume.
4. Follow the current step and overall progress bars. The time remaining is an
   estimate based on Docker layer events and completed steps.
5. Open **Hosting** to start, stop or restart Memos. The live charts track CPU,
   memory, network traffic and disk I/O. Hover over a chart to inspect a sample.
   Allow time for first startup.

The same workflow works in a terminal.

```bash
hostman library
hostman library memos
sudo hostman get memos
sudo hostman my-stuff
sudo hostman install memos
sudo hostman hosting
sudo hostman stop memos
sudo hostman start memos
```

To remove Memos, choose **Delete** in Hosting and confirm, or run
`sudo hostman delete memos --yes`. Hostman removes the container and its
writable layer. Changes outside the named volumes are lost. The volumes,
image and My stuff entry remain available for reinstallation.

Open Memos at http://127.0.0.1:15230 on the host. Keep the service local until
you finish onboarding. See [the catalog](docs/LIBRARY.md) for service-specific
setup, including Matrix and Home Assistant.

**Settings** lets you show or hide DNS tools without changing the system
resolver. To use a reverse proxy, start a service, select **Set up Caddy**,
get it, and choose the running service to forward to. Switch the proxy off
or on under Settings. This initial configuration supports one local HTTP
upstream at http://127.0.0.1:18181.

## Use a .hostman address

Choose **Hosting → App settings → Add Hostman DNS record** and save.
For local browsing, use Hostman as the computer's DNS resolver. For other
devices, open **DNS → Network access**, select the server's private IPv4
address and allow individual clients. Set those devices' DNS server to that
address. Open `http://memos.hostman/` in a browser.

LAN sharing allows **all enabled app addresses** over plain HTTP for the
listed clients. Use a trusted LAN, configure accounts first and keep the
dashboard local. See [Network setup and updates](docs/NETWORK.md) for firewall
ports, MAC matching, backups and CLI examples.

## Windows

The existing Windows installer and DNS commands remain available. The new
edition selector, desktop launcher and automated Docker Engine setup target
Linux. Windows hosting requires a compatible Docker CLI and a Linux daemon
accessible to the account running Hostman. The Windows installer does not
install Docker Desktop or accept subscription terms.

## Open the menu

On Windows, right-click Terminal or PowerShell and choose **Run as administrator**,
then enter:

```powershell
hostman
```

On Fedora or Ubuntu, enter:

```bash
sudo hostman
```

Choose an option by typing its number. You can add, edit, enable, disable and
remove names, manage groups, check your setup, update Hostman or uninstall it.
The menu stays open until you choose Exit.

You can run `hostman list` or `hostman help` without administrator access. Changes
to your computer's hosts or DNS settings need administrator access.

## Optional DNS setup

DNS is the system that turns names into addresses. Hostman's optional DNS mode
checks your local names and blocking rules, then asks another DNS server about
names it does not know. Installing Hostman does not switch this mode on.

On Fedora or Ubuntu:

```bash
sudo hostman dns setup
```

On Windows, use an Administrator terminal:

```powershell
hostman dns setup
```

The setup questions cover:

- **Upstream servers:** the DNS servers used for other names. Press Enter to keep
  the suggested addresses if you do not need a particular network DNS server.
- **TTL:** how long other software may remember a local DNS answer. Keep the
  suggested value if you are unsure.
- **Query activity:** whether to keep a short list of recent DNS lookups.
- **Dashboard:** answer `y` if you want to manage DNS in your browser.
- **Dashboard port:** press Enter to use `8090`, or choose a different number.
- **DNS priority:** answer `y` to use Hostman for normal DNS lookups on this computer.

If you enabled the dashboard, open **http://localhost:8090** on the same computer.
Sign in with your **system administrator username and password**. On Windows,
use your account password, not your Windows Hello PIN.

With DNS tools enabled, the dashboard lets you manage names, groups, upstream servers, blocking rules and
DNS controls. It also shows recent activity when query logging is enabled. You
can rerun the setup command whenever you want to change your choices.

## Common commands

These examples use Windows syntax. On Fedora or Ubuntu, add `sudo` before commands
that change settings. You can also perform these tasks from the menu.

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
