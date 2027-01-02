# Using Hostman

## Open and sign in

For the CLI, start with `hostman help`. To use its optional web dashboard,
run `sudo hostman dashboard enable` and open the local address below.
The application launcher and Chromium window are Desktop features.

Search for **Hostman** in the GNOME applications screen or KDE application menu. The desktop app uses an isolated Chromium profile, so its login and window are separate from your normal browsing session. It opens at 1180 × 800 and can be resized.

Use your Linux administrator username and account password. Hostman checks these through your system's authentication service and does not store the password. The dashboard listens on this computer only, at `http://127.0.0.1:8090` by default. You can also open this address in your browser.

If the dashboard has been stopped, opening the app asks the operating system for permission to start it. A desktop shortcut is optional. On GNOME, visible desktop icons depend on whether your desktop has a desktop-icons extension enabled. The menu entry works independently. KDE may ask you to trust a new launcher the first time you use it.

## Tailscale extension

The Tailscale tab controls the local Linux device. Install the official Tailscale Linux client and start tailscaled first. Hostman opens the official download page when the CLI is missing. The dashboard stays on loopback. No Tailscale API key is needed.

- Select **Connect** and complete the Tailscale sign-in link if prompted. Refresh to see your tailnet peers and their addresses. Hostman uses the existing device preferences. If the client requests an interactive setup, finish that with the official CLI.
- Select **Map name** next to a peer to fill its address in Records. Choose a local hostname and save. This creates a static mapping.
- **Route MagicDNS in Hostman** sends queries for this tailnet's full DNS suffix to 100.100.100.100. All unrelated queries keep their configured upstreams. The Hostman DNS service must be running and used by the OS. Reapply routing if you switch tailnets. Local records and block rules still take priority.
- **Use Tailscale DNS** controls the Tailscale client preference for system DNS. Changing this may affect Hostman DNS priority. The other switches control acceptance of subnet routes and blocking incoming tailnet connections. **Exit node** routes outgoing traffic through a device advertising this capability. Select **None** to stop.
- Disconnecting or changing routes can interrupt an active remote session. Only make these changes with an independent way back to the device.
- In a terminal, use `hostman tailscale status`, `sudo hostman tailscale connect`, or `sudo hostman tailscale disconnect`.

The Devkit connector can use Hostman 2.0 or 2.1. Its bydt-devkit group points at a local authenticated relay. Use Devkit to change sharing and revoke devices.

## Hosts records

A hosts record maps a name to an IP address. It does not include a port. For example, `app.test` can point to `127.0.0.1`, but a service on port 3000 still needs `http://app.test:3000` unless you add a proxy route.

Use **Records** to add, edit, enable, disable, or remove an entry. Groups let you enable or disable related entries together. Hostman keeps existing records outside its managed section unchanged and refuses conflicting names.

```bash
sudo hostman add app.test 127.0.0.1
hostman list --all
sudo hostman set app.test --ip 192.168.1.40
sudo hostman disable app.test
sudo hostman enable app.test
sudo hostman remove app.test

sudo hostman group create homelab
sudo hostman add nas.test 192.168.1.50 --group homelab
sudo hostman group disable homelab
sudo hostman group enable homelab
```

Records under a disabled group stay inactive even if the entry itself is enabled. `hostmanager` is an alias for `hostman`.

## Local DNS

Local DNS is optional. Hosts editing and reverse proxying work without enabling DNS priority.

In **Resolver settings**, choose reachable upstream DNS IP addresses. Hostman's defaults are `1.1.1.1` and `9.9.9.9`. Click **Enable priority** when you want your computer to send DNS queries through Hostman before those upstreams. Managed and existing hosts records are answered locally; other names go to the upstream servers.

Hostman's DNS server listens on the loopback addresses only, on TCP and UDP port 53. It is a local resolver, not a LAN-wide DNS server. The installer does not redirect system DNS automatically. Existing DNS-priority settings are retained during an upgrade.

```bash
sudo hostman dns setup
sudo hostman dns upstream 192.168.1.1 1.1.1.1
sudo hostman dns enable
hostman dns lookup app.test
hostman dns lookup app.test --type AAAA --tcp
sudo hostman dns disable
```

Disabling priority restores the previous resolver settings. DNS integration needs active NetworkManager or systemd-resolved. Software that uses its own Secure DNS can bypass the system resolver.

## Blocking and query activity

