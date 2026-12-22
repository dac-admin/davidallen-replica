/** Pages that exist but do not belong in search results: left out of the sitemap and always tagged noindex. */
const EXCLUDED = [
  /^\/author\//,
  /^\/category\/uncategorized\//,
  /^\/(job-dashboard|post-a-job|sample-page|terrazo|thank-you)\/$/,
];

/** @param {string} pathname Page path without the site's base path, e.g. "/terrazo/" */
export const isExcludedFromSearch = (pathname) => EXCLUDED.some((re) => re.test(pathname));
