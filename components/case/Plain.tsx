/* The same content as an ordinary page: for search engines, screen readers, old computers, and anyone in a hurry. */

import { AWARDS, CERTIFICATES } from "@/lib/badges";
import { LIBRARY, ME } from "@/lib/library";
import { LICENSED } from "@/lib/licences";
import { PAPERS } from "@/lib/papers";
import { PROFILE } from "@/lib/portfolio";
import { NOTEBOOK } from "@/lib/skills";
import { STEPS, dates } from "@/lib/timeline";

export default function Plain() {
  return (
    <>
      <h1>{PROFILE.name}</h1>
      <p>{PROFILE.role}. <a href={PROFILE.resume}>Résumé (PDF)</a>, <a href={`mailto:${PROFILE.email}`}>email</a>, <a href={PROFILE.github}>code</a>, <a href={PROFILE.linkedin}>LinkedIn</a>.</p>
      <dl>{ME.lines.slice(2).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <section><h2>Projects</h2>{LIBRARY.map((e) => <div key={e.id}><h3>{e.name}, {e.year}</h3><p>{e.line} {e.did.join(" ")}</p><p>Made with {e.tools.join(", ")}. <a href={e.link.href}>{e.link.label}<span className="said"> of {e.name}</span></a></p></div>)}</section>
      <section><h2>Papers</h2>{PAPERS.map((p) => <div key={p.part}><h3>{p.title}</h3><p>{p.line} {p.notes.map((n) => n.says(n.start)).join(" ")}</p></div>)}</section>
      <section><h2>So far</h2><ul>{STEPS.map((s) => <li key={s.what}>{dates(s)}: {s.what}, {s.where}</li>)}</ul></section>
      <section><h2>Skills</h2>{NOTEBOOK.map((s) => <div key={s.title}><h3>{s.title}</h3><p>{[...s.notes.map((n) => n.title), ...s.also].join(", ")}</p></div>)}</section>
      {([["Awards", AWARDS], ["Certificates", CERTIFICATES]] as const).map(([t, list]) => <section key={t}><h2>{t}</h2><ul>{list.map((b) => <li key={b.title}>{b.title}, {b.from}, {b.when}</li>)}</ul></section>)}
      <p className="licences">Everyone and everything here is made up. {LICENSED.map((l) => <span key={l.href}>{l.what} is changed from <a href={l.href}>{l.name}</a> by {l.by}, <a href={l.at}>{l.terms}</a>. </span>)}</p>
    </>
  );
}
