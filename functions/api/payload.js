import { rc4, bytesToBase64, jsonResponse, DECOY_SOURCE } from "../_shared.js";

async function respondWith(env, sourceCode, token) {
  const encrypted = rc4(new TextEncoder().encode(sourceCode), token);
  const payload = bytesToBase64(encrypted);
  return jsonResponse({ payload });
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const token = url.searchParams.get("t");
  if (!token) return jsonResponse({ error: "missing_token" }, 400);

  const raw = await env.TOKENS.get(token);

  // Token inexistente, expirado o ya usado antes (replay) -> señuelo.
  // El token igual sirve de key RC4 para que el loader no truene al descifrar.
  if (!raw) {
    return respondWith(env, DECOY_SOURCE, token);
  }

  const data = JSON.parse(raw);

  if (data.used) {
    return respondWith(env, DECOY_SOURCE, token);
  }

  // Marcar usado de inmediato (un solo uso real).
  data.used = true;
  await env.TOKENS.put(token, JSON.stringify(data), { expirationTtl: 60 });

  if (data.flagged) {
    return respondWith(env, DECOY_SOURCE, token);
  }

  const source = await env.SCRIPTS.get(data.script);
  if (source === null) {
    // Script no encontrado en KV -> señuelo tambien, nunca un error revelador.
    return respondWith(env, DECOY_SOURCE, token);
  }

  return respondWith(env, source, token);
}
