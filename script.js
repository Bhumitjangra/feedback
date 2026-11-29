// Default college name for the title. The admin can change it inside the app (saved on that device only).
// To change it for every visitor, edit it here.
const SITE = {
  college: ""
};

const AREAS = ["Teaching and faculty","Labs and practicals","Library","Hostel rooms","Mess and canteen food","Cleanliness and washrooms","Wi-Fi and internet","Sports and campus life","Placements and training","Office and administration"];
const PROBLEMS = {
  Academics:["Classes not held on time","Teaching is hard to follow","Syllabus not completed","Exam, marks or result issue","Wrong attendance record","Lab equipment not working","Library books not available","Other academic problem"],
  Hostel:["Water supply","Power cuts or electrical fault","Mess food quality","Dirty washrooms","Slow or no Wi-Fi","Broken furniture or room repair","Safety and security","Other hostel problem"],
  Other:["Transport or bus","Canteen","Fees, scholarship or office delay","Campus cleanliness","Sports facilities","Medical help","Ragging or harassment","Something else"]
};
const WORDS = ["Poor","Fair","Good","Very good","Excellent"];
const KEY = "college-feedback-v1";
const SETTINGS_KEY = "college-feedback-settings-v1";
const LOCK_KEY = "college-feedback-admin-v1";
const STATUSES = ["Open","In progress","Resolved"];
const IDLE_MS = 5 * 60 * 1000;
const $ = id => document.getElementById(id);

function emptyData(){ return { ratings: [], problems: [] }; }

const validTime = v => Number(v) > 0 && !Number.isNaN(new Date(Number(v)).getTime());

const str = (v, max) => typeof v === "string" ? v.slice(0, max) : "";

function load(){
  try{
    const raw = localStorage.getItem(KEY);
    if(!raw) return emptyData();
    const d = JSON.parse(raw);
    if(!d || !Array.isArray(d.ratings) || !Array.isArray(d.problems)) return emptyData();

    // Ignore malformed/old records so one bad entry cannot break the whole page.
    const ratings = d.ratings.filter(r =>
      r && AREAS.includes(r.area) && Number.isInteger(r.stars) &&
      r.stars >= 1 && r.stars <= 5 && validTime(r.at)
    ).map(r => ({
      area: r.area, stars: r.stars,
      text: typeof r.text === "string" ? r.text.slice(0, 500) : "",
      at: Number(r.at), sample: r.sample === true,
      scholar: str(r.scholar, 30), college: str(r.college, 100)
    }));

    const problems = d.problems.filter(p =>
      p && Object.prototype.hasOwnProperty.call(PROBLEMS, p.cat) &&
      PROBLEMS[p.cat].includes(p.type) &&
      ["Low","Medium","High"].includes(p.urgency) &&
      validTime(p.at)
    ).map(p => ({
      cat: p.cat, type: p.type,
      place: typeof p.place === "string" ? p.place.slice(0, 80) : "",
      urgency: p.urgency,
      text: typeof p.text === "string" ? p.text.slice(0, 500) : "",
      at: Number(p.at), sample: p.sample === true,
      scholar: str(p.scholar, 30), college: str(p.college, 100),
      status: STATUSES.includes(p.status) ? p.status : "Open"
    })).filter(p => p.text.trim());

    return { ratings, problems };
  }catch(e){
    return emptyData();
  }
}
let data = load();
function save(){
  try{ localStorage.setItem(KEY, JSON.stringify(data)); return true; }catch(e){ return false; }
}
function loadSettings(){
  const s = { ...SITE, ratingsOpen: true, reportsOpen: true, requireDetails: false, publicSummary: true };
  try{
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
    Object.keys(s).forEach(k => { if(typeof saved[k] === typeof s[k]) s[k] = saved[k]; });
  }catch(e){}
  return s;
}
let settings = loadSettings();
function el(tag, text, cls){
  const n = document.createElement(tag);
  if(text !== undefined) n.textContent = text;
  if(cls) n.className = cls;
  return n;
}
function chips(box, name, values, checked){
  values.forEach(v => {
    const l = el("label"), i = el("input");
    i.type = "radio"; i.name = name; i.value = v; i.id = name + "-" + v.replace(/\s/g,"-"); i.checked = v === checked;
    l.append(i, el("span", v)); box.append(l);
  });
}
const picked = name => document.querySelector(`input[name="${name}"]:checked`)?.value ?? "";
function options(select, values){ select.replaceChildren(...values.map(v => el("option", v))); }
function say(id, text, bad){ const m = $(id); m.textContent = text; m.className = bad ? "msg err" : "msg"; }
function done(id, ok){
  const saved = save();
  disarm();
  say("clearMsg","");
  say(id, saved ? ok : ok + " Warning: browser storage is unavailable, so this entry may be lost when you close the page.", !saved);
  render();
}

