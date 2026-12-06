import { NextRequest, NextResponse } from "next/server";

interface RequestWithGeo extends NextRequest {
  geo?: {
    city?: string;
    country?: string;
    region?: string;
    latitude?: string;
    longitude?: string;
  };
}

const COOKIE_NAME_CITY = "nza_city";
const COOKIE_NAME_COUNTRY = "nza_country";
const MAX_AGE = 60 * 60 * 24 * 3; // 3 days

export function middleware(req: RequestWithGeo) {
  const pathname = req.nextUrl.pathname;

  // Admin route protection
  if (pathname.startsWith("/admin")) {
    if (pathname !== "/admin/auth") {
      // Cheap first gate: no session cookie at all means not signed in.
      const sessionToken = req.cookies.get("better-auth.session_token")?.value ||
        req.cookies.get("__Secure-better-auth.session_token")?.value;

      if (!sessionToken) {
        return NextResponse.redirect(new URL("/admin/auth", req.url));
      }
    }

    // The real check (admin role) happens in app/admin/layout.tsx, which needs
    // to know which page is being requested. Always overwrite this header so a
    // visitor can never supply their own value.
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-admin-pathname", pathname);
    return NextResponse.next({ request: { headers: requestHeaders } });
  }
  


  // If cookie already present, proceed without changes
  const existingCityCookie = req.cookies.get(COOKIE_NAME_CITY)?.value;
  const existingCountryCookie = req.cookies.get(COOKIE_NAME_COUNTRY)?.value;
  
  if (existingCityCookie && existingCountryCookie) {
    return NextResponse.next();
  }

  // Try to read city and country from edge geo data or headers
  const geoCity = req.geo?.city;
  const geoCountry = req.geo?.country;
  const vercelCity = req.headers.get("x-vercel-ip-city");
  const vercelCountry = req.headers.get("x-vercel-ip-country");
  const cfCity = req.headers.get("cf-ipcity");
  const cfCountry = req.headers.get("cf-ipcountry");
  
  // x-vercel-ip-city arrives URL-encoded (e.g. "Los%20Angeles"). Store the
  // cookie ENCODED: spaces are not valid cookie characters, and storing a
  // decoded multi-word city makes browsers silently drop the Set-Cookie —
  // which broke geo-targeting for LA / SF / New York visitors entirely.
  // We normalize (decode → re-encode) so the value is always cookie-safe,
  // and the read side (decodeCityName in lib/event-time.ts, used by
  // getPublicEventForCity) decodes it before matching.
  const rawCity = geoCity || vercelCity || cfCity || "";
  let city = rawCity;
  try {
    city = encodeURIComponent(decodeURIComponent(rawCity));
  } catch {
    city = encodeURIComponent(rawCity);
  }
  const country = geoCountry || vercelCountry || cfCountry || "";

  const res = NextResponse.next();
  
  if (city) {
    res.cookies.set({
      name: COOKIE_NAME_CITY,
      value: city,
      maxAge: MAX_AGE,
      httpOnly: true,
      sameSite: "lax",
    });
  }
  
  if (country) {
    res.cookies.set({
      name: COOKIE_NAME_COUNTRY,
      value: country,
      maxAge: MAX_AGE,
      httpOnly: true,
      sameSite: "lax",
    });
  }

  return res;
}

export const config = {
  runtime: "edge",
  // Run on home, events, admin routes, and the temporarily redirected pages
  matcher: ["/", "/events", "/about", "/bookings", "/admin/:path*"],
};
