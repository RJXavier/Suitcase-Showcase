/* What the engine and the page both need to know about the window. */
import { PROFILE } from "@/lib/portfolio";

export const isTall = (w: number, h: number) => w / h < 0.8;
/** How much of the bed the open case needs, in metres, and how much of that is the case itself. */
export const OPEN = { w: 1.3, h: 0.95, case: 1.02 };
/** The strip kept free above anything held up on a wide window: the small name and the Close button sit there. */
export const HEAD = 64;

/** How wide the name is, in ems: its longest word, and all of it. The sewn letters are measured, others are guessed from how many there are. */
const WIDE = PROFILE.felt ? { word: 3.16, all: 6.1 } : { word: Math.max(...PROFILE.name.split(" ").map((w) => w.length)) * 0.7, all: PROFILE.name.length * 0.64 };

/** Where the name goes and how big it is (`small` once something is out), and what that leaves for the case. On a wide window it stands beside the case, otherwise above it. */
export function layout(W: number, H: number) {
  const tall = isTall(W, H), beside = !tall && W / H >= 1.5, pad = Math.round(Math.min(40, Math.max(16, W * 0.02))), small = Math.round(Math.min(32, Math.max(27, W * 0.0165)));
  if (beside) {
    const k = Math.min(W / OPEN.w, H / OPEN.h), over = 0.07 * k; // k: pixels to the metre; over: the case's corner is round, so the name may reach a little past its edge
    return { tall, beside, pad, small, wide: WIDE.word, top: 0, name: Math.round(Math.min(144, H * 0.17, Math.max(40, ((W - OPEN.case * k) / 2 + over - pad - 8) / WIDE.word))) };
  }
  const name = Math.round(Math.min(80, (W - pad * 2 - 92) / WIDE.all));
  return { tall, beside, pad, small: PROFILE.felt ? small : Math.round(Math.min(small, (W - pad * 2 - 180) / WIDE.all)), wide: WIDE.all, top: Math.round(name * 1.02 + pad * 1.4), name };
}
