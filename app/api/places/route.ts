import { NextRequest, NextResponse } from "next/server";
import {
  cityNames,
  places,
  distance,
  type City,
  type Place,
} from "@/lib/model";
export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get("q")?.trim();
  const city = req.nextUrl.searchParams.get("city") as City;
  if (
    !query ||
    query.length < 3 ||
    query.length > 90 ||
    !cityNames.includes(city)
  )
    return NextResponse.json([], { status: 400 });
  const center = places(city)[0];
  const params = new URLSearchParams({
    q: query + ", " + city + ", India",
    limit: "8",
    lat: String(center.lat),
    lon: String(center.lng),
    lang: "en",
  });
  try {
    const result = await fetch("https://photon.komoot.io/api/?" + params, {
      signal: AbortSignal.timeout(5000),
      headers: { "User-Agent": "LocalCab/1.0" },
      cache: "no-store",
    });
    if (!result.ok) throw new Error();
    const data = await result.json();
    const options: Place[] = [];
    for (const { properties, geometry } of data.features) {
      const [lng, lat] = geometry.coordinates;
      const name = [
        ...new Set([
          properties.name,
          properties.street,
          properties.district,
          properties.city,
        ]),
      ]
        .filter(Boolean)
        .join(", ")
        .slice(0, 120);
      if (
        name &&
        distance(center, { lat, lng }) < 50000 &&
        !options.some((p) => p.name === name)
      )
        options.push({ name, lat, lng });
    }
    return NextResponse.json(options);
  } catch {
    return NextResponse.json([], { status: 503 });
  }
}
