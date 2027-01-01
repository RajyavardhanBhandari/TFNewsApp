/** Checks a draft against its story. No network here, so it can be tested. */
export type Draft = { points: string[]; summary: string };

const words = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const START = new Set(["the", "a", "an", "it", "its", "this", "these", "in", "on", "at", "for", "with", "after", "before", "and", "but", "as", "by", "from", "to", "of", "he", "she", "they", "investors", "founders", "existing"]);

/** Numbers and names in the draft that the story does not contain. An editor should look at these first. */
export function notInStory(draft: Draft, story: string): string[] {
  const text = [...draft.points, draft.summary].join(". ");
  const digits = new Set((story.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((number) => number.replace(/,/g, "")));
  const inside = ` ${words(story)} `;
  const missing = new Set<string>();
  for (const number of text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []) if (!digits.has(number.replace(/,/g, ""))) missing.add(number);
  for (const run of text.match(/\p{Lu}[\p{L}\p{N}]*(?:[ -]\p{Lu}[\p{L}\p{N}]*)*/gu) ?? []) {
    const parts = run.split(/[ -]/);
    if (START.has(parts[0].toLowerCase())) parts.shift();
    const name = parts.join(" ");
    if (name && !inside.includes(` ${words(name)} `)) missing.add(name);
  }
  return [...missing].slice(0, 8);
}

/** Returns a clean draft, or nothing when it does not have the agreed shape. */
export function readDraft(json: string): Draft | null {
  let value: unknown;
  try { value = JSON.parse(json); } catch { return null; }
  const { points, summary } = (value ?? {}) as Partial<Draft>;
  if (!Array.isArray(points) || points.length !== 3 || !points.every((point) => typeof point === "string" && point.trim()) || typeof summary !== "string" || !summary.trim()) return null;
  const clean = (text: string) => text.replace(/\s+/g, " ").trim();
  const draft = { points: points.map(clean), summary: clean(summary) };
  return draft.summary.length <= 900 && draft.points.every((point) => point.length <= 300) ? draft : null;
}
