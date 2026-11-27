/**
 * Check of the API response shape. If the backend does not have an endpoint yet, the server (or the SPA fallback)
 * may answer 200 with index.html — such data must not be passed on as JSON.
 */
export const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)

export function unexpectedResponse(url: string, data: unknown): Error {
  const kind = typeof data === 'string' && /^\s*</.test(data) ? 'HTML page (endpoint not implemented?)' : typeof data
  return new Error(`Unexpected response from ${url}: ${kind}`)
}
