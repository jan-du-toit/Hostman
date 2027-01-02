#!/usr/bin/env python3
"""Use the standalone Linux installer's extraction checks."""
import importlib.util
from importlib.machinery import SourceFileLoader
from pathlib import Path
import json
import sys
path=Path(__file__).resolve().parents[2]/'installer/linux-installer.run'
spec=importlib.util.spec_from_loader('hostman_installer',SourceFileLoader('hostman_installer',str(path)))
installer=importlib.util.module_from_spec(spec);spec.loader.exec_module(installer)
extract=installer.safe_extract
if __name__=='__main__':
    try: print(json.dumps(extract(sys.argv[1],sys.argv[2])))
    except Exception as exc: print(str(exc),file=sys.stderr);sys.exit(1)
