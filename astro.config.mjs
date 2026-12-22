import { defineConfig, envField } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { isExcludedFromSearch } from './scripts/search-exclusions.mjs';

const siteUrl = process.env.SITE_URL || 'https://davidallen.com';
const basePath = process.env.BASE_PATH || '/';
const base = basePath.replace(/\/+$/, '');

// Short or older addresses people may still type or have linked.
const redirects = {
  '/about': '/about-us/',
  '/award': '/awards/',
  '/blog': '/category/blog/',
  // No project is tagged carpet, so the old gallery address opens the service page
  '/category/carpet-resilient-flooring': '/carpet-resilient-flooring/',
  '/contact': '/contact-us/',
  '/estimates': '/estimates-bidding/',
  '/gallery': '/projects/',
  '/industry': '/industries/',
  '/locations': '/office-locations/',
  '/news': '/category/company-news/',
  '/privacy': '/privacy-policy/',
  '/project': '/project-locations/',
  '/sample': '/terrazzo-samples-gallery/',
  '/services': '/our-work/',
  '/state': '/states/',
  '/terms-of-service': '/terms/',
  '/testimonial': '/testimonials/',
};

export default defineConfig({
  site: siteUrl,
  base: basePath,
  output: 'static',
  trailingSlash: 'always',
  compressHTML: true,
  build: {
    inlineStylesheets: 'always',
    format: 'directory',
  },
  redirects: Object.fromEntries(Object.entries(redirects).map(([from, to]) => [from, `${base}${to}`])),
  env: {
    // Build settings. All are public (they end up in the pages) and all are off unless set.
    schema: {
      // Set to true for launch. Until then every page is tagged noindex, nofollow.
      ALLOW_INDEXING: envField.boolean({ context: 'client', access: 'public', default: false }),
      // Address the contact and estimate forms post to. Unset: the forms say they are a demo and send nothing.
      FORM_ENDPOINT: envField.string({ context: 'client', access: 'public', optional: true, url: true }),
      // Google Analytics 4 measurement ID (G-...). Unset: no analytics code is added.
      GA_MEASUREMENT_ID: envField.string({ context: 'client', access: 'public', optional: true, startsWith: 'G-' }),
    },
  },
  integrations: [
    sitemap({
      filter: (page) => !isExcludedFromSearch(new URL(page).pathname.slice(base.length)),
    }),
  ],
});
