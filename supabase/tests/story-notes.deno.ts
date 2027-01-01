// Runs the drafting service against a stand-in for WordPress, Supabase and Claude. Nothing is spent.
import assert from "node:assert/strict";
import { notInStory, readDraft } from "../functions/story-notes/check.ts";

const rows: Record<string, unknown>[] = [];
const prompts: Record<string, unknown>[] = [];
const draft = { points: ["Acme raised ₹50 Crore.", "It makes lamps.", "Zenith Capital led."], summary: "Acme raised ₹50 Crore to make 70 lamps." };
const backend = Deno.serve({ port: 0, onListen() {} }, async (req) => {
  const { pathname, searchParams } = new URL(req.url);
  if (pathname === "/v1/messages") {
    prompts.push(await req.json());
    return Response.json({ id: "m", type: "message", role: "assistant", model: "x", stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: "text", text: JSON.stringify(draft) }] });
  }
  if (pathname === "/wp-json/wp/v2/posts") {
    return Response.json(searchParams.has("include")
      ? [{ id: 5, link: "https://x.test/5", title: { rendered: "Acme Raises &#8377;50 Crore" }, content: { rendered: "<p>Acme makes <b>lamps</b>. It raised &#8377;50 Crore.</p>" } }]
      : [{ id: 5 }]);
  }
  if (req.method === "GET") return Response.json(rows.map((row) => ({ content_id: row.content_id })));
  rows.push(await req.json());
  return new Response(null, { status: 201 });
});
const base = `http://localhost:${backend.addr.port}`;
for (const [name, value] of Object.entries({ SUPABASE_URL: base, TFN_SITE_URL: base, ANTHROPIC_BASE_URL: base, SUPABASE_SERVICE_ROLE_KEY: "k", ANTHROPIC_API_KEY: "k", NOTES_SECRET: "s" })) Deno.env.set(name, value);

let handler!: (req: Request) => Promise<Response>;
Object.defineProperty(Deno, "serve", { value: (given: typeof handler) => { handler = given; } });
await import("../functions/story-notes/index.ts");
const run = async (secret = "s") => { const r = await handler(new Request("http://n", { method: "POST", headers: { "x-notes-secret": secret } })); return { code: r.status, ...(await r.json()) }; };

Deno.test({ name: "drafts once, flags what is not in the story, and is off by default", sanitizeOps: false, sanitizeResources: false, fn: async () => {
  assert.equal((await run("wrong")).code, 401);
  assert.equal((await run()).status, "off");
  assert.equal(prompts.length, 0);
  Deno.env.set("NOTES_ENABLED", "true");
  assert.equal((await run()).drafted, 1);
  assert.equal(rows[0].status, undefined, "The database makes it a draft");
  assert.deepEqual(rows[0].flags, ["70", "Zenith Capital"]);
  assert.equal((await run()).status, "nothing_new");
  assert.equal(prompts.length, 1);
  await backend.shutdown();
} });

Deno.test("a draft with the wrong shape is thrown away", () => {
  assert.equal(readDraft('{"points":["a","b"],"summary":"c"}'), null);
  assert.equal(readDraft("not json"), null);
  assert.deepEqual(notInStory({ points: ["The round was led by Elevation Capital."], summary: "It has 1,200 staff." }, "Elevation Capital led. 1200 staff."), []);
});
