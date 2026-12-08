// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-purple; icon-glyph: th;

// Sudoku Adventure for Scriptable
// Picks a random unsolved Sudoku Adventure puzzle from your Google Sheet tracker,
// opens it in SudokuPad and logs it as solved or failed.
//
// Setup guide, updates and help: https://github.com/jach00lczyk/sudoku-adventure-scriptable
// You don't need to edit anything in this file – run it and follow the setup.

const VERSION = "1.2.0";
const REPO = "jach00lczyk/sudoku-adventure-scriptable";
const BRANCH = "main";
const RAW = `https://raw.githubusercontent.com/${REPO}/${BRANCH}`;
const README_URL = `https://github.com/${REPO}#readme`;
const SCRIPT_PATH_IN_REPO = "scriptable/SudokuAdventure.js";

const C = {
  bg: new Color("#0F1115"), text: Color.white(), muted: new Color("#A3A8B4"),
  accent: new Color("#F2B84B"), green: new Color("#3DD68C"), red: new Color("#FF7A6B"),
  blue: new Color("#8CBBFF"), surface: new Color("#181B22"), dark: new Color("#141414"),
};

// ───────────────────────── Storage (on this device) ─────────────────────────
// Connection (Web App URL + token) → iOS Keychain
// Settings, current puzzle, cached stats → Scriptable/Documents/sudoku-adventure/*.json
const fm = FileManager.local();
const DIR = fm.joinPath(fm.documentsDirectory(), "sudoku-adventure");
if (!fm.fileExists(DIR)) fm.createDirectory(DIR, true);
const STATE_PATH = fm.joinPath(DIR, "state.json");
const SETTINGS_PATH = fm.joinPath(DIR, "settings.json");
const THUMB_PATH = fm.joinPath(DIR, "thumb.jpg");
const KC_URL = "sudoku-adventure.url";
const KC_TOKEN = "sudoku-adventure.token";

const DEFAULT_SETTINGS = {
  askTime: false,       // ask for solve time when marking a puzzle as solved
  mode: "random",       // "random" | "next" (in puzzle order) | "prev" (reverse order, newest first)
  useFilter: false,     // only puzzles matching the sheet's Constraints Filter
  thumbnails: true,     // YouTube thumbnail of the puzzle video
  updateCheck: true,    // look for a new version on GitHub once a day
  failedPrompted: false,
  lastUpdateCheck: 0,
  latest: null,
};

const readJSON = (p, fallback) => { try { return fm.fileExists(p) ? JSON.parse(fm.readString(p)) : fallback; } catch (e) { return fallback; } };
const loadState = () => readJSON(STATE_PATH, {});
const updateState = (patch) => { const s = { ...loadState(), ...patch }; fm.writeString(STATE_PATH, JSON.stringify(s)); return s; };
const loadSettings = () => ({ ...DEFAULT_SETTINGS, ...readJSON(SETTINGS_PATH, {}) });
const updateSettings = (patch) => { const s = { ...loadSettings(), ...patch }; fm.writeString(SETTINGS_PATH, JSON.stringify(s)); return s; };

function getConnection() {
  if (!Keychain.contains(KC_URL) || !Keychain.contains(KC_TOKEN)) return null;
  return { url: Keychain.get(KC_URL), token: Keychain.get(KC_TOKEN) };
}

// Files from the pre-release version of this script
(function migrate() {
  const docs = fm.documentsDirectory();
  const moves = [["sudoku-adventure-state.json", STATE_PATH], ["sudoku-adventure-thumb.jpg", THUMB_PATH]];
  for (const [from, to] of moves) {
    const f = fm.joinPath(docs, from);
    if (fm.fileExists(f) && !fm.fileExists(to)) fm.move(f, to);
  }
})();

