# Self-hosting with Hostman

**Start with Uptime Kuma or Memos.** Each runs in one container with one data
volume. They exercise installation, metrics and restart without needing an
external database or host devices.

The fifteen projects below permit personal and business self-hosting under
their respective open-source licenses. This review assumes the user's Docker
Engine pulls an unmodified upstream image directly and Hostman controls it as
a separate process. See [credits and reviewed versions](THIRD-PARTY-NOTICES.md).
No project has endorsed Hostman.

| Service and container guide | Use | Setup considerations |
| --- | --- | --- |
| [Uptime Kuma](https://github.com/louislam/uptime-kuma#installation) | Uptime checks and status pages | The slim image omits bundled Chromium. Create an administrator before sharing. |
| [Memos](https://github.com/usememos/memos#quick-start) | Notes | Create the first owner account locally. |
| [Gitea](https://github.com/go-gitea/gitea#installation) | Git repositories | Set the external URL during setup. Use HTTP Git unless you configure SSH. |
| [Gotify](https://gotify.net/docs/install) | Push notifications | Replace default credentials before use. |
| [Prometheus](https://github.com/prometheus/prometheus/blob/main/docs/installation.md) | Metrics collection | Starts with a sample configuration. Add scrape targets separately. |
| [Actual Budget](https://actualbudget.org/docs/install/docker) | Budgeting | Back up financial data. Use HTTPS for remote access. |
| [Grafana OSS](https://grafana.com/docs/grafana/latest/setup-grafana/installation/docker/) | Monitoring dashboards | Change the initial password and configure data sources. Use the OSS image. |
| [Nextcloud Server](https://github.com/nextcloud/docker) | File sharing | Choose a production database and configure trusted domains before sharing. |
| [Jellyfin](https://jellyfin.org/docs/general/installation/container/) | Media streaming | Import your own media. No host media folders are shared automatically. |
| [Home Assistant Container](https://github.com/home-assistant/home-assistant.io/blob/current/source/_includes/installation/container.md) | Home automation | Linux Docker Engine 23+ only. Bridge networking limits discovery. Hardware, Bluetooth and host network access need separate setup. |
| [Synapse](https://github.com/element-hq/synapse/blob/develop/docker/README.md) | Matrix homeserver | Choose a permanent server name, then configure accounts and a Matrix client. Plan for PostgreSQL, TLS and federation in production. |
| [linkding](https://github.com/sissbruecker/linkding/blob/master/docker-compose.yml) | Bookmark manager | Create your first admin with `sudo docker exec -it hostman-linkding python manage.py createsuperuser`. |
| [FreshRSS](https://github.com/FreshRSS/FreshRSS/tree/edge/Docker) | RSS and Atom reader | Finish setup locally. Configure feed refresh and back up both data and extensions. |
| [IT-Tools](https://github.com/CorentinTh/it-tools#self-host) | Browser developer tools | Stateless web container. Avoid entering secrets over plain HTTP. |
| [Caddy](https://github.com/docker-library/docs/blob/master/caddy/content.md) | Reverse proxy | Choose a running upstream service. Keep its admin API private. |

## Installation details

On Linux run `sudo hostman get ID` before `sudo hostman install ID`. Run
`hostman library ID` to see the configured image tag, ports, volume paths
and GitHub metadata. GitHub release tags are informational. Install pulls the
image tag in the local recipe, which can move independently of GitHub releases.
The recipes provide local starting configurations. Production deployments still
need access controls, TLS, backups and any application-specific configuration.

- For Matrix, use `sudo hostman install synapse matrix.example.org`, substituting
  the permanent server name you control. Hostman generates configuration in
  a named volume with statistics reporting disabled. Follow the
  [account instructions](https://github.com/element-hq/synapse/blob/develop/docker/README.md#generating-an-admin-user)
  with container name `hostman-synapse`. This installs the homeserver only.
- For Home Assistant, use the ID `home-assistant`. The recipe deliberately
  omits privileged mode, host networking, D-Bus and host device mounts.
- For a local reverse proxy, get Caddy and run `sudo hostman install caddy memos`
  while Memos is running. Caddy connects to that service over a dedicated
  Docker bridge. Stop it with `sudo hostman stop caddy`.
- App names follow `hostman-ID`. Volume names use `hostman-ID-0`, then
  `hostman-ID-1` and so on in the order returned by `hostman library ID`.
  Inspect startup problems with `sudo docker logs hostman-ID`. A running
  container can still be initializing. Check for port conflicts before
  installing. Changing a proxy target currently requires recreating Caddy.
- If a CLI host is remote, forward the service port as well as the dashboard.
  For Memos, run `ssh -L 8090:127.0.0.1:8090 -L 15230:127.0.0.1:15230 user@server`.
  The Open button uses the browser machine's loopback interface.

## Managing services

See [App addresses and automatic updates](NETWORK.md) to share an app
with specific LAN clients or schedule Docker image updates.

While Hosting is visible, the dashboard requests Docker statistics every three
seconds. Each running app has up to a minute of samples in browser memory.
Hover over a chart to inspect a value and its time. Network in/out and disk
read/write rates need two samples and are approximate because Docker rounds
the counters. The CLI command `sudo hostman hosting` shows a snapshot with
cumulative traffic and disk totals. Signing out clears the chart history.

The dashboard and interactive CLI show the current operation and total
progress. Docker reports layer milestones during image pulls. Hostman combines
these with weighted installation steps to estimate completion and time left.
Stages without a measurable percentage show an activity indicator. Fast
operations may finish before an estimate is available. The dashboard follows
the system's reduced motion preference.

**Delete** stops and removes a selected container after confirmation.
The equivalent CLI command is `sudo hostman delete ID --yes`. Back up
important files first. Any changes in the container's writable layer are
lost. Hostman keeps the named volumes, Docker image and My stuff entry.
Reinstalling from My stuff reuses the volumes and, for a service behind
Caddy, reconnects the existing proxy bridge. Check upstream upgrade guidance
if the configured image tag has changed since your last install.

Hostman downloads [project logos](THIRD-PARTY-NOTICES.md#dashboard-artwork)
from GitHub when first displayed. The server caches them in its data
directory under `logos/` and checks for updates after seven days. When
offline, the dashboard uses cached copies or local icons.

## License boundaries

- **Hostman** remains MIT. Keep its copyright and permission notice when
  sharing copies or substantial portions. Running separate applications
  through Docker does not by itself change Hostman's license.
- **MIT and Apache-2.0** allow running and modifying these applications.
  Redistributors must retain applicable license and attribution notices.
  Apache-2.0 section 4 also covers marking changed files and preserving
  relevant NOTICE content.
- **GPL and AGPL** allow running unmodified servers. If you modify an AGPL
  program that supports remote interaction, [section 13](licenses/AGPL-3.0.txt)
  requires a prominent offer of its corresponding source at no charge to all
  users interacting with it over a network. Keep upstream source links intact.
- **Redistribution** changes the review. Before mirroring, bundling or forking
  an image, check its exact digest, components, web assets, notices and source
  obligations. GPL and AGPL object-code distribution can require providing
  corresponding source. Credits alone do not satisfy those obligations.
- **Branding** is separate. Use project names for identification and check
  trademark and asset terms before using logos. Verify new versions and
  editions against their own terms before changing a catalog recipe.

Linux uses distribution packages for the [Docker Engine](https://docs.docker.com/engine/).
[Docker Desktop](https://docs.docker.com/subscription/desktop-license/) has
separate terms. Professional use in larger organizations and government use
can require a subscription. Hostman does not accept those terms on a user's behalf.
