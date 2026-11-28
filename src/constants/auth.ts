/** Name of the HttpOnly session cookie. src/proxy.ts checks for it; src/server/auth/session.ts issues it. */
export const SESSION_COOKIE = 'nevon_session';
/** A session ends after this long without activity… */
export const SESSION_IDLE_HOURS = 12;
/** …and after this long regardless of activity. */
export const SESSION_MAX_DAYS = 7;

export const MIN_PASSWORD_LENGTH = 10;