options($("area"), AREAS);
chips($("cats"), "cat", Object.keys(PROBLEMS), "Academics");
chips($("urg"), "urgency", ["Low","Medium","High"], "Medium");
chips($("range"), "range", ["Today","All time"], "All time");

let stars = 0;
const starBtns = WORDS.map((w, i) => {
  const b = el("button", "★");
  b.type = "button"; b.setAttribute("aria-label", `${i+1} out of 5, ${w}`); b.setAttribute("aria-pressed", "false");
  b.onclick = () => { setStars(i+1); say("rateMsg",""); };
  $("stars").insertBefore(b, $("starWord"));
  return b;
});
function setStars(n){
  stars = n;
  starBtns.forEach((b,i) => { b.classList.toggle("on", i < n); b.setAttribute("aria-pressed", i === n-1); });
  $("starWord").textContent = n ? WORDS[n-1] : "Tap a star";
}

function syncTypes(){
  const category = picked("cat");
  options($("ptype"), PROBLEMS[category] || PROBLEMS.Other);
  syncNote();
}
function syncNote(){ $("ragNote").hidden = $("ptype").value !== "Ragging or harassment"; }
$("cats").onchange = syncTypes;
$("ptype").onchange = syncNote;
$("rateForm").oninput = () => say("rateMsg","");
$("reportForm").oninput = () => say("reportMsg","");
syncTypes();

// Sends a form from its button or the Enter key without a native form submission,
// which some preview windows block without showing any error.
function onSend(id, handler){
  const form = $(id), btn = form.querySelector("button.btn");
  btn.onclick = handler;
  form.onsubmit = e => e.preventDefault();
  form.onkeydown = e => {
    if(e.key !== "Enter" || e.target.tagName !== "INPUT" || e.isComposing) return;
    e.preventDefault(); btn.click();
  };
}

// Student details saved with each entry. Returns null if something compulsory is missing.
function details(msgId){
  const scholar = $("scholar").value.trim().slice(0, 30), college = $("college").value.trim().slice(0, 100);
  if(settings.requireDetails && (!scholar || !college)){
    say(msgId, "Fill in your scholar number and college name in Your details, then submit.", true);
    $(scholar ? "college" : "scholar").focus();
    return null;
  }
  return { scholar, college };
}

onSend("rateForm", () => {
  settings = loadSettings();
  if(!settings.ratingsOpen) return applySettings();
  if(!stars) return say("rateMsg","Tap a star to choose your rating, then submit.", true);
  const who = details("rateMsg");
  if(!who) return;
  data.ratings.push({
    area: $("area").value, stars,
    text: $("comment").value.trim().slice(0, 500), at: Date.now(), ...who
  });
  $("comment").value = ""; setStars(0);
  done("rateMsg","Rating submitted.");
});
onSend("reportForm", () => {
  settings = loadSettings();
  if(!settings.reportsOpen) return applySettings();
  const text = $("details").value.trim();
  if(!text) return say("reportMsg","Write a short description of the problem, then submit.", true);
  const who = details("reportMsg");
  if(!who) return;
  data.problems.push({
    cat: picked("cat"), type: $("ptype").value,
    place: $("place").value.trim().slice(0, 80),
    urgency: picked("urgency"), text: text.slice(0, 500), at: Date.now(),
    status: "Open", ...who
  });
  $("details").value = ""; $("place").value = "";
  $("urg").querySelector('input[value="Medium"]').checked = true;
  done("reportMsg","Report saved. The admin can see it in the Admin section.");
});

function bar(label, value, max, note){
  const row = el("div", undefined, "bar"), track = el("i"), fill = el("u");
  fill.style.width = (max ? value / max * 100 : 0) + "%";
  track.append(fill); row.append(el("span", label), el("em", note), track);
  return row;
}
function fill(id, nodes, empty){ $(id).replaceChildren(...(nodes.length ? nodes : [el($(id).tagName === "UL" ? "li" : "p", empty, "empty")])); }
function item(title, meta, text){
  const li = el("li");
  li.append(el("strong", title), el("small", meta));
  if(text) li.append(el("p", text));
  return li;
}
const when = r => {
  const date = new Date(r.at);
  const format = {day:"numeric", month:"short"};
  if(date.getFullYear() !== new Date().getFullYear()) format.year = "numeric";
  return date.toLocaleDateString("en-IN", format);
};
const mean = list => list.reduce((s,r) => s + r.stars, 0) / list.length;

