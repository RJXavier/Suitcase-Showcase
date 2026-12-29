/* What is printed on the ID card: the front, then the awards and certificates on the back. All of it is made up. */
export const ID = { name: ["John", "Doe"], role: "Designer and developer", firm: "Lantern Works", number: "JD 0427", since: "2024", till: "2028" };

type Badge = { title: string; from: string; when: string };
export const AWARDS: Badge[] = [
  { title: "Harbour Prize for Design", from: "Bayside Arts, Melbourne", when: "2025" },
  { title: "Best Small Game", from: "Lighthouse Jam", when: "2024" },
  { title: "Top of the Year", from: "Swan Coast College", when: "2022" },
];
export const CERTIFICATES: Badge[] = [
  { title: "Accessible Interfaces", from: "Open Door Institute", when: "2026" },
  { title: "Cloud Basics", from: "Cumulus Academy", when: "2025" },
  { title: "Safe on the Water", from: "Bay Rescue Victoria", when: "2024" },
];
const said = (b: Badge) => `${b.title}, ${b.from}, ${b.when}`;
/** For screen readers. */
export const idSaid = (back: boolean) => (back ? `Awards. ${AWARDS.map(said).join(". ")}. Certificates. ${CERTIFICATES.map(said).join(". ")}.` : `ID card. ${ID.name.join(" ")}, ${ID.role}, ${ID.firm}, since ${ID.since}.`);
/** What is written on the luggage tag. The name, the town and the email come from the profile. */
export const TAG = { front: "This case belongs to", home: "Melbourne, Australia", back: "If you find it", lines: ["Please don't open the lamington tin.", "Just write to me:"] };
export const tagSaid = (back: boolean, name: string, mail: string) => (back ? `${TAG.back}. ${TAG.lines.join(" ")} ${mail}.` : `${TAG.front} ${name}, ${TAG.home}.`);
