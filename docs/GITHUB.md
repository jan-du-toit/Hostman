# Set up the Hostman GitHub page

The README, screenshot, catalog and licenses are ready in this checkout.
Changes to GitHub appear once you merge the files into the default branch.
The About section and release settings live on GitHub.

## 1. Review the files on a branch

From the Hostman repository, create a branch for review. Keep your own
unrelated edits separate. Review the staged file list and diff before committing.

```bash
git switch -c hosting-and-lan-dns
git status --short
npm test
git add README.md CHANGELOG.md LICENSE package.json bin dashboard docs installer lib python scripts test install.sh linux-installer.sh .github .gitignore
git diff --cached --stat
git diff --cached
git commit -m "Add Docker hosting, private app addresses and opt-in updates"
git push -u origin hosting-and-lan-dns
```

Open [the repository](https://github.com/jan-du-toit/Hostman), choose
**Compare & pull request** and check the rendered README on your branch.
Click through the screenshot, app catalog, DNS guide and license credits.
Merge after testing. With GitHub Desktop, use **Current branch → New branch**,
review **Changes**, commit to the branch, then **Publish branch → Create pull request**.

## 2. Edit About

On the repository **Code** page, click the gear beside **About**. Paste this
description and save.

> Host open-source apps on Linux with Docker Engine, live usage charts, private .hostman addresses and per-app updates. Desktop and CLI with an optional web dashboard.

Use the topics `self-hosted`, `homelab`, `docker`, `dns`, `reverse-proxy`,
`linux`, `cli` and `dashboard`. Leave Website empty until you have a public
documentation site. Under the homepage options, show **Releases**. Hide
unused Packages and Environments.

## 3. Check the first screen

Keep the opening sentence, quick links and dashboard screenshot together.
When updating the screenshot, use sample services, hide real client and
account information and replace `docs/images/hosting.png`. Check the README
in GitHub's light and dark themes and on a phone. Put long setup notes
in `docs/` and add a short link near the relevant README step.

For a social preview, use **Settings → General → Social preview**. A 1280 × 640
image with the Hostman name, a short description and one readable service card
works well. Avoid tiny text or a full-page screenshot.

## 4. Publish a test build first

Open **Releases → Draft a new release**. Choose the tested commit, create
the tag `v2.1.0-rc.1` and select **Set as a pre-release**. Attach both Linux
ZIPs. Explain the Desktop and CLI choices and include the command
`sudo bash setup-linux.sh` for the extracted folder. Mention that sharing
and updates are optional and that HTTP is unencrypted.

Keep this out of the stable update channel until clean installs, upgrades,
LAN allow/deny behavior and restore paths have passed on Fedora and Ubuntu.
For the stable release follow [the installer guide](INSTALLERS.md), including
the universal updater ZIP. GitHub's automatically generated source archives
do not replace that upload.

## 5. Make the first report useful

The included issue templates request an edition, versions, safe reproduction
steps and expected behavior. Check them under **Issues → New issue**.
Never request passwords, private addresses, MAC lists or complete DNS logs.
Enable **Settings → Advanced Security → Private vulnerability reporting**
if available so security reports can stay private.
