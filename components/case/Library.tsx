"use client";

/*
 * The laptop's screen, in three layers: the wall of covers, over it the page of the one you picked, and over that a working piece of it.
 * Each opens out of the thing you pressed and folds back into it, so you can see where Back goes. The wall is always there underneath.
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { GROUND, LIBRARY } from "@/lib/library";
import { TOYS } from "./Toys";
import { Arrow, out } from "./Name";

const TIME = 520;
type Item = { id: string; how: "there" | "in" | "out" | "next" | "gone" };

/** Shows one thing at a time and moves between them: in and out of the spot it came from, or sideways to its neighbour. */
function Layer({ id, spot, children }: { id: string | null; spot(id: string): string; children(id: string): React.ReactNode }) {
  const [items, setItems] = useState<Item[]>(id === null ? [] : [{ id, how: "there" }]), was = useRef(id), box = useRef<HTMLDivElement>(null), opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const a = was.current;
    if (a === id) return;
    was.current = id;
    if (a === null) opener.current = document.activeElement as HTMLElement | null;
    setItems(id === null ? [{ id: a!, how: "out" }] : a === null ? [{ id, how: "in" }] : [{ id: a, how: "gone" }, { id, how: "next" }]);
    const t = setTimeout(() => setItems(id === null ? [] : [{ id, how: "there" }]), document.documentElement.classList.contains("still") ? 20 : TIME + 40);
    return () => clearTimeout(t);
  }, [id]);
  const top = items.at(-1);
  useEffect(() => { // the keyboard follows: into what has opened, and back to the link that opened it
    if (top?.how === "in" || top?.how === "next") box.current?.querySelector<HTMLElement>(":scope > :last-child")?.focus({ preventScroll: true });
    if (top?.how === "out" && opener.current?.isConnected) { const e = opener.current; requestAnimationFrame(() => e.focus({ preventScroll: true })); }
  }, [top?.id, top?.how]);
  return <div className="layer" ref={box}>{items.map((x) => <div key={x.id} className="leafed" data-how={x.how} tabIndex={-1} inert={x.how === "out" || x.how === "gone"} style={{ "--from": spot(x.id) } as React.CSSProperties}>{children(x.id)}</div>)}</div>;
}

export default function Library({ page, trying }: { page: string; trying: boolean }) {
  const known = LIBRARY.some((x) => x.id === page) ? page : null, toy = trying && known && TOYS[known] ? known : null;
  const root = useRef<HTMLDivElement>(null), from = useRef<Record<string, string>>({});
  /** Remembers where on the screen a link was when it was pressed. */
  const mark = (e: React.MouseEvent) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#library/"]'), s = root.current?.getBoundingClientRect();
    if (!a || !s) return;
    const r = a.getBoundingClientRect(), side = (v: number) => `${Math.max(0, v).toFixed(1)}px`;
    from.current[a.hash] = `inset(${side(r.top - s.top)} ${side(s.right - r.right)} ${side(s.bottom - r.bottom)} ${side(r.left - s.left)})`;
  };
  const spot = (hash: string) => from.current[hash] ?? "inset(30% 30% 30% 30%)";
  return (
    <div className="lib" ref={root} onClickCapture={mark}>
      <ul className="wall" aria-label="Projects" inert={known !== null}>
        {LIBRARY.map((x) => <li key={x.id} style={{ background: GROUND[x.id] }}><a href={`#library/${x.id}`}><img src={`/library/${x.id}.webp`} alt="" width={1600} height={900} /><span>{x.name}</span></a></li>)}
      </ul>
      <Layer id={known} spot={(id) => spot(`#library/${id}`)}>{(id) => {
        const e = LIBRARY.find((x) => x.id === id)!, next = LIBRARY[(LIBRARY.indexOf(e) + 1) % LIBRARY.length];
        return (
          <div className="one" style={{ background: GROUND[id] }} inert={toy !== null}>
            <img src={`/library/${id}.webp`} alt={e.alt} width={1600} height={900} />
            <article>
              <nav aria-label="Projects"><a className="cy" href="#library"><Arrow />All projects</a><a className="cy" href={`#library/${next.id}`} aria-label={`Next project: ${next.name}`}>{next.name}<Arrow on /></a></nav>
              <h2>{e.name}</h2>
              <p>{e.line}</p>
              <p className="go">{TOYS[id] && <a className="cy" href={`#library/${id}/try`}>Try it</a>}<a href={e.link.href} {...out(e.link.href)}>{e.link.label}</a></p>
              <dl>{e.facts.map(([n, what]) => <div key={what}><dt>{n}</dt><dd>{what}</dd></div>)}</dl>
              <ul>{e.did.map((d) => <li key={d}>{d}</li>)}</ul>
              <p className="with">{e.tools.join(", ")}. {e.year}.</p>
            </article>
          </div>
        );
      }}</Layer>
      <Layer id={toy} spot={(id) => spot(`#library/${id}/try`)}>{(id) => {
        const Toy = TOYS[id];
        return <Toy back={<a className="cy up" href={`#library/${id}`}><Arrow />{LIBRARY.find((x) => x.id === id)!.name}</a>} />;
      }}</Layer>
    </div>
  );
}
