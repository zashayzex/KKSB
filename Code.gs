/**
 * KipKul Staff API
 * Google Apps Script backend for the KipKul PWA.
 *
 * PHASE 2 (this file): login, sessions, staff admin, attendance, monthly
 * overtime claim (record only), petty cash + personal claims with receipts,
 * and leave with HR balance deduction.
 *
 * Setup: see SETUP.md. In short: paste this file into a Google Sheet's
 * Apps Script project, edit CONFIG.SETUP_ADMIN below, run setup(), then
 * deploy as a Web app (Execute as: Me, Who has access: Anyone).
 */

const CONFIG = {
  TIMEZONE: 'Asia/Kuala_Lumpur',
  SESSION_DAYS: 30,
  LOCK_WAIT_MS: 15000,
  MAX_OT_HOURS: 24,
  MAX_RECEIPT_BYTES: 2 * 1024 * 1024,
  RECEIPT_ROOT_FOLDER: 'KipKul Receipts',
  MAX_MONEY: 1000000,
  // Change these three values BEFORE running setup() for the first time.
  SETUP_ADMIN: {
    staffId: 'ADMIN',
    name: 'Administrator',
    pin: '123456'
  }
};

const ROLE = { STAFF: 'Staff', MANAGER: 'Manager', ADMIN: 'Admin' };
const OT_DAY_TYPES = ['Normal', 'Rest', 'Public'];
const OT_CLAIM_STATUS = { DRAFT: 'Draft', SUBMITTED: 'Submitted' };
const CLAIM_CATEGORIES = ['Mileage', 'Parking', 'Toll', 'Material', 'Meal', 'Others'];
const CLAIM_STATUS = { DRAFT: 'Draft', SUBMITTED: 'Submitted', APPROVED: 'Approved', REJECTED: 'Rejected' };
const LEAVE_TYPES = ['Annual', 'Medical', 'Personal', 'Maternity/Paternity', 'Others'];
const BALANCE_LEAVE_TYPES = ['Annual', 'Medical'];
const LEAVE_STATUS = { SUBMITTED: 'Submitted', APPROVED: 'Approved', REJECTED: 'Rejected', CANCELLED: 'Cancelled' };
const LEDGER_STATUS = { OPEN: 'Open', SUBMITTED: 'Submitted', CLOSED: 'Closed' };
const RECEIPT_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const SHEETS = {
  STAFF: {
    name: 'Staff',
    headers: ['StaffID', 'Name', 'Role', 'PinHash', 'PinSalt', 'Active',
      'AnnualBalance', 'MedicalBalance', 'EmergencyBalance', 'UnpaidBalance',
      'CreatedAt', 'UpdatedAt'],
    numeric: ['AnnualBalance', 'MedicalBalance', 'EmergencyBalance', 'UnpaidBalance']
  },
  SESSIONS: {
    name: 'Sessions',
    headers: ['TokenHash', 'StaffID', 'CreatedAt', 'ExpiresAt'],
    numeric: []
  },
  ATTENDANCE: {
    name: 'Attendance',
    headers: ['RecordID', 'StaffID', 'Date', 'ClockInAt', 'ClockInJob',
      'ClockInLat', 'ClockInLng', 'ClockInAccuracy', 'ClockOutAt', 'ClockOutJob',
      'ClockOutLat', 'ClockOutLng', 'ClockOutAccuracy', 'MinutesWorked',
      'Status', 'CreatedAt', 'UpdatedAt'],
    numeric: ['ClockInLat', 'ClockInLng', 'ClockInAccuracy', 'ClockOutLat',
      'ClockOutLng', 'ClockOutAccuracy', 'MinutesWorked']
  },
  OT_CLAIMS: {
    name: 'OTClaims',
    headers: ['ClaimID', 'StaffID', 'Month', 'Area', 'Status', 'SubmittedAt', 'CreatedAt', 'UpdatedAt'],
    numeric: []
  },
  OT_ENTRIES: {
    name: 'OTEntries',
    headers: ['EntryID', 'ClaimID', 'StaffID', 'Date', 'Month', 'DayType', 'StartTime',
      'EndTime', 'Hours', 'Remarks', 'CreatedAt', 'UpdatedAt'],
    numeric: ['Hours']
  },
  PETTY_LEDGERS: {
    name: 'PettyCashLedgers',
    headers: ['LedgerID', 'Area', 'Month', 'Status', 'CreatedBy', 'CreatedAt',
      'SubmittedBy', 'SubmittedAt', 'ReceivedBy', 'ReceivedAt', 'UpdatedAt'],
    numeric: []
  },
  PETTY_ENTRIES: {
    name: 'PettyCashEntries',
    headers: ['EntryID', 'LedgerID', 'StaffID', 'Date', 'Description',
      'CashIn', 'CashOut', 'ReceiptID', 'CreatedAt', 'UpdatedAt'],
    numeric: ['CashIn', 'CashOut']
  },
  CLAIMS: {
    name: 'Claims',
    headers: ['ClaimID', 'StaffID', 'Date', 'Month', 'Category', 'Description',
      'Amount', 'ReceiptID', 'Status', 'SubmittedAt', 'ReviewedBy', 'ReviewedAt',
      'ReviewComment', 'CreatedAt', 'UpdatedAt'],
    numeric: ['Amount']
  },
  RECEIPTS: {
    name: 'Receipts',
    headers: ['ReceiptID', 'Module', 'RefID', 'OwnerStaffID', 'Area', 'Month',
      'FileName', 'MimeType', 'SizeBytes', 'DriveFileID', 'CreatedAt'],
    numeric: ['SizeBytes']
  },
  LEAVE: {
    name: 'Leave',
    headers: ['LeaveID', 'StaffID', 'Type', 'DateFrom', 'DateTo', 'Days', 'Reason',
      'Status', 'BalanceType', 'BalanceDeducted', 'Unpaid', 'ReviewedBy',
      'ReviewedAt', 'ReviewComment', 'CreatedAt', 'UpdatedAt'],
    numeric: ['Days', 'BalanceDeducted']
  }
};

/* ------------------------------------------------------------------ */
/* Web app entry points                                                */
/* ------------------------------------------------------------------ */

function doGet() {
  return jsonResponse_({
    ok: true,
    service: 'KipKul API',
    phase: 'login-attendance-claims-leave',
    serverNow: new Date().toISOString()
  });
}

function doPost(e) {
  try {
    let body = {};
    if (e && e.postData && e.postData.contents) {
      try {
        body = JSON.parse(e.postData.contents);
      } catch (parseErr) {
        throw apiError_('VALIDATION', 'Invalid request body.');
      }
    }
    if (!body || typeof body !== 'object') {
      throw apiError_('VALIDATION', 'Invalid request body.');
    }
    const action = String(body.action || '');
    const data = route_(action, body) || {};
    return jsonResponse_(Object.assign(
      { ok: true, serverNow: new Date().toISOString() },
      data
    ));
  } catch (err) {
    if (err && err.apiCode) {
      return jsonResponse_({
        ok: false,
        code: err.apiCode,
        message: err.message,
        serverNow: new Date().toISOString()
      });
    }
    console.error('KipKul API error: ' + (err && err.stack ? err.stack : err));
    return jsonResponse_({
      ok: false,
      code: 'SERVER_ERROR',
      message: 'The server could not complete the request. Please try again.',
      serverNow: new Date().toISOString()
    });
  }
}

function route_(action, body) {
  switch (action) {
    case 'login':
      return login_(body);
    case 'logout':
      return logout_(body);
    case 'getHome':
      return getHome_(requireUser_(body.token));
    case 'getAttendance':
      return getAttendance_(requireUser_(body.token));
    case 'clockIn':
      return clockIn_(body, requireUser_(body.token));
    case 'clockOut':
      return clockOut_(body, requireUser_(body.token));
    case 'getOvertime':
      return getOvertime_(body, requireUser_(body.token));
    case 'saveOTEntry':
      return saveOTEntry_(body, requireUser_(body.token));
    case 'deleteOTEntry':
      return deleteOTEntry_(body, requireUser_(body.token));
    case 'submitOTClaim':
      return setOTClaimStatus_(body, requireUser_(body.token), OT_CLAIM_STATUS.SUBMITTED);
    case 'reopenOTClaim':
      return setOTClaimStatus_(body, requireUser_(body.token), OT_CLAIM_STATUS.DRAFT);
    case 'getClaims':
      return getClaims_(body, requireUser_(body.token));
    case 'createPettyCash':
      return createPettyCash_(body, requireUser_(body.token));
    case 'addPettyCashEntry':
      return addPettyCashEntry_(body, requireUser_(body.token));
    case 'updatePettyCashEntry':
      return updatePettyCashEntry_(body, requireUser_(body.token));
    case 'deletePettyCashEntry':
      return deletePettyCashEntry_(body, requireUser_(body.token));
    case 'setPettyCashStatus':
      return setPettyCashStatus_(body, requireUser_(body.token));
    case 'saveClaim':
      return saveClaim_(body, requireUser_(body.token));
    case 'deleteClaim':
      return deleteClaim_(body, requireUser_(body.token));
    case 'submitClaimsMonth':
      return submitClaimsMonth_(body, requireUser_(body.token));
    case 'reviewClaim':
      return reviewClaim_(body, requireUser_(body.token));
    case 'getReceipt':
      return getReceipt_(body, requireUser_(body.token));
    case 'getLeave':
      return getLeave_(requireUser_(body.token));
    case 'applyLeave':
      return applyLeave_(body, requireUser_(body.token));
    case 'cancelLeave':
      return cancelLeave_(body, requireUser_(body.token));
    case 'reviewLeave':
      return reviewLeave_(body, requireUser_(body.token));
    case 'listStaff':
      return listStaff_(requireUser_(body.token));
    case 'createStaff':
      return createStaff_(body, requireUser_(body.token));
    case 'updateStaff':
      return updateStaff_(body, requireUser_(body.token));
    default:
      throw apiError_('VALIDATION', 'Unknown action.');
  }
}

/* ------------------------------------------------------------------ */
/* Spreadsheet setup                                                   */
/* ------------------------------------------------------------------ */

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('KipKul')
      .addItem('Run setup / repair sheets', 'setup')
      .addToUi();
  } catch (err) {
    // Not open in the Sheets UI; safe to ignore.
  }
}

/**
 * Run this once from the Apps Script editor after editing CONFIG.SETUP_ADMIN.
 * Safe to run again: it never deletes existing data.
 */
function setup() {
  const result = setupSpreadsheet_();
  console.log('KipKul setup complete: ' + JSON.stringify(result));
  return result;
}

function setupSpreadsheet_() {
  const ss = getSpreadsheet_();
  Object.keys(SHEETS).forEach(function (key) {
    ensureSheet_(ss, SHEETS[key], true);
  });

  const admin = CONFIG.SETUP_ADMIN;
  const adminId = normalizeId_(admin.staffId);
  const pinProblem = validatePin_(String(admin.pin === undefined || admin.pin === null ? '' : admin.pin));
  if (!adminId || pinProblem) {
    throw apiError_('VALIDATION', 'CONFIG.SETUP_ADMIN needs a valid staffId, name and 4-8 digit PIN.');
  }

  const staffSheet = ss.getSheetByName(SHEETS.STAFF.name);
  const staffRows = sheetObjects_(staffSheet);
  const existing = staffRows.filter(function (r) { return normalizeId_(r.StaffID) === adminId; })[0] || null;
  const hasActiveAdmin = staffRows.some(function (r) {
    return isTrue_(r.Active) && canonicalRole_(r.Role) === ROLE.ADMIN;
  });

  let adminCreated = false;
  if (!existing && !hasActiveAdmin) {
    const now = new Date().toISOString();
    const salt = newSalt_();
    const row = {
      StaffID: adminId,
      Name: String(admin.name || 'Administrator').trim(),
      Role: ROLE.ADMIN,
      PinHash: hashPin_(String(admin.pin), salt),
      PinSalt: salt,
      Active: true,
      AnnualBalance: 0,
      MedicalBalance: 0,
      EmergencyBalance: 0,
      UnpaidBalance: 0,
      CreatedAt: now,
      UpdatedAt: now
    };
    appendObject_(staffSheet, row, SHEETS.STAFF.headers);
    adminCreated = true;
  }

  return {
    spreadsheetId: ss.getId(),
    sheets: Object.keys(SHEETS).map(function (k) { return SHEETS[k].name; }),
    adminStaffId: adminId,
    adminCreated: adminCreated
  };
}

function getSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SPREADSHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw apiError_('NOT_CONFIGURED', 'No spreadsheet connected. Bind this script to the KipKul Google Sheet and run setup().');
  }
  props.setProperty('SPREADSHEET_ID', ss.getId());
  return ss;
}

function getSheet_(name) {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    setupSpreadsheet_();
    sheet = ss.getSheetByName(name);
  }
  if (!sheet) throw apiError_('SERVER_ERROR', 'Sheet "' + name + '" is missing.');
  return sheet;
}

