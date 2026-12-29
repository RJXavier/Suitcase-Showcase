/*
 * What is in the case. Everybody, everything and every number here is made up: swap in your own.
 * The covers in public/library/ are pictures of little film sets.
 */

export type Entry = {
  id: string;
  name: string;
  year: string;
  line: string; // one sentence, on its page
  facts: [string, string][]; // a number, and what it counts
  did: string[];
  tools: string[];
  link: { label: string; href: string };
  keys: [string, string]; // keyboard lights while its page is open
  alt: string;
};

const at = (id: string) => ({ label: "Visit the site", href: `https://example.com/${id}` });

export const LIBRARY: Entry[] = [
  { id: "skylark", name: "Skylark", year: "2026", line: "Point your phone at a bird and find out what it is.", facts: [["240", "birds it knows"], ["2 s", "to name one"], ["4.8", "stars out of 5"]], did: ["Designed the app and built it for iPhone.", "Recorded bird calls in three parks.", "Made it work with no signal."], tools: ["Swift", "SwiftUI", "Core ML", "Figma"], link: at("skylark"), keys: ["#4fb3ff", "#ff9d5c"], alt: "A fairy-wren with blue paper feathers, on a branch at sunset" },
  { id: "crumb", name: "Crumb", year: "2026", line: "Tells you when to start, so the bread is ready when you are.", facts: [["38", "loaves to bake"], ["12k", "bakers each month"], ["1", "very good starter"]], did: ["Built the planner that works backwards from breakfast.", "Tested every recipe at home.", "Wrote the words with a real baker."], tools: ["React", "TypeScript", "Next.js", "Figma"], link: at("crumb"), keys: ["#ffd23c", "#ff8a2a"], alt: "A floury loaf on a wooden board, with butter and a copper bowl" },
  { id: "mixtape", name: "Mixtape", year: "2025", line: "Makes a tape for a mood, one side at a time.", facts: [["90", "minutes, never more"], ["8", "moods to mix"], ["31k", "tapes made"]], did: ["Wrote the matching that fills each side.", "Drew the tape and its labels.", "Ran it by ten friends with very different taste."], tools: ["Python", "SQL", "React", "Blender"], link: at("mixtape"), keys: ["#ff5a43", "#ffd23c"], alt: "A cassette on green felt with its tape pulled out" },
  { id: "tidewatch", name: "Tidewatch", year: "2025", line: "One small buoy that texts you before the sea comes in.", facts: [["14", "buoys in the water"], ["6 min", "between readings"], ["99%", "of storms survived"]], did: ["Built the first buoy on a kitchen table.", "Wrote the code that reads the waves.", "Turned it all into one text message."], tools: ["Python", "C++", "PostgreSQL"], link: at("tidewatch"), keys: ["#2fd0a0", "#ff5a43"], alt: "A red buoy with its lamp lit, out on green waves" },
  { id: "postcard", name: "Postcard", year: "2024", line: "Write on your phone. A real card arrives by post.", facts: [["52", "countries"], ["4 days", "door to door"], ["9k", "cards sent"]], did: ["Designed the cards and the stamp.", "Joined the app up with three printers.", "Answered every letter we got back."], tools: ["TypeScript", "Node", "Figma"], link: at("postcard"), keys: ["#ff9fb8", "#ffd23c"], alt: "A pink envelope sealed with red wax, a stamp and a pencil" },
  { id: "nightbus", name: "Nightbus", year: "2023", line: "A short, quiet game about driving the last bus home.", facts: [["40", "minutes long"], ["11", "passengers to meet"], ["1", "sleepy driver"]], did: ["Wrote the story and the code.", "Modelled the whole town in clay.", "Recorded the engine from a real bus."], tools: ["Rust", "Bevy", "Blender"], link: at("nightbus"), keys: ["#ff5a43", "#ffc21a"], alt: "A red country bus on a wet road at dusk, its windows lit and people inside" },
];

export const ME = {
  lines: [["Name", "John Doe"], ["Work", "Designer and developer"], ["From", "Fremantle"], ["Home", "Melbourne"], ["Speaks", "English, some Auslan"], ["Studied", "Interaction design"]],
};

/** The passport's stamps, in order. They are part of the page pictures, public/case/p-2.webp and p-3.webp, so change both. */
export const STAMPS: { page: "Fremantle" | "Melbourne"; what: string; where: string; when: string }[] = [
  { page: "Fremantle", what: "Weekend baker", where: "Rise Bakery", when: "2019 to 2021" },
  { page: "Fremantle", what: "BA Interaction Design", where: "Swan Coast College", when: "Sep 2018 to Jun 2022" },
  { page: "Fremantle", what: "Late Show Host", where: "Student Radio", when: "Oct 2019 to May 2022" },
  { page: "Fremantle", what: "Junior Developer", where: "Tidepool Studio", when: "Aug 2022 to Jan 2024" },
  { page: "Melbourne", what: "Arrived by rail", where: "Melbourne", when: "Feb 2024" },
  { page: "Melbourne", what: "MSc People and Technology", where: "Yarra Bend University", when: "Nov 2025" },
  { page: "Melbourne", what: "Product Developer", where: "Lantern Works", when: "Jun 2024 to now" },
  { page: "Melbourne", what: "Mentor", where: "Code Club", when: "2024" },
];

/** The colour each cover fades into. */
export const GROUND: Record<string, string> = { skylark: "#4d6a70", crumb: "#5a3520", mixtape: "#3f5a4a", tidewatch: "#1f5a60", postcard: "#2f4a40", nightbus: "#1c2432" };
