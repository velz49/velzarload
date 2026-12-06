export function rc4(dataBytes, keyString) {
  const S = new Uint8Array(256);
  for (let i = 0; i < 256; i++) S[i] = i;
  const key = new TextEncoder().encode(keyString);
  let j = 0;
  for (let i = 0; i < 256; i++) {
    j = (j + S[i] + key[i % key.length]) & 255;
    const tmp = S[i]; S[i] = S[j]; S[j] = tmp;
  }
  const out = new Uint8Array(dataBytes.length);
  let i2 = 0, j2 = 0;
  for (let n = 0; n < dataBytes.length; n++) {
    i2 = (i2 + 1) & 255;
    j2 = (j2 + S[i2]) & 255;
    const tmp = S[i2]; S[i2] = S[j2]; S[j2] = tmp;
    const k = S[(S[i2] + S[j2]) & 255];
    out[n] = dataBytes[n] ^ k;
  }
  return out;
}

export function bytesToBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export const DECOY_SOURCE = 'print("Hola mundo")';
