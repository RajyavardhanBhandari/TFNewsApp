// Runs the whole notification service against a stand-in for WordPress and Supabase.
import assert from "node:assert/strict";

const NOW = new Date("2026-12-31T12:00:00+05:30").getTime();
Date.now = () => NOW;
const READER = "00000000-0000-0000-0000-000000000001";
const calls: { method: string; path: string; body: unknown }[] = [];
let handled: number[] = [];

const backend = Deno.serve({ port: 0, onListen() {} }, async (req) => {
  const { pathname, searchParams } = new URL(req.url);
  const text = await req.text();
  const body = text ? JSON.parse(text) : undefined;
  calls.push({ method: req.method, path: pathname, body });
  if (pathname === "/wp-json/wp/v2/posts") {
    assert.equal(searchParams.get("_embed"), null);
    return Response.json([
      { id: 11, date_gmt: "2026-12-31T05:30:00", title: { rendered: "Acme <em>Raises</em> &#8377;50 Crore in Series A" }, class_list: ["post", "category-funding", "tag-fintech"] },
      { id: 12, date_gmt: "2026-12-31T05:00:00", title: { rendered: "A quiet policy note" }, class_list: ["category-policy"] },
    ]);
  }
  switch (pathname.replace("/rest/v1/", "")) {
    case "rpc/push_readers": return Response.json([{ user_id: READER }]);
    case "news_alerts": {
      if (req.method === "GET") return Response.json(handled.map((content_id) => ({ content_id })));
      const fresh = (body as { content_id: number }[]).filter((row) => !handled.includes(row.content_id));
      handled = [...handled, ...fresh.map((row) => row.content_id)];
      return Response.json(fresh, { status: 201 });
    }
    case "user_interests": return Response.json([{ user_id: READER, interest_key: "funding" }]);
    case "notifications": return req.method === "POST" ? Response.json({ id: "n1" }, { status: 201 }) : Response.json([]);
    case "/functions/v1/dispatch-notification": return Response.json({ status: "sent" });
    default: return Response.json([]);
  }
});

const base = `http://localhost:${backend.addr.port}`;
Deno.env.set("SUPABASE_URL", base);
Deno.env.set("TFN_SITE_URL", base);
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-key");
Deno.env.set("NOTIFIER_SECRET", "test-secret");

let handler!: (req: Request) => Promise<Response>;
Object.defineProperty(Deno, "serve", { value: (given: typeof handler) => { handler = given; } });
await import("../functions/news-notifier/index.ts");

const run = (body = {}, secret = "test-secret") =>
  handler(new Request("http://notifier", { method: "POST", headers: { "x-notifier-secret": secret }, body: JSON.stringify(body) }));
const writes = () => calls.filter((call) => call.method === "POST" && !call.path.includes("/rpc/"));

Deno.test({ name: "sends one story once, and only when switched on", sanitizeOps: false, sanitizeResources: false, fn: async () => {
  assert.equal((await run({}, "wrong")).status, 401);
  assert.equal(calls.length, 0);

  // Off by default: reports what it would do and writes nothing.
  const dry = await (await run()).json();
  assert.equal(dry.status, "dry_run");
  assert.equal(dry.chosen, 1);
  assert.deepEqual(writes(), []);

  Deno.env.set("NOTIFIER_ENABLED", "true");
  const sent = await (await run()).json();
  assert.equal(sent.status, "done");
  assert.equal(sent.sent, 1);
  const row = calls.find((call) => call.method === "POST" && call.path.endsWith("/notifications"))!.body as Record<string, unknown>;
  assert.equal(row.body, "Acme Raises ₹50 Crore in Series A");
  assert.equal(row.deep_link, "/article/11");
  assert.equal(row.category, "funding");

  assert.equal((await (await run()).json()).status, "nothing_new");
  assert.equal(calls.filter((call) => call.path.endsWith("dispatch-notification")).length, 1);
  await backend.shutdown();
} });
