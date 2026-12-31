import { transaction } from "@/lib/db";
import { deliver } from "@/lib/service";

export async function GET(request: Request) {
  if (
    !process.env.CRON_SECRET ||
    request.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET
  )
    return new Response(null, { status: 401 });
  await transaction(async (q) => {
    await q("DELETE FROM driver_sessions WHERE expires<now()");
    await q("DELETE FROM sessions WHERE expires<now()");
    await q("DELETE FROM login_limits WHERE reset_at<now()");
    await q("DELETE FROM shares WHERE expires<$1", [Date.now()]);
    await q(
      "DELETE FROM quotes WHERE (data->>'expires')::float8<$1 AND NOT EXISTS(SELECT 1 FROM trips WHERE quote=quotes.id)",
      [Date.now() - 86400000],
    );
  });
  await deliver();
  return Response.json({ ok: true });
}
