import fs from 'fs';
import path from 'path';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const BASE_PATH = (process.env.BASE_PATH || '/davidallen-replica').replace(/\/+$/, '');
const SITE_ORIGIN = (process.env.SITE_URL || 'https://dac-admin.github.io').replace(/\/+$/, '');
const ALLOW_INDEXING = process.env.ALLOW_INDEXING === 'true';
const FULL_BASE = `${SITE_ORIGIN}${BASE_PATH}`;

const MEDIA_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.ico', '.mp4', '.webm', '.mov', '.pdf', '.woff', '.woff2', '.ttf', '.otf', '.avif']);

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

if (!BASE_PATH || BASE_PATH === '/') {
  console.log('No subpath BASE_PATH set; skipping subpath rewrite.');
  process.exit(0);
}

const files = walk(DIST_DIR);

// 1. Verify zero local photos or videos in dist/ (the tab icon, the site's own web fonts, the homepage slideshow and the map's terrazzo are allowed)
const isAllowedLocal = (f) => path.relative(DIST_DIR, f) === 'favicon.ico' || path.extname(f).toLowerCase() === '.woff2' || ['slideshow', 'terrazzo'].includes(path.relative(DIST_DIR, path.dirname(f)));
const localMedia = files.filter((f) => MEDIA_EXTS.has(path.extname(f).toLowerCase()) && !isAllowedLocal(f));
if (localMedia.length > 0) {
  console.error('ERROR: Local media files found in dist/:', localMedia);
  process.exit(1);
}

const htmlFiles = files.filter((f) => f.endsWith('.html'));
let rewrittenCount = 0;

for (const file of htmlFiles) {
  let html = fs.readFileSync(file, 'utf8');

  // Rewrite root-relative href="/..." and action="/..." (skip protocol-relative "//" and already prefixed BASE_PATH)
  html = html.replace(/\b(href|action)="\/(?!\/)/g, (match, attr) => {
    return `${attr}="${BASE_PATH}/`;
  });

  // Deduplicate accidental double prefix if Astro already prefixed any route
  const doublePrefix = `${BASE_PATH}${BASE_PATH}/`;
  while (html.includes(doublePrefix)) {
    html = html.split(doublePrefix).join(`${BASE_PATH}/`);
  }
  const doubleExact = `"${BASE_PATH}${BASE_PATH}"`;
  while (html.includes(doubleExact)) {
    html = html.split(doubleExact).join(`"${BASE_PATH}/"`);
  }

  // Update canonical and og:url to GitHub Pages URL
  html = html.replace(
    /(<link\s+rel="canonical"\s+href=")https:\/\/davidallen\.com(\/[^"]*")/gi,
    `$1${FULL_BASE}$2`
  );
  html = html.replace(
    /(<meta\s+property="og:url"\s+content=")https:\/\/davidallen\.com(\/[^"]*")/gi,
    `$1${FULL_BASE}$2`
  );

  // Unless the site was built for launch (ALLOW_INDEXING=true), keep every page out of search results so a demo
  // can't compete with davidallen.com. robots.txt must keep allowing crawling, or search engines never see this tag.
  if (!ALLOW_INDEXING) {
    html = html.replace(/<meta\s+name="robots"[^>]*>/gi, '');
    html = html.replace(/<head>|(?<=<!doctype html>)(?!\s*<html)/i, (m) => `${m}<meta name="robots" content="noindex, nofollow">`);
  }

  fs.writeFileSync(file, html, 'utf8');
  rewrittenCount++;
}

// 2. Update robots.txt sitemap reference
const robotsPath = path.join(DIST_DIR, 'robots.txt');
fs.writeFileSync(
  robotsPath,
  `User-agent: *\nAllow: /\n\nSitemap: ${FULL_BASE}/sitemap-index.xml\n`,
  'utf8'
);

// 3. Add .nojekyll for GitHub Pages
fs.writeFileSync(path.join(DIST_DIR, '.nojekyll'), '', 'utf8');