function ensureSheet_(ss, def, formatAll) {
  let sheet = ss.getSheetByName(def.name);
  let needsInit = false;
  if (!sheet) {
    sheet = ss.insertSheet(def.name);
    needsInit = true;
  }

  const headerRange = sheet.getRange(1, 1, 1, def.headers.length);
  const currentHeaders = headerRange.getValues()[0].map(function (v) { return String(v); });
  if (needsInit || currentHeaders.join('|') !== def.headers.join('|')) {
    headerRange.setValues([def.headers]);
    needsInit = true;
  }

  if (needsInit || formatAll) {
    headerRange
      .setFontWeight('bold')
      .setFontColor('#FFFFFF')
      .setBackground('#0E7C86')
      .setVerticalAlignment('middle');
    sheet.setFrozenRows(1);
    sheet.setRowHeight(1, 34);
    for (let i = 0; i < def.headers.length; i++) {
      const header = def.headers[i];
      const isNumeric = def.numeric.indexOf(header) !== -1;
      sheet.getRange(2, i + 1, 1000, 1).setNumberFormat(isNumeric ? '0.########' : '@');
      sheet.setColumnWidth(i + 1, Math.min(280, Math.max(110, header.length * 14 + 36)));
    }
  }
  return sheet;
}

/* ------------------------------------------------------------------ */
/* Generic helpers                                                     */
/* ------------------------------------------------------------------ */

function apiError_(code, message) {
  const err = new Error(message);
  err.apiCode = code;
  return err;
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(CONFIG.LOCK_WAIT_MS);
  } catch (err) {
    throw apiError_('BUSY', 'The server is busy. Please try again in a moment.');
  }
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function text_(value) {
  return value === null || value === undefined ? '' : String(value).trim();
}

function normalizeId_(value) {
  return text_(value).toUpperCase();
}

function canonicalRole_(value) {
  const v = text_(value).toLowerCase();
  if (v === 'admin') return ROLE.ADMIN;
  if (v === 'manager') return ROLE.MANAGER;
  if (v === 'staff') return ROLE.STAFF;
  return '';
}

function isTrue_(value) {
  if (value === true) return true;
  if (value === false || value === null || value === undefined || value === '') return false;
  const v = String(value).trim().toLowerCase();
  return v === 'true' || v === '1' || v === 'yes';
}

function parseBool_(value, fallback) {
  if (value === true || value === false) return value;
  if (value === undefined || value === null || value === '') return fallback;
  const v = String(value).trim().toLowerCase();
  if (v === 'true' || v === '1' || v === 'yes') return true;
  if (v === 'false' || v === '0' || v === 'no') return false;
  return fallback;
}

function number_(value, fallback) {
  if (value === '' || value === null || value === undefined) return fallback;
  const n = Number(value);
  return isFinite(n) ? n : fallback;
}

function round2_(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function sheetObjects_(sheet) {
  const values = sheet.getDataRange().getValues();
  if (!values || values.length < 2) return [];
  const headers = values[0].map(function (h) { return String(h); });
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const hasValue = row.some(function (cell) { return text_(cell) !== ''; });
    if (!hasValue) continue;
    const obj = { _row: i + 1 };
    for (let j = 0; j < headers.length; j++) obj[headers[j]] = row[j];
    rows.push(obj);
  }
  return rows;
}

function objectToRow_(obj, headers) {
  return headers.map(function (h) {
    return obj[h] === undefined || obj[h] === null ? '' : obj[h];
  });
}

function appendObject_(sheet, obj, headers) {
  sheet.appendRow(objectToRow_(obj, headers));
  return sheet.getLastRow();
}

function updateObject_(sheet, rowNumber, obj, headers) {
  sheet.getRange(rowNumber, 1, 1, headers.length)
    .setValues([objectToRow_(obj, headers)]);
}

function deleteRows_(sheet, rowNumbers) {
  const sorted = rowNumbers.slice().sort(function (a, b) { return b - a; });
  sorted.forEach(function (row) { sheet.deleteRow(row); });
}

function parseDate_(value) {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  const d = new Date(String(value));
  return isNaN(d.getTime()) ? null : d;
}

function isoOrEmpty_(value) {
  const d = parseDate_(value);
  return d ? d.toISOString() : '';
}

function dateKeyOf_(value) {
  const d = parseDate_(value);
  return d ? Utilities.formatDate(d, CONFIG.TIMEZONE, 'yyyy-MM-dd') : '';
}

function dateKeyFromSheet_(value) {
  if (value instanceof Date) return Utilities.formatDate(value, CONFIG.TIMEZONE, 'yyyy-MM-dd');
  const s = text_(value);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

function isValidDateKey_(value) {
  const s = text_(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00+08:00');
  return !isNaN(d.getTime()) && Utilities.formatDate(d, CONFIG.TIMEZONE, 'yyyy-MM-dd') === s;
}

function clockInMillis_(row) {
  const d = parseDate_(row.ClockInAt) || parseDate_(row.CreatedAt);
  return d ? d.getTime() : 0;
}

function byClockInDesc_(a, b) {
  return clockInMillis_(b) - clockInMillis_(a);
}

function newId_(prefix) {
  const stamp = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyMMdd');
  const rand = Utilities.getUuid().split('-')[0].toUpperCase();
  return prefix + '-' + stamp + '-' + rand;
}

/* ------------------------------------------------------------------ */
/* Security helpers                                                    */
/* ------------------------------------------------------------------ */

function hex_(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    let v = bytes[i];
    if (v < 0) v += 256;
    out += (v < 16 ? '0' : '') + v.toString(16);
  }
  return out;
}

function hashText_(value) {
  return hex_(Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(value),
    Utilities.Charset.UTF_8
  ));
}

function hashPin_(pin, salt) {
  return hashText_(salt + ':' + pin);
}

function newSalt_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').toLowerCase();
}

function validatePin_(pin) {
  if (!/^\d{4,8}$/.test(String(pin))) return 'PIN must be 4 to 8 digits.';
  return '';
}

function validateStaffId_(staffId) {
  if (!/^[A-Z0-9][A-Z0-9._-]{1,19}$/.test(staffId)) {
    return 'Staff ID must be 2 to 20 characters: letters, numbers, dot, dash or underscore.';
  }
  return '';
}

function validateBalances_(input, existing) {
  const source = input && typeof input === 'object' ? input : {};
  const keys = ['annual', 'medical', 'emergency', 'unpaid'];
  const out = {};
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const fallback = existing ? number_(existing[k], 0) : 0;
    const raw = source[k];
    const n = raw === undefined || raw === null || raw === '' ? fallback : Number(raw);
    if (!isFinite(n) || n < 0 || n > 365) {
      throw apiError_('VALIDATION', 'Leave balances must be between 0 and 365 days.');
    }
    out[k] = round2_(n);
  }
  return out;
}

function generateToken_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').toLowerCase();
}

function purgeExpiredSessions_(now) {
  const sheet = getSheet_(SHEETS.SESSIONS.name);
  const rows = sheetObjects_(sheet);
  const nowMs = now.getTime();
  const remove = [];
  rows.forEach(function (r) {
    const exp = parseDate_(r.ExpiresAt);
    if (!exp || exp.getTime() <= nowMs) remove.push(r._row);
  });
  if (remove.length) deleteRows_(sheet, remove);
}

function deleteSessionsForStaff_(staffId, keepToken) {
  const sheet = getSheet_(SHEETS.SESSIONS.name);
  const rows = sheetObjects_(sheet);
  const id = normalizeId_(staffId);
  const keepHash = keepToken ? hashText_(String(keepToken)) : '';
  const remove = rows
    .filter(function (r) {
      if (normalizeId_(r.StaffID) !== id) return false;
      return !(keepHash && text_(r.TokenHash).toLowerCase() === keepHash);
    })
    .map(function (r) { return r._row; });
  if (remove.length) deleteRows_(sheet, remove);
}

function createSession_(staffId) {
  const now = new Date();
  const expires = new Date(now.getTime() + CONFIG.SESSION_DAYS * 24 * 60 * 60 * 1000);
  const token = generateToken_();
  appendObject_(getSheet_(SHEETS.SESSIONS.name), {
    TokenHash: hashText_(token),
    StaffID: normalizeId_(staffId),
    CreatedAt: now.toISOString(),
    ExpiresAt: expires.toISOString()
  }, SHEETS.SESSIONS.headers);
  return token;
}

function requireUser_(token) {
  const raw = text_(token);
  if (raw.length < 32) throw apiError_('AUTH_REQUIRED', 'Please log in.');
  const tokenHash = hashText_(raw);
  const session = sheetObjects_(getSheet_(SHEETS.SESSIONS.name))
    .filter(function (s) { return text_(s.TokenHash).toLowerCase() === tokenHash; })[0];
  if (!session) throw apiError_('AUTH_REQUIRED', 'Your session has ended. Please log in again.');
  const expires = parseDate_(session.ExpiresAt);
  if (!expires || expires.getTime() <= Date.now()) {
    throw apiError_('AUTH_REQUIRED', 'Your session has expired. Please log in again.');
  }
  const staff = sheetObjects_(getSheet_(SHEETS.STAFF.name))
    .filter(function (s) { return normalizeId_(s.StaffID) === normalizeId_(session.StaffID); })[0];
  if (!staff) throw apiError_('AUTH_REQUIRED', 'Please log in again.');
  if (!isTrue_(staff.Active)) {
    throw apiError_('ACCOUNT_DISABLED', 'This staff account has been disabled.');
  }
  return publicStaff_(staff);
}

function requireRole_(user, roles) {
  if (!user || roles.indexOf(user.role) === -1) {
    throw apiError_('FORBIDDEN', 'You do not have permission to do that.');
  }
}

/* ------------------------------------------------------------------ */
/* Public shapes                                                       */
/* ------------------------------------------------------------------ */

function publicStaff_(row) {
  return {
    staffId: normalizeId_(row.StaffID),
    name: text_(row.Name),
    role: canonicalRole_(row.Role) || ROLE.STAFF,
    active: isTrue_(row.Active),
    balances: {
      annual: number_(row.AnnualBalance, 0),
      medical: number_(row.MedicalBalance, 0),
      emergency: number_(row.EmergencyBalance, 0),
      unpaid: number_(row.UnpaidBalance, 0)
    }
  };
}

function publicAttendance_(row) {
  return {
    id: text_(row.RecordID),
    staffId: normalizeId_(row.StaffID),
    date: dateKeyFromSheet_(row.Date),
    clockInAt: isoOrEmpty_(row.ClockInAt),
    clockInJob: text_(row.ClockInJob),
    clockOutAt: isoOrEmpty_(row.ClockOutAt),
    clockOutJob: text_(row.ClockOutJob),
    minutesWorked: Math.max(0, Math.round(number_(row.MinutesWorked, 0))),
    status: isOpenAttendance_(row) ? 'open' : 'closed'
  };
}

function isManagerUser_(user) {
  return !!user && (user.role === ROLE.MANAGER || user.role === ROLE.ADMIN);
}

function isOpenAttendance_(row) {
  return text_(row.Status).toLowerCase() === 'open';
}

function staffNameMap_(staffRows) {
  const map = {};
  staffRows.forEach(function (r) {
    map[normalizeId_(r.StaffID)] = text_(r.Name);
  });
  return map;
}

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

function login_(body) {
  const staffId = normalizeId_(body.staffId);
  const pin = text_(body.pin);
  if (!staffId || !pin) {
    throw apiError_('VALIDATION', 'Staff ID and PIN are required.');
  }
  return withLock_(function () {
    const now = new Date();
    purgeExpiredSessions_(now);
    const staffRows = sheetObjects_(getSheet_(SHEETS.STAFF.name));
    const staff = staffRows.filter(function (r) { return normalizeId_(r.StaffID) === staffId; })[0];
    if (!staff) throw apiError_('INVALID_CREDENTIALS', 'Staff ID or PIN is incorrect.');
    const expected = text_(staff.PinHash).toLowerCase();
    const actual = hashPin_(pin, text_(staff.PinSalt));
    if (!expected || actual !== expected) {
      throw apiError_('INVALID_CREDENTIALS', 'Staff ID or PIN is incorrect.');
    }
    if (!isTrue_(staff.Active)) {
      throw apiError_('ACCOUNT_DISABLED', 'This staff account has been disabled.');
    }
    const token = createSession_(staffId);
    return { token: token, user: publicStaff_(staff) };
  });
}

function logout_(body) {
  const raw = text_(body.token);
  if (raw.length >= 32) {
    withLock_(function () {
      const tokenHash = hashText_(raw);
      const sheet = getSheet_(SHEETS.SESSIONS.name);
      const remove = sheetObjects_(sheet)
        .filter(function (s) { return text_(s.TokenHash).toLowerCase() === tokenHash; })
        .map(function (s) { return s._row; });
      if (remove.length) deleteRows_(sheet, remove);
    });
  }
  return { loggedOut: true };
}

