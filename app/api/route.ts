import { NextRequest, NextResponse, after } from "next/server";
import { randomBytes } from "node:crypto";
import { ZodError } from "zod";
import { deliver, service, Problem } from "@/lib/service";
import { demo } from "@/lib/db";
const options = {
  httpOnly: true,
  sameSite: "strict",
  path: "/",
  maxAge: 86400 * 90,
} as const;
function allowed(req: NextRequest) {
  return (
    !demo ||
    ["localhost", "127.0.0.1", "[::1]"].includes(req.nextUrl.hostname) ||
    process.env.DEMO_MODE === "true"
  );
}
export async function POST(req: NextRequest) {
  if (
    !allowed(req) ||
    req.headers.get("origin")?.split("//")[1] !== req.headers.get("host") ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  const rider = req.cookies.get("lc")?.value || randomBytes(32).toString("hex");
  try {
    const body = await req.json();
    const key =
      body?.op === "inbox" && typeof body.key === "string"
        ? body.key
        : req.cookies.get("driver")?.value || "";
    const data =
      body?.op === "init" ? { demo } : await service(rider, key, body);
    if (body?.op === "help")
      after(() => deliver().catch(() => console.error("Alert pending")));
    const res = NextResponse.json(
      { data },
      { status: data?.error ? 400 : 200 },
    );
    res.cookies.set("lc", rider, {
      ...options,
      secure: req.nextUrl.protocol === "https:",
    });
    if (body.op === "inbox" && body.key !== undefined)
      res.cookies.set("driver", key, {
        ...options,
        secure: req.nextUrl.protocol === "https:",
      });
    return res;
  } catch (e) {
    const msg =
      e instanceof Problem
        ? e.message
        : e instanceof SyntaxError || e instanceof ZodError
          ? "Invalid request"
          : "Service unavailable. Please retry.";
    if (msg.startsWith("Service"))
      console.error(e instanceof Error ? e.message : "Database error");
    return NextResponse.json(
      { error: msg },
      { status: msg.startsWith("Service") ? 503 : 400 },
    );
  }
}
export async function GET(req: NextRequest) {
  if (!allowed(req)) return new Response(null, { status: 403 });
  const rider = req.cookies.get("lc")?.value || "";
  const { searchParams: p } = req.nextUrl;
  const input = p.has("token")
    ? { op: "track", token: p.get("token") }
    : { op: "read", id: p.get("id") };
  let stop = false;
  const stream = new ReadableStream({
    async start(controller) {
      const send = (v: unknown) =>
        controller.enqueue(
          new TextEncoder().encode("data: " + JSON.stringify(v) + "\n\n"),
        );
      try {
        while (!stop && !req.signal.aborted) {
          const data = await service(rider, "", input);
          if (stop || req.signal.aborted) break;
          send(data);
          if (
            ["COMPLETED", "CANCELLED_FREE", "CANCELLED_PAID"].includes(
              data.state,
            )
          )
            break;
          await new Promise((r) => setTimeout(r, 1800));
        }
      } catch (e) {
        if (!stop && !req.signal.aborted && e instanceof Problem)
          send({ error: e.message });
      } finally {
        if (!stop) controller.close();
      }
    },
    cancel() {
      stop = true;
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
