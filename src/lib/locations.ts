import raw from '@/data/locations.json';
import { getAwards, getProjects, trimExcerpt, type AwardItem, type ProjectItem } from '@/lib/siteData';

export interface Office {
  id: string;
  label: string;
  name: string;
  phone: string;
  street?: string;
  city?: string;
  region?: string;
  zip?: string;
  /** Address confirmed by a second current source. Only these get directions and LocalBusiness data. */
  verified: boolean;
  /** Google Business Profile */
  profile?: string;
  states: string[];
  cities: string[];
}

export interface TextSection {
  heading: string;
  paragraphs: string[];
}

export interface StateContent {
  offices: string[];
  awards: string[];
  sections: TextSection[];
}

export interface City extends StateContent {
  slug: string;
  name: string;
  state: string;
  seoTitle: string;
  metaDescription: string;
  h1: string;
  heroProject: string;
  projects: string[];
}

const data = raw as unknown as { offices: Office[]; states: Record<string, StateContent>; cities: City[] };

export const offices = data.offices;
export const cities = data.cities;
export const cityPath = (c: City) => `/locations/${c.slug}/`;
export const getStateContent = (slug: string): StateContent | undefined => data.states[slug];
export const getOffices = (ids: string[]) => ids.map((id) => offices.find((o) => o.id === id)!);
export const getCityProjects = (c: City): ProjectItem[] => c.projects.map((slug) => getProjects().find((p) => p.slug === slug)!);
export const getAwardsBySlug = (slugs: string[]): AwardItem[] => slugs.map((slug) => getAwards().find((a) => a.slug === slug)!);
export const heroOf = (c: City) => getProjects().find((p) => p.slug === c.heroProject)?.heroImage;

const STATE_ABBR: Record<string, string> = {
  alabama: 'AL', dc: 'DC', florida: 'FL', georgia: 'GA', kentucky: 'KY', maryland: 'MD',
  'north-carolina': 'NC', oklahoma: 'OK', 'south-carolina': 'SC', virginia: 'VA',
};
// Spelling slips in the crawled place names
const PLACE_FIX: Record<string, string> = { Bethseda: 'Bethesda', Charelston: 'Charleston' };
const FACT = /^(Project Type|Industry|Location|Project Status|Awards?):/;
const isPlace = (p?: string) => !!p && p.length < 30 && !FACT.test(p) && !/\d/.test(p);

/** City and state of a project. Many pages give the city only as their first line. */
export function projectPlace(p: ProjectItem): string {
  if (p.location.includes(',')) return p.location;
  const state = p.states[0];
  if (state?.slug === 'dc') return 'Washington, DC';
  // "Jade Beach" is the building, not a town
  if (p.slug !== 'jade-beach-condos' && isPlace(p.paragraphs[0]) && state) {
    const place = p.paragraphs[0].trim();
    return `${PLACE_FIX[place] || place}, ${STATE_ABBR[state.slug]}`;
  }
  return p.location || state?.name || '';
}

/** First real sentence about the project, if its page has one */
export function projectExcerpt(p: ProjectItem): string | undefined {
  const text = p.paragraphs.find((t) => t.length > 45 && !FACT.test(t) && !/^(We all get letters|Excerpt taken|1st Place|National Terrazzo)/.test(t));
  return trimExcerpt(text, 140);
}

export function officeSchema(o: Office): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    '@id': `https://davidallen.com/office-locations/#${o.id}`,
    name: o.name,
    url: `https://davidallen.com/office-locations/#${o.id}`,
    telephone: `+1-${o.phone.replace(/[^0-9]+/g, '-').replace(/^-|-$/g, '')}`,
    email: 'info@davidallen.com',
    address: {
      '@type': 'PostalAddress',
      streetAddress: o.street,
      addressLocality: o.city,
      addressRegion: o.region,
      postalCode: o.zip,
      addressCountry: 'US',
    },
    ...(o.profile ? { hasMap: o.profile } : {}),
    parentOrganization: { '@id': 'https://davidallen.com/#organization' },
  };
}
