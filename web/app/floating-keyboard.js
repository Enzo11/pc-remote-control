/* An always-visible floating button that switches between two explicit, exclusive modes:
 * "mouse" (drag moves the cursor, tap clicks) and "keyboard" (touches type, trackpad.js stands
 * down entirely). One button, one state at a time -- never both interpretations of a touch at
 * once, which is what made a single combined mode feel vague. */
import UI from "./ui.js";
import * as mode from "./mode.js";

function applyMode(m) {
    const btn = document.getElementById("pcrc_floating_keyboard");
    if (!btn) return;
    btn.classList.toggle("pcrc_mode_keyboard", m === "keyboard");
    btn.title = m === "mouse" ? "Switch to keyboard" : "Switch to mouse";
    const showing = document.getElementById("noVNC_keyboard_button")?.classList.contains("noVNC_selected");
    if (m === "keyboard" && !showing) UI.showVirtualKeyboard();
    if (m === "mouse" && showing) UI.hideVirtualKeyboard();
}

function toggle() {
    mode.set(mode.get() === "mouse" ? "keyboard" : "mouse");
}

const wait = setInterval(() => {
    const btn = document.getElementById("pcrc_floating_keyboard");
    if (UI.rfb && btn) {
        clearInterval(wait);
        btn.addEventListener("click", toggle);
        mode.onChange(applyMode);
    }
}, 200);
