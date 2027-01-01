import type { ImperativeRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';
import { hostOf, SITE_HOSTS, SITE_URL } from '../config';
import { findArticleBySlug, findPageBySlug, findTopic } from '../content/wordpress';

/** TFN links stay in the app. Everything else opens in an in-app browser. */
export async function openLink(router: ImperativeRouter, href: string): Promise<void> {
  const url = href.startsWith('/') ? `${SITE_URL}${href}` : href;
  if (/^mailto:/i.test(url)) { await Linking.openURL(url).catch(() => undefined); return; }
  if (SITE_HOSTS.includes(hostOf(url))) {
    const target = await resolveSitePath(url.replace(/^https?:\/\/[^/]+/i, '')).catch(() => undefined);
    if (target) { router.push(target as never); return; }
  }
  await WebBrowser.openBrowserAsync(url).catch(() => undefined);
}

/** Turns a website path such as /category/funding/ or /some-story/ into an app route. */
export async function resolveSitePath(path: string): Promise<string | undefined> {
  const parts = path.split(/[?#]/)[0].split('/').filter(Boolean);
  if (!parts.length) return '/home';
  const slug = parts[parts.length - 1];
  if (parts[0] === 'category' || parts[0] === 'tag') {
    const topic = await findTopic(slug);
    if (topic?.kind === 'category') return `/topic/c${topic.category.id}`;
    return topic ? `/topic/t${topic.tag.id}` : undefined;
  }
  const article = await findArticleBySlug(slug);
  if (article) return `/article/${article.id}`;
  const page = await findPageBySlug(slug);
  return page ? `/page/${page.id}` : undefined;
}