// ───────────────────────────────── API ─────────────────────────────────
async function api(params, conn = getConnection()) {
  if (!conn) throw new Error("Not connected. Open Settings → Connection.");
  const q = Object.entries({ ...params, token: conn.token })
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  const req = new Request(`${conn.url}?${q}`);
  req.timeoutInterval = 30;
  let res;
  try { res = await req.loadJSON(); }
  catch (e) { throw new Error("Couldn't reach your Apps Script. Check your internet connection and the Web App URL (Settings → Connection)."); }
  if (!res || typeof res !== "object") throw new Error("Unexpected response from your Apps Script.");
  if (res.error) {
    if (res.error === "Invalid token.") throw new Error("Invalid token. Check it in Settings → Connection.");
    throw new Error(res.error);
  }
  const patch = { serverVersion: res.version };
  if (res.stats) patch.stats = res.stats;
  if ("hasFailed" in res) patch.hasFailed = res.hasFailed;
  if ("hasTime" in res) patch.hasTime = res.hasTime;
  updateState(patch);
  return res;
}

function nextParams(skipRow) {
  const s = loadSettings();
  const p = { action: "next", mode: s.mode };
  if (s.useFilter) p.filter = 1;
  if (skipRow) p[s.mode === "random" ? "exclude" : "after"] = skipRow;
  return p;
}

// ─────────────────────────────── Updates ───────────────────────────────
function newer(a, b) {   // is version a newer than b?
  const pa = String(a || "0").split(".").map(Number), pb = String(b || "0").split(".").map(Number);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); }
  return false;
}

async function checkForUpdates(force = false) {
  const s = loadSettings();
  if (!force && s.latest && Date.now() - s.lastUpdateCheck < 24 * 3600 * 1000) return s.latest;
  const req = new Request(`${RAW}/version.json?t=${Date.now()}`);
  req.timeoutInterval = 10;
  const latest = await req.loadJSON();
  if (!latest || !latest.client) throw new Error("Couldn't read version.json from GitHub.");
  updateSettings({ latest, lastUpdateCheck: Date.now() });
  return latest;
}

function updateNotices() {
  const { latest, updateCheck } = loadSettings();
  if (!latest || !updateCheck) return {};
  const serverVersion = loadState().serverVersion;
  return {
    client: newer(latest.client, VERSION) ? latest.client : null,
    server: serverVersion && newer(latest.server, serverVersion) ? latest.server : null,
  };
}

// Updates are never installed silently: the user sees the notes and can review the code first.
async function confirmUpdate() {
  const latest = loadSettings().latest || {};
  const a = new Alert();
  a.title = `Update to v${latest.client}?`;
  a.message = (latest.notes ? `${latest.notes}\n\n` : "") +
    `The new version will be downloaded from github.com/${REPO} and replace this script. Your settings and connection are kept.\n\nYou can review the changes on GitHub first.`;
  a.addAction("Install");
  a.addAction("Review changes on GitHub");
  a.addCancelAction("Not now");
  const c = await a.present();
  if (c === 1) Safari.open(`https://github.com/${REPO}/commits/${BRANCH}`);
  return c === 0;
}

async function updateFlow() {
  if (await confirmUpdate()) await installUpdate();
}

async function installUpdate() {
  showLoading("Downloading update");
  const req = new Request(`${RAW}/${SCRIPT_PATH_IN_REPO}?t=${Date.now()}`);
  req.timeoutInterval = 20;
  const code = await req.loadString();
  const m = code.match(/const VERSION = "([\d.]+)"/);
  if (!m || code.length < 5000) throw new Error("The downloaded file doesn't look right. Try again later.");
  const path = module.filename;
  const target = path.includes("/Mobile Documents/") ? FileManager.iCloud() : FileManager.local();
  target.writeString(path, code);
  render(() => {
    header({ banners: false });
    spacer(110);
    text(`✓  Updated to v${m[1]}`, { height: 64, font: Font.boldSystemFont(22), color: C.dark, bg: C.green, center: true });
    spacer(14);
    text("Close and run the script again to use the new version.", { height: 30, center: true });
    spacer(30);
    button("Close", () => {}, { bg: C.bg, fg: C.muted, dismiss: true });
  });
}

// ───────────────────────────── Thumbnails ─────────────────────────────
function youtubeId(url) {
  const m = String(url || "").match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/)([\w-]{11})/);
  return m ? m[1] : null;
}

async function loadThumb(puzzle) {
  const id = youtubeId(puzzle.video);
  if (!id) return null;
  for (const name of ["maxresdefault", "hqdefault"]) {
    try {
      const req = new Request(`https://i.ytimg.com/vi/${id}/${name}.jpg`);
      req.timeoutInterval = 10;
      const img = await req.loadImage();
      if (req.response && req.response.statusCode === 200) return img;
    } catch (e) { /* try the next size */ }
  }
  return null;
}

