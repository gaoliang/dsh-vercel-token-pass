/**
 * Host half of @local/vercel-token-pass.
 *
 * Reads the Vercel AI Gateway credits endpoint with the same credential the
 * pi-ai route uses, and serves one owner-only JSON route for the Client
 * widget. The API key stays on the Host; the browser only receives the
 * normalized allowance, reset times, and credit balance.
 */

export const inject = ['webServer']

const STATUS_PATH = '/vercel-token-pass/status'
const CREDITS_URL = 'https://ai-gateway.vercel.sh/v1/credits'
const DEFAULT_CREDENTIAL_REF = 'VERCEL_AI_GATEWAY_API_KEY'
const CACHE_TTL_MS = 15_000
const REQUEST_TIMEOUT_MS = 15_000

class QuotaError extends Error {
  /**
   * @param {string} code - stable failure code for the Client.
   * @param {string} message - safe, actionable failure text.
   * @param {number} httpStatus - status returned by this plugin's route.
   */
  constructor(code, message, httpStatus) {
    super(message)
    this.name = 'QuotaError'
    this.code = code
    this.httpStatus = httpStatus
  }
}

/**
 * @param {unknown} value - wire value from the credits endpoint.
 * @returns {number | null} finite amount, or null when the field is unreadable.
 */
function readAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string' || value.trim() === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

/**
 * @param {unknown} value - ISO timestamp from the credits endpoint.
 * @returns {string | null} the timestamp, or null when absent.
 */
function readTimestamp(value) {
  return typeof value === 'string' && value.trim() !== '' ? value : null
}

/**
 * Project the upstream response onto the small shape the Client renders.
 * Amounts stay optional because older replies omit granted or window fields.
 * @param {unknown} body - decoded JSON from /v1/credits.
 * @returns {{
 *   balance: number | null,
 *   totalUsed: number | null,
 *   tokenPass: null | {
 *     granted: number | null,
 *     remaining: number | null,
 *     resetsAt: string | null,
 *     window: null | {
 *       limit: number | null,
 *       used: number | null,
 *       startedAt: string | null,
 *       resetsAt: string | null,
 *     },
 *   },
 * }} normalized credits.
 */
function normalizeCredits(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('AI Gateway returned an unrecognized credits response.')
  }
  const rawPass = body.token_pass
  let tokenPass = null
  if (rawPass !== null && rawPass !== undefined) {
    if (typeof rawPass !== 'object' || Array.isArray(rawPass)) {
      throw new Error('AI Gateway returned an unrecognized Token Pass object.')
    }
    const rawWindow = rawPass.window
    let window = null
    if (rawWindow !== null && rawWindow !== undefined) {
      if (typeof rawWindow !== 'object' || Array.isArray(rawWindow)) {
        throw new Error('AI Gateway returned an unrecognized Token Pass window.')
      }
      window = {
        limit: readAmount(rawWindow.limit),
        used: readAmount(rawWindow.used),
        startedAt: readTimestamp(rawWindow.started_at),
        resetsAt: readTimestamp(rawWindow.resets_at),
      }
    }
    tokenPass = {
      granted: readAmount(rawPass.granted),
      remaining: readAmount(rawPass.remaining),
      resetsAt: readTimestamp(rawPass.resets_at),
      window,
    }
  }
  return {
    balance: readAmount(body.balance),
    totalUsed: readAmount(body.total_used),
    tokenPass,
  }
}

/**
 * Resolve the configured credential through the same authoritative seam the
 * provider uses, falling back to the process environment only when no
 * credential service is mounted.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host context.
 * @param {string} refName - credential reference name.
 * @returns {Promise<string | undefined>} the usable key, if any.
 */
