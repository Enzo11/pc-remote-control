/* Up/down scroll buttons for the remote screen. trackpad.js intercepts single-finger touches on
 * the canvas for cursor control (and touch-action:none blocks the browser's own scroll gesture
 * there too), so if the remote desktop doesn't fully fit noVNC's own scrollable screen div
 * (core/rfb.js's this._screen, overflow:auto) there's no way left to reach the rest of it by
 * touch. These buttons scroll that div directly.
 */
const SCROLL_AMOUNT = 200;

function scrollScreen(amount) {
    const screen = document.querySelector("#noVNC_container > div");
    if (screen) screen.scrollBy({ top: amount, behavior: "smooth" });
}

document.getElementById("pcrc_scroll_up")
    .addEventListener("click", () => scrollScreen(-SCROLL_AMOUNT));
document.getElementById("pcrc_scroll_down")
    .addEventListener("click", () => scrollScreen(SCROLL_AMOUNT));
