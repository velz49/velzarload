// GET /script/<name>.lua
// Si el request "parece" venir de un executor de Roblox -> devuelve el loader Lua.
// Si parece venir de un navegador normal -> devuelve la pantalla "Loading script".
// Esta separacion es solo un obstaculo mas, no es seguridad real: alguien puede
// falsificar el User-Agent. La proteccion real pasa por /api/auth + /api/payload.

const LOADING_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>Loading script</title>
<style>
body{background:#0b0b0d;color:#e5e5e5;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0}
.box{text-align:center}
.spinner{width:36px;height:36px;border:3px solid #2a2a2e;border-top-color:#8a5cf6;border-radius:50%;animation:spin 1s linear infinite;margin:0 auto 14px}
@keyframes spin{to{transform:rotate(360deg)}}
</style></head>
<body><div class="box"><div class="spinner"></div><div>Loading script…</div></div></body></html>`;

function looksLikeExecutor(request) {
  const ua = request.headers.get("User-Agent") || "";
  const accept = request.headers.get("Accept") || "";
  // La mayoria de executors mandan un UA propio o no mandan "text/html" en Accept.
  if (/Roblox|Synapse|Script-?Ware|KRNL|Fluxus|Electron|Swift|WinInet|libcurl/i.test(ua)) return true;
  if (!accept.includes("text/html")) return true;
  return false;
}

// Genera el loader Lua para un script en concreto. Es practicamente tu cbr.lua
// original, pero apuntando a este sitio + con deteccion de hook/dump agregada.
function buildLoader(scriptId, baseUrl) {
  return `-- ============================================================
-- Velzar Loader -- ${scriptId}
-- ============================================================

local BASE_URL = "${baseUrl}"
local SCRIPT_ID = "${scriptId}"

local function httpRequest(opts)
    local f = (syn and syn.request) or http_request or (http and http.request) or request
    if not f then error("Tu executor no soporta requests HTTP.") end
    return f(opts)
end

local function getHWID()
    local ok, id = pcall(function()
        if gethwid then return gethwid() end
        if syn and syn.get_hwid then return syn.get_hwid() end
        return game:GetService("RbxAnalyticsService"):GetClientId()
    end)
    if ok and id then return tostring(id) end
    return "unknown-" .. tostring(math.random(100000, 999999))
end

local function rc4(dataBytes, key)
    local S = {}
    for i = 0, 255 do S[i] = i end
    local j = 0
    local keyLen = #key
    for i = 0, 255 do
        j = (j + S[i] + string.byte(key, (i % keyLen) + 1)) % 256
        S[i], S[j] = S[j], S[i]
    end
    local out = {}
    local i2, j2 = 0, 0
    for n = 1, #dataBytes do
        i2 = (i2 + 1) % 256
        j2 = (j2 + S[i2]) % 256
        S[i2], S[j2] = S[j2], S[i2]
        local k = S[(S[i2] + S[j2]) % 256]
        out[n] = string.char(bit32.bxor(string.byte(dataBytes, n), k))
        if n % 10000 == 0 then task.wait() end
    end
    return table.concat(out)
end

local b64chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
local b64lookup = {}
for i = 1, #b64chars do b64lookup[b64chars:sub(i, i)] = i - 1 end

local function base64Decode(data)
    data = data:gsub("[^A-Za-z0-9+/=]", "")
    local out, outIdx, len, i = {}, 0, #data, 1
    while i <= len do
        local c1 = b64lookup[data:sub(i, i)] or 0
        local c2 = b64lookup[data:sub(i + 1, i + 1)] or 0
        local c3chr = data:sub(i + 2, i + 2)
        local c4chr = data:sub(i + 3, i + 3)
        local c3 = b64lookup[c3chr]
        local c4 = b64lookup[c4chr]
        local n = bit32.bor(bit32.lshift(c1, 18), bit32.lshift(c2, 12), bit32.lshift(c3 or 0, 6), c4 or 0)
        outIdx = outIdx + 1
        out[outIdx] = string.char(bit32.rshift(n, 16) % 256)
        if c3chr ~= "=" and c3chr ~= "" then
            outIdx = outIdx + 1
            out[outIdx] = string.char(bit32.rshift(n, 8) % 256)
        end
        if c4chr ~= "=" and c4chr ~= "" then
            outIdx = outIdx + 1
            out[outIdx] = string.char(n % 256)
        end
        i = i + 4
        if outIdx % 30000 == 0 then task.wait() end
    end
    return table.concat(out)
end

-- ===================== Anti-hook / anti-dump =====================
-- No es infalible: un hook muy bien hecho puede simularse como nativo.
-- Pero atrapa a la gran mayoria de dumpers de uso comun.

local function isHooked(fn)
    local ok, info = pcall(debug.getinfo, fn)
    if not ok or not info then return true end
    if info.what ~= "C" then return true end
    return false
end

local function suspiciousEnv()
    local count = 0
    local env = getfenv and getfenv() or {}
    local names = {"getgc", "getupvalues", "getconstants", "getsenv", "gethookfunction"}
    for _, name in ipairs(names) do
        if env[name] then count = count + 1 end
    end
    return count >= 2
end

local function reportSuspicious(hwid, reason)
    pcall(function()
        httpRequest({
            Url = BASE_URL .. "/api/flag",
            Method = "POST",
            Headers = { ["Content-Type"] = "application/json" },
            Body = game:GetService("HttpService"):JSONEncode({ hwid = hwid, reason = reason }),
        })
    end)
end

-- ===================================================================

local function main()
    local hwid = getHWID()
    local Http = game:GetService("HttpService")
    local hookedNow = isHooked(loadstring) or suspiciousEnv()

    if hookedNow then
        reportSuspicious(hwid, "hook_or_dump_env_detected")
    end

    local authRes = httpRequest({
        Url = BASE_URL .. "/api/auth",
        Method = "POST",
        Headers = { ["Content-Type"] = "application/json" },
        Body = Http:JSONEncode({ hwid = hwid, script = SCRIPT_ID }),
    })
    local authData = Http:JSONDecode(authRes.Body)
    if not authData.token then
        error("[Velzar] No se pudo autenticar: " .. tostring(authData.error))
    end

    local payloadRes = httpRequest({
        Url = BASE_URL .. "/api/payload?t=" .. authData.token,
        Method = "GET",
    })
    local payloadData = Http:JSONDecode(payloadRes.Body)
    if not payloadData.payload then
        error("[Velzar] No se pudo obtener el script: " .. tostring(payloadData.error))
    end

    local encryptedBytes = base64Decode(payloadData.payload)
    local sourceCode = rc4(encryptedBytes, authData.token)

    local fn, err = loadstring(sourceCode)
    if not fn then error("[Velzar] Error al cargar el script: " .. tostring(err)) end
    fn()
end

local ok, err = pcall(main)
if not ok then warn("[Velzar] " .. tostring(err)) end
`;
}

export async function onRequestGet({ request, params }) {
  const rawName = params.name || "";
  const scriptId = rawName.replace(/\.lua$/i, "");
  const url = new URL(request.url);
  const baseUrl = `${url.protocol}//${url.host}`;

  if (looksLikeExecutor(request)) {
    return new Response(buildLoader(scriptId, baseUrl), {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return new Response(LOADING_HTML, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
