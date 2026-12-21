import fs from 'fs';
import path from 'path';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const BASE_PATH = (process.env.BASE_PATH || '/davidallen-replica').replace(/\/+$/, '');
const SITE_ORIGIN = (process.env.SITE_URL || 'https://dac-admin.github.io').replace(/\/+$/, '');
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

// 1. Verify zero local media files in dist/
const localMedia = files.filter((f) => MEDIA_EXTS.has(path.extname(f).toLowerCase()));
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

  // The GitHub Pages copy is a demo: keep it out of search results so it can't compete with davidallen.com.
  // robots.txt must keep allowing crawling, or search engines never see this tag.
  html = html.replace(/<meta\s+name="robots"[^>]*>/gi, '');
  html = html.replace(/<head>/i, '<head><meta name="robots" content="noindex, nofollow">');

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
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='8' fill='%231357AA'/%3E%3Cpath d='M16 16h32v32H16z' fill='none' stroke='%23ffffff' stroke-width='4'/%3E%3Cpath d='M16 16l32 32M48 16L16 48' stroke='%23ffffff' stroke-width='4'/%3E%3C/svg%3E" />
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
    a { display: inline-block; background: #E63947; color: #fff; text-decoration: none; padding: 0.8rem 1.6rem; border-radius: 3px; font-weight: 600; }
    a:hover { background: #da2d3b; }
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
    const sub = href.slice(BASE_PATH.length).replace(/^\/+|\/+$/g, '').toLowerCase();
    const target = sub ? path.join(DIST_DIR, sub, 'index.html') : path.join(DIST_DIR, 'index.html');
    const direct = sub ? path.join(DIST_DIR, sub) : path.join(DIST_DIR, 'index.html');
    if (!fs.existsSync(target) && !fs.existsSync(direct)) {
      brokenLinks.push({ file: path.relative(DIST_DIR, file), href });
    }
  }
  for (const m of html.matchAll(/<img[^>]+src="([^"]*)"/gi)) {
    if (m[1].includes('davidallen.com/wp-content/')) wpLeaks++;
  }
}

console.log(`Prepared GitHub Pages output in dist/ for ${FULL_BASE}/`);
console.log({
  htmlFilesRewritten: rewrittenCount,
  localMediaInDist: localMedia.length,
  unprefixedInternalLinks: unprefixedLinks.length,
  brokenInternalLinks: brokenLinks.length,
  wpContentImgLeaks: wpLeaks,
});
if (unprefixedLinks.length || brokenLinks.length || wpLeaks) {
  console.error('UNPREFIXED:', unprefixedLinks.slice(0, 10));
  console.error('BROKEN:', brokenLinks.slice(0, 10));
  process.exit(1);
}
