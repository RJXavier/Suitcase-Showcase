/* Loads the pictures the models wear. They are unpacked off to the side, so nothing stutters while they arrive. */

/** Phones get the ones in public/case/small: the same pictures, half the size. */
const small = () => matchMedia("(max-width: 700px), (max-height: 500px)").matches;

export type Picture = ImageBitmap | HTMLImageElement;
/** Gives null if it can't be had, so one lost picture doesn't stop the rest. */
export async function getPicture(file: string): Promise<Picture | null> {
  const url = `/case/${file.endsWith(".webp") && small() ? "small/" : ""}${file}`;
  try {
    const got = await fetch(url);
    if (!got.ok) return null;
    return await createImageBitmap(await got.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  } catch { // an older browser
    return new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url; });
  }
}
