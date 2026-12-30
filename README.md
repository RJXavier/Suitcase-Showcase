# Suitcase Showcase

Inspired by stop motion, clay and miniature animation movies by studios like Laika, this showcase was designed in Blender and coded in TypeScript and three.js for deployment in Vercel. What was initially a showcase for myself turned into a side project when I thought this might be too distracting for recruiters in Tech. I finally managed to finish and polish it enough to put this up here. There are still a few graphical and optimization kinks to be ironed out.

![A closed suitcase ready for travel](docs/closed.jpg)

![The suitcase open, with everything packed in it](docs/open.jpg)

John Doe, the projects, the papers and all the numbers are made up. Swap in your own.

## What is in it

| Thing | What it holds |
|---|---|
| Laptop | Six projects. Three of them have a small working piece to try |
| Folder | Three research papers with handwritten notes and charts you can press |
| Notebook | Skills on sticky notes, and a tally of where each one was used |
| Passport | Who, a timeline, and a map of the big move |
| ID card | Who on the front, awards and certificates on the back |
| Luggage tag | Whose case it is, and how to write to them |
| Boarding pass | The résumé, as a PDF |
| Controller | Email, LinkedIn and code. Its sticks and buttons move, and a real one plugged in works too |

| | |
|---|---|
| ![A project on the laptop](docs/laptop.jpg) | ![The passport](docs/passport.jpg) |
| ![The skills notebook](docs/notebook.jpg) | ![The ID card](docs/card.jpg) |

![Four views on a phone](docs/phone.jpg)

## Getting around

- Press the case to open it, then press anything inside. Close, in the corner, puts it all away.
- Escape, or a click beside what you are holding, goes back one step. The browser's Back button works too.
- Left and right arrows turn pages. Swiping does the same on a phone.
- Every section has its own address, such as `#passport` or `#library/crumb`, so you can link straight to it.
- Press the name for a list of sections, bigger text, less movement, and a plain text version of everything. The text version also shows by itself if the browser can't draw 3D or scripts are off.

## Run it

You need [Node.js](https://nodejs.org) 20.9 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:3000. For the finished version, run `npm run build` and then `npm start`. The build downloads its fonts from Google, so it needs the internet.

It is an ordinary Next.js site and runs anywhere Next.js does. On Vercel, import the repository and press Deploy. It includes Vercel's visitor count. Anywhere else that script isn't found, which does no harm, and you can take `<Analytics />` out of `app/layout.tsx`.

## Make it yours

The words are in `lib/`:

| File | What it holds |
|---|---|
| `portfolio.ts` | Name, email, links and résumé |
| `library.ts` | Projects, and the facts in the passport |
| `papers.ts` | Papers and the notes on them |
| `skills.ts` | The notebook and its tally |
| `timeline.ts` | Studies, jobs, and the two cities |
| `badges.ts` | ID card, awards, certificates and luggage tag |
| `licences.ts` | Credits shown under the text version |

Some words are part of a picture, so those pictures need replacing too:

| Picture | What is on it |
|---|---|
| `public/ui/john.webp`, `doe.webp` and the two `-small` ones | The name in the corner. Or set `felt: false` in `portfolio.ts` to have it set in type |
| `public/case/p-*.webp` | The passport's pages |
| `public/case/w-*.webp` | The papers |
| `public/case/pass.webp` | The boarding pass |
| `public/case/laptop-lid.webp` | The stickers on the laptop |
| `public/case/john.webp` | The portrait on the ID card |
| `public/library/*.webp` | The project covers, named after each project's `id` |
| `public/resume.pdf` | The résumé |

Phones get smaller copies of what is in `public/case`. After changing a picture there, run `npm run small` to make them again. Browsers keep pictures for a day, so give a changed one a refresh to see it.

## How it is built

Next.js, React, TypeScript and three.js.

| File | What it does |
|---|---|
| `components/case/Case.tsx` | The page: real buttons and links over the 3D picture, and what each address opens |
| `components/case/engine.ts` | The 3D scene, the camera, and everything that moves |
| `components/case/pictures.ts` | Loads the pictures, and picks the small ones for phones |
| `components/case/film.ts` | Cloth, wood, leather and paint, and the lens it is all seen through |
| `components/case/book.ts` | How pages turn. `passport.ts`, `notebook.ts` and `paper.ts` are built on it |
| `components/case/card.ts`, `tag.ts`, `pad.ts` | The ID card, the luggage tag and the controller |
| `components/case/Library.tsx`, `Toys.tsx` | The laptop's screen, and the pieces you can try |
| `components/case/Plain.tsx` | The text version |
| `app/case.css` | All the styling |

The soft light inside the case and around the room is painted into the pictures ahead of time. Only the sun and the lamp are live, and nothing is drawn while nothing moves.

## Credits and licence

The code, the pictures and the other models are under the [MIT licence](LICENSE).

The controller is not. It is changed from [Xbox Wireless Controller 3D Scan Data](https://sketchfab.com/3d-models/xbox-wireless-controller-3d-scan-data-a3279a520f2d4143863c118f50b23a2d) by Laser Design, used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). If you keep it, keep the credit. Xbox is a trademark of Microsoft, which has nothing to do with this project.
