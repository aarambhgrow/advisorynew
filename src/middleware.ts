import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const session = request.cookies.get("ag_session")?.value;
  const { pathname } = request.nextUrl;
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", pathname);
  requestHeaders.set("x-method", request.method);
  const protectedPath = pathname.startsWith("/customer") || pathname.startsWith("/ops") || pathname.startsWith("/admin");
  if (protectedPath && !session) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/customer/:path*", "/ops/:path*", "/admin/:path*", "/api/:path*"],
};
