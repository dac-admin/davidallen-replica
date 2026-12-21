import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { resolveAsset, isDriveImageUrl } from '@/lib/assets';

const DATA_DIR = path.resolve(process.cwd(), 'src/data');

export interface JobListing {
  title: string;
  slug: string;
  canonicalPath: string;
  department: string;
  location: string;
  city?: string;
  state?: string;
  postalCode?: string;
  office?: string;
  employmentType: string;
  employmentTypeLabel: string;
  workMode?: string;
  travelRequired?: string;
  experienceLevel?: string;
  datePosted: string;
  validThrough?: string;
  compensationSummary?: string;
  seoTitle: string;
  metaDescription: string;
  summary: string;
  applyEmail?: string;
  applyPhone?: string;
  applyUrl?: string;
  featured?: boolean;
  jsonLd: Record<string, unknown>;
  bodyMarkdown: string;
}

export interface BlogPost {
  title: string;
  slug: string;
  canonicalPath: string;
  publishDate: string;
  updatedDate?: string;
  author: string;
  categories: string[];
  primaryTopic: string;
  tags: string[];
  seoTitle: string;
  metaDescription: string;
  excerpt: string;
  featuredImage?: string;
  featuredImageAlt?: string;
  readingTimeMinutes?: number;
  ctaHeading?: string;
  ctaText?: string;
  ctaHref?: string;
  jsonLd?: Record<string, unknown>;
  bodyMarkdown: string;
}

export interface SeoEntry {
  path?: string;
  canonicalPath?: string;
  title?: string;
  seoTitle?: string;
  metaDescription?: string;
  description?: string;
  h1?: string;
  primaryH1?: string;
  ogImage?: string;
  keywords?: string[];
}

export interface CrawledPage {
  url: string;
  path: string;
  type?: string;
  title?: string;
  h1?: string;
  metaDescription?: string;
  headings?: Array<{ level: string; text: string }>;
  paragraphs?: string[];
  lists?: string[][];
  images?: Array<{ src: string; alt?: string; width?: number; height?: number }>;
  links?: Array<{ href: string; text?: string }>;
  bodyText?: string;
  bodyHtml?: string;
  categories?: string[];
  industries?: string[];
  states?: string[];
  location?: string;
  featuredImage?: string;
  [key: string]: unknown;
}

