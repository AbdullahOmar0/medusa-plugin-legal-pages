import {
  MedusaNextFunction,
  MedusaRequest,
  MedusaResponse,
  defineMiddlewares,
  validateAndTransformBody,
  validateAndTransformQuery,
} from "@medusajs/framework/http"
import {
  CreateLegalPageSchema,
  StoreLegalPageQuerySchema,
  UpdateLegalPageSchema,
} from "./validators"

// Why: In Medusa v2.22+, `@medusajs/framework` registers `applyLocale` unconditionally on `/store`
// before plugin middlewares. It moves `?locale=` (or the `x-medusa-locale` header) into `req.locale`
// and deletes `req.query.locale`, which bypassed `StoreLegalPageQuerySchema` and our route handlers.
// Tricky logic: Restores any non-empty `req.locale` (including whitespace-only strings such as "   "
// so Zod rejects them with HTTP 400 instead of silently ignoring them) back onto `req.query.locale`
// before `validateAndTransformQuery` runs. Also handles bare Express 5 requests where `req.query`
// is a prototype getter without Medusa's api-loader own-property override.
// TODO: Remove if Medusa introduces an official hook to keep `req.query.locale` intact.
export function restoreStoreLocaleQuery(
  req: MedusaRequest,
  _res: MedusaResponse,
  next: MedusaNextFunction
) {
  const existingQuery = (req.query ?? {}) as Record<string, unknown>

  if (
    typeof req.locale === "string" &&
    req.locale.length > 0 &&
    existingQuery.locale === undefined
  ) {
    if (!Object.prototype.hasOwnProperty.call(req, "query")) {
      Object.defineProperty(req, "query", {
        value: { ...existingQuery, locale: req.locale },
        writable: true,
        enumerable: true,
        configurable: true,
      })
    } else {
      existingQuery.locale = req.locale
    }
  }

  next()
}

// Why: Registers Medusa v2 request validation middlewares for all plugin Admin and Store routes
// so malformed payloads fail early with structured 400 errors before reaching route handlers.
// Tricky logic: Uses Express 5-compatible matchers (`:id`, `:slug`). On Store GET routes,
// `restoreStoreLocaleQuery` MUST run strictly before `validateAndTransformQuery` so both
// `?locale=` and `x-medusa-locale` are validated and exposed on `req.validatedQuery.locale`.
// TODO: Add rate-limiting or cache-header middleware for public Store endpoints if needed.
export default defineMiddlewares({
  routes: [
    {
      matcher: "/admin/legal-pages",
      method: "POST",
      middlewares: [validateAndTransformBody(CreateLegalPageSchema)],
    },
    {
      matcher: "/admin/legal-pages/:id",
      method: "POST",
      middlewares: [validateAndTransformBody(UpdateLegalPageSchema)],
    },
    {
      matcher: "/store/legal-pages",
      method: "GET",
      middlewares: [
        restoreStoreLocaleQuery,
        validateAndTransformQuery(StoreLegalPageQuerySchema, {
          isList: true,
        }),
      ],
    },
    {
      matcher: "/store/legal-pages/:slug",
      method: "GET",
      middlewares: [
        restoreStoreLocaleQuery,
        validateAndTransformQuery(StoreLegalPageQuerySchema, {
          isList: false,
        }),
      ],
    },
  ],
})
