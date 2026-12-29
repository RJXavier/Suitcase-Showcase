"use client";

/* One small working piece each of Skylark, Crumb and Mixtape. The birds are real. The loaves' times are about right. The tracks don't exist. */

import { useDeferredValue, useState } from "react";

type Toy = (p: { back: React.ReactNode }) => React.ReactNode;

/* ---------------- Skylark: birds by where you find them ---------------- */
const BIRDS: Record<string, string[]> = {
  Garden: ["Australian magpie", "Willie wagtail", "Rainbow lorikeet", "Noisy miner", "Magpie-lark", "Red wattlebird", "New Holland honeyeater", "Silvereye", "Crested pigeon", "Pied currawong", "Grey butcherbird", "Welcome swallow", "Spotted pardalote", "Eastern spinebill"],
  Seaside: ["Silver gull", "Pacific gull", "Little penguin", "Australasian gannet", "Pied oystercatcher", "Hooded plover", "Caspian tern", "Ruddy turnstone", "Australian pelican", "Eastern reef egret", "Pied cormorant", "Red-necked stint"],
  Bush: ["Superb fairy-wren", "Laughing kookaburra", "Superb lyrebird", "Tawny frogmouth", "Powerful owl", "Eastern yellow robin", "Eastern whipbird", "Crimson rosella", "Yellow-tailed black cockatoo", "Satin bowerbird"],
  Wetland: ["Black swan", "Purple swamphen", "Royal spoonbill", "Azure kingfisher", "White-faced heron", "Pacific black duck", "Brolga", "Eurasian coot", "Nankeen night heron"],
  Outback: ["Emu", "Galah", "Budgerigar", "Wedge-tailed eagle", "Zebra finch", "Cockatiel", "Crimson chat", "Splendid fairy-wren"],
  Rainforest: ["Southern cassowary", "Eclectus parrot", "Noisy pitta", "Wompoo fruit-dove", "Regent bowerbird", "Australian king-parrot"],
};
const WHERE = Object.keys(BIRDS), EVERY = WHERE.flatMap((g) => BIRDS[g]), MOST = Math.max(...WHERE.map((g) => BIRDS[g].length));

const Birds: Toy = ({ back }) => {
  const [on, setOn] = useState(WHERE[0]), [find, setFind] = useState("");
  const q = useDeferredValue(find).trim().toLowerCase(), list = q ? EVERY.filter((e) => e.toLowerCase().includes(q)) : BIRDS[on];
  return (
    <section className="toy birds" aria-label="Skylark: find a bird">
      <header>{back}<input type="search" value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape" && find) { e.stopPropagation(); setFind(""); } }} placeholder="Search" aria-label="Search the birds" /></header>
      <div className="cols">
        <div className="counts">{WHERE.map((g) => <button key={g} type="button" aria-pressed={!q && g === on} aria-label={`${g}, ${BIRDS[g].length} birds`} onClick={() => { setOn(g); setFind(""); }}><span>{g}</span><s style={{ width: `${(BIRDS[g].length / MOST) * 100}%` }} /><b>{BIRDS[g].length}</b></button>)}</div>
        <div><h2 aria-live="polite">{q ? (list.length ? `${list.length} found` : "No bird by that name") : on}</h2><ul>{list.map((b) => <li key={b}>{b}</li>)}</ul></div>
      </div>
    </section>
  );
};

/* ---------------- Crumb: when to start ---------------- */
type Bit = ["hands" | "rise" | "bake", number]; // and how many hours
const LOAVES: { name: string; bits: Bit[] }[] = [
  { name: "Damper", bits: [["hands", 0.5], ["bake", 1]] },
  { name: "Focaccia", bits: [["hands", 0.5], ["rise", 3], ["hands", 0.5], ["rise", 1], ["bake", 0.5]] },
  { name: "Milk loaf", bits: [["hands", 0.5], ["rise", 2], ["hands", 0.5], ["rise", 1.5], ["bake", 1]] },
  { name: "Baguette", bits: [["hands", 0.5], ["rise", 6], ["hands", 1], ["rise", 1], ["bake", 0.5]] },
  { name: "Rye", bits: [["hands", 0.5], ["rise", 10], ["hands", 0.5], ["rise", 2], ["bake", 1]] },
  { name: "Sourdough", bits: [["hands", 1], ["rise", 5], ["hands", 1], ["rise", 12], ["bake", 1]] },
];
const DO = { hands: "hands on", rise: "rising", bake: "in the oven" };
const clock = (h: number) => { const t = ((h % 24) + 24) % 24, m = Math.round((t % 1) * 60), n = Math.floor(t); return `${n % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${n < 12 ? "am" : "pm"}`; };

