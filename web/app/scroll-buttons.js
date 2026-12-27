/* Up/down buttons that scroll the REMOTE content shown in the VNC canvas -- not the local phone
 * page (an earlier version of this file did that; wrong target, confirmed by watching the user's
 * own test recording: dragging directly on the canvas already scrolls the remote page correctly,
 * proving scrolling is a remote-desktop action, not a local-page one).
 *
 * noVNC's own RFB already listens for the standard DOM "wheel" event on its canvas and forwards
 * it to the remote machine as a real scroll-wheel action (core/rfb.js _handleWheel) -- the same
 * mechanism a real USB mouse's scroll wheel would trigger. So rather than reinventing remote
 * scrolling, these buttons just dispatch a synthetic WheelEvent at the canvas's center. */
const WHEEL_STEP = 120; // one "notch" in the units browsers use for a real mouse wheel click

function scrollRemote(deltaY) {
    const canvas = document.querySelector("#noVNC_container canvas");
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new WheelEvent("wheel", {
        bubbles: true, cancelable: true, deltaY, deltaMode: 0,
        clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2,
    }));
}

document.getElementById("pcrc_scroll_up")
    .addEventListener("click", () => scrollRemote(-WHEEL_STEP));
document.getElementById("pcrc_scroll_down")
    .addEventListener("click", () => scrollRemote(WHEEL_STEP));
