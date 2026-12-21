import { Marked } from 'marked';
import { resolveAsset, buildDriveSrcSet, isDriveImageUrl } from '@/lib/assets';

function rewriteInternalUrl(href: string): string {
  if (!href) return '#';
  const trimmed = href.trim();
  if (/^https?:\/\/(www\.)?davidallen\.com\//i.test(trimmed)) {
    const path = trimmed.replace(/^https?:\/\/(www\.)?davidallen\.com/i, '');
    return path || '/';
  }
  return trimmed;
}

const markedInstance = new Marked({
  gfm: true,
  breaks: false,
});

const renderer = {
  image({ href, title, text }: { href: string; title?: string | null; text: string }) {
    const asset = resolveAsset(href || '');
    const cdnUrl = asset.cdnUrl;
    if (!cdnUrl) return '';
    const alt = (text || asset.alt || 'David Allen Company specialty flooring').replace(/"/g, '&quot;');
    const titleAttr = title ? ` title="${title.replace(/"/g, '&quot;')}"` : '';
    const w = asset.width || 1200;
    const h = asset.height || 800;
    const isDrive = isDriveImageUrl(cdnUrl);
    const mayHaveAlpha = /\.(png|gif|svg)$/i.test(asset.filename || asset.originalUrl || '');
    const src = isDrive && !mayHaveAlpha ? `${cdnUrl}=w1200-rw` : cdnUrl;
    const srcset = isDrive && !mayHaveAlpha ? ` srcset="${buildDriveSrcSet(cdnUrl, [480, 800, 1200])}" sizes="(max-width: 768px) 100vw, 860px"` : '';
    return `<figure class="prose-figure"><img src="${src}"${srcset} alt="${alt}"${titleAttr} width="${w}" height="${h}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />${title ? `<figcaption>${title}</figcaption>` : ''}</figure>`;
  },
  link({ href, title, tokens }: { href: string; title?: string | null; tokens: unknown[] }) {
    const cleanHref = rewriteInternalUrl(href || '');
    const titleAttr = title ? ` title="${title.replace(/"/g, '&quot;')}"` : '';
    const isExternal = /^https?:\/\//i.test(cleanHref);
    const relAttr = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
    // @ts-ignore - marked renderer context provides parser
    const text = this.parser.parseInline(tokens);
    return `<a href="${cleanHref}"${titleAttr}${relAttr}>${text}</a>`;
  },
  table(token: unknown) {
    // Use default table rendering wrapped in responsive container
    // @ts-ignore
    const header = token.header
      // @ts-ignore
      .map((cell) => `<th>${this.parser.parseInline(cell.tokens)}</th>`)
      .join('');
    // @ts-ignore
    const body = token.rows
      // @ts-ignore
      .map((row) => `<tr>${row.map((cell) => `<td>${this.parser.parseInline(cell.tokens)}</td>`).join('')}</tr>`)
      .join('');
    return `<div class="table-wrap"><table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table></div>`;
  },
};

markedInstance.use({ renderer });

export function renderMarkdown(md: string): string {
  if (!md) return '';
  return markedInstance.parse(md) as string;
}

/**
 * Rewrite raw HTML strings (e.g. scraped page snippets) so all image tags point to Drive CDN
 * and all davidallen.com links become local relative paths.
 */
export function sanitizeAndRewriteHtml(html: string): string {
  if (!html) return '';
  return html
    .replace(/https?:\/\/(www\.)?davidallen\.com\/wp-content\/uploads\/[^"'\s)>]+/gi, (match) => {
      const asset = resolveAsset(match);
      return asset.cdnUrl
        ? (isDriveImageUrl(asset.cdnUrl) ? `${asset.cdnUrl}=w1200-rw` : asset.cdnUrl)
        : '';
    })
    .replace(/href=["']https?:\/\/(www\.)?davidallen\.com(\/[^"']*)?["']/gi, (_m, _w, p) => {
      return `href="${p || '/'}"`;
    });
}
