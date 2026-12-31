/**
 * Everything that changes when TFN moves to a new domain lives here.
 * Set EXPO_PUBLIC_TFN_SITE_URL, or edit the default, and the whole app follows.
 */
export const SITE_URL = (process.env.EXPO_PUBLIC_TFN_SITE_URL ?? 'https://thefoundernation.com').replace(/\/+$/, '');

/** Older or alternate hosts whose links should still open inside the app after a move. */
export const SITE_HOSTS = Array.from(new Set([hostOf(SITE_URL), 'thefoundernation.com']));

/** Shown on pictures readers share. */
export const SITE_HOST = hostOf(SITE_URL);

export const WP_API_URL = `${SITE_URL}/wp-json/wp/v2`;

/** Publishable client values. Row level security protects the data, so these are safe to ship. */
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://jxavpdoijxicagrnywrd.supabase.co';
export const SUPABASE_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
  || 'sb_publishable_tn9g65MlOiZ4M0uO5p9ynA_GZbS3LRY';

export function hostOf(url: string): string {
  return (/^https?:\/\/([^/?#:]+)/i.exec(url)?.[1] ?? '').toLowerCase().replace(/^www\./, '');
}