// 4. Add branded 404.html with automatic uppercase->lowercase path redirect (e.g. /state/Florida/ -> /state/florida/)
const notFoundHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Page Not Found | David Allen Company</title>
  <meta name="robots" content="noindex" />
  <link rel="icon" href="${BASE_PATH}/favicon.ico" sizes="any" />
  <script>
    (function () {
      var p = window.location.pathname;
      var lower = p.toLowerCase();
      if (p !== lower) {
        window.location.replace(lower + window.location.search + window.location.hash);
      }
    })();
  </script>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; background: #f7f7f7; color: #333; display: flex; min-height: 100vh; align-items: center; justify-content: center; padding: 2rem; }
    .box { max-width: 560px; background: #fff; border-top: 4px solid #1357AA; padding: 2.5rem; border-radius: 4px; box-shadow: 0 8px 28px rgba(19,87,170,0.12); text-align: center; }
    h1 { color: #1357AA; margin: 0 0 0.75rem; font-family: Georgia, serif; font-weight: 400; }
    p { color: #4a4a4a; line-height: 1.6; margin: 0 0 1.5rem; }
    a { display: inline-block; background: #1357aa; color: #fff; text-decoration: none; padding: 0.8rem 1.6rem; border-radius: 3px; font-weight: 600; }
    a:hover { background: #0e4385; }
  </style>
</head>
<body>
  <main class="box">
    <h1>Page Not Found</h1>
    <p>The page you requested could not be found. Return to the David Allen Company homepage to explore our commercial terrazzo, tile, stone, and specialty flooring projects.</p>
    <a href="${BASE_PATH}/">Return to Homepage</a>
  </main>
</body>
</html>
`;
fs.writeFileSync(path.join(DIST_DIR, '404.html'), notFoundHtml, 'utf8');

// 5. Strict verification across all 296 HTML files
let unprefixedLinks = [];
let brokenLinks = [];
let wpLeaks = 0;

for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  for (const m of html.matchAll(/\bhref="(\/[^"#?]*)"/gi)) {
    const href = m[1];
    if (href.startsWith('//')) continue;
    if (!href.startsWith(`${BASE_PATH}/`) && href !== BASE_PATH) {
      unprefixedLinks.push({ file: path.relative(DIST_DIR, file), href });
      continue;
    }
    const sub = href.slice(BASE_PATH.length).replace(/^\/+|\/+$/g, '');
    const target = sub ? path.join(DIST_DIR, sub, 'index.html') : path.join(DIST_DIR, 'index.html');
    const direct = sub ? path.join(DIST_DIR, sub) : path.join(DIST_DIR, 'index.html');
    if (!fs.existsSync(target) && !fs.existsSync(direct)) {
      brokenLinks.push({ file: path.relative(DIST_DIR, file), href });
    }
  }
  const redirect = html.match(/http-equiv="refresh" content="0;url=([^"]*)"/i);
  if (redirect && !fs.existsSync(path.join(DIST_DIR, redirect[1].slice(BASE_PATH.length), 'index.html'))) {
    brokenLinks.push({ file: path.relative(DIST_DIR, file), href: redirect[1] });
  }
  for (const m of html.matchAll(/<img[^>]+src="([^"]*)"/gi)) {
    if (m[1].includes('davidallen.com/wp-content/')) wpLeaks++;
  }
}

// 6. Every sitemap address must be a real page that names itself as canonical and, on a launch build, is not noindex
const sitemapProblems = [];
const sitemapUrls = files
  .filter((f) => /sitemap-\d+\.xml$/.test(f))
  .flatMap((f) => [...fs.readFileSync(f, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]));
for (const url of sitemapUrls) {
  const file = path.join(DIST_DIR, url.slice(FULL_BASE.length), 'index.html');
  const html = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const canonical = html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i)?.[1];
  if (canonical !== url) sitemapProblems.push({ url, canonical });
  else if (ALLOW_INDEXING && /<meta\s+name="robots"\s+content="noindex/i.test(html)) sitemapProblems.push({ url, robots: 'noindex' });
}

console.log(`Prepared GitHub Pages output in dist/ for ${FULL_BASE}/`);
console.log({
  htmlFilesRewritten: rewrittenCount,
  localMediaInDist: localMedia.length,
  unprefixedInternalLinks: unprefixedLinks.length,
  brokenInternalLinks: brokenLinks.length,
  wpContentImgLeaks: wpLeaks,
  sitemapUrls: sitemapUrls.length,
  sitemapProblems: sitemapProblems.length,
  indexingAllowed: ALLOW_INDEXING,
});
if (unprefixedLinks.length || brokenLinks.length || wpLeaks || sitemapProblems.length) {
  console.error('UNPREFIXED:', unprefixedLinks.slice(0, 10));
  console.error('BROKEN:', brokenLinks.slice(0, 10));
  console.error('SITEMAP:', sitemapProblems.slice(0, 10));
  process.exit(1);
}
