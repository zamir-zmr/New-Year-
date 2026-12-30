const $ = id => document.getElementById(id);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

const onPages = location.hostname.endsWith(".github.io");
const owner = CONFIG.owner || (onPages ? location.hostname.split(".")[0] : "");
const repo = CONFIG.repo || (onPages ? location.pathname.split("/").filter(x => x && !x.includes("."))[0] || location.hostname : "");

let photos = load("hny-photos", []);
const revealed = new Set(load("hny-revealed", []));
const selected = new Set();
const keep = () => save("hny-revealed", [...revealed]);

function setRevealed(ids, value) {
  ids.forEach(id => value ? revealed.add(id) : revealed.delete(id));
  keep(); render();
}

function scratchLayer(card, photo) {
  const c = document.createElement("canvas");
  c.width = 400; c.height = 500;
  const x = c.getContext("2d", { willReadFrequently: true });
  const g = x.createLinearGradient(0, 0, 400, 500);
  g.addColorStop(0, "#ffc94d"); g.addColorStop(.5, "#fff0b8"); g.addColorStop(1, "#ff5d8f");
  x.fillStyle = g; x.fillRect(0, 0, 400, 500);
  x.fillStyle = "#1b1140"; x.textAlign = "center";
  x.font = "bold 46px Georgia"; x.fillText("2027", 200, 230);
  x.font = "bold 26px system-ui"; x.fillText("Scratch karo ✨", 200, 285);
  x.globalCompositeOperation = "destination-out";
  x.lineWidth = 60; x.lineCap = x.lineJoin = "round";
  let last = null;
  const point = e => {
    const r = c.getBoundingClientRect();
    return [(e.clientX - r.left) * 400 / r.width, (e.clientY - r.top) * 500 / r.height];
  };
  const draw = e => {
    const p = point(e);
    x.beginPath(); x.moveTo(...(last || p)); x.lineTo(p[0] + .1, p[1]); x.stroke();
    last = p;
  };
  const end = () => {
    if (!last) return;
    last = null;
    const d = x.getImageData(0, 0, 400, 500).data;
    let clear = 0, total = 0;
    for (let i = 3; i < d.length; i += 64) { total++; if (d[i] === 0) clear++; }
    if (clear / total > .45) setOne(card, photo, c);
  };
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); draw(e); };
  c.onpointermove = e => { if (last) draw(e); };
  c.onpointerup = c.onpointercancel = end;
  card.append(c);
}

// ek card reveal karo, baaki cards ka aadha scratch waisa hi rahe
function setOne(card, photo, canvas) {
  revealed.add(photo.id); keep();
  canvas.remove(); resetButton(card, photo); drawList();
}

function resetButton(card, photo) {
  const b = document.createElement("button");
  b.className = "re"; b.textContent = "↺ Reset";
  b.onclick = () => { revealed.delete(photo.id); keep(); b.remove(); scratchLayer(card, photo); drawList(); };
  card.append(b);
}

function render() {
  $("grid").replaceChildren(...photos.map(p => {
    const card = document.createElement("div"); card.className = "card";
    const img = new Image(); img.src = p.url; img.alt = p.name; img.loading = "lazy";
    card.append(img);
    revealed.has(p.id) ? resetButton(card, p) : scratchLayer(card, p);
    return card;
  }));
  $("msg").textContent = photos.length ? "" : "Abhi koi photo nahi. GitHub repo ke photos folder mein photo upload karo.";
  drawList();
}

function drawList() {
  $("list").replaceChildren(...photos.map(p => {
    const row = document.createElement("div"); row.className = "row";
    const box = document.createElement("input"); box.type = "checkbox"; box.checked = selected.has(p.id);
    box.onchange = () => { box.checked ? selected.add(p.id) : selected.delete(p.id); syncAll(); };
    const img = new Image(); img.src = p.url; img.loading = "lazy";
    // thumbnail tabhi dikhe jab card reveal ho chuka ho
    if (!revealed.has(p.id)) img.style.filter = "blur(6px)";
    const name = document.createElement("span"); name.textContent = p.name;
    const b = document.createElement("button");
    b.textContent = revealed.has(p.id) ? "Lagao" : "Hatao";
    b.onclick = () => setRevealed([p.id], !revealed.has(p.id));
    row.append(box, img, name, b);
    return row;
  }));
  syncAll();
}
const syncAll = () => $("all").checked = photos.length > 0 && photos.every(p => selected.has(p.id));

async function sync() {
  if (!owner || !repo) { $("msg").textContent = "config.js mein owner aur repo ka naam likho."; return; }
  try {
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${CONFIG.folder}`, { cache: "no-store" });
    if (!res.ok && res.status !== 404) throw new Error(res.status);
    const files = res.status === 404 ? [] : await res.json();
    const next = files.filter(f => /\.(jpe?g|png|webp|gif|avif)$/i.test(f.name))
      .map(f => ({ id: f.sha, name: f.name, url: `${f.download_url}?v=${f.sha}` }));
    const changed = JSON.stringify(next) !== JSON.stringify(photos);
    photos = next; save("hny-photos", photos);
    if (changed || !photos.length) render();
    if ("caches" in window) { // delete hui photos offline cache se bhi hatao
      const cache = await caches.open("hny-photos");
      const urls = new Set(photos.map(p => p.url));
      for (const req of await cache.keys()) if (!urls.has(req.url)) await cache.delete(req);
    }
  } catch {
    if (!photos.length) $("msg").textContent = "Photos load nahi hui. Internet, repo (public) aur naam check karo, phir Refresh dabao.";
  }
}

$("menu").onclick = () => { drawList(); document.body.classList.add("open"); };
$("close").onclick = $("shade").onclick = () => document.body.classList.remove("open");
$("all").onchange = e => { photos.forEach(p => e.target.checked ? selected.add(p.id) : selected.delete(p.id)); drawList(); };
$("off").onclick = () => setRevealed([...selected], true);
$("on").onclick = () => setRevealed([...selected], false);
$("reset").onclick = () => setRevealed(photos.map(p => p.id), false);
$("sync").onclick = sync;

// Install popup
let prompt_ = null;
const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
addEventListener("beforeinstallprompt", e => { e.preventDefault(); prompt_ = e; $("pop").style.display = "flex"; });
async function install() {
  $("pop").style.display = "none";
  if (prompt_) { prompt_.prompt(); await prompt_.userChoice; prompt_ = null; }
  else alert(ios ? "Safari mein Share dabao, phir 'Add to Home Screen'." : "Browser menu (⋮) se 'Install app' ya 'Add to Home screen' chuno.");
}
$("yes").onclick = $("install").onclick = install;
$("no").onclick = () => $("pop").style.display = "none";
addEventListener("appinstalled", () => $("pop").style.display = "none");
if (ios && !installed) $("pop").style.display = "flex";

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });
if (photos.length) render();
sync();
