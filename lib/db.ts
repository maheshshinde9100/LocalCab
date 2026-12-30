import { Pool } from "pg";
import { schema } from "./schema";
import { places, type City } from "./model";
export const demo =
  !process.env.DATABASE_URL || process.env.DEMO_MODE === "true";
type Query = (sql: string, params?: unknown[]) => Promise<any[]>;
type Transaction = <T>(fn: (q: Query) => Promise<T>) => Promise<T>;
async function connect(): Promise<Transaction> {
  let tx: Transaction;
  if (process.env.DATABASE_URL) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    tx = async (fn) => {
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        const data = await fn(async (s, p) => (await c.query(s, p)).rows);
        await c.query("COMMIT");
        return data;
      } catch (e) {
        await c.query("ROLLBACK");
        throw e;
      } finally {
        c.release();
      }
    };
    await pool.query(schema);
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const db = new PGlite(process.env.LOCAL_DB || "./.data");
    await db.exec(schema);
    tx = (fn) =>
      db.transaction((t) => fn(async (s, p) => (await t.query(s, p)).rows));
  }
  if (demo)
    await tx(async (q) => {
      for (const city of ["Pune", "Mumbai"] as City[]) {
        const p = places(city)[0];
        for (const [i, name] of [
          "Amit Patil",
          "Sameer Kale",
          "Ravi Shinde",
        ].entries()) {
          await q(
            "INSERT INTO drivers(id,name,vehicle,car,city,lat,lng,modes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::text[]) ON CONFLICT DO NOTHING",
            [
              city + i,
              name,
              (city === "Pune" ? "MH 12" : "MH 02") + " KV 318" + i,
              ["Swift Dzire", "Hyundai Aura", "Toyota Etios"][i],
              city,
              p.lat + 0.002 * (i + 1),
              p.lng - 0.002,
              "{AC,NON_AC}",
            ],
          );
        }
      }
    });
  return tx;
}
const globalDb = globalThis as typeof globalThis & {
  cabDb?: Promise<Transaction>;
};
export async function transaction<T>(fn: (q: Query) => Promise<T>) {
  const tx = await (globalDb.cabDb ??= connect());
  return tx(fn);
}
export type { Query };
