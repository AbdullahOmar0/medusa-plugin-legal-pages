// Why: Shared TypeScript interfaces for the Legal Pages Admin UI components.
// Tricky logic: `DocumentGroup` aggregates multiple per-locale database rows that share
// the same `metadata.group_id` so localized slugs (e.g. /impressum and /imprint) appear under one topic.
// TODO: Extend with revision history types if snapshot versioning is added.

export interface LegalPageItem {
  id: string
  slug: string
  title: string
  content: string
  locale: string
  is_published: boolean
  version: string
  metadata?: Record<string, unknown> | null
  created_at?: string
  updated_at?: string
}

export interface LanguageDefinition {
  code: string
  label: string
  flag: string
  dir?: "ltr" | "rtl"
  note?: string
}

export interface DocumentGroup {
  groupId: string
  title: string
  canonicalSlug: string
  translations: Record<string, LegalPageItem>
  isAnyPublished: boolean
}
