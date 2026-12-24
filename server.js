#!/usr/bin/env node
'use strict';

/* ==========================================================================
   KipKul Staff — local server (no Google account needed)
   --------------------------------------------------------------------------
   Runs the real Code.gs backend inside Node.js with small in-memory stand-ins
   for Google Sheets, Apps Script properties, locking and utilities.

   - Data is saved to local-data/kipkul-data.json after every change.
   - The app is served at http://localhost:8080 (change with PORT / HOST).
   - Only the app's static files and /api are reachable over HTTP. Source
     files, Code.gs, SETUP.md and the local-data folder are never served.

   Start it from the app folder:
       node server.js

   Optional environment variables:
       PORT              port to listen on (default 8080)
       HOST              address to bind to (default 127.0.0.1, this PC only)
       KIPKUL_DATA_FILE  where to store data (default local-data/kipkul-data.json)
       KIPKUL_DEBUG=1    also answer GET /debug/state (for automated tests)
   ========================================================================== */

const fs = require('fs');
const http = require('http');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const ROOT = __dirname;
const HOST = process.env.HOST || '127.0.0.1';
const PORT = readPort(process.env.PORT);
const DATA_FILE = path.resolve(process.env.KIPKUL_DATA_FILE || path.join(ROOT, 'local-data', 'kipkul-data.json'));
const DATA_DIR = path.dirname(DATA_FILE);
const RECEIPTS_DIR = path.join(DATA_DIR, 'receipts');
const DEBUG = process.env.KIPKUL_DEBUG === '1';
const MAX_BODY_BYTES = 4 * 1024 * 1024;
const SPREADSHEET_ID = 'kipkul-local-sheet';

const DISPLAY_HOST = /^(?:127\.0\.0\.1|localhost|0\.0\.0\.0|::|::1)$/i.test(HOST) ? 'localhost' : HOST;
const DISPLAY_URL = 'http://' + bracketHost(DISPLAY_HOST) + ':' + PORT;

const SECURITY_HEADERS = Object.freeze({
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY'
});

/* --------------------------------------------------------------------------
   1. Fake Google services (just enough for Code.gs)
   -------------------------------------------------------------------------- */

function makeRange(sheet, row, col, numRows, numCols) {
  return {
    getValues() {
      const out = [];
      for (let r = 0; r < numRows; r++) {
        const line = [];
        for (let c = 0; c < numCols; c++) {
          const rr = row - 1 + r;
          const cc = col - 1 + c;
          line.push(sheet._v[rr] && sheet._v[rr][cc] !== undefined ? sheet._v[rr][cc] : '');
        }
        out.push(line);
      }
      return out;
    },
    setValues(vals) {
      for (let r = 0; r < vals.length; r++) {
        const rr = row - 1 + r;
        if (!sheet._v[rr]) sheet._v[rr] = [];
        for (let c = 0; c < vals[r].length; c++) sheet._v[rr][col - 1 + c] = vals[r][c];
      }
      return this;
    },
    // Formatting calls are deliberately ignored: local mode stores values only.
    setNumberFormat() { return this; },
    setFontWeight() { return this; },
    setFontColor() { return this; },
    setBackground() { return this; },
    setVerticalAlignment() { return this; }
  };
}

class FakeSheet {
  constructor(name, values) {
    this.name = name;
    this._v = Array.isArray(values) ? values : [];
  }
  getName() { return this.name; }
  getDataRange() {
    let maxR = 0;
    let maxC = 0;
    this._v.forEach((row, i) => {
      if (row) {
        maxR = i + 1;
        maxC = Math.max(maxC, row.length);
      }
    });
    return makeRange(this, 1, 1, Math.max(maxR, 1), Math.max(maxC, 1));
  }
  appendRow(vals) {
    this._v.push(vals.slice());
  }
  getLastRow() {
    let last = 0;
    this._v.forEach((row, i) => {
      if (row && row.some((x) => x !== '' && x !== null && x !== undefined)) last = i + 1;
    });
    return last;
  }
  getRange(row, col, nr, nc) {
    return makeRange(this, row, col, nr === undefined ? 1 : nr, nc === undefined ? 1 : nc);
  }
  deleteRow(row) {
    this._v.splice(row - 1, 1);
  }
  // Formatting methods used by setupSpreadsheet_() — no-ops in local mode.
  setFrozenRows() { return this; }
  setRowHeight() { return this; }
  setColumnWidth() { return this; }
}