/* ------------------------------------------------------------------ */
/* Home                                                                */
/* ------------------------------------------------------------------ */

function getHome_(user) {
  const now = new Date();
  const staffRows = sheetObjects_(getSheet_(SHEETS.STAFF.name));
  const attendanceRows = sheetObjects_(getSheet_(SHEETS.ATTENDANCE.name));
  const names = staffNameMap_(staffRows);
  const myId = normalizeId_(user.staffId);
  const isHr = isManagerUser_(user);

  const attendanceMine = attendanceRows.filter(function (r) { return normalizeId_(r.StaffID) === myId; });
  const claimRows = sheetObjects_(getSheet_(SHEETS.CLAIMS.name));
  const pettyEntryRows = sheetObjects_(getSheet_(SHEETS.PETTY_ENTRIES.name));
  const leaveRows = sheetObjects_(getSheet_(SHEETS.LEAVE.name));
  const ledgerRows = sheetObjects_(getSheet_(SHEETS.PETTY_LEDGERS.name));

  const pendingOwn = [];
  leaveRows.forEach(function (r) {
    if (normalizeId_(r.StaffID) !== myId) return;
    if (text_(r.Status) !== LEAVE_STATUS.SUBMITTED) return;
    pendingOwn.push({
      kind: 'leave',
      id: text_(r.LeaveID),
      staffId: myId,
      staffName: names[myId] || myId,
      leaveType: text_(r.Type),
      dateFrom: dateKeyFromSheet_(r.DateFrom),
      dateTo: dateKeyFromSheet_(r.DateTo),
      days: round2_(number_(r.Days, 0)),
      reason: text_(r.Reason),
      status: text_(r.Status),
      submittedAt: isoOrEmpty_(r.CreatedAt) || isoOrEmpty_(r.UpdatedAt),
      sortAt: text_(r.CreatedAt) || text_(r.UpdatedAt)
    });
  });
  claimRows.forEach(function (r) {
    if (normalizeId_(r.StaffID) !== myId) return;
    if (text_(r.Status) !== CLAIM_STATUS.SUBMITTED) return;
    pendingOwn.push({
      kind: 'claim',
      id: text_(r.ClaimID),
      staffId: myId,
      staffName: names[myId] || myId,
      date: dateKeyFromSheet_(r.Date),
      month: text_(r.Month),
      category: text_(r.Category),
      description: text_(r.Description),
      amount: round2_(number_(r.Amount, 0)),
      status: text_(r.Status),
      submittedAt: isoOrEmpty_(r.SubmittedAt),
      sortAt: text_(r.SubmittedAt) || text_(r.UpdatedAt)
    });
  });
  pendingOwn.sort(function (a, b) { return String(b.sortAt).localeCompare(String(a.sortAt)); });
  const pendingOwnOut = pendingOwn.slice(0, 20).map(function (item) {
    delete item.sortAt;
    return item;
  });

  let pendingApprovals = [];
  if (isHr) {
    leaveRows.forEach(function (r) {
      const sid = normalizeId_(r.StaffID);
      if (sid === myId || text_(r.Status) !== LEAVE_STATUS.SUBMITTED) return;
      pendingApprovals.push({
        kind: 'leave',
        id: text_(r.LeaveID),
        staffId: sid,
        staffName: names[sid] || sid,
        leaveType: text_(r.Type),
        dateFrom: dateKeyFromSheet_(r.DateFrom),
        dateTo: dateKeyFromSheet_(r.DateTo),
        days: round2_(number_(r.Days, 0)),
        reason: text_(r.Reason),
        createdAt: isoOrEmpty_(r.CreatedAt),
        sortAt: text_(r.CreatedAt) || text_(r.UpdatedAt)
      });
    });
    claimRows.forEach(function (r) {
      const sid = normalizeId_(r.StaffID);
      if (sid === myId || text_(r.Status) !== CLAIM_STATUS.SUBMITTED) return;
      pendingApprovals.push({
        kind: 'claim',
        id: text_(r.ClaimID),
        staffId: sid,
        staffName: names[sid] || sid,
        date: dateKeyFromSheet_(r.Date),
        month: text_(r.Month),
        category: text_(r.Category),
        description: text_(r.Description),
        amount: round2_(number_(r.Amount, 0)),
        submittedAt: isoOrEmpty_(r.SubmittedAt),
        sortAt: text_(r.SubmittedAt) || text_(r.UpdatedAt)
      });
    });
    ledgerRows.forEach(function (l) {
      if (text_(l.Status) !== LEDGER_STATUS.SUBMITTED) return;
      const lid = text_(l.LedgerID);
      const summary = summarizeLedger_(lid, pettyEntryRows);
      const submitter = normalizeId_(l.SubmittedBy);
      pendingApprovals.push({
        kind: 'pettycash',
        id: lid,
        area: text_(l.Area),
        month: text_(l.Month),
        submittedBy: submitter,
        submittedByName: names[submitter] || submitter,
        submittedAt: isoOrEmpty_(l.SubmittedAt),
        totalIn: summary.totalIn,
        totalOut: summary.totalOut,
        balance: summary.balance,
        entryCount: summary.count,
        sortAt: text_(l.SubmittedAt) || text_(l.UpdatedAt)
      });
    });
    pendingApprovals.sort(function (a, b) { return String(b.sortAt).localeCompare(String(a.sortAt)); });
    pendingApprovals = pendingApprovals.slice(0, 50).map(function (item) {
      delete item.sortAt;
      return item;
    });
  }

  return {
    user: publicStaff_(staffRows.filter(function (r) { return normalizeId_(r.StaffID) === myId; })[0] || {}),
    today: buildTodayStatus_(attendanceMine, now),
    pendingOwn: pendingOwnOut,
    pendingApprovals: pendingApprovals
  };
}

function buildTodayStatus_(attendanceMine, now) {
  const today = Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyyy-MM-dd');
  const open = attendanceMine.filter(isOpenAttendance_).sort(byClockInDesc_)[0] || null;
  if (open) {
    return { date: today, status: 'open', record: publicAttendance_(open) };
  }
  const closedToday = attendanceMine
    .filter(function (r) {
      if (isOpenAttendance_(r)) return false;
      const workDate = dateKeyFromSheet_(r.Date);
      const outDate = r.ClockOutAt ? dateKeyOf_(r.ClockOutAt) : '';
      return workDate === today || outDate === today;
    })
    .sort(byClockInDesc_)[0] || null;
  if (closedToday) {
    return { date: today, status: 'closed', record: publicAttendance_(closedToday) };
  }
  return { date: today, status: 'none', record: null };
}

/* ------------------------------------------------------------------ */
/* Attendance                                                          */
/* ------------------------------------------------------------------ */

function getAttendance_(user) {
  const now = new Date();
  const attendanceRows = sheetObjects_(getSheet_(SHEETS.ATTENDANCE.name));
  const myId = normalizeId_(user.staffId);
  const attendanceMine = attendanceRows.filter(function (r) { return normalizeId_(r.StaffID) === myId; });

  const recent = attendanceMine.slice().sort(byClockInDesc_).slice(0, 10)
    .map(function (r) { return publicAttendance_(r); });

  const jobs = [];
  function addJob(job) {
    const j = text_(job);
    if (j && jobs.indexOf(j) === -1 && jobs.length < 8) jobs.push(j);
  }
  attendanceMine.slice().sort(byClockInDesc_).forEach(function (r) {
    addJob(r.ClockInJob);
    addJob(r.ClockOutJob);
  });

  return {
    user: user,
    today: buildTodayStatus_(attendanceMine, now),
    recent: recent,
    jobSuggestions: jobs
  };
}

function readLocation_(body) {
  // Location is optional (preferred). Both coordinates empty/omitted = save without GPS.
  const latText = text_(body.lat);
  const lngText = text_(body.lng);
  if (!latText && !lngText) {
    return { lat: '', lng: '', accuracy: '' };
  }
  const lat = Number(latText);
  const lng = Number(lngText);
  const accuracyText = text_(body.accuracy);
  const accuracy = accuracyText === '' ? 0 : Number(accuracyText);
  if (!latText || !lngText || !isFinite(lat) || !isFinite(lng) ||
      lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw apiError_('VALIDATION', 'The GPS location is incomplete or invalid. Send both latitude and longitude, or leave them empty.');
  }
  if (!isFinite(accuracy) || accuracy < 0 || accuracy > 100000) {
    throw apiError_('VALIDATION', 'The GPS accuracy value is invalid.');
  }
  return { lat: lat, lng: lng, accuracy: Math.round(accuracy * 10) / 10 };
}

function readJobSite_(value, fallback) {
  const job = text_(value) || text_(fallback);
  if (job.length < 2 || job.length > 120) {
    throw apiError_('VALIDATION', 'Job or site name must be 2 to 120 characters.');
  }
  return job;
}

function clockIn_(body, user) {
  const job = readJobSite_(body.jobSite, '');
  const loc = readLocation_(body);
  const myId = normalizeId_(user.staffId);
  return withLock_(function () {
    const now = new Date();
    const sheet = getSheet_(SHEETS.ATTENDANCE.name);
    const rows = sheetObjects_(sheet);
    const open = rows.filter(function (r) {
      return normalizeId_(r.StaffID) === myId && isOpenAttendance_(r);
    })[0];
    if (open) {
      throw apiError_('ALREADY_CLOCKED_IN', 'You are already clocked in. Clock out first.');
    }
    const nowIso = now.toISOString();
    const row = {
      RecordID: newId_('ATT'),
      StaffID: myId,
      Date: Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyyy-MM-dd'),
      ClockInAt: nowIso,
      ClockInJob: job,
      ClockInLat: loc.lat,
      ClockInLng: loc.lng,
      ClockInAccuracy: loc.accuracy,
      ClockOutAt: '',
      ClockOutJob: '',
      ClockOutLat: '',
      ClockOutLng: '',
      ClockOutAccuracy: '',
      MinutesWorked: '',
      Status: 'Open',
      CreatedAt: nowIso,
      UpdatedAt: nowIso
    };
    appendObject_(sheet, row, SHEETS.ATTENDANCE.headers);
    return { record: publicAttendance_(row) };
  });
}

function clockOut_(body, user) {
  const loc = readLocation_(body);
  const myId = normalizeId_(user.staffId);
  return withLock_(function () {
    const now = new Date();
    const sheet = getSheet_(SHEETS.ATTENDANCE.name);
    const rows = sheetObjects_(sheet);
    const open = rows.filter(function (r) {
      return normalizeId_(r.StaffID) === myId && isOpenAttendance_(r);
    }).sort(byClockInDesc_)[0];
    if (!open) {
      throw apiError_('NOT_CLOCKED_IN', 'You are not clocked in. Clock in first.');
    }
    const job = readJobSite_(body.jobSite, open.ClockInJob);
    const inDate = parseDate_(open.ClockInAt) || now;
    const minutes = Math.max(0, Math.round((now.getTime() - inDate.getTime()) / 60000));
    const nowIso = now.toISOString();
    const updated = Object.assign({}, open, {
      ClockOutAt: nowIso,
      ClockOutJob: job,
      ClockOutLat: loc.lat,
      ClockOutLng: loc.lng,
      ClockOutAccuracy: loc.accuracy,
      MinutesWorked: minutes,
      Status: 'Closed',
      UpdatedAt: nowIso
    });
    delete updated._row;
    updateObject_(sheet, open._row, updated, SHEETS.ATTENDANCE.headers);
    return { record: publicAttendance_(updated) };
  });
}

/* ------------------------------------------------------------------ */
/* Monthly overtime claim (record only — no approval)                  */
/* ------------------------------------------------------------------ */

function isValidMonthKey_(value) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(text_(value));
}

function defaultMonthKey_() {
  return Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM');
}

function readMonthKey_(value) {
  const month = text_(value) || defaultMonthKey_();
  if (!isValidMonthKey_(month)) throw apiError_('VALIDATION', 'Please choose a valid month.');
  return month;
}

function canonicalDayType_(value) {
  const v = text_(value).toLowerCase();
  if (v === 'normal') return 'Normal';
  if (v === 'rest') return 'Rest';
  if (v === 'public') return 'Public';
  return '';
}

function computeOTHours_(startValue, endValue) {
  const start = text_(startValue);
  const end = text_(endValue);
  const tm = /^([01]\d|2[0-3]):([0-5]\d)$/;
  const sm = tm.exec(start);
  const em = tm.exec(end);
  if (!sm || !em) throw apiError_('VALIDATION', 'Enter valid start and end times (HH:MM).');
  const startMin = Number(sm[1]) * 60 + Number(sm[2]);
  const endMin = Number(em[1]) * 60 + Number(em[2]);
  if (startMin === endMin) throw apiError_('VALIDATION', 'Start time and end time cannot be the same.');
  let diff = endMin - startMin;
  if (diff < 0) diff += 24 * 60;
  if (diff <= 0) throw apiError_('VALIDATION', 'Enter a valid overtime duration.');
  const hours = round2_(diff / 60);
  if (hours <= 0 || hours > CONFIG.MAX_OT_HOURS) {
    throw apiError_('VALIDATION', 'Overtime must be more than 0 and no more than ' + CONFIG.MAX_OT_HOURS + ' hours.');
  }
  return hours;
}

