/** Restaurant-family UI spacing density — persisted, applied via `html[data-spacing]`. */

export type UiSpacingDensity = "compact" | "comfortable" | "roomy";

export const UI_SPACING_STORAGE_KEY = "pops-ui-spacing-v1";
export const UI_SPACING_CHANGED_EVENT = "pops-ui-spacing-changed";

export const UI_SPACING_OPTIONS: {
  id: UiSpacingDensity;
  label: string;
  hint: string;
}[] = [
  { id: "compact", label: "Compact", hint: "Tighter gaps — more on screen" },
  { id: "comfortable", label: "Comfortable", hint: "Balanced (recommended)" },
  { id: "roomy", label: "Roomy", hint: "More air between boxes & headings" },
];

const VALID = new Set<string>(UI_SPACING_OPTIONS.map((o) => o.id));

export function normalizeUiSpacing(value: unknown): UiSpacingDensity {
  const v = String(value ?? "").trim();
  return VALID.has(v) ? (v as UiSpacingDensity) : "comfortable";
}

export function loadUiSpacing(): UiSpacingDensity {
  try {
    return normalizeUiSpacing(localStorage.getItem(UI_SPACING_STORAGE_KEY));
  } catch {
    return "comfortable";
  }
}

export function applyUiSpacing(density: UiSpacingDensity = loadUiSpacing()): UiSpacingDensity {
  const next = normalizeUiSpacing(density);
  try {
    document.documentElement.dataset.spacing = next;
  } catch {
    // ignore (SSR / non-browser)
  }
  return next;
}

export function setUiSpacing(density: UiSpacingDensity): UiSpacingDensity {
  const next = normalizeUiSpacing(density);
  try {
    localStorage.setItem(UI_SPACING_STORAGE_KEY, next);
  } catch {
    // ignore
  }
  applyUiSpacing(next);
  window.dispatchEvent(
    new CustomEvent(UI_SPACING_CHANGED_EVENT, { detail: { density: next } }),
  );
  return next;
}

export function initUiSpacing(): UiSpacingDensity {
  return applyUiSpacing(loadUiSpacing());
}
