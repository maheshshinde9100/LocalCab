import { NextRequest, NextResponse } from "next/server";
import { finishGoogle, googleSettings } from "@/lib/google";
import { identify, logout } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const settings = googleSettings();
  if (!settings || req.headers.get("host") !== new URL(settings.origin).host)
    return new Response("Google sign-in is unavailable on this domain.", {
      status: 503,
    });
  let res;
  try {
    const session = req.cookies.get("session")?.value || "";
    const current = await identify(session);
    const { target, token } = await finishGoogle(
      settings,
      req.cookies.get("google_flow")?.value || "",
      req.nextUrl.searchParams,
      current?.id,
    );
    if (current) await logout(session);
    res = NextResponse.redirect(settings.origin + target);
    res.cookies.set("session", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: settings.origin.startsWith("https:"),
      path: "/",
      maxAge: 2592000,
    });
  } catch (e) {
    const error =
      e instanceof Error && e.message === "Use password"
        ? "password"
        : "failed";
    res = NextResponse.redirect(settings.origin + "/?login&google=" + error);
  }
  res.headers.set("Cache-Control", "no-store");
  res.cookies.set("google_flow", "", { path: "/api/auth/google", maxAge: 0 });
  return res;
}
