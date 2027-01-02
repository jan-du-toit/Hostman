#!/usr/bin/env python3
"""Build both release editions for one public GitHub repository."""
from pathlib import Path
import runpy
import sys

if '--repo' not in sys.argv and not any(a.startswith('--repo=') for a in sys.argv):
    sys.exit('Usage: python3 Linux/packaging/build-release.py --repo OWNER/Hostman')
runpy.run_path(str(Path(__file__).with_name('build-bundle.py')),run_name='__main__')
