import { extractText } from "npm:unpdf@1.3.2";
import { unzipSync } from "npm:fflate@0.8.2";
const runtime = globalThis.Deno;
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, x-client-info, content-type",
  "Cache-Control": "no-store",
};
const json = (data, status = 200) => Response.json(data, { headers, status });
runtime.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return json({}, 405);
  try {
    const base = runtime.env.get("SUPABASE_URL"),
      auth = {
        Authorization: req.headers.get("Authorization"),
        apikey: runtime.env.get("SUPABASE_ANON_KEY"),
        "Content-Type": "application/json",
      };
    async function rpc(name, args = {}) {
      const r = await fetch(base + "/rest/v1/rpc/" + name, {
        method: "POST",
        headers: auth,
        body: JSON.stringify(args),
      });
      if (!r.ok) throw Error();
      return r.json();
    }
    if ((await rpc("portal_role")) !== "Admin") return json({}, 403);
    const { path, id } = await req.json();
    if (path) {
      if (!/^[a-f0-9-]{36}\.(pdf|txt|md|docx)$/i.test(path))
        return json({}, 400);
      const file = await fetch(
        base + "/storage/v1/object/authenticated/ijc-knowledge/" + path,
        { headers: auth },
      );
      if (!file.ok) throw Error();
      const bytes = new Uint8Array(await file.arrayBuffer());
      let text = "";
      if (path.endsWith(".pdf"))
        text = (await extractText(bytes, { mergePages: true })).text;
      else if (path.endsWith(".docx")) {
        const xml = unzipSync(bytes, {
          filter: (item) =>
            item.name === "word/document.xml" && item.originalSize < 5000000,
        })["word/document.xml"];
        if (!xml) throw Error();
        text = new TextDecoder()
          .decode(xml)
          .replaceAll("</w:p>", "\n")
          .replace(/<[^>]+>/g, "")
          .replaceAll("&amp;", "&")
          .replaceAll("&lt;", "<")
          .replaceAll("&gt;", ">");
      } else text = new TextDecoder().decode(bytes);
      return json({ text: text.replaceAll("\u0000", "").trim() });
    }
    const queue = await rpc("jubilant_manage", {
      action: "queue",
      payload: { id },
    });
    if (!queue.length) return json({ done: true });
    const bot = new globalThis.Supabase.ai.Session("gte-small"),
      vectors = [];
    for (const row of queue)
      vectors.push({
        part: row.part,
        embedding: Array.from(
          await bot.run(row.content, { mean_pool: true, normalize: true }),
        ),
      });
    await rpc("jubilant_manage", { action: "index", payload: { id, vectors } });
    return json({ done: queue.length < 4 });
  } catch {
    return json({ error: "Review the source or retry indexing." }, 422);
  }
});