// Public summary shows totals only. Individual entries are in the locked Admin section.
function render(){
  const today = new Date().toDateString();
  const todayOnly = picked("range") === "Today";
  const inRange = r => !todayOnly || new Date(r.at).toDateString() === today;
  const R = data.ratings.filter(inRange), P = data.problems.filter(inRange);
  $("sAvg").textContent = R.length ? mean(R).toFixed(1) : "–";
  $("sRatings").textContent = R.length;
  $("sProblems").textContent = P.length;
  fill("areaBars", AREAS.map(a => [a, R.filter(r => r.area === a)]).filter(x => x[1].length)
    .map(([a,l]) => bar(a, mean(l), 5, `${mean(l).toFixed(1)} / 5 (${l.length})`)), todayOnly ? "No ratings today." : "No ratings yet. Rate an area above.");
  fill("catBars", P.length ? Object.keys(PROBLEMS).map(c => { const n = P.filter(p => p.cat === c).length; return bar(c, n, P.length, String(n)); }) : [], todayOnly ? "No problems reported today." : "No problems reported yet.");
  $("sampleNote").hidden = !R.concat(P).some(r => r.sample);
  renderAdmin();
}
$("range").onchange = render;

function applySettings(){
  $("title").textContent = (settings.college || "College") + " Feedback Board";
  document.title = $("title").textContent;
  $("youHint").textContent = (settings.requireDetails ? "Compulsory. " : "Optional. ") +
    "Saved with your rating or report. Anyone who has the admin passcode can see them.";
  if(!$("college").value) $("college").value = settings.college;
  [["rate", settings.ratingsOpen], ["report", settings.reportsOpen]].forEach(([n, open]) => {
    $(n + "Closed").hidden = open;
    $(n + "Form").hidden = !open;
  });
  $("summary").hidden = $("summaryLink").hidden = !settings.publicSummary;
}

/* ---------- Admin lock ---------- */
let unlocked = false, lastActive = 0;
function readLock(){
  try{
    const l = JSON.parse(localStorage.getItem(LOCK_KEY));
    return l && typeof l.salt === "string" && typeof l.hash === "string" ? l : null;
  }catch(e){ return null; }
}
const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2,"0")).join("");
async function hashPass(pass, salt){
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 200000 }, key, 256));
}
async function storePass(pass){
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await hashPass(pass, salt);
  localStorage.setItem(LOCK_KEY, JSON.stringify({ salt, hash }));
}
const checkPass = async pass => { const l = readLock(); return !!l && await hashPass(pass, l.salt) === l.hash; };
const passProblem = (a, b) => a.length < 6 ? "Use at least 6 characters." : a !== b ? "The two passcodes do not match." : "";

