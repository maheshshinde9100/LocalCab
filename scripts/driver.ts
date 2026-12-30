import { cityNames } from "../lib/model";
import { randomBytes, createHash } from "node:crypto";
import { z } from "zod";
import { transaction, demo } from "../lib/db";
async function provision() {
  if (demo) throw new Error("Set DATABASE_URL and disable demo mode first");
  const [name, vehicle, car, city, modes] = z
    .tuple([
      z.string().min(2),
      z.string().min(4),
      z.string().min(2),
      z.enum(cityNames),
      z.enum(["AC", "NON_AC", "AC,NON_AC", "AUTO", "BIKE"]),
    ])
    .parse(process.argv.slice(2));
  const key = randomBytes(32).toString("hex");
  await transaction((q) =>
    q(
      "INSERT INTO drivers(id,name,vehicle,car,city,lat,lng,modes,secret) VALUES ($1,$2,$3,$4,$5,0,0,$6::text[],$7)",
      [
        crypto.randomUUID(),
        name,
        vehicle,
        car,
        city,
        "{" + modes + "}",
        createHash("sha256").update(key).digest("hex"),
      ],
    ),
  );
  console.log("Save this driver key now. It will only be shown once.", key);
}
provision()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
