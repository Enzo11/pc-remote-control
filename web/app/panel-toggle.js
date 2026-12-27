/* A reliable, always-visible top button to open/close the settings panel. The native left-edge
 * handle needed three rounds of CSS fixes (resize drift, overlapping the open panel, sitting in
 * the OS edge-swipe gesture zone) because it's positioned relative to the sliding panel itself,
 * not the screen -- every fix for one case re-broke another. This button sidesteps all of that:
 * it's fixed to the top of the screen, independent of the panel's position, and just calls the
 * same UI.toggleControlbar() the handle already used -- nothing new to get wrong.
 */
import UI from "./ui.js";

function toggle() {
    UI.toggleControlbar();
}

function syncIcon(btn, bar) {
    const open = bar.classList.contains("noVNC_open");
    btn.classList.toggle("pcrc_panel_open", open);
    btn.title = open ? "Hide panel" : "Show panel";
}

const wait = setInterval(() => {
    const btn = document.getElementById("pcrc_panel_toggle");
    const bar = document.getElementById("noVNC_control_bar");
    if (UI.rfb && btn && bar) {
        clearInterval(wait);
        btn.addEventListener("click", toggle);
        // Watch the real class instead of our own click count -- the panel can also close itself
        // (e.g. noVNC's own auto-close a couple seconds after connecting), and the icon should
        // always reflect what's actually on screen, not just what we last clicked.
        new MutationObserver(() => syncIcon(btn, bar))
            .observe(bar, { attributes: true, attributeFilter: ["class"] });
        syncIcon(btn, bar);
    }
}, 200);
