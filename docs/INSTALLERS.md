# Publish Hostman 2.1.0

For local Linux packages run `python3 installer/build-linux.py OUTPUT_DIRECTORY`
from a checkout. Each ZIP contains a setup script with its edition selected.
Distribute these standalone packages separately from the updater. The updater
expects one universal ZIP. Put the two edition packages in separate downloads
outside the latest Release assets to avoid ambiguous ZIP selection.

For the updater, publish a **stable GitHub Release**, mark it **Latest**, and attach:

| File | Use |
| --- | --- |
| Hostman-v2.1.0.zip | Complete update/install project payload |
| windows-installer.exe | Windows executable installer |
| linux-installer.sh | Fedora/Ubuntu latest-Release bootstrap |

The Release tag should be `v2.1.0`, matching package.json. Never attach only the
files that changed; the updater needs the full project. Include the full docs directory with the license notices. If multiple ZIPs are attached, give platform
ones clear `linux`/`windows` names and keep the universal ZIP named Hostman-vX.Y.Z.zip.

Verify the uploaded files before distributing the latest Release URLs.

Your website can use stable download URLs:

- https://github.com/jan-du-toit/Hostman/releases/latest/download/windows-installer.exe
- https://github.com/jan-du-toit/Hostman/releases/latest/download/linux-installer.sh

Linux one-command installation:

```bash
curl -fsSL https://github.com/jan-du-toit/Hostman/releases/latest/download/linux-installer.sh | sudo bash
```

The script retrieves the uploaded ZIP from the latest Release. Source checkouts
can still install with `sudo bash setup-linux.sh`. For v1.0/v1.1 installations,
run the new local installer/EXE once to migrate to Release-based updating.

Windows setup bundles Hostman and uses WinGet for missing all-users Node.js and
Python prerequisites. Git is no longer needed. The EXE is unsigned. It registers
Installed Apps and Start Menu entries plus independent DNS and controller startup
tasks. DNS and the controller remain opt-in through `hostman dns setup`.

Run the DNS setup wizard only if you need local DNS.
The controller uses existing OS administrator accounts and real passwords; it
does not create separate accounts or store a password database.

Rebuild the executable with NSIS 3:

```powershell
.\installer\build-installer.ps1
```

Linux with makensis in PATH:

```bash
bash installer/build-installer.sh
```

Keep the version in package.json and installer/hostman.nsi synchronized.
Dependency licenses remain with their respective upstream packages. Hostman
itself is made by ByDT Softwares and licensed under MIT.
