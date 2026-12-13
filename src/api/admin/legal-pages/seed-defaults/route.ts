import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { LEGAL_MODULE, LegalModuleService } from "../../../../index"

// Why: Admin utility endpoint allowing store owners to bootstrap configured templates from
// DEFAULT_LEGAL_TEMPLATES without overwriting existing legal pages.
// Tricky logic: When DEFAULT_LEGAL_TEMPLATES is empty (the open-source default), this endpoint
// returns an empty list with a clear message rather than failing.
// TODO: Accept custom template JSON payloads in the request body for merchant self-service imports.
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const legalService = req.scope.resolve<LegalModuleService>(LEGAL_MODULE)

  const pages = await legalService.seedDefaultTemplates()

  res.json({
    message:
      pages.length > 0
        ? "Standard legal templates seeded successfully"
        : "No default templates are bundled; create your legal pages via the Admin UI or POST /admin/legal-pages.",
    legal_pages: pages,
  })
}
