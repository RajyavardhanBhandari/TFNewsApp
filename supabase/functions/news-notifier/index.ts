/**
 * Runs every few minutes. Reads new stories from WordPress and sends each reader at most one of them.
 * Nothing is sent unless the NOTIFIER_ENABLED secret is "true". A call with {"dry_run": true} only reports.
 */
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { decodeHTML } from "npm:entities@7";
import { chooseFor, isQuiet, MAX_AGE_MS, type Choice, type Reader, type Story } from "./choose.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const env = (name: string) => Deno.env.get(name) ?? "";
const READERS_PER_PAGE = 200;
const SEND_TOGETHER = 10;

/** Compares digests, so the time taken says nothing about the secret. */
async function sameSecret(given: string, expected: string): Promise<boolean> {
  const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  const [a, b] = await Promise.all([digest(given), digest(expected)]);
  return a.reduce((difference, byte, index) => difference | (byte ^ b[index]), 0) === 0;
}

type WpPost = { id: number; date_gmt: string; title?: { rendered?: string }; class_list?: string[] | Record<string, string> };

async function latestStories(now: number): Promise<Story[]> {
  const url = new URL("/wp-json/wp/v2/posts", env("TFN_SITE_URL") || "https://thefoundernation.com");
  url.searchParams.set("per_page", "30");
  // Sections and tags arrive as class names. Embedding them would send megabytes on every run.
  url.searchParams.set("_fields", "id,date_gmt,title,class_list");
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`WordPress answered ${response.status}`);
  // Notifications show plain text only. Each "<" and everything up to its ">" goes, so no piece of a tag can be left.
  const text = (html = "") => decodeHTML(html.split("<").map((part, index) => index ? part.slice(part.indexOf(">") + 1) : part).join("")).trim();
  return ((await response.json()) as WpPost[]).map((post) => {
    const of = (prefix: string) => Object.values(post.class_list ?? {}).filter((name) => name.startsWith(prefix))
      .map((name) => name.slice(prefix.length)).map((slug) => ({ name: slug.replace(/-/g, " "), slug }));
    return { id: post.id, title: text(post.title?.rendered), publishedAt: `${post.date_gmt}Z`, categories: of("category-"), tags: of("tag-") };
  }).filter((story) => story.title && now - new Date(story.publishedAt).getTime() < MAX_AGE_MS);
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const secret = env("NOTIFIER_SECRET"), url = env("SUPABASE_URL"), key = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!secret || !url || !key) return json({ error: "Server configuration missing" }, 500);
  if (!(await sameSecret(req.headers.get("x-notifier-secret") ?? "", secret))) return json({ error: "Unauthorized" }, 401);
  const input = await req.json().catch(() => ({})) as { dry_run?: boolean };
  const dryRun = input.dry_run === true || env("NOTIFIER_ENABLED") !== "true";
  const now = Date.now();
  // Overnight stories stay unclaimed, so the best one can go out in the morning.
  if (isQuiet(now)) return json({ status: "quiet_hours" });

  try {
    const admin = createClient(url, key, { auth: { persistSession: false } });
    const latest = await latestStories(now);
    if (!latest.length) return json({ status: "nothing_new" });

    let stories: Story[];
    if (dryRun) {
      const { data, error } = await admin.from("news_alerts").select("content_id").in("content_id", latest.map((story) => story.id));
      if (error) throw error;
      const known = new Set((data ?? []).map((row) => Number(row.content_id)));
      stories = latest.filter((story) => !known.has(story.id));
    } else {
      // Claiming is one statement, so two runs at the same time never handle the same story.
      const { data, error } = await admin.from("news_alerts")
        .upsert(latest.map((story) => ({ content_id: story.id })), { onConflict: "content_id", ignoreDuplicates: true }).select("content_id");
      if (error) throw error;
      const claimed = new Set((data ?? []).map((row) => Number(row.content_id)));
      stories = latest.filter((story) => claimed.has(story.id));
    }
    if (!stories.length) return json({ status: "nothing_new" });

    const totals = { readers: 0, chosen: 0, sent: 0, failed: 0 };
    const examples: { title: string; body: string; category: string }[] = [];
    let after = "00000000-0000-0000-0000-000000000000";
    for (;;) {
      const { data: page, error } = await admin.rpc("push_readers", { p_after: after, p_limit: READERS_PER_PAGE });
      if (error) throw error;
      const ids = ((page ?? []) as { user_id: string }[]).map((row) => row.user_id);
      if (!ids.length) break;
      after = ids[ids.length - 1];
      totals.readers += ids.length;
      const readers = await loadReaders(admin, ids, stories, now);
      const choices = readers.map((reader) => ({ reader, choice: chooseFor(reader, stories, now) }))
        .filter((item): item is { reader: Reader; choice: Choice } => item.choice !== null);
      totals.chosen += choices.length;
      for (const { choice } of choices) if (examples.length < 5) examples.push({ title: choice.title, body: choice.body, category: choice.category });
      if (!dryRun) {
        for (let index = 0; index < choices.length; index += SEND_TOGETHER) {
          const results = await Promise.all(choices.slice(index, index + SEND_TOGETHER).map((item) => send(admin, url, key, item.reader.id, item.choice)));
          totals.sent += results.filter(Boolean).length;
          totals.failed += results.filter((ok) => !ok).length;
        }
      }
      if (ids.length < READERS_PER_PAGE) break;
    }
    return json({ status: dryRun ? "dry_run" : "done", stories: stories.length, ...totals, ...(dryRun ? { examples } : {}) });
  } catch (problem) {
    console.error("news-notifier", problem instanceof Error ? problem.message : problem);
    return json({ error: "Run failed. See the function log." }, 500);
  }
});

