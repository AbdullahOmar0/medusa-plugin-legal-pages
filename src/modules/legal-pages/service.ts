import { MedusaService } from "@medusajs/framework/utils"
import LegalPage from "./models/legal-page"
import { DEFAULT_LEGAL_TEMPLATES } from "./templates"
import { normalizeLocale, normalizeSlug } from "./utils"

// Why: Service managing legal page lifecycle (creation, update, retrieval, published status filtering,
// and default boilerplate seeding for compliance pages).
// Tricky logic: MedusaService dynamically generates CRUD methods (listLegalPages, retrieveLegalPage,
// createLegalPages, updateLegalPages, deleteLegalPages) from the LegalPage DML model.
// TODO: Add audit log history tracking which admin user made text revisions.
class LegalModuleService extends MedusaService({
  LegalPage,
}) {
  // Why: Quick lookup for storefronts and mobile apps to fetch a published legal page by slug or localized slug.
  // Tricky logic: First attempts direct match on slug. If group resolution is needed (e.g. querying
  // /imprint?locale=de when the German slug is 'impressum'), fetches only lightweight metadata columns
  // to locate the target page ID before loading its full Markdown content.
  // TODO: Add optional caching layer for high-traffic storefront edge lookups.
  async getBySlug(slug: string, explicitLocale?: string) {
    const normalizedSlug = normalizeSlug(slug)
    if (!normalizedSlug) {
      return null
    }

    // 1. Direct match on slug
    const slugMatches = await this.listLegalPages({
      slug: normalizedSlug,
      is_published: true,
    })

    // Why: If no explicit locale was requested and an exact slug match exists (e.g. visitor navigated
    // directly to /imprint or /impressum), immediately return that document.
    if (!explicitLocale && slugMatches.length > 0) {
      return slugMatches[0]
    }

    const targetLocale = normalizeLocale(explicitLocale, "en")

    // Exact (slug, locale) match avoids any extra DB roundtrip
    const exactSlugLocale = slugMatches.find((p) => p.locale === targetLocale)
    if (exactSlugLocale) {
      return exactSlugLocale
    }

    // 2. Group matching: Query may be canonical (e.g. /imprint?locale=de) while target page has localized slug ('impressum')
    // Why: Project only lookup columns to avoid pulling all Markdown bodies into memory.
    const allPublishedMeta = await this.listLegalPages(
      { is_published: true },
      { select: ["id", "slug", "locale", "metadata"] }
    )

    const anchor =
      slugMatches[0] ||
      allPublishedMeta.find((p) => {
        const pGroup = (p.metadata as Record<string, any> | null)?.group_id || p.slug
        return pGroup === normalizedSlug
      })

    if (!anchor) {
      return null
    }

    const groupId = (anchor.metadata as Record<string, any> | null)?.group_id || anchor.slug

    const findInGroup = (locale: string) =>
      allPublishedMeta.find((p) => {
        const pGroup = (p.metadata as Record<string, any> | null)?.group_id || p.slug
        return pGroup === groupId && p.locale === locale
      })

    // Priority: exact locale in group -> direct slug match -> English fallback -> German fallback
    const groupLocaleMatch = findInGroup(targetLocale)
    if (groupLocaleMatch) {
      return this.retrieveLegalPage(groupLocaleMatch.id)
    }

    if (slugMatches.length > 0) {
      return slugMatches[0]
    }

    const fallbackMatch =
      findInGroup("en") ||
      findInGroup("de") ||
      allPublishedMeta.find((p) => {
        const pGroup = (p.metadata as Record<string, any> | null)?.group_id || p.slug
        return pGroup === groupId
      })
    if (fallbackMatch) {
      return this.retrieveLegalPage(fallbackMatch.id)
    }

    return null
  }

  // Why: Storefront navigation helper returning all published legal documents for mobile and web footers.
  // Tricky logic: Excludes the heavy Markdown `content` column at the SQL level via `select` projection,
  // groups by metadata.group_id, and prefers requested locale -> 'en' -> 'de' -> first available.
  // TODO: Allow merchant to mark specific language translations as draft without hiding the canonical page.
  async listPublishedPages(locale: string = "en") {
    const targetLocale = normalizeLocale(locale, "en")

    const allPublished = await this.listLegalPages(
      { is_published: true },
      {
        select: ["id", "slug", "title", "locale", "version", "is_published", "metadata", "updated_at"],
        order: { created_at: "ASC" },
      }
    )

    const groupMap = new Map<string, (typeof allPublished)[number]>()
    for (const page of allPublished) {
      const groupId = (page.metadata as Record<string, any> | null)?.group_id || page.slug
      const existing = groupMap.get(groupId)
      if (!existing) {
        groupMap.set(groupId, page)
      } else if (page.locale === targetLocale) {
        groupMap.set(groupId, page)
      } else if (existing.locale !== targetLocale && page.locale === "en") {
        groupMap.set(groupId, page)
      } else if (
        existing.locale !== targetLocale &&
        existing.locale !== "en" &&
        page.locale === "de"
      ) {
        groupMap.set(groupId, page)
      }
    }

    return Array.from(groupMap.values())
  }

  // Why: Seeds initial legal documents if DEFAULT_LEGAL_TEMPLATES contains entries and they don't exist yet.
  async seedDefaultTemplates() {
    const results = []

    for (const template of DEFAULT_LEGAL_TEMPLATES) {
      const slug = normalizeSlug(template.slug)
      const locale = normalizeLocale(template.locale, "en")

      const existing = await this.listLegalPages({ slug, locale })

      if (existing.length === 0) {
        const created = await this.createLegalPages({
          slug,
          title: template.title,
          content: template.content,
          locale,
          is_published: true,
          version: "1.0",
          metadata: template.metadata || {
            group_id: slug,
          },
        })
        results.push(created)
      } else {
        results.push(existing[0])
      }
    }

    return results
  }
}

export default LegalModuleService
