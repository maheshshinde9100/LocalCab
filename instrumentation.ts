export async function register() {
  if (
    !process.env.VERCEL &&
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.OPS_WEBHOOK_URL
  ) {
    const { deliver } = await import("./lib/service");
    setInterval(
      () => deliver().catch(() => console.error("Ops alert delivery failed")),
      30000,
    ).unref();
  }
}
