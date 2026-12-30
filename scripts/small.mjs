// Makes the pictures phones get: public/case/small, from the full ones in public/case. Run `npm run small` after changing one. (sharp comes with Next.js.)
import { copyFile, mkdir, readdir } from "node:fs/promises";
import sharp from "sharp";

const from = "public/case", to = `${from}/small`;
await mkdir(to, { recursive: true });
for (const file of (await readdir(from)).filter((f) => f.endsWith(".webp"))) {
  const share = /^(t-|skin-extras)/.test(file) ? 1 // leather and cloth seen from close by
    : (/^(p|w)-/.test(file) && !file.endsWith("-lid.webp")) || /^(base|lid|room-soft)-(color|normal)/.test(file) ? 0.75 // pages to read, and cloth
    : 0.5;
  if (share === 1) { await copyFile(`${from}/${file}`, `${to}/${file}`); continue; }
  const { width } = await sharp(`${from}/${file}`).metadata();
  await sharp(`${from}/${file}`).resize({ width: Math.round(width * share) }).webp({ quality: 82, effort: 6 }).toFile(`${to}/${file}`);
}
