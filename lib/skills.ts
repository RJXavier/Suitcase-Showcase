/* The notebook: a sticky note for each skill, with where it was used. Everything else goes under "also". All of it is made up. */
import { LIBRARY } from "./library";
import { PAPERS } from "./papers";

export type Note = { title: string; colour: string; used: string; lines: string[]; link: { label: string; href: string } };
export type Section = { title: string; notes: Note[]; also: string[] };

const YELLOW = "#fbe96b", PINK = "#fb9fb8", BLUE = "#9bd6ee", GREEN = "#c3e88a", ORANGE = "#fdbd74";
export const TAB_COLOURS = [YELLOW, PINK, BLUE, GREEN];
const see = (id: string) => { const e = LIBRARY.find((x) => x.id === id); return e ? { label: `open ${e.name}`, href: `#library/${id}` } : { label: "open the paper", href: PAPERS.find((p) => p.part === id)!.hash }; };
const note = (title: string, colour: string, used: string, lines: string[], id: string): Note => ({ title, colour, used, lines, link: see(id) });

export const NOTEBOOK: Section[] = [
  { title: "Build", also: ["Next.js", "Node", "SwiftUI", "C++", "Bevy", "PostgreSQL", "Git", "Docker", "CSS"], notes: [
    note("Swift", YELLOW, "Skylark, the bird app", ["240 birds", "works with no signal", "on iPhone and iPad"], "skylark"),
    note("React", BLUE, "Crumb, the bread planner", ["counts back from breakfast", "Mixtape as well", "every day at Lantern"], "crumb"),
    note("Python", PINK, "Tidewatch, reading waves", ["14 buoys at once", "Mixtape’s matching", "two of the papers"], "tidewatch"),
    note("Rust", ORANGE, "Nightbus, a quiet game", ["40 minutes long", "11 passengers", "runs on old laptops"], "nightbus"),
    note("TypeScript", GREEN, "Postcard, front to back", ["three printers", "52 countries", "Crumb too"], "postcard"),
    note("SQL", YELLOW, "Mixtape, picking tracks", ["31,000 tapes", "Tidewatch readings", "one very long join"], "mixtape"),
  ] },
  { title: "Design", also: ["Icons", "Colour", "Sound", "Clay", "Layout", "Accessibility", "Print", "Photography"], notes: [
    note("Figma", PINK, "Skylark, start to finish", ["62 screens", "one set of parts", "shared with everyone"], "skylark"),
    note("Blender", GREEN, "Nightbus, the whole town", ["41 buildings", "one red bus", "this suitcase too"], "nightbus"),
    note("Prototypes", BLUE, "Crumb, in one weekend", ["paper first", "then a phone", "then real flour"], "crumb"),
    note("Drawing", YELLOW, "Postcard, the stamps", ["12 stamps", "all by hand", "one has a cat"], "postcard"),
    note("Type", ORANGE, "Mixtape, the labels", ["three typefaces", "one handwritten", "big enough to read"], "mixtape"),
    note("Motion", BLUE, "Tidewatch, the waves", ["moves with the sea", "slow when it’s calm", "stops if you ask"], "tidewatch"),
  ] },
  { title: "Research", also: ["Spreadsheets", "Transcripts", "Presenting", "Diary studies", "Card sorting", "Interviewing cats"], notes: [
    note("Interviews", GREEN, "Shorter Walks", ["100 people", "100 ways home", "a lot of tea"], "walks"),
    note("Field notes", YELLOW, "Counting Bees", ["one whole summer", "a doorbell camera", "one nosy cat"], "bees"),
    note("Statistics", PINK, "Reading the Tide", ["ten weeks", "three methods", "one clear winner"], "tides"),
    note("Maps", BLUE, "Shorter Walks", ["every alley in town", "drawn on foot", "bakery included"], "walks"),
    note("Testing", ORANGE, "Crumb, with real bakers", ["12 kitchens", "38 loaves", "2 burnt"], "crumb"),
    note("Writing", GREEN, "all three papers", ["plain words", "short sentences", "few footnotes"], "tides"),
  ] },
];

/** The tally at the back: every place each skill was used. */
export const PLACES = ["Skylark", "Crumb", "Mixtape", "Tidewatch", "Postcard", "Nightbus", "The Tide", "The Bees", "The Walks", "Tidepool", "Lantern"];
export const placeKind = (i: number) => (i > 8 ? "a job" : i > 5 ? "a paper" : "");
export const TALLY: { skill: string; at: number[] }[] = [
  { skill: "Figma", at: [0, 1, 4, 9, 10] },
  { skill: "Testing", at: [0, 1, 4, 8, 10] },
  { skill: "Python", at: [2, 3, 6, 7] },
  { skill: "React", at: [1, 2, 9, 10] },
  { skill: "TypeScript", at: [1, 4, 10] },
  { skill: "Interviews", at: [0, 8, 10] },
  { skill: "SQL", at: [2, 3] },
  { skill: "Blender", at: [2, 5] },
  { skill: "Swift", at: [0] },
  { skill: "Rust", at: [5] },
];
const list = (x: string[]) => (x.length < 2 ? x.join("") : `${x.slice(0, -1).join(", ")} and ${x[x.length - 1]}`);
const COUNT = ["", "one place", "two places", "three places", "four places", "five places"];
/** What the tally says about skill n, or about place n - TALLY.length. */
export const tallied = (n: number) => (n < TALLY.length ? { short: `${TALLY[n].skill}, in ${COUNT[TALLY[n].at.length]}.`, long: `${TALLY[n].skill}, used in ${list(TALLY[n].at.map((p) => PLACES[p]))}.` } : (() => { const p = n - TALLY.length, s = `${PLACES[p]} used ${list(TALLY.filter((t) => t.at.includes(p)).map((t) => t.skill))}.`; return { short: s, long: s }; })());

/** The notebook's tabs: its sections, then the tally. */
export const TABS = [...NOTEBOOK.map((s) => s.title), "Tally"];
