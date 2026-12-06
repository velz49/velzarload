# velzarload

Sitio de Cloudflare Pages + Functions para proteger tus scripts de Roblox.

## Como funciona

1. Alguien ejecuta `game:HttpGet("https://velzarload.pages.dev/script/cbr.lua")`.
2. Si el request "parece" de un executor (User-Agent / Accept), le devuelve el
   **loader** en texto plano (Lua). Si parece navegador normal, le muestra la
   pantalla "Loading script" (cosmetico, no es la proteccion real).
3. El loader pide un token de un solo uso a `/api/auth` (HWID + nombre del script).
4. El loader pide el script a `/api/payload?t=<token>`. El servidor:
   - Si el token no existe, ya fue usado, o el HWID esta marcado -> entrega
     `print("Hola mundo")` cifrado con el mismo token (para no romper el flujo).
   - Si todo esta bien -> entrega tu script real, cifrado con RC4 usando el
     token como key, en base64.
5. El loader incluye deteccion basica de hooks sobre `loadstring` y de
   funciones de debug atipicas (`getgc`, `getupvalues`, etc). Si detecta algo
   sospechoso, avisa a `/api/flag` ANTES de pedir el payload, así ese HWID ya
   recibe el señuelo desde esa misma ejecución en adelante.

Importante: esto no es seguridad perfecta (ningun sistema client-side lo es).
Lo que logra es:
- Que un dump trivial (`HttpGet` + `writefile`) ya no sirva de nada, porque
  nunca se descarga el texto plano directamente.
- Que un hook de `loadstring` quede marcado y reciba el señuelo desde el
  servidor en adelante, sin que vuelvas a tocar nada.
- Un reporte (via `/api/flag` -> KV `FLAGS`) de qué HWIDs intentaron dumpear,
  para que puedas banearlos de otras formas si queres.

## 1. Requisitos

```bash
npm install -g wrangler
wrangler login
```

## 2. Crear los KV namespaces

```bash
wrangler kv:namespace create TOKENS
wrangler kv:namespace create FLAGS
wrangler kv:namespace create SCRIPTS
```

Cada comando te devuelve un `id`. Pegalos en `wrangler.toml` reemplazando
`REEMPLAZA_CON_ID_TOKENS`, `REEMPLAZA_CON_ID_FLAGS`, `REEMPLAZA_CON_ID_SCRIPTS`.

## 3. Crear el proyecto de Pages y desplegar

```bash
wrangler pages project create velzarload
wrangler pages deploy public --project-name=velzarload
```

(Wrangler toma las Functions de la carpeta `functions/` automaticamente.)

## 4. Subir un script nuevo (ej: cbr)

Guarda tu script real (el que antes iba directo en `cbr.lua`, SIN la capa de
auth/token — esa capa ahora la pone el loader automaticamente) en un archivo
de texto plano, por ejemplo `cbr-source.lua`, y subilo a la KV `SCRIPTS` con
la clave `cbr` (el mismo nombre que usaras en la URL):

```bash
wrangler kv:key put --namespace-id=<ID_DE_SCRIPTS> "cbr" --path=./cbr-source.lua
```

A partir de ahi, tu URL de distribucion es:

```
https://velzarload.pages.dev/script/cbr.lua
```

Para agregar otro script, repetí el mismo paso con otra clave
(`"otraclave"` -> `https://velzarload.pages.dev/script/otraclave.lua`).

## 5. Revisar HWIDs marcados

```bash
wrangler kv:key list --namespace-id=<ID_DE_FLAGS>
wrangler kv:key get --namespace-id=<ID_DE_FLAGS> "<hwid>"
```

## Limitaciones honestas

- La deteccion de hooks (`debug.getinfo(loadstring).what ~= "C"`) atrapa la
  mayoria de dumpers "de molde", pero un hook muy bien hecho puede simular
  ser nativo y pasar sin ser detectado.
- Separar "executor" de "navegador" por headers es trivial de falsificar; es
  solo una molestia extra, no protección real.
- Nada de esto evita que alguien grabe su pantalla mientras el script corre,
  o lea la memoria del proceso con herramientas externas al juego. Contra
  eso no hay defensa 100% del lado del script.
