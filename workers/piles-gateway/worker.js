// Atlas piles gateway Worker.

const OWNER = "FCCN-ANTIBODY";
const REPO = "atlas.anecdote.channel";
const CACHE_TTL = 300; // seconds; per-slice freshness within the ~10-min cadence

const TYPES = {
  xml: "application/xml; charset=utf-8",
  xsl: "text/xsl; charset=utf-8",
  json: "application/json; charset=utf-8",
};

function contentType(path) {
  const ext = path.split(".").pop().toLowerCase();
  return TYPES[ext] || "application/octet-stream";
}

// The rendered registry (Liquid emits it; the raw repo file is just a template).
async function loadManifest(origin) {
  try {
    const r = await fetch(`${origin}/piles.json`, {
      cf: { cacheTtl: CACHE_TTL, cacheEverything: true },
    });
    return r.ok ? await r.json() : [];
  } catch (_) {
    return [];
  }
}

export default {
  async fetch(request) {
    const url = new URL(request.url);

    // Only this Worker's concern; anything else (incl. /piles.json) hits origin.
    if (!url.pathname.startsWith("/piles/")) return fetch(request);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    // /piles/<id>/<file> — the pile writes <file>.
    const rest = url.pathname.slice("/piles/".length);
    const slash = rest.indexOf("/");
    const id = slash === -1 ? rest : rest.slice(0, slash);
    const file = slash === -1 ? "" : rest.slice(slash + 1);

    const entry = (await loadManifest(url.origin)).find((p) => p.id === id);

    let placed = null;
    if (entry && entry.branch && file) {
      const raw =
        `https://raw.githubusercontent.com/${OWNER}/${REPO}/` +
        `${entry.branch}/${file}`;
      placed = await fetch(raw, { cf: { cacheTtl: CACHE_TTL, cacheEverything: true } });
    }

    // Placed data wins; otherwise serve the committed seed from the origin.
    const usePlaced = placed && placed.ok;
    const resp = usePlaced ? placed : await fetch(request);

    const headers = new Headers(resp.headers);
    headers.set("Content-Type", contentType(url.pathname));
    headers.set("Cache-Control", `public, max-age=${CACHE_TTL}`);
    headers.set("Access-Control-Allow-Origin", "*");
    headers.set("X-Atlas-Gateway", usePlaced ? "placed" : "seed");

    return new Response(resp.body, { status: resp.status, headers });
  },
};