// ───────────────────────── Time helpers ─────────────────────────
function fmtElapsed(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}
// "23:10" → "0:23:10"; "" → null; invalid → undefined
function normalizeTime(t) {
  t = String(t || "").trim();
  if (!t) return null;
  const parts = t.split(":").map((x) => x.trim());
  if (parts.length > 3 || parts.some((x) => !/^\d+$/.test(x))) return undefined;
  while (parts.length < 3) parts.unshift("0");
  const [h, m, s] = parts.map(Number);
  if (m > 59 || s > 59) return undefined;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// ───────────────────── One card, screens swapped in place ─────────────────────
const table = new UITable();
table.showSeparators = false;
let animTimer = null;
let busy = false;
let screenId = 0;       // bumps on every screen change, so late thumbnails don't overwrite a newer screen
let candidate = null;   // picked but not started yet
let candidateImg;       // its thumbnail (undefined = still loading)

const statsLine = (st) => st ? `✅ ${st.solved}  ·  ❌ ${st.failed}  ·  ${st.left} left of ${st.total}` : "Sudoku Adventure";
const tagsLine = (p) => String(p.constraints || "").split(",").map((s) => s.trim()).filter(Boolean).join(" · ");

function stopAnim() { if (animTimer) { animTimer.invalidate(); animTimer = null; } }
function render(build) {
  stopAnim();
  screenId++;
  table.removeAllRows();
  build();
  table.reload();
  return screenId;
}

function spacer(h = 10) { const r = new UITableRow(); r.height = h; r.backgroundColor = C.bg; table.addRow(r); }
function text(t, { height = 30, font = Font.systemFont(14), color = C.muted, center = false, bg = C.bg } = {}) {
  const r = new UITableRow(); r.height = height; r.backgroundColor = bg;
  const c = r.addText(t); c.titleFont = font; c.titleColor = color;
  if (center) c.centerAligned();
  table.addRow(r);
}

// dismiss: true closes the card on tap (used when opening Safari)
function button(label, onTap, { bg = C.surface, fg = C.text, dismiss = false, height = 56, font = Font.semiboldSystemFont(18) } = {}) {
  const r = new UITableRow(); r.height = height; r.backgroundColor = bg;
  r.dismissOnSelect = dismiss;
  r.onSelect = () => { if (!busy) run(onTap); };
  const c = r.addText(label); c.centerAligned();
  c.titleFont = font; c.titleColor = fg;
  table.addRow(r);
  spacer(8);
}

function settingRow(label, value, onTap) {
  const r = new UITableRow(); r.height = 52; r.backgroundColor = C.surface;
  r.dismissOnSelect = false;
  r.onSelect = () => { if (!busy) run(onTap); };
  const l = r.addText(label); l.titleFont = Font.systemFont(16); l.titleColor = C.text; l.widthWeight = 68;
  const v = r.addText(value); v.titleFont = Font.semiboldSystemFont(16); v.titleColor = C.accent; v.rightAligned(); v.widthWeight = 32;
  table.addRow(r);
  spacer(6);
}

function header({ banners = true } = {}) {
  spacer(14);
  text(statsLine(loadState().stats), { height: 26, font: Font.semiboldSystemFont(13), center: true });
  if (banners) {
    const n = updateNotices();
    if (n.client) { spacer(6); button(`⬆︎  Update available: v${n.client} – tap for details`, updateFlow, { bg: C.accent, fg: C.dark, height: 44, font: Font.semiboldSystemFont(15) }); }
    if (n.server) { spacer(6); button(`⚠︎  Apps Script update v${n.server} – how to update`, () => Safari.open(`https://github.com/${REPO}#updating`), { bg: C.surface, fg: C.accent, height: 44, font: Font.semiboldSystemFont(15), dismiss: true }); }
  }
  spacer(12);
}

function puzzleBlock(p, img, label, labelColor) {
  if (img === undefined) {
    const r = new UITableRow(); r.height = 210; r.backgroundColor = C.surface;
    const c = r.addText("Loading thumbnail…"); c.centerAligned(); c.titleColor = C.muted; c.titleFont = Font.systemFont(14);
    table.addRow(r); spacer(12);
  } else if (img) {
    const r = new UITableRow(); r.height = 210; r.backgroundColor = C.bg;
    r.addImage(img).centerAligned();
    table.addRow(r); spacer(12);
  }
  text(`${label}  ·  #${p.num}`, { height: 24, font: Font.semiboldSystemFont(13), color: labelColor });
  const info = new UITableRow(); info.height = 92; info.backgroundColor = C.bg;
  const ic = info.addText(p.title, `${p.setter}\n${tagsLine(p)}`);
  ic.titleFont = Font.boldSystemFont(26); ic.titleColor = C.text;
  ic.subtitleFont = Font.systemFont(15); ic.subtitleColor = C.muted;
  table.addRow(info);
  spacer(12);
}

const settingsButton = () => button("⚙︎  Settings", showSettings, { bg: C.bg, fg: C.muted, height: 44, font: Font.systemFont(15) });
const closeButton = () => button("Close", () => {}, { bg: C.bg, fg: C.muted, dismiss: true, height: 44, font: Font.systemFont(15) });

// Tap handler: blocks double taps, shows an error screen with "Try again"
async function run(fn) {
  busy = true;
  try { await fn(); }
  catch (e) { showError(String(e.message || e), fn); }
  finally { busy = false; }
}

// ─────────────────────────────── Screens ───────────────────────────────
function showLoading(msg) {
  stopAnim();
  screenId++;
  const frames = ["◐", "◓", "◑", "◒"];
  let i = 0;
  const draw = () => {
    table.removeAllRows();
    header({ banners: false });
    spacer(150);
    text(`${frames[i % 4]}  ${msg}`, { height: 40, font: Font.semiboldSystemFont(20), color: C.text, center: true });
    text("one moment…", { height: 24, center: true });
    table.reload();
    i++;
  };
  draw();
  animTimer = Timer.schedule(350, true, draw);
}

function showError(msg, retry) {
  render(() => {
    header({ banners: false });
    spacer(90);
    text("Something went wrong", { height: 40, font: Font.boldSystemFont(22), color: C.text, center: true });
    const r = new UITableRow(); r.height = 80; r.backgroundColor = C.bg;
    const c = r.addText(msg); c.centerAligned(); c.titleColor = C.muted; c.titleFont = Font.systemFont(14);
    table.addRow(r);
    spacer(20);
    button("↻  Try again", retry);
    settingsButton();
    closeButton();
  });
}

async function home() {
  const cur = loadState().current;
  if (cur) return showProgress(cur);
  if (candidate) return showPick(candidate);
  return pickNew();
}

async function pickNew(skipRow) {
  showLoading("Picking a puzzle");
  const res = await api(nextParams(skipRow));
  if (res.done) {
    candidate = null;
    render(() => {
      header();
      spacer(110);
      text("🎉  All done!", { height: 40, font: Font.boldSystemFont(22), color: C.text, center: true });
      text("Every puzzle is solved. New ones will show up as soon as they're released.", { height: 30, center: true });
      spacer(20);
      settingsButton();
      closeButton();
    });
    return;
  }
  candidate = { ...res.puzzle, retry: !!res.retry };
  candidateImg = loadSettings().thumbnails ? undefined : null;
  showPick(candidate);
  if (candidateImg === undefined) {
    const p = candidate;
    loadThumb(p).then((img) => { if (candidate === p) { candidateImg = img; showPick(p); } });
  }
}

function showPick(p) {
  render(() => {
    header();
    const label = p.retry ? "SECOND CHANCE · FAILED BEFORE" : (loadSettings().mode === "random" ? "RANDOM PICK" : "NEXT UP");
    puzzleBlock(p, candidateImg, label, p.retry ? C.red : C.accent);
    if (p.retry) { text("No unsolved puzzles left – here's one you failed before.", { height: 26, font: Font.systemFont(13), center: true }); spacer(8); }
    button("▶︎  Play in SudokuPad", () => startPuzzle(p, candidateImg), { bg: C.accent, fg: C.dark, dismiss: true });
    button(p.retry ? "🎲  Pick another failed one" : "🎲  Pick another", () => pickNew(p.row));
    settingsButton();
    closeButton();
  });
}

function startPuzzle(p, img) {
  updateState({ current: p, startedAt: Date.now() });
  if (img) fm.writeImage(THUMB_PATH, img);
  else if (fm.fileExists(THUMB_PATH)) fm.remove(THUMB_PATH);
  candidate = null;
  Safari.open(p.url);
}

function showProgress(cur) {
  const hasFailed = loadState().hasFailed !== false;
  const draw = (img) => render(() => {
    header();
    puzzleBlock(cur, img, "IN PROGRESS", C.blue);
    button("✓  Solved", () => saveResult(cur, "solved"), { bg: C.green, fg: C.dark });
    if (hasFailed) button("✕  Failed", () => saveResult(cur, "failed"), { bg: C.red, fg: C.dark });
    button("▶︎  Keep playing", () => Safari.open(cur.url), { dismiss: true });
    if (cur.video) button("📺  Watch the solution", () => Safari.open(cur.video), { dismiss: true });
    button("⏭  Skip – pick another", async () => { updateState({ current: null, startedAt: null }); await pickNew(cur.row); });
    if (!hasFailed) text("Add the “Failed” column in Settings to log failed puzzles.", { height: 30, font: Font.systemFont(12), center: true });
    settingsButton();
    closeButton();
  });
  if (fm.fileExists(THUMB_PATH)) return draw(fm.readImage(THUMB_PATH));
  if (!loadSettings().thumbnails) return draw(null);
  const id = draw(undefined);
  loadThumb(cur).then((img) => {
    if (img) fm.writeImage(THUMB_PATH, img);
    if (id === screenId) draw(img);
  });
}

// Returns "h:mm:ss", null (no time) or false (cancelled)
async function askSolveTime() {
  const state = loadState();
  const suggested = state.startedAt ? fmtElapsed(Date.now() - state.startedAt) : "";
  let value = suggested;
  while (true) {
    const a = new Alert();
    a.title = "Solve time";
    a.message = suggested
      ? "Time since you tapped Play. Edit it if you took breaks (h:mm:ss)."
      : "Enter your time (h:mm:ss), e.g. 0:24:10.";
    a.addTextField("0:00:00", value);
    a.addAction("Save");
    a.addAction("Save without time");
    a.addCancelAction("Cancel");
    const choice = await a.present();
    if (choice === -1) return false;
    if (choice === 1) return null;
    value = a.textFieldValue(0);
    const t = normalizeTime(value);
    if (t !== undefined) return t;
    const e = new Alert();
    e.title = "Invalid time"; e.message = "Use h:mm:ss (like 0:24:10) or mm:ss (like 24:10).";
    e.addAction("OK"); await e.present();
  }
}

async function saveResult(cur, result) {
  const solved = result === "solved";
  const params = { action: "mark", url: cur.url, result };
  if (solved && loadSettings().askTime && loadState().hasTime !== false) {
    const t = await askSolveTime();
    if (t === false) return;
    if (t) params.time = t;
  }
  showLoading(solved ? "Saving: solved" : "Saving: failed");
  await api(params);
  updateState({ current: null, startedAt: null });
  render(() => {
    header();
    spacer(50);
    text(solved ? "✓  Saved as solved" : "✕  Saved as failed",
      { height: 64, font: Font.boldSystemFont(22), color: C.dark, bg: solved ? C.green : C.red, center: true });
    spacer(14);
    text(`#${cur.num} ${cur.title}`, { height: 34, font: Font.semiboldSystemFont(18), color: C.text, center: true });
    text(params.time ? `Time ${params.time} · saved to your sheet` : "Saved to your sheet.", { height: 26, center: true });
    spacer(36);
    button("🎲  Pick the next one", () => pickNew(cur.row), { bg: C.accent, fg: C.dark });
    if (!solved && cur.video) button("📺  Watch the solution", () => Safari.open(cur.video), { dismiss: true });
    closeButton();
  });
}

// ─────────────────────────────── Settings ───────────────────────────────
function showSettings() {
  const s = loadSettings(), st = loadState();
  const conn = getConnection();
  render(() => {
    spacer(14);
    text("Settings", { height: 44, font: Font.boldSystemFont(26), color: C.text });
    spacer(8);
    settingRow("Ask for solve time", s.askTime ? "On" : "Off", () => { updateSettings({ askTime: !s.askTime }); showSettings(); });
    settingRow("Puzzle order", MODE_LABELS[s.mode] || MODE_LABELS.random, cycleOrder);
    settingRow("Only Constraints Filter matches", s.useFilter ? "On" : "Off", () => { updateSettings({ useFilter: !s.useFilter }); showSettings(); });
    settingRow("Thumbnails", s.thumbnails ? "On" : "Off", () => { updateSettings({ thumbnails: !s.thumbnails }); showSettings(); });
    settingRow("Update notifications", s.updateCheck ? "On" : "Off", () => { updateSettings({ updateCheck: !s.updateCheck }); showSettings(); });
    if (st.hasFailed === false) settingRow("Add “Failed” column to sheet", "Add", addFailedFromSettings);
    settingRow("Connection", conn ? "Edit" : "Set up", async () => { await editConnection(); showSettings(); });
    settingRow("Check for updates now", `v${VERSION}`, checkUpdatesFromSettings);
    settingRow("Help & setup guide", "Open", () => Safari.open(README_URL));
    spacer(10);
    text(`App v${VERSION} · Apps Script v${st.serverVersion || "?"}`, { height: 24, font: Font.systemFont(12), center: true });
    spacer(10);
    button("Done", home, { bg: C.accent, fg: C.dark });
  });
}

const MODE_LABELS = { random: "Random", next: "In order", prev: "Reverse order" };
const MODE_CYCLE = { random: "next", next: "prev", prev: "random" };

async function cycleOrder() {
  const mode = MODE_CYCLE[loadSettings().mode] || "next";
  const server = loadState().serverVersion;
  if (mode === "prev" && server && newer("1.2.0", server)) {   // older Apps Script treats "prev" as random
    const a = new Alert();
    a.title = "Update your Apps Script";
    a.message = `Reverse order needs Apps Script v1.2.0 or newer (yours is v${server}). See “Updating” in the README.`;
    a.addAction("Open README"); a.addCancelAction("Skip");
    if ((await a.present()) === 0) Safari.open(`https://github.com/${REPO}#updating`);
    updateSettings({ mode: "random" });
    return showSettings();
  }
  updateSettings({ mode });
  showSettings();
}

async function addFailedFromSettings() {
  if (!(await confirmAddFailed())) return showSettings();
  showLoading("Adding the “Failed” column");
  await api({ action: "addFailed" });
  updateSettings({ failedPrompted: true });
  showSettings();
}

async function checkUpdatesFromSettings() {
  showLoading("Checking for updates");
  const latest = await checkForUpdates(true);
  const server = loadState().serverVersion;
  if (newer(latest.client, VERSION)) {
    if (await confirmUpdate()) return installUpdate();
  } else {
    const n = { server: server && newer(latest.server, server) ? latest.server : null };
    const a = new Alert();
    a.title = "You're up to date";
    a.message = `App v${VERSION}` + (n.server ? `\n\nYour Apps Script can be updated to v${n.server} – see “Updating” in the README.` : "");
    a.addAction("OK"); await a.present();
  }
  showSettings();
}

// ─────────────────────────── Setup (alerts) ───────────────────────────
async function confirmAddFailed() {
  const a = new Alert();
  a.title = "Add a “Failed” column?";
  a.message = "Your sheet has no “Failed” column yet. It's needed to log puzzles you couldn't solve (they won't be picked again).\n\nA checkbox column called “Failed” will be inserted right after “Solved”. Nothing else in your sheet changes.";
  a.addAction("Add column");
  a.addCancelAction("Not now");
  return (await a.present()) === 0;
}

// Asks for the Web App URL and token, tests them, saves to Keychain. Returns the info response or null.
async function editConnection() {
  const old = getConnection() || { url: "", token: "" };
  let url = old.url, token = old.token;
  while (true) {
    const a = new Alert();
    a.title = "Connect your sheet";
    a.message = "Paste the Web App URL (ends with /exec) and the token printed by setup() in Apps Script.";
    a.addTextField("https://script.google.com/macros/s/…/exec", url);
    a.addTextField("Token", token);
    a.addAction("Connect");
    a.addCancelAction("Cancel");
    if ((await a.present()) === -1) return null;
    url = a.textFieldValue(0).trim();
    token = a.textFieldValue(1).trim();

    let problem = null, info = null;
    if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url)) problem = "The Web App URL should start with https://script.google.com/ and end with /exec.";
    else if (!token) problem = "Please enter the token.";
    else {
      try { info = await api({ action: "info" }, { url, token }); }
      catch (e) { problem = String(e.message || e).replace(" Check it in Settings → Connection.", ""); }
    }
    if (!problem) {
      Keychain.set(KC_URL, url);
      Keychain.set(KC_TOKEN, token);
      return info;
    }
    const e = new Alert();
    e.title = "Couldn't connect";
    e.message = problem;
    e.addAction("Try again");
    e.addCancelAction("Cancel");
    if ((await e.present()) === -1) return null;
  }
}