class FakeSpreadsheet {
  constructor(id) {
    this.id = id || SPREADSHEET_ID;
    this._sheets = Object.create(null);
  }
  getId() { return this.id; }
  getSheetByName(name) { return this._sheets[name] || null; }
  insertSheet(name) {
    if (this._sheets[name]) throw new Error('Sheet already exists: ' + name);
    const sheet = new FakeSheet(name);
    this._sheets[name] = sheet;
    return sheet;
  }
  sheetNames() { return Object.keys(this._sheets); }
}

const fakeSS = new FakeSpreadsheet(SPREADSHEET_ID);
const scriptProps = Object.create(null);

function hashBuffer(algorithm, value) {
  let buf;
  if (Array.isArray(value)) {
    buf = Buffer.from(value.map((b) => (b < 0 ? b + 256 : b)));
  } else if (Buffer.isBuffer(value)) {
    buf = value;
  } else {
    buf = Buffer.from(String(value), 'utf8');
  }
  const name = String(algorithm || 'sha256').toLowerCase().replace(/-/g, '');
  return crypto.createHash(name).update(buf).digest();
}

function formatDateInZone(date, timeZone, pattern) {
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) throw new Error('Invalid date passed to Utilities.formatDate');
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timeZone || 'Asia/Kuala_Lumpur',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(d);
  const pick = (type) => parts.find((p) => p.type === type).value;
  const tokens = {
    yyyy: pick('year'),
    yy: pick('year').slice(-2),
    MM: pick('month'),
    dd: pick('day'),
    HH: pick('hour'),
    mm: pick('minute'),
    ss: pick('second')
  };
  // Longest tokens first so yyyy wins over yy and MM is not confused with mm.
  return String(pattern).replace(/yyyy|yy|MM|dd|HH|mm|ss/g, (m) => tokens[m]);
}

/* ---- Fake DriveApp: receipt files live under <data folder>/receipts/ ----
   Code.gs uses DriveApp folders so receipts are stored in Google Drive in the
   online setup. Locally the same calls save real image files in folders by
   month, work area / staff member. File IDs are stable across restarts. */

function makeIterator(items) {
  let index = 0;
  return {
    hasNext: () => index < items.length,
    next: () => {
      if (index >= items.length) throw new Error('Iterator has no more items');
      return items[index++];
    }
  };
}

function signedBytes(buf) {
  return Array.from(buf, (b) => (b > 127 ? b - 256 : b));
}

function bytesToBuffer(value) {
  if (Array.isArray(value)) return Buffer.from(value.map((b) => (b < 0 ? b + 256 : Number(b) & 255)));
  if (Buffer.isBuffer(value)) return value;
  return Buffer.from(String(value), 'utf8');
}

function encodeDriveId(relParts) {
  return 'local:' + Buffer.from(relParts.join('/'), 'utf8').toString('base64url');
}

function decodeDriveId(id) {
  if (typeof id !== 'string' || !id.startsWith('local:')) return null;
  let joined;
  try { joined = Buffer.from(id.slice(6), 'base64url').toString('utf8'); } catch (err) { return null; }
  const parts = joined.split('/').filter((p) => p && p !== '.' && p !== '..');
  if (!parts.length) return null;
  const abs = path.resolve(RECEIPTS_DIR, ...parts);
  const base = path.resolve(RECEIPTS_DIR) + path.sep;
  if (!abs.startsWith(base)) return null;
  return { abs: abs, parts: parts };
}

const DRIVE_MIME_BY_EXT = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

