# App addresses and automatic updates

Each app has two independent switches. Choose them before **Install** or later
under **Hosting → App settings**. Both default to off. The following steps
target the installed Linux editions.

## Open an app without a port number

1. Install Uptime Kuma and set up the administrator account locally.
2. Turn on **Add Hostman DNS record**. Hostman starts its DNS service. It leaves
   the computer's resolver choice unchanged.
3. To browse on this computer, use **DNS → Resolver settings → Enable priority**
   after reviewing the upstream servers. This changes system DNS. You can
   reverse it with **Disable / restore DNS**, which also stops the resolver.
4. Open `http://uptime-kuma.hostman/`. The same pattern gives Home Assistant
   `http://home-assistant.hostman/`. Use the explicit HTTP prefix.

Hostman reserves the private suffix inside its own resolver. It has no public
registration. Unknown names in that zone return NXDOMAIN locally. An enabled
app answers with 127.0.0.1 for local queries and the server's private IPv4
address for LAN queries. A built-in HTTP proxy on port 80 forwards the hostname
to the app's fixed loopback port and supports WebSocket upgrades. Caddy is
optional. Hostman's stop and delete actions remove the route. Start restores
it for an opted-in app. Cached DNS answers can persist until their TTL expires.

## Allow specific devices

1. Reserve addresses in DHCP for the server and clients. In **Settings**, show
   **DNS tools**, then go to **DNS → Network access**.
2. Enable **Allow listed clients**. Choose the server's private LAN address,
   avoiding Docker and VPN interfaces. Enter one client per line, for example

   ```text
   192.168.1.24
   192.168.1.35 02:11:22:33:44:55
   ```

3. Save and allow **UDP and TCP 53** for DNS and **TCP 80** for HTTP from
   those same clients in the host firewall. Hostman leaves firewall rules
   unchanged. Never forward these ports to the internet.
4. Set the DNS server on each allowed device to the server IP, for example
   `192.168.1.10`. Test with `nslookup uptime-kuma.hostman 192.168.1.10`.
   Then visit the app. Turn off LAN access and save to return to local use.

The allowlist applies to DNS, including upstream lookups and local host records,
and to **all** apps with DNS enabled. The dashboard stays on loopback.
Only exact private IPv4 addresses are accepted. A MAC on the same line adds a
second check against Linux's ARP table on that interface. Missing or incomplete
entries deny access. MACs generally disappear across routers and VPNs, and
private Wi-Fi addresses can rotate. A DNS relay hides the original client.
Point each device directly at Hostman. IP and MAC addresses can be spoofed.

Use trusted networks only. HTTP is unencrypted. Keep sensitive services local
or add TLS and authentication before sharing. Some applications require a
trusted hostname, external URL or HTTPS in their own settings. Browser secure
DNS, alternate public resolvers and VPNs may bypass Hostman. Check for port
conflicts with other DNS servers or web servers using `sudo ss -lntup`.
Inspect `journalctl -u hostman-dns` and the Network access panel for errors.

## CLI example

Replace the sample addresses with your own. The first command saves the app.
The second enables both optional features. Use `preferences` for installed
apps. It sets both flags, so omitting a flag turns that feature off.

```bash
sudo hostman get uptime-kuma
sudo hostman install uptime-kuma --dns-record --auto-update
sudo hostman dns lan
sudo hostman dns lan 192.168.1.10 192.168.1.24 192.168.1.35=02:11:22:33:44:55
sudo hostman dns lookup uptime-kuma.hostman
sudo hostman preferences uptime-kuma --dns-record
sudo hostman dns lan off
```

## Daily Docker image updates

With **Auto updates** enabled, the Linux systemd timer checks running opted-in
apps daily between 04:00 and 04:30 local time. A missed check can run after
boot. The CLI edition works with its web GUI turned off. Use
`systemctl list-timers hostman-app-updates.timer` to see the next check or
`sudo systemctl start hostman-app-updates.service` to run a check now.

Hostman pulls the catalog image tag, compares image IDs and skips unchanged
images. When the image changes it stops the container, keeps it under a
temporary name and starts the replacement with the catalog settings and
original named volumes. It waits for Docker health where available or checks
that the container stays running for five seconds. On startup failure it
attempts to restore the previous container. See **App settings** for the
last result and `journalctl -u hostman-app-updates` for details.

**Back up volumes before opting in.** Updates can interrupt service, cross
major versions and migrate databases. Container rollback cannot undo data
changes. Custom changes to the writable layer or Docker settings are lost
on replacement. Leave automatic updates off for apps requiring manual upgrades.
Manage container lifecycle through Hostman so its routing snapshot stays in sync.
