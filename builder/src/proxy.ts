import { NextResponse, type NextRequest } from "next/server";

/**
 * Fast redirect to sign-in when there is no session cookie at all.
 * This is only a convenience: the real check (valid, unexpired session + role)
 * happens in the (app) layout and in every API route.
 */
export function proxy(request: NextRequest) {
  if (!request.cookies.has("xd_session")) {
    const url = new URL("/sign-in", request.url);
    url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/projects/:path*", "/credits/:path*", "/admin/:path*"],
};
