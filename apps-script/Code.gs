/**
 * Sudoku Adventure for Scriptable – Apps Script API
 * https://github.com/jach00lczyk/sudoku-adventure-scriptable
 *
 * Paste this file into YOUR copy of the "Sudoku Adventure Personal Tracking" sheet
 * (Extensions → Apps Script), run setup() once, then deploy as a Web App.
 * Full instructions: see README.md in the repository.
 */

/** @OnlyCurrentDoc */  // the script can only access the spreadsheet it is attached to

const VERSION = '1.2.0';
const SHEET_NAME = 'Sudoku Adventure Puzzles';

// Columns are found by their header text (row 1), so their order does not matter.
const HEADERS = {
  num:         (h) => h === 'puzzle number',
  title:       (h) => h === 'title',
  setter:      (h) => h === 'setter',
  constraints: (h) => h === 'constraints',
  url:         (h) => h === 'puzzle link',
  video:       (h) => h === 'video link',
  solved:      (h) => h === 'solved',
  failed:      (h) => h === 'failed',
  time:        (h) => h.startsWith('time'),
  filter:      (h) => h.startsWith('filter match'),
};
const REQUIRED = ['num', 'title', 'url', 'solved'];

// ───────────────────────── Run this once from the editor ─────────────────────────

/** Creates your access token and checks the sheet. Run it from the editor (▶ Run). */
function setup() {
  const props = PropertiesService.getScriptProperties();
  let token = props.getProperty('TOKEN');
  if (!token) {
    token = Utilities.getUuid().replace(/-/g, '');
    props.setProperty('TOKEN', token);
  }
  const { cols } = sheet_();
  Logger.log('✅ Setup done (API version ' + VERSION + ').');
  Logger.log('🔑 Your token: ' + token);
  Logger.log(cols.failed
    ? '"Failed" column found.'
    : 'No "Failed" column yet – the Scriptable app will offer to add it.');
  Logger.log('Next: Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone).');
}

/** Creates a new token (the old one stops working). Run it if your token leaked. */
function resetToken() {
  PropertiesService.getScriptProperties().deleteProperty('TOKEN');
  setup();
}

// ───────────────────────────────── Web App API ─────────────────────────────────

function doGet(e) {
  const p = (e && e.parameter) || {};
  const token = PropertiesService.getScriptProperties().getProperty('TOKEN');
  if (!token) return json_({ error: 'Not set up yet. Run setup() in the Apps Script editor first.', version: VERSION });
  if (p.token !== token) return json_({ error: 'Invalid token.', version: VERSION });
  try {
    let out;
    switch (p.action) {
      case 'info':      out = info_(); break;
      case 'next':      out = next_(p); break;
      case 'mark':      out = withLock_(() => mark_(p)); break;
      case 'addFailed': out = withLock_(() => addFailedColumn_()); break;
      default: throw new Error('Unknown action: ' + p.action);
    }
    out.version = VERSION;
    return json_(out);
  } catch (err) {
    return json_({ error: String((err && err.message) || err), version: VERSION });
  }
}

function info_() {
  const { rows, cols } = read_();
  return { stats: stats_(rows), hasFailed: !!cols.failed, hasTime: !!cols.time };
}

/**
 * p.mode = 'random' | 'next' (ascending) | 'prev' (descending); p.exclude = row to skip (random);
 * p.after = row to continue from (next: the one after it, prev: the one before it); p.filter = '1'
 * When no unsolved puzzles are left, previously failed ones are offered again (retry: true).
 */
function next_(p) {
  const { rows, cols } = read_();
  let pool = rows.filter((r) => !r.solved && !r.failed);
  let retry = false;
  if (!pool.length) {
    pool = rows.filter((r) => r.failed && !r.solved);
    retry = pool.length > 0;
  }

  if (p.filter === '1' && cols.filter) {
    const matched = pool.filter((r) => r.filter);   // "Filter Match" column (Constraints Filter tab)
    if (matched.length) pool = matched;
  }
  const exclude = Number(p.exclude) || 0;
  if (exclude && pool.length > 1) pool = pool.filter((r) => r.row !== exclude);

  const base = { stats: stats_(rows), hasFailed: !!cols.failed, hasTime: !!cols.time };
  if (!pool.length) return Object.assign(base, { done: true });

  let pick;
  if (p.mode === 'next') {
    const doneRows = rows.filter((r) => r.solved || r.failed).map((r) => r.row);
    const after = p.after ? Number(p.after) : (doneRows.length ? Math.max.apply(null, doneRows) : 0);
    pick = pool.find((r) => r.row > after) || pool[0];   // wraps around at the end
  } else if (p.mode === 'prev') {
    // Newest first: the highest unsolved row, or the one before p.after when skipping
    const before = p.after ? Number(p.after) : Infinity;
    const desc = pool.slice().sort((a, b) => b.row - a.row);
    pick = desc.find((r) => r.row < before) || desc[0];   // wraps around at the start
  } else {
    pick = pool[Math.floor(Math.random() * pool.length)];
  }
  return Object.assign(base, { puzzle: pick, retry });
}

