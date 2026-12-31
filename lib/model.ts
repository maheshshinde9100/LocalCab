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
  Nashik: [
    ["Nashik centre", 19.9975, 73.7898],
    ["Nashik Road Station", 19.9485, 73.8414],
  ],
  Thane: [
    ["Thane centre", 19.2183, 72.9781],
    ["Thane Station", 19.186, 72.975],
  ],
  Nagpur: [
    ["Nagpur centre", 21.1458, 79.0882],
    ["Nagpur Airport", 21.092, 79.05],
  ],
  "Navi Mumbai": [
    ["Navi Mumbai centre", 19.033, 73.0297],
    ["Vashi Station", 19.064, 72.998],
  ],
  "Pimpri-Chinchwad": [
    ["Pimpri-Chinchwad centre", 18.6298, 73.7997],
    ["Nigdi", 18.653, 73.769],
  ],
  "Chhatrapati Sambhajinagar": [
    ["Chhatrapati Sambhajinagar centre", 19.8762, 75.3433],
    ["Aurangabad Airport", 19.862, 75.398],
  ],
  Kolhapur: [
    ["Kolhapur centre", 16.705, 74.2433],
    ["Rankala Lake", 16.69, 74.211],
  ],
  Solapur: [
    ["Solapur centre", 17.6599, 75.9064],
    ["Solapur Station", 17.664, 75.893],
  ],
  Amravati: [
    ["Amravati centre", 20.9374, 77.7796],
    ["Badnera", 20.854, 77.73],
  ],
  "Kalyan-Dombivli": [
    ["Kalyan-Dombivli centre", 19.24, 73.13],
    ["Dombivli Station", 19.218, 73.086],
  ],
  "Vasai-Virar": [
    ["Vasai-Virar centre", 19.382, 72.832],
    ["Virar Station", 19.455, 72.812],
  ],
  "Mira-Bhayandar": [
    ["Mira-Bhayandar centre", 19.295, 72.854],
    ["Bhayandar Station", 19.31, 72.852],
  ],
  Bhiwandi: [
    ["Bhiwandi centre", 19.281, 73.048],
    ["Bhiwandi Road Station", 19.268, 73.031],
  ],
  Ulhasnagar: [
    ["Ulhasnagar centre", 19.221, 73.164],
    ["Shahad Station", 19.244, 73.159],
  ],
  Panvel: [
    ["Panvel centre", 18.989, 73.117],
    ["Khandeshwar Station", 19.007, 73.095],
  ],
  Malegaon: [
    ["Malegaon centre", 20.5579, 74.5089],
    ["Camp Road", 20.563, 74.49],
  ],
  Dhule: [
    ["Dhule centre", 20.9042, 74.7749],
    ["Deopur", 20.919, 74.78],
  ],
  Jalgaon: [
    ["Jalgaon centre", 21.0077, 75.5626],
    ["Jalgaon Station", 21.019, 75.563],
  ],
  Ahilyanagar: [
    ["Ahilyanagar centre", 19.0948, 74.748],
    ["Ahmednagar Station", 19.074, 74.722],
  ],
  Akola: [
    ["Akola centre", 20.7, 77.008],
    ["Akola Junction", 20.722, 77.005],
  ],
  Nanded: [
    ["Nanded centre", 19.138, 77.321],
    ["Hazur Sahib", 19.153, 77.323],
  ],
  Latur: [
    ["Latur centre", 18.4088, 76.56],
    ["Latur Station", 18.427, 76.533],
  ],
  Jalna: [
    ["Jalna centre", 19.842, 75.883],
    ["Jalna Station", 19.829, 75.898],
  ],
  Parbhani: [
    ["Parbhani centre", 19.261, 76.776],
    ["Parbhani Junction", 19.253, 76.774],
  ],
  Chandrapur: [
    ["Chandrapur centre", 19.9615, 79.296],
    ["Chandrapur Station", 19.959, 79.28],
  ],
  Sangli: [
    ["Sangli centre", 16.852, 74.581],
    ["Miraj Junction", 16.82, 74.638],
  ],
  Ichalkaranji: [
    ["Ichalkaranji centre", 16.691, 74.461],
    ["Hatkanangale Station", 16.746, 74.434],
  ],
  Satara: [
    ["Satara centre", 17.68, 74.018],
    ["Satara Station", 17.687, 74.062],
  ],
  Ratnagiri: [
    ["Ratnagiri centre", 16.99, 73.312],
    ["Ratnagiri Station", 16.99, 73.358],
  ],
  Palghar: [
    ["Palghar centre", 19.696, 72.766],
    ["Shirgaon", 19.699, 72.718],
  ],
  Wardha: [
    ["Wardha centre", 20.745, 78.602],
    ["Sevagram", 20.736, 78.663],
  ],
  Gondia: [
    ["Gondia centre", 21.46, 80.192],
    ["Gondia Junction", 21.455, 80.196],
  ],
  Beed: [
    ["Beed centre", 18.99, 75.76],
    ["Beed Bus Stand", 18.987, 75.751],
  ],
  Dharashiv: [
    ["Dharashiv centre", 18.186, 76.041],
    ["Osmanabad Station", 18.224, 76.038],
  ],
  Yavatmal: [
    ["Yavatmal centre", 20.389, 78.13],
    ["Dhamangaon Road", 20.4, 78.137],
  ],
  Bhandara: [
    ["Bhandara centre", 21.17, 79.65],
    ["Bhandara Road Station", 21.238, 79.655],
  ],
  Washim: [
    ["Washim centre", 20.111, 77.133],
    ["Washim Station", 20.105, 77.15],
  ],
  Buldhana: [
    ["Buldhana centre", 20.529, 76.184],
    ["Chikhli", 20.35, 76.26],
  ],
  Hingoli: [
    ["Hingoli centre", 19.718, 77.154],
    ["Hingoli Station", 19.724, 77.145],
  ],
  Gadchiroli: [
    ["Gadchiroli centre", 20.18, 80.0],
    ["Chamorshi Road", 20.166, 79.997],
  ],
  Nandurbar: [
    ["Nandurbar centre", 21.366, 74.24],
    ["Nandurbar Station", 21.37, 74.249],
  ],
  Alibag: [
    ["Alibag centre", 18.642, 72.872],
    ["Varsoli Beach", 18.656, 72.868],
  ],
  Oros: [
    ["Oros centre", 16.119, 73.712],
    ["Kudal", 16.012, 73.688],
  ],
  Baramati: [
    ["Baramati centre", 18.151, 74.577],
    ["MIDC", 18.18, 74.609],
  ],
  Shirdi: [
    ["Shirdi centre", 19.766, 74.477],
    ["Sainagar Shirdi Station", 19.782, 74.482],
  ],
  Lonavala: [
    ["Lonavala centre", 18.754, 73.406],
    ["Khandala", 18.758, 73.376],
  ],
  Karad: [
    ["Karad centre", 17.286, 74.181],
    ["Karad Station", 17.309, 74.194],
  ],
  Bhusawal: [
    ["Bhusawal centre", 21.045, 75.785],
    ["Bhusawal Junction", 21.047, 75.789],
  ],
  Badlapur: [
    ["Badlapur centre", 19.166, 73.235],
    ["Ambernath", 19.187, 73.185],
  ],
} as const;
export type City = keyof typeof cities;
export const cityNames = Object.keys(cities) as [City, ...City[]];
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
export const modes = ["AC", "NON_AC", "AUTO", "BIKE"] as const;
export type Mode = (typeof modes)[number];
export const fare = (meters: number, mode: Mode) => {
  const [base, rate] = {
      AC: [55, 17],
      NON_AC: [42, 14],
      AUTO: [28, 12],
      BIKE: [18, 7],
    }[mode],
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
  AUTO: ReturnType<typeof fare>;
  BIKE: ReturnType<typeof fare>;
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
  otp?: string;
  payment: "cash" | "razorpay";
  paid: boolean;
  start: number | null;
  free: boolean;
  remaining: number;
  ac: boolean | null;
  tip: number | null;
  rating: number | null;
  simulated: boolean;
  searchSeconds: number;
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
