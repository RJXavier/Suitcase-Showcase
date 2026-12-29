/* The passport's timeline and map. passport.ts draws the bars and the route from this, onto printed pages. All of it is made up. */
export type Step = { what: string; where: string; kind: "Study" | "Work" | "Volunteering"; lane: number; from: [number, number]; to?: [number, number]; city: 0 | 1 };

/** From and to are year and month; no "to" means it is still going. The lane is the column it is drawn in. */
export const STEPS: Step[] = [
  { what: "BA Interaction Design", where: "Swan Coast College", kind: "Study", lane: 0, from: [2018, 9], to: [2022, 6], city: 0 },
  { what: "Weekend Baker", where: "Rise Bakery", kind: "Work", lane: 1, from: [2019, 3], to: [2021, 8], city: 0 },
  { what: "Late Show Host", where: "Student Radio", kind: "Volunteering", lane: 3, from: [2019, 10], to: [2022, 5], city: 0 },
  { what: "Print Shop Helper", where: "Freo Press", kind: "Work", lane: 2, from: [2020, 6], to: [2021, 12], city: 0 },
  { what: "Junior Developer", where: "Tidepool Studio", kind: "Work", lane: 1, from: [2022, 8], to: [2024, 1], city: 0 },
  { what: "Beach Clean Crew", where: "Bathers Beach", kind: "Volunteering", lane: 4, from: [2022, 9], to: [2023, 12], city: 0 },
  { what: "MSc People + Tech", where: "Yarra Bend University", kind: "Study", lane: 0, from: [2024, 2], to: [2025, 11], city: 1 },
  { what: "Code Club Mentor", where: "Footscray Library", kind: "Volunteering", lane: 3, from: [2024, 3], to: [2025, 12], city: 1 },
  { what: "Product Developer", where: "Lantern Works", kind: "Work", lane: 1, from: [2024, 6], city: 1 },
  { what: "Shorebird Count", where: "Every spring", kind: "Volunteering", lane: 5, from: [2025, 3], city: 1 },
];

/** What it says under the bars until you press one, and the year they start from. */
export const SO_FAR = { from: 2018, title: "Ten things since 2018", line: "Two cities, two degrees, one suitcase." };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dates = (s: Step) => `${MONTHS[s.from[1] - 1]} ${s.from[0]} to ${s.to ? `${MONTHS[s.to[1] - 1]} ${s.to[0]}` : "now"}`;

export const CITIES = [
  { name: "Fremantle", title: "Fremantle, up to Jan 2024", busy: "Six things, some side by side.", story: "One degree, three jobs, a radio show and a lot of litter picking." },
  { name: "Melbourne", title: "Melbourne, since Feb 2024", busy: "Four things, and two still going.", story: "A master’s, a job at Lantern Works, a code club, and birds every spring." },
] as const;
export const MOVE = { headline: "Three days by train", story: "Right across the Nullarbor in February 2024, with one suitcase. This one.", all: "Show the whole trip" };

/** The railway across the map's own 760 by 660 grid: Fremantle, Kalgoorlie, the Nullarbor, Port Augusta, Adelaide, Ararat, Melbourne. */
const LINE: [number, number][] = [[82, 415], [179, 391], [329, 387], [454, 424], [468, 469], [541, 514], [574, 526]];
export const ROUTE: [number, number][] = LINE.flatMap((b, i) => {
  const a = LINE[i - 1] ?? b, c = LINE[i + 1], d = LINE[i + 2] ?? c;
  if (!c) return [b];
  return [0, 0.25, 0.5, 0.75].map((t): [number, number] => { const on = (k: 0 | 1) => Math.round(0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)); return [on(0), on(1)]; });
});

/** What the passport can point at: a step by its number, then the two cities. */
export const CITY = STEPS.length;
export const told = (n: number) => (n < 0 ? "" : n < CITY ? `${STEPS[n].what}, ${STEPS[n].where}, ${dates(STEPS[n])}.` : `${CITIES[n - CITY].title}. ${CITIES[n - CITY].busy} ${CITIES[n - CITY].story}`);