function showLock(){
  const supported = !!(window.crypto && crypto.subtle);
  const has = !!readLock();
  $("panel").hidden = !unlocked;
  $("setupBox").hidden = unlocked || has || !supported;
  $("loginBox").hidden = unlocked || !has || !supported;
  if(!supported) say("lockMsg","The admin lock needs a secure page. Open this site with https.", true);
}
function fillSettingsForm(){
  $("setRatings").checked = settings.ratingsOpen;
  $("setReports").checked = settings.reportsOpen;
  $("setRequire").checked = settings.requireDetails;
  $("setSummary").checked = settings.publicSummary;
  $("setCollege").value = settings.college;
}
function unlock(){
  unlocked = true; lastActive = Date.now();
  ["setupForm","loginForm","changeForm"].forEach(id => $(id).reset());
  say("lockMsg",""); fillSettingsForm(); showLock(); renderAdmin();
}
function lock(message){
  unlocked = false; disarm();
  ["setupForm","loginForm","changeForm","settingsForm"].forEach(id => $(id).reset());
  $("fKind").selectedIndex = 0; $("fStatus").selectedIndex = 0; $("fSearch").value = "";
  ["clearMsg","settingsMsg","changeMsg"].forEach(id => say(id,""));
  showLock(); renderAdmin();
  say("lockMsg", message || "");
}
// Disable the button while the passcode is being checked, so it cannot be sent twice.
function passForm(id, msgId, handler){
  onSend(id, async () => {
    const btn = $(id).querySelector("button.btn");
    if(btn.disabled) return;
    btn.disabled = true;
    try{ await handler(); }
    catch(err){ say(msgId, "Could not save or check the passcode. Allow browser storage and try again.", true); }
    finally{ btn.disabled = false; }
  });
}
passForm("setupForm", "lockMsg", async () => {
  if(readLock()) return showLock();
  const problem = passProblem($("newPass").value, $("newPass2").value);
  if(problem) return say("lockMsg", problem, true);
  await storePass($("newPass").value);
  unlock();
});
let fails = 0, waitUntil = 0;
passForm("loginForm", "lockMsg", async () => {
  if(Date.now() < waitUntil) return say("lockMsg", "Too many wrong tries. Wait 30 seconds.", true);
  if(await checkPass($("pass").value)){ fails = 0; return unlock(); }
  $("pass").value = "";
  if(++fails >= 5){ fails = 0; waitUntil = Date.now() + 30000; return say("lockMsg", "Too many wrong tries. Wait 30 seconds.", true); }
  say("lockMsg", "Wrong passcode.", true);
});
passForm("changeForm", "changeMsg", async () => {
  if(!await checkPass($("oldPass").value)) return say("changeMsg", "Current passcode is wrong.", true);
  const problem = passProblem($("nextPass").value, $("nextPass2").value);
  if(problem) return say("changeMsg", problem, true);
  if(!unlocked) return;
  await storePass($("nextPass").value);
  $("changeForm").reset();
  say("changeMsg", "Passcode changed.");
});
$("lockBtn").onclick = () => lock("Admin section locked.");
function checkIdle(){ if(unlocked && Date.now() - lastActive > IDLE_MS) lock("Locked after 5 minutes without activity."); }
["pointerdown","keydown","input"].forEach(t => $("admin").addEventListener(t, () => { checkIdle(); lastActive = Date.now(); }, { passive: true }));
setInterval(checkIdle, 15000);

/* ---------- Admin controls ---------- */
onSend("settingsForm", () => {
  checkIdle(); if(!unlocked) return;
  settings = {
    ratingsOpen: $("setRatings").checked, reportsOpen: $("setReports").checked,
    requireDetails: $("setRequire").checked, publicSummary: $("setSummary").checked,
    college: $("setCollege").value.trim()
  };
  let saved = true;
  try{ localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }catch(err){ saved = false; }
  applySettings();
  say("settingsMsg", saved ? "Settings saved on this device." : "Settings applied, but browser storage could not be updated.", !saved);
});
$("settingsForm").oninput = () => say("settingsMsg","");

function filtered(){
  const kind = $("fKind").value, status = $("fStatus").value, q = $("fSearch").value.trim().toLowerCase();
  const rows = [];
  if(kind !== "Ratings") data.problems.forEach(x => rows.push({ kind: "Report", x }));
  if(kind !== "Reports" && status === "Any status") data.ratings.forEach(x => rows.push({ kind: "Rating", x }));
  return rows.filter(({kind, x}) =>
    (status === "Any status" || (kind === "Report" && x.status === status)) &&
    (!q || [x.scholar, x.college, x.area, x.cat, x.type, x.place, x.text].filter(Boolean).join(" ").toLowerCase().includes(q))
  ).sort((a,b) => b.x.at - a.x.at);
}
function saveAdmin(okText){
  const saved = save();
  render();
  say("clearMsg", saved ? okText : "Changed on this page, but browser storage could not be updated.", !saved);
}
function adminItem({kind, x}){
  const report = kind === "Report";
  const li = item(report ? x.type : x.area,
    report ? `Report · ${x.cat} · ${x.urgency} urgency${x.place ? " · " + x.place : ""} · ${when(x)}`
           : `Rating · ${x.stars} / 5 · ${when(x)}`, x.text);
  li.append(el("p", `Scholar number: ${x.scholar || "Not given"} · College: ${x.college || "Not given"}`));
  const row = el("div", undefined, "row");
  if(report){
    const select = el("select");
    select.setAttribute("aria-label", "Status of report: " + x.type);
    options(select, STATUSES); select.value = x.status;
    select.onchange = () => { checkIdle(); if(!unlocked) return; x.status = select.value; saveAdmin("Status updated."); };
    row.append(select);
  }
  const del = el("button", "Delete", "btn ghost small");
  del.type = "button";
  let sure = false;
  del.onclick = () => {
    checkIdle(); if(!unlocked) return;
    if(!sure){ sure = true; del.textContent = "Tap again to delete"; return; }
    const list = report ? "problems" : "ratings";
    data[list] = data[list].filter(y => y !== x);
    saveAdmin("Entry deleted.");
  };
  del.onblur = () => { sure = false; del.textContent = "Delete"; };
  row.append(del); li.append(row);
  return li;
}
// While locked, no entry is placed on the page.
function renderAdmin(){
  if(!unlocked){ $("adminList").replaceChildren(); $("adminCount").textContent = ""; ["aOpen","aProgress","aDone"].forEach(id => $(id).textContent = "0"); return; }
  ["aOpen","aProgress","aDone"].forEach((id,i) => $(id).textContent = data.problems.filter(p => p.status === STATUSES[i]).length);
  const rows = filtered();
  $("adminCount").textContent = `Showing ${rows.length} of ${data.problems.length + data.ratings.length} entries.`;
  fill("adminList", rows.map(adminItem), "No matching entries.");
  $("exportBtn").disabled = !rows.length;
  $("clearBtn").hidden = !(data.ratings.length + data.problems.length);
}
["fKind","fStatus"].forEach(id => $(id).onchange = renderAdmin);
$("fSearch").oninput = renderAdmin;

