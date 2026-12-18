import test from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)

// Why: Regression tests against the compiled `.medusa/server` plugin artifacts using Medusa's
// real `applyLocale`, `validateAndTransformQuery`, and `errorHandler` from `@medusajs/framework/http`.
// This guarantees the exact code published to npm remains compatible with Medusa v2.23+ Store routing
// where `applyLocale` deletes `req.query.locale` before plugin middlewares execute.
// Tricky logic: Medusa's `validateAndTransformQuery` reads `req.allowed`, and Medusa's `api.js` loader
// attaches `req.query` as a writable own property in Express 5; our helper mirrors that exact shape.
// TODO: Add full HTTP supertest coverage if a Medusa test server harness is introduced later.

const { applyLocale, errorHandler } = require("@medusajs/framework/http")
const middlewaresModule = require("../.medusa/server/src/api/middlewares.js")
const listRoute = require("../.medusa/server/src/api/store/legal-pages/route.js")
const retrieveRoute = require("../.medusa/server/src/api/store/legal-pages/[slug]/route.js")

const { restoreStoreLocaleQuery } = middlewaresModule
const middlewareConfig = middlewaresModule.default

function getStoreRouteMiddlewares(matcher) {
  const entry = middlewareConfig.routes.find(
    (r) => r.matcher === matcher && (r.methods?.includes("GET") || r.method === "GET")
  )
  assert.ok(entry, `Expected GET middleware entry for ${matcher}`)
  return entry.middlewares
}

function createMockRequest({
  query = {},
  headers = {},
  params = {},
  locale,
  usePrototypeQueryGetter = false,
  legalService = {},
} = {}) {
  const normalizedHeaders = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
  )

  const proto = usePrototypeQueryGetter
    ? {
        get query() {
          // Simulates Express 5's prototype getter returning a fresh object on every access
          return { ...query }
        },
      }
    : {}

  const req = Object.create(proto)
  req.params = params
  req.allowed = []
  req.headers = normalizedHeaders
  req.get = (name) => normalizedHeaders[name.toLowerCase()]
  req.scope = {
    resolve(token) {
      if (token === "legal") return legalService
      if (token === "logger") return { error() {}, warn() {}, info() {}, debug() {} }
      return undefined
    },
  }

  if (locale !== undefined) {
    req.locale = locale
  }

  if (!usePrototypeQueryGetter) {
    Object.defineProperty(req, "query", {
      value: { ...query },
      writable: true,
      enumerable: true,
      configurable: true,
    })
  }

  return req
}

function createMockResponse() {
  const res = {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code
      return this
    },
    json(payload) {
      this.body = payload
      return this
    },
    send(payload) {
      this.body = payload
      return this
    },
  }
  return res
}

async function runMiddlewareChain(middlewares, req, res) {
  const handleError = errorHandler()
  for (const mw of middlewares) {
    let nextCalled = false
    let capturedErr
    await new Promise((resolve) => {
      const next = (err) => {
        nextCalled = true
        capturedErr = err
        resolve()
      }
      Promise.resolve(mw(req, res, next)).then(() => {
        if (!nextCalled) {
          resolve()
        }
      }, (err) => {
        capturedErr = err
        resolve()
      })
    })
    if (capturedErr) {
      await handleError(capturedErr, req, res, () => {})
      return { error: capturedErr }
    }
    if (!nextCalled) {
      return { error: undefined }
    }
  }
  return { error: undefined }
}

test("restoreStoreLocaleQuery is registered before validateAndTransformQuery on both Store GET routes", () => {
  for (const matcher of ["/store/legal-pages", "/store/legal-pages/:slug"]) {
    const mws = getStoreRouteMiddlewares(matcher)
    assert.equal(mws.length, 2)
    assert.equal(mws[0], restoreStoreLocaleQuery)
  }
})

