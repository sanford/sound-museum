/** The games in the museum, by the name the text uses, and the folder of each one's page. */
export const PAGES: Record<string, string> = { Defender: 'defender', Stargate: 'stargate', Robotron: 'robotron', Joust: 'joust', Sinistar: 'sinistar', 'Q*bert': 'qbert', 'Pac-Man': 'pacman' };
const NAMES = /(Defender|Stargate|Robotron|Joust|Sinistar|Q\*bert|Pac-Man)/;

/** Cut text at the first mention of each game, except the one whose page this is. A piece with a page is to be a link. */
export function mentions(text: string, here?: string): { text: string; page?: string }[] {
  const seen = new Set([here]);
  return text.split(NAMES).filter(Boolean).map((part) => {
    const page = Object.hasOwn(PAGES, part) ? PAGES[part] : undefined;
    if (!page || seen.has(page)) return { text: part };
    seen.add(page);
    return { text: part, page };
  });
}

/** The same text for the page, with a link to each game it mentions. */
export const withGames = (text: string, here?: string): (string | HTMLAnchorElement)[] => mentions(text, here).map(({ text, page }) => {
  if (!page) return text;
  const a = document.createElement('a');
  a.href = `${import.meta.env.BASE_URL}${page}/`;
  a.textContent = text;
  return a;
});
