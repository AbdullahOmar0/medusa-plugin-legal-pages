import {
  defineMiddlewares,
  validateAndTransformBody,
  validateAndTransformQuery,
} from "@medusajs/framework/http"
import {
  CreateLegalPageSchema,
  StoreLegalPageQuerySchema,
  UpdateLegalPageSchema,
} from "./validators"

// Why: Registers Medusa v2 request validation middlewares for all plugin Admin and Store routes
// so malformed payloads fail early with structured 400 errors before reaching route handlers.
// Tricky logic: Uses Express 5-compatible matchers (`:id`, `:slug`) and transforms validated
// inputs onto `req.validatedBody` / `req.validatedQuery`.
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
        validateAndTransformQuery(StoreLegalPageQuerySchema, {
          isList: true,
        }),
      ],
    },
    {
      matcher: "/store/legal-pages/:slug",
      method: "GET",
      middlewares: [
        validateAndTransformQuery(StoreLegalPageQuerySchema, {
          isList: false,
        }),
      ],
    },
  ],
})
