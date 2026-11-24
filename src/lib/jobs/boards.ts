/**
 * Job boards and career sites the owner searches by hand, opened in a new tab with the current keywords and
 * place. The app never scrapes them (most forbid it, several block robots): the owner reads the ads there, then
 * adds the good ones with "Add a job" (paste the ad, or the link when the page is public).
 *
 * URL formats checked on 2026-11-24. Sites marked `searchable: false` have no URL search (a form or a login):
 * their button opens the home page.
 */

export type BoardRegion = "MA" | "FR" | "INTL";

export interface JobBoard {
  id: string;
  name: string;
  region: BoardRegion;
  homeUrl: string;
  /** Builds the search URL, or null when the site has no URL search. */
  search: ((q: string, place: string) => string) | null;
  note?: string;
}

const enc = encodeURIComponent;
const lower = (s: string) => s.trim().toLowerCase();

/** ReKrute filters by numeric region id. */
const REKRUTE_REGIONS: Record<string, number> = { casablanca: 4, rabat: 12 };
/** MarocAnnonces filters by numeric city id. */
const MAROCANNONCES_CITIES: Record<string, number> = { casablanca: 563, rabat: 590 };

function idFor(table: Record<string, number>, place: string): number | null {
  const p = lower(place);
  const key = Object.keys(table).find((k) => p.includes(k));
  return key ? table[key] : null;
}

export const JOB_BOARDS: JobBoard[] = [
  { id: "linkedin", name: "LinkedIn Jobs", region: "INTL", homeUrl: "https://www.linkedin.com/jobs/", search: (q, place) => `https://www.linkedin.com/jobs/search/?keywords=${enc(q)}${place ? `&location=${enc(place)}` : ""}` },
  { id: "indeed-ma", name: "Indeed Maroc", region: "MA", homeUrl: "https://ma.indeed.com/", search: (q, place) => `https://ma.indeed.com/jobs?q=${enc(q)}${place ? `&l=${enc(place)}` : ""}` },
  {
    id: "rekrute",
    name: "ReKrute",
    region: "MA",
    homeUrl: "https://www.rekrute.com/",
    search: (q, place) => {
      const region = idFor(REKRUTE_REGIONS, place);
      return `https://www.rekrute.com/offres.html?s=3&p=1&o=1&query=${enc(q)}&keyword=${enc(q)}${region ? `&regionId%5B%5D=${region}` : ""}`;
    },
  },
  { id: "emploi-ma", name: "Emploi.ma", region: "MA", homeUrl: "https://www.emploi.ma/", search: (q) => `https://www.emploi.ma/recherche-jobs-maroc/${enc(q)}` },
  {
    id: "marocannonces",
    name: "MarocAnnonces",
    region: "MA",
    homeUrl: "https://www.marocannonces.com/",
    search: (q, place) => {
      const city = idFor(MAROCANNONCES_CITIES, place);
      return `https://www.marocannonces.com/maroc/offres-emploi-b309.html?kw=${enc(q)}${city ? `&ville=${city}` : ""}`;
    },
  },
  { id: "wetech", name: "WeTech", region: "MA", homeUrl: "https://www.wetech.ma/", search: (q, place) => `https://www.wetech.ma/q-offres/?Motcle=${enc(q)}${place ? `&Ville=${enc(place)}` : ""}` },
  { id: "indeed-fr", name: "Indeed France", region: "FR", homeUrl: "https://fr.indeed.com/", search: (q, place) => `https://fr.indeed.com/jobs?q=${enc(q)}${place ? `&l=${enc(place)}` : ""}` },
  { id: "wttj", name: "Welcome to the Jungle", region: "FR", homeUrl: "https://www.welcometothejungle.com/fr", search: (q) => `https://www.welcometothejungle.com/fr/jobs?query=${enc(q)}` },
  { id: "hellowork", name: "HelloWork", region: "FR", homeUrl: "https://www.hellowork.com/fr-fr/", search: (q, place) => `https://www.hellowork.com/fr-fr/emploi/recherche.html?k=${enc(q)}${place ? `&l=${enc(place)}` : ""}` },
  { id: "glassdoor", name: "Glassdoor", region: "INTL", homeUrl: "https://www.glassdoor.fr/", search: (q) => `https://www.glassdoor.fr/Emploi/emplois.htm?sc.keyword=${enc(q)}` },
  { id: "open", name: "OPEN careers", region: "FR", homeUrl: "https://open.wd103.myworkdayjobs.com/fr-FR/OPEN", search: (q) => `https://open.wd103.myworkdayjobs.com/fr-FR/OPEN?q=${enc(q)}` },
  { id: "dxc", name: "DXC careers", region: "MA", homeUrl: "https://dxc-career.talent-soft.com/accueil.aspx?LCID=1036", search: null, note: "Search with the form on the site." },
  { id: "aiapply", name: "AIApply", region: "INTL", homeUrl: "https://aiapply.co/", search: null, note: "An application tool (sign-in needed), not a job board." },
];

export const BOARD_REGION_LABELS: Record<BoardRegion, string> = { MA: "Morocco", FR: "France", INTL: "International" };

/** The link for a board: a search with the keywords (and place when the site supports it), else its home page. */
export function boardUrl(board: JobBoard, query: string, place: string): string {
  const q = query.trim();
  return board.search && q ? board.search(q, place.trim()) : board.homeUrl;
}
