import type { Metadata, Viewport } from "next";
import { Caprasimo, Covered_By_Your_Grace, Karla, Sofia_Sans_Extra_Condensed } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { PROFILE } from "@/lib/portfolio";
import "./case.css";

const big = Caprasimo({ weight: "400", subsets: ["latin"], variable: "--big" }); // fat and soft, for names and buttons
const say = Karla({ subsets: ["latin"], variable: "--say" }); // everything you read
const hand = Covered_By_Your_Grace({ weight: "400", subsets: ["latin"], variable: "--hand", preload: false }); // written on the notebook pages
const narrow = Sofia_Sans_Extra_Condensed({ subsets: ["latin"], variable: "--narrow", preload: false }); // stamped in the passport

export const metadata: Metadata = {
  title: `${PROFILE.name}, ${PROFILE.role.toLowerCase()}`,
  description: "A sample portfolio, packed in one suitcase. Everyone and everything in it is made up.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#38201c", colorScheme: "only light" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${big.variable} ${say.variable} ${hand.variable} ${narrow.variable}`}>
      <body>{children}<Analytics /></body>
    </html>
  );
}