// deno-lint-ignore no-explicit-any
async function loadReaders(admin: any, ids: string[], stories: Story[], now: number): Promise<Reader[]> {
  const day = new Date(now - 86_400_000).toISOString();
  const rows = async (query: PromiseLike<{ data: Record<string, unknown>[] | null; error: unknown }>) => {
    const { data, error } = await query;
    if (error) throw error;
    return data ?? [];
  };
  const [interests, affinity, profiles, muted, sent, opened] = await Promise.all([
    rows(admin.from("user_interests").select("user_id,interest_key").in("user_id", ids).limit(20_000)),
    rows(admin.from("user_topic_affinity").select("user_id,topic_key,score").in("user_id", ids).limit(20_000)),
    rows(admin.from("profiles").select("id,personalization_consent,push_daily_limit,push_big_news_only").in("id", ids)),
    rows(admin.from("notification_preferences").select("user_id,category").in("user_id", ids).eq("push_enabled", false).limit(5_000)),
    rows(admin.from("notifications").select("user_id,created_at").in("user_id", ids).gte("created_at", day).in("delivery_decision", ["send_now", "push_only"]).limit(5_000)),
    rows(admin.from("user_content_signals").select("user_id,content_id").in("user_id", ids).in("content_id", stories.map((story) => story.id)).limit(20_000)),
  ]);
  const profile = new Map(profiles.map((row) => [row.id, row]));
  return ids.map((id) => {
    const mine = (list: Record<string, unknown>[]) => list.filter((row) => row.user_id === id);
    return {
      id,
      follows: mine(interests).map((row) => String(row.interest_key)),
      affinity: profile.get(id)?.personalization_consent === false ? {} : Object.fromEntries(mine(affinity).map((row) => [String(row.topic_key), Number(row.score)])),
      limit: Number(profile.get(id)?.push_daily_limit ?? 1),
      bigOnly: profile.get(id)?.push_big_news_only === true,
      muted: mine(muted).map((row) => String(row.category)),
      sentAt: mine(sent).map((row) => new Date(String(row.created_at)).getTime()),
      opened: mine(opened).map((row) => Number(row.content_id)),
    };
  });
}

// deno-lint-ignore no-explicit-any
async function send(admin: any, url: string, key: string, userId: string, choice: Choice): Promise<boolean> {
  const { data, error } = await admin.from("notifications").insert({
    user_id: userId, category: choice.category, title: choice.title.slice(0, 160), body: choice.body.slice(0, 1000),
    data: { content_id: choice.story.id }, deep_link: `/article/${choice.story.id}`,
    importance: choice.category === "breaking" ? "breaking" : choice.category === "important" ? "high" : "normal",
    relevance_score: choice.score, relevance_reasons: choice.reasons, dedupe_key: `news:${choice.story.id}`,
    delivery_decision: "send_now", decision_reason: "news_notifier", push_status: "pending",
  }).select("id").single();
  if (error || !data) return false;
  const response = await fetch(`${url}/functions/v1/dispatch-notification`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, apikey: key },
    body: JSON.stringify({ notification_id: data.id }), signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  return response?.ok === true;
}