for (const locale of ["de", "ku", "ckb"]) {
  test(`preserves ?locale=${locale} after Medusa applyLocale into req.validatedQuery.locale`, async () => {
    const req = createMockRequest({ query: { locale } })
    const res = createMockResponse()
    const chain = [applyLocale, ...getStoreRouteMiddlewares("/store/legal-pages")]

    const { error } = await runMiddlewareChain(chain, req, res)
    assert.equal(error, undefined)
    assert.equal(res.statusCode, 200)
    assert.equal(req.validatedQuery.locale, locale)
  })
}

test("supports x-medusa-locale header without query parameter", async () => {
  const req = createMockRequest({ headers: { "x-medusa-locale": "ckb" } })
  const res = createMockResponse()
  const chain = [applyLocale, ...getStoreRouteMiddlewares("/store/legal-pages")]

  const { error } = await runMiddlewareChain(chain, req, res)
  assert.equal(error, undefined)
  assert.equal(res.statusCode, 200)
  assert.equal(req.validatedQuery.locale, "ckb")
})

test("gives ?locale= precedence over x-medusa-locale header", async () => {
  const req = createMockRequest({
    query: { locale: "de" },
    headers: { "x-medusa-locale": "ckb" },
  })
  const res = createMockResponse()
  const chain = [applyLocale, ...getStoreRouteMiddlewares("/store/legal-pages")]

  const { error } = await runMiddlewareChain(chain, req, res)
  assert.equal(error, undefined)
  assert.equal(req.validatedQuery.locale, "de")
})

test("keeps req.validatedQuery.locale undefined when no locale is provided", async () => {
  const req = createMockRequest()
  const res = createMockResponse()
  const chain = [applyLocale, ...getStoreRouteMiddlewares("/store/legal-pages")]

  const { error } = await runMiddlewareChain(chain, req, res)
  assert.equal(error, undefined)
  assert.equal(res.statusCode, 200)
  assert.equal(req.validatedQuery.locale, undefined)
})

test("keeps req.validatedQuery.locale undefined when req.locale is empty string", async () => {
  const req = createMockRequest({ locale: "" })
  const res = createMockResponse()
  const chain = [...getStoreRouteMiddlewares("/store/legal-pages")]

  const { error } = await runMiddlewareChain(chain, req, res)
  assert.equal(error, undefined)
  assert.equal(res.statusCode, 200)
  assert.equal(req.validatedQuery.locale, undefined)
})

for (const invalidLocale of ["INVALID!!!", "a", "   "]) {
  test(`rejects invalid query ?locale=${JSON.stringify(invalidLocale)} with HTTP 400`, async () => {
    const req = createMockRequest({ query: { locale: invalidLocale } })
    const res = createMockResponse()
    const chain = [applyLocale, ...getStoreRouteMiddlewares("/store/legal-pages")]

    await runMiddlewareChain(chain, req, res)
    assert.equal(res.statusCode, 400)
  })
}

test("rejects invalid x-medusa-locale header with HTTP 400", async () => {
  const req = createMockRequest({ headers: { "x-medusa-locale": "INVALID!!!" } })
  const res = createMockResponse()
  const chain = [applyLocale, ...getStoreRouteMiddlewares("/store/legal-pages/:slug")]

  await runMiddlewareChain(chain, req, res)
  assert.equal(res.statusCode, 400)
})

test("restores locale even when req.query is an Express 5 prototype getter", async () => {
  const req = createMockRequest({
    headers: { "x-medusa-locale": "ku" },
    usePrototypeQueryGetter: true,
  })
  const res = createMockResponse()
  const chain = [applyLocale, ...getStoreRouteMiddlewares("/store/legal-pages")]

  const { error } = await runMiddlewareChain(chain, req, res)
  assert.equal(error, undefined)
  assert.equal(req.validatedQuery.locale, "ku")
})