async function resolveApiKey(ctx, refName) {
  const credentials = ctx.get('credentials')
  if (credentials !== undefined) {
    const hit = await credentials.resolve(refName)
    const value = hit !== undefined && typeof hit.value === 'string' ? hit.value.trim() : ''
    return value === '' ? undefined : value
  }
  const value = process.env[refName]
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

/**
 * Obtain the upstream credits with one bounded request and actionable errors.
 * @param {string} apiKey - AI Gateway API key or OIDC token.
 * @returns {Promise<ReturnType<typeof normalizeCredits>>} normalized credits.
 */
async function readCredits(apiKey) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    let response
    try {
      response = await fetch(CREDITS_URL, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
      })
    } catch (error) {
      if (error !== null && typeof error === 'object' && error.name === 'AbortError') {
        throw new QuotaError('timeout', 'AI Gateway did not answer within 15 seconds.', 504)
      }
      throw new QuotaError('network', 'Could not reach AI Gateway.', 502)
    }
    let body = null
    try {
      body = await response.json()
    } catch {
      body = null
    }
    if (!response.ok) {
      const detail = body !== null && typeof body === 'object' && body.error !== null
        && typeof body.error === 'object' && typeof body.error.message === 'string'
        ? body.error.message.slice(0, 200)
        : ''
      if (response.status === 401) {
        throw new QuotaError('unauthorized', 'AI Gateway rejected the credential (401). Check the configured credential value.', 502)
      }
      if (response.status === 403) {
        throw new QuotaError('forbidden', `AI Gateway refused the request (403)${detail === '' ? '.' : `: ${detail}`}`, 502)
      }
      if (response.status === 429) {
        throw new QuotaError('rate-limited', 'AI Gateway rate limited the request (429). Try again shortly.', 502)
      }
      throw new QuotaError('upstream', `AI Gateway returned HTTP ${response.status}${detail === '' ? '.' : `: ${detail}`}`, 502)
    }
    if (body === null) {
      throw new QuotaError('invalid-response', 'AI Gateway returned a response that was not JSON.', 502)
    }
    try {
      return normalizeCredits(body)
    } catch (error) {
      throw new QuotaError(
        'invalid-response',
        error instanceof Error ? error.message : 'AI Gateway returned an unrecognized credits response.',
        502,
      )
    }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * @param {import('node:http').ServerResponse} res - route response.
 * @param {number} status - HTTP status.
 * @param {unknown} payload - JSON body.
 */
function sendJson(res, status, payload) {
  if (res.writableEnded) return
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host context.
 * @param {Record<string, unknown>} [rawConfig] - this row's config.
 */
export function apply(ctx, rawConfig = {}) {
  const configured = rawConfig !== null && typeof rawConfig === 'object' ? rawConfig.apiKeyEnv : undefined
  const credentialRef = typeof configured === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(configured)
    ? configured
    : DEFAULT_CREDENTIAL_REF

  let cache = null
  let inflight = null

  /**
   * @param {boolean} fresh - bypass the short Host cache.
   * @returns {Promise<{ httpStatus: number, payload: Record<string, unknown> }>} one status result.
   */
  function getStatus(fresh) {
    if (!fresh && cache !== null && Date.now() - cache.at < CACHE_TTL_MS) return Promise.resolve(cache.result)
    if (inflight !== null) return inflight
    inflight = (async () => {
      try {
        const apiKey = await resolveApiKey(ctx, credentialRef)
        if (apiKey === undefined) {
          return {
            httpStatus: 503,
            payload: {
              ok: false,
              error: {
                code: 'missing-credential',
                message: `No ${credentialRef} credential is configured.`,
                credentialRef,
              },
            },
          }
        }
        const data = await readCredits(apiKey)
        const result = {
          httpStatus: 200,
          payload: { ok: true, data, fetchedAt: Date.now() },
        }
        cache = { at: Date.now(), result }
        return result
      } catch (error) {
        const known = error instanceof QuotaError
        if (!known) {
          const logger = ctx.logger
          if (logger !== undefined && typeof logger.warn === 'function') {
            logger.warn(`vercel-token-pass: ${error instanceof Error ? error.message : String(error)}`)
          }
        }
        return {
          httpStatus: known ? error.httpStatus : 502,
          payload: {
            ok: false,
            error: {
              code: known ? error.code : 'unknown',
              message: error instanceof Error ? error.message : 'Could not read Token Pass usage.',
            },
          },
        }
      } finally {
        inflight = null
      }
    })()
    return inflight
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: STATUS_PATH,
    auth: 'required',
    handler: async (req, res, peer) => {
      if (peer?.principal?.kind !== 'owner') {
        sendJson(res, 403, {
          ok: false,
          error: { code: 'owner-required', message: 'Owner access is required.' },
        })
        return
      }
      if (req.method !== 'GET') {
        res.setHeader('allow', 'GET')
        sendJson(res, 405, {
          ok: false,
          error: { code: 'method-not-allowed', message: 'Use GET for Token Pass status.' },
        })
        return
      }
      let fresh = false
      try {
        const url = new URL(String(req.url ?? '/'), 'http://dsh.local')
        fresh = url.searchParams.get('refresh') === '1'
      } catch {
        // A malformed URL only loses the cache bypass.
      }
      const result = await getStatus(fresh)
      sendJson(res, result.httpStatus, result.payload)
    },
  }), `vercel-token-pass: GET ${STATUS_PATH}`)
}
