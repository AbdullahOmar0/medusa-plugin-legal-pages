import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { LEGAL_MODULE, LegalModuleService } from "../../../../index"

// Why: Public storefront endpoint delivering the complete legal document body (Markdown) for a specific slug
// (e.g. 'agb', 'datenschutz', 'impressum', 'imprint') to render inside mobile apps or web storefronts.
// Tricky logic: Falls back across document groups (requested locale -> 'en' -> 'de') so localized links
// never render blank screens while still returning HTTP 404 when no published page matches.
// TODO: Return 304 Not Modified when an If-None-Match ETag header matches the document updated_at timestamp.
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const legalService = req.scope.resolve<LegalModuleService>(LEGAL_MODULE)
  const { slug } = req.params
  // Why: Read `req.locale` as fallback because Medusa's built-in `applyLocale` middleware moves
  // `?locale=` / `x-medusa-locale` to `req.locale` and deletes `req.query.locale` on `/store` routes.
  const localeQuery =
    (req.validatedQuery?.locale as string | undefined) ||
    (req.query?.locale as string | undefined) ||
    (req.locale as string | undefined) ||
    undefined

  const page = await legalService.getBySlug(slug, localeQuery)

  if (!page) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `Legal page with slug '${slug}' was not found or is unpublished.`
    )
  }

  res.json({
    legal_page: page,
  })
}
