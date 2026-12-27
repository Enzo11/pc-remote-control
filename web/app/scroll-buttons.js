/* Up/down buttons that scroll the actual browser page -- not an internal noVNC element, the page
 * itself. Works regardless of connection state, since it's plain window scrolling. */
const SCROLL_AMOUNT = 200;

document.getElementById("pcrc_scroll_up")
    .addEventListener("click", () => window.scrollBy({ top: -SCROLL_AMOUNT, behavior: "smooth" }));
document.getElementById("pcrc_scroll_down")
    .addEventListener("click", () => window.scrollBy({ top: SCROLL_AMOUNT, behavior: "smooth" }));
