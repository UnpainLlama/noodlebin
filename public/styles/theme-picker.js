/**
 * Noodlebin theme picker integration module.
 *
 * Supported root attributes:
 *   data-style="liquid-glass|one-ui|hyperos|gemini"
 *   data-mode="light|dark"
 *
 * Quick start (Agent 03):
 *   import { initThemePicker } from "/styles/theme-picker.js";
 *   const themePicker = initThemePicker();
 *   themePicker.setTheme({ style: "gemini", mode: "light" });
 *
 * The module does not create or modify picker markup. Connect existing controls
 * to setTheme(). Theme selection is persisted safely when localStorage permits.
 */

export const THEME_STYLES = Object.freeze([
  Object.freeze({ value: "liquid-glass", label: "Liquid Glass" }),
  Object.freeze({ value: "one-ui", label: "One UI" }),
  Object.freeze({ value: "hyperos", label: "HyperOS" }),
  Object.freeze({ value: "gemini", label: "Gemini" })
]);

export const THEME_MODES = Object.freeze(["light", "dark"]);
export const DEFAULT_THEME = Object.freeze({ style: "liquid-glass", mode: "dark" });
export const THEME_STORAGE_KEY = "noodlebin.theme.v1";

const VALID_STYLES = new Set(THEME_STYLES.map(({ value }) => value));
const VALID_MODES = new Set(THEME_MODES);

function resolveRoot(root) {
  const target = root || (typeof document !== "undefined" ? document.documentElement : null);
  if (!target || typeof target.setAttribute !== "function" || typeof target.getAttribute !== "function") {
    throw new TypeError("A document element or compatible root element is required.");
  }
  return target;
}

function validStoredTheme(value) {
  if (!value || typeof value !== "object") return null;
  if (!VALID_STYLES.has(value.style) || !VALID_MODES.has(value.mode)) return null;
  return { style: value.style, mode: value.mode };
}

function readStoredTheme(storageKey) {
  try {
    const raw = window.localStorage.getItem(storageKey);
    return raw ? validStoredTheme(JSON.parse(raw)) : null;
  } catch {
    // Storage can be disabled by browser privacy settings or sandbox policy.
    return null;
  }
}

function writeStoredTheme(storageKey, theme) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(theme));
  } catch {
    // Applying a theme must continue to work when persistence is unavailable.
  }
}

/** Read the current root attributes, normalising absent or unsupported values. */
export function getTheme({ root } = {}) {
  const target = resolveRoot(root);
  const style = target.getAttribute("data-style");
  const mode = target.getAttribute("data-mode");
  return {
    style: VALID_STYLES.has(style) ? style : DEFAULT_THEME.style,
    mode: VALID_MODES.has(mode) ? mode : DEFAULT_THEME.mode
  };
}

/**
 * Apply a style and mode to the HTML root.
 * Missing values retain the root's current setting. Invalid values throw.
 */
export function applyTheme({ style, mode, root, persist = true, storageKey = THEME_STORAGE_KEY } = {}) {
  const target = resolveRoot(root);
  const current = getTheme({ root: target });
  const next = {
    style: style === undefined ? current.style : style,
    mode: mode === undefined ? current.mode : mode
  };

  if (!VALID_STYLES.has(next.style)) {
    throw new RangeError("Unsupported theme style: " + String(next.style));
  }
  if (!VALID_MODES.has(next.mode)) {
    throw new RangeError("Unsupported theme mode: " + String(next.mode));
  }

  target.setAttribute("data-style", next.style);
  target.setAttribute("data-mode", next.mode);

  if (persist) writeStoredTheme(storageKey, next);

  const detail = Object.freeze({ ...next });
  if (typeof target.dispatchEvent === "function" && typeof CustomEvent === "function") {
    target.dispatchEvent(new CustomEvent("noodlebin:themechange", { detail }));
  }
  return detail;
}

/**
 * Initialise the theme picker integration.
 *
 * Resolution order: explicit style/mode options, saved preference, valid root
 * attributes, then DEFAULT_THEME. The returned controller is intentionally
 * small so Agent 03 can wire its own accessible select/menu without changing
 * the existing application structure.
 *
 * @param {object} options
 * @param {Element} [options.root=document.documentElement]
 * @param {"liquid-glass"|"one-ui"|"hyperos"|"gemini"} [options.style]
 * @param {"light"|"dark"} [options.mode]
 * @param {string} [options.storageKey]
 * @param {boolean} [options.persist]
 * @param {(theme: Readonly<{style:string,mode:string}>)=>void} [options.onChange]
 * @returns {{getTheme:()=>{style:string,mode:string},setTheme:(theme:{style?:string,mode?:string})=>{style:string,mode:string}}}
 */
export function initThemePicker({
  root,
  style,
  mode,
  storageKey = THEME_STORAGE_KEY,
  persist = true,
  onChange
} = {}) {
  const target = resolveRoot(root);
  const saved = persist ? readStoredTheme(storageKey) : null;
  const rootTheme = getTheme({ root: target });
  const initial = applyTheme({
    style: style ?? saved?.style ?? rootTheme.style,
    mode: mode ?? saved?.mode ?? rootTheme.mode,
    root: target,
    persist,
    storageKey
  });

  if (typeof onChange === "function") onChange(initial);

  return Object.freeze({
    getTheme: () => getTheme({ root: target }),
    setTheme: (next = {}) => {
      if (!next || typeof next !== "object" || Array.isArray(next)) {
        throw new TypeError("setTheme expects an object with optional style and mode properties.");
      }
      const updated = applyTheme({
        style: next.style,
        mode: next.mode,
        root: target,
        persist,
        storageKey
      });
      if (typeof onChange === "function") onChange(updated);
      return updated;
    }
  });
}