async function firstRunSetup() {
  const w = new Alert();
  w.title = "Sudoku Adventure 👋";
  w.message = "This app picks a random unsolved puzzle from your Sudoku Adventure tracking sheet and logs your results there.\n\nYou'll need the Web App URL and token from the Apps Script setup (steps 1–3 in the guide).";
  w.addAction("Connect");
  w.addAction("Open setup guide");
  w.addCancelAction("Cancel");
  const c = await w.present();
  if (c === 1) { Safari.open(README_URL); return false; }
  if (c !== 0) return false;

  const info = await editConnection();
  if (!info) return false;

  const t = new Alert();
  t.title = "Log solve times?";
  t.message = "When you mark a puzzle as solved, the app can suggest the time since you tapped Play and save it in the Time column.\n\nYou can change this later in Settings.";
  t.addAction("Yes, ask for time");
  t.addAction("No");
  updateSettings({ askTime: (await t.present()) === 0 });

  if (!info.hasFailed) {
    if (await confirmAddFailed()) {
      try { await api({ action: "addFailed" }); }
      catch (e) { const x = new Alert(); x.title = "Couldn't add the column"; x.message = String(e.message || e); x.addAction("OK"); await x.present(); }
    }
  }
  updateSettings({ failedPrompted: true });
  return true;
}

