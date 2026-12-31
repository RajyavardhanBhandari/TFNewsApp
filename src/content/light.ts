import type { Image } from './types';

/** Turns the few fields a light story list carries into what the app draws. */

/** Tags arrive as CSS classes, such as "tag-elevation-capital". */
export function tagSlugs(classes: string[] | Record<string, string> | undefined): string[] {
  return Object.values(classes ?? {}).filter((name) => name.startsWith('tag-')).map((name) => name.slice(4));
}

export function slugName(slug: string): string {
  return slug.replace(/-/g, ' ').replace(/^./, (letter) => letter.toUpperCase());
}

/** Phones refuse addresses with characters such as ₹ in them. */
function safe(url: string): string {
  try { return encodeURI(decodeURI(url)); } catch { return encodeURI(url); }
}

/**
 * WordPress keeps smaller copies next to each photo, named by size. A full photo is 1 to 2 MB,
 * so rows ask for the small copy first. The screen falls back to `url` if a copy is missing.
 */
export function imageFrom({ url, width, height }: { url?: string; width?: number; height?: number }): Image | undefined {
  if (!url) return undefined;
  const full = safe(url);
  const original = width && height ? full.replace(new RegExp(`-${width}x${height}(?=\\.\\w+$)`), '') : full;
  const copy = (w: number, h: number) => original.replace(/(\.\w+)$/, `-${w}x${h}$1`);
  return {
    url: full,
    cardUrl: width && height && width > 768 ? copy(768, Math.round((768 * height) / width)) : full,
    thumbUrl: width && height && width > 300 && height > 200 ? copy(300, 200) : full,
    width, height,
  };
}