Use **Blocking rules** to block an exact name or a domain and its subdomains. A wildcard rule such as `*.example.com` includes `example.com` itself. Blocked DNS queries receive NXDOMAIN.

```bash
sudo hostman dns block example.com
sudo hostman dns block '*.example.org'
hostman dns blocks
sudo hostman dns unblock example.com
```

**Query activity** shows up to 200 recent queries when logging is enabled. Turning logging off clears the displayed query history. This is DNS-level blocking; it does not stop software that bypasses Hostman's DNS.

## Reverse proxy routes

A proxy route accepts an HTTP request for a hostname and forwards it to another HTTP or HTTPS service. Destinations may be loopback IPs, LAN IPs, or hostnames. HTTP requests, streaming responses and uploads, and WebSocket upgrades are supported.

```bash
sudo hostman proxy add api.test http://127.0.0.1:3000
sudo hostman proxy add nas.test http://192.168.1.50:5000
sudo hostman proxy enable
hostman proxy list
```

Adding a route also creates a hosts record pointing at `127.0.0.1` unless you supply `--ip`. An existing managed record pointing elsewhere is left alone; edit that record first if you want to use its name for this proxy. Proxy-created records belong to the `proxy` group.

```bash
sudo hostman proxy set nas.test --target http://192.168.1.60:5000
sudo hostman proxy route-disable nas.test
sudo hostman proxy route-enable nas.test
sudo hostman proxy remove nas.test
```

Removing or disabling a route keeps its hosts record. Remove that record separately if you no longer need the name. Route changes reload within about one second.

The listener defaults to `127.0.0.1:80`, so it accepts requests from this computer. Change the port if necessary:

```bash
sudo hostman proxy config --port 8080
sudo hostman proxy restart
```

Then use `http://nas.test:8080`. The timeout for the upstream to begin responding defaults to 15 seconds and also applies to idle upstream connections.

### Access from other devices

Use the proxy computer's LAN address, such as `192.168.1.20`. Bind the proxy to that address or to `0.0.0.0`:

```bash
sudo hostman proxy config --bind 0.0.0.0 --port 80
sudo hostman proxy restart
```

On each client device, add a hosts record mapping `nas.test` to `192.168.1.20`, or configure your router/LAN DNS to return that address. Hostman's loopback DNS service does not answer other devices. The client must resolve the name to the proxy computer, not to the destination NAS.

Allow the listener port in your firewall if needed. For example, Fedora with an active firewalld default zone can use `sudo firewall-cmd --permanent --add-service=http` followed by `sudo firewall-cmd --reload`; Ubuntu with UFW can use `sudo ufw allow 80/tcp`. Hostman does not change firewall rules automatically.

The proxy does not add authentication to the destination service. Its inbound listener uses HTTP; it does not issue certificates or provide an HTTPS listener. HTTPS destinations are supported with normal certificate verification. Apps that redirect to their original address or enforce an external URL may need their own base/public URL setting changed to your custom name.

Use `.test` names for local examples. `.local` is commonly used by multicast DNS.

## Backup, export, and restore

Hostman saves a complete hosts/state backup before changing managed data. Upgrades also save an installation snapshot in `/var/lib/hostman/install-backups/`. Installation snapshots include the previous hosts file and settings.

```bash
hostman backups
sudo hostman export /home/YOUR-USER/hostman-backup.json
sudo hostman import /home/YOUR-USER/hostman-backup.json --yes
sudo hostman restore BACKUP-ID --yes
```

Exports include groups, hosts, DNS settings, dashboard settings, and proxy configuration. The output must be a new filename. Imports replace managed configuration. A backup restore replaces the complete hosts file with that snapshot, including records outside Hostman's section. Revisit DNS and proxy service controls after importing settings or changing listener addresses.

If an interrupted hosts edit needs recovery, run `sudo hostman recover`.

## Update and uninstall

GitHub release builds use stable tags associated with the `linux` branch.
Run `hostman update --check` to see the matching edition. Hostman verifies the
SHA-256 digest reported by GitHub before installing an online download.

- **CLI** — extract the new CLI ZIP and run `sudo bash install-cli.sh` again.
- **Desktop** — run `sudo hostman update --yes` or extract the new Desktop ZIP and run `bash install-desktop.sh`.
- **Local builds** — when a repository has not been configured, use the new ZIP for your edition. Older builds that look for a single Linux ZIP also need this manual upgrade.

To uninstall either edition, run `sudo hostman uninstall`.

