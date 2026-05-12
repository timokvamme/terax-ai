"""Python helper for the AHK harness. Convenience wrappers + diagnostic dump.

Usage from shell:
  python axiom_ctl.py find
  python axiom_ctl.py send-text "Hello"
  python axiom_ctl.py send-keys "^r"
  python axiom_ctl.py type "echo hi{Enter}"
  python axiom_ctl.py shot out.png
  python axiom_ctl.py probe   # full diagnostic dump
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

AHK = r"C:\Program Files\AutoHotkey\v2\AutoHotkey64.exe"
HERE = Path(__file__).parent
SCRIPTS = HERE / "ahk"

# Path to the dev terax binary — also used as the diagnostic dropfile dir.
DEV_BIN = Path(r"C:\code\projects\axiom\src-tauri\target\debug\terax.exe")
DIAG_DIR = Path(r"C:\code\projects\axiom\dev-tools\diag")


def run_ahk(script: str, *args: str) -> tuple[int, str]:
    p = subprocess.run(
        [AHK, str(SCRIPTS / script), *args],
        capture_output=True,
        text=True,
        timeout=15,
    )
    return p.returncode, (p.stdout or "") + (p.stderr or "")


def find():
    rc, out = run_ahk("axiom_find.ahk")
    print(out.strip() or "NONE")
    return rc


def send_text(text: str):
    rc, out = run_ahk("axiom_send.ahk", "text", text)
    print(out.strip())
    return rc


def send_keys(keys: str):
    rc, out = run_ahk("axiom_send.ahk", "keys", keys)
    print(out.strip())
    return rc


def type_keys(text: str):
    rc, out = run_ahk("axiom_send.ahk", "type", text)
    print(out.strip())
    return rc


def shot(path: str):
    p = Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    rc, out = run_ahk("axiom_shot.ahk", str(p))
    print(out.strip())
    return rc


def probe():
    """Full diagnostic dump — window state, latest in-app log, PTY events."""
    info = {}
    rc, out = run_ahk("axiom_find.ahk")
    info["window"] = out.strip()
    # Read any diagnostic file the frontend may have written.
    diag_file = DIAG_DIR / "axiom_diag.json"
    if diag_file.exists():
        try:
            info["frontend_diag"] = json.loads(diag_file.read_text())
        except Exception as e:
            info["frontend_diag_err"] = str(e)
    else:
        info["frontend_diag"] = None
    print(json.dumps(info, indent=2))


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    cmd, rest = sys.argv[1], sys.argv[2:]
    if cmd == "find":
        sys.exit(find())
    if cmd == "send-text":
        sys.exit(send_text(rest[0] if rest else ""))
    if cmd == "send-keys":
        sys.exit(send_keys(rest[0] if rest else ""))
    if cmd == "type":
        sys.exit(type_keys(rest[0] if rest else ""))
    if cmd == "shot":
        sys.exit(shot(rest[0] if rest else "shot.png"))
    if cmd == "probe":
        sys.exit(probe())
    print("unknown command:", cmd)
    sys.exit(2)


if __name__ == "__main__":
    main()
