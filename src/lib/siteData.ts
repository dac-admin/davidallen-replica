import moreWorkData from '@/data/more-work.json';
import rawSiteData from '@/data/site-data.json';
import projectPhotos from '@/data/project-photos.json';

export interface MediaItem {
  url: string;
  alt?: string;
  width?: number | null;
  height?: number | null;
}

export interface TaxRef {
  slug: string;
  name: string;
}

export interface ProjectItem {
  slug: string;
  path: string;
  title: string;
  seoTitle: string;
  metaDescription: string;
  location: string;
  date?: string;
  heroImage: string;
  gallery: MediaItem[];
  paragraphs: string[];
  lists: string[][];
  categories: TaxRef[];
  industries: TaxRef[];
  states: TaxRef[];
  relatedAwards: Array<{ slug: string; name: string; href: string }>;
}

export interface AwardItem {
  slug: string;
  path: string;
  title: string;
  seoTitle: string;
  metaDescription: string;
  year: string;
  heroImage: string;
  gallery: MediaItem[];
  paragraphs: string[];
  relatedProjects: Array<{ slug: string; name: string; href: string }>;
}

export interface TestimonialItem {
  slug: string;
  path: string;
  title: string;
  author: string;
  seoTitle: string;
  metaDescription: string;
  paragraphs: string[];
  relatedProjects: Array<{ slug: string; name: string; href: string }>;
}

export interface SampleItem {
  slug: string;
  path: string;
  title: string;
  seoTitle: string;
  metaDescription: string;
  heroImage: string;
  gallery: MediaItem[];
  paragraphs: string[];
}

export interface TaxonomyRoute {
  kind: 'category' | 'industry' | 'state' | 'author';
  slug: string;
  pageNum: number;
  path: string;
  title: string;
  seoTitle: string;
  metaDescription: string;
  robots: string;
  linkedPaths: string[];
}

export interface CorePageSection {
  headings: string[];
  paragraphs: string[];
  lists: string[][];
  buttons: Array<{ text: string; href: string }>;
}

export interface CorePageData {
  path: string;
  pageType: string;
  title: string;
  seoTitle: string;
  metaDescription: string;
  robots: string;
  canonicalPath: string;
  heroImage: string;
  images: MediaItem[];
  sections: CorePageSection[];
  links: Array<{ text: string; href: string }>;
}

interface SiteDataSchema {
  generatedAt: string;
  totalCrawledUrls: number;
  projects: ProjectItem[];
  awards: AwardItem[];
  testimonials: TestimonialItem[];
  samples: SampleItem[];
  taxonomyRoutes: TaxonomyRoute[];
  corePages: Record<string, CorePageData>;
}

const data = rawSiteData as unknown as SiteDataSchema;

// Main photo per project, as set on davidallen.com (the crawl had picked the first gallery photo for many)
const photos = projectPhotos as Record<string, string>;
const projects = (data.projects || []).map((p) => (photos[p.slug] ? { ...p, heroImage: photos[p.slug] } : p));

export function getProjects(): ProjectItem[] {
  return projects;
}

export function getAwards(): AwardItem[] {
  return data.awards || [];
}

export function getTestimonials(): TestimonialItem[] {
  return data.testimonials || [];
}

export function getSamples(): SampleItem[] {
  return data.samples || [];
}

export interface MoreWork {
  title: string;
  city: string;
  work: string[];
  award?: { title: string; year: string; url: string };
}

// Finished jobs with no project page or photos yet, by state
const moreWork = moreWorkData as Record<string, MoreWork[]>;
export const getMoreWork = (state: string): MoreWork[] => moreWork[state] || [];

// States known only from that list get a page of their own
const extraStates: TaxonomyRoute[] = Object.keys(moreWork)
  .filter((slug) => !(data.taxonomyRoutes || []).some((r) => r.kind === 'state' && r.slug === slug))
  .map((slug) => {
    const name = slug.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
    return {
      kind: 'state',
      slug,
      pageNum: 1,
      path: `/state/${slug}/`,
      title: `${name} Commercial Flooring Projects`,
      seoTitle: `${name} Flooring Projects | David Allen`,
      metaDescription: `See where David Allen Company has installed commercial flooring in ${name}, including ${moreWork[slug][0].title} in ${moreWork[slug][0].city}.`,
      robots: 'index, follow',
      linkedPaths: [],
    } as TaxonomyRoute;
  });

export function getTaxonomyRoutes(): TaxonomyRoute[] {
  return [...(data.taxonomyRoutes || []), ...extraStates];
}

export function getCorePage(pagePath: string): CorePageData | undefined {
  const key = pagePath.toLowerCase();
  return data.corePages?.[key];
}

export function getAllCorePages(): Record<string, CorePageData> {
  return data.corePages || {};
}

export function trimExcerpt(text: string | undefined, maxLen = 145): string | undefined {
  if (!text) return undefined;
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen).replace(/\s+\S*$/, '').replace(/[,;:\-–—\s]+$/, '');
  return `${cut}…`;
}