function publicOTEntry_(row) {
  return {
    id: text_(row.EntryID),
    claimId: text_(row.ClaimID),
    staffId: normalizeId_(row.StaffID),
    date: dateKeyFromSheet_(row.Date),
    month: text_(row.Month),
    dayType: text_(row.DayType) || 'Normal',
    start: text_(row.StartTime),
    end: text_(row.EndTime),
    hours: round2_(number_(row.Hours, 0)),
    remarks: text_(row.Remarks),
    createdAt: isoOrEmpty_(row.CreatedAt)
  };
}

function buildOvertimePayload_(staffId, month) {
  const myId = normalizeId_(staffId);
  const claimRows = sheetObjects_(getSheet_(SHEETS.OT_CLAIMS.name));
  const claim = claimRows.filter(function (r) {
    return normalizeId_(r.StaffID) === myId && text_(r.Month) === month;
  })[0] || null;
  let entries = [];
  if (claim) {
    const claimId = text_(claim.ClaimID);
    entries = sheetObjects_(getSheet_(SHEETS.OT_ENTRIES.name))
      .filter(function (r) { return text_(r.ClaimID) === claimId; })
      .map(publicOTEntry_)
      .sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? -1 : 1;
        if (a.start !== b.start) return a.start < b.start ? -1 : 1;
        return a.createdAt.localeCompare(b.createdAt);
      });
  }
  const totals = { normal: 0, rest: 0, public: 0, total: 0 };
  entries.forEach(function (e) {
    if (e.dayType === 'Rest') totals.rest += e.hours;
    else if (e.dayType === 'Public') totals.public += e.hours;
    else totals.normal += e.hours;
    totals.total += e.hours;
  });
  totals.normal = round2_(totals.normal);
  totals.rest = round2_(totals.rest);
  totals.public = round2_(totals.public);
  totals.total = round2_(totals.total);
  return {
    month: month,
    claim: claim ? {
      id: text_(claim.ClaimID),
      month: text_(claim.Month),
      area: text_(claim.Area),
      status: text_(claim.Status) || OT_CLAIM_STATUS.DRAFT,
      submittedAt: isoOrEmpty_(claim.SubmittedAt),
      updatedAt: isoOrEmpty_(claim.UpdatedAt)
    } : null,
    entries: entries,
    totals: totals
  };
}

function getOvertime_(body, user) {
  const month = readMonthKey_(body.month);
  const myId = normalizeId_(user.staffId);
  const isHr = isManagerUser_(user);
  let targetId = myId;
  const requested = normalizeId_(body.staffId);
  if (requested && requested !== myId) {
    if (!isHr) throw apiError_('FORBIDDEN', 'You can only view your own overtime claim.');
    targetId = requested;
  }
  const staffRows = sheetObjects_(getSheet_(SHEETS.STAFF.name));
  const names = staffNameMap_(staffRows);
  const payload = buildOvertimePayload_(targetId, month);
  payload.staffId = targetId;
  payload.staffName = names[targetId] || targetId;
  if (isHr) {
    const claimRows = sheetObjects_(getSheet_(SHEETS.OT_CLAIMS.name)).filter(function (r) {
      return text_(r.Month) === month;
    });
    const list = [];
    claimRows.forEach(function (c) {
      const sid = normalizeId_(c.StaffID);
      if (!names[sid] || !isTrue_((staffRows.filter(function (x) { return normalizeId_(x.StaffID) === sid; })[0] || {}).Active)) return;
      const p = buildOvertimePayload_(sid, month);
      if (!p.claim || !p.entries.length) return;
      list.push({
        claimId: p.claim.id,
        staffId: sid,
        staffName: names[sid] || sid,
        month: month,
        area: p.claim.area,
        status: p.claim.status,
        submittedAt: p.claim.submittedAt,
        entryCount: p.entries.length,
        totals: p.totals
      });
    });
    list.sort(function (a, b) { return a.staffName.localeCompare(b.staffName); });
    payload.claimsList = list;
  }
  return payload;
}

function saveOTEntry_(body, user) {
  const month = readMonthKey_(body.month);
  const entryId = text_(body.entryId);
  const date = text_(body.date);
  if (!isValidDateKey_(date)) throw apiError_('VALIDATION', 'Please choose a valid overtime date.');
  const dayType = canonicalDayType_(body.dayType);
  if (!dayType) throw apiError_('VALIDATION', 'Day type must be Normal, Rest or Public.');
  const start = text_(body.start);
  const end = text_(body.end);
  const hours = computeOTHours_(start, end);
  const remarks = text_(body.remarks);
  if (remarks.length > 300) throw apiError_('VALIDATION', 'Remarks must be 300 characters or fewer.');
  const areaInput = body.area === undefined || body.area === null ? null : text_(body.area);
  if (areaInput !== null && areaInput.length > 80) throw apiError_('VALIDATION', 'Work area or department must be 80 characters or fewer.');
  const myId = normalizeId_(user.staffId);

  return withLock_(function () {
    const claimsSheet = getSheet_(SHEETS.OT_CLAIMS.name);
    const entriesSheet = getSheet_(SHEETS.OT_ENTRIES.name);
    const claims = sheetObjects_(claimsSheet);
    const nowIso = new Date().toISOString();
    const entryRows = sheetObjects_(entriesSheet);

    if (entryId) {
      const existing = entryRows.filter(function (r) { return text_(r.EntryID) === entryId; })[0];
      if (!existing) throw apiError_('NOT_FOUND', 'Overtime entry not found. Refresh and try again.');
      if (normalizeId_(existing.StaffID) !== myId) throw apiError_('FORBIDDEN', 'You can only edit your own overtime entries.');
      const claim = claims.filter(function (r) { return text_(r.ClaimID) === text_(existing.ClaimID); })[0];
      if (!claim || normalizeId_(claim.StaffID) !== myId) throw apiError_('NOT_FOUND', 'Overtime claim not found.');
      if (text_(claim.Status) !== OT_CLAIM_STATUS.DRAFT) {
        throw apiError_('LOCKED', 'This OT claim has been submitted to HR. Reopen it to make changes.');
      }
      if (text_(claim.Month) !== month) {
        throw apiError_('VALIDATION', 'The overtime date must be inside ' + month + '.');
      }
      if (date.slice(0, 7) !== month) {
        throw apiError_('VALIDATION', 'The overtime date must be inside ' + month + '.');
      }
      if (areaInput !== null && areaInput !== text_(claim.Area)) {
        const claimUpdated = Object.assign({}, claim, { Area: areaInput, UpdatedAt: nowIso });
        delete claimUpdated._row;
        updateObject_(claimsSheet, claim._row, claimUpdated, SHEETS.OT_CLAIMS.headers);
      }
      const updated = Object.assign({}, existing, {
        Date: date,
        Month: month,
        DayType: dayType,
        StartTime: start,
        EndTime: end,
        Hours: hours,
        Remarks: remarks,
        UpdatedAt: nowIso
      });
      delete updated._row;
      updateObject_(entriesSheet, existing._row, updated, SHEETS.OT_ENTRIES.headers);
      return buildOvertimePayload_(myId, month);
    }

    if (date.slice(0, 7) !== month) {
      throw apiError_('VALIDATION', 'The overtime date must be inside ' + month + '.');
    }
    let claim = claims.filter(function (r) {
      return normalizeId_(r.StaffID) === myId && text_(r.Month) === month;
    })[0];
    if (claim && text_(claim.Status) !== OT_CLAIM_STATUS.DRAFT) {
      throw apiError_('LOCKED', 'This OT claim has been submitted to HR. Reopen it to make changes.');
    }
    if (!claim) {
      claim = {
        ClaimID: newId_('OTC'),
        StaffID: myId,
        Month: month,
        Area: areaInput || '',
        Status: OT_CLAIM_STATUS.DRAFT,
        SubmittedAt: '',
        CreatedAt: nowIso,
        UpdatedAt: nowIso
      };
      appendObject_(claimsSheet, claim, SHEETS.OT_CLAIMS.headers);
    } else if (areaInput !== null && areaInput !== text_(claim.Area)) {
      const claimUpdated = Object.assign({}, claim, { Area: areaInput, UpdatedAt: nowIso });
      delete claimUpdated._row;
      updateObject_(claimsSheet, claim._row, claimUpdated, SHEETS.OT_CLAIMS.headers);
    }
    const row = {
      EntryID: newId_('OTE'),
      ClaimID: claim.ClaimID,
      StaffID: myId,
      Date: date,
      Month: month,
      DayType: dayType,
      StartTime: start,
      EndTime: end,
      Hours: hours,
      Remarks: remarks,
      CreatedAt: nowIso,
      UpdatedAt: nowIso
    };
    appendObject_(entriesSheet, row, SHEETS.OT_ENTRIES.headers);
    return buildOvertimePayload_(myId, month);
  });
}

function deleteOTEntry_(body, user) {
  const entryId = text_(body.entryId);
  if (!entryId) throw apiError_('VALIDATION', 'Overtime entry is required.');
  const myId = normalizeId_(user.staffId);
  return withLock_(function () {
    const entriesSheet = getSheet_(SHEETS.OT_ENTRIES.name);
    const rows = sheetObjects_(entriesSheet);
    const entry = rows.filter(function (r) { return text_(r.EntryID) === entryId; })[0];
    if (!entry) throw apiError_('NOT_FOUND', 'Overtime entry not found. Refresh and try again.');
    if (normalizeId_(entry.StaffID) !== myId) throw apiError_('FORBIDDEN', 'You can only delete your own overtime entries.');
    const claim = sheetObjects_(getSheet_(SHEETS.OT_CLAIMS.name))
      .filter(function (r) { return text_(r.ClaimID) === text_(entry.ClaimID); })[0];
    if (!claim) throw apiError_('NOT_FOUND', 'Overtime claim not found.');
    if (text_(claim.Status) !== OT_CLAIM_STATUS.DRAFT) {
      throw apiError_('LOCKED', 'This OT claim has been submitted to HR. Reopen it to make changes.');
    }
    deleteRows_(entriesSheet, [entry._row]);
    return buildOvertimePayload_(myId, text_(claim.Month));
  });
}

function setOTClaimStatus_(body, user, nextStatus) {
  const claimId = text_(body.claimId);
  if (!claimId) throw apiError_('VALIDATION', 'Overtime claim is required.');
  const myId = normalizeId_(user.staffId);
  return withLock_(function () {
    const sheet = getSheet_(SHEETS.OT_CLAIMS.name);
    const claims = sheetObjects_(sheet);
    const claim = claims.filter(function (r) { return text_(r.ClaimID) === claimId; })[0];
    if (!claim) throw apiError_('NOT_FOUND', 'Overtime claim not found. Refresh and try again.');
    if (normalizeId_(claim.StaffID) !== myId) throw apiError_('FORBIDDEN', 'You can only submit your own overtime claim.');
    const current = text_(claim.Status) || OT_CLAIM_STATUS.DRAFT;
    if (nextStatus === OT_CLAIM_STATUS.SUBMITTED) {
      if (current !== OT_CLAIM_STATUS.DRAFT) throw apiError_('LOCKED', 'This OT claim has already been submitted.');
      const count = sheetObjects_(getSheet_(SHEETS.OT_ENTRIES.name))
        .filter(function (r) { return text_(r.ClaimID) === claimId; }).length;
      if (!count) throw apiError_('VALIDATION', 'Add at least one overtime entry before submitting.');
    } else if (current !== OT_CLAIM_STATUS.SUBMITTED) {
      throw apiError_('VALIDATION', 'Only a submitted OT claim can be reopened.');
    }
    const nowIso = new Date().toISOString();
    const areaInput = body.area === undefined || body.area === null ? null : text_(body.area);
    if (areaInput !== null && areaInput.length > 80) throw apiError_('VALIDATION', 'Work area or department must be 80 characters or fewer.');
    const updated = Object.assign({}, claim, {
      Area: areaInput !== null ? areaInput : text_(claim.Area),
      Status: nextStatus,
      SubmittedAt: nextStatus === OT_CLAIM_STATUS.SUBMITTED ? nowIso : '',
      UpdatedAt: nowIso
    });
    delete updated._row;
    updateObject_(sheet, claim._row, updated, SHEETS.OT_CLAIMS.headers);
    return buildOvertimePayload_(myId, text_(claim.Month));
  });
}

/* ------------------------------------------------------------------ */
/* Receipt storage (Google Drive online, local-data/receipts locally)  */
/* ------------------------------------------------------------------ */

