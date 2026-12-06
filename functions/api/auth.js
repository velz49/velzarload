import { jsonResponse } from "../_shared.js";

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "bad_json" }, 400);
  }

  const { hwid, script } = body || {};
  if (!hwid || !script) {
    return jsonResponse({ error: "missing_hwid_or_script" }, 400);
  }

  const flaggedRaw = await env.FLAGS.get(hwid);
  const flagged = !!flaggedRaw;

  const token = crypto.randomUUID();

  // Token de un solo uso: expira solo en 60s y /api/payload lo marca "used"
  // apenas se consume, asi un dump/replay del mismo token ya no sirve.
  await env.TOKENS.put(
    token,
    JSON.stringify({ hwid, script, flagged, used: false }),
    { expirationTtl: 60 }
  );

  return jsonResponse({ token });
}