// A leading quote stops spreadsheet apps from running typed text as a formula.
function csvCell(v){
  let s = String(v ?? "");
  if(/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
$("exportBtn").onclick = () => {
  checkIdle(); if(!unlocked) return;
  const head = ["Kind","Date and time","Scholar number","College","Area","Problem type","Rating","Urgency","Place","Status","Description"];
  const lines = filtered().map(({kind, x}) => [kind, new Date(x.at).toLocaleString("en-IN"), x.scholar, x.college,
    x.area || x.cat, x.type, x.stars, x.urgency, x.place, x.status, x.text]);
  const csv = "\ufeff" + [head, ...lines].map(l => l.map(csvCell).join(",")).join("\r\n");
  const a = el("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = "college-feedback.csv";
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

let armed = false;
function disarm(){ armed = false; $("clearBtn").textContent = "Clear all entries"; $("cancelBtn").hidden = true; }
$("clearBtn").onclick = () => {
  checkIdle(); if(!unlocked) return;
  if(!armed){ armed = true; say("clearMsg",""); $("clearBtn").textContent = "Yes, delete all entries"; $("cancelBtn").hidden = false; return; }
  data = emptyData();
  disarm();
  say("rateMsg",""); say("reportMsg","");
  saveAdmin("All saved entries were cleared.");
};
$("cancelBtn").onclick = () => { disarm(); $("clearBtn").focus(); };

// Stay in step with other open tabs, so one tab cannot overwrite another's entries.
window.addEventListener("storage", e => {
  if(e.key === LOCK_KEY || e.key === null) lock("The passcode changed in another tab.");
  if(e.key === SETTINGS_KEY || e.key === null){ settings = loadSettings(); applySettings(); if(unlocked) fillSettingsForm(); }
  if(e.key === KEY || e.key === null){ data = load(); disarm(); render(); }
});
// "Today" changes if the page is left open past midnight.
document.addEventListener("visibilitychange", () => { if(!document.hidden){ checkIdle(); render(); } });

/* ---------- Homepage and navigation ---------- */
$("homeAreas").append(...AREAS.map(a => el("li", a)));
$("homeProblems").append(...Object.entries(PROBLEMS).map(([cat, types]) => {
  const li = el("li");
  li.append(el("strong", cat), el("span", types.join(", ")));
  return li;
}));

const APP_SECTIONS = ["you","rate","report","summary","admin"];
function showView(id){
  const home = !APP_SECTIONS.includes(id);
  $("homeView").hidden = $("homeTitle").hidden = !home;
  $("appView").hidden = $("title").hidden = home;
  document.querySelectorAll("nav a").forEach(a => a.toggleAttribute("aria-current", a.hash === "#" + (home ? "home" : id)));
  if(home) window.scrollTo({ top: 0, behavior: "instant" });
  else $(id).scrollIntoView();
}
document.addEventListener("click", e => {
  const link = e.target.closest('a[href^="#"]');
  if(!link) return;
  e.preventDefault();
  const id = link.getAttribute("href").slice(1);
  try{ history.pushState(null, "", "#" + id); }catch(err){} // not allowed in some preview windows
  showView(id);
});
window.addEventListener("popstate", () => showView(location.hash.slice(1)));
window.addEventListener("hashchange", () => showView(location.hash.slice(1)));

applySettings();
showLock();
render();
showView(location.hash.slice(1));