class FakeDriveFile {
  constructor(abs, parts) {
    this.abs = abs;
    this.parts = parts;
  }
  getId() { return encodeDriveId(this.parts); }
  getName() { return this.parts[this.parts.length - 1]; }
  getMimeType() { return DRIVE_MIME_BY_EXT[path.extname(this.abs).toLowerCase()] || 'application/octet-stream'; }
  getSize() { return fs.existsSync(this.abs) ? fs.statSync(this.abs).size : 0; }
  getBlob() {
    if (!fs.existsSync(this.abs)) throw new Error('File not found');
    return { getBytes: () => signedBytes(fs.readFileSync(this.abs)) };
  }
  setTrashed() {
    try { fs.rmSync(this.abs, { force: true }); } catch (err) { /* already gone */ }
    return this;
  }
}

class FakeDriveFolder {
  constructor(parts) {
    this.parts = parts;
  }
  absPath() { return path.join(RECEIPTS_DIR, ...this.parts); }
  getName() { return this.parts[this.parts.length - 1]; }
  getFoldersByName(name) {
    const abs = path.join(this.absPath(), String(name));
    if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) {
      return makeIterator([new FakeDriveFolder(this.parts.concat([String(name)]))]);
    }
    return makeIterator([]);
  }
  createFolder(name) {
    const clean = String(name);
    const parts = this.parts.concat([clean]);
    fs.mkdirSync(path.join(RECEIPTS_DIR, ...parts), { recursive: true });
    return new FakeDriveFolder(parts);
  }
  createFile(name, bytes, mimeType) {
    const clean = String(name);
    const parts = this.parts.concat([clean]);
    const abs = path.join(RECEIPTS_DIR, ...parts);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, bytesToBuffer(bytes));
    return new FakeDriveFile(abs, parts);
  }
}

const fakeDrive = {
  getFoldersByName(name) {
    const clean = String(name);
    const abs = path.join(RECEIPTS_DIR, clean);
    if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) {
      return makeIterator([new FakeDriveFolder([clean])]);
    }
    return makeIterator([]);
  },
  createFolder(name) {
    const clean = String(name);
    fs.mkdirSync(path.join(RECEIPTS_DIR, clean), { recursive: true });
    return new FakeDriveFolder([clean]);
  },
  getFileById(id) {
    const decoded = decodeDriveId(id);
    if (!decoded || !fs.existsSync(decoded.abs) || !fs.statSync(decoded.abs).isFile()) {
      throw new Error('File not found');
    }
    return new FakeDriveFile(decoded.abs, decoded.parts);
  }
};

const sandbox = {
  console,
  SpreadsheetApp: {
    getActiveSpreadsheet: () => fakeSS,
    openById: (id) => (id === fakeSS.id ? fakeSS : null),
    getUi: () => { throw new Error('No spreadsheet UI in local mode'); }
  },
  PropertiesService: {
    getScriptProperties: () => ({
      getProperty: (key) => (Object.prototype.hasOwnProperty.call(scriptProps, key) ? scriptProps[key] : null),
      setProperty: (key, value) => { scriptProps[key] = String(value); return sandbox.PropertiesService; },
      deleteProperty: (key) => { delete scriptProps[key]; return sandbox.PropertiesService; }
    })
  },
  LockService: {
    // Requests are handled one at a time on Node's single thread, so the lock
    // is always available. The stand-in keeps Code.gs's withLock_() flow intact.
    getScriptLock: () => ({ waitLock() {}, releaseLock() {}, tryLock() { return true; } })
  },
  Utilities: {
    DigestAlgorithm: { SHA_256: 'sha256', SHA_1: 'sha1', MD5: 'md5' },
    Charset: { UTF_8: 'utf8', US_ASCII: 'ascii' },
    getUuid: () => crypto.randomUUID(),
    computeDigest: (algorithm, value) => Array.from(hashBuffer(algorithm, value)),
    formatDate: (date, timeZone, pattern) => formatDateInZone(date, timeZone, pattern),
    base64Decode: (text) => signedBytes(Buffer.from(String(text), 'base64')),
    base64Encode: (value) => bytesToBuffer(value).toString('base64')
  },
  DriveApp: fakeDrive,
  ContentService: {
    MimeType: { JSON: 'json', TEXT: 'text', HTML: 'html' },
    createTextOutput: (text) => ({
      text: String(text === undefined || text === null ? '' : text),
      mime: '',
      setMimeType(m) { this.mime = m; return this; }
    })
  }
};

vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'Code.gs'), 'utf8'), sandbox, { filename: 'Code.gs' });

/* --------------------------------------------------------------------------
   2. Save / load local data
   -------------------------------------------------------------------------- */

function dataError(detail) {
  return new Error(
    'The local data file could not be read:\n  ' + DATA_FILE + '\n  ' + detail + '\n\n' +
    'Your file has not been changed. To keep a copy, rename it. To start fresh, delete the file ' +
    '(or the local-data folder) and run "node server.js" again.'
  );
}

function loadStateFromDisk() {
  if (!fs.existsSync(DATA_FILE)) return null;
  let data;
  try {
    data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (err) {
    throw dataError(err && err.message ? err.message : String(err));
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw dataError('The file does not contain a data object.');
  if (!data.sheets || typeof data.sheets !== 'object' || Array.isArray(data.sheets)) throw dataError('The "sheets" section is missing.');
  for (const name of Object.keys(data.sheets)) {
    const rows = data.sheets[name];
    if (!Array.isArray(rows) || rows.some((row) => !Array.isArray(row))) {
      throw dataError('Sheet "' + name + '" is not a list of rows.');
    }
  }
  if (data.scriptProperties !== undefined && data.scriptProperties !== null &&
      (typeof data.scriptProperties !== 'object' || Array.isArray(data.scriptProperties))) {
    throw dataError('The "scriptProperties" section is not valid.');
  }
  return data;
}

function applyState(data) {
  fakeSS.id = typeof data.spreadsheetId === 'string' && data.spreadsheetId ? data.spreadsheetId : SPREADSHEET_ID;
  fakeSS._sheets = Object.create(null);
  for (const name of Object.keys(data.sheets || {})) {
    fakeSS._sheets[name] = new FakeSheet(name, data.sheets[name]);
  }
  for (const key of Object.keys(scriptProps)) delete scriptProps[key];
  const props = data.scriptProperties || {};
  for (const key of Object.keys(props)) scriptProps[key] = String(props[key]);
}

function serializeState() {
  const sheets = {};
  for (const name of fakeSS.sheetNames()) sheets[name] = fakeSS._sheets[name]._v;
  return JSON.stringify({
    version: 1,
    spreadsheetId: fakeSS.id,
    savedAt: new Date().toISOString(),
    scriptProperties: Object.assign({}, scriptProps),
    sheets
  }, null, 2);
}

function saveState() {
  const json = serializeState() + '\n';
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  // Write a temporary file first, then rename, so a crash cannot leave a
  // half-written data file behind.
  const tmp = DATA_FILE + '.' + process.pid + '.tmp';
  try {
    fs.writeFileSync(tmp, json, 'utf8');
    fs.renameSync(tmp, DATA_FILE);
  } catch (err) {
    try { fs.unlinkSync(tmp); } catch (cleanupErr) { /* nothing to clean up */ }
    throw err;
  }
}

function restoreSnapshot(snapshotJson) {
  try {
    applyState(JSON.parse(snapshotJson));
  } catch (err) {
    console.error('KipKul could not restore the previous in-memory state: ' + (err && err.message ? err.message : err));
  }
}

/* --------------------------------------------------------------------------
   3. HTTP helpers
   -------------------------------------------------------------------------- */

function readPort(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') return 8080;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 65535) {
    console.error('PORT must be a whole number between 1 and 65535 (received "' + raw + '").');
    process.exit(1);
  }
  return n;
}

function bracketHost(host) {
  return host.indexOf(':') !== -1 && host.charAt(0) !== '[' ? '[' + host + ']' : host;
}

const HOST_HEADER_RE = /^(?:[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?|\[[0-9A-Fa-f:.]+\])(?::\d{1,5})?$/;

function requestHost(req) {
  const raw = String(req.headers.host || '');
  // Browsers send Host: localhost:8080 (or 127.0.0.1:8080). Only accept a
  // plain hostname/IP literal so the value is safe to put in served app.js.
  if (HOST_HEADER_RE.test(raw)) return raw;
  const fallback = /^(?:0\.0\.0\.0|::)$/.test(HOST) ? '127.0.0.1' : HOST;
  return bracketHost(fallback) + ':' + PORT;
}

function sendText(res, status, text, extraHeaders) {
  const body = Buffer.from(String(text), 'utf8');
  res.writeHead(status, Object.assign({}, SECURITY_HEADERS, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store'
  }, extraHeaders || {}));
  res.end(body);
}

function sendJson(res, status, obj, extraHeaders) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(status, Object.assign({}, SECURITY_HEADERS, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store'
  }, extraHeaders || {}));
  res.end(body);
}