const Bread: Toy = ({ back }) => {
  const [ready, setReady] = useState(8);
  return (
    <section className="toy bread" aria-label="Crumb: when to start">
      <header>{back}<label>Ready at <b>{clock(ready)}</b><input type="range" min={6} max={21} value={ready} onChange={(e) => setReady(+e.target.value)} /></label></header>
      <ul>{LOAVES.map((l) => {
        const long = l.bits.reduce((a, b) => a + b[1], 0), start = ready - long;
        return <li key={l.name}><h3>{l.name}</h3><div role="img" aria-label={l.bits.map(([d, h]) => `${DO[d]} ${h} hours`).join(", ")}><i style={{ flex: 21 - long }} />{l.bits.map(([d, h], i) => <s key={i} data-do={d} style={{ flex: h }} />)}</div><p>Start at <b>{clock(start)}</b>{start < 0 && <span>the day before</span>}</p></li>;
      })}</ul>
      <p className="key">{(["hands", "rise", "bake"] as const).map((d) => <span key={d}><s data-do={d} />{DO[d]}</span>)}</p>
    </section>
  );
};

/* ---------------- Mixtape: a tape for a mood ---------------- */
const MOODS = ["Sunny", "Rainy", "Late", "Loud", "Slow", "Silly", "Brave", "Homesick"];
const A = ["Paper", "Harbour", "Velvet", "Tin", "Orange", "Second", "Quiet", "Borrowed", "Static", "Marble", "Lemon", "Winter"], B = ["Lanterns", "Weather", "Bicycle", "Sundays", "Telephone", "Rooftops", "Letters", "Parade"];
const TRACKS = Array.from({ length: 64 }, (_, i) => ({ name: `${A[(i * 5 + (i >> 3)) % 12]} ${B[i % 8]}`, moods: new Set([i % 8, (i * 3 + 2) % 8, (i * 7 + (i >> 2)) % 8]), long: 150 + ((i * 97) % 190) })); // long: in seconds
const time = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

const Tape: Toy = ({ back }) => {
  const [on, setOn] = useState<number[]>([0, 6]);
  const best = TRACKS.map((t) => ({ ...t, fits: on.filter((m) => t.moods.has(m)).length })).filter((t) => t.fits).sort((a, b) => b.fits - a.fits), sides: (typeof best)[] = [[], []], full = [0, 0];
  for (const t of best) { const s = full[0] + t.long <= 1500 ? 0 : full[1] + t.long <= 1500 ? 1 : -1; if (s >= 0) { sides[s].push(t); full[s] += t.long; } }
  return (
    <section className="toy tape" aria-label="Mixtape: make a tape">
      <header>{back}</header>
      <div className="moods">{MOODS.map((m, i) => <button key={m} type="button" aria-pressed={on.includes(i)} onClick={() => setOn(on.includes(i) ? on.filter((x) => x !== i) : [...on, i])}>{m}</button>)}</div>
      <div className="cols">{sides.map((s, i) => (
        <div key={i}>
          <h2>Side {"AB"[i]} <span>{time(full[i])}</span></h2>
          <div className="reel" aria-hidden>{s.map((t) => <s key={t.name} style={{ flex: t.long }} data-fits={t.fits > 1 || undefined} />)}<i style={{ flex: Math.max(1, 1500 - full[i]) }} /></div>
          <ol>{s.map((t) => <li key={t.name}><span>{t.name}</span><b>{time(t.long)}</b></li>)}</ol>
        </div>
      ))}</div>
    </section>
  );
};

export const TOYS: Record<string, Toy> = { skylark: Birds, crumb: Bread, mixtape: Tape };
