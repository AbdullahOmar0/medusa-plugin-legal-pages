import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import {
  LEGAL_MODULE,
  LegalModuleService,
  normalizeLocale,
  normalizeSlug,
} from "../../../index"
import { CreateLegalPageInput } from "../../validators"

// Why: Admin API endpoints allowing store managers to list and create legal notices and compliance pages.
// Tricky logic: Slugs are normalized via the shared `normalizeSlug` helper so frontend previews and
// backend persistence always agree, and uniqueness is enforced per (slug, locale) pair.
// TODO: Add pagination and search filtering if stores maintain dozens of compliance documents.
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const legalService = req.scope.resolve<LegalModuleService>(LEGAL_MODULE)

  const pages = await legalService.listLegalPages(
    {},
    {
      order: {
        created_at: "ASC",
      },
    }
  )

  res.json({
    legal_pages: pages,
  })
}

export async function POST(
  req: MedusaRequest<CreateLegalPageInput>,
  res: MedusaResponse
) {
  const legalService = req.scope.resolve<LegalModuleService>(LEGAL_MODULE)
  const body = req.validatedBody

  const title = body.title.trim()
  const slug = normalizeSlug(body.slug || title)
  const locale = normalizeLocale(body.locale, "en")

  if (!slug) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Could not derive a valid URL slug. Provide alphanumeric characters in 'slug' or 'title'."
    )
  }

  // Why: Ensure uniqueness per (slug, locale) tuple so multiple languages can coexist for the same document slug.
  const existing = await legalService.listLegalPages({ slug, locale })
  if (existing.length > 0) {
    return res.status(409).json({
      message: `A page with slug '${slug}' and locale '${locale}' already exists.`,
    })
  }

  const metadata = body.metadata ?? { group_id: slug }

  const newPage = await legalService.createLegalPages({
    slug,
    title,
    content: body.content ?? "",
    locale,
    is_published: body.is_published ?? true,
    version: body.version ?? "1.0",
    metadata,
  })

  res.status(201).json({
    legal_page: newPage,
  })
}
