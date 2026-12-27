/* Touch trackpad mode: VNC only understands ABSOLUTE cursor positions, so the "trackpad feel"
 * works by tracking our OWN virtual cursor locally, moving it by the drag AMOUNT (not where you
 * tapped), then feeding noVNC normal synthetic mouse events at that position -- noVNC's own
 * mousedown/mouseup/mousemove listeners pick these up exactly like a real mouse, so we never
 * touch any of RFB's private internals.
 *
 * Single-finger touches are ours exclusively. 2+ finger touches are left alone for noVNC's own
 * GestureHandler (pinch zoom, two/three-finger tap) -- see the detach/re-attach dance in attach()
 * for why that split needs stopImmediatePropagation(), not just stopPropagation().
 */
import UI from "./ui.js";
import * as mode from "./mode.js";

(function () {
    const SENSITIVITY = 1.0;       // true 1:1: the cursor tracks your finger exactly, nothing amplified
    const TAP_MOVE_LIMIT = 10;     // px of finger movement still counted as "just a tap"
    const LONGPRESS_MS = 500;

    let canvas = null, rect = null, vx = 0, vy = 0;   // rect cached per touch session, not per move
    let touchStartX = 0, touchStartY = 0, moved = 0, longpressTimer = null, didLongpress = false;
    let isTracking = false;   // true only while we own an actual single-finger gesture

    // Local, zero-latency ring at the actual finger position -- the remote dot cursor only moves
    // once the server round-trips the mousemove, so without this the cursor "lags" the finger by
    // however long the network takes. Also visualizes the long-press hold linearly (per the
    // gestures skill: hold gestures show time passing, instead of firing with zero warning).
    let ring = null;
    function ensureRing() {
        if (ring) return ring;
        ring = document.createElement('div');
        ring.id = 'pcrc_touch_ring';
        document.body.appendChild(ring);
        return ring;
    }
    function showRing(x, y) {
        const r = ensureRing();
        r.style.left = x + 'px';
        r.style.top = y + 'px';
        r.classList.add('pcrc_visible');
        r.classList.remove('pcrc_holding');
    }
    function startHoldRing() {
        if (!ring) return;
        // next frame, so the transition actually runs instead of starting already-at-end-state
        requestAnimationFrame(() => ring.classList.add('pcrc_holding'));
    }
    function hideRing() {
        if (!ring) return;
        ring.classList.remove('pcrc_visible', 'pcrc_holding');
    }
    function flashTap(x, y) {
        // A quick tap gave zero visual confirmation it registered at all -- a discrete action
        // needs its own feedback, same principle as the long-press ring, just instant instead
        // of linear-over-time.
        const r = ensureRing();
        r.style.left = x + 'px';
        r.style.top = y + 'px';
        r.classList.remove('pcrc_holding');
        r.classList.add('pcrc_visible', 'pcrc_tap');
        setTimeout(() => r.classList.remove('pcrc_visible', 'pcrc_tap'), 180);
    }

    function fire(type, buttons) {
        canvas.dispatchEvent(new MouseEvent(type, {
            bubbles: true, cancelable: true, buttons: buttons || 0,
            clientX: rect.left + vx, clientY: rect.top + vy,
        }));
    }

    function clampToCanvas() {
        vx = Math.max(0, Math.min(rect.width, vx));
        vy = Math.max(0, Math.min(rect.height, vy));
    }

    function onTouchStart(e) {
        if (mode.get() !== "mouse") return;  // keyboard mode: leave touches alone entirely
        if (e.touches.length !== 1) return;  // two-finger gestures: let noVNC handle zoom/scroll
        isTracking = true;
        e.stopImmediatePropagation();  // must out-run noVNC's own GestureHandler on this canvas -- see attach()
        e.preventDefault();
        rect = canvas.getBoundingClientRect();  // once per touch, not on every move
        const t = e.touches[0];
        touchStartX = t.clientX;
        touchStartY = t.clientY;
        moved = 0;
        didLongpress = false;
        showRing(t.clientX, t.clientY);
        startHoldRing();
        longpressTimer = setTimeout(() => {
            if (mode.get() === "mouse" && moved < TAP_MOVE_LIMIT) {
                didLongpress = true;
                fire('mousemove', 0);
                fire('mousedown', 2);   // right button
            }
        }, LONGPRESS_MS);
    }

    function onTouchMove(e) {
        if (mode.get() !== "mouse") return;
        if (!isTracking || e.touches.length !== 1) return;
        e.stopImmediatePropagation();
        e.preventDefault();
        const t = e.touches[0];
        const dx = (t.clientX - touchStartX) * SENSITIVITY;
        const dy = (t.clientY - touchStartY) * SENSITIVITY;
        touchStartX = t.clientX;
        touchStartY = t.clientY;
        moved += Math.abs(dx) + Math.abs(dy);
        if (moved >= TAP_MOVE_LIMIT) {
            clearTimeout(longpressTimer);
            hideRing();  // dragging, not holding: the hold-progress ring no longer applies
        } else {
            showRing(t.clientX, t.clientY);  // keep the local dot glued to the raw finger position
        }
        vx += dx;
        vy += dy;
        clampToCanvas();
        fire('mousemove', didLongpress ? 2 : 0);
    }

    function onTouchEnd(e) {
        if (mode.get() !== "mouse" || !isTracking) return;  // not ours: e.g. a 2-finger gesture ending
        isTracking = false;
        e.stopImmediatePropagation();
        e.preventDefault();
        clearTimeout(longpressTimer);
        if (didLongpress) {
            hideRing();
            fire('mouseup', 0);          // release the right button
        } else if (moved < TAP_MOVE_LIMIT) {
            flashTap(rect.left + vx, rect.top + vy);
            fire('mousemove', 0);
            fire('mousedown', 1);
            fire('mouseup', 0);          // a tap: click wherever the virtual cursor already is
        } else {
            hideRing();  // was a drag that ended without a tap or long-press
        }
    }

    function attach() {
        canvas = document.querySelector('#noVNC_container canvas');
        if (!canvas) return;
        rect = canvas.getBoundingClientRect();
        vx = rect.width / 2;
        vy = rect.height / 2;
        window.addEventListener('resize', () => { if (canvas) rect = canvas.getBoundingClientRect(); });

        // noVNC's RFB already attached its own GestureHandler to this same canvas (its own
        // _connect() runs well before this 'connect' listener fires). Two listeners on the same
        // element fire in ATTACHMENT order regardless of the capture flag -- so GestureHandler's
        // native absolute tap/drag was firing before ours on every single-finger touch, sending
        // its own jump-to-tap-position + click to the server in parallel with our relative-drag
        // events. Detaching and re-attaching it puts it at the END of canvas's listener queue,
        // after ours below, so our stopImmediatePropagation() in the single-finger-only branches
        // above can actually stop it from running -- while still leaving 2+ finger touches (where
        // we return early without stopping anything) to reach it untouched, same as before.
        const gestures = UI.rfb._gestures;
        gestures.detach();

        canvas.addEventListener('touchstart', onTouchStart, { capture: true, passive: false });
        canvas.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
        canvas.addEventListener('touchend', onTouchEnd, { capture: true, passive: false });
        canvas.addEventListener('touchcancel', onTouchEnd, { capture: true, passive: false });

        gestures.attach(canvas);
    }

    mode.onChange((m) => {
        if (m !== "mouse") {
            clearTimeout(longpressTimer);
            hideRing();
            isTracking = false;
        }
    });

    // The canvas is created only once RFB connects; UI.rfb fires 'connect' at that point.
    const wait = setInterval(() => {
        if (UI.rfb) {
            clearInterval(wait);
            UI.rfb.addEventListener('connect', attach);
        }
    }, 200);
})();
