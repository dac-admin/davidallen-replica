import manifestData from '@/data/asset-manifest.json';

export interface AssetEntry {
  originalUrl: string;
  filename: string;
  type: string;
  rawDriveId?: string;
  optDriveId?: string;
  cdnUrl: string;
  viewUrl?: string;
  downloadUrl?: string;
  originalBytes?: number;
  optimizedBytes?: number;
  savingsPct?: number;
  width?: number;
  height?: number;
  alt?: string;
  usedOnPages?: string[];
}

interface AssetManifest {
  driveRootId?: string;
  driveRootUrl?: string;
  assets: AssetEntry[] | Record<string, AssetEntry>;
}

const manifest = manifestData as AssetManifest;

const assetList: AssetEntry[] = Array.isArray(manifest.assets)
  ? manifest.assets
  : Object.values(manifest.assets || {});

const byOriginalUrl = new Map<string, AssetEntry>();
const byPathname = new Map<string, AssetEntry>();
const byFilename = new Map<string, AssetEntry>();
const byBasenameNoExt = new Map<string, AssetEntry>();

function normalizePath(url: string): string {
  try {
    const u = new URL(url);
    return decodeURIComponent(u.pathname).toLowerCase();
  } catch {
    return url.split('?')[0].toLowerCase();
  }
}

function getFilename(url: string): string {
  const clean = url.split('?')[0].split('#')[0];
  const parts = clean.split('/');
  return decodeURIComponent(parts[parts.length - 1] || '').toLowerCase();
}

function stripExt(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/-\d+x\d+$/, '');
}

for (const item of assetList) {
  if (!item || !item.cdnUrl) continue;
  if (item.originalUrl) {
    byOriginalUrl.set(item.originalUrl.trim(), item);
    byOriginalUrl.set(item.originalUrl.trim().toLowerCase(), item);
    byPathname.set(normalizePath(item.originalUrl), item);
    const fn = getFilename(item.originalUrl);
    if (fn) {
      byFilename.set(fn, item);
      byBasenameNoExt.set(stripExt(fn), item);
    }
  }
  if (item.filename) {
    const fn = item.filename.toLowerCase();
    byFilename.set(fn, item);
    byBasenameNoExt.set(stripExt(fn), item);
  }
}

export function isDriveImageUrl(url: string): boolean {
  return /^https:\/\/lh3\.googleusercontent\.com\/d\/[A-Za-z0-9_-]+/.test(url);
}

/** Widths for full-width photos. Preload tags and <img> tags must share one list, or phones download the photo twice. */
const FULL_WIDTHS = [480, 640, 750, 828, 1080, 1280, 1600, 1920];

/** Phone-size full-width photos use a slightly stronger compression (l65): no visible change, about 25% fewer bytes. */
export function buildFullWidthSrcSet(baseCdnUrl: string): string {
  const clean = baseCdnUrl.replace(/=w\d+.*$/, '');
  return FULL_WIDTHS.map((w) => `${clean}=w${w}-rw${w <= 1080 ? '-l65' : ''} ${w}w`).join(', ');
}

/** Google's resizer drops transparency, so PNG, GIF and SVG files are always used at their stored size. */
export function canResize(asset: AssetEntry): boolean {
  return isDriveImageUrl(asset.cdnUrl) && asset.type !== 'svg' && !/\.(png|gif|svg)$/i.test(asset.filename || asset.originalUrl || '');
}

export function buildDriveSrcSet(baseCdnUrl: string, widths: number[]): string {
  const clean = baseCdnUrl.replace(/=w\d+.*$/, '');
  return widths.map((w) => `${clean}=w${w}-rw ${w}w`).join(', ');
}

export function buildDriveImageUrl(baseCdnUrl: string, width: number): string {
  const clean = baseCdnUrl.replace(/=w\d+.*$/, '');
  return `${clean}=w${width}-rw`;
}

/**
 * Resolves any original davidallen.com media URL, filename, or Drive CDN URL
 * strictly to its Google Drive CDN entry. Never returns local file paths.
 */
export function resolveAsset(keyOrUrl: string): AssetEntry {
  const input = (keyOrUrl || '').trim();

  if (isDriveImageUrl(input)) {
    const clean = input.replace(/=w\d+.*$/, '');
    const existing = assetList.find((a) => a.cdnUrl === clean);
    if (existing) return existing;
    return {
      originalUrl: clean,
      filename: 'drive-image',
      type: 'image',
      cdnUrl: clean,
      width: 1200,
      height: 800,
    };
  }

  const direct =
    byOriginalUrl.get(input) ||
    byOriginalUrl.get(input.toLowerCase()) ||
    byPathname.get(normalizePath(input)) ||
    byFilename.get(getFilename(input)) ||
    byBasenameNoExt.get(stripExt(getFilename(input)));

  if (direct) return direct;

  // Fallback to a verified architectural terrazzo hero photograph in manifest if a requested key wasn't found
  const fallback =
    byFilename.get('will-rogers-airport.jpg') ||
    byFilename.get('clt-airport.jpg') ||
    byFilename.get('caesarslobby.jpg') ||
    assetList.find(
      (a) =>
        a.type === 'image' &&
        isDriveImageUrl(a.cdnUrl) &&
        (a.width || 0) >= 800 &&
        !/logo|play-button|wide|icon|noun-|pixel|installers/i.test(a.filename || '')
    ) ||
    assetList.find((a) => a.type === 'image' && isDriveImageUrl(a.cdnUrl)) ||
    assetList[0];

  if (fallback) return fallback;

  return {
    originalUrl: input,
    filename: getFilename(input) || 'placeholder',
    type: 'image',
    cdnUrl: '',
    width: 1200,
    height: 800,
    alt: 'David Allen Company',
  };
}

export function getAllAssets(): AssetEntry[] {
  return assetList;
}
