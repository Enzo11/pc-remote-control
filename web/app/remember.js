/* Persistent pairing: after you type the VNC password once, this browser is "trusted" and
 * skips the password prompt on every later visit -- no re-scanning, no retyping.
 *
 * HONEST LIMITATION: this is tied to the current web address. Cloudflare's free quick tunnel
 * gives a new random address every time it restarts, so "remembered" survives as long as the
 * tunnel keeps running, but a restart means pairing again once. A stable, named tunnel address
 * (or the direct LAN link once network isolation is fixed) would make this permanent.
 *
 * SECURITY NOTE: the password is stored in the browser's localStorage in plain text, scoped to
 * this exact origin. Anyone with access to this browser profile (or JS running on this exact
 * origin) can read it. This is a deliberate UX tradeoff for a personal-use tool, not something
 * to rely on for a shared or untrusted device -- see the README's Security notes.
 *
 * Uses RFB's real public sendCredentials() method -- never touches its private internals.
 */
import UI from "./ui.js";

const KEY = "pcrc_saved_password";

function trySilentLogin(rfb) {
    const saved = localStorage.getItem(KEY);
    if (!saved) return;
    rfb.sendCredentials({ password: saved });
    const dlg = document.getElementById("noVNC_credentials_dlg");
    if (dlg) dlg.classList.remove("noVNC_open");
}

function captureOnSubmit() {
    const btn = document.getElementById("noVNC_credentials_button");
    if (!btn) return;
    // Capture phase: fires BEFORE noVNC's own click handler, which clears the input afterwards.
    btn.addEventListener("click", () => {
        const input = document.getElementById("noVNC_password_input");
        if (input && input.value) localStorage.setItem(KEY, input.value);
    }, { capture: true });
}

const wait = setInterval(() => {
    if (UI.rfb) {
        clearInterval(wait);
        UI.rfb.addEventListener("credentialsrequired", () => trySilentLogin(UI.rfb));
        captureOnSubmit();
    }
}, 200);
