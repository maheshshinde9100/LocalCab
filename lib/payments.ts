import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { transaction, demo } from "./db";
import { Problem } from "./service";
export function paymentMode() {
  const id = process.env.RAZORPAY_KEY_ID;
  if (!id || !process.env.RAZORPAY_KEY_SECRET) return null;
  return id.startsWith("rzp_test_")
    ? process.env.VERCEL_ENV === "production"
      ? null
      : "test"
    : !demo && id.startsWith("rzp_live_")
      ? "live"
      : null;
}
async function gateway(path: string, data?: object) {
  const auth = Buffer.from(
    process.env.RAZORPAY_KEY_ID + ":" + process.env.RAZORPAY_KEY_SECRET,
  ).toString("base64");
  const res = await fetch("https://api.razorpay.com/v1/" + path, {
    method: data ? "POST" : "GET",
    headers: {
      Authorization: "Basic " + auth,
      "Content-Type": "application/json",
    },
    body: data ? JSON.stringify(data) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok)
    throw new Problem(
      "Razorpay is unavailable. Check your payment status before retrying.",
    );
  return res.json();
}
export async function payment(rider: string, body: Record<string, unknown>) {
  if (!paymentMode()) throw new Problem("Online checkout unavailable");
  const id = z.string().uuid().parse(body.id);
  return transaction(async (q) => {
    const [t] = await q(
      "SELECT t.*,q.data FROM trips t JOIN quotes q ON t.quote=q.id WHERE t.id=$1 AND t.rider=$2 AND t.payment='razorpay' AND t.state IN ('COMPLETED','CANCELLED_PAID') FOR UPDATE OF t",
      [id, rider],
    );
    if (!t) throw new Problem("Payment unavailable for this ride");
    if (t.paid) return { paid: true };
    const amount =
      (t.state === "COMPLETED" ? t.data[t.mode].total : t.fee) * 100;
    const currency = "INR";
    const valid = (p: any) =>
      p &&
      p.order_id === t.order_id &&
      p.currency === currency &&
      p.amount === amount &&
      p.status === "captured" &&
      p.captured === true;
    let captured;
    if (body.op === "confirmPayment") {
      const pid = z
        .string()
        .regex(/^pay_[a-zA-Z0-9]+$/)
        .parse(body.razorpay_payment_id);
      const signature = z
        .string()
        .regex(/^[a-f0-9]{64}$/i)
        .parse(body.razorpay_signature);
      const expected = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
        .update(t.order_id + "|" + pid)
        .digest();
      if (
        !t.order_id ||
        body.razorpay_order_id !== t.order_id ||
        !timingSafeEqual(expected, Buffer.from(signature, "hex"))
      )
        throw new Problem("Payment verification failed");
      const p = await gateway("payments/" + pid);
      if (!valid(p) || p.id !== pid)
        throw new Problem("Payment not captured yet. Check status shortly.");
      captured = p;
    } else if (t.order_id) {
      const result = await gateway("orders/" + t.order_id + "/payments");
      captured = result.items.find(valid);
      if (
        !captured &&
        result.items.some((p: any) =>
          ["authorized", "captured", "refunded"].includes(p.status),
        )
      )
        throw new Problem("Payment requires reconciliation. Do not pay again.");
    } else {
      const order = await gateway("orders", { amount, currency, receipt: id });
      if (
        order.amount !== amount ||
        order.currency !== currency ||
        !/^order_[a-zA-Z0-9]+$/.test(order.id)
      )
        throw new Problem("Order validation failed");
      t.order_id = order.id;
      await q("UPDATE trips SET order_id=$1 WHERE id=$2", [order.id, id]);
    }
    if (captured) {
      await q("UPDATE trips SET paid=true,payment_id=$1 WHERE id=$2", [
        captured.id,
        id,
      ]);
      return { paid: true };
    }
    return {
      key: process.env.RAZORPAY_KEY_ID,
      order_id: t.order_id,
      amount,
      currency,
    };
  });
}
