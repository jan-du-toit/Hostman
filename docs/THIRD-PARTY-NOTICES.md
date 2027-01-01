# Hostman Library credits

[Hostman](../LICENSE) is copyright 2026 ByDT Softwares and is licensed under MIT.
Each project below is independent. Hostman includes these acknowledgments and
license texts for reference. Docker images and app code come directly from upstream.
The README screenshot shows project marks as they appear in the dashboard. A listing does not imply endorsement.

The links in the last column identify the source releases used to check each
license. These are **license references**, not versions recommended for
installation. The [Library review](LIBRARY.md) covers the deployment model and
the checks needed for a specific image.

## MIT

| Project | Upstream credit | Local notice and license | Upstream license |
| --- | --- | --- | --- |
| [linkding](https://github.com/sissbruecker/linkding) | Copyright (c) 2019 Sascha Ißbrücker | [MIT](licenses/linkding.txt) | [33a9c58](https://github.com/sissbruecker/linkding/blob/33a9c58f57225a81d820ebd47bae653264fcbc59/LICENSE.txt) |
| [Uptime Kuma](https://github.com/louislam/uptime-kuma) | Copyright (c) 2021 Louis Lam | [MIT](licenses/uptime-kuma.txt) | [2.0.2](https://github.com/louislam/uptime-kuma/blob/2.0.2/LICENSE) |
| [Memos](https://github.com/usememos/memos) | Copyright (c) 2025 Memos | [MIT](licenses/memos.txt) | [v0.25.1](https://github.com/usememos/memos/blob/v0.25.1/LICENSE) |
| [Gitea](https://github.com/go-gitea/gitea) | Copyright (c) 2016 The Gitea Authors and Copyright (c) 2015 The Gogs Authors | [MIT](licenses/gitea.txt) | [v1.24.6](https://github.com/go-gitea/gitea/blob/v1.24.6/LICENSE) |
| [Gotify Server](https://github.com/gotify/server) | Copyright (c) 2018 jmattheis | [MIT](licenses/gotify.txt) | [v2.6.3](https://github.com/gotify/server/blob/v2.6.3/LICENSE) |
| [Actual Budget](https://github.com/actualbudget/actual) | Copyright James Long | [MIT](licenses/actual.txt) | [v25.10.0](https://github.com/actualbudget/actual/blob/v25.10.0/LICENSE.txt) |

Gotify licenses its logo separately under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The MIT grant covers the server code.

## Apache License 2.0

| Project | Upstream credit | Local license | Upstream license |
| --- | --- | --- | --- |
| [Home Assistant Core](https://github.com/home-assistant/core) | [The Home Assistant Authors](https://github.com/home-assistant/core/blob/2025.12.0/pyproject.toml) | [Apache-2.0](licenses/Apache-2.0.txt) | [2025.12.0](https://github.com/home-assistant/core/blob/2025.12.0/LICENSE.md) |
| [Prometheus](https://github.com/prometheus/prometheus) | Copyright 2012-2015 The Prometheus Authors. Includes software developed at SoundCloud Ltd. [Full notice](licenses/prometheus-NOTICE.txt) | [Apache-2.0](licenses/Apache-2.0.txt) | [v3.5.0](https://github.com/prometheus/prometheus/blob/v3.5.0/LICENSE) |
| [Caddy](https://github.com/caddyserver/caddy) | [Copyright 2015 Matthew Holt and The Caddy Authors](https://github.com/caddyserver/caddy/blob/v2.10.2/caddy.go) | [Apache-2.0](licenses/Apache-2.0.txt) | [v2.10.2](https://github.com/caddyserver/caddy/blob/v2.10.2/LICENSE) |

## GNU licenses

| Project | Upstream credit | Local license | Upstream license |
| --- | --- | --- | --- |
| [FreshRSS](https://github.com/FreshRSS/FreshRSS) | FreshRSS contributors | [AGPL v3](licenses/freshrss.txt) | [e888b9a](https://github.com/FreshRSS/FreshRSS/blob/e888b9a760402ea7d047d3f58a0cee1d1658e2de/LICENSE.txt) |
| [IT-Tools](https://github.com/corentinth/it-tools) | Corentin Thomasset and contributors | [GPL v3](licenses/it-tools.txt) | [d505845](https://github.com/CorentinTh/it-tools/blob/d505845f918e946ec300af7b36efc107e2f66e9e/LICENSE) |
| [Synapse](https://github.com/element-hq/synapse) | Element and Synapse contributors, including [The Matrix.org Foundation C.I.C., OpenMarket Ltd and New Vector, Ltd](https://github.com/element-hq/synapse/blob/v1.138.0/synapse/__init__.py) | [AGPL-3.0-or-later](licenses/AGPL-3.0.txt) | [v1.138.0](https://github.com/element-hq/synapse/blob/v1.138.0/LICENSE-AGPL-3.0) · [license choice](https://github.com/element-hq/synapse/blob/v1.138.0/pyproject.toml) |
| [Nextcloud Server](https://github.com/nextcloud/server) | Nextcloud GmbH, Nextcloud contributors and ownCloud, Inc. | [AGPL-3.0-or-later](licenses/AGPL-3.0.txt) | [v32.0.0](https://github.com/nextcloud/server/blob/v32.0.0/COPYING) · [project terms](https://github.com/nextcloud/server/blob/v32.0.0/README.md) |
| [Grafana OSS](https://github.com/grafana/grafana) | Copyright 2014-2021 Grafana Labs. Based on Kibana, copyright 2012-2013 Elasticsearch BV. [Full notice](licenses/grafana-NOTICE.txt) | [AGPL-3.0-only](licenses/AGPL-3.0.txt) | [v12.2.0](https://github.com/grafana/grafana/blob/v12.2.0/LICENSE) · [component exceptions](https://github.com/grafana/grafana/blob/v12.2.0/LICENSING.md) |
| [Jellyfin Server](https://github.com/jellyfin/jellyfin) | [Jellyfin Contributors](https://github.com/jellyfin/jellyfin/blob/v10.11.0/Jellyfin.Server/Properties/AssemblyInfo.cs) | [GPL v2](licenses/GPL-2.0.txt) at repository root | [v10.11.0](https://github.com/jellyfin/jellyfin/blob/v10.11.0/LICENSE) |

The Synapse listing uses Element's open-source licensing option. The Grafana
listing covers the OSS edition. Jellyfin's [individual packages](https://github.com/jellyfin/jellyfin/blob/v10.11.0/MediaBrowser.Common/MediaBrowser.Common.csproj)
can declare other GPL versions. None of these rows describes every component
inside a container image.

## Runtime and installer

The [Moby engine](https://github.com/moby/moby/blob/master/LICENSE) and
[Docker CLI](https://github.com/docker/cli/blob/master/LICENSE) are Apache-2.0
projects from Docker and their contributors. [Docker Desktop](https://docs.docker.com/subscription/desktop-license/)
has separate subscription terms. See the [installer notices](https://github.com/jan-du-toit/Hostman/blob/main/installer/THIRD-PARTY-NOTICES.md)
for NSIS, Node.js and Windows prerequisites.

## Dashboard artwork

Hostman fetches these unmodified images from the projects' GitHub repositories
for identification. The source links below identify the respective projects.
The logos remain subject to their owners' trademark and licensing terms.
There is no endorsement implied. No logo rights are granted by Hostman's MIT
license. The dashboard caches fetched files on the user's machine.

- [linkding](https://github.com/sissbruecker/linkding/blob/HEAD/bookmarks/static/logo-192.png)
- [FreshRSS](https://github.com/FreshRSS/FreshRSS/blob/HEAD/p/themes/icons/favicon-256.png)
- [IT-Tools](https://github.com/CorentinTh/it-tools/blob/HEAD/public/favicon-32x32.png)
- [Uptime Kuma](https://github.com/louislam/uptime-kuma/blob/HEAD/public/icon-192x192.png)
- [Memos](https://github.com/usememos/memos/blob/HEAD/web/public/logo.svg)
- [Gitea](https://github.com/go-gitea/gitea/blob/HEAD/public/assets/img/logo.svg)
- [Home Assistant](https://github.com/home-assistant/frontend/blob/HEAD/public/static/icons/favicon-192x192.png)
- [Synapse (Element)](https://github.com/element-hq/synapse/blob/HEAD/docs/favicon.png)
- [Nextcloud](https://github.com/nextcloud/server/blob/HEAD/core/img/favicon-touch.png)
- [Grafana](https://github.com/grafana/grafana/blob/HEAD/public/img/grafana_icon.svg)
- [Prometheus](https://github.com/prometheus/prometheus/blob/HEAD/web/ui/mantine-ui/public/favicon.svg)
- [Gotify](https://github.com/gotify/logo/blob/HEAD/gotify-logo-small.png) by [Gotify](https://github.com/gotify/logo), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Original Go gopher by [Renee French](https://reneefrench.blogspot.com/)
- [Actual Budget](https://github.com/actualbudget/actual/blob/HEAD/packages/desktop-client/public/apple-touch-icon.png)
- [Jellyfin](https://github.com/jellyfin/jellyfin-ux/blob/HEAD/branding/SVG/icon-transparent.svg) by the Jellyfin Project, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- [Caddy](https://github.com/caddyserver/website/blob/HEAD/src/resources/images/favicon.png)
