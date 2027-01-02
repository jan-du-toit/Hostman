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

## Try a local hostname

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

## Updates and support

Back up your hosts file and settings before upgrading. Use the same edition as
your current installation. Run `hostman update --check` on a GitHub release
build, then follow the [update instructions](USER-GUIDE.md#update-and-uninstall).

[User guide](USER-GUIDE.md) · [Release notes](RELEASE-NOTES.md) · [Build and publish](PUBLISHING.md)

[ByDT Softwares](mailto:info@bydt-softwares.co.za) · [MIT license](LICENSE)