function sanitizeFilePart_(value, fallback) {
  let s = text_(value).replace(/[\\/:*?"<>|\u0000-\u001F]/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/^\.+/, '').replace(/[. ]+$/, '');
  if (s.length > 70) s = s.slice(0, 70).trim();
  return s || fallback;
}

function cleanReceiptFileName_(value, mimeType) {
  let name = sanitizeFilePart_(value, 'receipt');
  const ext = mimeType === 'image/png' ? '.png' : mimeType === 'image/webp' ? '.webp' : '.jpg';
  if (!/\.(jpe?g|png|webp)$/i.test(name)) name += ext;
  return name;
}

function byteAt_(bytes, index) {
  const v = Number(bytes[index]);
  return ((v % 256) + 256) % 256;
}

function normalizeReceiptInput_(input) {
  if (!input || typeof input !== 'object') {
    throw apiError_('VALIDATION', 'A receipt photo is required.');
  }
  let mimeType = text_(input.mimeType).toLowerCase();
  if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
  if (RECEIPT_MIME_TYPES.indexOf(mimeType) === -1) {
    throw apiError_('VALIDATION', 'Receipt must be a JPG, PNG or WebP image.');
  }
  let data = String(input.dataBase64 === undefined || input.dataBase64 === null ? '' : input.dataBase64).replace(/\s+/g, '');
  const comma = data.indexOf('base64,');
  if (comma !== -1) data = data.slice(comma + 7);
  if (!data || data.length > 3 * 1024 * 1024 || data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw apiError_('VALIDATION', 'The receipt image data is not valid.');
  }
  return {
    fileName: cleanReceiptFileName_(input.fileName, mimeType),
    mimeType: mimeType,
    dataBase64: data,
    size: Math.floor(data.length * 3 / 4) - (data.slice(-2) === '==' ? 2 : data.slice(-1) === '=' ? 1 : 0)
  };
}

function verifyImageSignature_(bytes, mimeType) {
  const b = function (i) { return byteAt_(bytes, i); };
  if (mimeType === 'image/jpeg') {
    return bytes.length > 3 && b(0) === 0xFF && b(1) === 0xD8 && b(2) === 0xFF;
  }
  if (mimeType === 'image/png') {
    return bytes.length > 8 && b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4E && b(3) === 0x47 &&
      b(4) === 0x0D && b(5) === 0x0A && b(6) === 0x1A && b(7) === 0x0A;
  }
  if (mimeType === 'image/webp') {
    return bytes.length > 12 && b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 &&
      b(8) === 0x57 && b(9) === 0x45 && b(10) === 0x42 && b(11) === 0x50;
  }
  return false;
}

function driveFolderByPath_(parts) {
  let folder;
  const roots = DriveApp.getFoldersByName(CONFIG.RECEIPT_ROOT_FOLDER);
  if (roots.hasNext()) folder = roots.next();
  else folder = DriveApp.createFolder(CONFIG.RECEIPT_ROOT_FOLDER);
  parts.forEach(function (part) {
    const name = sanitizeFilePart_(part, 'Other');
    const matches = folder.getFoldersByName(name);
    folder = matches.hasNext() ? matches.next() : folder.createFolder(name);
  });
  return folder;
}

function createReceipt_(moduleName, refId, ownerStaffId, area, month, input) {
  const receipt = normalizeReceiptInput_(input);
  let bytes;
  try {
    bytes = Utilities.base64Decode(receipt.dataBase64);
  } catch (err) {
    throw apiError_('VALIDATION', 'The receipt image data is not valid.');
  }
  if (!bytes || !bytes.length) throw apiError_('VALIDATION', 'The receipt image is empty.');
  if (bytes.length > CONFIG.MAX_RECEIPT_BYTES) {
    throw apiError_('VALIDATION', 'The receipt image is too large. Use a photo under 2 MB.');
  }
  if (!verifyImageSignature_(bytes, receipt.mimeType)) {
    throw apiError_('VALIDATION', 'The receipt file does not match its image type.');
  }
  const receiptId = newId_('RCP');
  const folderParts = [month, moduleName === 'pettycash' ? 'Petty Cash' : 'Personal Claims', moduleName === 'pettycash' ? area : ownerStaffId];
  const diskName = sanitizeFilePart_(receiptId + ' - ' + receipt.fileName, receiptId + '.jpg');
  const folder = driveFolderByPath_(folderParts);
  const file = folder.createFile(diskName, bytes, receipt.mimeType);
  const driveFileId = String(file.getId());
  const nowIso = new Date().toISOString();
  const row = {
    ReceiptID: receiptId,
    Module: moduleName,
    RefID: refId,
    OwnerStaffID: normalizeId_(ownerStaffId),
    Area: moduleName === 'pettycash' ? area : '',
    Month: month,
    FileName: receipt.fileName,
    MimeType: receipt.mimeType,
    SizeBytes: bytes.length,
    DriveFileID: driveFileId,
    CreatedAt: nowIso
  };
  try {
    appendObject_(getSheet_(SHEETS.RECEIPTS.name), row, SHEETS.RECEIPTS.headers);
  } catch (err) {
    try { file.setTrashed(true); } catch (cleanupErr) { /* ignore */ }
    throw err;
  }
  return {
    id: receiptId,
    fileName: receipt.fileName,
    mimeType: receipt.mimeType,
    size: bytes.length,
    driveFileId: driveFileId
  };
}

function trashReceiptById_(receiptId) {
  const id = text_(receiptId);
  if (!id) return;
  const sheet = getSheet_(SHEETS.RECEIPTS.name);
  const row = sheetObjects_(sheet).filter(function (r) { return text_(r.ReceiptID) === id; })[0];
  if (!row) return;
  if (text_(row.DriveFileID)) {
    try { DriveApp.getFileById(text_(row.DriveFileID)).setTrashed(true); } catch (err) { /* file already gone */ }
  }
  deleteRows_(sheet, [row._row]);
}

function publicReceiptMeta_(row) {
  return {
    id: text_(row.ReceiptID),
    module: text_(row.Module),
    refId: text_(row.RefID),
    ownerStaffId: normalizeId_(row.OwnerStaffID),
    area: text_(row.Area),
    month: text_(row.Month),
    fileName: text_(row.FileName),
    mimeType: text_(row.MimeType),
    size: Math.max(0, Math.round(number_(row.SizeBytes, 0))),
    createdAt: isoOrEmpty_(row.CreatedAt)
  };
}

function getReceipt_(body, user) {
  const receiptId = text_(body.receiptId);
  if (!receiptId) throw apiError_('VALIDATION', 'Receipt ID is required.');
  const row = sheetObjects_(getSheet_(SHEETS.RECEIPTS.name))
    .filter(function (r) { return text_(r.ReceiptID) === receiptId; })[0];
  if (!row) throw apiError_('NOT_FOUND', 'Receipt not found. Refresh and try again.');
  const moduleName = text_(row.Module);
  const myId = normalizeId_(user.staffId);
  if (moduleName !== 'pettycash' && normalizeId_(row.OwnerStaffID) !== myId && !isManagerUser_(user)) {
    throw apiError_('FORBIDDEN', 'You do not have permission to view that receipt.');
  }
  let bytes;
  try {
    bytes = DriveApp.getFileById(text_(row.DriveFileID)).getBlob().getBytes();
  } catch (err) {
    throw apiError_('NOT_FOUND', 'The receipt file could not be found.');
  }
  return {
    receipt: {
      id: receiptId,
      fileName: text_(row.FileName),
      mimeType: text_(row.MimeType) || 'image/jpeg',
      size: bytes.length,
      dataBase64: Utilities.base64Encode(bytes)
    }
  };
}

/* ------------------------------------------------------------------ */
/* Claims: shared petty cash ledgers + personal expense claims         */
/* ------------------------------------------------------------------ */

function readMoney_(value, label) {
  const n = Number(value);
  if (!isFinite(n) || n <= 0 || n > CONFIG.MAX_MONEY) {
    throw apiError_('VALIDATION', label + ' must be more than 0 and no more than ' + CONFIG.MAX_MONEY + '.');
  }
  const rounded = round2_(n);
  if (rounded <= 0) throw apiError_('VALIDATION', label + ' must be more than 0.');
  return rounded;
}

function readDescription_(value, label) {
  const desc = text_(value);
  if (desc.length < 2 || desc.length > 140) {
    throw apiError_('VALIDATION', label + ' must be 2 to 140 characters.');
  }
  return desc;
}

function canonicalCategory_(value) {
  const v = text_(value).toLowerCase();
  for (let i = 0; i < CLAIM_CATEGORIES.length; i++) {
    if (CLAIM_CATEGORIES[i].toLowerCase() === v) return CLAIM_CATEGORIES[i];
  }
  return '';
}

function publicClaim_(row, names, myId) {
  const sid = normalizeId_(row.StaffID);
  const rv = normalizeId_(row.ReviewedBy);
  return {
    id: text_(row.ClaimID),
    staffId: sid,
    staffName: (names && names[sid]) || sid,
    date: dateKeyFromSheet_(row.Date),
    month: text_(row.Month),
    category: text_(row.Category),
    description: text_(row.Description),
    amount: round2_(number_(row.Amount, 0)),
    receiptId: text_(row.ReceiptID),
    status: text_(row.Status) || CLAIM_STATUS.DRAFT,
    submittedAt: isoOrEmpty_(row.SubmittedAt),
    reviewedBy: rv,
    reviewedByName: rv ? ((names && names[rv]) || rv) : '',
    reviewedAt: isoOrEmpty_(row.ReviewedAt),
    reviewComment: text_(row.ReviewComment),
    createdAt: isoOrEmpty_(row.CreatedAt),
    createdByMe: sid === myId
  };
}

function summarizeLedger_(ledgerId, entryRows) {
  let totalIn = 0, totalOut = 0, count = 0;
  entryRows.forEach(function (r) {
    if (text_(r.LedgerID) !== ledgerId) return;
    count++;
    totalIn += number_(r.CashIn, 0);
    totalOut += number_(r.CashOut, 0);
  });
  return {
    totalIn: round2_(totalIn),
    totalOut: round2_(totalOut),
    balance: round2_(totalIn - totalOut),
    count: count
  };
}

function publicLedgerWithEntries_(ledger, entryRows, receiptMap, names, myId) {
  const ledgerId = text_(ledger.LedgerID);
  const entries = entryRows
    .filter(function (r) { return text_(r.LedgerID) === ledgerId; })
    .sort(function (a, b) {
      const da = dateKeyFromSheet_(a.Date), db = dateKeyFromSheet_(b.Date);
      if (da !== db) return da < db ? -1 : 1;
      return text_(a.CreatedAt).localeCompare(text_(b.CreatedAt));
    })
    .map(function (r) {
      return {
        raw: r,
        date: dateKeyFromSheet_(r.Date),
        createdAt: text_(r.CreatedAt)
      };
    });
  let running = 0, totalIn = 0, totalOut = 0;
  const outEntries = entries.map(function (item) {
    const r = item.raw;
    const cashIn = round2_(number_(r.CashIn, 0));
    const cashOut = round2_(number_(r.CashOut, 0));
    totalIn += cashIn;
    totalOut += cashOut;
    running = round2_(running + cashIn - cashOut);
    const rid = text_(r.ReceiptID);
    const rec = rid ? receiptMap[rid] : null;
    const sid = normalizeId_(r.StaffID);
    return {
      id: text_(r.EntryID),
      ledgerId: ledgerId,
      staffId: sid,
      staffName: names[sid] || sid,
      date: item.date,
      description: text_(r.Description),
      cashIn: cashIn,
      cashOut: cashOut,
      balance: running,
      receiptId: rid,
      receiptName: rec ? text_(rec.FileName) : '',
      createdByMe: sid === myId,
      createdAt: isoOrEmpty_(r.CreatedAt)
    };
  });
  const createdBy = normalizeId_(ledger.CreatedBy);
  const submittedBy = normalizeId_(ledger.SubmittedBy);
  const receivedBy = normalizeId_(ledger.ReceivedBy);
  return {
    id: ledgerId,
    area: text_(ledger.Area),
    month: text_(ledger.Month),
    status: text_(ledger.Status) || LEDGER_STATUS.OPEN,
    createdBy: createdBy,
    createdByName: names[createdBy] || createdBy,
    submittedBy: submittedBy,
    submittedByName: submittedBy ? (names[submittedBy] || submittedBy) : '',
    submittedAt: isoOrEmpty_(ledger.SubmittedAt),
    receivedBy: receivedBy,
    receivedByName: receivedBy ? (names[receivedBy] || receivedBy) : '',
    receivedAt: isoOrEmpty_(ledger.ReceivedAt),
    totalIn: round2_(totalIn),
    totalOut: round2_(totalOut),
    balance: round2_(totalIn - totalOut),
    entries: outEntries
  };
}

function getClaims_(body, user) {
  const month = readMonthKey_(body.month);
  const myId = normalizeId_(user.staffId);
  const isHr = isManagerUser_(user);
  const staffRows = sheetObjects_(getSheet_(SHEETS.STAFF.name));
  const names = staffNameMap_(staffRows);
  const receiptRows = sheetObjects_(getSheet_(SHEETS.RECEIPTS.name));
  const receiptMap = {};
  receiptRows.forEach(function (r) { receiptMap[text_(r.ReceiptID)] = r; });

  const allLedgers = sheetObjects_(getSheet_(SHEETS.PETTY_LEDGERS.name));
  const allEntries = sheetObjects_(getSheet_(SHEETS.PETTY_ENTRIES.name));
  const ledgers = allLedgers
    .filter(function (l) { return text_(l.Month) === month; })
    .sort(function (a, b) { return text_(a.Area).localeCompare(text_(b.Area)); })
    .map(function (l) { return publicLedgerWithEntries_(l, allEntries, receiptMap, names, myId); });

  const claimRows = sheetObjects_(getSheet_(SHEETS.CLAIMS.name));
  const claims = claimRows
    .filter(function (r) {
      if (text_(r.Month) !== month) return false;
      return isHr || normalizeId_(r.StaffID) === myId;
    })
    .sort(function (a, b) {
      const da = dateKeyFromSheet_(a.Date), db = dateKeyFromSheet_(b.Date);
      if (da !== db) return da < db ? 1 : -1;
      return text_(b.CreatedAt).localeCompare(text_(a.CreatedAt));
    })
    .map(function (r) { return publicClaim_(r, names, myId); });

  const areaSet = {};
  allLedgers.forEach(function (l) {
    const a = text_(l.Area);
    if (a) areaSet[a.toLowerCase()] = a;
  });
  const areaSuggestions = Object.keys(areaSet).map(function (k) { return areaSet[k]; })
    .sort(function (a, b) { return a.localeCompare(b); }).slice(0, 20);

  let monthReceipts = [];
  if (isHr) {
    const ledgerById = {};
    allLedgers.forEach(function (l) { ledgerById[text_(l.LedgerID)] = l; });
    const entryById = {};
    allEntries.forEach(function (e) { entryById[text_(e.EntryID)] = e; });
    const claimById = {};
    claimRows.forEach(function (c) { claimById[text_(c.ClaimID)] = c; });
    monthReceipts = receiptRows
      .filter(function (r) { return text_(r.Month) === month; })
      .map(function (r) {
        const meta = publicReceiptMeta_(r);
        const moduleName = meta.module;
        const refId = meta.refId;
        if (moduleName === 'pettycash') {
          const entry = entryById[refId];
          const ledger = entry ? ledgerById[text_(entry.LedgerID)] : null;
          meta.area = ledger ? text_(ledger.Area) : meta.area;
          const owner = entry ? normalizeId_(entry.StaffID) : meta.ownerStaffId;
          meta.ownerStaffId = owner;
          meta.staffName = names[owner] || owner;
        } else {
          const claim = claimById[refId];
          const owner = claim ? normalizeId_(claim.StaffID) : meta.ownerStaffId;
          meta.ownerStaffId = owner;
          meta.staffName = names[owner] || owner;
        }
        return meta;
      })
      .sort(function (a, b) { return (a.month + a.fileName).localeCompare(b.month + b.fileName); });
  }

  return {
    month: month,
    isHr: isHr,
    ledgers: ledgers,
    claims: claims,
    areaSuggestions: areaSuggestions,
    monthReceipts: monthReceipts
  };
}

function createPettyCash_(body, user) {
  const area = readDescription_(body.area, 'Work area / site');
  const month = readMonthKey_(body.month);
  const myId = normalizeId_(user.staffId);
  return withLock_(function () {
    const sheet = getSheet_(SHEETS.PETTY_LEDGERS.name);
    const rows = sheetObjects_(sheet);
    const existing = rows.filter(function (r) {
      return text_(r.Month) === month && text_(r.Area).toLowerCase() === area.toLowerCase();
    })[0];
    if (existing) return { ledgerId: text_(existing.LedgerID), existed: true };
    const nowIso = new Date().toISOString();
    const row = {
      LedgerID: newId_('PC'),
      Area: area,
      Month: month,
      Status: LEDGER_STATUS.OPEN,
      CreatedBy: myId,
      CreatedAt: nowIso,
      SubmittedBy: '',
      SubmittedAt: '',
      ReceivedBy: '',
      ReceivedAt: '',
      UpdatedAt: nowIso
    };
    appendObject_(sheet, row, SHEETS.PETTY_LEDGERS.headers);
    return { ledgerId: row.LedgerID, existed: false };
  });
}

function addPettyCashEntry_(body, user) {
  const ledgerId = text_(body.ledgerId);
  if (!ledgerId) throw apiError_('VALIDATION', 'Petty cash ledger is required.');
  const type = text_(body.type).toLowerCase();
  if (type !== 'in' && type !== 'out') throw apiError_('VALIDATION', 'Entry type must be cash in or expense.');
  const date = text_(body.date);
  if (!isValidDateKey_(date)) throw apiError_('VALIDATION', 'Please choose a valid date.');
  const description = readDescription_(body.description, 'Description');
  const amount = readMoney_(body.amount, 'Amount');
  let receiptInput = null;
  if (type === 'out') receiptInput = normalizeReceiptInput_(body.receipt);
  const myId = normalizeId_(user.staffId);

  return withLock_(function () {
    const ledger = sheetObjects_(getSheet_(SHEETS.PETTY_LEDGERS.name))
      .filter(function (l) { return text_(l.LedgerID) === ledgerId; })[0];
    if (!ledger) throw apiError_('NOT_FOUND', 'Petty cash ledger not found. Refresh and try again.');
    if (text_(ledger.Status) !== LEDGER_STATUS.OPEN) {
      throw apiError_('LOCKED', 'This petty cash ledger is not open for changes.');
    }
    if (date.slice(0, 7) !== text_(ledger.Month)) {
      throw apiError_('VALIDATION', 'The entry date must be inside ' + text_(ledger.Month) + '.');
    }
    const entryId = newId_('PCE');
    let receiptId = '';
    if (type === 'out') {
      const created = createReceipt_('pettycash', entryId, myId, text_(ledger.Area), text_(ledger.Month), receiptInput);
      receiptId = created.id;
    }
    const nowIso = new Date().toISOString();
    const row = {
      EntryID: entryId,
      LedgerID: ledgerId,
      StaffID: myId,
      Date: date,
      Description: description,
      CashIn: type === 'in' ? amount : 0,
      CashOut: type === 'out' ? amount : 0,
      ReceiptID: receiptId,
      CreatedAt: nowIso,
      UpdatedAt: nowIso
    };
    try {
      appendObject_(getSheet_(SHEETS.PETTY_ENTRIES.name), row, SHEETS.PETTY_ENTRIES.headers);
    } catch (err) {
      if (receiptId) trashReceiptById_(receiptId);
      throw err;
    }
    return { entryId: entryId, ledgerId: ledgerId, receiptId: receiptId };
  });
}

function updatePettyCashEntry_(body, user) {
  const entryId = text_(body.entryId);
  if (!entryId) throw apiError_('VALIDATION', 'Petty cash entry is required.');
  const date = text_(body.date);
  if (!isValidDateKey_(date)) throw apiError_('VALIDATION', 'Please choose a valid date.');
  const description = readDescription_(body.description, 'Description');
  const amount = readMoney_(body.amount, 'Amount');
  const hasNewReceipt = body.receipt !== undefined && body.receipt !== null && body.receipt !== '';
  let receiptInput = null;
  if (hasNewReceipt) receiptInput = normalizeReceiptInput_(body.receipt);
  const myId = normalizeId_(user.staffId);

  return withLock_(function () {
    const sheet = getSheet_(SHEETS.PETTY_ENTRIES.name);
    const entry = sheetObjects_(sheet).filter(function (r) { return text_(r.EntryID) === entryId; })[0];
    if (!entry) throw apiError_('NOT_FOUND', 'Petty cash entry not found. Refresh and try again.');
    const ledger = sheetObjects_(getSheet_(SHEETS.PETTY_LEDGERS.name))
      .filter(function (l) { return text_(l.LedgerID) === text_(entry.LedgerID); })[0];
    if (!ledger) throw apiError_('NOT_FOUND', 'Petty cash ledger not found.');
    if (text_(ledger.Status) !== LEDGER_STATUS.OPEN) {
      throw apiError_('LOCKED', 'This petty cash ledger is not open for changes.');
    }
    if (normalizeId_(entry.StaffID) !== myId && !isManagerUser_(user)) {
      throw apiError_('FORBIDDEN', 'You can only edit entries you created.');
    }
    if (date.slice(0, 7) !== text_(ledger.Month)) {
      throw apiError_('VALIDATION', 'The entry date must be inside ' + text_(ledger.Month) + '.');
    }
    const isExpense = number_(entry.CashOut, 0) > 0;
    let newReceiptId = text_(entry.ReceiptID);
    if (isExpense && hasNewReceipt) {
      newReceiptId = createReceipt_('pettycash', entryId, myId, text_(ledger.Area), text_(ledger.Month), receiptInput).id;
    }
    const nowIso = new Date().toISOString();
    const updated = Object.assign({}, entry, {
      Date: date,
      Description: description,
      CashIn: isExpense ? 0 : amount,
      CashOut: isExpense ? amount : 0,
      ReceiptID: newReceiptId,
      UpdatedAt: nowIso
    });
    delete updated._row;
    try {
      updateObject_(sheet, entry._row, updated, SHEETS.PETTY_ENTRIES.headers);
    } catch (err) {
      if (isExpense && hasNewReceipt) trashReceiptById_(newReceiptId);
      throw err;
    }
    if (isExpense && hasNewReceipt && text_(entry.ReceiptID)) trashReceiptById_(text_(entry.ReceiptID));
    return { entryId: entryId, ledgerId: text_(ledger.LedgerID) };
  });
}

function deletePettyCashEntry_(body, user) {
  const entryId = text_(body.entryId);
  if (!entryId) throw apiError_('VALIDATION', 'Petty cash entry is required.');
  const myId = normalizeId_(user.staffId);
  return withLock_(function () {
    const sheet = getSheet_(SHEETS.PETTY_ENTRIES.name);
    const entry = sheetObjects_(sheet).filter(function (r) { return text_(r.EntryID) === entryId; })[0];
    if (!entry) throw apiError_('NOT_FOUND', 'Petty cash entry not found. Refresh and try again.');
    const ledger = sheetObjects_(getSheet_(SHEETS.PETTY_LEDGERS.name))
      .filter(function (l) { return text_(l.LedgerID) === text_(entry.LedgerID); })[0];
    if (!ledger) throw apiError_('NOT_FOUND', 'Petty cash ledger not found.');
    if (text_(ledger.Status) !== LEDGER_STATUS.OPEN) {
      throw apiError_('LOCKED', 'This petty cash ledger is not open for changes.');
    }
    if (normalizeId_(entry.StaffID) !== myId && !isManagerUser_(user)) {
      throw apiError_('FORBIDDEN', 'You can only delete entries you created.');
    }
    deleteRows_(sheet, [entry._row]);
    if (text_(entry.ReceiptID)) trashReceiptById_(text_(entry.ReceiptID));
    return { entryId: entryId, ledgerId: text_(ledger.LedgerID) };
  });
}

function setPettyCashStatus_(body, user) {
  const ledgerId = text_(body.ledgerId);
  if (!ledgerId) throw apiError_('VALIDATION', 'Petty cash ledger is required.');
  const desiredRaw = text_(body.status).toLowerCase();
  let desired = '';
  if (desiredRaw === 'open') desired = LEDGER_STATUS.OPEN;
  else if (desiredRaw === 'submitted') desired = LEDGER_STATUS.SUBMITTED;
  else if (desiredRaw === 'closed') desired = LEDGER_STATUS.CLOSED;
  else throw apiError_('VALIDATION', 'Ledger status must be Open, Submitted or Closed.');
  const myId = normalizeId_(user.staffId);
  const isHr = isManagerUser_(user);

  return withLock_(function () {
    const sheet = getSheet_(SHEETS.PETTY_LEDGERS.name);
    const ledger = sheetObjects_(sheet).filter(function (l) { return text_(l.LedgerID) === ledgerId; })[0];
    if (!ledger) throw apiError_('NOT_FOUND', 'Petty cash ledger not found. Refresh and try again.');
    const current = text_(ledger.Status) || LEDGER_STATUS.OPEN;
    const nowIso = new Date().toISOString();
    const updated = Object.assign({}, ledger);
    if (desired === LEDGER_STATUS.SUBMITTED) {
      if (current !== LEDGER_STATUS.OPEN) throw apiError_('LOCKED', 'This ledger has already been submitted.');
      const summary = summarizeLedger_(ledgerId, sheetObjects_(getSheet_(SHEETS.PETTY_ENTRIES.name)));
      if (!summary.count) throw apiError_('VALIDATION', 'Add at least one petty cash entry before submitting.');
      updated.Status = LEDGER_STATUS.SUBMITTED;
      updated.SubmittedBy = myId;
      updated.SubmittedAt = nowIso;
    } else if (desired === LEDGER_STATUS.OPEN) {
      if (current === LEDGER_STATUS.OPEN) return { ledger: { id: ledgerId, status: current } };
      if (current !== LEDGER_STATUS.OPEN && !isHr) {
        throw apiError_('FORBIDDEN', 'Only a Manager or Admin can reopen a ledger that was sent to HR.');
      }
      updated.Status = LEDGER_STATUS.OPEN;
      updated.SubmittedBy = '';
      updated.SubmittedAt = '';
      updated.ReceivedBy = '';
      updated.ReceivedAt = '';
    } else {
      if (!isHr) throw apiError_('FORBIDDEN', 'Only a Manager or Admin can mark a ledger received by HR.');
      if (current !== LEDGER_STATUS.SUBMITTED) throw apiError_('VALIDATION', 'Submit the ledger to HR before marking it received.');
      updated.Status = LEDGER_STATUS.CLOSED;
      updated.ReceivedBy = myId;
      updated.ReceivedAt = nowIso;
    }
    updated.UpdatedAt = nowIso;
    delete updated._row;
    updateObject_(sheet, ledger._row, updated, SHEETS.PETTY_LEDGERS.headers);
    return { ledger: { id: ledgerId, status: updated.Status } };
  });
}

function saveClaim_(body, user) {
  const claimId = text_(body.claimId);
  const date = text_(body.date);
  if (!isValidDateKey_(date)) throw apiError_('VALIDATION', 'Please choose a valid claim date.');
  const category = canonicalCategory_(body.category);
  if (!category) throw apiError_('VALIDATION', 'Choose a valid claim category.');
  const description = readDescription_(body.description, 'Description');
  const amount = readMoney_(body.amount, 'Amount');
  const hasReceipt = body.receipt !== undefined && body.receipt !== null && body.receipt !== '';
  let receiptInput = null;
  if (hasReceipt) receiptInput = normalizeReceiptInput_(body.receipt);
  const myId = normalizeId_(user.staffId);
  const month = date.slice(0, 7);

  return withLock_(function () {
    const sheet = getSheet_(SHEETS.CLAIMS.name);
    const nowIso = new Date().toISOString();
    if (claimId) {
      const claim = sheetObjects_(sheet).filter(function (r) { return text_(r.ClaimID) === claimId; })[0];
      if (!claim) throw apiError_('NOT_FOUND', 'Claim not found. Refresh and try again.');
      if (normalizeId_(claim.StaffID) !== myId) throw apiError_('FORBIDDEN', 'You can only edit your own claims.');
      if (text_(claim.Status) !== CLAIM_STATUS.DRAFT) {
        throw apiError_('LOCKED', 'This claim has been submitted to HR and can no longer be changed.');
      }
      let newReceiptId = text_(claim.ReceiptID);
      if (hasReceipt) {
        newReceiptId = createReceipt_('claim', claimId, myId, '', month, receiptInput).id;
      }
      const updated = Object.assign({}, claim, {
        Date: date,
        Month: month,
        Category: category,
        Description: description,
        Amount: amount,
        ReceiptID: newReceiptId,
        UpdatedAt: nowIso
      });
      delete updated._row;
      try {
        updateObject_(sheet, claim._row, updated, SHEETS.CLAIMS.headers);
      } catch (err) {
        if (hasReceipt) trashReceiptById_(newReceiptId);
        throw err;
      }
      if (hasReceipt && text_(claim.ReceiptID)) trashReceiptById_(text_(claim.ReceiptID));
      return { claimId: claimId };
    }

    if (!hasReceipt) throw apiError_('VALIDATION', 'Attach a receipt photo for this claim.');
    const id = newId_('CLM');
    let createdReceipt;
    try {
      createdReceipt = createReceipt_('claim', id, myId, '', month, receiptInput);
    } catch (err) {
      throw err;
    }
    const row = {
      ClaimID: id,
      StaffID: myId,
      Date: date,
      Month: month,
      Category: category,
      Description: description,
      Amount: amount,
      ReceiptID: createdReceipt.id,
      Status: CLAIM_STATUS.DRAFT,
      SubmittedAt: '',
      ReviewedBy: '',
      ReviewedAt: '',
      ReviewComment: '',
      CreatedAt: nowIso,
      UpdatedAt: nowIso
    };
    try {
      appendObject_(sheet, row, SHEETS.CLAIMS.headers);
    } catch (err) {
      trashReceiptById_(createdReceipt.id);
      throw err;
    }
    return { claimId: id };
  });
}

function deleteClaim_(body, user) {
  const claimId = text_(body.claimId);
  if (!claimId) throw apiError_('VALIDATION', 'Claim is required.');
  const myId = normalizeId_(user.staffId);
  return withLock_(function () {
    const sheet = getSheet_(SHEETS.CLAIMS.name);
    const claim = sheetObjects_(sheet).filter(function (r) { return text_(r.ClaimID) === claimId; })[0];
    if (!claim) throw apiError_('NOT_FOUND', 'Claim not found. Refresh and try again.');
    if (normalizeId_(claim.StaffID) !== myId) throw apiError_('FORBIDDEN', 'You can only delete your own claims.');
    if (text_(claim.Status) !== CLAIM_STATUS.DRAFT) {
      throw apiError_('LOCKED', 'This claim has been submitted to HR and can no longer be deleted.');
    }
    deleteRows_(sheet, [claim._row]);
    if (text_(claim.ReceiptID)) trashReceiptById_(text_(claim.ReceiptID));
    return { claimId: claimId };
  });
}

function submitClaimsMonth_(body, user) {
  const month = readMonthKey_(body.month);
  const myId = normalizeId_(user.staffId);
  return withLock_(function () {
    const sheet = getSheet_(SHEETS.CLAIMS.name);
    const claims = sheetObjects_(sheet).filter(function (r) {
      return normalizeId_(r.StaffID) === myId && text_(r.Month) === month && text_(r.Status) === CLAIM_STATUS.DRAFT;
    });
    if (!claims.length) throw apiError_('VALIDATION', 'There are no draft claims to submit for this month.');
    const nowIso = new Date().toISOString();
    claims.forEach(function (claim) {
      const updated = Object.assign({}, claim, {
        Status: CLAIM_STATUS.SUBMITTED,
        SubmittedAt: nowIso,
        UpdatedAt: nowIso
      });
      delete updated._row;
      updateObject_(sheet, claim._row, updated, SHEETS.CLAIMS.headers);
    });
    return { month: month, count: claims.length };
  });
}

function reviewClaim_(body, user) {
  requireRole_(user, [ROLE.MANAGER, ROLE.ADMIN]);
  const claimId = text_(body.claimId);
  if (!claimId) throw apiError_('VALIDATION', 'Claim is required.');
  const rawDecision = text_(body.decision).toLowerCase();
  let decision = '';
  if (rawDecision === 'approved' || rawDecision === 'approve') decision = CLAIM_STATUS.APPROVED;
  else if (rawDecision === 'rejected' || rawDecision === 'reject') decision = CLAIM_STATUS.REJECTED;
  else throw apiError_('VALIDATION', 'Decision must be Approved or Rejected.');
  const comment = text_(body.comment);
  if (comment.length > 500) throw apiError_('VALIDATION', 'Comment must be 500 characters or fewer.');
  const reviewerId = normalizeId_(user.staffId);

  return withLock_(function () {
    const sheet = getSheet_(SHEETS.CLAIMS.name);
    const claim = sheetObjects_(sheet).filter(function (r) { return text_(r.ClaimID) === claimId; })[0];
    if (!claim) throw apiError_('NOT_FOUND', 'Claim not found. Refresh and try again.');
    if (normalizeId_(claim.StaffID) === reviewerId) {
      throw apiError_('CANNOT_REVIEW_OWN', 'You cannot approve or reject your own claim.');
    }
    if (text_(claim.Status) !== CLAIM_STATUS.SUBMITTED) {
      throw apiError_('ALREADY_REVIEWED', 'This claim has already been reviewed. Refresh to see the latest status.');
    }
    const nowIso = new Date().toISOString();
    const updated = Object.assign({}, claim, {
      Status: decision,
      ReviewedBy: reviewerId,
      ReviewedAt: nowIso,
      ReviewComment: comment,
      UpdatedAt: nowIso
    });
    delete updated._row;
    updateObject_(sheet, claim._row, updated, SHEETS.CLAIMS.headers);
    const names = staffNameMap_(sheetObjects_(getSheet_(SHEETS.STAFF.name)));
    return { claim: publicClaim_(updated, names, reviewerId) };
  });
}

/* ------------------------------------------------------------------ */
/* Leave                                                               */
/* ------------------------------------------------------------------ */

function canonicalLeaveType_(value) {
  const v = text_(value).toLowerCase();
  for (let i = 0; i < LEAVE_TYPES.length; i++) {
    if (LEAVE_TYPES[i].toLowerCase() === v) return LEAVE_TYPES[i];
  }
  return '';
}

function leaveDaysInclusive_(dateFrom, dateTo) {
  if (!isValidDateKey_(dateFrom) || !isValidDateKey_(dateTo)) {
    throw apiError_('VALIDATION', 'Please choose valid From and To dates.');
  }
  const fromMs = Date.parse(dateFrom + 'T00:00:00+08:00');
  const toMs = Date.parse(dateTo + 'T00:00:00+08:00');
  if (toMs < fromMs) throw apiError_('VALIDATION', 'To date cannot be before From date.');
  const days = Math.round((toMs - fromMs) / 86400000) + 1;
  if (days < 1 || days > 365) throw apiError_('VALIDATION', 'Leave must be between 1 and 365 days.');
  return days;
}

function publicLeave_(row, names, myId) {
  const sid = normalizeId_(row.StaffID);
  const rv = normalizeId_(row.ReviewedBy);
  return {
    id: text_(row.LeaveID),
    staffId: sid,
    staffName: (names && names[sid]) || sid,
    leaveType: text_(row.Type),
    dateFrom: dateKeyFromSheet_(row.DateFrom),
    dateTo: dateKeyFromSheet_(row.DateTo),
    days: round2_(number_(row.Days, 0)),
    reason: text_(row.Reason),
    status: text_(row.Status) || LEAVE_STATUS.SUBMITTED,
    balanceType: text_(row.BalanceType),
    balanceDeducted: round2_(number_(row.BalanceDeducted, 0)),
    unpaid: isTrue_(row.Unpaid),
    reviewedBy: rv,
    reviewedByName: rv ? ((names && names[rv]) || rv) : '',
    reviewedAt: isoOrEmpty_(row.ReviewedAt),
    reviewComment: text_(row.ReviewComment),
    createdAt: isoOrEmpty_(row.CreatedAt),
    createdByMe: sid === normalizeId_(myId)
  };
}

function getLeave_(user) {
  const myId = normalizeId_(user.staffId);
  const isHr = isManagerUser_(user);
  const staffRows = sheetObjects_(getSheet_(SHEETS.STAFF.name));
  const names = staffNameMap_(staffRows);
  const me = staffRows.filter(function (r) { return normalizeId_(r.StaffID) === myId; })[0] || {};
  const all = sheetObjects_(getSheet_(SHEETS.LEAVE.name))
    .slice()
    .sort(function (a, b) { return text_(b.CreatedAt).localeCompare(text_(a.CreatedAt)); })
    .map(function (r) { return publicLeave_(r, names, myId); });
  const staffById = {};
  staffRows.forEach(function (r) { staffById[normalizeId_(r.StaffID)] = r; });
  function withStaffBalances_(item) {
    const st = staffById[normalizeId_(item.staffId)] || {};
    return Object.assign({}, item, {
      balances: { annual: round2_(number_(st.AnnualBalance, 0)), medical: round2_(number_(st.MedicalBalance, 0)) }
    });
  }
  // HR sees every request with the applicant's current balances (for review and printed forms).
  const requests = isHr ? all.map(withStaffBalances_) : all.filter(function (r) { return normalizeId_(r.staffId) === myId; });
  const pendingForHr = isHr ? all.filter(function (r) {
    return r.status === LEAVE_STATUS.SUBMITTED && normalizeId_(r.staffId) !== myId;
  }).map(withStaffBalances_) : [];
  return {
    balances: {
      annual: round2_(number_(me.AnnualBalance, 0)),
      medical: round2_(number_(me.MedicalBalance, 0))
    },
    requests: requests,
    pendingForHr: pendingForHr,
    isHr: isHr
  };
}

function applyLeave_(body, user) {
  const leaveType = canonicalLeaveType_(body.leaveType);
  if (!leaveType) throw apiError_('VALIDATION', 'Choose a valid leave type.');
  const dateFrom = text_(body.dateFrom);
  const dateTo = text_(body.dateTo);
  const days = leaveDaysInclusive_(dateFrom, dateTo);
  const reason = text_(body.reason);
  if (reason.length < 2 || reason.length > 500) {
    throw apiError_('VALIDATION', 'Reason must be 2 to 500 characters.');
  }
  const myId = normalizeId_(user.staffId);
  return withLock_(function () {
    const sheet = getSheet_(SHEETS.LEAVE.name);
    const rows = sheetObjects_(sheet);
    const overlap = rows.filter(function (r) {
      if (normalizeId_(r.StaffID) !== myId) return false;
      const st = text_(r.Status);
      if (st !== LEAVE_STATUS.SUBMITTED && st !== LEAVE_STATUS.APPROVED) return false;
      const f = dateKeyFromSheet_(r.DateFrom);
      const t = dateKeyFromSheet_(r.DateTo);
      return f <= dateTo && t >= dateFrom;
    })[0];
    if (overlap) {
      throw apiError_('LEAVE_OVERLAP', 'You already have a leave request covering some of these dates.');
    }
    const nowIso = new Date().toISOString();
    const row = {
      LeaveID: newId_('LV'),
      StaffID: myId,
      Type: leaveType,
      DateFrom: dateFrom,
      DateTo: dateTo,
      Days: days,
      Reason: reason,
      Status: LEAVE_STATUS.SUBMITTED,
      BalanceType: '',
      BalanceDeducted: 0,
      Unpaid: false,
      ReviewedBy: '',
      ReviewedAt: '',
      ReviewComment: '',
      CreatedAt: nowIso,
      UpdatedAt: nowIso
    };
    appendObject_(sheet, row, SHEETS.LEAVE.headers);
    const names = staffNameMap_(sheetObjects_(getSheet_(SHEETS.STAFF.name)));
    return { request: publicLeave_(row, names, myId) };
  });
}

function cancelLeave_(body, user) {
  const leaveId = text_(body.leaveId);
  if (!leaveId) throw apiError_('VALIDATION', 'Leave request is required.');
  const myId = normalizeId_(user.staffId);
  return withLock_(function () {
    const sheet = getSheet_(SHEETS.LEAVE.name);
    const row = sheetObjects_(sheet).filter(function (r) { return text_(r.LeaveID) === leaveId; })[0];
    if (!row) throw apiError_('NOT_FOUND', 'Leave request not found. Refresh and try again.');
    if (normalizeId_(row.StaffID) !== myId) throw apiError_('FORBIDDEN', 'You can only cancel your own leave requests.');
    if (text_(row.Status) !== LEAVE_STATUS.SUBMITTED) {
      throw apiError_('LOCKED', 'Only a leave request still waiting for HR can be cancelled.');
    }
    const nowIso = new Date().toISOString();
    const updated = Object.assign({}, row, { Status: LEAVE_STATUS.CANCELLED, UpdatedAt: nowIso });
    delete updated._row;
    updateObject_(sheet, row._row, updated, SHEETS.LEAVE.headers);
    const names = staffNameMap_(sheetObjects_(getSheet_(SHEETS.STAFF.name)));
    return { request: publicLeave_(updated, names, myId) };
  });
}

function reviewLeave_(body, user) {
  requireRole_(user, [ROLE.MANAGER, ROLE.ADMIN]);
  const leaveId = text_(body.leaveId);
  if (!leaveId) throw apiError_('VALIDATION', 'Leave request is required.');
  const rawDecision = text_(body.decision).toLowerCase();
  let decision = '';
  if (rawDecision === 'approved' || rawDecision === 'approve') decision = LEAVE_STATUS.APPROVED;
  else if (rawDecision === 'rejected' || rawDecision === 'reject') decision = LEAVE_STATUS.REJECTED;
  else throw apiError_('VALIDATION', 'Decision must be Approved or Rejected.');
  const comment = text_(body.comment);
  if (comment.length > 500) throw apiError_('VALIDATION', 'Comment must be 500 characters or fewer.');
  const payModeRaw = text_(body.payMode).toLowerCase();
  const reviewerId = normalizeId_(user.staffId);

  return withLock_(function () {
    const sheet = getSheet_(SHEETS.LEAVE.name);
    const row = sheetObjects_(sheet).filter(function (r) { return text_(r.LeaveID) === leaveId; })[0];
    if (!row) throw apiError_('NOT_FOUND', 'Leave request not found. Refresh and try again.');
    if (normalizeId_(row.StaffID) === reviewerId) {
      throw apiError_('CANNOT_REVIEW_OWN', 'You cannot approve or reject your own leave request.');
    }
    if (text_(row.Status) !== LEAVE_STATUS.SUBMITTED) {
      throw apiError_('ALREADY_REVIEWED', 'This leave request has already been reviewed. Refresh to see the latest status.');
    }
    const leaveType = text_(row.Type);
    const days = round2_(number_(row.Days, 0));
    const sid = normalizeId_(row.StaffID);
    const staffSheet = getSheet_(SHEETS.STAFF.name);
    const staffRows = sheetObjects_(staffSheet);
    const staff = staffRows.filter(function (r) { return normalizeId_(r.StaffID) === sid; })[0];
    if (!staff) throw apiError_('NOT_FOUND', 'The staff member for this leave request was not found.');

    const nowIso = new Date().toISOString();
    let balanceType = '';
    let deducted = 0;
    let unpaid = false;
    let updatedStaff = null;

    if (decision === LEAVE_STATUS.APPROVED && BALANCE_LEAVE_TYPES.indexOf(leaveType) !== -1) {
      if (payModeRaw !== 'balance' && payModeRaw !== 'unpaid') {
        throw apiError_('VALIDATION', 'Choose whether to deduct from the balance or mark this leave as Unpaid.');
      }
      if (payModeRaw === 'balance') {
        const field = leaveType === 'Annual' ? 'AnnualBalance' : 'MedicalBalance';
        const current = round2_(number_(staff[field], 0));
        if (current + 0.000001 < days) {
          throw apiError_('INSUFFICIENT_BALANCE', 'The ' + leaveType + ' balance is not enough for ' + days + ' day(s). Mark it as Unpaid instead.');
        }
        balanceType = leaveType;
        deducted = days;
        unpaid = false;
        updatedStaff = Object.assign({}, staff);
        updatedStaff[field] = round2_(current - days);
        updatedStaff.UpdatedAt = nowIso;
        delete updatedStaff._row;
      } else {
        unpaid = true;
      }
    }

    const updated = Object.assign({}, row, {
      Status: decision,
      BalanceType: balanceType,
      BalanceDeducted: deducted,
      Unpaid: unpaid,
      ReviewedBy: reviewerId,
      ReviewedAt: nowIso,
      ReviewComment: comment,
      UpdatedAt: nowIso
    });
    delete updated._row;
    updateObject_(sheet, row._row, updated, SHEETS.LEAVE.headers);
    if (updatedStaff) updateObject_(staffSheet, staff._row, updatedStaff, SHEETS.STAFF.headers);

    const names = staffNameMap_(staffRows);
    return { request: publicLeave_(updated, names, reviewerId) };
  });
}

/* ------------------------------------------------------------------ */
/* Staff admin                                                         */
/* ------------------------------------------------------------------ */

function listStaff_(user) {
  requireRole_(user, [ROLE.ADMIN]);
  const rows = sheetObjects_(getSheet_(SHEETS.STAFF.name));
  const staff = rows.map(publicStaff_).sort(function (a, b) {
    if (a.active !== b.active) return a.active ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  return { staff: staff };
}

function createStaff_(body, user) {
  requireRole_(user, [ROLE.ADMIN]);
  const staffId = normalizeId_(body.staffId);
  const idProblem = validateStaffId_(staffId);
  if (idProblem) throw apiError_('VALIDATION', idProblem);
  const name = text_(body.name);
  if (name.length < 2 || name.length > 80) {
    throw apiError_('VALIDATION', 'Name must be 2 to 80 characters.');
  }
  const role = canonicalRole_(body.role);
  if (!role) throw apiError_('VALIDATION', 'Role must be Staff, Manager or Admin.');
  const pin = String(body.pin === undefined || body.pin === null ? '' : body.pin);
  const pinProblem = validatePin_(pin);
  if (pinProblem) throw apiError_('VALIDATION', pinProblem);
  const balances = validateBalances_(body.balances, null);

  return withLock_(function () {
    const sheet = getSheet_(SHEETS.STAFF.name);
    const rows = sheetObjects_(sheet);
    const duplicate = rows.some(function (r) { return normalizeId_(r.StaffID) === staffId; });
    if (duplicate) {
      throw apiError_('DUPLICATE_STAFF_ID', 'That Staff ID already exists. Use a different Staff ID.');
    }
    const nowIso = new Date().toISOString();
    const salt = newSalt_();
    const row = {
      StaffID: staffId,
      Name: name,
      Role: role,
      PinHash: hashPin_(pin, salt),
      PinSalt: salt,
      Active: true,
      AnnualBalance: balances.annual,
      MedicalBalance: balances.medical,
      EmergencyBalance: balances.emergency,
      UnpaidBalance: balances.unpaid,
      CreatedAt: nowIso,
      UpdatedAt: nowIso
    };
    appendObject_(sheet, row, SHEETS.STAFF.headers);
    return { staff: publicStaff_(row) };
  });
}

function updateStaff_(body, user) {
  requireRole_(user, [ROLE.ADMIN]);
  const staffId = normalizeId_(body.staffId);
  if (!staffId) throw apiError_('VALIDATION', 'Staff ID is required.');
  const callerId = normalizeId_(user.staffId);

  return withLock_(function () {
    const sheet = getSheet_(SHEETS.STAFF.name);
    const rows = sheetObjects_(sheet);
    const target = rows.filter(function (r) { return normalizeId_(r.StaffID) === staffId; })[0];
    if (!target) throw apiError_('NOT_FOUND', 'Staff member not found. Refresh and try again.');

    const oldRole = canonicalRole_(target.Role) || ROLE.STAFF;
    const oldActive = isTrue_(target.Active);
    const name = body.name === undefined ? text_(target.Name) : text_(body.name);
    if (name.length < 2 || name.length > 80) {
      throw apiError_('VALIDATION', 'Name must be 2 to 80 characters.');
    }
    const role = body.role === undefined ? oldRole : canonicalRole_(body.role);
    if (!role) throw apiError_('VALIDATION', 'Role must be Staff, Manager or Admin.');
    const active = body.active === undefined ? oldActive : parseBool_(body.active, oldActive);
    const existingBalances = {
      annual: target.AnnualBalance,
      medical: target.MedicalBalance,
      emergency: target.EmergencyBalance,
      unpaid: target.UnpaidBalance
    };
    const balances = validateBalances_(body.balances, existingBalances);

    let newPin = '';
    if (body.pin !== undefined && body.pin !== null && String(body.pin) !== '') {
      newPin = String(body.pin);
      const pinProblem = validatePin_(newPin);
      if (pinProblem) throw apiError_('VALIDATION', pinProblem);
    }

    if (staffId === callerId && (!active || role !== ROLE.ADMIN)) {
      throw apiError_('SELF_LOCKOUT', 'You cannot disable your own account or remove your own Admin role.');
    }
    const removesActiveAdmin = oldActive && oldRole === ROLE.ADMIN && (!active || role !== ROLE.ADMIN);
    if (removesActiveAdmin) {
      const otherActiveAdmins = rows.filter(function (r) {
        return normalizeId_(r.StaffID) !== staffId && isTrue_(r.Active) && canonicalRole_(r.Role) === ROLE.ADMIN;
      }).length;
      if (otherActiveAdmins === 0) {
        throw apiError_('LAST_ADMIN', 'At least one active Admin must remain.');
      }
    }

    const nowIso = new Date().toISOString();
    const updated = Object.assign({}, target, {
      Name: name,
      Role: role,
      Active: active,
      AnnualBalance: balances.annual,
      MedicalBalance: balances.medical,
      EmergencyBalance: balances.emergency,
      UnpaidBalance: balances.unpaid,
      UpdatedAt: nowIso
    });
    if (newPin) {
      const salt = newSalt_();
      updated.PinSalt = salt;
      updated.PinHash = hashPin_(newPin, salt);
    }
    delete updated._row;
    updateObject_(sheet, target._row, updated, SHEETS.STAFF.headers);

    // Disabling always ends sessions. A PIN reset ends every session for that
    // staff member, except the caller's current session when an Admin resets
    // their own PIN (so the Staff Management screen is not logged out mid-edit).
    if (!active) {
      deleteSessionsForStaff_(staffId, '');
    } else if (newPin) {
      deleteSessionsForStaff_(staffId, staffId === callerId ? body.token : '');
    }
    return { staff: publicStaff_(updated) };
  });
}
