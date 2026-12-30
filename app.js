import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { initializeFirestore, persistentLocalCache, collection, addDoc, deleteDoc, doc, onSnapshot, query, orderBy } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const app = initializeApp({
  apiKey: "AIzaSyBsH9V2Rf0e_gcKHqa462ZmCX9lYKZl0ts",
  authDomain: "new-year-19e30.firebaseapp.com",
  projectId: "new-year-19e30",
  storageBucket: "new-year-19e30.firebasestorage.app",
  messagingSenderId: "374105120015",
  appId: "1:374105120015:web:6edc28803af841f9dc327a"
});
const db = initializeFirestore(app, { localCache: persistentLocalCache(), experimentalForceLongPolling: true });
const col = collection(db, "photos");

const $ = id => document.getElementById(id);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let photos = [];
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
  $("msg").textContent = photos.length ? "" : "Abhi koi photo nahi. ☰ Settings se photo upload karo.";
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
    const del = document.createElement("button");
    del.className = "alt"; del.textContent = "🗑"; del.ariaLabel = "Delete";
    del.onclick = () => {
      if (del.textContent === "🗑") { del.textContent = "Pakka?"; setTimeout(() => del.textContent = "🗑", 3000); return; }
      deleteDoc(doc(db, "photos", p.id)).catch(() => status("Delete nahi hui. Rules check karo."));
      selected.delete(p.id);
    };
    row.append(box, img, name, b, del);
    return row;
  }));
  syncAll();
}
const syncAll = () => $("all").checked = photos.length > 0 && photos.every(p => selected.has(p.id));

// photo ko chhota karke Firestore mein save karo (1 MB limit)
async function compress(file) {
  const img = await createImageBitmap(file);
  let side = 1280, q = .82, out;
  do {
    const k = Math.min(1, side / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = img.width * k; c.height = img.height * k;
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    out = c.toDataURL("image/jpeg", q);
    side *= .85; q -= .05;
  } while (out.length > 900000);
  return out;
}

const status = t => $("status").textContent = t;

// 10-10 ke set mein upload
async function upload(files) {
  let ok = 0, failed = 0;
  const sets = Math.ceil(files.length / 10);
  for (let i = 0; i < files.length; i += 10) {
    status(`Set ${i / 10 + 1}/${sets} upload ho raha hai… (${ok}/${files.length} ho gayi)`);
    const jobs = files.slice(i, i + 10).map(async (f, n) => {
      try {
        const data = await compress(f);
        const sent = addDoc(col, { name: f.name, data, createdAt: Date.now() + i + n })
          .then(() => "ok", err => { console.error(err); return "fail"; });
        const late = new Promise(r => setTimeout(r, 45000, "late"));
        const result = await Promise.race([sent, late]);
        if (result === "ok") ok++; else if (result === "fail") failed++;
      } catch (err) { console.error(err); failed++; }
    });
    await Promise.all(jobs);
    if (ok + failed < Math.min(i + 10, files.length)) break; // server jawab nahi de raha
  }
  if (ok === files.length) status(`✅ ${ok} photo upload ho gayi.`);
  else status(`${ok}/${files.length} server par pahunchi. ${failed ? failed + " fail hui. " : ""}Internet, Firestore database aur rules check karo.`);
}

$("add").onclick = () => $("file").click();
$("file").onchange = e => { upload([...e.target.files]); e.target.value = ""; };
$("del").onclick = async () => {
  const ids = photos.filter(p => selected.has(p.id)).map(p => p.id);
  if (!ids.length) return status("Pehle photo select karo.");
  if ($("del").dataset.sure !== "1") { // dobara dabane par delete
    $("del").dataset.sure = "1"; $("del").textContent = `Pakka? ${ids.length} delete karne ke liye dobara dabao`;
    setTimeout(resetDel, 4000); return;
  }
  resetDel();
  try {
    await Promise.all(ids.map(id => deleteDoc(doc(db, "photos", id))));
    ids.forEach(id => selected.delete(id)); status("Delete ho gayi.");
  } catch { status("Delete nahi hui. Firestore rules check karo."); }
};
function resetDel() { $("del").dataset.sure = ""; $("del").textContent = "Selected photos delete karo"; }

$("menu").onclick = () => { drawList(); document.body.classList.add("open"); };
$("close").onclick = $("shade").onclick = () => document.body.classList.remove("open");
$("all").onchange = e => { photos.forEach(p => e.target.checked ? selected.add(p.id) : selected.delete(p.id)); drawList(); };
$("off").onclick = () => setRevealed([...selected], true);
$("on").onclick = () => setRevealed([...selected], false);
$("reset").onclick = () => setRevealed(photos.map(p => p.id), false);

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
// live sync + server status
let lastIds = null;
onSnapshot(query(col, orderBy("createdAt", "desc")), { includeMetadataChanges: true }, snap => {
  const pending = snap.docs.filter(d => d.metadata.hasPendingWrites).length;
  $("net").textContent = pending ? `⏳ ${pending} photo abhi server par nahi gayi, dost ko nahi dikhegi`
    : snap.metadata.fromCache ? "📴 Server se connect nahi (saved photos dikh rahi hain)"
    : `✅ Server par ${snap.size} photo`;
  const ids = snap.docs.map(d => d.id).join();
  if (ids === lastIds) return; // aadha scratch reset na ho
  lastIds = ids;
  photos = snap.docs.map(d => ({ id: d.id, name: d.data().name, url: d.data().data }));
  render();
}, err => $("net").textContent = `❌ Firebase error: ${err.code}`);

// photo atki ho to server se seedha poochho ki problem kya hai
const why = document.createElement("div");
why.style.cssText = "text-align:center;padding:8px 16px;font-size:.85rem;color:#ffc94d";
$("net").after(why);
async function diagnose() {
  if (!/^(⏳|📴|❌)/.test($("net").textContent)) { why.textContent = ""; return; }
  const { projectId, apiKey } = app.options;
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/photos?pageSize=1&mask.fieldPaths=name&key=${apiKey}`);
    if (res.ok) why.textContent = "Server mil raha hai. App band karke dobara kholo.";
    else {
      const { error } = await res.json();
      const hint = res.status === 404 ? "Firestore database bana hi nahi hai. Console mein Firestore Database → Create database (ID: default)."
        : res.status === 403 ? "Permission band hai. Firestore Rules publish karo."
        : res.status === 429 ? "Aaj ka free limit khatam ho gaya." : "";
      why.textContent = `Wajah (${res.status}): ${hint} ${error?.message || ""}`;
    }
  } catch { why.textContent = "firestore.googleapis.com tak pahunch nahi. Internet ya VPN check karo."; }
}
setTimeout(diagnose, 6000);
setInterval(diagnose, 20000);