function readJsonSafe<T>(filename: string, fallback: T): T {
  const full = path.join(DATA_DIR, filename);
  if (!fs.existsSync(full)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

export function normalizePath(p: string): string {
  if (!p) return '/';
  let clean = p.trim();
  if (/^https?:\/\//i.test(clean)) {
    try {
      clean = new URL(clean).pathname;
    } catch {
      clean = '/';
    }
  }
  clean = clean.split('?')[0].split('#')[0];
  if (!clean.startsWith('/')) clean = `/${clean}`;
  if (!clean.endsWith('/') && !clean.includes('.')) clean = `${clean}/`;
  return clean.toLowerCase();
}

let cachedJobs: JobListing[] | null = null;
export function getJobs(): JobListing[] {
  if (cachedJobs) return cachedJobs;
  const raw = readJsonSafe<{ jobs?: JobListing[] } | JobListing[]>('jobs.json', { jobs: [] });
  cachedJobs = Array.isArray(raw) ? raw : (raw.jobs || []);
  return cachedJobs;
}

let cachedBlogs: BlogPost[] | null = null;
export function getBlogPosts(): BlogPost[] {
  if (cachedBlogs) return cachedBlogs;
  const blogDir = path.join(DATA_DIR, 'blog');
  if (!fs.existsSync(blogDir)) {
    cachedBlogs = [];
    return cachedBlogs;
  }
  const files = fs.readdirSync(blogDir).filter((f) => f.endsWith('.md'));
  const posts: BlogPost[] = [];
  for (const file of files) {
    const raw = fs.readFileSync(path.join(blogDir, file), 'utf8');
    const parsed = matter(raw);
    const d = parsed.data as Partial<BlogPost>;
    const slug = d.slug || file.replace(/\.md$/, '');
    const jsonLd = d.jsonLd ? { ...d.jsonLd } : undefined;
    if (jsonLd && typeof jsonLd.image === 'string' && jsonLd.image) {
      const resolved = resolveAsset(jsonLd.image);
      if (resolved.cdnUrl) {
        jsonLd.image = isDriveImageUrl(resolved.cdnUrl) ? `${resolved.cdnUrl}=w1200-rw` : resolved.cdnUrl;
      }
    }
    posts.push({
      title: d.title || slug,
      slug,
      canonicalPath: d.canonicalPath || `/${slug}/`,
      publishDate: d.publishDate || '2026-01-01',
      updatedDate: d.updatedDate || d.publishDate,
      author: d.author || 'David Allen Company',
      categories: Array.isArray(d.categories) ? d.categories : ['Blog'],
      primaryTopic: d.primaryTopic || 'Commercial Flooring',
      tags: Array.isArray(d.tags) ? d.tags : [],
      seoTitle: d.seoTitle || d.title || slug,
      metaDescription: d.metaDescription || d.excerpt || '',
      excerpt: d.excerpt || d.metaDescription || '',
      featuredImage: d.featuredImage || '',
      featuredImageAlt: d.featuredImageAlt || d.title || '',
      readingTimeMinutes: d.readingTimeMinutes || 5,
      ctaHeading: d.ctaHeading,
      ctaText: d.ctaText,
      ctaHref: d.ctaHref || '/estimates-bidding/',
      jsonLd,
      bodyMarkdown: parsed.content.trim(),
    });
  }
  posts.sort((a, b) => (b.publishDate || '').localeCompare(a.publishDate || ''));
  cachedBlogs = posts;
  return cachedBlogs;
}

let cachedSeoMap: Map<string, SeoEntry> | null = null;
export function getSeoForPath(urlPath: string): SeoEntry | undefined {
  if (!cachedSeoMap) {
    cachedSeoMap = new Map();
    const raw = readJsonSafe<unknown>('seo-metadata.json', {});
    const entries: SeoEntry[] = [];
    if (Array.isArray(raw)) {
      entries.push(...(raw as SeoEntry[]));
    } else if (raw && typeof raw === 'object') {
      const obj = raw as Record<string, unknown>;
      if (Array.isArray(obj.pages)) {
        entries.push(...(obj.pages as SeoEntry[]));
      } else if (obj.byPath && typeof obj.byPath === 'object') {
        for (const [k, v] of Object.entries(obj.byPath as Record<string, SeoEntry>)) {
          entries.push({ ...v, path: v.path || k });
        }
      } else {
        for (const [k, v] of Object.entries(obj)) {
          if (v && typeof v === 'object' && !Array.isArray(v)) {
            entries.push({ ...(v as SeoEntry), path: (v as SeoEntry).path || k });
          }
        }
      }
    }
    for (const entry of entries) {
      const key = normalizePath(entry.canonicalPath || entry.path || '');
      if (key) cachedSeoMap.set(key, entry);
    }
  }
  return cachedSeoMap.get(normalizePath(urlPath));
}

let cachedPages: CrawledPage[] | null = null;
export function getCrawledPages(): CrawledPage[] {
  if (cachedPages) return cachedPages;
  const raw = readJsonSafe<unknown>('pages-content.json', []);
  if (Array.isArray(raw)) {
    cachedPages = raw as CrawledPage[];
  } else if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.pages)) {
      cachedPages = obj.pages as CrawledPage[];
    } else {
      cachedPages = Object.entries(obj)
        .filter(([, v]) => v && typeof v === 'object')
        .map(([k, v]) => ({ path: k, ...(v as CrawledPage) }));
    }
  } else {
    cachedPages = [];
  }
  return cachedPages;
}

export function getCrawledPageByPath(urlPath: string): CrawledPage | undefined {
  const target = normalizePath(urlPath);
  return getCrawledPages().find((p) => normalizePath(p.path || p.url || '') === target);
}
