export type Point = { lat: number; lng: number };
export type Place = Point & { name: string };
export const cities = {
  Pune: [
    ["Pune Railway Station", 18.5285, 73.8744],
    ["Koregaon Park", 18.5362, 73.894],
    ["Pune Airport", 18.5793, 73.9089],
    ["Shaniwar Wada", 18.5195, 73.8553],
    ["Phoenix Marketcity", 18.5621, 73.9167],
    ["Swargate", 18.5018, 73.8636],
    ["Kalyani Nagar", 18.5464, 73.9033],
    ["Hinjawadi Phase 1", 18.589, 73.738],
  ],
  Mumbai: [
    ["Bandra Station", 19.0545, 72.8408],
    ["Bandra Kurla Complex", 19.065, 72.869],
    ["Mumbai Airport T2", 19.099, 72.874],
    ["Gateway of India", 18.922, 72.835],
    ["Dadar Station", 19.018, 72.843],
    ["Marine Drive", 18.944, 72.823],
    ["Andheri Station", 19.119, 72.846],
  ],
} as const;
export type City = keyof typeof cities;
export const places = (city: City) =>
  cities[city].map(([name, lat, lng]) => ({ name, lat, lng }) as Place);
export const distance = (a: Point, b: Point) => {
  const r = Math.PI / 180;
  return (
    12742000 *
    Math.asin(
      Math.sqrt(
        Math.sin(((a.lat - b.lat) * r) / 2) ** 2 +
          Math.cos(a.lat * r) *
            Math.cos(b.lat * r) *
            Math.sin(((a.lng - b.lng) * r) / 2) ** 2,
      ),
    )
  );
};
export type Mode = "AC" | "NON_AC";
export const fare = (meters: number, mode: Mode) => {
  const base = mode === "AC" ? 55 : 42,
    rate = mode === "AC" ? 17 : 14,
    travel = Math.round((rate * meters) / 1000),
    waiting = 0,
    tax = Math.round((base + travel + waiting) * 0.05);
  return {
    base,
    rate,
    travel,
    waiting,
    tax,
    total: base + travel + waiting + tax,
  };
};
export type Quote = {
  id: string;
  city: City;
  pickup: Place;
  dropoff: Place;
  meters: number;
  seconds: number;
  path: number[][];
  estimated: boolean;
  expires: number;
  AC: ReturnType<typeof fare>;
  NON_AC: ReturnType<typeof fare>;
};
export type Driver = Point & {
  id: string;
  name: string;
  vehicle: string;
  car: string;
};
export type Ride = {
  id: string;
  state: string;
  driver: Driver | null;
  quote: Quote;
  mode: Mode;
  otp: string;
  start: number | null;
  free: boolean;
  remaining: number;
  ac: boolean | null;
  tip: number | null;
  incidents: {
    at: number;
    point: Point | null;
    driver: string;
    vehicle: string;
    mode: Mode;
  }[];
  points: Point[];
  ticket: boolean;
  fee: number;
};
export const ended = ["COMPLETED", "CANCELLED_FREE", "CANCELLED_PAID"];
export const money = (n: number) => "₹" + n.toLocaleString("en-IN");