// ─────────────────────────────── Widget ───────────────────────────────
function darken(img) {
  const dc = new DrawContext();
  dc.size = img.size; dc.opaque = true;
  dc.drawImageAtPoint(img, new Point(0, 0));
  dc.setFillColor(new Color("#000000", 0.55));
  dc.fillRect(new Rect(0, 0, img.size.width, img.size.height));
  return dc.getImage();
}

function buildWidget() {
  const state = loadState();
  const cur = state.current;
  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.url = URLScheme.forRunningScript();
  if (cur && fm.fileExists(THUMB_PATH)) w.backgroundImage = darken(fm.readImage(THUMB_PATH));

  const head = w.addText(cur ? "● IN PROGRESS" : "SUDOKU ADVENTURE");
  head.font = Font.semiboldSystemFont(10);
  head.textColor = cur ? C.blue : C.muted;
  w.addSpacer();

  const t = w.addText(cur ? `#${cur.num} ${cur.title}` : "Tap to pick a puzzle");
  t.font = Font.boldSystemFont(15); t.textColor = C.text; t.lineLimit = 2;
  if (cur) {
    const c = w.addText(tagsLine(cur));
    c.font = Font.systemFont(11); c.textColor = new Color("#D5D8DE"); c.lineLimit = 1;
  }
  if (state.stats) {
    w.addSpacer(4);
    const s = w.addText(`✅ ${state.stats.solved} · ❌ ${state.stats.failed} · ${state.stats.left} left`);
    s.font = Font.systemFont(10); s.textColor = C.muted; s.minimumScaleFactor = 0.6;
  }
  return w;
}

// ─────────────────────────────── Start ───────────────────────────────
if (config.runsInWidget) {
  Script.setWidget(buildWidget());
} else {
  let ready = !!getConnection();
  if (!ready) ready = await firstRunSetup();
  if (ready) {
    const cur = loadState().current;
    showLoading(cur ? "Loading" : "Picking a puzzle");
    const closed = table.present(false);
    if (loadSettings().updateCheck) checkForUpdates().catch(() => {});   // at most once a day, in the background
    await run(home);
    await closed;                               // the script ends when the card is closed
    stopAnim();
  }
}
Script.complete();
