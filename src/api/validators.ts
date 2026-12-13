import { z } from "@medusajs/framework/zod"

// Why: Central Zod validation schemas using Medusa v2's bundled `@medusajs/framework/zod`
// so API payloads and query parameters are validated consistently by Medusa middlewares.
// Tricky logic: `slug` is optional on creation because it can be derived from `title`;
// `locale` allows standard ISO-639 codes and BCP-47 region tags (e.g. 'de', 'ckb', 'en-US').
// TODO: Add stricter ISO/BCP-47 locale validation if store locales become centrally configured.

const localeSchema = z
  .string()
  .trim()
  .min(2, "Locale must be at least 2 characters")
  .max(16, "Locale must be at most 16 characters")
  .regex(/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/, "Invalid locale format")

export const CreateLegalPageSchema = z.object({
  title: z.string().trim().min(1, "Field 'title' is required"),
  slug: z.string().trim().optional(),
  content: z.string().default(""),
  locale: localeSchema.default("en"),
  is_published: z.boolean().default(true),
  version: z.string().trim().min(1).max(32).default("1.0"),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
})

export type CreateLegalPageInput = z.infer<typeof CreateLegalPageSchema>

export const UpdateLegalPageSchema = z.object({
  title: z.string().trim().min(1, "Field 'title' cannot be empty").optional(),
  slug: z.string().trim().min(1, "Field 'slug' cannot be empty").optional(),
  content: z.string().optional(),
  locale: localeSchema.optional(),
  is_published: z.boolean().optional(),
  version: z.string().trim().min(1).max(32).optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
})

export type UpdateLegalPageInput = z.infer<typeof UpdateLegalPageSchema>

export const StoreLegalPageQuerySchema = z.object({
  locale: localeSchema.optional(),
})

export type StoreLegalPageQuery = z.infer<typeof StoreLegalPageQuerySchema>
