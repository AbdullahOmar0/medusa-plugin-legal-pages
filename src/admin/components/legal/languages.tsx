import kurdishFlagImg from "../../routes/legal/kurdish-flag.png"
import { DocumentGroup, LanguageDefinition } from "./types"

// Why: Central catalog of preset languages, flag rendering, RTL detection, and slug helpers
// for the Legal Pages Admin UI.
// Tricky logic: Kurdish variants ('ku', 'ckb') use a bundled PNG flag because Unicode has no
// official Kurdish regional indicator emoji; RTL languages ('ar', 'ckb', 'fa', 'he', 'ur')
// set text direction metadata so both the Markdown editor and preview align naturally.
// TODO: Sync available languages with Medusa's built-in Translation/Region configuration if enabled.

const RTL_LOCALE_CODES = new Set(["ar", "ckb", "fa", "he", "ur"])

export const PRESET_LANGUAGES: LanguageDefinition[] = [
  { code: "en", label: "English", flag: "🇬🇧", dir: "ltr", note: "International (Default)" },
  { code: "de", label: "Deutsch", flag: "🇩🇪", dir: "ltr", note: "BGB / DDG compliant" },
  { code: "ku", label: "Kurdî (Kurmancî)", flag: "kurdish-flag", dir: "ltr", note: "Latin script" },
  { code: "ckb", label: "Kurdî (Soranî)", flag: "kurdish-flag", dir: "rtl", note: "Arabic script" },
  { code: "ar", label: "العربية", flag: "🇸🇦", dir: "rtl", note: "Arabic" },
  { code: "nl", label: "Nederlands", flag: "🇳🇱", dir: "ltr", note: "Netherlands" },
  { code: "sv", label: "Svenska", flag: "🇸🇪", dir: "ltr", note: "Sweden" },
  { code: "fr", label: "Français", flag: "🇫🇷", dir: "ltr", note: "France" },
  { code: "es", label: "Español", flag: "🇪🇸", dir: "ltr", note: "Spain" },
  { code: "it", label: "Italiano", flag: "🇮🇹", dir: "ltr", note: "Italy" },
  { code: "pl", label: "Polski", flag: "🇵🇱", dir: "ltr", note: "Poland" },
  { code: "fa", label: "فارسی", flag: "🇮🇷", dir: "rtl", note: "Persian" },
  { code: "da", label: "Dansk", flag: "🇩🇰", dir: "ltr", note: "Denmark" },
]

export const LOCAL_STORAGE_CUSTOM_LANGUAGES_KEY = "medusa_legal_pages_custom_locales"

export function isRtlLocale(code: string): boolean {
  const baseCode = code.toLowerCase().split("-")[0]
  return RTL_LOCALE_CODES.has(baseCode)
}

export function renderLanguageFlag(code: string, flagString?: string) {
  if (code === "ku" || code === "ckb" || flagString === "kurdish-flag") {
    return (
      <img
        src={kurdishFlagImg}
        alt="Kurdî"
        className="inline-block h-3.5 w-auto max-w-[20px] object-contain align-middle rounded-[2px]"
      />
    )
  }
  return <span>{flagString || "🌐"}</span>
}

// Why: Matches the backend `normalizeSlug` rule identically so slugs edited in the Admin UI
// never get silently rewritten into a different string on save.
export function normalizeAdminSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "")
}

// Why: Allows live typing in the slug input (preserving trailing hyphens while typing)
// while keeping characters strictly aligned with backend validation (no underscores or symbols).
export function sanitizeSlugInput(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-{2,}/g, "-")
}

// Why: Suggests sensible localized URL slugs when drafting translations of standard legal pages.
export function proposeLocalizedSlug(group: DocumentGroup, locale: string): string {
  if (locale === "en") {
    if (group.groupId === "impressum" || group.groupId === "imprint") return "imprint"
    if (group.groupId === "datenschutz" || group.groupId === "privacy-policy") return "privacy-policy"
    if (group.groupId === "agb" || group.groupId === "terms") return "terms"
  } else if (locale === "de") {
    if (group.groupId === "imprint" || group.groupId === "impressum") return "impressum"
    if (group.groupId === "privacy-policy" || group.groupId === "datenschutz") return "datenschutz"
    if (group.groupId === "terms" || group.groupId === "agb") return "agb"
  } else if (locale === "ku") {
    if (group.groupId === "imprint" || group.groupId === "impressum") return "agahiyen-qanuni"
    if (group.groupId === "privacy-policy" || group.groupId === "datenschutz") return "parastina-daneyan"
    if (group.groupId === "terms" || group.groupId === "agb") return "mercen-gisti"
  }
  return group.canonicalSlug
}
