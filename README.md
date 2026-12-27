<div align="center">

# 📱➡️🖥️ pc-remote-control

**Control your Linux desktop from your phone's browser. Scan a QR code. No app install.**

[![License: MIT](https://img.shields.io/badge/license-MIT%20%2B%20MPL--2.0-blue.svg)](LICENSE)
[![Built on noVNC](https://img.shields.io/badge/built%20on-noVNC-informational)](https://github.com/novnc/noVNC)
[![Shell](https://img.shields.io/badge/backend-Python%203-yellow)](supervisor.py)

**[▶ Watch the 26-second overview](docs/launch-video.mp4)** — a motion-graphics walkthrough of
the real pairing page design and architecture (not phone-in-hand footage; that's still on the
way).



https://github.com/user-attachments/assets/ffc498bf-ff96-436f-b38e-9d68d21da0da



</div>

---

Most "remote desktop from your phone" tools hand you a finished app with no UI of your own and no
idea what's actually happening underneath. This one is the opposite: it's built from real,
proven, open protocols (VNC, WebSockets) glued together on purpose, with a **touch-first UI we
actually built ourselves** — not a 1:1 copy of a desktop VNC client stretched onto a small screen.

- 🔳 **Scan a QR code, you're in.** No account, no app store, no install.
- 🖱️ **A real trackpad feel**, not a clumsy tap-to-jump cursor — drag moves the cursor relative
  to your finger, the way a laptop trackpad does.
- ⌨️ **One tap to switch** between mouse mode and keyboard mode — never fighting over what a
  touch means.
- 🔒 **Single-device sessions.** Once you're connected, a second device — even with the right
  password — is refused outright, not silently let in alongside you.
- 🌍 **Works through a public tunnel**, so you're not fighting your router's network settings to
  reach your own PC.
- 🛠️ **Self-healing.** One supervisor process keeps the whole stack alive and regenerates your
  pairing link automatically if it ever changes.

## How it works

```mermaid
flowchart LR
    A["📱 Phone browser<br/>(noVNC + our<br/>custom touch UI)"] -->|HTTPS, public internet| B["☁️ Cloudflare Tunnel<br/>(no inbound ports<br/>needed on your PC)"]
    B -->|WebSocket| C["🔌 websockify<br/>(WebSocket ⇄ raw TCP<br/>bridge, serves the UI)"]
    C -->|VNC protocol, loopback only| D["🖥️ x11vnc<br/>(shares your real<br/>X11 desktop)"]
```

| Piece | What it does |
|---|---|
| **[x11vnc](https://github.com/LibVNC/x11vnc)** | Shares your existing X11 desktop session over VNC, bound to `127.0.0.1` only — never exposed directly to the network. Configured so exactly **one** device can be connected at a time (see Security notes). |
| **[websockify](https://github.com/novnc/websockify)** | Bridges that VNC connection to WebSockets (what a browser can actually speak) and serves the web UI. |
| **[Cloudflare Tunnel](https://github.com/cloudflare/cloudflared)** | Gives your phone a public HTTPS address to reach your PC — no open ports, no "same Wi-Fi network" requirement. |
| **[noVNC](https://github.com/novnc/noVNC)** | The VNC-over-WebSockets client library this repo vendors and builds on top of — see `web/app/` for everything original here: a relative/trackpad-style cursor instead of 1:1 absolute taps, an explicit mouse/keyboard mode switch, a persistent-login flow, and mobile-first CSS. |
| **`supervisor.py`** | Runs and self-heals all three backend processes, and regenerates the pairing page the moment the tunnel's address changes. |

## Setup

Dependencies (Debian/Ubuntu/Kali):

```bash
sudo apt-get install -y x11vnc websockify qrencode
```

[Install `cloudflared`](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) (not in most distro repos — grab the `.deb`/binary from Cloudflare's releases).

Set a VNC password once (never commit or share this):

```bash
x11vnc -storepasswd
```

Then run:

```bash
python3 supervisor.py
```

It prints a pairing page with a QR code — scan it with your phone, or open the printed link.
(`web/index.html` and `web/connect-qr.png` are generated fresh each run — they're not tracked in
git, since they embed your current, ephemeral tunnel address.)

## Usage

- **Mouse mode** (default): drag moves the cursor relative to your finger (not a 1:1
  tap-to-position jump), tap clicks, long-press right-clicks.
- **Keyboard mode**: tap the floating button (bottom-right) to switch — your phone's native
  keyboard opens and touches stop moving the cursor.
- **Settings/clipboard/extra-keys**: pull the handle on the left edge of the screen.
- Scan once; your password is remembered for future visits from the same browser tab (tied to the
  current tunnel address — see Limitations).

## Limitations (honest, not marketing)

- **Tunnel latency depends on your own internet connection**, not just the Wi-Fi between your
  phone and PC — if your uplink is slow or unstable, the remote session will feel it, since all
  traffic round-trips through Cloudflare's edge even when both devices are in the same room.
- **Free Cloudflare "quick tunnels" get a new random address every restart.** Saved logins and QR
  codes go stale when that happens — annoying, but also a real security property: an old,
  possibly-leaked link simply stops working. A production setup would trade that off for a named,
  authenticated tunnel with a fixed domain instead.
- **Direct LAN-only connection is not guaranteed.** Some routers (especially with "AP/client
  isolation" enabled, common on guest networks) block direct phone-to-PC traffic on the same
  Wi-Fi even though both devices get normal IP addresses — this is why the tunnel exists as the
  default path, not an optional extra.
- Login/lock-screen control (before you've logged into the desktop) is not implemented yet.

## Security notes

- **The full path is encrypted end-to-end**: phone-to-Cloudflare is HTTPS, Cloudflare-to-your-PC
  runs over the Cloudflare Tunnel's own encrypted connection, and the only hop that's
  unencrypted (`websockify` ⇄ `x11vnc`) never leaves `127.0.0.1` on your own machine. There's no
  plaintext hop exposed to the public internet for someone to intercept.
- **Exactly one connection at a time.** `x11vnc` runs with `-nevershared -dontdisconnect`: if
  you're already connected and someone else tries to connect — even with the correct password —
  they're refused outright, not silently let in alongside you or allowed to bump you off.
- `x11vnc` only listens on `127.0.0.1` — the only way in is through `websockify`, which is in turn
  only reachable through the Cloudflare Tunnel (or your LAN, if you expose it that way yourself).
- An `ip6tables` rule blocking inbound IPv6 to the VNC port is recommended — `x11vnc`'s own
  `-noipv6` flag does not fully prevent IPv6 listening in some versions (a known upstream quirk,
  not specific to this setup).
- **The "remember my password" feature stores your VNC password in the browser's `localStorage`,
  in plain text**, scoped to that exact tunnel address. Anyone with access to that browser
  profile (or script execution on that exact origin) can read it. This is a deliberate
  convenience tradeoff for a personal-use tool — don't rely on it on a shared or untrusted
  device, and it goes stale anyway whenever the tunnel's address changes (see Limitations).
- Never commit your VNC password, internal development notes, or any  `*.log` file — see `.gitignore`.

## License

MIT for this project's own code; the vendored `web/` noVNC code keeps its original MPL-2.0
license. See [LICENSE](LICENSE) for the exact split.
