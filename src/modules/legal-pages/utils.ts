// Why: Single source of truth for slug and locale normalization shared across backend routes,
// validators, and the module service so frontend/API inputs never diverge silently.
// Tricky logic: Replaces any non-alphanumeric sequence (including underscores and spaces) with
// single hyphens and strips leading/trailing hyphens to guarantee URI-safe kebab-case slugs.
// TODO: Consider transliterating German umlauts (ä->ae, ö->oe, ü->ue, ß->ss) before stripping.

export function normalizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "")
}

export function normalizeLocale(raw?: string | null, fallback = "en"): string {
  const cleaned = (raw || "").toLowerCase().trim()
  return cleaned || fallback
}