Uninstall retains managed hosts, `/var/lib/hostman` data, and the Chromium profile. To remove managed hosts during uninstall, use `sudo hostman uninstall --remove-hosts`. Shared Chromium and system runtimes are kept.

## Troubleshooting

| Problem | What to do |
| --- | --- |
| Installer opens as text | Enable execution permission in Properties, choose Run as Program, or run `bash Linux/installer/linux-installer.run`. |
| No v2 Linux release found | Use Included package. The online option needs a published v2 release targeting `linux` with the matching edition ZIP attached. |
| No administrator prompt appears | Run setup inside your graphical desktop session and check that the desktop's Polkit authentication agent is running. |
| Hostman is missing from the menu | Search for Hostman again; log out and back in if your menu caches entries. |
| Desktop shortcut is invisible | Check whether desktop icons are enabled in your GNOME session. Use the application menu meanwhile. |
| Dashboard will not start | Check `journalctl -u hostman-dashboard --no-pager`. Another app may be using its port. |
| Change dashboard port | Run `sudo hostman dashboard port 8091`, then reopen the app. |
| Proxy will not start | Check `journalctl -u hostman-proxy --no-pager`. Port 80 may already be used; choose another port. |
| Name opens the destination instead of proxy | Make the name resolve to the proxy computer. For a local-only route, use 127.0.0.1. |
| Proxy returns 502 | Confirm the destination IP, port, app, and firewall are reachable from the proxy computer. |
| Proxy returns 504 | The destination timed out. Check it or increase `sudo hostman proxy config --timeout 30000`. |
| DNS priority will not enable | Run `hostman doctor`; check `journalctl -u hostman-dns --no-pager` and port 53 conflicts. |
| Changes do not appear in the browser | Flush system DNS with `sudo hostman flush`; check Secure DNS and browser caching. |
| System DNS needs restoring | Run `sudo hostman dns disable` before stopping or removing the application. |

Hostman does not alter your SELinux policy. If Fedora reports a denial, inspect it rather than turning off SELinux.

ByDT Softwares · https://bydt-softwares.co.za

## Repairing DNS priority after upgrading

Install the included package. If you previously enabled DNS priority, run these commands locally on your desktop to restore the saved resolver configuration and select the current backend. This briefly interrupts DNS. Stop on any error. If priority was off, skip the disable step and only enable it if you want Hostman as the system resolver. VPN DNS settings can change resolver priority.

```bash
sudo hostman dns disable
sudo hostman dns enable
hostman doctor
hostman doctor app.test --port 80
```

Replace app.test with a real record and choose the actual website port. Run doctor without sudo so the test uses your normal account. Add --json for machine-readable diagnostics. Doctor checks the resolver and a TCP connection when given a port. It cannot verify HTTPS certificates or the browser's private resolver.

- If Direct Hostman fails, check spelling, record and group status, blocks, upstream availability and the DNS service.
- If Linux apps returns a different address, check the resolver priority warning, competing VPN settings and duplicate hosts entries.
- If TCP says ECONNREFUSED, check the proxy or application listener and port. DNS alone does not start a web service. Hostman's built-in proxy accepts HTTP. Enter the full URL such as http://app.test/ or http://app.test:8080/ for an alternate port. An HTTPS destination behind the proxy does not add TLS to the front end.
- If only Chrome fails, check the exact error. For ERR_NAME_NOT_RESOLVED check Secure DNS, browser policy and stale DNS cache. For certificate errors check that the HTTPS service has a trusted certificate for that name. Do not bypass certificate warnings.

## Viewing logs

```bash
sudo hostman log
sudo hostman log -full -json > hostman.jsonl
sudo hostman log -error -login -tail
sudo hostman log -start -stop -restart -verbose
sudo hostman log -full -json -tail
```

The default shows the last 100 matching journal events. Use -full for all accessible retained entries with metadata. Use -verbose for extra fields. Combine -error, -login, -start, -stop and -restart to include any matching event. These options only filter logs. Use -json for one JSON object per line. Use -tail to follow new entries until Ctrl+C. With -tail alone, journal output starts at the last 100 events before filtering. Add -full for all prior matches.

Full, verbose, error and tail modes also read the current DNS history before journal entries. With query logging on, the resolver keeps up to 200 recent queries in memory and runtime storage. Tail samples this history every two seconds and can miss bursts beyond that buffer. The journal has its own retention policy. Full logs can contain hostnames, IPs and system metadata. Review them before sharing.
