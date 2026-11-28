import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE } from '@/constants/auth';

/** Pages anyone can open. Everything else (the dashboard routes) needs a session. */
const PUBLIC_PATHS = new Set(['/', '/about', '/login', '/register', '/reset-password']);
const AUTH_PATHS = new Set(['/login', '/register']);

/**
 * Optimistic routing check only (see Next.js "Proxy" docs): it looks for the session cookie to redirect
 * before rendering. Every API route still validates the session and permissions itself (src/server/auth).
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const signedIn = Boolean(request.cookies.get(SESSION_COOKIE)?.value);

  // The site root is not a landing page: send people straight to sign-in (or their dashboard).
  if (pathname === '/') {
    return NextResponse.redirect(new URL(signedIn ? '/dashboard' : '/login', request.url));
  }
  if (!signedIn && !PUBLIC_PATHS.has(pathname)) {
    const login = new URL('/login', request.url);
    login.searchParams.set('next', pathname + search);
    return NextResponse.redirect(login);
  }
  if (signedIn && AUTH_PATHS.has(pathname)) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Skip API routes, Next internals and static files in /public.
  matcher: ['/((?!api|_next/static|_next/image|images|icons|fonts|favicon.ico|robots.txt|sitemap.xml).*)'],
};
