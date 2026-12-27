"""Writes the pairing page (QR code + link) directly into web/, the SAME folder websockify
already serves and ngrok already tunnels. One server, one tunnel, no new ports.

  python3 generate_pairing_page.py

Run this whenever the ngrok URL changes (ngrok restarts with a new random address each time
on the free plan). Reads the live URL from ngrok's local API -- never hardcoded.
"""
import re
import subprocess
from pathlib import Path

WEB = Path(__file__).parent / "web"


CLOUDFLARED_LOG = Path(__file__).parent / "cloudflared.log"  # matches where supervisor.py writes it


def public_base_url() -> str:
    """Cloudflare's free quick tunnel has no API like ngrok did -- its assigned URL is only
    printed once to its own startup log, so that's the one source of truth we read from."""
    if not CLOUDFLARED_LOG.exists():
        raise RuntimeError("No cloudflared log found. Start one first: cloudflared tunnel --url http://localhost:6080")
    match = re.search(r"https://[a-zA-Z0-9.-]+\.trycloudflare\.com", CLOUDFLARED_LOG.read_text())
    if not match:
        raise RuntimeError("cloudflared is running but hasn't printed its tunnel URL yet -- wait a few seconds and retry")
    return match.group(0)


PAGE = """<!doctype html>
<html><head><meta charset="utf-8">
<title>Connect to your PC</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>
  :root {{ color-scheme: dark; --bg: #121214; --card: #1c1c20; --line: rgba(255,255,255,0.09);
           --text: #f2f2f3; --muted: #9a9aa3; --accent: #5b8cff; }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0; min-height: 100vh; background: var(--bg); color: var(--text);
    font-family: -apple-system, "Segoe UI", Roboto, sans-serif;
    display: flex; align-items: center; justify-content: center;
    padding: max(1.5rem, env(safe-area-inset-top)) 1.25rem max(1.5rem, env(safe-area-inset-bottom));
  }}
  .card {{
    width: 100%; max-width: 360px; background: var(--card); border: 1px solid var(--line);
    border-radius: 16px; padding: 2rem 1.5rem; text-align: center;
  }}
  h1 {{ font-size: 1.25rem; font-weight: 600; letter-spacing: -0.01em; margin: 0 0 0.4rem; }}
  p {{ color: var(--muted); font-size: 0.95rem; line-height: 1.5; margin: 0 0 1.5rem; }}
  .qr {{
    width: 220px; height: 220px; margin: 0 auto 1.5rem; padding: 12px;
    background: #fff; border-radius: 12px; display: block;
  }}
  .connect {{
    display: block; width: 100%; padding: 14px; min-height: 44px;
    background: var(--accent); color: #fff; text-decoration: none;
    border-radius: 10px; font-weight: 600; font-size: 1rem;
  }}
  .connect:active {{ background: #4a77e0; }}
  .connect:focus-visible {{ outline: 2px solid #fff; outline-offset: 2px; }}
</style></head>
<body>
  <div class="card">
    <h1>Connect to your PC</h1>
    <p>Scan with your phone&rsquo;s camera, or tap the button below if you&rsquo;re already on this phone.</p>
    <img class="qr" src="/connect-qr.png" alt="QR code to connect">
    <a class="connect" href="{url}">Connect now</a>
  </div>
</body></html>
"""


def main() -> None:
    # quality=2 (low, default 6) + compression=9 (max, default 2): less data per frame, trading
    # CPU time (which this laptop has spare) for bandwidth (the real bottleneck over the tunnel).
    url = public_base_url() + "/vnc.html?autoconnect=true&resize=scale&show_dot=true&quality=2&compression=9"
    subprocess.run(["qrencode", "-o", str(WEB / "connect-qr.png"), "-s", "8", url], check=True)
    (WEB / "index.html").write_text(PAGE.format(url=url))
    print(f"pairing page ready at {public_base_url()}/  (encodes {url})")


if __name__ == "__main__":
    main()