function sendApiText(res, text) {
  const body = Buffer.from(String(text), 'utf8');
  res.writeHead(200, Object.assign({}, SECURITY_HEADERS, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store'
  }));
  res.end(body);
}

function serverErrorText() {
  return JSON.stringify({
    ok: false,
    code: 'SERVER_ERROR',
    message: 'The server could not complete the request. Please try again.',
    serverNow: new Date().toISOString()
  });
}

/* --------------------------------------------------------------------------
   4. API routes
   -------------------------------------------------------------------------- */

function handleApiGet(req, res) {
  let out;
  try {
    out = sandbox.doGet().text;
  } catch (err) {
    console.error('KipKul API error: ' + (err && err.stack ? err.stack : err));
    out = serverErrorText();
  }
  sendApiText(res, out);
}

function readRequestBody(req, res, onBody) {
  const chunks = [];
  let size = 0;
  let tooLarge = false;
  req.on('data', (chunk) => {
    if (tooLarge) return;
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      tooLarge = true;
      return;
    }
    chunks.push(chunk);
  });
  req.on('end', () => {
    if (tooLarge) {
      sendJson(res, 413, {
        ok: false,
        code: 'VALIDATION',
        message: 'The request is too large.',
        serverNow: new Date().toISOString()
      }, { Connection: 'close' });
      return;
    }
    onBody(Buffer.concat(chunks).toString('utf8'));
  });
  req.on('error', () => {
    if (!res.headersSent) {
      sendJson(res, 400, {
        ok: false,
        code: 'VALIDATION',
        message: 'The request could not be read.',
        serverNow: new Date().toISOString()
      });
    }
  });
}

function handleApiPost(req, res) {
  readRequestBody(req, res, (body) => {
    const before = serializeState();
    let out;
    let crashed = false;

    try {
      const result = sandbox.doPost({ postData: { contents: body } });
      out = result && typeof result.text === 'string' ? result.text : '';
      if (!out) throw new Error('doPost() returned no response');
    } catch (err) {
      crashed = true;
      console.error('KipKul API crashed: ' + (err && err.stack ? err.stack : err));
      restoreSnapshot(before);
      sendApiText(res, serverErrorText());
    }

    if (crashed) return;

    // Never report success unless the change is safely on disk.
    try {
      saveState();
    } catch (err) {
      console.error('KipKul could not save local data to ' + DATA_FILE + ': ' + (err && err.message ? err.message : err));
      restoreSnapshot(before);
      sendApiText(res, serverErrorText());
      return;
    }

    sendApiText(res, out);
  });
}

/* --------------------------------------------------------------------------
   5. /debug/state (only when KIPKUL_DEBUG=1 — used by automated tests)
   -------------------------------------------------------------------------- */

function rowsAsObjects(values) {
  if (!Array.isArray(values) || values.length < 2) return [];
  const headers = values[0].map((h) => String(h));
  return values.slice(1)
    .filter((row) => row && row.some((x) => x !== '' && x !== null && x !== undefined))
    .map((row) => {
      const obj = {};
      headers.forEach((h, i) => { obj[h] = row[i] === undefined ? '' : row[i]; });
      return obj;
    });
}

function sheetValues(name) {
  const sheet = fakeSS.getSheetByName(name);
  return sheet ? sheet._v : [];
}

