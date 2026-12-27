"""Keeps x11vnc, websockify and cloudflared running, restarting any that crash, and regenerates
the pairing page automatically whenever cloudflared's address changes (every tunnel restart
gets a new random URL on the free plan).

  python3 supervisor.py

Takes over from any already-running copies of these three (stops them, starts its own
supervised copies), so there's one clear, owned set of processes, not orphaned duplicates.
"""
import re
import signal
import subprocess
import sys
import time
from pathlib import Path

import generate_pairing_page as pairing

HERE = Path(__file__).parent
X11VNC = ["x11vnc", "-display", ":0", "-auth", str(Path.home() / ".Xauthority"),
          "-rfbauth", str(Path.home() / ".vnc" / "passwd"), "-listen", "127.0.0.1", "-noipv6",
          "-rfbport", "5900", "-forever", "-noxdamage",
          # Exactly one device at a time. Without these, "-shared" (the old default here) lets a
          # second viewer connect alongside the first even with the right password -- a leaked
          # link plus a leaked password would be enough for someone else to watch or control the
          # desktop while you're already using it. -nevershared refuses a client's own request to
          # share; -dontdisconnect means a second connection attempt is REFUSED outright instead
          # of silently kicking your already-connected session off.
          "-nevershared", "-dontdisconnect"]
WEBSOCKIFY = ["websockify", "--web", str(HERE / "web"), "0.0.0.0:6080", "localhost:5900"]
CLOUDFLARED = ["cloudflared", "tunnel", "--url", "http://localhost:6080"]

CHECK_SECONDS = 5


def _stop_existing() -> None:
    for pattern in ("x11vnc -display", "websockify --web", "cloudflared tunnel --url"):
        subprocess.run(["pkill", "-f", pattern])
    time.sleep(1)


def _start(name: str, cmd: list[str]) -> subprocess.Popen:
    log = open(HERE / f"{name}.log", "w")
    return subprocess.Popen(cmd, stdout=log, stderr=subprocess.STDOUT)


def main() -> None:
    _stop_existing()
    procs = {"x11vnc": _start("x11vnc", X11VNC), "websockify": _start("websockify", WEBSOCKIFY)}
    time.sleep(2)
    procs["cloudflared"] = _start("cloudflared", CLOUDFLARED)

    def _on_sigterm(signum, frame):
        raise SystemExit  # systemctl stop sends SIGTERM, not SIGINT -- route it through the same cleanup
    signal.signal(signal.SIGTERM, _on_sigterm)

    last_url = None
    print("supervisor running -- Ctrl+C to stop everything", flush=True)
    try:
        while True:
            for name, cmd in (("x11vnc", X11VNC), ("websockify", WEBSOCKIFY), ("cloudflared", CLOUDFLARED)):
                if procs[name].poll() is not None:  # it died
                    print(f"{name} died (exit {procs[name].returncode}), restarting", flush=True)
                    procs[name] = _start(name, cmd)

            log = HERE / "cloudflared.log"
            match = re.search(r"https://[a-zA-Z0-9.-]+\.trycloudflare\.com", log.read_text()) if log.exists() else None
            if match and match.group(0) != last_url:
                last_url = match.group(0)
                pairing.CLOUDFLARED_LOG = log
                pairing.main()
                print(f"pairing page refreshed for new address: {last_url}", flush=True)

            time.sleep(CHECK_SECONDS)
    except (KeyboardInterrupt, SystemExit):
        print("stopping all services")
        for p in procs.values():
            p.terminate()


if __name__ == "__main__":
    main()