/** p.url = puzzle link; p.result = 'solved' | 'failed'; p.time = '0:23:10' (optional) */
function mark_(p) {
  const { sh, rows, cols } = read_();
  const r = rows.find((x) => x.url === p.url);
  if (!r) throw new Error('Puzzle not found in the sheet: ' + p.url);
  if (p.result !== 'solved' && p.result !== 'failed') throw new Error('Invalid result: ' + p.result);
  if (p.result === 'failed' && !cols.failed) throw new Error('Your sheet has no "Failed" column.');

  sh.getRange(r.row, cols.solved).setValue(p.result === 'solved');
  if (cols.failed) sh.getRange(r.row, cols.failed).setValue(p.result === 'failed');
  if (p.time && cols.time) {
    if (!/^\d{1,3}:[0-5]\d:[0-5]\d$/.test(p.time)) throw new Error('Invalid time: ' + p.time);
    sh.getRange(r.row, cols.time).setValue(p.time);
  }
  r.solved = p.result === 'solved';
  r.failed = p.result === 'failed';
  return { ok: true, puzzle: r, stats: stats_(rows), hasFailed: !!cols.failed, hasTime: !!cols.time };
}

/** Inserts a "Failed" checkbox column right after "Solved". Safe to call twice. */
function addFailedColumn_() {
  const { sh, cols } = sheet_();
  if (!cols.failed) {
    const c = cols.solved;
    const n = sh.getMaxRows();
    sh.insertColumnAfter(c);
    sh.getRange(1, c, n, 1).copyTo(sh.getRange(1, c + 1, n, 1), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    sh.getRange(1, c + 1).setValue('Failed');
    sh.getRange(2, c + 1, n - 1, 1).insertCheckboxes();
  }
  return info_();
}

// ───────────────────────────────── Helpers ─────────────────────────────────

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('This Apps Script project is not attached to a spreadsheet. Open your tracker sheet → Extensions → Apps Script and paste the code there.');
  const sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('Sheet "' + SHEET_NAME + '" not found. Is this a copy of the Sudoku Adventure tracking sheet?');
  const header = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
    .map((h) => String(h).trim().toLowerCase());
  const cols = {};
  Object.keys(HEADERS).forEach((key) => {
    const i = header.findIndex(HEADERS[key]);
    if (i >= 0) cols[key] = i + 1;
  });
  const missing = REQUIRED.filter((k) => !cols[k]);
  if (missing.length) throw new Error('Missing column(s) in "' + SHEET_NAME + '": ' + missing.join(', '));
  return { sh, cols };
}

function read_() {
  const { sh, cols } = sheet_();
  const last = sh.getLastRow();
  const values = last > 1 ? sh.getRange(2, 1, last - 1, sh.getLastColumn()).getValues() : [];
  const get = (r, key) => (cols[key] ? r[cols[key] - 1] : '');
  const rows = values.map((r, i) => ({
    row: i + 2,
    num: get(r, 'num'),
    title: String(get(r, 'title')),
    setter: String(get(r, 'setter')),
    constraints: String(get(r, 'constraints')),
    url: String(get(r, 'url')),
    video: String(get(r, 'video')),
    solved: get(r, 'solved') === true,
    failed: get(r, 'failed') === true,
    filter: get(r, 'filter') === true,
  })).filter((r) => r.url.startsWith('http'));
  return { sh, rows, cols };
}

function stats_(rows) {
  const solved = rows.filter((r) => r.solved).length;
  const failed = rows.filter((r) => r.failed).length;
  return { solved, failed, total: rows.length, left: rows.length - solved - failed };
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
