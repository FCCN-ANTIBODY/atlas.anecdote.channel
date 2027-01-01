// Atlas hub-fill landing — the scanner side of the baked locator QR.

(function () {
  "use strict";

  var LABEL = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/; // one DNS label, lowercased

  // The constellation's registrable apex is the last two labels of whatever host this hub is served…
  function deriveApex(hostname) {
    var parts = String(hostname || "").split(".").filter(Boolean);
    return parts.slice(-2).join(".");
  }

  // Normalize a US-state token to the lowercase DNS label used as the <state> segment.
  function stateSlug(raw) {
    var s = String(raw == null ? "" : raw).trim().toLowerCase().replace(/\s+/g, "-");
    return LABEL.test(s) ? s : "";
  }

  // The baked stem the QR carries.
  function nodeStem(raw) {
    var s = String(raw == null ? "" : raw).trim().toLowerCase();
    if (!s) return "";
    var labels = s.split(".");
    for (var i = 0; i < labels.length; i++) {
      if (!LABEL.test(labels[i])) return "";
    }
    return s;
  }

  // The resolved per-state host URL a scan redirects to: <stem>.<state>.<apex>/
  function buildTarget(opts) {
    var stem = nodeStem(opts.node);
    var state = stateSlug(opts.state);
    var apex = opts.apex;
    var proto = opts.protocol || "https:";
    if (!stem || !state || !apex) return null;
    return proto + "//" + stem + "." + state + "." + apex + "/";
  }

  // Decide where a scan goes: {action:"none"} not a scan landing.
  function route(opts) {
    var stem = nodeStem(opts.node);
    if (!stem) return { action: "none" };
    var home = stateSlug(opts.home);
    var state = stateSlug(opts.state);
    if (state && (state === home || !home)) {
      var url = buildTarget({ node: stem, state: state, apex: opts.apex, protocol: opts.protocol });
      if (url) return { action: "redirect", url: url };
    }
    return { action: "missing", node: stem, home: home, state: state };
  }

  var api = {
    deriveApex: deriveApex,
    stateSlug: stateSlug,
    nodeStem: nodeStem,
    buildTarget: buildTarget,
    route: route,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api; // test hook (node)
  if (typeof window !== "undefined") window.atlasScan = api;                  // test hook (browser)

  // --- browser behavior --------------------------------------------------
  if (typeof document === "undefined" || typeof window === "undefined") return;

  function params() {
    var out = {};
    function take(src) {
      try { new URLSearchParams(src).forEach(function (v, k) { if (!(k in out)) out[k] = v; }); } catch (e) {}
    }
    take(location.search);
    take((location.hash || "").replace(/^#/, ""));
    return out;
  }

  function detectState(cfg) {
    if (cfg.state) return cfg.state;
    return typeof window.__ANECDOTE_GEO_STATE === "string" ? window.__ANECDOTE_GEO_STATE : "";
  }

  function esc(s) {
    return String(s).replace(/[<&>"]/g, function (c) {
      return { "<": "&lt;", "&": "&amp;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function titleize(slug) {
    return String(slug || "").split("-").map(function (w) {
      return w ? w.charAt(0).toUpperCase() + w.slice(1) : w;
    }).join(" ");
  }

  function renderMissing(r) {
    var apex = deriveApex(location.hostname);
    var mount = document.getElementById("scan");
    if (!mount) {
      mount = document.createElement("div");
      mount.id = "scan";
      (document.querySelector("main") || document.body).appendChild(mount);
    }
    mount.hidden = false;

    var homeHost = r.home ? r.node + "." + r.home + "." + apex : null;
    var where = r.state ? "in " + titleize(r.state) : "where you are";
    var html =
      '<section class="scan-miss">' +
      '<p class="scan-miss__kicker">Missing in-state scan</p>' +
      '<h1 class="scan-miss__head">This directory isn’t standing ' + esc(where) + ' — yet.</h1>';

    if (homeHost) {
      html +=
        '<p class="scan-miss__lede">You scanned <code>' + esc(r.node) + '</code>, a directory that ' +
        'currently resolves in <strong>' + esc(titleize(r.home)) + '</strong>. The code carries no ' +
        'state of its own — this hub fills the scanner’s, and yours doesn’t place you there.</p>' +
        '<p class="scan-miss__cta"><a href="https://' + esc(homeHost) + '/">Open it where it lives → ' +
        esc(homeHost) + '</a></p>';
    } else {
      html +=
        '<p class="scan-miss__lede">You scanned <code>' + esc(r.node) + '</code>. The code carries no ' +
        'state of its own — this hub fills the scanner’s — and we couldn’t place ' +
        'you in one, so there’s nowhere in-state to send you yet.</p>';
    }

    html +=
      '<p class="scan-miss__note">Nothing here is geo-blocked. When this directory travels to your ' +
      'state, the same code resolves there too. In the meantime, the canonical directory is below.</p>' +
      '<p class="scan-miss__more"><a href="/">Browse the reference Atlas →</a></p>' +
      '</section>';

    mount.innerHTML = html;
  }

  function boot() {
    var cfg = params();
    if (!nodeStem(cfg.node)) return; // ordinary directory visit — leave #atlas for atlas.js

    // Hub-fill mode: take the page over so the directory never flashes behind a scan.
    var dir = document.getElementById("atlas");
    if (dir && dir.parentNode) dir.parentNode.removeChild(dir);

    var r = route({
      node: cfg.node,
      home: cfg.home,
      state: detectState(cfg),
      apex: deriveApex(location.hostname),
      protocol: location.protocol,
    });
    if (r.action === "redirect") { location.replace(r.url); return; }
    renderMissing(r);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
