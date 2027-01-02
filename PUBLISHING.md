# Publish Hostman v2.1.1 on GitHub

This guide creates one release on the `linux` branch. Its four downloads are
the CLI ZIP, Desktop ZIP and one standalone setup script per edition. GitHub
also provides its standard source archives automatically.

## 1. Prepare the source

Use Linux with Git, GitHub CLI (`gh`), unzip, Python 3.9+, Node.js 22+ and a C
compiler for the PAM test. You do not need npm dependencies. Use a GitHub
organization and an authorized publishing account if you want to keep personal
account names off the repository. GitHub displays who publishes a release.

In the folder containing your download, run the following in Bash.

```bash
unzip Hostman-v2.1.1-GitHub-Bundle.zip -d hostman-211
cd hostman-211
unzip Hostman-v2.1.1-Source.zip
cd Hostman-v2.1.1-Source
ls -a
```

You should see `README.md`, `LICENSE`, `Linux/`, `.gitignore` and `.gitattributes`.
The two neighboring setup ZIPs are for local use. Build the public downloads
in step 3 so their update checks use your repository.

## 2. Connect a repository

Create an **empty public repository** in GitHub under your organization. Leave
the README, license and .gitignore options unchecked. The installers read
public GitHub release metadata without using a token.

Replace `YOUR-ORG` below with the actual GitHub owner. Use the exact repository
name. Keep this terminal open for the remaining steps.

```bash
gh auth login
gh auth setup-git
REPO='YOUR-ORG/Hostman'
gh repo view "$REPO" --json nameWithOwner,visibility
git init -b linux
git remote add origin "https://github.com/$REPO.git"
git config --local user.name "ByDT Softwares"
git config --local user.email "info@bydt-softwares.co.za"
git var GIT_AUTHOR_IDENT
git var GIT_COMMITTER_IDENT
```

Check both identities before committing. Environment variables can override
local Git settings. Confirm you control the repository and that the spelling
and capitalization match the name reported by GitHub.

**Existing repositories** — clone the repository into a different directory,
switch to its `linux` branch or create it from the intended base, then copy the
extracted source contents including dotfiles into that checkout. Review any
old files, existing workflows and history for private information. Apply the
two local Git identity settings there. Skip the initialization and remote-add
commands. Keep existing history intact. If `v2.1.1` already exists, stop and
review it before publishing. Never force-push or move a published tag.

## 3. Test and build

```bash
export PYTHONDONTWRITEBYTECODE=1
(cd Linux/app && python3 -m unittest discover -s test -p '*_test.py' && node --test test/*.test.mjs)
python3 Linux/packaging/build-release.py --repo "$REPO"
python3 Linux/packaging/check-release.py
```

Continue only when all checks pass. The build stamps the repository into
the release packages and scripts. It keeps the source portable and writes
generated files to the ignored `dist/` directory. The packaging allowlist is
`Linux/packaging/files.txt`. Update it when adding source files.

For a machine test, use separate disposable Ubuntu or Fedora systems with
systemd for CLI and Desktop. Extract each ZIP and run its local setup as
described in the README. Test an upgrade and uninstall with non-production data.
The standalone downloads need a published GitHub release to work.

## 4. Push the source and tag

```bash
git add -- .gitattributes .gitignore LICENSE Linux README.md USER-GUIDE.md RELEASE-NOTES.md PUBLISHING.md
git diff --cached --check
git diff --cached --stat
git status --short
```

Review the staged files. Keep the source tree at the root of the repository.
Exclude archives, backups, logs, credentials and anything from `dist/`.
If the review is clean, run the following.

```bash
git commit -m "Release Hostman v2.1.1 for Linux"
git push -u origin linux
git tag -a v2.1.1 -m "Hostman v2.1.1"
git push origin refs/tags/v2.1.1
```

## 5. Create one draft and publish it

```bash
gh release create v2.1.1 --repo "$REPO" --target linux --verify-tag --draft \
  --title "Hostman v2.1.1" --notes-file dist/release.md \
  dist/Hostman-v2.1.1-CLI.zip dist/install-cli.sh \
  dist/Hostman-v2.1.1-Desktop.zip dist/install-desktop.sh
gh release view v2.1.1 --repo "$REPO" --web
```

In the draft, check the four filenames and the SHA-256 values in the release
notes. Leave **Set as a pre-release** unchecked. Click **Publish release** once.

For a browser-only release step, open **Releases → Draft a new release** instead
of running the two commands above. Choose the existing `v2.1.1` tag on `linux`,
use the same title, paste `dist/release.md` and attach the four files listed
above. GitHub generates the source archives. Keep the bundle and Source ZIP out
of the release assets.

## 6. Verify the live downloads

```bash
gh release view v2.1.1 --repo "$REPO" --json tagName,isDraft,isPrerelease,assets \
  --jq '{tag: .tagName, draft: .isDraft, prerelease: .isPrerelease, files: [.assets[].name]}'
bash dist/install-cli.sh --release-info
bash dist/install-desktop.sh --release-info
```

Each script should report its matching ZIP with a GitHub `sha256:` digest.
These checks read public metadata without installing anything. Installed
release builds use `hostman update --check` to find later stable versions on
`linux`. Previously distributed copies may point to an older repository.
Upgrade those manually using one of the new ZIPs.

Contact [ByDT Softwares](mailto:info@bydt-softwares.co.za).
