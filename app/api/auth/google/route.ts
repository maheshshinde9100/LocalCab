import { NextRequest, NextResponse } from "next/server";
import { beginGoogle, googleSettings } from "@/lib/google";
import { identify } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const settings = googleSettings();
  if (!settings || req.headers.get("host") !== new URL(settings.origin).host)
    return new Response("Google sign-in is unavailable on this domain.", {
      status: 503,
    });
  const params = req.nextUrl.searchParams;
  const link = params.has("link")
    ? await identify(req.cookies.get("session")?.value || "")
    : null;
  if (params.has("link") && !link)
    return NextResponse.redirect(settings.origin + "/?login");
  const flow = await beginGoogle(settings, params.get("next") || "/", link?.id);
  const res = NextResponse.redirect(flow.url);
  res.headers.set("Cache-Control", "no-store");
  res.cookies.set("google_flow", flow.cookie, {
    httpOnly: true,
    sameSite: "lax",
    secure: settings.origin.startsWith("https:"),
    path: "/api/auth/google",
    maxAge: 600,
  });
  return res;
}
