/* A real controller, plugged in or paired, works too: it moves the one on the page, and the plots draw what it does. */
type PadInput = { button(name: string, down: boolean, pad?: Gamepad): void; stick(which: "ls" | "rs", x: number, y: number): void };
const NAMES: Record<number, string> = { 0: "a", 1: "b", 2: "x", 3: "y", 8: "view", 9: "menu", 10: "ls", 11: "rs", 12: "up", 13: "down", 14: "left", 15: "right", 16: "guide" };

/** Reads the pad once a frame while one is connected. Returns a function that stops it. */
export function watchGamepad(on: PadInput) {
  let frame = 0;
  const held = new Set<string>(), sticks = { ls: "", rs: "" };
  const read = () => {
    const pad = [...navigator.getGamepads()].find((p) => p?.connected);
    frame = pad ? requestAnimationFrame(read) : 0;
    if (!pad) { // unplugged: let go of everything it was holding
      for (const n of held) on.button(n, false);
      held.clear();
      for (const n of ["ls", "rs"] as const) { if (sticks[n]) on.stick(n, 0, 0); sticks[n] = ""; }
      return;
    }
    for (const i in NAMES) {
      const n = NAMES[i], down = !!pad.buttons[i]?.pressed;
      if (down !== held.has(n)) { if (down) held.add(n); else held.delete(n); on.button(n, down, pad); }
    }
    for (const [n, i] of [["ls", 0], ["rs", 2]] as const) {
      const [x, y] = [pad.axes[i] ?? 0, pad.axes[i + 1] ?? 0].map((v) => (Math.abs(v) < 0.12 ? 0 : Math.round(v * 50) / 50)), key = `${x} ${y}`;
      if (sticks[n] !== key) { sticks[n] = key; on.stick(n, x, y); }
    }
  };
  const start = () => { if (!frame) frame = requestAnimationFrame(read); };
  addEventListener("gamepadconnected", start);
  if (navigator.getGamepads?.().some(Boolean)) start();
  return () => { cancelAnimationFrame(frame); frame = 0; removeEventListener("gamepadconnected", start); };
}
