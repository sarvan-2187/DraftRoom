// Reads the latest Draftroom release from GitHub and fills in versions, downloads and notes.
// Nothing here is hard-coded per version: publish a release and the page follows.
(() => {
  "use strict";
  const CFG = Object.assign({ repo: "sarvan-2187/DraftRoom" }, window.DRAFTROOM || {});
  const CACHE_KEY = `draftroom.releases.${CFG.repo}`;
  const CACHE_MS = 10 * 60 * 1000; // GitHub allows 60 unauthenticated calls an hour per visitor

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];


  // ---- which computer is this?
  function detectOS() {
    const p = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
    const ua = navigator.userAgent || "";
    if (/iPhone|iPad|iPod|Android/i.test(ua) || /^(iOS|Android)$/i.test(p)) return "mobile";
    if (/Mac/i.test(p) || /Mac OS X/.test(ua)) return "mac";
    if (/Win/i.test(p) || /Windows/.test(ua)) return "win";
    if (/Linux|X11|CrOS/i.test(p + ua)) return "linux";
    return "unknown";
  }
  const OS = detectOS();

  // ---- what each installer is
  const KINDS = [
    { os: "mac", test: /\.dmg$/i, label: "macOS", detail: "Apple Silicon and Intel", file: "Disk image (.dmg)", primary: true },
    { os: "mac", test: /mac\.zip$/i, label: "macOS", detail: "Apple Silicon and Intel", file: "Zip archive" },
    { os: "win", test: /\.exe$/i, label: "Windows", detail: "Windows 10 and 11, 64-bit", file: "Installer (.exe)", primary: true },
    { os: "linux", test: /\.AppImage$/i, label: "Linux", detail: "Most distributions", file: "AppImage", primary: true },
    { os: "linux", test: /\.deb$/i, label: "Linux", detail: "Debian and Ubuntu", file: "Package (.deb)" },
  ];
  const ICON = {
    mac: '<path d="M16.4 12.6c0-2.5 2-3.6 2.1-3.7-1.2-1.7-3-1.9-3.6-1.9-1.5-.2-3 .9-3.8.9-.8 0-2-.9-3.3-.8-1.7 0-3.2 1-4.1 2.5-1.8 3-.5 7.5 1.2 10 .8 1.2 1.8 2.6 3.1 2.5 1.2 0 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.5-1-2.3-4.3zM14 5.3c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1 .1 2.1-.6 2.8-1.4z"/>',
    win: '<path d="M3 5.5 10.4 4.5v7H3zm8.4-1.1L21 3v8.5h-9.6zM3 12.5h7.4v7L3 18.5zm8.4 0H21V21l-9.6-1.4z"/>',
    linux: '<path fill-rule="evenodd" d="M4 3.5h16A1.5 1.5 0 0 1 21.5 5v14a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 19V5A1.5 1.5 0 0 1 4 3.5zm2.3 5.2 3.3 3.3-3.3 3.3 1.2 1.2 4.5-4.5-4.5-4.5zM12 15.5v1.7h5.5v-1.7z"/>',
  };
  const icon = (os) => `<svg class="os-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor">${ICON[os] || ""}</svg>`;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const size = (b) => (b >= 1048576 ? `${Math.round(b / 1048576)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
  const date = (iso) => {
    try { return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso)); }
    catch { return iso.slice(0, 10); }
  };
  const ver = (r) => (r.tag_name || r.name || "").replace(/^v/i, "");

  // ---- read releases: this site's own /api/releases (Vercel, works with a private repo), then GitHub directly
  async function fromSite() {
    const res = await fetch("/api/releases", { headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`/api/releases ${res.status}`);
    return (await res.json()).releases || [];
  }
  async function fromApi() {
    const res = await fetch(`https://api.github.com/repos/${CFG.repo}/releases?per_page=10`, { headers: { Accept: "application/vnd.github+json" } });
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    return res.json();
  }
  async function loadReleases() {
    try {
      const c = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");
      if (c && Date.now() - c.t < CACHE_MS && c.d.length) return c.d;
    } catch { /* storage blocked */ }
    let list = [];
    for (const src of [fromSite, fromApi]) {
      try { list = (await src()).filter((r) => !r.draft && !r.prerelease); if (list.length) break; } catch { /* try the next source */ }
    }
    // Only offer a release once its installers are attached; the build adds them a few minutes after publishing.
    const ready = list.filter((r) => (r.assets || []).some((a) => KINDS.some((k) => k.test.test(a.name))));
    if (ready.length) { try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), d: ready })); } catch { /* fine */ } }
    return ready;
  }

  // ---- release notes: a small, safe subset of Markdown (text is escaped before anything is added)
  function inline(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noopener">$1</a>');
  }
  function md(text) {
    const out = []; let list = null;
    const close = () => { if (list) { out.push(`<ul>${list.join("")}</ul>`); list = null; } };
    for (const raw of text.replace(/\r/g, "").split("\n")) {
      const line = raw.trim();
      if (!line) { close(); continue; }
      if (/^\|/.test(line)) continue; // tables are the download list, which the page shows itself
      const h = line.match(/^#{1,6}\s+(.*)/);
      if (h) { close(); out.push(`<h4>${inline(h[1])}</h4>`); continue; }
      const li = line.match(/^[-*]\s+(.*)/) || line.match(/^\d+\.\s+(.*)/);
      if (li) { (list = list || []).push(`<li>${inline(li[1])}</li>`); continue; }
      close(); out.push(`<p>${inline(line)}</p>`);
    }
    close();
    return out.join("");
  }
  /** The "New in x.y.z" part of the notes, or the opening of the notes when there's no such section. */
  function whatsNew(body) {
    if (!body) return "";
    const parts = body.replace(/\r/g, "").split(/\n(?=##\s)/);
    const news = parts.find((p) => /^##\s+(New in|What's new|Changes)/i.test(p));
    if (news) return news.replace(/^##\s+.*\n/, "");
    return parts.filter((p) => !/^##\s+(Download|First launch|Set up|Good to know)/i.test(p)).join("\n");
  }

  // ---- render
  function render(releases) {
    const latest = releases[0];
    const v = ver(latest);
    $$("[data-version]").forEach((el) => { el.textContent = `Version ${v}`; });
    const pill = $("[data-version-pill]"); if (pill) { pill.hidden = false; $("[data-version]", pill).textContent = `v${v}`; }
    const rel = $("[data-released]"); if (rel && latest.published_at) rel.textContent = `· released ${date(latest.published_at)}`;

    const assets = (latest.assets || []).map((a) => ({ ...a, kind: KINDS.find((k) => k.test.test(a.name)) })).filter((a) => a.kind);
    const sums = (latest.assets || []).find((a) => /SHA256SUMS/i.test(a.name));

    // Download list, this computer's system first.
    const order = ["mac", "win", "linux"].sort((a, b) => (b === OS) - (a === OS));
    const list = $("[data-dl-list]");
    list.innerHTML = order.map((os) => {
      const files = assets.filter((a) => a.kind.os === os).sort((a, b) => (b.kind.primary ? 1 : 0) - (a.kind.primary ? 1 : 0));
      if (!files.length) return "";
      const k = files[0].kind;
      return `<div class="dl-row${os === OS ? " mine" : ""}">
        <div class="dl-os">${icon(os)}<div><b>${k.label}</b>${os === OS ? '<span class="tag">Your computer</span>' : ""}<small>${esc(k.detail)}</small></div></div>
        <div class="dl-files">${files.map((a, i) => `<a class="btn ${i === 0 && os === OS ? "btn--primary" : "btn--secondary"}" href="${esc(a.browser_download_url)}" download>
          <span>${esc(a.kind.file)}</span><small>${size(a.size)}</small></a>`).join("")}</div>
      </div>`;
    }).join("") + (sums ? `<p class="sums">Check a download against <a href="${esc(sums.browser_download_url)}">SHA256SUMS.txt</a>.</p>` : "");

    // The hero button points straight at the right installer.
    // The main buttons keep their words everywhere; on a computer they point straight at its installer.
    const mine = assets.find((a) => a.kind.os === OS && a.kind.primary);
    const meta = $("[data-primary-meta]");
    if (mine) {
      $$("[data-primary-dl]").forEach((b) => { b.href = mine.browser_download_url; b.setAttribute("download", ""); });
      meta.textContent = `Free and open source. Version ${v} for ${mine.kind.label}, ${size(mine.size)}.`;
    } else if (OS === "mobile") {
      meta.textContent = `Free and open source. Version ${v} for macOS, Windows and Linux; open this page on your computer to install.`;
    } else {
      meta.textContent = `Free and open source. Version ${v} for macOS, Windows and Linux.`;
    }

    // Notes for the latest version, then a short history.
    $("[data-notes-title]").textContent = `What's new in ${v}`;
    $("[data-notes]").innerHTML = md(whatsNew(latest.body)) || '<p class="muted">No notes for this version.</p>';
    const older = releases.slice(1, 8);
    if (older.length) {
      $("[data-older]").hidden = false;
      $("[data-older-list]").innerHTML = older.map((r) =>
        `<li>${r.html_url ? `<a href="${esc(r.html_url)}">Version ${esc(ver(r))}</a>` : `Version ${esc(ver(r))}`} <span class="muted">${r.published_at ? date(r.published_at) : ""}</span></li>`).join("");
    }
  }

  function renderUnavailable() {
    $$("[data-version]").forEach((el) => { el.textContent = "Latest version"; });
    $("[data-notes]").innerHTML = '<p class="muted">Couldn\'t load the release list just now. The links below still fetch the newest installers.</p>';
    // /download/<os> always redirects to the newest installer, so these work even without the list.
    $("[data-dl-list]").innerHTML = ["mac", "win", "linux"].map((os) => {
      const k = KINDS.find((x) => x.os === os && x.primary);
      return `<div class="dl-row${os === OS ? " mine" : ""}"><div class="dl-os">${icon(os)}<div><b>${k.label}</b><small>${esc(k.detail)}</small></div></div>
        <div class="dl-files"><a class="btn ${os === OS ? "btn--primary" : "btn--secondary"}" href="/download/${os}"><span>${esc(k.file)}</span><small>Latest</small></a></div></div>`;
    }).join("");
    const mine = KINDS.find((x) => x.os === OS && x.primary);
    if (mine) $$("[data-primary-dl]").forEach((b) => { b.href = `/download/${OS}`; });
  }

  // ---- menu under 1024px: a full-screen sheet that closes on any tap
  const nav = $(".nav"), toggle = $(".nav__toggle");
  if (nav && toggle) {
    const set = (open) => { nav.classList.toggle("is-open", open); toggle.setAttribute("aria-expanded", String(open)); toggle.setAttribute("aria-label", open ? "Close the menu" : "Open the menu"); };
    toggle.addEventListener("click", () => set(toggle.getAttribute("aria-expanded") !== "true"));
    $$(".nav__words a").forEach((a) => a.addEventListener("click", () => set(false)));
    addEventListener("keydown", (e) => { if (e.key === "Escape") set(false); });
  }

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- the hero's post card: draft to published, two rounds, then it rests on published
  const card = $("[data-loop]");
  if (card) {
    const steps = $$(".note__steps li", card), chip = $("[data-chip]", card);
    const names = ["Draft", "Approved", "Publishing", "Published"];
    const show = (i) => {
      chip.textContent = names[i];
      chip.className = `chip${i === 3 ? " chip--done" : i > 0 ? " chip--on" : ""}`;
      steps.forEach((s, j) => s.classList.toggle("is-on", j <= i));
    };
    if (still) show(3);
    else { let n = 0; show(0); const t = setInterval(() => { n++; show(n % 4); if (n >= 7) clearInterval(t); }, 900); }
  }

  // ---- the approval rail lights once, when its section comes into view
  const moment = $("[data-moment]");
  if (moment && "IntersectionObserver" in window) {
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { moment.classList.add("is-live"); io.disconnect(); } }, { threshold: 0.45 });
    io.observe(moment);
  } else if (moment) moment.classList.add("is-live");

  loadReleases().then((r) => (r.length ? render(r) : renderUnavailable()), renderUnavailable);
})();
