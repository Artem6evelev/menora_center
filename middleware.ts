// middleware.ts
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import {
  NextResponse,
  type NextRequest,
  type NextFetchEvent,
} from "next/server";

// Защищаем кабинеты админа и пользователя
const isProtectedRoute = createRouteMatcher(["/admin(.*)", "/dashboard(.*)"]);

const websiteMiddleware = clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) await auth.protect();
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-menora-path", req.nextUrl.pathname);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  if (
    isProtectedRoute(req) ||
    req.nextUrl.pathname === "/register" ||
    req.nextUrl.pathname.startsWith("/auth/")
  ) {
    response.headers.set(
      "Cache-Control",
      "private, no-store, max-age=0, must-revalidate",
    );
  }
  return response;
});

export default function middleware(
  request: NextRequest,
  event: NextFetchEvent,
) {
  const path = request.nextUrl.pathname;
  // Never let the shared optimizer cache an authenticated draft or an unpublished cover.
  if (path === "/_next/image") {
    const source = request.nextUrl.searchParams.get("url");
    if (source) {
      try {
        const decoded = decodeURIComponent(new URL(source, request.url).pathname);
        if (decoded.startsWith("/api/lessons/covers/")) {
          return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
        }
      } catch {
        return new NextResponse(null, { status: 400 });
      }
    }
    return NextResponse.next();
  }
  if (path === "/kids" && request.nextUrl.searchParams.has("lang")) {
    const url = request.nextUrl.clone();
    url.searchParams.delete("lang");
    return NextResponse.redirect(url);
  }
  if (
    path === "/miniapp" ||
    path.startsWith("/miniapp/") ||
    path.startsWith("/api/telegram/miniapp/") ||
    path === "/api/telegram/webhook" ||
    path === "/api/internal/telegram/broadcast-worker" ||
    path === "/api/telegram/remind" ||
    (request.method === "GET" && ["/api/community/cities", "/zmanim", "/api/zmanim"].includes(path))
  ) {
    const response = NextResponse.next();
    response.headers.set("Cache-Control", "no-store");
    return response;
  }
  return websiteMiddleware(request, event);
}

export const config = {
  // Защищаем все роуты, кроме статики и вебхуков бота
  matcher: ["/_next/image", "/((?!.*\\..*|_next|api/bot).*)", "/", "/(api|trpc)(.*)"],
};