function listReceiptFiles() {
  const out = [];
  function walk(dir, rel) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(path.join(dir, entry.name), rel + entry.name + '/');
      else out.push({ path: rel + entry.name, size: fs.statSync(path.join(dir, entry.name)).size });
    }
  }
  walk(RECEIPTS_DIR, '');
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

function buildDebugState() {
  const sessions = rowsAsObjects(sheetValues('Sessions'));
  return {
    staff: rowsAsObjects(sheetValues('Staff')).map((s) => ({
      staffId: s.StaffID,
      name: s.Name,
      role: s.Role,
      active: s.Active,
      balances: {
        annual: s.AnnualBalance,
        medical: s.MedicalBalance,
        emergency: s.EmergencyBalance,
        unpaid: s.UnpaidBalance
      }
    })),
    attendance: rowsAsObjects(sheetValues('Attendance')),
    overtimeClaims: rowsAsObjects(sheetValues('OTClaims')),
    overtimeEntries: rowsAsObjects(sheetValues('OTEntries')),
    pettyCashLedgers: rowsAsObjects(sheetValues('PettyCashLedgers')),
    pettyCashEntries: rowsAsObjects(sheetValues('PettyCashEntries')),
    claims: rowsAsObjects(sheetValues('Claims')),
    receipts: rowsAsObjects(sheetValues('Receipts')),
    leave: rowsAsObjects(sheetValues('Leave')),
    receiptFiles: listReceiptFiles(),
    sessionCount: sessions.length,
    sessionStaff: sessions.map((s) => s.StaffID)
  };
}

/* --------------------------------------------------------------------------
   6. Static files (strict allowlist — nothing else is served)
   -------------------------------------------------------------------------- */

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png'
};

const STATIC_FILES = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/app.js', 'app.js'],
  ['/style.css', 'style.css'],
  ['/manifest.json', 'manifest.json'],
  ['/sw.js', 'sw.js'],
  ['/logo.png', 'logo.png'],
  ['/icons/favicon.png', 'icons/favicon.png'],
  ['/icons/apple-touch-icon.png', 'icons/apple-touch-icon.png'],
  ['/icons/icon-192.png', 'icons/icon-192.png'],
  ['/icons/icon-512.png', 'icons/icon-512.png'],
  ['/icons/icon-maskable-512.png', 'icons/icon-maskable-512.png']
]);

const API_URL_LINE_RE = /^const API_URL = '[^'\r\n]*';/m;

function renderAppJs(host) {
  const source = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  if (!API_URL_LINE_RE.test(source)) {
    throw new Error('app.js does not contain the expected "const API_URL = \'...\';" line.');
  }
  // Only the HTTP response is changed. The app.js file on disk keeps its
  // placeholder, so the same files can still be deployed to Google Apps Script.
  const apiUrl = 'http://' + host + '/api';
  return source.replace(API_URL_LINE_RE, "const API_URL = '" + apiUrl + "';");
}

function sendStatic(req, res, pathname) {
  const rel = STATIC_FILES.get(pathname);
  if (!rel) {
    sendText(res, 404, 'Not found');
    return;
  }

  let body;
  try {
    if (rel === 'app.js') {
      body = Buffer.from(renderAppJs(requestHost(req)), 'utf8');
    } else {
      body = fs.readFileSync(path.join(ROOT, rel));
    }
  } catch (err) {
    console.error('KipKul local server could not read "' + rel + '": ' + (err && err.message ? err.message : err));
    if (err && err.code === 'ENOENT') sendText(res, 404, 'Not found');
    else sendText(res, 500, 'The file could not be loaded. Check the server window.');
    return;
  }

  const ext = path.extname(rel).toLowerCase();
  res.writeHead(200, Object.assign({}, SECURITY_HEADERS, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Content-Length': body.length,
    'Cache-Control': 'no-cache'
  }));
  res.end(req.method === 'HEAD' ? undefined : body);
}

/* --------------------------------------------------------------------------
   7. Request router
   -------------------------------------------------------------------------- */

