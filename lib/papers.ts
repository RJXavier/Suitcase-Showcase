/*
 * The three printed papers in the lid, and the notes written on them. Each sheet is printed on one side, so the notes about a page
 * sit on the blank back of the sheet before it. The printed pages are pictures (public/case/w-*.webp); paper.ts draws the notes. All of it is made up.
 */

/** One pair of pages. `picks` are the things to choose from: what number they stand for, and their word. `says` is the answer. */
export type Notes = { draw: "bars" | "words" | "groups" | "curves"; title: string; intro: string; picks: readonly { n: number; word: string }[]; start: number; says(n: number): string; after?: string };
export type Paper = { part: "tides" | "bees" | "walks"; slot: string; hash: string; title: string; short: string; line: string; notes: Notes[] };
const words = (...w: string[]) => w.map((word, n) => ({ n, word }));

/** Scores out of 100, one list per pick. `was`: what the first list of a pair is called. */
export const SCORES: Record<string, { names: string[]; sets: number[][]; best: number; was: string }> = {
  tides: { names: ["Ruler", "Buoy", "Camera"], sets: [[31, 66, 58], [62, 71, 91]], best: 2, was: "at night" },
  walks: { names: ["Fastest", "Prettiest", "Ours"], sets: [[44, 58, 55], [52, 64, 86]], best: 2, was: "first try" },
};
/** Out of a hundred. */
export const GROUPS: Record<string, readonly (readonly [string, number])[]> = {
  bees: [["honey bees", 38], ["bumblebees", 29], ["hoverflies", 20], ["butterflies", 13]],
  walks: [["the quiet", 41], ["the view", 27], ["the shops", 20], ["the clock", 12]],
};
/** The score in each of ten weeks. */
export const CURVES = [
  { name: "Ruler", learned: [38, 44, 49, 52, 55, 57, 58, 60, 61, 62], fresh: [36, 41, 45, 47, 50, 51, 52, 53, 53, 54] },
  { name: "Buoy", learned: [42, 51, 58, 63, 67, 70, 72, 74, 75, 76], fresh: [40, 48, 54, 58, 61, 63, 64, 66, 66, 67] },
  { name: "Camera", learned: [47, 60, 69, 75, 80, 84, 87, 89, 90, 91], fresh: [45, 57, 65, 70, 74, 77, 80, 82, 83, 84] },
];

export const PAPERS: Paper[] = [
  {
    part: "tides", slot: "comic1", hash: "#papers/tides", title: "Reading the Tide from a Single Camera", short: "Reading the Tide", line: "Can one cheap camera on a pier do the work of a buoy?",
    notes: [
      { draw: "curves", title: "Ten weeks on a pier", intro: "Three ways to read the sea, out of 100.", picks: words(...CURVES.map((c) => c.name)), start: 2, says: (n) => ["The ruler stops at 62. Waves cover it.", "The buoy does well, until it drifts.", "The camera wins with 91 on calm days."][n], after: "Rough days cost every one of them a few points." },
      { draw: "bars", title: "Then the sun went down", intro: "The same three, by night and by day.", picks: words("night", "day"), start: 1, says: (n) => (n ? "By day the camera goes from 58 to 91." : "In the dark, the buoy still wins."), after: "Next time, I’m bringing a lamp." },
    ],
  },
  {
    part: "bees", slot: "comic2", hash: "#papers/bees", title: "Counting Bees at the Garden Gate", short: "Counting Bees", line: "Who visits a small garden in one summer?",
    notes: [
      { draw: "groups", title: "One hundred visitors", intro: "Who came through the gate.", picks: words(...GROUPS.bees.map((g) => g[0])), start: 0, says: (n) => `${GROUPS.bees[n][1]} in every 100 were ${GROUPS.bees[n][0]}.`, after: "The neighbour’s cat came 212 times. We left it out." },
      { draw: "words", title: "Most clips were just leaves", intro: "One mark is one clip from the doorbell camera.", picks: words("filmed 700", "500 in focus", "200 with a bee"), start: 2, says: (n) => ["Seven hundred clips in one summer.", "Wind and rain spoiled two hundred.", "Only 200 had a bee in them."][n], after: "I watched all of them. Twice." },
    ],
  },
  {
    part: "walks", slot: "comic3", hash: "#papers/walks", title: "Shorter Walks Home: Routes People Really Take", short: "Shorter Walks", line: "The fastest way home isn’t the one people choose.",
    notes: [
      { draw: "groups", title: "Why go that way?", intro: "How a hundred people pick a way home.", picks: words(...GROUPS.walks.map((g) => g[0])), start: 0, says: (n) => `${GROUPS.walks[n][1]} of them walk for ${GROUPS.walks[n][0]}.`, after: "Hardly anyone said they were in a hurry." },
      { draw: "bars", title: "Did our map help?", intro: "How happy they were with the walk, out of 100.", picks: words("first try", "with shortcuts"), start: 1, says: (n) => (n ? "Adding shortcuts took ours from 55 to 86." : "At first, the pretty way won."), after: "The best shortcut goes through the bakery." },
    ],
  },
];

/** What a page says, for screen readers. Page 1 is the front; after that, notes on even pages and print on odd ones. */
export const aloud = (p: Paper, page: number, note: number) => {
  if (page < 2) return page ? `The first page of ${p.title}, by John Doe, Ada Quill and Tomas Wren. ${p.line}` : "";
  const s = p.notes[(page >> 1) - 1];
  return page % 2 ? "The printed page these notes are about." : [s.title + (s.title.endsWith("?") ? "" : "."), s.intro, s.says(Math.max(0, note)), s.after].filter(Boolean).join(" ");
};
