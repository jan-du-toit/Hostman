# Installer components

Hostman code is copyright 2026 ByDT Softwares, under the MIT License.

The compiled Windows setup executable uses NSIS 3.09 and its installer stub,
Modern UI and LZMA decompression components. NSIS is developed by Nullsoft and
contributors. The source, licensing information and build documentation are
available at https://nsis.sourceforge.io/ and https://nsis.sourceforge.io/License.

The Linux installer may download Node.js from nodejs.org, retaining the upstream
LICENSE file in its runtime directory. Windows prerequisite packages are
installed by their upstream installers through WinGet and retain their own
licenses. They are not included inside the Hostman executable.

## Library projects

The [Library credits](../docs/THIRD-PARTY-NOTICES.md) cover separately
distributed services. Their images and Docker Desktop are not included in
the Hostman installer.

Linux uses distribution packages for Docker Engine and its CLI. The desktop
edition also uses [GTK](https://www.gtk.org/), [PyGObject](https://pygobject.gnome.org/)
and [WebKitGTK](https://webkitgtk.org/). These are installed separately by the
system package manager and retain their upstream licenses.
