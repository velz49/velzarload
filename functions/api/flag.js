import { jsonResponse } from "../_shared.js";

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "bad_json" }, 400);
  }

  const { hwid, reason } = body || {};
  if (!hwid) return jsonResponse({ error: "missing_hwid" }, 400);

  await env.FLAGS.put(
    hwid,
    JSON.stringify({ reason: reason || "unknown", ts: Date.now() })
  );

  return jsonResponse({ ok: true });
}