test("GET /store/legal-pages passes resolved locale to listPublishedPages (query, header, and fallback)", async () => {
  const calls = []
  const legalService = {
    async listPublishedPages(locale) {
      calls.push(locale)
      return [
        {
          id: "leg_1",
          slug: "impressum",
          title: "Impressum",
          locale,
          version: "1.0",
          updated_at: "2026-12-18T00:00:00.000Z",
        },
      ]
    },
  }

  // 1. Full middleware chain with ?locale=en-us (Medusa normalizes to en-US, route normalizes to en-us)
  const reqQuery = createMockRequest({ query: { locale: "en-us" }, legalService })
  const resQuery = createMockResponse()
  await runMiddlewareChain(
    [applyLocale, ...getStoreRouteMiddlewares("/store/legal-pages"), listRoute.GET],
    reqQuery,
    resQuery
  )
  assert.equal(resQuery.statusCode, 200)
  assert.equal(resQuery.body.legal_pages[0].locale, "en-us")

  // 2. Full middleware chain with x-medusa-locale header
  const reqHeader = createMockRequest({ headers: { "x-medusa-locale": "ckb" }, legalService })
  const resHeader = createMockResponse()
  await runMiddlewareChain(
    [applyLocale, ...getStoreRouteMiddlewares("/store/legal-pages"), listRoute.GET],
    reqHeader,
    resHeader
  )
  assert.equal(resHeader.statusCode, 200)
  assert.equal(resHeader.body.legal_pages[0].locale, "ckb")

  // 3. Direct handler invocation with only req.locale set (fallback path)
  const reqFallback = createMockRequest({ locale: "de", legalService })
  const resFallback = createMockResponse()
  await listRoute.GET(reqFallback, resFallback)
  assert.equal(resFallback.body.legal_pages[0].locale, "de")

  assert.deepEqual(calls, ["en-us", "ckb", "de"])
})

test("GET /store/legal-pages/:slug passes resolved locale to getBySlug (query, header, empty, and fallback)", async () => {
  const calls = []
  const legalService = {
    async getBySlug(slug, locale) {
      calls.push([slug, locale])
      return {
        id: "leg_1",
        slug,
        title: "Imprint",
        content: "# Imprint",
        locale: locale || "en",
        is_published: true,
        version: "1.0",
      }
    },
  }

  // 1. ?locale=ku
  const reqQuery = createMockRequest({
    params: { slug: "imprint" },
    query: { locale: "ku" },
    legalService,
  })
  const resQuery = createMockResponse()
  await runMiddlewareChain(
    [applyLocale, ...getStoreRouteMiddlewares("/store/legal-pages/:slug"), retrieveRoute.GET],
    reqQuery,
    resQuery
  )
  assert.equal(resQuery.statusCode, 200)

  // 2. x-medusa-locale: de
  const reqHeader = createMockRequest({
    params: { slug: "imprint" },
    headers: { "x-medusa-locale": "de" },
    legalService,
  })
  const resHeader = createMockResponse()
  await runMiddlewareChain(
    [applyLocale, ...getStoreRouteMiddlewares("/store/legal-pages/:slug"), retrieveRoute.GET],
    reqHeader,
    resHeader
  )
  assert.equal(resHeader.statusCode, 200)

  // 3. No locale -> undefined
  const reqNone = createMockRequest({
    params: { slug: "impressum" },
    legalService,
  })
  const resNone = createMockResponse()
  await runMiddlewareChain(
    [applyLocale, ...getStoreRouteMiddlewares("/store/legal-pages/:slug"), retrieveRoute.GET],
    reqNone,
    resNone
  )
  assert.equal(resNone.statusCode, 200)

  // 4. Direct handler call with only req.locale set
  const reqFallback = createMockRequest({
    params: { slug: "imprint" },
    locale: "ckb",
    legalService,
  })
  const resFallback = createMockResponse()
  await retrieveRoute.GET(reqFallback, resFallback)

  assert.deepEqual(calls, [
    ["imprint", "ku"],
    ["imprint", "de"],
    ["impressum", undefined],
    ["imprint", "ckb"],
  ])
})
