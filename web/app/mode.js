/* Shared input mode, used by both trackpad.js and floating-keyboard.js, so touches are
 * interpreted ONE way at a time -- never a blend of "trying to move the cursor" and "trying
 * to type" at once, which is what made the single combined mode feel vague. */

let current = "mouse"; // "mouse" | "keyboard"
const listeners = [];

export function get() {
    return current;
}

export function set(next) {
    current = next;
    listeners.forEach((fn) => fn(current));
}

export function onChange(fn) {
    listeners.push(fn);
}
