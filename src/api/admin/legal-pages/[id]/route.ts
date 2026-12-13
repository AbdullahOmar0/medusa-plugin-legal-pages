import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import {
  LEGAL_MODULE,
  LegalModuleService,
  normalizeLocale,
  normalizeSlug,
} from "../../../../index"
import { UpdateLegalPageInput } from "../../../validators"

// Why: Admin API endpoints allowing store managers to retrieve, edit, and delete individual legal documents.
// Tricky logic: `retrieveLegalPage` throws `MedusaError(NOT_FOUND)` in Medusa v2 when an ID does not exist;
// letting Medusa's Express 5 error middleware handle it ensures clients receive HTTP 404 instead of 500.
// TODO: Save historical snapshot of content for legal auditing and dispute defense.
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const legalService = req.scope.resolve<LegalModuleService>(LEGAL_MODULE)
  const { id } = req.params

  const page = await legalService.retrieveLegalPage(id)

  res.json({
    legal_page: page,
  })
}

export async function POST(
  req: MedusaRequest<UpdateLegalPageInput>,
  res: MedusaResponse
) {
  const legalService = req.scope.resolve<LegalModuleService>(LEGAL_MODULE)
  const { id } = req.params
  const body = req.validatedBody

  const existing = await legalService.retrieveLegalPage(id)

  const updateData: Record<string, unknown> = {}

  if (body.title !== undefined) updateData.title = body.title.trim()
  if (body.content !== undefined) updateData.content = body.content
  if (body.locale !== undefined) updateData.locale = normalizeLocale(body.locale, existing.locale)
  if (body.is_published !== undefined) updateData.is_published = body.is_published
  if (body.version !== undefined) updateData.version = body.version.trim()
  if (body.metadata !== undefined) updateData.metadata = body.metadata

  const targetSlug =
    body.slug !== undefined ? normalizeSlug(body.slug) : existing.slug
  const targetLocale =
    body.locale !== undefined
      ? normalizeLocale(body.locale, existing.locale)
      : existing.locale

  if (!targetSlug) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Slug must contain at least one alphanumeric character."
    )
  }

  // Why: Disallow collision only if both slug and locale match a different existing record.
  if (targetSlug !== existing.slug || targetLocale !== existing.locale) {
    const conflict = await legalService.listLegalPages({
      slug: targetSlug,
      locale: targetLocale,
    })
    if (conflict.length > 0 && conflict[0].id !== id) {
      return res.status(409).json({
        message: `A page with slug '${targetSlug}' and locale '${targetLocale}' already exists.`,
      })
    }
    updateData.slug = targetSlug
  }

  const updated = await legalService.updateLegalPages({
    id,
    ...updateData,
  })

  res.json({
    legal_page: updated,
  })
}

export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const legalService = req.scope.resolve<LegalModuleService>(LEGAL_MODULE)
  const { id } = req.params

  // Why: Verify the record exists before deleting so invalid IDs return 404 instead of silent 200.
  await legalService.retrieveLegalPage(id)
  await legalService.deleteLegalPages([id])

  res.json({
    id,
    deleted: true,
  })
}