const server = http.createServer((req, res) => {
  let url;
  try {
    url = new URL(req.url, 'http://localhost');
  } catch (err) {
    sendText(res, 400, 'Bad request');
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch (err) {
    sendText(res, 400, 'Bad request');
    return;
  }

  if (pathname === '/api') {
    if (req.method === 'GET') {
      handleApiGet(req, res);
    } else if (req.method === 'POST') {
      handleApiPost(req, res);
    } else {
      sendJson(res, 405, {
        ok: false,
        code: 'VALIDATION',
        message: 'Method not allowed.',
        serverNow: new Date().toISOString()
      }, { Allow: 'GET, POST' });
    }
    return;
  }

  if (DEBUG && pathname === '/debug/state') {
    if (req.method !== 'GET') {
      sendText(res, 405, 'Method not allowed', { Allow: 'GET' });
      return;
    }
    sendJson(res, 200, buildDebugState());
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendText(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
    return;
  }

  sendStatic(req, res, pathname);
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.error('');
    console.error('Port ' + PORT + ' is already in use.');
    console.error('A KipKul local server may already be running — open ' + DISPLAY_URL + ' in your browser.');
    console.error('Or start on another port (PowerShell):');
    console.error('  $env:PORT = ' + (PORT === 65535 ? 8080 : PORT + 1) + '; node server.js');
    console.error('');
  } else if (err && err.code === 'EACCES') {
    console.error('');
    console.error('Windows did not allow KipKul to listen on port ' + PORT + '. Try another port (PowerShell):');
    console.error('  $env:PORT = 8081; node server.js');
    console.error('');
  } else {
    console.error('KipKul local server error: ' + (err && err.stack ? err.stack : err));
  }
  process.exit(1);
});

/* --------------------------------------------------------------------------
   8. Startup
   -------------------------------------------------------------------------- */

function firstAdminHint(setupResult) {
  if (!setupResult || !setupResult.adminCreated) return '';
  let pin = '';
  try {
    pin = vm.runInContext('String(CONFIG.SETUP_ADMIN.pin)', sandbox);
  } catch (err) { /* fall back to showing the Staff ID only */ }
  return setupResult.adminStaffId + (pin ? ' / ' + pin : '');
}

function failStartup(lines) {
  console.error('');
  lines.forEach((line) => console.error(line));
  console.error('');
  process.exitCode = 1;
  try { server.close(); } catch (err) { /* server was not listening */ }
  if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
}

function onListening() {
  // The port is now ours, so it is safe to load and update the data file.
  // (Doing this before listen() would let a second copy of the server that
  // fails with "port in use" overwrite the data file on its way out.)
  let loaded = null;
  try {
    loaded = loadStateFromDisk();
  } catch (err) {
    failStartup([err && err.message ? err.message : String(err)]);
    return;
  }

  if (loaded) applyState(loaded);

  let setupResult;
  try {
    setupResult = sandbox.setup();
  } catch (err) {
    failStartup([
      'KipKul could not prepare the local data file:',
      err && err.stack ? err.stack : String(err)
    ]);
    return;
  }

  // Persist any automatic setup/repair changes (for example a newly created
  // first Admin or a sheet that was missing from an older data file).
  try {
    saveState();
  } catch (err) {
    failStartup([
      'KipKul could not save ' + DATA_FILE + ': ' + (err && err.message ? err.message : err),
      'Check that the folder is writable and try again.'
    ]);
    return;
  }

  const hint = firstAdminHint(setupResult);
  console.log('');
  console.log('KipKul local server is running');
  console.log('  Open in your browser:  ' + DISPLAY_URL);
  console.log('  Local data file:       ' + DATA_FILE + (loaded ? '  (existing data loaded)' : '  (new file)'));
  if (hint) console.log('  First-time login:      ' + hint);
  if (hint) console.log('  Change this PIN after logging in: Settings > Staff management.');
  if (DEBUG) console.log('  Debug endpoint:        ' + DISPLAY_URL + '/debug/state');
  console.log('');
  console.log('  Press Ctrl+C to stop. Changes are saved automatically after every request.');
  console.log('');
}

function main() {
  server.listen(PORT, HOST, onListening);
}

main();
