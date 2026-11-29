export const SESSION_COOKIE = 'iiq_session';
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

/**
 * State-changing requests must carry this header. Browsers only let a page
 * send custom headers cross-origin after a CORS preflight, which our origin
 * allowlist rejects, so a forged cross-site request cannot include it.
 */
export const CSRF_HEADER = 'x-requested-with';
export const CSRF_VALUE = 'IncidentIQ';
