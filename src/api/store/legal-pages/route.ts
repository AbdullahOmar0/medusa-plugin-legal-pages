import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { LEGAL_MODULE, LegalModuleService, normalizeLocale } from "../../../index"

// Why: Public storefront endpoint returning a list of all published legal pages
// so mobile app and web footer navigation can dynamically list active legal notices.
// Tricky logic: Excludes full Markdown bodies at the service/SQL level to keep initial boot payloads tiny.
// TODO: Add caching headers (e.g. ETag / Cache-Control) when deployed behind edge CDNs.
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const legalService = req.scope.resolve<LegalModuleService>(LEGAL_MODULE)
  // Why: Read `req.locale` as fallback because Medusa's built-in `applyLocale` middleware moves
  // `?locale=` / `x-medusa-locale` to `req.locale` and deletes `req.query.locale` on `/store` routes.
  const rawLocale =
    (req.validatedQuery?.locale as string | undefined) ||
    (req.query?.locale as string | undefined) ||
    (req.locale as string | undefined)
  const locale = normalizeLocale(rawLocale, "en")

  const pages = await legalService.listPublishedPages(locale)

  const summary = pages.map((page) => ({
    id: page.id,
    slug: page.slug,
    title: page.title,
    locale: page.locale,
    version: page.version,
    updated_at: page.updated_at,
  }))

  res.json({
    legal_pages: summary,
  })
}
