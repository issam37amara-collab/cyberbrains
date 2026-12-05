/**
 * Builds the membership-API endpoint from the (public, non-secret) VITE_API_BASE_URL.
 *
 *   ''                                   -> '/api/membership-applications'                 (development: the Vite proxy forwards /api)
 *   'https://cyber-brains-api.onrender.com'   -> 'https://cyber-brains-api.onrender.com/api/membership-applications'
 *   'https://cyber-brains-api.onrender.com/'  -> same (trailing slashes are removed)
 *
 * Vite inlines VITE_* variables at BUILD time: changing the value in Cloudflare Pages needs a new deployment.
 */
export const APPLICATION_PATH = '/api/membership-applications'

export function buildApplicationEndpoint(apiBase: string | undefined): string {
  const base = (apiBase ?? '').trim().replace(/\/+$/, '')
  return `${base}${APPLICATION_PATH}`
}
