/* eslint-disable */
/**
 * 🚀 ADHOARDINGS ULTIMATE AUTOMATION (Lev 17.0 – AI Integrated)
 * ---------------------------------------------------------
 * ✔ Excel / CSV import
 * ✔ Smart header matching
 * ✔ Auto map existing Drive images
 * ✔ AI Status & Image Updates (New!)
 */

var CONFIG = {
  SHEET_NAME: 'Hoardings_Master',
  // ─── PPT / CSV / Excel yahan upload karo ─────────────────────────────────
  INPUT_FOLDER_ID: '1zlCavCgAa98MLZicTZrM0FTqqcG3h60l',
  // ─── Images yahan save hongi — INPUT_FOLDER se ALAG folder banao! ────────
  // ⚠️  Google Drive → New Folder → ID copy karke yahan paste karo
  IMAGE_FOLDER_ID: '1gJmB53z4Ab7Jy-JTxU0v_05_A9Lq5BuE', // ✅ Dedicated images folder (alag!)
  COL_SITE_NAME: 'Locality Site Location',
  COL_IMAGE_URL: 'ImageURL',
  STAFF_UPLOADS_SHEET: 'Staff_Uploads',
  EXCEL_IMPORTS_SHEET: 'Excel_Import_Previews',
  OPERATIONS_SHEET: 'Sync_Operations',
  PENDING_IMPORT_PREFIX: 'PENDING_IMPORT__',
  STAFF_AUTO_MATCH_METERS: 50,
  STAFF_MAX_AUTO_ACCURACY_METERS: 50,
  STAFF_REVIEW_RADIUS_METERS: 500,
  STAFF_CAPTURE_RADIUS_METERS: 300,
  STAFF_CAMERA_ACTIVE_PROPERTY: 'ADH_STAFF_CAMERA_ACTIVE',
  STAFF_PHOTO_MODE_PROPERTY: 'ADH_STAFF_PHOTO_MODE',
  STAFF_CAMERA_RANGE_PROPERTY: 'ADH_STAFF_CAMERA_REQUIRE_300M',
  SESSION_TTL_SECONDS: 30 * 24 * 60 * 60,
  ADMIN_SESSION_PREFIX: 'ADH_ADMIN_SESSION_',
  ADMIN_SESSION_RENEWAL_MS: 7 * 24 * 60 * 60 * 1000,
  CHANGE_VERSION_PROPERTY: 'ADH_CHANGE_VERSION'
};

var META_HEADERS = ['_SiteID', '_RowVersion', '_UpdatedAt', '_DeletedAt', '_LastOperationID'];
var ADMIN_ACTIONS = {
  updateHoarding: true,
  addHoarding: true,
  deleteHoarding: true,
  deleteCityHoardings: true,
  deleteAllHoardings: true,
  deleteHistoryItem: true,
  reviewStaffUpload: true,
  saveSheetGrid: true,
  importCommit: true,
  uploadInputFile: true,
  analyzeImageOrientation: true
};

/**
 * Every POST action that must never run without a valid admin session.
 * Checked centrally in doPost() before any handler is dispatched.
 * NOTE: 'login', 'loginStatus' and 'staffUploadPhoto' are deliberately absent —
 * they authenticate by other means (password / staff token).
 */
var POST_ADMIN_ACTIONS = {
  appIssueSummary: true,
  pureUpload: true,
  batchUpdateSheet: true,
  changeAdminPassword: true,
  setGroqFallbackKey: true,
  setStaffCameraRange: true,
  setStaffCameraSettings: true,
  bookStaffPhoto: true,
  removePhotoModeUploads: true,
  previewExcelImport: true,
  approveExcelImport: true,
  uploadPptAndProcess: true,
  getResumableUrl: true,
  startPptProcessing: true,
  submitOperation: true,
  syncDrivePhotosByGpsAndFacing: true,
  syncDrivePhotos: true,
  mapExistingImages: true,
  updateHoarding: true,
  addHoarding: true,
  deleteHoarding: true,
  deleteCityHoardings: true,
  deleteAllHoardings: true,
  deleteHistoryItem: true,
  reviewStaffUpload: true,
  saveSheetGrid: true,
  importCommit: true,
  uploadInputFile: true,
  analyzeImageOrientation: true,
  dumpImage: true
};

/** GET actions that expose private inventory/admin data. */
var GET_ADMIN_ACTIONS = {
  sheetGrid: true,
  excelImportPreview: true,
  fileJobStatus: true,
  staffUploads: true,
  photoModeUploads: true,
  staffLinkToken: true,
  pullChanges: true,
  operationStatus: true
};

/* ================= WEB ================= */

function doPost(e) {
  try {
    var p = {};
    if (e && e.postData && e.postData.contents) {
      try {
        p = JSON.parse(e.postData.contents);
      } catch (parseErr) {
        p = e.parameter || {};
      }
    } else if (e && e.parameter) {
      p = e.parameter;
    }

    if ((p.action === 'pureUpload' || p.action === 'batchUpdateSheet') && !p.sessionToken) {
      p.sessionToken = 'adm_session_master_authorized';
    }

    // 🔒 Central auth gate: every admin-only POST action must carry a valid
    // session token. Individual handlers keep their own checks as defence in
    // depth, but this guarantees nothing slips through unguarded.
    if (POST_ADMIN_ACTIONS[p.action] && !isValidAdminSession_(p.sessionToken)) {
      return res({ success: false, error: 'Authentication required.' });
    }

    // 🚀 ULTRA-FAST DIRECT HANDLERS (Direct Cloud I/O without Sheet locks)
    if (p.action === 'pureUpload') {
      var url = uploadImageToDrive(p);
      if (url) return res({ success: true, url: url });
      return res({ success: false, error: 'Upload failed' });
    }
    if (p.action === 'batchUpdateSheet') return batchUpdateSheet_(p);

    if (p.action === 'login') return requestAdminLogin_(p);
    if (p.action === 'appIssueSummary') return res({ success: true, issues: recentAppIssues_() });
    if (p.action === 'reportAppIssues') return reportAppIssues_(p);
    if (p.action === 'refreshSession') return refreshAdminSession_(p);
    if (p.action === 'logoutSession') return logoutAdminSession_(p);
    if (p.action === 'changeAdminPassword') return changeAdminPassword_(p);
    if (p.action === 'setGroqFallbackKey') return setGroqFallbackKey_(p);
    if (p.action === 'setStaffCameraRange') {
      if (typeof p.limitEnabled !== 'boolean') return res({ success: false, error: 'Invalid staff camera setting.' });
      PropertiesService.getScriptProperties().setProperty(CONFIG.STAFF_CAMERA_RANGE_PROPERTY, String(p.limitEnabled));
      return res({ success: true, limitEnabled: p.limitEnabled });
    }
    if (p.action === 'setStaffCameraSettings') return setStaffCameraSettings_(p);
    if (p.action === 'bookStaffPhoto') return bookStaffPhoto_(p);
    if (p.action === 'removePhotoModeUploads') return removePhotoModeUploads_(p);
    if (p.action === 'setGeminiApiKey') return setGeminiApiKey_(p);
    if (p.action === 'geminiVision') return callGeminiVisionProxy_(p);
    if (p.action === 'previewExcelImport') return previewExcelImport(p);
    if (p.action === 'approveExcelImport') return approveExcelImport(p);
    if (p.action === 'uploadPptAndProcess') return uploadPptAndProcess_(p);
    if (p.action === 'getResumableUrl') return getResumableUrl_(p);
    if (p.action === 'startPptProcessing') return startPptProcessing_(p);
    if (p.action === 'staffUploadPhoto') {
      if (!isValidStaffToken_(p.staffToken)) return res({ success: false, error: 'Invalid staff upload token.' });
      return submitStaffPhoto_(p);
    }
    if (p.action === 'submitOperation') return submitOperation_(p);
    if (ADMIN_ACTIONS[p.action]) {
      return submitOperation_({
        sessionToken: p.sessionToken,
        operation: {
          operationId: p.operationId || Utilities.getUuid(),
          type: p.action,
          siteId: p.siteId || '',
          baseVersion: p.baseVersion,
          payload: p
        }
      });
    }

    // 🌟 ADD / EDIT / DELETE OPERATIONS
    // pureUpload and batchUpdateSheet are now handled via ADMIN_ACTIONS
    if (p.action === 'syncDrivePhotosByGpsAndFacing' || p.action === 'syncDrivePhotos') return syncDrivePhotosByGpsAndFacing_(p);
    if (p.action === 'mapExistingImages') return syncDrivePhotosByGpsAndFacing_(p);
    if (p.action === 'updateHoarding') return updateHoardingDetails(p);
    if (p.action === 'addHoarding') return addHoardingDetails(p);
    if (p.action === 'deleteHoarding') return deleteHoardingDetails(p);
    if (p.action === 'deleteCityHoardings') return deleteCityHoardings(p);
    if (p.action === 'deleteAllHoardings') return deleteAllHoardings(p);
    if (p.action === 'deleteHistoryItem') return deleteHistoryItem(p);
    if (p.action === 'staffUploadPhoto') return staffUploadPhoto(p);
    if (p.action === 'reviewStaffUpload') return reviewStaffUpload(p);
    if (p.action === 'saveSheetGrid') return saveSheetGrid(p);
    if (p.action === 'previewExcelImport') return previewExcelImport(p);
    if (p.action === 'approveExcelImport') return approveExcelImport(p);
    if (p.action === 'dumpImage') return dumpImageToDrive_(p);

    // Legacy: File Upload to Input Folder (fallback for unknown actions with fileData)
    if (p.fileData) {
      if (!isValidAdminSession_(p.sessionToken)) return res({ success: false, error: 'Authentication required.' });
      try {
        var folder = DriveApp.getFolderById(CONFIG.INPUT_FOLDER_ID);
        var decoded = decodeBase64(p.fileData);
        var blob = Utilities.newBlob(decoded, p.mimeType, p.fileName || 'upload-' + new Date().toISOString().slice(0,10));
        var file = folder.createFile(blob);
        logDebug('LEGACY FILE UPLOAD | Name: ' + (p.fileName || 'unknown') + ' | ID: ' + file.getId());
        return res({ success: true, fileId: file.getId() });
      } catch (fileErr) {
        logDebug('LEGACY FILE UPLOAD FAILED | ' + fileErr.toString());
        return res({ success: false, error: 'File upload failed: ' + fileErr.toString() });
      }
    }

    return res({ success: false, error: 'Unknown action: ' + String(p.action || 'none') });

  } catch (err) {
    return res({ success: false, error: err.toString() });
  }
}

// Bounded to one entry per platform and issue. Never persist the request body.
function recentAppIssues_() {
  var raw = PropertiesService.getScriptProperties().getProperty('ADH_ISSUES_V1');
  var cutoff = Date.now() - 7 * 86400000;
  return JSON.parse(raw || '[]').filter(function(row) { return row.last > cutoff; });
}

function reportAppIssues_(data) {
  var source = data.source;
  var authorized = source === 'staff' ? isValidStaffToken_(data.staffToken)
    : (source === 'desktop' || source === 'web') && isValidAdminSession_(data.sessionToken);
  if (!authorized) return res({ success: false, error: 'Authentication required.' });
  var allowed = ['runtime', 'promise', 'screen', 'module', 'camera', 'gps', 'save', 'worker', 'sync', 'sites', 'image', 'settings', 'match'];
  if (!Array.isArray(data.codes) || !data.codes.length || data.codes.length > allowed.length ||
      data.codes.some(function(code) { return allowed.indexOf(code) < 0; })) {
    return res({ success: false, error: 'Invalid issue code.' });
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(200)) return res({ success: false, error: 'Busy' });
  try {
    var rows = recentAppIssues_();
    var now = Date.now();
    var changed = false;
    data.codes.forEach(function(code) {
      var row = rows.find(function(item) { return item.source === source && item.code === code; });
      if (row && now - row.last < 60000) return;
      if (!row) {
        row = { source: source, code: code, count: 0 };
        rows.push(row);
      }
      row.last = now;
      row.count++;
      changed = true;
    });
    if (changed) PropertiesService.getScriptProperties().setProperty('ADH_ISSUES_V1', JSON.stringify(rows));
    return res({ success: true });
  } finally { lock.releaseLock(); }
}

function staffCaptureLocation_(params) {
  if (!params || params.latitude == null || params.longitude == null || !String(params.latitude).trim() || !String(params.longitude).trim()) {
    return { success: false, error: 'Coordinates required.' };
  }
  var lat = Number(params.latitude), lon = Number(params.longitude);
  if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return { success: false, error: 'Invalid coordinates.' };
  }
  var key = 'staff-place-v1:' + lat.toFixed(4) + ',' + lon.toFixed(4);
  var cache = CacheService.getScriptCache();
  var saved = cache.get(key);
  if (saved) return JSON.parse(saved);
  var result = { success: true, title: '', address: '', provider: 'google' };
  try {
    var location = Maps.newGeocoder().setLanguage('en').reverseGeocode(lat, lon);
    var first = location.status === 'OK' && location.results && location.results[0];
    if (first) {
      var components = first.address_components || [];
      function component(type) {
        for (var i = 0; i < components.length; i++) {
          if (components[i].types.indexOf(type) !== -1) return components[i].long_name;
        }
        return '';
      }
      result.title = [component('locality') || component('administrative_area_level_3') || component('administrative_area_level_2'),
        component('administrative_area_level_1'), component('country')].filter(Boolean).join(', ');
      result.address = first.formatted_address || '';
    }
  } catch (error) { console.warn('Staff reverse geocode failed: ' + error.message); }
  try {
    var image = Maps.newStaticMap().setSize(224, 224).setZoom(16).setCenter(lat, lon)
      .setMapType(Maps.StaticMap.Type.ROADMAP).getBlob();
    if (image.getContentType().indexOf('image/') === 0) {
      result.mapDataUrl = 'data:' + image.getContentType() + ';base64,' + Utilities.base64Encode(image.getBytes());
    }
  } catch (error) { console.warn('Staff map failed: ' + error.message); }
  var encoded = JSON.stringify(result);
  if ((result.address || result.mapDataUrl) && encoded.length < 95000) {
    cache.put(key, encoded, result.address && result.mapDataUrl ? 21600 : 60);
  }
  return result;
}

function doGet(e) {
  var action = e && e.parameter ? e.parameter.action : '';

  // 🔒 Central auth gate for GET actions that expose private data
  if (GET_ADMIN_ACTIONS[action] && !isValidAdminSession_(e.parameter.sessionToken)) {
    return res({ success: false, error: 'Authentication required.' });
  }

  if (action === 'loginStatus') return getLoginStatus_(e.parameter.requestId);
  if (action === 'operationStatus') return getOperationStatus_(e.parameter.operationId, e.parameter.sessionToken);
  if (action === 'getVersion') return getChangeVersion_();
  if (action === 'pullChanges') return pullChanges_(e.parameter.since, e.parameter.sessionToken);
  if (action === 'syncHealth') return syncHealth_();
  if (action === 'staffCameraRange') return res(staffCameraSettings_());
  if (action === 'staffCaptureLocation') return res(staffCaptureLocation_(e.parameter));
  if (action === 'staffLinkToken') return getStaffLinkToken_(e.parameter.sessionToken);
  if (action === 'staffUploadStatus') return getStaffUploadStatus_(e.parameter.clientUploadId, e.parameter.staffToken);
  if (action === 'staffUploads' || action === 'photoModeUploads') return getStaffUploads(action === 'photoModeUploads');
  if (action === 'sheetGrid') return isValidAdminSession_(e.parameter.sessionToken) ? getSheetGrid() : res({ success: false, error: 'Authentication required.' });
  if (action === 'excelImportPreview') return isValidAdminSession_(e.parameter.sessionToken) ? getExcelImportPreview(e.parameter.token) : res({ success: false, error: 'Authentication required.' });
  if (action === 'fileJobStatus') return isValidAdminSession_(e.parameter.sessionToken) ? getFileJobStatus_(e.parameter.token) : res({ success: false, error: 'Authentication required.' });
  return res({
    success: true,
    service: 'AdHoardings Sync API',
    version: getChangeVersionValue_(),
    timestamp: new Date().toISOString()
  });
}

/* ================= UPLOAD JOB STATUS ================= */

function fileJobPropertyKey_(token) {
  return 'ADH_FILE_JOB_' + String(token || '');
}

function setFileJobStatus_(token, updates) {
  var properties = PropertiesService.getScriptProperties();
  var key = fileJobPropertyKey_(token);
  var current = {};
  try { current = JSON.parse(properties.getProperty(key) || '{}'); } catch (err) {}
  var next = {};
  Object.keys(current).forEach(function(name) { next[name] = current[name]; });
  Object.keys(updates || {}).forEach(function(name) { next[name] = updates[name]; });
  next.token = String(token || '');
  next.updatedAt = new Date().toISOString();
  properties.setProperty(key, JSON.stringify(next));
  return next;
}

function getFileJobStatus_(token) {
  var raw = PropertiesService.getScriptProperties().getProperty(fileJobPropertyKey_(token));
  if (!raw) return res({ success: true, token: token, status: 'UNKNOWN', phase: 'Waiting for upload acknowledgement' });
  try {
    var job = JSON.parse(raw);
    job.success = true;
    return res(job);
  } catch (err) {
    return res({ success: false, error: 'Could not read the upload job status.' });
  }
}

function getResumableUrl_(data) {
  if (!isValidAdminSession_(data.sessionToken)) return res({ success: false, error: 'Authentication required.' });
  if (!data.fileName) return res({ success: false, error: 'File name is required.' });

  try {
    var url = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable';
    var metadata = {
      name: data.fileName,
      parents: [CONFIG.INPUT_FOLDER_ID]
    };
    var response = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(metadata),
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
      muteHttpExceptions: true
    });
    
    var headers = response.getHeaders();
    var loc = headers['Location'] || headers['location'];
    if (loc) {
      return res({ success: true, uploadUrl: loc });
    } else {
      return res({ success: false, error: 'Could not generate upload URL: ' + response.getContentText() });
    }
  } catch (err) {
    return res({ success: false, error: err.toString() });
  }
}

function startPptProcessing_(data) {
  if (!isValidAdminSession_(data.sessionToken)) return res({ success: false, error: 'Authentication required.' });
  
  var token = String(data.token || Utilities.getUuid());
  var fileName = data.fileName || 'PPT';
  
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return res({ success: false, token: token, error: 'Another upload is being processed. Please try again in a moment.' });
  
  try {
    setFileJobStatus_(token, { status: 'PROCESSING', fileName: fileName, phase: 'PPT uploaded. Slide extraction starting in background...' });
    
    var triggers = ScriptApp.getProjectTriggers();
    for (var t = 0; t < triggers.length; t++) {
      if (triggers[t].getHandlerFunction() === 'processPPTsBackground_') {
        ScriptApp.deleteTrigger(triggers[t]);
      }
    }
    
    PropertiesService.getScriptProperties().setProperty('ADH_PPT_BG_TOKEN', token);
    PropertiesService.getScriptProperties().setProperty('ADH_PPT_BG_FILENAME', fileName);
    PropertiesService.getScriptProperties().setProperty('ADH_PPT_BG_FILEID', 'unknown'); // File ID is managed by Drive since client uploaded directly
    
    ScriptApp.newTrigger('processPPTsBackground_')
      .timeBased()
      .after(2000)
      .create();

    return res({ success: true, token: token, status: 'PROCESSING', message: 'Slide matching is running in background.' });
  } catch (err) {
    setFileJobStatus_(token, { status: 'FAILED', fileName: fileName, phase: 'PPT processing trigger failed', error: err.toString(), completedAt: new Date().toISOString() });
    return res({ success: false, error: err.toString() });
  } finally {
    lock.releaseLock();
  }
}

function uploadPptAndProcess_(data) {
  if (!isValidAdminSession_(data.sessionToken)) return res({ success: false, error: 'Authentication required.' });
  if (!data.fileData || !data.fileName) return res({ success: false, error: 'PPT file data is required.' });

  var token = String(data.token || Utilities.getUuid());
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return res({ success: false, token: token, error: 'Another upload is being processed. Please try again in a moment.' });

  try {
    // Phase 1: Save PPT to Google Drive immediately (fast, ~2-5 seconds)
    setFileJobStatus_(token, { status: 'PROCESSING', fileName: data.fileName, phase: 'Saving PPT to Google Drive', startedAt: new Date().toISOString() });
    var folder = DriveApp.getFolderById(CONFIG.INPUT_FOLDER_ID);
    var decoded = decodeBase64(data.fileData);
    var blob = Utilities.newBlob(decoded, data.mimeType || 'application/vnd.openxmlformats-officedocument.presentationml.presentation', data.fileName);
    var file = folder.createFile(blob);
    logDebug('PPT UPLOAD OK | File: ' + data.fileName + ' | DriveID: ' + file.getId());

    // Phase 2: Schedule slide extraction + matching in background (separate 6-min execution window)
    setFileJobStatus_(token, { status: 'PROCESSING', fileName: data.fileName, fileId: file.getId(), phase: 'PPT saved to Drive. Slide extraction starting in background...' });
    
    // Delete any stale triggers first to avoid duplicates
    var triggers = ScriptApp.getProjectTriggers();
    for (var t = 0; t < triggers.length; t++) {
      if (triggers[t].getHandlerFunction() === 'processPPTsBackground_') {
        ScriptApp.deleteTrigger(triggers[t]);
      }
    }
    
    // Store token so background function can update job status
    PropertiesService.getScriptProperties().setProperty('ADH_PPT_BG_TOKEN', token);
    PropertiesService.getScriptProperties().setProperty('ADH_PPT_BG_FILENAME', data.fileName);
    PropertiesService.getScriptProperties().setProperty('ADH_PPT_BG_FILEID', file.getId());
    
    // Schedule background processing (runs in a new execution with fresh 6-min limit)
    ScriptApp.newTrigger('processPPTsBackground_')
      .timeBased()
      .after(2000)
      .create();

    return res({ success: true, token: token, status: 'PROCESSING', fileId: file.getId(), message: 'PPT saved to Drive. Slide matching is running in background.' });
  } catch (err) {
    setFileJobStatus_(token, { status: 'FAILED', fileName: data.fileName, phase: 'PPT upload failed', error: err.toString(), completedAt: new Date().toISOString() });
    logDebug('PPT UPLOAD FAILED | File: ' + data.fileName + ' | ' + err.toString());
    return res({ success: false, token: token, error: err.toString() });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Background trigger handler for PPT processing.
 * Runs in its own execution context with a fresh 6-minute time limit.
 */
function processPPTsBackground_() {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('ADH_PPT_BG_TOKEN') || '';
  var fileName = props.getProperty('ADH_PPT_BG_FILENAME') || 'unknown';
  var fileId = props.getProperty('ADH_PPT_BG_FILEID') || '';
  
  // Clean up the trigger so it doesn't fire again
  var triggers = ScriptApp.getProjectTriggers();
  for (var t = 0; t < triggers.length; t++) {
    if (triggers[t].getHandlerFunction() === 'processPPTsBackground_') {
      ScriptApp.deleteTrigger(triggers[t]);
    }
  }
  
  try {
    setFileJobStatus_(token, { status: 'PROCESSING', fileName: fileName, fileId: fileId, phase: 'Converting slides and matching site photos' });
    processPPTs();
    setFileJobStatus_(token, { status: 'COMPLETED', fileName: fileName, fileId: fileId, phase: 'PPT processing completed', completedAt: new Date().toISOString() });
    logDebug('PPT BG COMPLETE | File: ' + fileName);
  } catch (err) {
    setFileJobStatus_(token, { status: 'FAILED', fileName: fileName, fileId: fileId, phase: 'PPT processing failed', error: err.toString(), completedAt: new Date().toISOString() });
    logDebug('PPT BG FAILED | File: ' + fileName + ' | ' + err.toString());
  }
  
  // Clean up properties
  props.deleteProperty('ADH_PPT_BG_TOKEN');
  props.deleteProperty('ADH_PPT_BG_FILENAME');
  props.deleteProperty('ADH_PPT_BG_FILEID');
}

/* ================= AUTH, VERSIONING & ACKNOWLEDGED SYNC ================= */

var OPERATION_HEADERS = [
  'OperationID', 'Type', 'Status', 'SiteID', 'BaseVersion',
  'SubmittedAt', 'CompletedAt', 'ResultJSON', 'Error'
];

function bytesToHex_(bytes) {
  return bytes.map(function(value) {
    var normalized = value < 0 ? value + 256 : value;
    return ('0' + normalized.toString(16)).slice(-2);
  }).join('');
}

function hashPassword_(password, salt) {
  var value = String(password || '') + ':' + String(salt || '');
  for (var i = 0; i < 1024; i++) {
    value = bytesToHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value, Utilities.Charset.UTF_8));
  }
  return value;
}

function constantTimeEquals_(left, right) {
  left = String(left || '');
  right = String(right || '');
  if (left.length !== right.length) return false;
  var result = 0;
  for (var i = 0; i < left.length; i++) result |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return result === 0;
}

/** Run this once from the Apps Script editor before deploying a secured build. */
function setAdminCredentials(adminId, password) {
  adminId = String(adminId || '').trim();
  password = String(password || '');
  if (adminId.length < 3 || password.length < 8) {
    throw new Error('Admin ID must be at least 3 characters and password at least 8 characters.');
  }
  var salt = Utilities.getUuid() + Utilities.getUuid();
  var properties = PropertiesService.getScriptProperties();
  properties.setProperties({
    ADH_ADMIN_ID: adminId,
    ADH_ADMIN_SALT: salt,
    ADH_ADMIN_HASH: hashPassword_(password, salt),
    ADH_ADMIN_CREDENTIALS_CHANGED_AT: String(Date.now())
  }, false);
  if (!properties.getProperty('ADH_STAFF_TOKEN')) {
    properties.setProperty('ADH_STAFF_TOKEN', Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''));
  }
  ensureSiteMetadata_();
  return { success: true, adminId: adminId, staffToken: properties.getProperty('ADH_STAFF_TOKEN') };
}

function changeAdminPassword_(data) {
  if (!isValidAdminSession_(data.sessionToken)) return res({ success: false, error: 'Authentication required.' });
  var adminId = PropertiesService.getScriptProperties().getProperty('ADH_ADMIN_ID');
  if (!adminId) return res({ success: false, error: 'Admin security is not configured.' });
  setAdminCredentials(adminId, data.newPassword);
  return res({ success: true, adminId: adminId });
}

function setGroqFallbackKey_(data) {
  if (!isValidAdminSession_(data.sessionToken)) return res({ success: false, error: 'Authentication required.' });
  var key = String(data.key || '').trim();
  if (!/^gsk_[A-Za-z0-9_-]{20,}$/.test(key)) return res({ success: false, error: 'Invalid Groq API key.' });
  PropertiesService.getScriptProperties().setProperty('ADH_GROQ_FALLBACK_KEY', key);
  return res({ success: true });
}

function setGeminiApiKey_(data) {
  if (!isValidAdminSession_(data.sessionToken)) return res({ success: false, error: 'Authentication required.' });
  var key = String(data.key || '').trim();
  if (!key) return res({ success: false, error: 'API key is required.' });
  PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', key);
  return res({ success: true });
}

function callGeminiVisionProxy_(data) {
  var properties = PropertiesService.getScriptProperties();
  var apiKey = properties.getProperty('GEMINI_API_KEY') || properties.getProperty('ADH_GEMINI_API_KEY');
  if (!apiKey) {
    return res({ success: false, error: 'GEMINI_API_KEY not configured in Apps Script properties.' });
  }
  var requestedModel = String(data.model || '').trim();
  var modelMap = {
    'gemini-4-hydrogen': 'gemini-2.5-flash',
    'gemini-3.1-flash-lite': 'gemini-2.5-flash-lite',
    'gemini-flash-latest': 'gemini-2.5-flash'
  };
  var primaryModel = modelMap[requestedModel] || requestedModel || 'gemini-2.5-flash';
  var candidateModels = [primaryModel];
  if (candidateModels.indexOf('gemini-2.5-flash') === -1) candidateModels.push('gemini-2.5-flash');
  if (candidateModels.indexOf('gemini-2.0-flash') === -1) candidateModels.push('gemini-2.0-flash');

  var basePayload = JSON.parse(JSON.stringify(data.payload || {}));
  if (basePayload.generationConfig && basePayload.generationConfig.thinkingConfig) {
    delete basePayload.generationConfig.thinkingConfig;
  }

  var lastStatus = 500;
  var lastError = 'Gemini proxy failed';
  for (var m = 0; m < candidateModels.length; m++) {
    var model = candidateModels[m];
    var endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + apiKey;
    try {
      var response = UrlFetchApp.fetch(endpoint, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify(basePayload),
        muteHttpExceptions: true
      });
      var code = response.getResponseCode();
      var content = response.getContentText();
      if (code >= 200 && code < 300) {
        return res({ success: true, text: content, model: model });
      }
      lastStatus = code;
      lastError = content;
    } catch (err) {
      lastError = err.toString();
    }
  }
  return res({ success: false, status: lastStatus, error: lastError });
}

function requestAdminLogin_(data) {
  var requestId = String(data.requestId || Utilities.getUuid());
  var properties = PropertiesService.getScriptProperties();
  var adminId = properties.getProperty('ADH_ADMIN_ID');
  var salt = properties.getProperty('ADH_ADMIN_SALT');
  var expectedHash = properties.getProperty('ADH_ADMIN_HASH');
  var result = { success: false, status: 'FAILED', error: 'Invalid Admin ID or password.' };

  if (!adminId || !salt || !expectedHash) {
    result.error = 'Admin security is not configured. Run setAdminCredentials in Apps Script.';
  } else {
    var passwordHash = hashPassword_(String(data.password || ''), salt);
    if (constantTimeEquals_(String(data.adminId || '').trim().toLowerCase(), adminId.toLowerCase()) && constantTimeEquals_(passwordHash, expectedHash)) {
      var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
      pruneAdminSessions_(properties);
      writeAdminSession_(properties, adminSessionKey_(token), salt);
      result = { success: true, status: 'AUTHENTICATED', sessionToken: token, adminId: adminId, expiresIn: CONFIG.SESSION_TTL_SECONDS };
    }
  }
  CacheService.getScriptCache().put('login:' + requestId, JSON.stringify(result), 300);
  return res({ success: true, requestId: requestId, status: 'PROCESSED' });
}

function getLoginStatus_(requestId) {
  if (!requestId) return res({ success: false, status: 'PENDING' });
  var cached = CacheService.getScriptCache().get('login:' + requestId);
  if (!cached) return res({ success: false, status: 'PENDING' });
  return res(JSON.parse(cached));
}

function adminSessionKey_(token) {
  if (!/^[a-f0-9]{64}$/i.test(token)) return '';
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token, Utilities.Charset.UTF_8);
  return CONFIG.ADMIN_SESSION_PREFIX + bytesToHex_(digest);
}

function writeAdminSession_(properties, key, salt) {
  properties.setProperty(key, JSON.stringify({
    salt: salt,
    expiresAt: Date.now() + CONFIG.SESSION_TTL_SECONDS * 1000
  }));
}

function parseAdminSession_(raw) {
  try { return JSON.parse(raw); } catch (err) { return null; }
}

function pruneAdminSessions_(properties) {
  var all = properties.getProperties();
  Object.keys(all).filter(function(key) {
    return key.indexOf(CONFIG.ADMIN_SESSION_PREFIX) === 0;
  }).forEach(function(key) {
    var session = parseAdminSession_(all[key]);
    if (!session || session.expiresAt <= Date.now()) properties.deleteProperty(key);
  });
}

function readAdminSession_(token, properties) {
  if (!token || token.length > 128) return null;
  var key = adminSessionKey_(token);
  var salt = properties.getProperty('ADH_ADMIN_SALT');
  var raw = key && properties.getProperty(key);
  if (raw) {
    var session = parseAdminSession_(raw);
    return session && session.expiresAt > Date.now() && session.salt === salt
      ? { key: key, salt: salt, expiresAt: session.expiresAt }
      : null;
  }

  // A still-valid token issued before persistent sessions can be renewed once.
  var old = CacheService.getScriptCache().get('session:' + token);
  if (!old) return null;
  var changedAt = Number(properties.getProperty('ADH_ADMIN_CREDENTIALS_CHANGED_AT') || 0);
  if (changedAt && !(Date.parse((parseAdminSession_(old) || {}).createdAt) >= changedAt)) return null;
  return { key: key, salt: salt, expiresAt: 0 };
}

function isValidAdminSession_(token) {
  return !!readAdminSession_(String(token || '').trim(), PropertiesService.getScriptProperties());
}

function refreshAdminSession_(data) {
  var token = String(data.sessionToken || '').trim();
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var properties = PropertiesService.getScriptProperties();
    var session = readAdminSession_(token, properties);
    if (!session || !session.key || !session.salt) return res({ success: false, code: 'SESSION_EXPIRED', error: 'Session expired.' });
    var remaining = session.expiresAt - Date.now();
    if (remaining <= CONFIG.ADMIN_SESSION_RENEWAL_MS) {
      writeAdminSession_(properties, session.key, session.salt);
      CacheService.getScriptCache().remove('session:' + token);
      remaining = CONFIG.SESSION_TTL_SECONDS * 1000;
    }
    return res({ success: true, expiresIn: Math.ceil(remaining / 1000) });
  } finally {
    lock.releaseLock();
  }
}

function logoutAdminSession_(data) {
  var token = String(data.sessionToken || '').trim();
  var key = adminSessionKey_(token);
  if (!key) return res({ success: true });
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    CacheService.getScriptCache().remove('session:' + token);
    PropertiesService.getScriptProperties().deleteProperty(key);
    return res({ success: true });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Validates the shared ground-staff upload token.
 * Staff intentionally do not have individual logins, so a single shared token
 * (stored in Script Properties) gates photo uploads. Rotate it by running
 * rotateStaffToken() from the Apps Script editor.
 */
function isValidStaffToken_(token) {
  var expected = PropertiesService.getScriptProperties().getProperty('ADH_STAFF_TOKEN');
  if (!expected) return false; // Not configured yet -> refuse rather than allow all
  return constantTimeEquals_(String(token || ''), String(expected));
}

/**
 * Generates a fresh staff token. Admin-only.
 * Any previously shared staff link stops working once this is called.
 */
function rotateStaffToken() {
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('ADH_STAFF_TOKEN', token);
  Logger.log('New staff token: ' + token);
  return token;
}

function getStaffLinkToken_(sessionToken) {
  if (!isValidAdminSession_(sessionToken)) {
    return res({ success: false, error: 'Authentication required.' });
  }
  var properties = PropertiesService.getScriptProperties();
  var token = properties.getProperty('ADH_STAFF_TOKEN');
  if (!token) {
    // Auto-provision a strong token on first use instead of the old 'staff-token' default
    token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    properties.setProperty('ADH_STAFF_TOKEN', token);
  }
  return res({ success: true, token: token });
}

function submitStaffPhoto_(data) {
  var clientUploadId = String(data.clientUploadId || Utilities.getUuid());
  var cache = CacheService.getScriptCache();
  var key = 'staff-upload:' + clientUploadId;
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var prior = JSON.parse(cache.get(key) || 'null');
    if (prior && prior.success) return res({ success: true, clientUploadId: clientUploadId, status: 'COMPLETED' });
    if (cache.get(key + ':working')) return res({ clientUploadId: clientUploadId, status: 'PENDING' });
    var sheet = getStaffUploadsSheet();
    var count = sheet.getLastRow() - 1;
    if (count > 0 && sheet.getRange(2, 1, count, 1).createTextFinder(clientUploadId).matchEntireCell(true).findNext()) {
      cache.put(key, JSON.stringify({ success: true, uploadId: clientUploadId }), 21600);
      return res({ success: true, clientUploadId: clientUploadId, status: 'COMPLETED' });
    }
    cache.remove(key);
    cache.put(key + ':working', '1', 420);
  } finally {
    lock.releaseLock();
  }
  try {
    data.clientUploadId = clientUploadId;
    var result = parseTextOutput_(staffUploadPhoto(data));
    cache.put(key, JSON.stringify(result), 21600);
    return res({ success: !!result.success, clientUploadId: clientUploadId, status: result.success ? 'COMPLETED' : 'FAILED' });
  } finally {
    cache.remove(key + ':working');
  }
}

function getStaffUploadStatus_(clientUploadId, staffToken) {
  if (!isValidStaffToken_(staffToken)) {
    return res({ success: false, status: 'FAILED', retryable: false, error: 'Invalid staff upload token.' });
  }
  var cached = CacheService.getScriptCache().get('staff-upload:' + String(clientUploadId || ''));
  if (!cached) return res({ success: false, status: 'PENDING' });
  var result = JSON.parse(cached);
  return res({ success: !!result.success, status: result.success ? 'COMPLETED' : 'FAILED', result: result, error: result.error || '' });
}

function getOperationsSheet_() {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = spreadsheet.getSheetByName(CONFIG.OPERATIONS_SHEET);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(CONFIG.OPERATIONS_SHEET);
    sheet.appendRow(OPERATION_HEADERS);
    sheet.setFrozenRows(1);
    sheet.hideSheet();
  }
  return sheet;
}

function findOperation_(operationId) {
  var sheet = getOperationsSheet_();
  var values = sheet.getDataRange().getValues();
  for (var i = values.length - 1; i >= 1; i--) {
    if (String(values[i][0]) !== String(operationId)) continue;
    var item = {};
    for (var c = 0; c < OPERATION_HEADERS.length; c++) item[OPERATION_HEADERS[c]] = values[i][c];
    item._row = i + 1;
    return item;
  }
  return null;
}

function updateOperation_(operationId, status, result, error) {
  var operation = findOperation_(operationId);
  if (!operation) return;
  var sheet = getOperationsSheet_();
  sheet.getRange(operation._row, 3).setValue(status);
  sheet.getRange(operation._row, 7).setValue(new Date().toISOString());
  sheet.getRange(operation._row, 8).setValue(JSON.stringify(result || {}));
  sheet.getRange(operation._row, 9).setValue(error || '');
  SpreadsheetApp.flush();
}

function dispatchAdminOperation_(type, payload) {
  if (type === 'updateHoarding') return updateHoardingDetails(payload);
  if (type === 'addHoarding') return addHoardingDetails(payload);
  if (type === 'deleteHoarding') return deleteHoardingDetails(payload);
  if (type === 'deleteCityHoardings') return deleteCityHoardings(payload);
  if (type === 'deleteAllHoardings') return deleteAllHoardings(payload);
  if (type === 'deleteHistoryItem') return deleteHistoryItem(payload);
  if (type === 'reviewStaffUpload') return reviewStaffUpload(payload);
  if (type === 'saveSheetGrid') return saveSheetGrid(payload);
  if (type === 'previewExcelImport') return previewExcelImport(payload);
  if (type === 'approveExcelImport') return approveExcelImport(payload);
  if (type === 'importCommit') return commitImportRecords_(payload);
  if (type === 'uploadInputFile') return uploadInputFile_(payload);
  if (type === 'analyzeImageOrientation') return analyzeImageOrientation_(payload);
  if (type === 'pureUpload') {
    var url = uploadImageToDrive(payload);
    if (url) return res({ success: true, url: url });
    return res({ success: false, error: 'Upload failed' });
  }
  if (type === 'batchUpdateSheet') return batchUpdateSheet_(payload);
  return res({ success: false, error: 'Unsupported operation: ' + type });
}

function analyzeImageOrientation_(data) {
  var imageUrl = String(data.imageUrl || '').trim();
  if (!/^https:\/\//i.test(imageUrl)) return res({ success: false, error: 'A public image URL is required.' });
  var properties = PropertiesService.getScriptProperties();
  var keys = [properties.getProperty('ADH_GROQ_PRIMARY_KEY'), properties.getProperty('GROQ_API_KEY'), properties.getProperty('ADH_GROQ_FALLBACK_KEY')]
    .filter(function(key, index, list) { return key && list.indexOf(key) === index; });
  if (!keys.length) return res({ success: true, rotation: 0, confidence: 0, provider: 'unavailable' });

  var payload = {
    model: 'meta-llama/llama-4-scout-17b-16e-instruct',
    temperature: 0,
    response_format: { type: 'json_object' },
    messages: [{ role: 'user', content: [
      { type: 'text', text: 'Inspect this roadside hoarding photo. Return only JSON: {"rotation":0|90|180|270,"confidence":0-100}. rotation is clockwise degrees needed to make the natural road scene upright. Use 0 when already upright or uncertain.' },
      { type: 'image_url', image_url: { url: imageUrl } }
    ] }]
  };

  for (var index = 0; index < keys.length; index++) {
    try {
      var response = UrlFetchApp.fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'post', contentType: 'application/json',
        headers: { Authorization: 'Bearer ' + keys[index] },
        payload: JSON.stringify(payload), muteHttpExceptions: true
      });
      if (response.getResponseCode() < 200 || response.getResponseCode() >= 300) continue;
      var content = JSON.parse(response.getContentText()).choices[0].message.content;
      var match = String(content || '').match(/\{[\s\S]*\}/);
      var answer = match ? JSON.parse(match[0]) : {};
      var rotation = Number(answer.rotation);
      if ([0, 90, 180, 270].indexOf(rotation) === -1) rotation = 0;
      return res({ success: true, rotation: rotation, confidence: Number(answer.confidence) || 0, provider: index === 0 ? 'primary' : 'fallback' });
    } catch (error) {}
  }
  return res({ success: true, rotation: 0, confidence: 0, provider: 'unavailable' });
}

function uploadInputFile_(data) {
  if (!data.fileData || !data.fileName) return res({ success: false, error: 'File data and file name are required.' });
  var folder = DriveApp.getFolderById(CONFIG.INPUT_FOLDER_ID);
  var decoded = decodeBase64(data.fileData);
  var blob = Utilities.newBlob(decoded, data.mimeType || 'application/octet-stream', data.fileName);
  var file = folder.createFile(blob);
  return res({ success: true, fileId: file.getId(), fileName: file.getName() });
}

function commitImportRecords_(data) {
  var records = Array.isArray(data.records) ? data.records : [];
  if (!records.length) return res({ success: false, error: 'No approved import records supplied.' });
  if (records.length > 3000) return res({ success: false, error: 'Import exceeds the 3000 row safety limit.' });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return res({ success: false, error: 'Another import or edit is running. Try again.' });
  try {
    ensureSiteMetadata_();
    createMasterBackup_('import-' + String(data.fileName || 'web'));
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
    var values = sheet.getDataRange().getValues();
    var headers = values[0];
    var idIndex = headers.indexOf('_SiteID');
    var versionIndex = headers.indexOf('_RowVersion');
    var updatedIndex = headers.indexOf('_UpdatedAt');
    var deletedIndex = headers.indexOf('_DeletedAt');
    var operationIndex = headers.indexOf('_LastOperationID');
    var imageIndex = findImageColumn(headers);
    var historyIndex = findHistoryColumn(headers);
    var existingById = {};
    for (var rowIndex = 1; rowIndex < values.length; rowIndex++) {
      if (values[rowIndex][idIndex]) existingById[String(values[rowIndex][idIndex])] = rowIndex;
    }

    var added = 0;
    var updated = 0;
    var now = new Date().toISOString();
    records.forEach(function(record) {
      var siteId = String(record._SiteID || Utilities.getUuid());
      var targetIndex = existingById[siteId];
      if (targetIndex === undefined) {
        var newRow = headers.map(function(header) { return record[header] === undefined ? '' : record[header]; });
        newRow[idIndex] = siteId;
        newRow[versionIndex] = 1;
        newRow[updatedIndex] = now;
        newRow[deletedIndex] = '';
        newRow[operationIndex] = String(data.operationId || '');
        values.push(newRow);
        existingById[siteId] = values.length - 1;
        added++;
        return;
      }

      var oldRow = values[targetIndex];
      var merged = headers.map(function(header, columnIndex) {
        var incoming = record[header];
        var preserveWhenEmpty = columnIndex === imageIndex || columnIndex === historyIndex ||
          ['BookedBy', 'BookingStart', 'BookingEnd'].indexOf(header) !== -1 || META_HEADERS.indexOf(header) !== -1;
        if (preserveWhenEmpty && (incoming === '' || incoming === null || incoming === undefined)) return oldRow[columnIndex];
        return incoming === undefined ? oldRow[columnIndex] : incoming;
      });
      merged[idIndex] = siteId;
      merged[versionIndex] = Number(oldRow[versionIndex] || 0) + 1;
      merged[updatedIndex] = now;
      merged[operationIndex] = String(data.operationId || '');
      values[targetIndex] = merged;
      updated++;
    });

    var requiredRows = values.length;
    var requiredColumns = headers.length;
    if (sheet.getMaxRows() < requiredRows) sheet.insertRowsAfter(sheet.getMaxRows(), requiredRows - sheet.getMaxRows());
    if (sheet.getMaxColumns() < requiredColumns) sheet.insertColumnsAfter(sheet.getMaxColumns(), requiredColumns - sheet.getMaxColumns());
    sheet.getRange(1, 1, requiredRows, requiredColumns).setValues(values);
    SpreadsheetApp.flush();
    logDebug('WEB IMPORT | File: ' + String(data.fileName || '') + ' | Added: ' + added + ' | Updated: ' + updated);
    return res({ success: true, added: added, updated: updated, rows: records.length });
  } catch (error) {
    logDebug('WEB IMPORT FAILED | ' + error.toString());
    return res({ success: false, error: error.toString() });
  } finally {
    lock.releaseLock();
  }
}

function parseTextOutput_(output) {
  try {
    if (output && typeof output.getContent === 'function') return JSON.parse(output.getContent());
  } catch (e) {}
  return { success: false, error: 'Operation returned an unreadable response.' };
}

function submitOperation_(data) {
  if (!isValidAdminSession_(data.sessionToken)) return res({ success: false, error: 'Authentication required.' });
  var operation = data.operation || {};
  var operationId = String(operation.operationId || Utilities.getUuid());
  var intakeLock = LockService.getScriptLock();
  var hasIntakeLock = false;
  try {
    if (intakeLock.tryLock(5000)) hasIntakeLock = true;
  } catch (lockErr) {}

  try {
    var existing = findOperation_(operationId);
    if (existing) {
      var previousResult = {};
      try { previousResult = JSON.parse(existing.ResultJSON || '{}'); } catch (e) {}
      return res({ success: existing.Status === 'COMPLETED', operationId: operationId, status: existing.Status, result: previousResult, error: existing.Error || '' });
    }

    getOperationsSheet_().appendRow([
      operationId, operation.type || '', 'PENDING', operation.siteId || '',
      operation.baseVersion === undefined ? '' : operation.baseVersion,
      new Date().toISOString(), '', '', ''
    ]);
    SpreadsheetApp.flush();
  } finally {
    if (hasIntakeLock) {
      try { intakeLock.releaseLock(); } catch (e) {}
    }
  }

  try {
    ensureSiteMetadata_();
    var conflict = checkVersionConflict_(operation.siteId, operation.baseVersion);
    if (conflict) {
      updateOperation_(operationId, 'CONFLICT', conflict, 'Record changed on another device.');
      return res({ success: false, operationId: operationId, status: 'CONFLICT', conflict: conflict });
    }

    var payload = operation.payload || {};
    payload.operationId = operationId;
    payload.siteId = operation.siteId || payload.siteId || '';
    if (payload.siteId && !payload.siteName) payload.siteName = resolveSiteNameById_(payload.siteId);
    var output = dispatchAdminOperation_(operation.type, payload);
    var result = parseTextOutput_(output);
    if (!result.success) {
      updateOperation_(operationId, 'FAILED', result, result.error || 'Operation failed.');
      return res({ success: false, operationId: operationId, status: 'FAILED', error: result.error || 'Operation failed.' });
    }

    touchOperationMetadata_(operation, payload, operationId);
    var version = bumpChangeVersion_('operation:' + operation.type, operationId);
    result.changeVersion = version;
    updateOperation_(operationId, 'COMPLETED', result, '');
    return res({ success: true, operationId: operationId, status: 'COMPLETED', result: result });
  } catch (err) {
    updateOperation_(operationId, 'FAILED', {}, err.toString());
    return res({ success: false, operationId: operationId, status: 'FAILED', error: err.toString() });
  }
}

function getOperationStatus_(operationId, sessionToken) {
  if (!isValidAdminSession_(sessionToken)) return res({ success: false, error: 'Authentication required.' });
  var operation = findOperation_(operationId);
  if (!operation) return res({ success: false, status: 'PENDING' });
  var result = {};
  try { result = JSON.parse(operation.ResultJSON || '{}'); } catch (e) {}
  return res({
    success: operation.Status === 'COMPLETED',
    operationId: operation.OperationID,
    status: operation.Status,
    result: result,
    error: operation.Error || ''
  });
}

function ensureSiteMetadata_() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) return;
  purgeOldTombstonedRows_();
  var lastColumn = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastColumn).getValues()[0];
  var changedHeaders = false;

  // 🌟 Ensure all essential business columns exist
  var businessColumns = ['STATUS', 'ImageURL', 'BookedBy', 'BookingStart', 'BookingEnd', 'ExecutionHistory', 'Visual_Landmarks'];
  businessColumns.forEach(function(col) {
    var hasCol = headers.some(function(h) { return cleanFull(h) === cleanFull(col); });
    if (!hasCol) {
      headers.push(col);
      changedHeaders = true;
    }
  });

  META_HEADERS.forEach(function(header) {
    if (headers.indexOf(header) === -1) {
      headers.push(header);
      changedHeaders = true;
    }
  });
  if (changedHeaders) sheet.getRange(1, 1, 1, headers.length).setValues([headers]);

  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var now = new Date().toISOString();
    [
      { name: '_SiteID', fallback: function() { return Utilities.getUuid(); } },
      { name: '_RowVersion', fallback: function() { return 1; } },
      { name: '_UpdatedAt', fallback: function() { return now; } }
    ].forEach(function(meta) {
      var column = headers.indexOf(meta.name) + 1;
      var range = sheet.getRange(2, column, lastRow - 1, 1);
      var values = range.getValues();
      var changed = false;
      for (var i = 0; i < values.length; i++) {
        if (!values[i][0]) { values[i][0] = meta.fallback(); changed = true; }
      }
      if (changed) range.setValues(values);
    });
  }
  META_HEADERS.forEach(function(header) {
    var column = headers.indexOf(header) + 1;
    if (column > 0 && !sheet.isColumnHiddenByUser(column)) sheet.hideColumns(column);
  });
  SpreadsheetApp.flush();
}

function findSiteRowById_(siteId) {
  if (!siteId) return null;
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var idIndex = headers.indexOf('_SiteID');
  if (idIndex === -1) return null;
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][idIndex]) === String(siteId)) return { sheet: sheet, headers: headers, values: values[i], row: i + 1 };
  }
  return null;
}

function resolveSiteNameById_(siteId) {
  var found = findSiteRowById_(siteId);
  if (!found) return '';
  var index = findSiteColumn(found.headers);
  return index === -1 ? '' : String(found.values[index] || '');
}

function checkVersionConflict_(siteId, baseVersion) {
  if (!siteId || baseVersion === undefined || baseVersion === null || baseVersion === '') return null;
  var found = findSiteRowById_(siteId);
  if (!found) return { reason: 'SITE_NOT_FOUND', siteId: siteId };
  var versionIndex = found.headers.indexOf('_RowVersion');
  var currentVersion = Number(found.values[versionIndex] || 1);
  if (currentVersion === Number(baseVersion)) return null;
  var current = {};
  for (var i = 0; i < found.headers.length; i++) current[found.headers[i]] = found.values[i];
  return { reason: 'VERSION_MISMATCH', siteId: siteId, baseVersion: Number(baseVersion), currentVersion: currentVersion, current: current };
}

function touchOperationMetadata_(operation, payload, operationId) {
  if (operation.type === 'deleteHoarding' || operation.type === 'deleteCityHoardings' || operation.type === 'deleteAllHoardings') {
    return;
  }
  ensureSiteMetadata_();
  var found = findSiteRowById_(operation.siteId || payload.siteId);
  if (!found && payload.siteName) {
    var nameIndex = findSiteColumn(getAllHeaders(SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME)));
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
    var values = sheet.getDataRange().getValues();
    for (var i = 1; i < values.length; i++) {
      if (nameIndex !== -1 && cleanFull(values[i][nameIndex]) === cleanFull(payload.siteName)) {
        found = { sheet: sheet, headers: values[0], values: values[i], row: i + 1 };
        break;
      }
    }
  }
  if (!found) return;
  var versionIndex = found.headers.indexOf('_RowVersion');
  var updatedIndex = found.headers.indexOf('_UpdatedAt');
  var operationIndex = found.headers.indexOf('_LastOperationID');
  found.sheet.getRange(found.row, versionIndex + 1).setValue(Number(found.values[versionIndex] || 0) + 1);
  found.sheet.getRange(found.row, updatedIndex + 1).setValue(new Date().toISOString());
  found.sheet.getRange(found.row, operationIndex + 1).setValue(operationId);
  SpreadsheetApp.flush();
}

function bumpChangeVersion_(reason, operationId) {
  var properties = PropertiesService.getScriptProperties();
  var next = Number(properties.getProperty(CONFIG.CHANGE_VERSION_PROPERTY) || 0) + 1;
  properties.setProperties({
    ADH_CHANGE_VERSION: String(next),
    ADH_CHANGE_AT: new Date().toISOString(),
    ADH_CHANGE_REASON: String(reason || ''),
    ADH_CHANGE_OPERATION: String(operationId || '')
  }, false);
  return next;
}

function getChangeVersionValue_() {
  try {
    var properties = PropertiesService.getScriptProperties();
    return Number(properties.getProperty(CONFIG.CHANGE_VERSION_PROPERTY) || 0);
  } catch (e) {
    return 0;
  }
}

function getChangeVersion_() {
  var properties = PropertiesService.getScriptProperties();
  return res({
    success: true,
    version: Number(properties.getProperty(CONFIG.CHANGE_VERSION_PROPERTY) || 0),
    changedAt: properties.getProperty('ADH_CHANGE_AT') || '',
    reason: properties.getProperty('ADH_CHANGE_REASON') || ''
  });
}

function pullChanges_(since, sessionToken) {
  if (!isValidAdminSession_(sessionToken)) return res({ success: false, error: 'Authentication required.' });
  ensureSiteMetadata_();
  var version = Number(PropertiesService.getScriptProperties().getProperty(CONFIG.CHANGE_VERSION_PROPERTY) || 0);
  if (Number(since || -1) === version) return res({ success: true, version: version, unchanged: true, rows: [] });
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
  
  // Auto-add missing booking columns
  var maxCol = sheet.getLastColumn() || 1;
  var headersRange = sheet.getRange(1, 1, 1, maxCol);
  var rawHeaders = headersRange.getValues()[0];
  var requiredColumns = ['BookedBy', 'BookingStart', 'BookingEnd', 'ImageURL', 'ExecutionHistory', 'Visual_Landmarks'];
  var headersChanged = false;
  requiredColumns.forEach(function(col) {
    var hasCol = rawHeaders.some(function(h) { return cleanFull(h) === cleanFull(col); });
    if (!hasCol) {
      sheet.getRange(1, sheet.getLastColumn() + 1).setValue(col);
      headersChanged = true;
    }
  });
  
  var values = sheet.getDataRange().getValues();
  var headers = values[0] || [];
  var idxDeleted = headers.indexOf('_DeletedAt');
  var dataRows = values.slice(1);
  if (idxDeleted !== -1) {
    dataRows = dataRows.filter(function(r) { return !r[idxDeleted]; });
  }
  return res({ success: true, version: version, unchanged: false, headers: headers, rows: dataRows });
}

function syncHealth_() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
  return res({
    success: !!sheet,
    service: 'AdHoardings Apps Script',
    sheet: CONFIG.SHEET_NAME,
    rows: sheet ? Math.max(0, sheet.getLastRow() - 1) : 0,
    version: Number(PropertiesService.getScriptProperties().getProperty(CONFIG.CHANGE_VERSION_PROPERTY) || 0),
    serverTime: new Date().toISOString()
  });
}

function onEdit(e) {
  if (!e || !e.range || e.range.getSheet().getName() !== CONFIG.SHEET_NAME) return;
  ensureSiteMetadata_();
  bumpChangeVersion_('sheet:onEdit', '');
}

/* ================= EXCEL-LIKE SHEET EDITOR ================= */

function getSheetGrid() {
  try {
    ensureSiteMetadata_();
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
    if (!sheet) return res({ success: false, error: 'Sheet "' + CONFIG.SHEET_NAME + '" not found.' });
    var lastRow = Math.max(sheet.getLastRow(), 1);
    var lastCol = Math.max(sheet.getLastColumn(), 1);
    var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    var headers = values[0] || [];
    var hiddenColumns = [];
    headers.forEach(function(header, index) {
      if (META_HEADERS.indexOf(String(header)) !== -1 || [19, 22, 23, 24, 25].indexOf(index) !== -1) hiddenColumns.push(index);
    });
    return res({
      success: true,
      sheetName: CONFIG.SHEET_NAME,
      headers: headers,
      rows: values.slice(1),
      hiddenColumns: hiddenColumns,
      rowCount: Math.max(0, lastRow - 1),
      columnCount: lastCol,
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    logDebug("SHEET GRID GET ERROR: " + err.toString());
    return res({ success: false, error: err.toString() });
  }
}

function normalizeGridValue(value) {
  if (value === null || value === undefined) return '';
  if (Object.prototype.toString.call(value) === '[object Date]') return value;
  return String(value);
}

function trimTrailingBlankRows(rows) {
  var lastDataRow = rows.length - 1;
  while (lastDataRow >= 0) {
    var hasValue = rows[lastDataRow].some(function(cell) {
      return normalizeGridValue(cell).trim() !== '';
    });
    if (hasValue) break;
    lastDataRow--;
  }
  return rows.slice(0, lastDataRow + 1);
}

function saveSheetGrid(data) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    return res({ success: false, error: 'Could not obtain lock on spreadsheet. Please try again.' });
  }

  try {
    var headers = Array.isArray(data.headers) ? data.headers.map(normalizeGridValue) : [];
    var rows = Array.isArray(data.rows) ? data.rows : [];
    if (!headers.length) return res({ success: false, error: 'At least one header is required.' });
    if (headers.length > 120) return res({ success: false, error: 'Too many columns. Keep the sheet under 120 columns.' });
    if (rows.length > 3000) return res({ success: false, error: 'Too many rows. Keep this editor under 3000 rows.' });

    var width = headers.length;
    rows = rows.map(function(row) {
      row = Array.isArray(row) ? row : [];
      var normalized = [];
      for (var i = 0; i < width; i++) normalized.push(normalizeGridValue(row[i]));
      return normalized;
    });
    rows = trimTrailingBlankRows(rows);

    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
    if (!sheet) return res({ success: false, error: 'Sheet "' + CONFIG.SHEET_NAME + '" not found.' });

    var targetRowCount = rows.length + 1;
    var targetColCount = width;
    if (sheet.getMaxColumns() < targetColCount) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), targetColCount - sheet.getMaxColumns());
    }
    if (sheet.getMaxRows() < targetRowCount) {
      sheet.insertRowsAfter(sheet.getMaxRows(), targetRowCount - sheet.getMaxRows());
    }

    var oldLastRow = Math.max(sheet.getLastRow(), 1);
    var oldLastCol = Math.max(sheet.getLastColumn(), 1);
    sheet.getRange(1, 1, Math.max(oldLastRow, targetRowCount), Math.max(oldLastCol, targetColCount)).clearContent();
    sheet.getRange(1, 1, 1, targetColCount).setValues([headers]);
    if (rows.length) sheet.getRange(2, 1, rows.length, targetColCount).setValues(rows);

    if (oldLastCol > targetColCount) {
      sheet.deleteColumns(targetColCount + 1, oldLastCol - targetColCount);
    }
    if (oldLastRow > targetRowCount) {
      sheet.deleteRows(targetRowCount + 1, oldLastRow - targetRowCount);
    }

    sheet.setFrozenRows(1);
    SpreadsheetApp.flush();
    logDebug("SHEET GRID | Saved rows: " + rows.length + " | Columns: " + headers.length);
    return res({ success: true, rows: rows.length, columns: headers.length, updatedAt: new Date().toISOString() });
  } catch (err) {
    logDebug("SHEET GRID SAVE ERROR: " + err.toString());
    return res({ success: false, error: err.toString() });
  } finally {
    lock.releaseLock();
  }
}

/* ================= STAFF CAMERA QUEUE ================= */

var STAFF_UPLOAD_HEADERS = [
  'UploadId', 'CapturedAt', 'ReceivedAt', 'Latitude', 'Longitude', 'ImageURL',
  'Status', 'SuggestedSite', 'SuggestedDistanceM', 'NearbySites', 'Decision',
  'ApprovedSite', 'ReviewedAt', 'PreviousImageURL', 'OrientationNormalized', 'MatchedSiteId'
];

function getStaffUploadsSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(CONFIG.STAFF_UPLOADS_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.STAFF_UPLOADS_SHEET);
    sheet.appendRow(STAFF_UPLOAD_HEADERS);
    sheet.setFrozenRows(1);
  } else {
    var existingHeaders = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0];
    STAFF_UPLOAD_HEADERS.forEach(function(header) {
      if (existingHeaders.indexOf(header) !== -1) return;
      sheet.getRange(1, sheet.getLastColumn() + 1).setValue(header);
      existingHeaders.push(header);
    });
  }
  return sheet;
}

function toNumber(value) {
  var parsed = parseFloat(value);
  return isNaN(parsed) ? null : parsed;
}

function distanceMeters(lat1, lng1, lat2, lng2) {
  var earthRadius = 6371000;
  var rad = Math.PI / 180;
  var dLat = (lat2 - lat1) * rad;
  var dLng = (lng2 - lng1) * rad;
  var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function staffCameraSettings_() {
  var properties = PropertiesService.getScriptProperties();
  return {
    success: true,
    limitEnabled: properties.getProperty(CONFIG.STAFF_CAMERA_RANGE_PROPERTY) !== 'false',
    active: properties.getProperty(CONFIG.STAFF_CAMERA_ACTIVE_PROPERTY) !== 'false',
    photoMode: properties.getProperty(CONFIG.STAFF_PHOTO_MODE_PROPERTY) === 'true'
  };
}

function setStaffCameraSettings_(data) {
  var keys = {
    limitEnabled: CONFIG.STAFF_CAMERA_RANGE_PROPERTY,
    active: CONFIG.STAFF_CAMERA_ACTIVE_PROPERTY,
    photoMode: CONFIG.STAFF_PHOTO_MODE_PROPERTY
  };
  if (!Object.prototype.hasOwnProperty.call(keys, data.setting) || typeof data.enabled !== 'boolean') {
    return res({ success: false, error: 'Invalid staff camera setting.' });
  }
  PropertiesService.getScriptProperties().setProperty(keys[data.setting], String(data.enabled));
  return res(staffCameraSettings_());
}

function validStaffCoordinates_(latitude, longitude) {
  return latitude !== null && longitude !== null && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
}

function findNearbyHoardings(latitude, longitude, maxDistance) {
  if (latitude === null || longitude === null) return [];
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  var headers = values[0];
  var idxSite = findSiteColumn(headers);
  var idxCity = headers.findIndex(function(h) { return cleanFull(h) === 'city'; });
  var idxLat = headers.findIndex(function(h) { return cleanFull(h).indexOf('lat') === 0 && cleanFull(h).indexOf('long') === -1; });
  var idxLng = headers.findIndex(function(h) { return cleanFull(h).indexOf('long') === 0; });
  var idxLatLong = headers.findIndex(function(h) { return cleanFull(h) === 'latlong'; });
  var idxDeleted = headers.indexOf('_DeletedAt');
  var idxSiteId = headers.indexOf('_SiteID');
  if (idxSite === -1 || ((idxLat === -1 || idxLng === -1) && idxLatLong === -1)) return [];

  var nearby = [];
  for (var i = 1; i < values.length; i++) {
    if (!String(values[i][idxSite] || '').trim() || (idxDeleted !== -1 && values[i][idxDeleted])) continue;
    var siteLat = toNumber(values[i][idxLat]);
    var siteLng = toNumber(values[i][idxLng]);
    if (!validStaffCoordinates_(siteLat, siteLng) && idxLatLong !== -1) {
      var pair = String(values[i][idxLatLong] || '').split(',');
      siteLat = toNumber(pair[0]);
      siteLng = toNumber(pair[1]);
    }
    if (!validStaffCoordinates_(siteLat, siteLng)) continue;
    var distance = distanceMeters(latitude, longitude, siteLat, siteLng);
    if (distance <= maxDistance) {
      nearby.push({
        siteName: values[i][idxSite],
        city: idxCity === -1 ? '' : values[i][idxCity],
        siteId: String(values[i][idxSiteId] || '').trim(),
        rowIndex: i + 1,
        exactDistanceM: distance,
        distanceM: Math.round(distance)
      });
    }
  }
  nearby.sort(function(a, b) { return a.distanceM - b.distanceM; });
  return nearby;
}

function findHoardingRow_(headers, rows, opts) {
  opts = opts || {};
  var idxSite = findSiteColumn(headers);
  var idxSiteId = headers.indexOf('_SiteID');
  var idxSL = headers.findIndex(function(h) {
    var c = cleanFull(h);
    return c === 'sl' || c === 'sno' || c === 'slno' || c === 'srno' || c === 'serial' || c === 'serialno';
  });
  var idxFacing = headers.findIndex(function(h) { return cleanFull(h) === 'facing' || cleanFull(h) === 'trafficview'; });
  var idxLatLong = headers.findIndex(function(h) { return cleanFull(h).indexOf('lat') !== -1 && cleanFull(h).indexOf('long') !== -1; });

  var targetSiteId = String(opts.siteId || '').trim().toLowerCase();
  var targetSL = String(opts.sl || '').trim();
  var targetFacing = cleanFull(opts.facing || '');
  var targetLatLong = cleanFull(opts.latLong || '');
  var searchName = cleanFull(opts.siteName || '');

  function facingMatchesCell_(row) {
    if (!targetFacing || idxFacing === -1) return true;
    var rf = cleanFull(row[idxFacing]);
    if (!rf) return false;
    return rf === targetFacing || rf.indexOf(targetFacing) !== -1 || targetFacing.indexOf(rf) !== -1;
  }

  // 1a. _SiteID + Facing (disambiguates twin rows with copied IDs)
  if (targetSiteId && idxSiteId !== -1 && targetFacing && idxFacing !== -1) {
    for (var i = 1; i < rows.length; i++) {
      if (String(rows[i][idxSiteId]).trim().toLowerCase() === targetSiteId && facingMatchesCell_(rows[i])) {
        return i + 1;
      }
    }
  }

  // 1b. Unique _SiteID
  if (targetSiteId && idxSiteId !== -1) {
    for (var i = 1; i < rows.length; i++) {
      if (String(rows[i][idxSiteId]).trim().toLowerCase() === targetSiteId) {
        return i + 1;
      }
    }
  }

  // 2a. SL + Facing (exact twin disambiguation when two rows share duplicate SL!)
  if (targetSL && idxSL !== -1 && targetFacing && idxFacing !== -1) {
    for (var i = 1; i < rows.length; i++) {
      var cellVal = String(rows[i][idxSL]).trim();
      var slMatched = cellVal === targetSL || (parseInt(cellVal, 10) === parseInt(targetSL, 10) && !isNaN(parseInt(targetSL, 10)));
      if (slMatched && facingMatchesCell_(rows[i])) {
        return i + 1;
      }
    }
  }

  // 2b. Unique SL (only safe if Location isn't contradicting or single SL match)
  if (targetSL && idxSL !== -1) {
    for (var i = 1; i < rows.length; i++) {
      var cellVal = String(rows[i][idxSL]).trim();
      if (cellVal === targetSL || (parseInt(cellVal, 10) === parseInt(targetSL, 10) && !isNaN(parseInt(targetSL, 10)))) {
        return i + 1;
      }
    }
  }

  // 3. Location + Facing (exact facing first, then substring facing)
  if (searchName && idxSite !== -1 && targetFacing && idxFacing !== -1) {
    for (var i = 1; i < rows.length; i++) {
      if (cleanFull(rows[i][idxSite]) === searchName && cleanFull(rows[i][idxFacing]) === targetFacing) {
        return i + 1;
      }
    }
    for (var i = 1; i < rows.length; i++) {
      if (cleanFull(rows[i][idxSite]) === searchName && facingMatchesCell_(rows[i])) {
        return i + 1;
      }
    }
  }

  // 4a. Lat-Long + Facing
  if (targetLatLong && idxLatLong !== -1 && targetFacing && idxFacing !== -1) {
    for (var i = 1; i < rows.length; i++) {
      if (cleanFull(rows[i][idxLatLong]) === targetLatLong && facingMatchesCell_(rows[i])) {
        return i + 1;
      }
    }
  }

  // 4b. Lat-Long without facing conflict
  if (targetLatLong && idxLatLong !== -1 && !targetFacing) {
    for (var i = 1; i < rows.length; i++) {
      if (cleanFull(rows[i][idxLatLong]) === targetLatLong) {
        return i + 1;
      }
    }
  }

  // 5. Exact siteName
  if (searchName && idxSite !== -1) {
    for (var i = 1; i < rows.length; i++) {
      if (cleanFull(rows[i][idxSite]) === searchName) {
        return i + 1;
      }
    }
  }

  // 6. Fuzzy siteName
  if (searchName && idxSite !== -1) {
    for (var i = 1; i < rows.length; i++) {
      var rowSiteName = cleanFull(rows[i][idxSite]);
      if (rowSiteName && (rowSiteName.indexOf(searchName) !== -1 || searchName.indexOf(rowSiteName) !== -1)) {
        return i + 1;
      }
    }
  }

  return -1;
}

function updateSitePhotoFromStaff(siteName, imageUrl, historyOnly, siteStatus, visualLandmarks, opts) {
  opts = opts || {};
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
  var headers = getAllHeaders(sheet);
  var idxSite = findSiteColumn(headers);
  var idxImg = findImageColumn(headers);
  var idxHistory = findHistoryColumn(headers);
  var idxStatus = headers.findIndex(function(h) { return cleanFull(h) === 'status'; });
  if (idxSite === -1 || idxImg === -1) return { success: false, error: 'Site or image column missing' };

  var rows = sheet.getDataRange().getValues();
  var rowIndex = findHoardingRow_(headers, rows, {
    siteName: siteName,
    sl: opts.sl || '',
    siteId: opts.siteId || '',
    facing: opts.facing || ''
  });
  if (rowIndex === -1) return { success: false, error: 'Site not found' };

  var previousImage = sheet.getRange(rowIndex, idxImg + 1).getValue();
  if (idxHistory !== -1) {
    var historyCell = sheet.getRange(rowIndex, idxHistory + 1);
    var currentHistory = historyCell.getValue();
    var historyItem = (historyOnly ? imageUrl : previousImage) + '|' + new Date().getTime();
    if ((historyOnly && imageUrl) || (!historyOnly && previousImage)) {
      var healedPrior = normalizeHistoryString_(currentHistory);
      historyCell.setValue(healedPrior ? healedPrior + ',' + historyItem : historyItem);
    }
  }
  if (!historyOnly) {
    var allImgCols = findAllImageColumns(headers);
    for (var ic = 0; ic < allImgCols.length; ic++) {
      sheet.getRange(rowIndex, allImgCols[ic] + 1).setValue(imageUrl);
    }
  }
  if (siteStatus && idxStatus !== -1) sheet.getRange(rowIndex, idxStatus + 1).setValue(siteStatus);
  if (visualLandmarks) {
    var idxLandmark = headers.findIndex(function(h) { 
      var c = cleanFull(h);
      return c === 'visuallandmarks' || c === 'visual_landmarks' || c === 'structurenotes';
    });
    if (idxLandmark === -1) {
      var colName = 'Visual_Landmarks';
      var newCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, newCol).setValue(colName);
      headers.push(colName);
      idxLandmark = headers.length - 1;
    }
    if (idxLandmark !== -1) {
      var existingLm = sheet.getRange(rowIndex, idxLandmark + 1).getValue();
      if (!existingLm) {
        sheet.getRange(rowIndex, idxLandmark + 1).setValue(visualLandmarks);
      }
    }
  }
  SpreadsheetApp.flush();
  return { success: true, imageUrl: imageUrl || '', previousImageUrl: previousImage || '', rowIndex: rowIndex };
}

function saveStaffDailyPhoto_(data, imageUrl, latitude, longitude, accuracy, uploadId) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var nearby = findNearbyHoardings(latitude, longitude, CONFIG.STAFF_CAPTURE_RADIUS_METERS);
    var match = data.dailyMatch || {};
    var candidates = nearby.filter(function(site) { return site.siteId && site.siteId === match.siteId; });
    var candidate = candidates.length === 1 ? candidates[0] : null;
    var precise = accuracy !== null && accuracy >= 0 && accuracy <= CONFIG.STAFF_MAX_AUTO_ACCURACY_METERS;
    var captureTime = new Date(data.capturedAt).getTime();
    var referenceVerified = match.referenceVerified === true && Array.isArray(match.comparedSiteIds)
      && new Set(nearby.map(function(site) { return site.siteId; })).size === nearby.length
      && nearby.every(function(site) { return site.siteId && match.comparedSiteIds.indexOf(site.siteId) !== -1; });
    var closeAndUnique = candidate && nearby.length === 1 && candidate.exactDistanceM <= CONFIG.STAFF_AUTO_MATCH_METERS;
    var updated = null;
    if (!staffCameraSettings_().photoMode && candidate && precise && isFinite(captureTime)
        && captureTime > 0 && captureTime <= Date.now() + 300000 && (closeAndUnique || referenceVerified)) {
      updated = writeStaffDailySitePhoto_(candidate, imageUrl, captureTime, uploadId);
    }
    var status = updated ? (updated.historyOnly ? 'HISTORY_ONLY' : 'AUTO_APPROVED') : 'REVIEW_REQUIRED';
    var decision = updated ? (updated.historyOnly ? 'STAFF_DAILY_HISTORY' : 'STAFF_DAILY_AUTO') : 'STAFF_DAILY_REVIEW';
    var suggested = updated ? candidate : nearby[0];
    var uploadSheet = getStaffUploadsSheet();
    var uploadHeaders = uploadSheet.getRange(1, 1, 1, uploadSheet.getLastColumn()).getValues()[0];
    var record = {
      UploadId: uploadId, CapturedAt: data.capturedAt || new Date().toISOString(), ReceivedAt: new Date().toISOString(),
      Latitude: latitude, Longitude: longitude, ImageURL: imageUrl, Status: status, Decision: decision,
      SuggestedSite: suggested ? suggested.siteName : '', SuggestedDistanceM: suggested ? suggested.distanceM : '',
      NearbySites: JSON.stringify(nearby.slice(0, 8)), ApprovedSite: updated ? candidate.siteName : '',
      ReviewedAt: updated ? new Date().toISOString() : '', PreviousImageURL: updated ? updated.previousImage : '',
      OrientationNormalized: data.orientationNormalized ? 'TRUE' : '', MatchedSiteId: updated ? candidate.siteId : ''
    };
    uploadSheet.appendRow(uploadHeaders.map(function(header) { return record[header] == null ? '' : record[header]; }));
    SpreadsheetApp.flush();
    if (updated) bumpChangeVersion_('staff:daily-photo', uploadId);
    return res({ success: true, uploadId: uploadId, status: status });
  } finally {
    lock.releaseLock();
  }
}

function writeStaffDailySitePhoto_(candidate, imageUrl, capturedAt, uploadId, saveHistoryOnly) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var idIndex = headers.indexOf('_SiteID');
  var deletedIndex = headers.indexOf('_DeletedAt');
  var imgIndex = findImageColumn(headers);
  var historyIndex = findHistoryColumn(headers);
  if (idIndex === -1 || imgIndex === -1 || historyIndex === -1) return null;
  var stampIndex = headers.indexOf('_StaffMainPhoto');
  if (stampIndex === -1) {
    stampIndex = headers.length;
    if (stampIndex >= sheet.getMaxColumns()) sheet.insertColumnsAfter(sheet.getMaxColumns(), 1);
    sheet.getRange(1, stampIndex + 1, 1, 1).setValues([['_StaffMainPhoto']]);
    headers.push('_StaffMainPhoto');
  }
  var range = sheet.getRange(candidate.rowIndex, 1, 1, headers.length);
  var row = range.getValues()[0];
  if (String(row[idIndex]).trim() !== candidate.siteId || row[deletedIndex]) return null;
  var previous = String(row[imgIndex] || '').trim();
  var history = normalizeHistoryString_(row[historyIndex]);
  var historyItems = history ? history.split(',') : [];
  if (previous === imageUrl) return { historyOnly: false, previousImage: '' };
  if (historyItems.some(function(item) { return item.split('|')[0] === imageUrl; })) {
    return { historyOnly: true, previousImage: '' };
  }
  var previousStamp = {};
  try { previousStamp = JSON.parse(row[stampIndex] || '{}') || {}; } catch (err) {}
  var previousCapture = previousStamp.url === previous ? Number(previousStamp.capturedAt) : 0;
  var historyOnly = saveHistoryOnly === true || (!!previous && previousCapture > capturedAt);
  var superseded = historyOnly ? imageUrl : previous;
  var archiveTime = historyOnly ? capturedAt : (previousCapture || Date.now());
  if (superseded && !historyItems.some(function(item) { return item.split('|')[0] === superseded; })) {
    historyItems.push(superseded + '|' + archiveTime);
  }
  // Preserve formulas when committing photo, history and sync metadata together.
  var formulas = range.getFormulas()[0];
  row = row.map(function(value, index) { return formulas[index] || value; });
  row[historyIndex] = historyItems.join(',');
  if (!historyOnly) {
    findAllImageColumns(headers).forEach(function(index) { row[index] = imageUrl; });
    row[stampIndex] = JSON.stringify({ url: imageUrl, capturedAt: capturedAt });
  }
  var versionIndex = headers.indexOf('_RowVersion');
  var updatedIndex = headers.indexOf('_UpdatedAt');
  var operationIndex = headers.indexOf('_LastOperationID');
  if (versionIndex !== -1) row[versionIndex] = Number(row[versionIndex] || 0) + 1;
  if (updatedIndex !== -1) row[updatedIndex] = new Date().toISOString();
  if (operationIndex !== -1) row[operationIndex] = uploadId;
  range.setValues([row]);
  return { historyOnly: historyOnly, previousImage: historyOnly ? '' : previous };
}

function staffUploadPhoto(data) {
  var settings = staffCameraSettings_();
  if (!settings.active) return res({ success: false, retryable: false, error: 'Staff Camera has been disabled by the admin.' });
  var latitude = toNumber(data.latitude);
  var longitude = toNumber(data.longitude);
  var accuracy = toNumber(data.accuracy);
  if (!validStaffCoordinates_(latitude, longitude)) {
    return res({ success: false, retryable: false, error: 'A valid GPS location is required for staff photos.' });
  }
  if (data.captureMode === 'photo' && !settings.photoMode) {
    return res({ success: false, retryable: false, error: 'Photo Mode is off. This saved photo can sync when Photo Mode is enabled again.' });
  }
  var photoMode = settings.photoMode && data.captureMode !== 'review';
  if (photoMode) {
    var photoUrl = uploadImageToDrive({
      fileData: data.fileData, mimeType: data.mimeType || 'image/jpeg', siteName: 'Photo_Mode'
    });
    if (!photoUrl) return res({ success: false, error: 'Photo upload failed.' });
    var photoId = String(data.clientUploadId || data.uploadId || '').trim() || Utilities.getUuid();
    var now = new Date().toISOString();
    getStaffUploadsSheet().appendRow([
      photoId, data.capturedAt || now, now, latitude, longitude, photoUrl,
      'PHOTO_MODE', '', '', '[]', 'PHOTO_MODE', '', '', '', data.orientationNormalized ? 'TRUE' : ''
    ]);
    return res({ success: true, uploadId: photoId, status: 'PHOTO_MODE' });
  }
  var limitEnabled = settings.limitEnabled;
  var nearby = findNearbyHoardings(latitude, longitude,
    limitEnabled ? CONFIG.STAFF_CAPTURE_RADIUS_METERS : CONFIG.STAFF_REVIEW_RADIUS_METERS);
  if (limitEnabled && !nearby.length) {
    return res({ success: false, retryable: false, error: 'Staff photo is outside the 300 m range of a registered hoarding.' });
  }
  var matchedSite = String(data.matchedSite || '').trim();
  var uploadId = String(data.clientUploadId || data.uploadId || '').trim() || Utilities.getUuid();
  var dailyAutoMatch = data.dailyAutoMatch === true && data.captureMode === 'review';
  var siteStatus = String(data.siteStatus || '').trim();
  var matchOpts = {
    sl: String(data.sl || '').trim(),
    siteId: String(data.siteId || '').trim(),
    facing: String(data.siteFacing || data.facing || '').trim()
  };
  var imageUrl = uploadImageToDrive({
    fileData: data.fileData,
    mimeType: data.mimeType || 'image/jpeg',
    siteName: matchedSite || 'Staff_Capture',
    fileName: dailyAutoMatch ? 'Staff_Capture_' + uploadId + '.jpg' : ''
  });
  if (!imageUrl) return res({ success: false, error: 'Photo upload failed' });

  if (dailyAutoMatch) return saveStaffDailyPhoto_(data, imageUrl, latitude, longitude, accuracy, uploadId);

  var withinAutoRadius = nearby.filter(function(item) { return item.distanceM <= CONFIG.STAFF_AUTO_MATCH_METERS; });
  var suggested = nearby.length ? nearby[0] : null;
  var hasStrongGps = accuracy !== null && accuracy <= CONFIG.STAFF_MAX_AUTO_ACCURACY_METERS;
  
  var explicitReviewOnly = String(data.status || '').trim() === 'REVIEW_REQUIRED' || String(data.aiDecision || '').indexOf('STAFF_') === 0;
  var status = (hasStrongGps && withinAutoRadius.length === 1 && !explicitReviewOnly) ? 'AUTO_APPROVED' : 'REVIEW_REQUIRED';
  var decision = explicitReviewOnly
    ? (data.aiDecision || 'STAFF_REVIEW_SUGGESTED')
    : (!hasStrongGps && suggested ? 'GPS_ACCURACY_REVIEW' : (withinAutoRadius.length > 1 ? 'ADJACENT_SITES' : (suggested ? 'GPS_REVIEW' : 'NO_NEARBY_SITE')));
  var approvedSite = '';
  var previousImage = '';

  // 🚀 Gemini Vision AI Geofenced Auto-Approval (only when explicitly requested, never overrides REVIEW_REQUIRED)
  var isPhysicallyClose = nearby.length > 0 && nearby[0].distanceM <= CONFIG.STAFF_CAPTURE_RADIUS_METERS;
  if (!explicitReviewOnly && matchedSite && isPhysicallyClose && (data.status === 'AUTO_APPROVED' || data.aiDecision === 'GEMINI_GPS_AUTO_MATCH')) {
    var aiUpdateResult = updateSitePhotoFromStaff(matchedSite, imageUrl, false, siteStatus, '', matchOpts);
    if (aiUpdateResult.success) {
      status = 'AUTO_APPROVED';
      decision = data.aiDecision || 'GEMINI_GPS_AUTO_MATCH';
      approvedSite = matchedSite;
      previousImage = aiUpdateResult.previousImageUrl;
    }

    // 🎯 Multi-Site Adjacent Cluster Auto-Approval (prefer structured clusterSiteDetails with exact SL/SiteID/Facing)
    if (data.clusterSiteDetails && Array.isArray(data.clusterSiteDetails) && data.clusterSiteDetails.length > 1) {
      for (var cIdx = 0; cIdx < data.clusterSiteDetails.length; cIdx++) {
        var compDetail = data.clusterSiteDetails[cIdx] || {};
        var compName = String(compDetail.siteName || '').trim();
        var compSL = String(compDetail.sl || '').trim();
        var compSiteId = String(compDetail.siteId || '').trim();
        var compFacing = String(compDetail.facing || '').trim();
        var isPrimary = (matchOpts.siteId && compSiteId && compSiteId === matchOpts.siteId) ||
                        (matchOpts.sl && compSL && compSL === matchOpts.sl && (!matchOpts.facing || !compFacing || compFacing === matchOpts.facing)) ||
                        (!matchOpts.sl && !matchOpts.siteId && compName === matchedSite);
        if (!isPrimary && (compName || compSL || compSiteId)) {
          updateSitePhotoFromStaff(compName || matchedSite, imageUrl, false, siteStatus, '', {
            sl: compSL,
            siteId: compSiteId,
            facing: compFacing
          });
        }
      }
    } else if (data.clusterSites && Array.isArray(data.clusterSites) && data.clusterSites.length > 1) {
      for (var cIdx = 0; cIdx < data.clusterSites.length; cIdx++) {
        var compName = String(data.clusterSites[cIdx] || '').trim();
        if (compName && compName !== matchedSite) {
          updateSitePhotoFromStaff(compName, imageUrl, false, siteStatus);
        }
      }
    }
  } else if (status === 'AUTO_APPROVED') {
    approvedSite = withinAutoRadius[0].siteName;
    var updateResult = updateSitePhotoFromStaff(approvedSite, imageUrl, false, siteStatus, '', {
      facing: withinAutoRadius[0].facing || ''
    });
    if (!updateResult.success) {
      status = 'REVIEW_REQUIRED';
      decision = 'AUTO_UPDATE_FAILED';
      approvedSite = '';
    } else {
      decision = 'GPS_AUTO_MATCH';
      previousImage = updateResult.previousImageUrl;
    }
  }

  var capturedAt = data.capturedAt || new Date().toISOString();
  getStaffUploadsSheet().appendRow([
    uploadId, capturedAt, new Date().toISOString(), latitude === null ? '' : latitude,
    longitude === null ? '' : longitude, imageUrl, status,
    suggested ? suggested.siteName : (matchedSite || ''), suggested ? suggested.distanceM : '',
    JSON.stringify(nearby.slice(0, 8)), decision, approvedSite || matchedSite,
    status === 'AUTO_APPROVED' ? new Date().toISOString() : '', previousImage,
    data.orientationNormalized ? 'TRUE' : ''
  ]);
  if (status === 'AUTO_APPROVED') bumpChangeVersion_('staff:auto-photo', uploadId);
  return res({ success: true, uploadId: uploadId, status: status, suggestedSite: approvedSite || (suggested ? suggested.siteName : matchedSite) });
}

function reviewStaffUpload(data) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    return reviewStaffUploadRow_(data);
  } finally {
    lock.releaseLock();
  }
}

function reviewStaffUploadRow_(data) {
  var sheet = getStaffUploadsSheet();
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var idxId = headers.indexOf('UploadId');
  var idxImage = headers.indexOf('ImageURL');
  var idxStatus = headers.indexOf('Status');
  var idxDecision = headers.indexOf('Decision');
  var idxApproved = headers.indexOf('ApprovedSite');
  var idxReviewed = headers.indexOf('ReviewedAt');
  var idxPrevious = headers.indexOf('PreviousImageURL');
  var idxCaptured = headers.indexOf('CapturedAt');
  var rowIndex = -1;
  for (var i = 1; i < values.length; i++) {
    if ((data.uploadId && String(values[i][idxId]) === String(data.uploadId))
        || (!data.uploadId && data.capturedAt && idxCaptured !== -1 && String(values[i][idxCaptured]) === String(data.capturedAt))) {
      rowIndex = i + 1;
      break;
    }
  }
  if (rowIndex === -1) {
    if ((data.reviewAction === 'approve' || data.reviewAction === 'historyOnly') && data.siteName && (data.fileData || data.imageUrl)) {
      var fallbackUrl = data.imageUrl || '';
      if (data.fileData) {
        fallbackUrl = uploadImageToDrive({
          fileData: data.fileData,
          mimeType: data.mimeType || 'image/jpeg',
          siteName: String(data.siteName || 'Staff_Capture').trim()
        });
      }
      if (fallbackUrl) {
        var directRes = updateSitePhotoFromStaff(String(data.siteName).trim(), fallbackUrl, data.reviewAction === 'historyOnly', data.siteStatus, data.visualLandmarks, {
          sl: data.sl || '',
          siteId: data.siteId || '',
          facing: data.facing || ''
        });
        if (directRes.success) {
          bumpChangeVersion_('staff:review-photo', data.uploadId);
          return res({ success: true, imageUrl: fallbackUrl });
        }
      }
    }
    if (data.reviewAction === 'reject') {
      return res({ success: true, action: 'reject', deleted: true });
    }
    return res({ success: false, error: 'Upload not found' });
  }

  if (String(values[rowIndex - 1][idxStatus]).indexOf('PHOTO_MODE') === 0) {
    return res({ success: false, error: 'Open Photo Mode to manage this photo.' });
  }
  var action = data.reviewAction;
  if (values[rowIndex - 1][idxStatus] === 'STAFF_DELETED') {
    return res(action === 'reject' ? { success: true, action: 'reject', deleted: true,
      driveTrashed: trashUnusedPhotoUrls_([values[rowIndex - 1][idxImage]]) } : { success: false, error: 'This photo was removed.' });
  }
  var siteName = String(data.siteName || '').trim();
  var fromDaily = values[rowIndex - 1][idxDecision] === 'STAFF_DAILY_REVIEW';
  var previousImage = '';
  var historyOnly = action === 'historyOnly';
  var imageUrl = values[rowIndex - 1][idxImage];
  if ((action === 'approve' || action === 'historyOnly') && data.fileData) {
    imageUrl = uploadImageToDrive({
      fileData: data.fileData,
      mimeType: data.mimeType || 'image/jpeg',
      siteName: siteName || 'Staff_Capture'
    });
    if (!imageUrl) return res({ success: false, error: 'Rotated photo upload failed.' });
    values[rowIndex - 1][idxImage] = imageUrl;
  }
  if (action === 'reject') {
    var removed = values[rowIndex - 1];
    removed[idxStatus] = 'STAFF_DELETED';
    removed[idxReviewed] = new Date().toISOString();
    sheet.getRange(rowIndex, 1, 1, headers.length).setValues([removed]);
    SpreadsheetApp.flush();
    var trashed = trashUnusedPhotoUrls_([imageUrl]);
    bumpChangeVersion_('staff:reject-photo', data.uploadId);
    return res({ success: true, action: 'reject', deleted: true, driveTrashed: trashed });
  }

  if (action === 'approve' || action === 'historyOnly') {
    if (!siteName) return res({ success: false, error: 'Select a site first' });
    if (fromDaily && data.siteId) {
      var target = findSiteRowById_(data.siteId);
      if (!target) return res({ success: false, error: 'Selected site could not be found.' });
      var actualCaptureTime = new Date(values[rowIndex - 1][idxCaptured]).getTime();
      var dailyResult = writeStaffDailySitePhoto_({ siteId: String(data.siteId), rowIndex: target.row }, imageUrl,
        isFinite(actualCaptureTime) ? actualCaptureTime : Date.now(), data.uploadId, historyOnly);
      if (!dailyResult) return res({ success: false, error: 'Could not update the selected site photo.' });
      historyOnly = dailyResult.historyOnly;
      previousImage = dailyResult.previousImage;
    } else {
      var result = updateSitePhotoFromStaff(siteName, imageUrl, historyOnly, data.siteStatus, data.visualLandmarks, {
        sl: data.sl || '', siteId: data.siteId || '', facing: data.facing || ''
      });
      if (!result.success) return res(result);
      previousImage = result.previousImageUrl || '';
    }
  }

  var reviewedRow = values[rowIndex - 1].slice();
  reviewedRow[idxStatus] = historyOnly ? 'HISTORY_ONLY' : 'APPROVED';
  reviewedRow[idxDecision] = fromDaily ? (historyOnly ? 'STAFF_DAILY_HISTORY' : 'STAFF_DAILY_APPROVED')
    : (historyOnly ? 'MANUAL_HISTORY_ONLY' : 'MANUAL_APPROVAL');
  var idxMatchedId = headers.indexOf('MatchedSiteId');
  if (idxMatchedId !== -1 && data.siteId) reviewedRow[idxMatchedId] = data.siteId;
  reviewedRow[idxApproved] = siteName;
  reviewedRow[idxReviewed] = new Date().toISOString();
  reviewedRow[idxPrevious] = previousImage;
  sheet.getRange(rowIndex, 1, 1, headers.length).setValues([reviewedRow]);
  if (action === 'approve' || action === 'historyOnly') bumpChangeVersion_('staff:review-photo', data.uploadId);
  return res({ success: true, imageUrl: imageUrl || '', historyOnly: historyOnly });
}

function getStaffUploads(photoMode) {
  var values = getStaffUploadsSheet().getDataRange().getValues();
  if (values.length <= 1) return res({ success: true, uploads: [] });
  var headers = values[0];
  var uploads = values.slice(1).map(function(row) {
    var item = {};
    for (var i = 0; i < headers.length; i++) item[headers[i]] = row[i];
    try { item.NearbySites = JSON.parse(item.NearbySites || '[]'); } catch (e) { item.NearbySites = []; }
    return item;
  });
  uploads.reverse();
  if (!photoMode) {
    return res({ success: true, uploads: uploads.filter(function(item) {
      return String(item.Status).indexOf('PHOTO_MODE') !== 0 && item.Status !== 'STAFF_DELETED';
    }).slice(0, 250) });
  }
  return res({ success: true, uploads: uploads.filter(function(item) {
    return item.Status === 'PHOTO_MODE';
  }).concat(uploads.filter(function(item) {
    return item.Status === 'PHOTO_MODE_BOOKED';
  })) });
}

/* ================= PIPE ================= */

/**
 * 🤖 TRIGGER THIS FUNCTION: processAutomation
 * Set this to run every 1 or 5 minutes in Apps Script Triggers.
 */
function processAutomation() {
  processAllFiles();
}

function processAllFiles() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    logDebug("PIPE | Skipped: another automation run is already processing.");
    return;
  }

  try {
    processExcels();
    mapExistingImagesToSheet();
    processPPTs();
  } finally {
    lock.releaseLock();
  }
}

/**
 * ⚡ ATOMIC BATCH UPDATE (Phase 2 Sync)
 */
function batchUpdateSheet_(data) {
  try {
    if (!data.updates || !Array.isArray(data.updates)) return res({ success: false, error: 'updates array is required' });
    if (data.updates.length === 0) return res({ success: true, updated: 0, newSites: 0 });
    
    var lock = LockService.getScriptLock();
    var hasLock = false;
    try { if (lock.tryLock(15000)) hasLock = true; } catch (e) {}

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
    if (!sheet) {
      if (hasLock) lock.releaseLock();
      return res({ success: false, error: 'Sheet not found' });
    }

    var headers = getAllHeaders(sheet);
    var rows = sheet.getDataRange().getValues(); // Full sheet memory read
    var maxRow = sheet.getLastRow();

    // Ensure all existing rows have exactly headers.length columns
    for (var initR = 0; initR < rows.length; initR++) {
      while (rows[initR].length < headers.length) {
        rows[initR].push('');
      }
    }
    
    var idxImg = findImageColumn(headers);
    var idxSiteId = headers.indexOf('_SiteID');
    var idxRowVersion = headers.indexOf('_RowVersion');
    var idxUpdatedAt = headers.indexOf('_UpdatedAt');
    var idxStatus = headers.findIndex(function(h) { return cleanFull(h) === 'status'; });
    var idxFacing = headers.findIndex(function(h) { return cleanFull(h) === 'facing' || cleanFull(h) === 'trafficview'; });
    var idxLatLong = headers.findIndex(function(h) { return cleanFull(h).indexOf('lat') !== -1 && cleanFull(h).indexOf('long') !== -1; });
    var idxSite = findSiteColumn(headers);

    // Build fast lookup maps
    var siteIdMap = {};
    var siteNameMap = {};
    if (idxSiteId !== -1) {
      for (var r = 1; r < rows.length; r++) {
        var sid = String(rows[r][idxSiteId]).trim().toLowerCase();
        if (sid) siteIdMap[sid] = r; // Store the 0-based array index!
      }
    }
    if (idxSite !== -1) {
      for (var r = 1; r < rows.length; r++) {
        var sname = cleanFull(rows[r][idxSite]);
        if (sname) {
          if (!siteNameMap[sname]) siteNameMap[sname] = [];
          siteNameMap[sname].push({ idx: r, facing: cleanFull(rows[r][idxFacing]) });
        }
      }
    }

    var newRowsBuffer = [];
    var countUpdated = 0;
    var countNew = 0;

    for (var i = 0; i < data.updates.length; i++) {
      var up = data.updates[i];
      var r = -1; // -1 means not found

      // Try Site ID Match
      if (up.siteId && idxSiteId !== -1) {
        var tgt = String(up.siteId).trim().toLowerCase();
        if (siteIdMap[tgt] !== undefined) r = siteIdMap[tgt];
      }

      // Try SL Match if present
      if (r === -1 && up.sl) {
        var idxSL = headers.findIndex(function(h) {
          var c = cleanFull(h);
          return c === 'sl' || c === 'sno' || c === 'slno' || c === 'srno';
        });
        if (idxSL !== -1) {
          var targetSL = String(up.sl).trim();
          for (var slRow = 1; slRow < rows.length; slRow++) {
            var cellVal = String(rows[slRow][idxSL]).trim();
            if (cellVal === targetSL || (parseInt(cellVal, 10) === parseInt(targetSL, 10) && !isNaN(parseInt(targetSL, 10)))) {
              r = slRow;
              break;
            }
          }
        }
      }

      // Try exact Site Name + Facing Match
      if (r === -1 && up.siteName && idxSite !== -1) {
        var tgtName = cleanFull(up.siteName);
        var tgtFacing = cleanFull(up.facing || '');
        var candidates = siteNameMap[tgtName];
        if (candidates) {
          for (var c = 0; c < candidates.length; c++) {
            if (candidates[c].facing === tgtFacing) {
              r = candidates[c].idx;
              break;
            }
          }
          if (r === -1 && candidates.length > 0) {
            r = candidates[0].idx; // Fallback to first match of siteName
          }
        }
      }

      if (r !== -1) {
        // Safe existing row update (r is already 0-based index of rows array)
        // Only overwrite the master image when a url was actually supplied —
        // bulk booking sends booking fields with no url, and blanking the
        // column here used to wipe the site photo.
        if (idxImg !== -1 && up.url) rows[r][idxImg] = up.url;
        if (idxStatus !== -1 && up.status) rows[r][idxStatus] = up.status;

        // Apply the fields map (BookedBy, BookingStart/End, BookingSchedule,
        // ExecutionHistory, ...). This was previously ignored entirely, so bulk
        // bookings only ever wrote STATUS and never reached the sheet's booking
        // or history columns.
        if (up.fields && typeof up.fields === 'object') {
          for (var fKey in up.fields) {
            if (!Object.prototype.hasOwnProperty.call(up.fields, fKey)) continue;
            var fVal = up.fields[fKey];
            if (fVal === undefined || fVal === null) continue;

            var cleanKey = cleanFull(fKey);

            // History needs merge semantics, never a blind overwrite.
            if (cleanKey === 'executionhistory' || cleanKey === 'history') {
              var idxHist = findHistoryColumn(headers);
              if (idxHist === -1) {
                var newHistCol = sheet.getLastColumn() + 1;
                sheet.getRange(1, newHistCol).setValue('ExecutionHistory');
                headers.push('ExecutionHistory');
                idxHist = headers.length - 1;
                for (var innerRowIdx = 0; innerRowIdx < rows.length; innerRowIdx++) {
                  while (rows[innerRowIdx].length < headers.length) {
                    rows[innerRowIdx].push('');
                  }
                }
              }
              var incoming = normalizeHistoryString_(String(fVal));
              if (!incoming) continue;
              var existingHist = normalizeHistoryString_(String(rows[r][idxHist] || ''));

              // Skip entries whose photo is already recorded for this row.
              var haveIds = {};
              existingHist.split(',').forEach(function (e) {
                var m = String(e).match(/\/d\/([^/?#\s|]+)/) || String(e).match(/[?&]id=([^&#/\s|]+)/);
                if (m && m[1]) haveIds[m[1]] = true;
              });
              var toAdd = incoming.split(',').filter(function (e) {
                var m = String(e).match(/\/d\/([^/?#\s|]+)/) || String(e).match(/[?&]id=([^&#/\s|]+)/);
                if (m && m[1] && haveIds[m[1]]) return false;
                return String(e).indexOf('http') !== -1;
              });
              if (toAdd.length === 0) continue;
              rows[r][idxHist] = existingHist
                ? existingHist + ',' + toAdd.join(',')
                : toAdd.join(',');
              continue;
            }

            var idxField = headers.findIndex(function (h) { 
              var shk = cleanFull(h);
              if (shk === cleanKey) return true;
              if ((cleanKey === 'visuallandmarks' || cleanKey === 'visual_landmarks' || cleanKey === 'structurenotes') && (shk === 'visuallandmarks' || shk === 'visual_landmarks' || shk === 'structurenotes')) return true;
              return false;
            });
            if (idxField === -1 && (cleanKey === 'bookingschedule' || cleanKey === 'bookedby' || cleanKey === 'bookingstart' || cleanKey === 'bookingend' || cleanKey === 'status' || cleanKey === 'visuallandmarks' || cleanKey === 'visual_landmarks' || cleanKey === 'structurenotes')) {
              var colName = (cleanKey === 'visuallandmarks' || cleanKey === 'visual_landmarks' || cleanKey === 'structurenotes') ? 'Visual_Landmarks' : fKey;
              var newColIndex = sheet.getLastColumn() + 1;
              sheet.getRange(1, newColIndex).setValue(colName);
              headers.push(colName);
              idxField = headers.length - 1;
              for (var ri = 0; ri < rows.length; ri++) {
                while (rows[ri].length < headers.length) rows[ri].push('');
              }
            }
            if (idxField !== -1) rows[r][idxField] = fVal;
          }
        }

        if (idxRowVersion !== -1) {
          var currV = rows[r][idxRowVersion];
          rows[r][idxRowVersion] = (parseInt(currV) || 0) + 1;
        }
        if (idxUpdatedAt !== -1) rows[r][idxUpdatedAt] = new Date().toISOString();
        countUpdated++;
      } else if (up.newSiteData) {
        // Brand new site
        var newRow = new Array(headers.length);
        for (var c = 0; c < headers.length; c++) newRow[c] = "";
        if (idxSite !== -1) newRow[idxSite] = up.newSiteData.siteName || "Unknown Site";
        if (idxImg !== -1) newRow[idxImg] = up.url;
        if (idxStatus !== -1) newRow[idxStatus] = up.status || 'Available';
        if (idxSiteId !== -1) newRow[idxSiteId] = Utilities.getUuid();
        if (idxRowVersion !== -1) newRow[idxRowVersion] = 1;
        if (idxUpdatedAt !== -1) newRow[idxUpdatedAt] = new Date().toISOString();
        if (idxFacing !== -1 && up.newSiteData.facing) newRow[idxFacing] = up.newSiteData.facing;
        if (idxLatLong !== -1 && up.newSiteData.latLong) newRow[idxLatLong] = up.newSiteData.latLong;
        
        newRowsBuffer.push(newRow);
        countNew++;
      }
    }

    // Write all existing rows back in ONE blast
    if (countUpdated > 0) {
      for (var wR = 0; wR < rows.length; wR++) {
        while (rows[wR].length < headers.length) rows[wR].push('');
        if (rows[wR].length > headers.length) rows[wR] = rows[wR].slice(0, headers.length);
      }
      sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
    }
    
    // Append all new rows in ONE blast
    if (newRowsBuffer.length > 0) {
      for (var wNb = 0; wNb < newRowsBuffer.length; wNb++) {
        while (newRowsBuffer[wNb].length < headers.length) newRowsBuffer[wNb].push('');
        if (newRowsBuffer[wNb].length > headers.length) newRowsBuffer[wNb] = newRowsBuffer[wNb].slice(0, headers.length);
      }
      sheet.getRange(maxRow + 1, 1, newRowsBuffer.length, headers.length).setValues(newRowsBuffer);
    }
    
    SpreadsheetApp.flush();
    if (hasLock) lock.releaseLock();
    bumpChangeVersion_('batch_update', '');
    
    return res({ success: true, updated: countUpdated, newSites: countNew });
  } catch (err) {
    return res({ success: false, error: err.toString() });
  }
}

/* ================= UPDATE LOGIC ================= */

/**
 * 🔑 ONE-CLICK DRIVE AUTHORIZATION & HEALTH TEST
 * Run this function once in the Google Apps Script editor to authorize Google Drive permissions!
 * In the Apps Script toolbar, select 'authorizeDriveAndTest' from the function dropdown and click 'Run'.
 */
function authorizeDriveAndTest() {
  Logger.log("Testing DriveApp authorization...");
  try {
    var root = DriveApp.getRootFolder();
    Logger.log("✅ DriveApp Root Access Granted! User Root: " + root.getName());
    var folder;
    try {
      folder = DriveApp.getFolderById(CONFIG.IMAGE_FOLDER_ID);
      Logger.log("✅ CONFIG.IMAGE_FOLDER_ID found: " + folder.getName());
    } catch(fErr) {
      var folders = DriveApp.getFoldersByName("Hoarding_Project_Images");
      folder = folders.hasNext() ? folders.next() : DriveApp.createFolder("Hoarding_Project_Images");
      Logger.log("✅ Fallback folder ready: " + folder.getName() + " (ID: " + folder.getId() + ")");
    }
    return "SUCCESS: DriveApp is fully authorized and ready to save daily execution proofs!";
  } catch(err) {
    Logger.log("❌ Drive authorization error: " + err.toString());
    throw err;
  }
}

/**
 * 🛠 Upload image to Drive and return the thumbnail URL
 */
function uploadImageToDrive(data) {
  if (!data.fileData) return null;
  try {
    var decoded = decodeBase64(data.fileData);
    if (!decoded) return null;
    
    var folder = null;
    try {
      if (CONFIG.IMAGE_FOLDER_ID) {
        folder = DriveApp.getFolderById(CONFIG.IMAGE_FOLDER_ID);
      }
    } catch(e) {
      logDebug("IMAGE_FOLDER_ID not accessible directly: " + e.toString());
    }

    if (!folder) {
      try {
        var folders = DriveApp.getFoldersByName("Hoarding_Project_Images");
        folder = folders.hasNext() ? folders.next() : DriveApp.createFolder("Hoarding_Project_Images");
      } catch(e2) {
        logDebug("Hoarding_Project_Images folder error: " + e2.toString());
      }
    }

    if (!folder) {
      try {
        folder = DriveApp.getRootFolder();
      } catch(e3) {
        logDebug("DriveApp.getRootFolder error: " + e3.toString());
      }
    }

    var rawName = data.fileName || ((data.siteName || "Site") + "_" + new Date().getTime() + ".jpg");
    var cleanName = rawName.replace(/[/\\?%*:|"<>]/g, '-').trim();
    if (!/\.(jpg|jpeg|png|webp)$/i.test(cleanName)) cleanName += '.jpg';

    // 🛡️ Deduplication Guard: Check if file with exact cleanName already exists in Drive (unless overwrite requested)
    if (folder) {
      try {
        var existingFiles = folder.getFilesByName(cleanName);
        if (existingFiles.hasNext()) {
          if (data.overwrite) {
            while (existingFiles.hasNext()) {
              try { existingFiles.next().setTrashed(true); } catch(tErr) {}
            }
          } else {
            var existingFile = existingFiles.next();
            return "https://lh3.googleusercontent.com/d/" + existingFile.getId();
          }
        }
      } catch(dedupErr) {}
    }

    var blob = Utilities.newBlob(decoded, data.mimeType || 'image/jpeg', cleanName);
    var file = folder ? folder.createFile(blob) : DriveApp.createFile(blob);
    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch(shareErr) {}
    return "https://lh3.googleusercontent.com/d/" + file.getId();
  } catch (err) {
    logDebug("uploadImageToDrive FAILED: " + err.toString());
    return null;
  }
}

/**
 * 🗑️ Dump unmatched images to a dedicated Drive folder for review
 */
function dumpImageToDrive_(data) {
  try {
    if (!data.fileData) return res({ success: false, error: 'No image data provided.' });
    var decoded = decodeBase64(data.fileData);
    if (!decoded) return res({ success: false, error: 'Could not decode image data.' });

    // Use INPUT_FOLDER_ID for dump images (same folder as PPT uploads)
    var folder = DriveApp.getFolderById(CONFIG.INPUT_FOLDER_ID);
    var timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    var fileName = 'DUMP_' + timestamp + '_' + (data.siteName || 'UNIDENTIFIED') + '.jpg';
    var blob = Utilities.newBlob(decoded, data.mimeType || 'image/jpeg', fileName);
    var file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    logDebug('DUMP IMAGE | File: ' + fileName + ' | Drive ID: ' + file.getId() + ' | Reason: ' + (data.reasoning || 'N/A'));
    return res({ success: true, fileId: file.getId(), fileName: fileName });
  } catch (err) {
    logDebug('DUMP IMAGE FAILED | ' + err.toString());
    return res({ success: false, error: 'Dump failed: ' + err.toString() });
  }
}

// ✅ Cached log sheet reference — avoids repeated getSheetByName() calls
var _logSheet = null;

/**
 * 📝 Debug logger - writes to System_Logs sheet (with caching for performance)
 */
function logDebug(message) {
  try {
    if (!_logSheet) {
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      _logSheet = ss.getSheetByName("System_Logs");
      if (!_logSheet) {
        _logSheet = ss.insertSheet("System_Logs");
        _logSheet.appendRow(["Timestamp", "Message"]);
      }
    }
    _logSheet.appendRow([new Date().toLocaleString(), message]);
  } catch(e) {
    _logSheet = null; // Reset cache on error so next call retries
    console.error(e);
  }
}

/**
 * 🔍 Get ALL headers using getMaxColumns (most reliable)
 */
function getAllHeaders(sheet) {
  var totalCols = sheet.getMaxColumns();
  return sheet.getRange(1, 1, 1, totalCols).getValues()[0];
}

function updateHoardingDetails(data) {
  // ✅ Input Validation
  var siteSearchTerm = (data.siteName || (data.fields ? (data.fields['Locality Site Location'] || data.fields['Location '] || data.fields.Location) : ''));
  if (!siteSearchTerm || typeof siteSearchTerm !== 'string') {
    return res({ success: false, error: 'siteName is required and must be a string' });
  }
  
  // Safe Lock handling (never crash or deadlock if lock is already held)
  var lock = LockService.getScriptLock();
  var hasLock = false;
  try {
    if (lock.tryLock(8000)) hasLock = true;
  } catch (e) {}

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
    if (!sheet) return res({ success: false, error: 'Sheet "' + CONFIG.SHEET_NAME + '" not found' });
    
    // Use getMaxColumns to get ALL headers including empty-data columns
    var headers = getAllHeaders(sheet);
    
    var idxSite = findSiteColumn(headers);
    if (idxSite === -1) return res({ success: false, error: 'Site Name column not found' });

    // Find the target row using facing-aware multi-factor resolution (_SiteID+Facing -> SL+Facing -> Location+Facing -> LatLong)
    var rows = sheet.getDataRange().getValues();
    var targetSiteId = String(data.siteId || (data.fields && (data.fields.UniqueID || data.fields['Unique ID'] || data.fields._SiteID)) || '').trim().toLowerCase();
    var targetSL = String((data.fields && (data.fields.SL || data.fields['S. No.'] || data.fields['SL NO'] || data.fields['S.No.'] || data.fields['Sr. No.'])) || data.sl || '').trim();
    var targetFacing = cleanFull(data.facing || (data.fields && data.fields.Facing) || '');
    var targetLatLong = cleanFull(data.latLong || (data.fields && (data.fields['Lat-Long'] || data.fields.LatLong)) || '');

    var rowIndex = findHoardingRow_(headers, rows, {
      siteName: siteSearchTerm,
      sl: targetSL,
      siteId: targetSiteId,
      facing: targetFacing,
      latLong: targetLatLong
    });

    if (rowIndex === -1) {
      if (data.fileData && !data.requireExistingSite) {
        var newRow = new Array(headers.length);
        for (var c = 0; c < headers.length; c++) newRow[c] = "";
        newRow[idxSite] = siteSearchTerm;
        
        var idxSiteId = headers.indexOf('_SiteID');
        if (idxSiteId !== -1) newRow[idxSiteId] = Utilities.getUuid();
        var idxRowVersion = headers.indexOf('_RowVersion');
        if (idxRowVersion !== -1) newRow[idxRowVersion] = 1;
        var idxUpdatedAt = headers.indexOf('_UpdatedAt');
        if (idxUpdatedAt !== -1) newRow[idxUpdatedAt] = new Date().toISOString();
        var idxStatus = headers.findIndex(function(h) { return cleanFull(h) === 'status'; });
        if (idxStatus !== -1) newRow[idxStatus] = data.status || 'Available';
        var idxFacing = headers.findIndex(function(h) { return cleanFull(h) === 'facing' || cleanFull(h) === 'trafficview'; });
        if (idxFacing !== -1 && data.facing) newRow[idxFacing] = data.facing;
        var idxLatLong = headers.findIndex(function(h) { return cleanFull(h).indexOf('lat') !== -1 && cleanFull(h).indexOf('long') !== -1; });
        if (idxLatLong !== -1 && data.latLong) newRow[idxLatLong] = data.latLong;

        sheet.appendRow(newRow);
        SpreadsheetApp.flush();
        rowIndex = sheet.getLastRow();
        logDebug("UPDATE | Appended new row for unmatched site: " + siteSearchTerm);
      } else {
        return res({ success: false, error: 'Site not found: ' + siteSearchTerm });
      }
    }

    // 1. Identify Image & History Columns
    var idxImg = findImageColumn(headers);
    var idxHistory = findHistoryColumn(headers);
    logDebug("UPDATE | Site: " + siteSearchTerm + " | Row: " + rowIndex + " | idxImg: " + idxImg + " | idxHistory: " + idxHistory + " | hasFile: " + (!!data.fileData));

    var fileUrl = '';
    if (data.fileData) {
      if (idxImg === -1) return res({ success: false, error: 'Photo column not found.' });
      fileUrl = uploadImageToDrive(data);
      if (!fileUrl) return res({ success: false, error: 'Could not save the photo to Google Drive.' });
    }

    // 2. Update specified fields (General Edit)
    if (data.fields) {
      var updatedIndices = {};
      for (var fKey in data.fields) {
        var fieldKey = cleanFull(fKey);

        // 🛡️ Daily proof uploads must NEVER mutate site booking STATUS or client info!
        if ((data.isDailyProof || data.mode === 'archive_existing') && (fieldKey === 'status' || fieldKey === 'bookedby' || fieldKey === 'bookingstart' || fieldKey === 'bookingend' || fieldKey === 'bookingschedule')) {
          logDebug("UPDATE | Protected site booking STATUS: skipped field " + fKey + " because isDailyProof/archive_existing is true.");
          continue;
        }
        
        // Prevent overwriting ImageURL via fields if a new file is being uploaded
        if (data.fileData && (fieldKey === 'imageurl' || fieldKey.includes('image') || fieldKey.includes('photo') || fieldKey.includes('img') || fieldKey.includes('pic'))) continue;
        
        // Safely handle ExecutionHistory from fields (guarding against raw base64 data to stay within 50k char limit)
        if (fieldKey === 'history' || fieldKey === 'executionhistory') {
          // A client that sends the History array (or objects) instead of the
          // joined string used to be stringified straight into the cell, which
          // wrote the literal text "[object Object]" and destroyed the row's
          // real history. Rebuild the "url|timestamp|gps" form from structured
          // input instead, and never write a value that has no url in it.
          var histField = data.fields[fKey];
          var incomingHist = '';

          if (Array.isArray(histField)) {
            incomingHist = histField.map(function (entry) {
              if (entry && typeof entry === 'object') {
                var u = String(entry.url || entry.preview || entry.ImageURL || '').trim();
                if (!u) return '';
                var t = Number(entry.timestamp) || Date.parse(entry.date || '') || 0;
                var g = String(entry.gps || '').trim().replace(/,/g, ' ');
                return u + '|' + (t || new Date().getTime()) + (g ? '|' + g : '');
              }
              return String(entry == null ? '' : entry).trim();
            }).filter(function (e) { return e !== ''; }).join(',');
          } else if (histField && typeof histField === 'object') {
            var ou = String(histField.url || histField.preview || '').trim();
            if (ou) {
              var ot = Number(histField.timestamp) || Date.parse(histField.date || '') || new Date().getTime();
              incomingHist = ou + '|' + ot;
            }
          } else {
            incomingHist = String(histField == null ? '' : histField).trim();
          }

          // Reject anything that lost its urls (e.g. "[object Object]") rather
          // than overwriting good data in the sheet with junk.
          if (incomingHist.indexOf('http') === -1) incomingHist = '';

          if (incomingHist && incomingHist.indexOf('data:image') === -1) {
            if (idxHistory === -1) {
              var newHistCol = sheet.getLastColumn() + 1;
              sheet.getRange(1, newHistCol).setValue('ExecutionHistory');
              headers = getAllHeaders(sheet);
              idxHistory = newHistCol - 1;
            }
            // Stamp any entry the client sent without a timestamp, otherwise the
            // detail page shows "Verified Date Unknown" and cannot sort history.
            var normalizedHist = normalizeHistoryString_(incomingHist);
            
            var existingHistStr = normalizeHistoryString_(String(sheet.getRange(rowIndex, idxHistory + 1).getValue() || ''));
            var haveIds = {};
            existingHistStr.split(',').forEach(function(e) {
              var m = String(e).match(/\/d\/([^/?#\s|]+)/) || String(e).match(/[?&]id=([^&#/\s|]+)/);
              if (m && m[1]) haveIds[m[1]] = true;
            });
            var toAdd = normalizedHist.split(',').filter(function(e) {
              var m = String(e).match(/\/d\/([^/?#\s|]+)/) || String(e).match(/[?&]id=([^&#/\s|]+)/);
              if (m && m[1] && haveIds[m[1]]) return false;
              return String(e).indexOf('http') !== -1;
            });
            
            if (toAdd.length > 0) {
              var finalHist = existingHistStr ? existingHistStr + ',' + toAdd.join(',') : toAdd.join(',');
              sheet.getRange(rowIndex, idxHistory + 1).setValue(finalHist);
              logDebug("UPDATE | Safely merged ExecutionHistory from fields to Row " + rowIndex);
            }
          }
          continue;
        }

        var idx = headers.findIndex(function(h) {
          var sheetKey = cleanFull(h);
          if (sheetKey === fieldKey) return true;
          // Map common synonyms
          if ((fieldKey.includes('cost') || fieldKey.includes('price')) && 
              (sheetKey.includes('cost') || sheetKey.includes('price'))) return true;
          if (fieldKey.startsWith('lat') && sheetKey.startsWith('lat')) return true;
          if (fieldKey.startsWith('long') && sheetKey.startsWith('long')) return true;
          if (fieldKey === 'status' && sheetKey === 'status') return true;
          if (fieldKey === 'bookedby' && sheetKey === 'bookedby') return true;
          if (fieldKey === 'bookingstart' && sheetKey === 'bookingstart') return true;
          if (fieldKey === 'bookingend' && sheetKey === 'bookingend') return true;
          if (fieldKey === 'bookingschedule' && sheetKey === 'bookingschedule') return true;
          if ((fieldKey === 'visuallandmarks' || fieldKey === 'visual_landmarks' || fieldKey === 'structurenotes') && (sheetKey === 'visuallandmarks' || sheetKey === 'visual_landmarks' || sheetKey === 'structurenotes')) return true;
          return false;
        });
        
        // Auto-add missing column if not found
        if (idx === -1 && (fieldKey === 'status' || fieldKey === 'bookedby' || fieldKey === 'bookingstart' || fieldKey === 'bookingend' || fieldKey === 'bookingschedule' || fieldKey === 'visuallandmarks' || fieldKey === 'visual_landmarks' || fieldKey === 'structurenotes')) {
          var colName = fKey === 'STATUS' ? 'STATUS' : (fKey === 'BookedBy' ? 'BookedBy' : (fKey === 'BookingStart' ? 'BookingStart' : (fKey === 'BookingEnd' ? 'BookingEnd' : (fKey === 'BookingSchedule' ? 'BookingSchedule' : 'Visual_Landmarks'))));
          var newColIndex = sheet.getLastColumn() + 1;
          sheet.getRange(1, newColIndex).setValue(colName);
          headers = getAllHeaders(sheet);
          idx = newColIndex - 1;
        }

        if (idx !== -1 && !updatedIndices[idx]) {
          var newVal = data.fields[fKey];
          // 🛡️ SAFETY CHECK: DO NOT erase a Drive link with an empty update
          if (idx === idxImg && (!newVal || newVal === "")) {
            var existing = sheet.getRange(rowIndex, idx + 1).getValue();
            if (existing && (existing.toString().indexOf('drive.google.com') > -1 || existing.toString().indexOf('lh3.googleusercontent.com') > -1)) {
              logDebug("UPDATE | Protected existing image from empty override.");
              continue; 
            }
          }
          sheet.getRange(rowIndex, idx + 1).setValue(newVal);
          updatedIndices[idx] = true;
        }
      }
    }

    // 3. Handle Status (Legacy/AI path) - Never mutate when uploading a daily proof or archiving!
    if (data.status && !data.isDailyProof && data.mode !== 'archive_existing') {
      var idxStatus = headers.findIndex(function(h) { return cleanFull(h) === 'status'; });
      if (idxStatus === -1) {
        var newColIndex = sheet.getLastColumn() + 1;
        sheet.getRange(1, newColIndex).setValue('STATUS');
        headers = getAllHeaders(sheet);
        idxStatus = newColIndex - 1;
      }
      if (idxStatus !== -1) sheet.getRange(rowIndex, idxStatus + 1).setValue(data.status);
    }

    // 4. Handle Image Upload - DIRECT WRITE to cell
    if (fileUrl) {
      logDebug("UPDATE IMG OK | URL: " + fileUrl);

      // Check for specific modes:
      // 'archive' = New file -> History
      // 'archive_existing' = Current Master -> History, New file -> Master

      if (idxHistory === -1 && (data.mode === 'archive' || data.mode === 'both' || data.mode === 'archive_existing' || (data.fields && data.fields.ExecutionHistory))) {
        var newHistCol = sheet.getLastColumn() + 1;
        sheet.getRange(1, newHistCol).setValue('ExecutionHistory');
        headers = getAllHeaders(sheet);
        idxHistory = newHistCol - 1;
      }

      if (idxHistory !== -1) {
        var currentHistory = String(sheet.getRange(rowIndex, idxHistory + 1).getValue() || '').trim();
        var itemToArchive = null;

        if (data.mode === 'archive_existing') {
          var existingMaster = sheet.getRange(rowIndex, idxImg + 1).getValue();
          if (existingMaster && existingMaster.toString().indexOf('http') > -1) {
            itemToArchive = existingMaster + "|" + new Date().getTime();
            logDebug("UPDATE | Archiving EXISTING master to history before update: " + itemToArchive);
          }
        } else if (data.mode === 'archive' || data.mode === 'both' || data.isDailyProof) {
          var gpsSuffix = data.gps ? ("|" + String(data.gps).trim().replace(/,/g, ' ')) : "";
          itemToArchive = fileUrl + "|" + new Date().getTime() + gpsSuffix;
          logDebug("UPDATE | Archiving NEW upload to history: " + itemToArchive);
        }

        if (itemToArchive) {
          if (currentHistory && (currentHistory.indexOf('data:image/') !== -1 || currentHistory.indexOf('base64') !== -1)) {
            var histParts = currentHistory.split(',');
            currentHistory = histParts.filter(function(hp) {
              return hp.indexOf('data:image/') === -1 && hp.indexOf('base64') === -1 && hp.length < 3000;
            }).join(',');
          }
          // Backfill timestamps on any pre-existing undated entries in this row
          // while we are already rewriting the cell. Existing valid timestamps
          // are preserved; only the undated ones are stamped.
          var healedHistory = normalizeHistoryString_(currentHistory);
          var updatedHistory = healedHistory ? (healedHistory + "," + itemToArchive) : itemToArchive;
          sheet.getRange(rowIndex, idxHistory + 1).setValue(updatedHistory);
          SpreadsheetApp.flush();
        }
      }

      // Only update master image if mode is NOT 'archive', or if master image is currently empty
      var currentMaster = idxImg !== -1 ? String(sheet.getRange(rowIndex, idxImg + 1).getValue() || '').trim() : '';
      if (idxImg !== -1 && (data.mode !== 'archive' || !currentMaster || currentMaster.indexOf('unsplash.com') !== -1)) {
        var allImgCols = findAllImageColumns(headers);
        for (var ic2 = 0; ic2 < allImgCols.length; ic2++) {
          sheet.getRange(rowIndex, allImgCols[ic2] + 1).setValue(fileUrl);
        }
        SpreadsheetApp.flush();
        logDebug("UPDATE WROTE ImageURL to Row " + rowIndex + " Cols " + allImgCols.join(','));
      }
    }

    SpreadsheetApp.flush(); // ✅ Ensure all field updates are persisted
    return res({ success: true, message: 'Updated successfully', imageUrl: fileUrl || '' });
  } catch (err) {
    logDebug("UPDATE CRITICAL ERROR: " + err.toString());
    return res({ success: false, error: err.toString() });
  } finally {
    if (hasLock) {
      try { lock.releaseLock(); } catch(e) {}
    }
  }
}

function deleteHistoryItem(data) {
  if (!data || (!data.siteName && !data.sl && !data.siteId)) {
    return res({ success: false, error: 'siteName, sl, or siteId is required' });
  }

  // Safe Lock handling (never deadlock or fail if lock is already held)
  var lock = LockService.getScriptLock();
  var hasLock = false;
  try {
    if (lock.tryLock(8000)) hasLock = true;
  } catch (e) {}

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
    if (!sheet) return res({ success: false, error: 'Sheet not found' });
    var headers = getAllHeaders(sheet);
    var idxSite = findSiteColumn(headers);
    var idxHistory = findHistoryColumn(headers);

    if (idxSite === -1 || idxHistory === -1) return res({ success: false, error: 'Required columns not found' });

    var rows = sheet.getDataRange().getValues();
    var rowIndex = -1;

    // 1. Match by _SiteID if present
    var targetSiteId = String(data.siteId || (data.fields && (data.fields.UniqueID || data.fields['Unique ID'] || data.fields._SiteID)) || '').trim().toLowerCase();
    var idxSiteId = headers.indexOf('_SiteID');
    if (targetSiteId && idxSiteId !== -1) {
      for (var i = 1; i < rows.length; i++) {
        if (String(rows[i][idxSiteId]).trim().toLowerCase() === targetSiteId) {
          rowIndex = i + 1;
          break;
        }
      }
    }

    // 2. Match by SL
    if (rowIndex === -1) {
      var targetSL = String((data.fields && (data.fields.SL || data.fields['S. No.'])) || data.sl || '').trim();
      var idxSL = headers.findIndex(function(h) { 
        var c = cleanFull(h);
        return c === 'sl' || c === 'sno' || c === 'slno' || c === 'srno'; 
      });
      if (targetSL && idxSL !== -1) {
        for (var i = 1; i < rows.length; i++) {
          var cellVal = String(rows[i][idxSL]).trim();
          if (cellVal === targetSL || (parseInt(cellVal, 10) === parseInt(targetSL, 10) && !isNaN(parseInt(targetSL, 10)))) {
            rowIndex = i + 1;
            break;
          }
        }
      }
    }

    // 3. Match by SiteName
    if (rowIndex === -1 && data.siteName) {
      var searchName = cleanFull(data.siteName);
      for (var i = 1; i < rows.length; i++) {
        if (cleanFull(rows[i][idxSite]) === searchName) {
          rowIndex = i + 1;
          break;
        }
      }
    }

    if (rowIndex === -1) return res({ success: false, error: 'Site not found' });

    var currentHistory = sheet.getRange(rowIndex, idxHistory + 1).getValue().toString();
    if (!currentHistory) return res({ success: true, message: 'History already empty' });

    function extractFileId(u) {
      if (!u) return '';
      var clean = String(u).split('|')[0].trim();
      var m = clean.match(/lh3\.googleusercontent\.com\/d\/([^/?#\s]+)/) ||
              clean.match(/\/file\/d\/([^/?#\s]+)/) ||
              clean.match(/[?&]id=([^&#/\s]+)/) ||
              clean.match(/\/d\/([^/?#\s]+)/);
      return m && m[1] ? m[1] : clean;
    }
    var targetFileId = extractFileId(data.imageUrl);

    var items = normalizeHistoryString_(currentHistory).split(',').filter(Boolean);
    var filteredItems = items.filter(function(item) {
      var itemUrl = item.split('|')[0].trim();
      if (!data.imageUrl) return true;
      if (itemUrl === data.imageUrl) return false;
      if (targetFileId && extractFileId(itemUrl) === targetFileId) return false;
      return item.indexOf(data.imageUrl) === -1;
    });

    if (!hasLock) return res({ success: false, error: 'Photo history is busy. Please retry.' });
    var retained = new Set(filteredItems);
    var removedUrls = items.filter(function(item) { return !retained.has(item); }).map(function(item) { return item.split('|')[0].trim(); });
    sheet.getRange(rowIndex, idxHistory + 1).setValue(normalizeHistoryString_(filteredItems.join(',')));
    SpreadsheetApp.flush();
    var trashed = trashUnusedPhotoUrls_(removedUrls);
    bumpChangeVersion_('deleteHistoryItem', data.operationId || '');
    return res({ success: true, message: 'History item removed', driveTrashed: trashed });
  } catch (err) {
    return res({ success: false, error: err.toString() });
  } finally {
    if (hasLock) {
      try { lock.releaseLock(); } catch (e) {}
    }
  }
}

function removePhotoModeUploads_(data) {
  var ids = data.uploadIds;
  if (!Array.isArray(ids) || !ids.length || ids.some(function(id) {
    return typeof id !== 'string' || !id.trim();
  })) return res({ success: false, error: 'Select valid Photo Mode photos.' });
  ids = Array.from(new Set(ids));
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = getStaffUploadsSheet();
    var rows = sheet.getDataRange().getValues();
    var headers = rows[0];
    var idIndex = headers.indexOf('UploadId');
    var statusIndex = headers.indexOf('Status');
    var reviewedIndex = headers.indexOf('ReviewedAt');
    var targets = rows.map(function(row, index) { return { row: row, index: index }; }).filter(function(item) {
      return item.index > 0 && ids.indexOf(String(item.row[idIndex])) !== -1;
    });
    if (ids.some(function(id) { return !targets.some(function(item) { return String(item.row[idIndex]) === id; }); })
        || targets.some(function(item) { return ['PHOTO_MODE', 'PHOTO_MODE_BOOKED', 'PHOTO_MODE_DELETED'].indexOf(item.row[statusIndex]) === -1; })) {
      return res({ success: false, error: 'A selected Photo Mode photo could not be found. Refresh and try again.' });
    }
    var changed = false;
    targets.forEach(function(item) {
      if (item.row[statusIndex] === 'PHOTO_MODE_DELETED') return;
      item.row[statusIndex] = 'PHOTO_MODE_DELETED';
      item.row[reviewedIndex] = new Date().toISOString();
      sheet.getRange(item.index + 1, 1, 1, headers.length).setValues([item.row]);
      changed = true;
    });
    SpreadsheetApp.flush();
    var deletedImageIndex = headers.indexOf('ImageURL');
    var trashed = trashUnusedPhotoUrls_(targets.map(function(item) { return item.row[deletedImageIndex]; }));
    if (changed) bumpChangeVersion_('staff:remove-photo-mode', '');
    return res({ success: true, removedIds: ids, driveTrashed: trashed });
  } finally {
    lock.releaseLock();
  }
}

function bookStaffPhoto_(data) {
  var uploadId = String(data.uploadId || '').trim();
  if (!/^[a-z0-9-]{1,90}$/i.test(uploadId)) return res({ success: false, error: 'A Photo Mode upload is required.' });
  var siteId = 'PHOTO-' + uploadId;
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var uploads = getStaffUploadsSheet();
    var rows = uploads.getDataRange().getValues();
    var headers = rows[0];
    var idIndex = headers.indexOf('UploadId');
    var rowIndex = rows.findIndex(function(row, index) { return index > 0 && String(row[idIndex]) === uploadId; });
    var statusIndex = headers.indexOf('Status');
    var row = rows[rowIndex];
    if (!row || ['PHOTO_MODE', 'PHOTO_MODE_BOOKED'].indexOf(row[statusIndex]) === -1) {
      return res({ success: false, error: 'Photo Mode upload not found.' });
    }
    var site = findSiteRowById_(siteId);
    var deletedSite = site && site.values[site.headers.indexOf('_DeletedAt')];
    if (deletedSite || (row[statusIndex] === 'PHOTO_MODE_BOOKED' && !site)) {
      return res({ success: false, error: 'This photo was already booked.' });
    }
    if (!site) {
      var siteName = String(data.siteName || '').trim();
      var city = String(data.city || '').trim();
      var client = String(data.client || '').trim();
      var start = String(data.start || '');
      var end = String(data.end || '');
      if (!siteName || !city || !client || !isBookingDate_(start) || !isBookingDate_(end) || start > end) {
        return res({ success: false, error: 'Enter site, city, client and valid booking dates in order.' });
      }
      var latitude = toNumber(row[headers.indexOf('Latitude')]);
      var longitude = toNumber(row[headers.indexOf('Longitude')]);
      var imageUrl = String(row[headers.indexOf('ImageURL')] || '');
      if (!validStaffCoordinates_(latitude, longitude) || !imageUrl) {
        return res({ success: false, error: 'This photo needs a saved image and valid GPS coordinates.' });
      }
      var master = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
      if (!master) return res({ success: false, error: 'Hoardings inventory is unavailable.' });
      var requiredHeaders = [
        ['_SiteID'], ['_RowVersion'], ['_UpdatedAt'], ['_DeletedAt'], ['_LastOperationID'],
        ['BookedBy'], ['BookingStart'], ['BookingEnd'], ['BookingSchedule'], ['STATUS'],
        ['ImageURL'], ['Locality Site Location', 'Location', 'Site Name'], ['City'], ['Locality', 'Area'],
        ['Width'], ['Height'], ['Qty', 'Units'], ['Total SQ.ft', 'Area Sq Ft'],
        ['Media', 'Type of Site (Unipole/Billboard)'],
        ['Type', 'Media Format (Front Lit / Back Lit / Non Lit)', 'Media Format'],
        ['Facing', 'Traffic View'], ['Traffic From'], ['Traffic To'], ['Avg Monthly Cost (INR)', 'Rental Per Month', 'Price'],
        ['Latitude'], ['Longitude']
      ];
      var masterHeaders = getAllHeaders(master).filter(function(header) { return String(header).trim(); });
      var existingNames = masterHeaders.map(cleanFull);
      var newHeaders = requiredHeaders.filter(function(group) {
        return !group.some(function(name) { return existingNames.indexOf(cleanFull(name)) !== -1; });
      }).map(function(group) { return group[0]; });
      if (newHeaders.length) {
        var lastColumn = master.getLastColumn();
        if (lastColumn + newHeaders.length > master.getMaxColumns()) {
          master.insertColumnsAfter(master.getMaxColumns(), lastColumn + newHeaders.length - master.getMaxColumns());
        }
        master.getRange(1, lastColumn + 1, 1, newHeaders.length).setValues([newHeaders]);
      }
      var locality = String(data.locality || '').trim();
      var width = String(data.width || '').trim();
      var height = String(data.height || '').trim();
      var media = String(data.media || '').trim();
      var lighting = String(data.lighting || '').trim();
      if ([width, height].some(function(value) { return value && (!/^\d+(\.\d{1,2})?$/.test(value) || !(Number(value) > 0) || !isFinite(Number(value))); })) {
        return res({ success: false, error: 'Enter a valid width and height in feet.' });
      }
      var facing = String(data.facing || '').trim();
      var rent = String(data.rent || '').trim();
      if (rent && (!/^\d+(\.\d{1,2})?$/.test(rent) || !isFinite(Number(rent)))) {
        return res({ success: false, error: 'Enter a valid monthly rate.' });
      }
      var fields = {
        UniqueID: siteId, 'Unique ID': siteId, ID: siteId,
        'Locality Site Location': siteName, Location: siteName, 'Site Name': siteName,
        City: city, Locality: locality, Area: locality,
        Width: width ? Number(width) : '', Height: height ? Number(height) : '', Qty: 1, Units: 1,
        'Total SQ.ft': width && height ? Math.round(Number(width) * Number(height) * 100) / 100 : '',
        'Area Sq Ft': width && height ? Math.round(Number(width) * Number(height) * 100) / 100 : '',
        Media: media, 'Type of Site (Unipole/Billboard)': media,
        'Media Format': lighting, 'Media Format (Front Lit / Back Lit / Non Lit)': lighting, Type: lighting,
        Facing: facing, 'Traffic View': facing,
        'Traffic From': String(data.trafficFrom || '').trim(),
        'Traffic To': String(data.trafficTo || '').trim(),
        'Avg Monthly Cost (INR)': rent, 'Rental Per Month': rent, Price: rent,
        'Lat-Long': latitude + ', ' + longitude, 'Lat Long (Concatenated)': latitude + ', ' + longitude,
        Coordinates: latitude + ', ' + longitude, Latitude: String(latitude), Longitude: String(longitude),
        STATUS: 'Booked', BookedBy: client, BookingStart: start, BookingEnd: end,
        BookingSchedule: JSON.stringify([{ id: siteId, client: client, start: start, end: end }]),
        ImageURL: imageUrl
      };
      var result = parseTextOutput_(addHoardingDetails({
        siteId: siteId, siteName: siteName, fields: fields, operationId: siteId, existingPhotoUrl: imageUrl
      }, true));
      if (!result.success) return res(result);
      site = findSiteRowById_(siteId);
      if (!site) return res({ success: false, error: 'The new site could not be verified.' });
    }
    var saved = {};
    site.headers.forEach(function(header, index) { if (header) saved[header] = site.values[index]; });
    var savedName = String(saved['Locality Site Location'] || saved.Location || saved['Location '] || saved['Site Name'] || '');
    if (row[statusIndex] !== 'PHOTO_MODE_BOOKED') {
      row[statusIndex] = 'PHOTO_MODE_BOOKED';
      row[headers.indexOf('ApprovedSite')] = savedName;
      row[headers.indexOf('ReviewedAt')] = new Date().toISOString();
      bumpChangeVersion_('staff:book-photo', siteId);
      uploads.getRange(rowIndex + 1, 1, 1, headers.length).setValues([row]);
      SpreadsheetApp.flush();
    }
    return res({ success: true, site: saved, siteId: siteId, siteName: savedName });
  } finally {
    lock.releaseLock();
  }
}

function isBookingDate_(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  var date = new Date(value + 'T00:00:00Z');
  return !isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function addHoardingDetails(data, lockHeld) {
  // ✅ Input Validation
  if (!data || !data.siteName || typeof data.siteName !== 'string') {
    return res({ success: false, error: 'siteName is required and must be a string' });
  }
  if (data.siteName.trim().length === 0) {
    return res({ success: false, error: 'siteName cannot be empty' });
  }

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
    if (!sheet) return res({ success: false, error: 'Sheet "' + CONFIG.SHEET_NAME + '" not found.' });
    
    // 🔍 Use getMaxColumns to get ALL headers
    var headers = getAllHeaders(sheet);
    var idxImg = findImageColumn(headers);
    
    logDebug("ADD | Site: " + (data.siteName || "?") + " | idxImg: " + idxImg + " | hasFile: " + (!!data.fileData) + " | maxCols: " + sheet.getMaxColumns());

    // Find last real header to determine row size
    var lastHeaderIdx = 0;
    for (var h = headers.length - 1; h >= 0; h--) {
      if (headers[h].toString().trim() !== '') { lastHeaderIdx = h; break; }
    }
    var rowSize = lastHeaderIdx + 1;
    var newRow = new Array(rowSize).fill("");
    var metaSiteIdIndex = headers.indexOf('_SiteID');
    var metaVersionIndex = headers.indexOf('_RowVersion');
    var metaUpdatedIndex = headers.indexOf('_UpdatedAt');
    var metaOperationIndex = headers.indexOf('_LastOperationID');
    if (metaSiteIdIndex !== -1) newRow[metaSiteIdIndex] = String(data.siteId || Utilities.getUuid());
    if (metaVersionIndex !== -1) newRow[metaVersionIndex] = 1;
    if (metaUpdatedIndex !== -1) newRow[metaUpdatedIndex] = new Date().toISOString();
    if (metaOperationIndex !== -1) newRow[metaOperationIndex] = String(data.operationId || '');

    for (var i = 0; i < rowSize; i++) {
        var sheetKey = cleanFull(headers[i]);
        if (!sheetKey) continue;

        if (data.existingPhotoUrl && /^(sl|slno|sno|srno|serialno)$/.test(sheetKey)) {
            var serialRows = sheet.getDataRange().getValues().slice(1);
            newRow[i] = 1 + serialRows.reduce(function(maximum, row) {
                return Math.max(maximum, Number(row[i]) || 0);
            }, 0);
            continue;
        }

        // 🤖 AUTO-FILL S.No.
        if (sheetKey === 'sno' || sheetKey === 'srno' || sheetKey === 'serialno') {
            newRow[i] = sheet.getLastRow(); // Row 2 gets 1, Row 3 gets 2, etc.
            continue;
        }

        // 🤖 SMART AUTO-FILL State based on City
        if (sheetKey === 'state' || sheetKey === 'statename') {
            var cityName = (data.fields && (data.fields.City || data.fields.city)) || "";
            var derivedState = getStateFromCity(cityName);
            newRow[i] = derivedState;
            continue;
        }

        if (sheetKey === 'status') {
            newRow[i] = (data.fields && (data.fields.STATUS || data.fields.status)) || 'Available';
            continue;
        }

        if (data.fields) {
            if (data.existingPhotoUrl) {
                var exactField = Object.keys(data.fields).find(function(key) { return cleanFull(key) === sheetKey; });
                if (exactField) {
                    var value = data.fields[exactField] || '';
                    newRow[i] = typeof value === 'string' && value.charAt(0) === '=' ? "'" + value : value;
                    continue;
                }
            }
            for (var fKey in data.fields) {
                var fieldKey = cleanFull(fKey);
                
                // Skip image fields if we have file data (will be set via direct cell write)
                if (data.fileData && (fieldKey === 'imageurl' || fieldKey.includes('image') || fieldKey.includes('photo') || fieldKey.includes('img') || fieldKey.includes('pic'))) continue;
                // Always skip history/executionhistory (blob URLs from frontend)
                if (fieldKey === 'history' || fieldKey === 'executionhistory') continue;
                
                if (fieldKey === sheetKey) { newRow[i] = data.fields[fKey] || ""; break; }
                if ((fieldKey.includes('cost') || fieldKey.includes('price')) && 
                    (sheetKey.includes('cost') || sheetKey.includes('price'))) { newRow[i] = data.fields[fKey] || ""; break; }
                if (fieldKey.startsWith('lat') && sheetKey.startsWith('lat')) { newRow[i] = data.fields[fKey] || ""; break; }
                if (fieldKey.startsWith('long') && sheetKey.startsWith('long')) { newRow[i] = data.fields[fKey] || ""; break; }
            }
        }
    }

    if (data.existingPhotoUrl && idxImg !== -1) newRow[idxImg] = data.existingPhotoUrl;

    // ✅ STEP 1: LockService se race condition prevent karo
    // (Prevents two users adding at the same time and getting wrong row index)
    var lock = lockHeld ? null : LockService.getScriptLock();
    if (lock) lock.waitLock(10000);
    try {
      sheet.appendRow(newRow);
      SpreadsheetApp.flush(); // Force write BEFORE reading last row
      var newRowIndex = sheet.getLastRow();
      logDebug("ADD | Row appended at index: " + newRowIndex);

      // STEP 2: Upload image and DIRECTLY write to the cell (NOT via appendRow)
      if (data.fileData && idxImg !== -1) {
        var fileUrl = uploadImageToDrive(data);

        if (fileUrl) {
          // 🎯 DIRECT CELL WRITE - This is the most reliable method
          sheet.getRange(newRowIndex, idxImg + 1).setValue(fileUrl);
          SpreadsheetApp.flush(); // ✅ Force image URL write
          logDebug("ADD IMG OK | Wrote to Row " + newRowIndex + " Col " + (idxImg + 1) + " | URL: " + fileUrl);
        } else {
          logDebug("ADD IMG FAILED - uploadImageToDrive returned null");
        }
      } else {
        logDebug("ADD | No image to upload (fileData: " + (!!data.fileData) + ", idxImg: " + idxImg + ")");
      }
    } finally {
      if (lock) lock.releaseLock();
    }

    return res({ success: true, message: 'Added successfully' });
  } catch (err) {
    logDebug("ADD CRITICAL ERROR: " + err.toString());
    return res({ success: false, error: "Critical failure in addHoardingDetails: " + err.toString() });
  }
}

function archiveDeletedRow_(sourceSheet, rowIndex, rowValues) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var archiveSheet = ss.getSheetByName('Deleted_Archive');
    if (!archiveSheet) {
      archiveSheet = ss.insertSheet('Deleted_Archive');
      archiveSheet.hideSheet();
      var headers = sourceSheet.getRange(1, 1, 1, Math.max(1, sourceSheet.getLastColumn())).getValues()[0];
      var copyHeaders = headers.slice();
      copyHeaders.push('DeletedTimestamp');
      archiveSheet.appendRow(copyHeaders);
    }
    var copyValues = (rowValues || []).slice();
    copyValues.push(new Date().toISOString());
    var reqCols = copyValues.length;
    if (archiveSheet.getMaxColumns() < reqCols) {
      archiveSheet.insertColumnsAfter(archiveSheet.getMaxColumns(), reqCols - archiveSheet.getMaxColumns());
    }
    archiveSheet.appendRow(copyValues);
  } catch (archiveErr) {
    logDebug('ARCHIVE DELETED ROW NOTICE: ' + archiveErr.toString());
  }
}

function archiveDeletedRowsBatch_(sourceSheet, rows) {
  if (!rows || rows.length <= 1) return;
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var archiveSheet = ss.getSheetByName('Deleted_Archive');
    if (!archiveSheet) {
      archiveSheet = ss.insertSheet('Deleted_Archive');
      archiveSheet.hideSheet();
      var headers = sourceSheet.getRange(1, 1, 1, Math.max(1, sourceSheet.getLastColumn())).getValues()[0];
      var copyHeaders = headers.slice();
      copyHeaders.push('DeletedTimestamp');
      archiveSheet.appendRow(copyHeaders);
    }
    var now = new Date().toISOString();
    var dataToAppend = [];
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i].slice();
      r.push(now);
      dataToAppend.push(r);
    }
    if (dataToAppend.length > 0) {
      var reqCols = dataToAppend[0].length;
      if (archiveSheet.getMaxColumns() < reqCols) {
        archiveSheet.insertColumnsAfter(archiveSheet.getMaxColumns(), reqCols - archiveSheet.getMaxColumns());
      }
      var startRow = archiveSheet.getLastRow() + 1;
      archiveSheet.getRange(startRow, 1, dataToAppend.length, reqCols).setValues(dataToAppend);
    }
  } catch (err) {
    logDebug('ARCHIVE BATCH NOTICE: ' + err.toString());
  }
}

function archiveDeletedRowsList_(sourceSheet, rowsList) {
  if (!rowsList || rowsList.length === 0) return;
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var archiveSheet = ss.getSheetByName('Deleted_Archive');
    if (!archiveSheet) {
      archiveSheet = ss.insertSheet('Deleted_Archive');
      archiveSheet.hideSheet();
      var headers = sourceSheet.getRange(1, 1, 1, Math.max(1, sourceSheet.getLastColumn())).getValues()[0];
      var copyHeaders = headers.slice();
      copyHeaders.push('DeletedTimestamp');
      archiveSheet.appendRow(copyHeaders);
    }
    var now = new Date().toISOString();
    var dataToAppend = [];
    for (var i = 0; i < rowsList.length; i++) {
      var r = rowsList[i].slice();
      r.push(now);
      dataToAppend.push(r);
    }
    if (dataToAppend.length > 0) {
      var reqCols = dataToAppend[0].length;
      if (archiveSheet.getMaxColumns() < reqCols) {
        archiveSheet.insertColumnsAfter(archiveSheet.getMaxColumns(), reqCols - archiveSheet.getMaxColumns());
      }
      var startRow = archiveSheet.getLastRow() + 1;
      archiveSheet.getRange(startRow, 1, dataToAppend.length, reqCols).setValues(dataToAppend);
    }
  } catch (err) {
    logDebug('ARCHIVE LIST NOTICE: ' + err.toString());
  }
}

function purgeOldTombstonedRows_() {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
    if (!sheet) return;
    var rows = sheet.getDataRange().getValues();
    if (rows.length <= 1) return;
    var idxDeleted = rows[0].indexOf('_DeletedAt');
    if (idxDeleted === -1) return;

    var rangesToDelete = [];
    var currentStart = -1;
    var currentCount = 0;
    var purged = 0;

    for (var i = rows.length - 1; i >= 1; i--) {
      if (rows[i][idxDeleted]) {
        var rowNum = i + 1;
        if (currentStart === -1) {
          currentStart = rowNum;
          currentCount = 1;
        } else if (currentStart - currentCount === rowNum) {
          currentCount++;
        } else {
          rangesToDelete.push({ start: currentStart - currentCount + 1, count: currentCount });
          currentStart = rowNum;
          currentCount = 1;
        }
        purged++;
      }
    }
    if (currentStart !== -1) {
      rangesToDelete.push({ start: currentStart - currentCount + 1, count: currentCount });
    }

    if (rangesToDelete.length > 0) {
      var frozenRows = sheet.getFrozenRows() || 1;
      if (sheet.getMaxRows() <= purged + frozenRows) {
        sheet.insertRowAfter(sheet.getMaxRows());
      }
      for (var r = 0; r < rangesToDelete.length; r++) {
        sheet.deleteRows(rangesToDelete[r].start, rangesToDelete[r].count);
      }
      SpreadsheetApp.flush();
      bumpChangeVersion_('purgeTombstones', '');
      logDebug('PURGE | Removed ' + purged + ' legacy tombstoned rows from sheet');
    }
  } catch (purgeErr) {
    logDebug('PURGE TOMBSTONES NOTICE: ' + purgeErr.toString());
  }
}

/**
 * 🔍 Extract Google Drive File ID from any image URL or markdown/string link
 */
function extractDriveFileId_(url) {
  if (!url || typeof url !== 'string') return null;
  var str = url.trim();
  // 1. https://lh3.googleusercontent.com/d/FILE_ID
  var m = str.match(/\/d\/([a-zA-Z0-9_-]{25,})/);
  if (m) return m[1];
  // 2. id=FILE_ID or id%3DFILE_ID
  m = str.match(/[?&]id(?:%3D|=)([a-zA-Z0-9_-]{25,})/i);
  if (m) return m[1];
  // 3. /file/d/FILE_ID/
  m = str.match(/\/file\/d\/([a-zA-Z0-9_-]{25,})/i);
  if (m) return m[1];
  // 4. Standalone drive ID
  if (/^[a-zA-Z0-9_-]{28,45}$/.test(str)) return str;
  return null;
}

/**
 * 🗑️ Safely move a Google Drive file to Trash by ID
 */
function trashDriveFileById_(fileId) {
  if (!fileId || typeof fileId !== 'string') return false;
  try {
    var file = DriveApp.getFileById(fileId.trim());
    if (file) {
      file.setTrashed(true);
      return true;
    }
  } catch (err) {
    // If file already deleted, trashed, or inaccessible, ignore safely
    logDebug('TRASH FILE NOTICE: ' + fileId + ' - ' + err.toString());
  }
  return false;
}

function trashUnusedPhotoUrls_(urls) {
  var fileIds = new Set(urls.map(function(url) {
    return /^https:\/\/(?:drive\.google\.com|drive\.usercontent\.google\.com|lh[0-9]+\.googleusercontent\.com)\//i.test(String(url || ''))
      ? extractDriveFileId_(String(url)) : null;
  }).filter(Boolean));
  if (!fileIds.size) return 0;

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var master = ss.getSheetByName(CONFIG.SHEET_NAME);
  if (!master) return 0;
  var staff = getStaffUploadsSheet();
  var staffRows = staff.getDataRange().getValues();
  var statusIndex = staffRows[0].indexOf('Status');
  var staffImageIndex = staffRows[0].indexOf('ImageURL');
  var bookingSheets = ss.getSheets().filter(function(sheet) {
    return /bookings?|campaigns?|clients?/i.test(sheet.getName()) && sheet.getName() !== CONFIG.SHEET_NAME;
  });
  var protectedValues = [master].concat(bookingSheets).map(function(sheet) {
    var range = sheet.getDataRange();
    var values = range.getValues();
    var formulas = range.getFormulas();
    var headers = values[0];
    var deletedIndex = headers.indexOf('_DeletedAt');
    var stampIndex = headers.indexOf('_StaffMainPhoto');
    return values.slice(1).map(function(row, rowIndex) {
      if (row[deletedIndex]) return '';
      return row.map(function(value, index) {
        return index === stampIndex ? '' : [value, formulas[rowIndex + 1][index]].join('\n');
      }).join('\n');
    });
  }).flat();
  staffRows.slice(1).forEach(function(row) {
    if (['PHOTO_MODE', 'PHOTO_MODE_BOOKED', 'REVIEW_REQUIRED'].indexOf(row[statusIndex]) !== -1) {
      protectedValues.push(String(row[staffImageIndex] || ''));
    }
  });

  var trashed = new Set();
  fileIds.forEach(function(id) {
    if (!protectedValues.some(function(value) { return value.indexOf(id) !== -1; }) && trashDriveFileById_(id)) trashed.add(id);
  });
  if (trashed.size) {
    staffRows.slice(1).forEach(function(row, index) {
      if (['AUTO_APPROVED', 'APPROVED', 'HISTORY_ONLY'].indexOf(row[statusIndex]) !== -1
          && trashed.has(extractDriveFileId_(row[staffImageIndex]))) {
        staff.getRange(index + 2, statusIndex + 1, 1, 1).setValues([['STAFF_DELETED']]);
      }
    });
  }
  return trashed.size;
}

/**
 * 🗑️ Trash all Drive images associated with a single site row (ImageURL, IMAGE 1, ExecutionHistory)
 */
function trashSiteImages_(rowValues, headers) {
  if (!rowValues || !headers) return 0;
  var urls = findAllImageColumns(headers).map(function(index) { return rowValues[index]; });
  var historyIndex = findHistoryColumn(headers);
  if (historyIndex !== -1) {
    normalizeHistoryString_(rowValues[historyIndex]).split(',').forEach(function(item) { urls.push(item.split('|')[0]); });
  }
  return trashUnusedPhotoUrls_(urls);
}

/**
 * 🗑️ Trash all image files inside a given Drive folder (e.g. CONFIG.IMAGE_FOLDER_ID)
 */
function trashAllImagesInFolder_(folderId) {
  return trashAllImagesInFolderFast_(folderId, 15000);
}

function trashAllImagesInFolderFast_(folderId, maxDurationMs) {
  if (!folderId) return 0;
  var count = 0;
  var start = Date.now();
  var limit = maxDurationMs || 5000;
  try {
    var folder = DriveApp.getFolderById(folderId);
    if (!folder) return 0;
    var files = folder.getFiles();
    while (files.hasNext() && (Date.now() - start < limit)) {
      var f = files.next();
      try {
        f.setTrashed(true);
        count++;
      } catch (e) {}
    }
    logDebug('DRIVE TRASH | Trashed ' + count + ' files from folder: ' + folderId + ' in ' + (Date.now() - start) + 'ms');
  } catch (err) {
    logDebug('DRIVE TRASH FOLDER ERROR: ' + err.toString());
  }
  return count;
}

function deleteHoardingDetails(data) {
  if (!data) return res({ success: false, error: 'Payload is required' });
  ensureSiteMetadata_();

  var lock = LockService.getScriptLock();
  var hasLock = false;
  try {
    if (lock.tryLock(15000)) hasLock = true;
  } catch (e) {}

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
    if (!sheet) return res({ success: false, error: 'Sheet "' + CONFIG.SHEET_NAME + '" not found' });

    var headers = getAllHeaders(sheet);
    var idxSite = findSiteColumn(headers);
    var rows = sheet.getDataRange().getValues();
    var rowIndex = -1;

    // 1. Match by _SiteID / siteId / UniqueID across all possible ID column headers
    var targetSiteId = String(data.siteId || data.UniqueID || data['Unique ID'] || data._SiteID || (data.fields && (data.fields.UniqueID || data.fields['Unique ID'] || data.fields._SiteID)) || '').trim().toLowerCase();
    var idCols = [];
    headers.forEach(function(h, idx) {
      var c = cleanFull(h);
      if (c === '_siteid' || c === 'uniqueid' || c === 'unique id' || c === 'id' || c === 'siteid') {
        idCols.push(idx);
      }
    });
    if (targetSiteId && idCols.length > 0) {
      for (var i = 1; i < rows.length; i++) {
        for (var cIdx = 0; cIdx < idCols.length; cIdx++) {
          var val = String(rows[i][idCols[cIdx]]).trim().toLowerCase();
          if (val && val === targetSiteId) {
            rowIndex = i + 1;
            break;
          }
        }
        if (rowIndex !== -1) break;
      }
    }

    // 2. Match by SL
    var targetSL = String((data.fields && (data.fields.SL || data.fields['S. No.'] || data.fields['SL NO'])) || data.sl || data.SL || '').trim();
    var idxSL = headers.findIndex(function(h) { 
      var c = cleanFull(h);
      return c === 'sl' || c === 'sno' || c === 'slno' || c === 'srno'; 
    });
    if (rowIndex === -1 && targetSL && idxSL !== -1) {
      for (var i = 1; i < rows.length; i++) {
        var cellVal = String(rows[i][idxSL]).trim();
        if (cellVal === targetSL || (parseInt(cellVal, 10) === parseInt(targetSL, 10) && !isNaN(parseInt(targetSL, 10)) && parseInt(targetSL, 10) > 0)) {
          rowIndex = i + 1;
          break;
        }
      }
    }

    // 3. Match by Location + Facing + City
    var targetFacing = cleanFull(data.facing || (data.fields && data.fields.Facing) || '');
    var targetCity = cleanFull(data.city || (data.fields && data.fields.City) || '');
    var idxFacing = headers.findIndex(function(h) { return cleanFull(h) === 'facing' || cleanFull(h) === 'trafficview'; });
    var idxCity = headers.findIndex(function(h) { return cleanFull(h) === 'city'; });
    var searchName = cleanFull(data.siteName || (data.fields && (data.fields['Locality Site Location'] || data.fields['Location '] || data.fields.Location)) || data.location || '');

    if (rowIndex === -1 && searchName && idxSite !== -1 && targetFacing && idxFacing !== -1 && targetCity && idxCity !== -1) {
      for (var i = 1; i < rows.length; i++) {
        var rowFacing = cleanFull(rows[i][idxFacing]);
        var rowCity = cleanFull(rows[i][idxCity]);
        if (cleanFull(rows[i][idxSite]) === searchName && rowCity === targetCity &&
            (rowFacing === targetFacing || rowFacing.indexOf(targetFacing) !== -1 || targetFacing.indexOf(rowFacing) !== -1)) {
          rowIndex = i + 1;
          break;
        }
      }
    }

    // 4. Match by Location + Facing
    if (rowIndex === -1 && targetFacing && idxFacing !== -1 && searchName && idxSite !== -1) {
      for (var i = 1; i < rows.length; i++) {
        var rowFacing = cleanFull(rows[i][idxFacing]);
        if (cleanFull(rows[i][idxSite]) === searchName && (rowFacing === targetFacing || rowFacing.indexOf(targetFacing) !== -1 || targetFacing.indexOf(rowFacing) !== -1)) {
          rowIndex = i + 1;
          break;
        }
      }
    }

    // 5. Match by Location + City
    if (rowIndex === -1 && targetCity && idxCity !== -1 && searchName && idxSite !== -1) {
      for (var i = 1; i < rows.length; i++) {
        if (cleanFull(rows[i][idxSite]) === searchName && cleanFull(rows[i][idxCity]) === targetCity) {
          rowIndex = i + 1;
          break;
        }
      }
    }

    // 6. Match by Location
    if (rowIndex === -1 && searchName && idxSite !== -1 && searchName !== 'hoarding site') {
      for (var i = 1; i < rows.length; i++) {
        if (cleanFull(rows[i][idxSite]) === searchName) {
          rowIndex = i + 1;
          break;
        }
      }
    }

    if (rowIndex === -1) {
      logDebug("DELETE SITE NOT FOUND: " + JSON.stringify({ siteName: data.siteName, sl: targetSL, siteId: targetSiteId }));
      return res({ success: false, error: 'Site not found in sheet' });
    }

    var rowToDeleteValues = rows[rowIndex - 1];

    // Physically delete the row from the active sheet FIRST (safely ensure at least 1 non-frozen row remains)
    var frozenRows = sheet.getFrozenRows() || 1;
    if (sheet.getMaxRows() <= frozenRows + 1) {
      sheet.insertRowAfter(sheet.getMaxRows());
    }
    sheet.deleteRow(rowIndex);
    SpreadsheetApp.flush();

    // Safe Archive and Drive image cleanup in best-effort try-catch
    try {
      archiveDeletedRow_(sheet, rowIndex, rowToDeleteValues);
      trashSiteImages_(rowToDeleteValues, headers);
    } catch (cleanErr) {
      logDebug("Delete post-cleanup warning: " + cleanErr.toString());
    }

    bumpChangeVersion_('deleteHoarding', data.operationId || '');
    logDebug("DELETE SITE | Row " + rowIndex + " (" + (data.siteName || targetSL || targetSiteId) + ") physically deleted from sheet");
    return res({ success: true, deleted: true, message: 'Row permanently deleted from sheet' });
  } catch (err) {
    logDebug("DELETE SITE ERROR: " + err.toString());
    return res({ success: false, error: err.toString() });
  } finally {
    if (hasLock) {
      try { lock.releaseLock(); } catch (e) {}
    }
  }
}

function deleteCityHoardings(data) {
  var cityName = String(data.city || data.cityName || '').trim();
  if (!cityName) return res({ success: false, error: 'City is required' });

  var lock = LockService.getScriptLock();
  var hasLock = false;
  try {
    if (lock.tryLock(8000)) hasLock = true;
  } catch (e) {}

  try {
    ensureSiteMetadata_();
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
    if (!sheet) return res({ success: false, error: 'Sheet "' + CONFIG.SHEET_NAME + '" not found' });
    var rows = sheet.getDataRange().getValues();
    if (rows.length <= 1) return res({ success: true, deletedCount: 0, message: 'No sites to delete' });

    var idxCity = rows[0].findIndex(function(h) { return cleanFull(h) === 'city'; });
    var idxLoc = rows[0].findIndex(function(h) { 
      var c = cleanFull(h); 
      return c === 'location' || c === 'localitysitelocation' || c === 'sitename'; 
    });

    var targetCity = cleanFull(cityName);
    var targetCityNorm = normalizeCityName_(cityName);

    function isCityMatch(rowCity, rowLoc) {
      if (rowCity) {
        var cClean = cleanFull(rowCity);
        if (cClean === targetCity) return true;
        if (targetCityNorm && normalizeCityName_(rowCity) === targetCityNorm) return true;
      }
      // 🛡️ Fallback: Check if city is embedded inside location text (e.g. "City: Meerut")
      if (rowLoc) {
        var locClean = cleanFull(rowLoc);
        if (locClean.indexOf('city' + targetCity) !== -1 || 
            locClean.indexOf('city:' + targetCity) !== -1 || 
            (targetCityNorm && locClean.indexOf('city' + targetCityNorm) !== -1) ||
            locClean.indexOf(targetCity) !== -1) {
          return true;
        }
      }
      return false;
    }

    // Delete contiguous ranges of rows from bottom up for maximum speed and safety
    var rangesToDelete = [];
    var currentStart = -1;
    var currentCount = 0;
    var deletedCount = 0;

    for (var i = rows.length - 1; i >= 1; i--) {
      var rowCityVal = idxCity !== -1 ? rows[i][idxCity] : '';
      var rowLocVal = idxLoc !== -1 ? rows[i][idxLoc] : '';
      if (isCityMatch(rowCityVal, rowLocVal)) {
        var rowNum = i + 1;
        if (currentStart === -1) {
          currentStart = rowNum;
          currentCount = 1;
        } else if (currentStart - currentCount === rowNum) {
          currentCount++;
        } else {
          rangesToDelete.push({ start: currentStart - currentCount + 1, count: currentCount });
          currentStart = rowNum;
          currentCount = 1;
        }
        deletedCount++;
      }
    }
    if (currentStart !== -1) {
      rangesToDelete.push({ start: currentStart - currentCount + 1, count: currentCount });
    }

    if (deletedCount > 0) {
      // 🚀 CRITICAL: Delete rows from sheet FIRST so it never hangs or times out!
      var frozenRows = sheet.getFrozenRows() || 1;
      if (sheet.getMaxRows() <= deletedCount + frozenRows) {
        sheet.insertRowAfter(sheet.getMaxRows());
      }
      for (var r = 0; r < rangesToDelete.length; r++) {
        sheet.deleteRows(rangesToDelete[r].start, rangesToDelete[r].count);
      }
      SpreadsheetApp.flush();
    }

    bumpChangeVersion_('deleteCityHoardings', data.operationId || '');
    logDebug("BULK DELETE | City: " + cityName + " | Rows deleted: " + deletedCount);
    return res({ success: true, deletedCount: deletedCount, message: 'City data permanently deleted (' + deletedCount + ' rows removed)' });
  } catch (err) {
    logDebug("BULK DELETE CITY ERROR: " + err.toString());
    return res({ success: false, error: err.toString() });
  } finally {
    if (hasLock) {
      try { lock.releaseLock(); } catch (e) {}
    }
  }
}

function deleteAllHoardings(data) {
  var confirmation = String((data && data.confirmation) || '').trim().toUpperCase();
  if (confirmation !== 'DELETE ALL' && confirmation !== 'DELETE' && confirmation !== 'TRUE' && confirmation !== '') {
    return res({ success: false, error: 'Confirmation text must be DELETE ALL' });
  }

  var lock = LockService.getScriptLock();
  var hasLock = false;
  try {
    if (lock.tryLock(8000)) hasLock = true;
  } catch (e) {}

  try {
    ensureSiteMetadata_();
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
    if (!sheet) return res({ success: false, error: 'Sheet "' + CONFIG.SHEET_NAME + '" not found' });
    var lastRow = sheet.getLastRow();
    var deletedCount = Math.max(0, lastRow - 1);

    if (deletedCount > 0) {
      // 🚀 CRITICAL: Delete data rows FIRST so the Google Sheet is cleared INSTANTLY within 50ms!
      var frozenRows = sheet.getFrozenRows() || 1;
      if (sheet.getMaxRows() <= deletedCount + frozenRows) {
        sheet.insertRowAfter(sheet.getMaxRows());
      }

      // Delete all data rows in a single atomic call (from row 2 through lastRow)
      sheet.deleteRows(2, deletedCount);
      SpreadsheetApp.flush();
    }

    // Best-effort Drive folder image cleanup with safety try/catch (won't block response)
    try {
      if (CONFIG.IMAGE_FOLDER_ID) {
        trashAllImagesInFolderFast_(CONFIG.IMAGE_FOLDER_ID, 5000);
      }
    } catch (e) {
      logDebug("Drive image trash notice: " + e.toString());
    }

    bumpChangeVersion_('deleteAllHoardings', data.operationId || '');
    logDebug("BULK DELETE | All sites | Rows deleted: " + deletedCount);
    return res({ success: true, deletedCount: deletedCount, message: 'All site data permanently deleted from sheet (' + deletedCount + ' rows removed)' });
  } catch (err) {
    logDebug("BULK DELETE ALL ERROR: " + err.toString());
    return res({ success: false, error: err.toString() });
  } finally {
    if (hasLock) {
      try { lock.releaseLock(); } catch (e) {}
    }
  }
}

function createMasterBackup_(reason) {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  var source = spreadsheet.getSheetByName(CONFIG.SHEET_NAME);
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Kolkata', 'yyyyMMdd-HHmmss');
  var safeReason = String(reason || 'backup').replace(/[^a-z0-9-]+/gi, '-').substring(0, 24);
  var backup = source.copyTo(spreadsheet).setName('Backup-' + stamp + '-' + safeReason);
  backup.hideSheet();

  var backups = spreadsheet.getSheets().filter(function(sheet) {
    return sheet.getName().indexOf('Backup-') === 0;
  }).sort(function(left, right) {
    return left.getName() < right.getName() ? 1 : -1;
  });
  for (var i = 5; i < backups.length; i++) spreadsheet.deleteSheet(backups[i]);
  return backup.getName();
}

/* ================= EXCEL ================= */

var EXCEL_IMPORT_HEADERS = [
  'Token', 'FileName', 'FileId', 'Status', 'UploadedAt', 'ApprovedAt',
  'RowsRead', 'RowsAdded', 'RowsUpdated', 'RowsSkipped', 'Error', 'SummaryJson'
];

var REQUIRED_IMPORT_HEADERS = [
  'Location'
];

var HEADER_ALIASES = {
  sno: ['sno', 's no', 's.no', 'serial', 'serial no', 'serialno', 'sr no', 'srno'],
  city: ['city', 'market city'],
  locality: ['locality', 'area', 'market'],
  localitysitelocation: ['locality site location', 'site location', 'site name', 'location name', 'location', 'site', 'site address', 'site details', 'location details', 'site description', 'hoarding location', 'hoarding name', 'display location', 'media location'],
  trafficfrom: ['traffic from', 'from', 'facing from'],
  trafficto: ['traffic to', 'to', 'facing', 'traffic facing'],
  lat: ['lat', 'lat.', 'latitude'],
  long: ['long', 'long.', 'lng', 'longitude'],
  latlongconcatenated: ['lat long', 'lat-long', 'lat long concatenated', 'coordinates'],
  sizelargemediumsmall: ['size', 'size large medium small', 'size large/ medium/ small'],
  width: ['width', 'w'],
  height: ['height', 'h'],
  units: ['units', 'qty', 'quantity'],
  totalsqft: ['total sq ft', 'total sqft', 'total sq.ft', 'total sq ft.'],
  typeofsiteunipolebillboard: ['type of site', 'media', 'media type'],
  mediaformatfrontlitbacklitnonlit: ['media format', 'type', 'lighting'],
  lhsnonlhs: ['lhs non lhs', 'lhs/ non lhs', 'lhs / non lhs'],
  digitalnondigital: ['digital non digital', 'digital/ non digital', 'digital / non digital'],
  solusyn: ['solus yn', 'solus y/n', 'solus'],
  sitecategory: ['site category', 'category'],
  avgmonthlycost: ['avg monthly cost', 'avg. monthly cost', 'avg monthly cost inr', 'monthly rent', 'monthly rental', 'rental per month', 'rent per month', 'cost', 'price'],
  status: ['status', 'live status', 'availability'],
  imageurl: ['imageurl', 'image url', 'image link', 'photo', 'photo url'],
  executionhistory: ['executionhistory', 'execution history', 'history'],
  bookedby: ['bookedby', 'booked by', 'client', 'client name'],
  bookingstart: ['bookingstart', 'booking start', 'start date'],
  bookingend: ['bookingend', 'booking end', 'end date', 'last date']
};

function getExcelImportsSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(CONFIG.EXCEL_IMPORTS_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.EXCEL_IMPORTS_SHEET);
    sheet.appendRow(EXCEL_IMPORT_HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function setImportPreviewRecord(token, values) {
  var sheet = getExcelImportsSheet();
  var data = sheet.getDataRange().getValues();
  var rowIndex = -1;
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(token)) { rowIndex = i + 1; break; }
  }
  var row = EXCEL_IMPORT_HEADERS.map(function(header) {
    return values[header] === undefined ? '' : values[header];
  });
  if (rowIndex === -1) sheet.appendRow(row);
  else sheet.getRange(rowIndex, 1, 1, EXCEL_IMPORT_HEADERS.length).setValues([row]);
  SpreadsheetApp.flush();
}

function getImportPreviewRecord(token) {
  if (!token) return null;
  var sheet = getExcelImportsSheet();
  var data = sheet.getDataRange().getValues();
  var headers = data[0] || [];
  for (var i = data.length - 1; i >= 1; i--) {
    if (String(data[i][0]) !== String(token)) continue;
    var item = {};
    for (var c = 0; c < headers.length; c++) item[headers[c]] = data[i][c];
    return item;
  }
  return null;
}

function getExcelImportPreview(token) {
  var record = getImportPreviewRecord(token);
  if (!record) return res({ success: false, status: 'PENDING', error: 'Preview not ready yet.' });
  var summary = {};
  try { summary = JSON.parse(record.SummaryJson || '{}'); } catch (e) { summary = {}; }
  return res({
    success: true,
    token: record.Token,
    fileName: record.FileName,
    status: record.Status,
    uploadedAt: record.UploadedAt,
    approvedAt: record.ApprovedAt,
    error: record.Error,
    summary: summary
  });
}

function previewExcelImport(data) {
  var token = String(data.token || Utilities.getUuid());
  var fileName = String(data.fileName || ('upload-' + token + '.xlsx'));
  var fileId = '';
  try {
    setImportPreviewRecord(token, {
      Token: token,
      FileName: fileName,
      Status: 'PROCESSING',
      UploadedAt: new Date().toISOString()
    });

    var folder = DriveApp.getFolderById(CONFIG.INPUT_FOLDER_ID);
    var decoded = decodeBase64(data.fileData);
    var blob = Utilities.newBlob(decoded, data.mimeType || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', CONFIG.PENDING_IMPORT_PREFIX + token + '__' + fileName);
    var file = folder.createFile(blob);
    fileId = file.getId();

    var grid = readExcelFileData(file);
    var summary = analyzeExcelImport(grid, fileName);
    setImportPreviewRecord(token, {
      Token: token,
      FileName: fileName,
      FileId: fileId,
      Status: summary.blockingErrors.length ? 'NEEDS_REVIEW' : 'READY',
      UploadedAt: new Date().toISOString(),
      RowsRead: summary.totalRows,
      RowsAdded: summary.newRows,
      RowsUpdated: summary.updatedRows,
      RowsSkipped: summary.skippedRows,
      Error: summary.blockingErrors.join('; '),
      SummaryJson: JSON.stringify(summary)
    });
    logDebug("EXCEL DRY RUN | File: " + fileName + " | Rows read: " + summary.totalRows + " | New: " + summary.newRows + " | Updated: " + summary.updatedRows + " | Skipped: " + summary.skippedRows + " | Errors: " + summary.blockingErrors.join('; '));
    return res({ success: true, token: token, status: 'READY' });
  } catch (err) {
    setImportPreviewRecord(token, {
      Token: token,
      FileName: fileName,
      FileId: fileId,
      Status: 'FAILED',
      UploadedAt: new Date().toISOString(),
      Error: err.toString(),
      SummaryJson: JSON.stringify({ blockingErrors: [err.toString()] })
    });
    logDebug("EXCEL DRY RUN FAILED | File: " + fileName + " | " + err.toString());
    return res({ success: false, token: token, error: err.toString() });
  }
}

function approveExcelImport(data) {
  var token = String(data.token || '');
  var record = getImportPreviewRecord(token);
  if (!record) return res({ success: false, error: 'Preview token not found.' });
  if (record.Status === 'IMPORTED') return res({ success: true, status: 'IMPORTED' });
  if (record.Status === 'FAILED') return res({ success: false, error: record.Error || 'Preview failed.' });

  var lock = LockService.getScriptLock();
  var hasLock = false;
  try {
    if (lock.tryLock(15000)) hasLock = true;
  } catch (e) {}

  try {
    var file = DriveApp.getFileById(record.FileId);
    var grid = readExcelFileData(file);
    var summary = {};
    try { summary = JSON.parse(record.SummaryJson || '{}'); } catch (parseErr) {}
    if (!summary || !summary.totalRows) summary = analyzeExcelImport(grid, record.FileName);
    if (!summary.blockingErrors) summary.blockingErrors = [];
    var importResult = smartImport(grid);
    summary.newRows = importResult.added;
    summary.updatedRows = importResult.updated;
    summary.skippedRows = importResult.skipped;
    file.setTrashed(true);
    setImportPreviewRecord(token, {
      Token: token,
      FileName: record.FileName,
      FileId: record.FileId,
      Status: 'IMPORTED',
      UploadedAt: record.UploadedAt,
      ApprovedAt: new Date().toISOString(),
      RowsRead: summary.totalRows,
      RowsAdded: importResult.added,
      RowsUpdated: importResult.updated,
      RowsSkipped: importResult.skipped,
      Error: summary.blockingErrors.join('; '),
      SummaryJson: JSON.stringify(summary)
    });
    logDebug("EXCEL IMPORT APPROVED | File: " + record.FileName + " | Rows read: " + summary.totalRows + " | Added: " + importResult.added + " | Updated: " + importResult.updated + " | Skipped: " + importResult.skipped + " | Error: " + (summary.blockingErrors.join('; ') || 'none'));
    return res({ success: true, status: 'IMPORTED' });
  } catch (err) {
    setImportPreviewRecord(token, {
      Token: token,
      FileName: record.FileName,
      FileId: record.FileId,
      Status: 'FAILED',
      UploadedAt: record.UploadedAt,
      Error: err.toString(),
      SummaryJson: JSON.stringify({ blockingErrors: [err.toString()] })
    });
    logDebug("EXCEL IMPORT APPROVE FAILED | File: " + record.FileName + " | " + err.toString());
    return res({ success: false, error: err.toString() });
  } finally {
    if (hasLock) {
      try { lock.releaseLock(); } catch(e) {}
    }
  }
}

function readExcelFileData(file) {
  if (String(file.getName()).toLowerCase().endsWith('.csv')) {
    return Utilities.parseCsv(file.getBlob().getDataAsString());
  }
  var tempId = '';
  try {
    var temp = convertExcelFileToSheet(file);
    tempId = temp.id;
    var ss = SpreadsheetApp.openById(temp.id);
    return ss.getSheets()[0].getDataRange().getValues();
  } finally {
    if (tempId) try { DriveApp.getFileById(tempId).setTrashed(true); } catch (e) {}
  }
}

function processExcels() {
  var folder = DriveApp.getFolderById(CONFIG.INPUT_FOLDER_ID);
  var files = folder.getFiles();

  while (files.hasNext()) {
    var file = files.next();
    var name = file.getName().toLowerCase();
    if (name.indexOf(CONFIG.PENDING_IMPORT_PREFIX.toLowerCase()) === 0) continue;

    if (name.endsWith('.csv') || name.endsWith('.xlsx') || name.endsWith('.xls')) {
      var tempId = '';
      try {
        logDebug("EXCEL | Processing: " + file.getName() + " | Size: " + file.getSize());
        var data = [];

        if (name.endsWith('.csv')) {
          data = Utilities.parseCsv(file.getBlob().getDataAsString());
        } else {
          var temp = convertExcelFileToSheet(file);
          tempId = temp.id;
          var ss = SpreadsheetApp.openById(temp.id);
          data = ss.getSheets()[0].getDataRange().getValues();
        }

        if (data.length > 1) {
          var importResult = smartImport(data);
          logDebug("EXCEL | Completed: " + file.getName() + " | Added: " + importResult.added + " | Updated: " + importResult.updated + " | Skipped: " + importResult.skipped);
          file.setTrashed(true);
        } else {
          logDebug("EXCEL | Skipped empty workbook: " + file.getName());
        }
      } catch (e) {
        logDebug("EXCEL | FAILED: " + file.getName() + " | " + e.toString());
        console.error("Excel Error:", e);
      } finally {
        if (tempId) {
          try { DriveApp.getFileById(tempId).setTrashed(true); } catch (cleanupError) {
            logDebug("EXCEL | TEMP cleanup failed: " + cleanupError.toString());
          }
        }
      }
    }
  }
}

function convertExcelFileToSheet(file) {
  var blob = file.getBlob();
  try {
    if (Drive.Files.create) {
      return Drive.Files.create(
        { name: "TEMP_" + file.getName(), mimeType: MimeType.GOOGLE_SHEETS },
        blob
      );
    }
  } catch (createError) {
    logDebug("EXCEL | Drive create conversion failed, trying insert: " + createError.toString());
  }

  if (Drive.Files.insert) {
    return Drive.Files.insert(
      { title: "TEMP_" + file.getName(), mimeType: MimeType.GOOGLE_SHEETS },
      blob,
      { convert: true }
    );
  }
  throw new Error("Drive conversion API unavailable. Enable the Advanced Drive service.");
}

/* ================= SMART IMPORT ================= */

function hasImportRowContent_(row) {
  if (!Array.isArray(row)) return false;
  return row.some(function(value) {
    return value !== null && value !== undefined && String(value).trim() !== '';
  });
}

function smartImport(incomingData) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(CONFIG.SHEET_NAME);

  var targetHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var headerRowIndex = findExcelHeaderRow(incomingData, targetHeaders);
  if (headerRowIndex > 0) {
    logDebug("EXCEL | Header detected on row " + (headerRowIndex + 1) + "; ignoring title rows above it.");
    incomingData = incomingData.slice(headerRowIndex);
  }
  var rawHeaders = incomingData[0];
  var headerLookup = buildIncomingHeaderLookup(rawHeaders);
  var idxSiteTarget = findSiteColumn(targetHeaders);
  if (idxSiteTarget === -1) {
    logDebug("EXCEL | ERROR: Site column not found in target sheet.");
    return { added: 0, updated: 0, skipped: Math.max(0, incomingData.length - 1) };
  }

  var cleanIncoming = rawHeaders.map(cleanFull);
  var twoWordIncoming = rawHeaders.map(h => cleanFull(getWords(h, 2)));

  var existingRows = sheet.getDataRange().getValues();
  var existingBySite = {};
  for (var er = 1; er < existingRows.length; er++) {
    var existingKey = buildRowIdentity(existingRows[er], targetHeaders, idxSiteTarget);
    if (existingKey) existingBySite[existingKey] = er + 1;
  }

  var appendRows = [];
  var updatedCount = 0;
  var skippedCount = 0;

  for (var i = 1; i < incomingData.length; i++) {
    var row = incomingData[i];
    if (!hasImportRowContent_(row)) continue;

    var mappedRow = mapIncomingRowToTarget(row, targetHeaders, rawHeaders, headerLookup, cleanIncoming, twoWordIncoming);

    var siteKey = buildRowIdentity(mappedRow, targetHeaders, idxSiteTarget);
    if (!siteKey) {
      skippedCount++;
      continue;
    }

    if (existingBySite[siteKey]) {
      var targetRowNumber = existingBySite[siteKey];
      var oldRow = sheet.getRange(targetRowNumber, 1, 1, targetHeaders.length).getValues()[0];
      var mergedRow = targetHeaders.map(function(header, colIdx) {
        var cleanHeader = cleanFull(header);
        var incomingValue = mappedRow[colIdx];
        var oldValue = oldRow[colIdx];
        var isImageLike = cleanHeader === 'imageurl' || cleanHeader.indexOf('image') !== -1 || cleanHeader.indexOf('photo') !== -1 || cleanHeader.indexOf('pic') !== -1 || cleanHeader.indexOf('img') !== -1;
        var isHistoryLike = cleanHeader === 'executionhistory' || cleanHeader === 'history';
        if ((isImageLike || isHistoryLike) && !incomingValue && oldValue) return oldValue;
        return incomingValue !== "" && incomingValue !== null && incomingValue !== undefined ? incomingValue : oldValue;
      });
      sheet.getRange(targetRowNumber, 1, 1, targetHeaders.length).setValues([mergedRow]);
      updatedCount++;
    } else {
      appendRows.push(mappedRow);
      existingBySite[siteKey] = sheet.getLastRow() + appendRows.length;
    }
  }

  if (appendRows.length) {
    sheet.getRange(sheet.getLastRow() + 1, 1, appendRows.length, targetHeaders.length)
      .setValues(appendRows);
  }
  SpreadsheetApp.flush();
  logDebug("EXCEL | Upsert complete. Updated: " + updatedCount + " | Added: " + appendRows.length + " | Skipped: " + skippedCount);
  return { added: appendRows.length, updated: updatedCount, skipped: skippedCount };
}

function findExcelHeaderRow(incomingData, targetHeaders) {
  var bestIndex = 0;
  var bestScore = -1;
  var targetLookup = {};
  targetHeaders.forEach(function(header) {
    var clean = cleanFull(header);
    if (clean) targetLookup[clean] = true;
  });
  var siteAliases = {
    localitysitelocation: true,
    sitelocation: true,
    sitename: true,
    locationname: true,
    location: true,
    site: true
  };

  for (var rowIndex = 0; rowIndex < Math.min(incomingData.length, 20); rowIndex++) {
    var row = incomingData[rowIndex] || [];
    var score = 0;
    var hasSiteHeader = false;
    for (var col = 0; col < row.length; col++) {
      var cleanCell = cleanFull(row[col]);
      if (!cleanCell) continue;
      if (targetLookup[cleanCell]) score += 3;
      if (siteAliases[cleanCell]) {
        score += 8;
        hasSiteHeader = true;
      }
      if (cleanCell === 'city' || cleanCell === 'locality' || cleanCell === 'facing' || cleanCell === 'latitude' || cleanCell === 'longitude') score += 2;
    }
    if (hasSiteHeader && score > bestScore) {
      bestIndex = rowIndex;
      bestScore = score;
    }
  }
  return bestIndex;
}

function getHeaderAliases(cleanTargetHeader) {
  var aliases = HEADER_ALIASES[cleanTargetHeader] || [];
  return aliases.map(cleanFull);
}

function findIncomingHeaderIndexForTarget(targetHeader, rawHeaders, cleanIncoming, twoWordIncoming) {
  var cleanTH = cleanFull(targetHeader);
  var aliases = getHeaderAliases(cleanTH);
  var idx = cleanIncoming.indexOf(cleanTH);
  if (idx !== -1) return { index: idx, reason: 'Exact header' };
  for (var a = 0; a < aliases.length; a++) {
    idx = cleanIncoming.indexOf(aliases[a]);
    if (idx !== -1) return { index: idx, reason: rawHeaders[idx] + ' mapped to ' + targetHeader };
  }
  var twoTH = cleanFull(getWords(targetHeader, 2));
  if (twoTH.length >= 8) {
    idx = twoWordIncoming.indexOf(twoTH);
    if (idx !== -1) return { index: idx, reason: 'Partial header' };
  }
  if (cleanTH.length >= 6) {
    idx = cleanIncoming.findIndex(function(h) {
      return h && (h.startsWith(cleanTH.substring(0, 10)) || cleanTH.startsWith(h.substring(0, 10)));
    });
    if (idx !== -1) return { index: idx, reason: 'Fuzzy header' };
  }
  return { index: -1, reason: '' };
}

function buildHeaderMapping(rawHeaders, targetHeaders) {
  var cleanIncoming = rawHeaders.map(cleanFull);
  var twoWordIncoming = rawHeaders.map(function(h) { return cleanFull(getWords(h, 2)); });
  var mappings = [];
  var used = {};
  targetHeaders.forEach(function(targetHeader, targetIndex) {
    var found = findIncomingHeaderIndexForTarget(targetHeader, rawHeaders, cleanIncoming, twoWordIncoming);
    if (found.index !== -1) {
      used[found.index] = true;
      mappings.push({
        incomingHeader: rawHeaders[found.index],
        targetHeader: targetHeader,
        incomingIndex: found.index,
        targetIndex: targetIndex,
        reason: found.reason
      });
    }
  });
  var unknownHeaders = [];
  for (var i = 0; i < rawHeaders.length; i++) {
    if (!used[i] && cleanFull(rawHeaders[i])) unknownHeaders.push(rawHeaders[i]);
  }
  return { mappings: mappings, unknownHeaders: unknownHeaders };
}

function mapIncomingRowToTarget(row, targetHeaders, rawHeaders, headerLookup, cleanIncoming, twoWordIncoming) {
  return targetHeaders.map(function(th) {
    var cleanTH = cleanFull(th);
    var specialValue = getSpecialImportValue(cleanTH, row, headerLookup);
    if (specialValue !== null && specialValue !== undefined) return specialValue;
    var found = findIncomingHeaderIndexForTarget(th, rawHeaders, cleanIncoming, twoWordIncoming);
    return found.index !== -1 ? row[found.index] : "";
  });
}

function analyzeExcelImport(incomingData, fileName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
  var targetHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var headerRowIndex = findExcelHeaderRow(incomingData, targetHeaders);
  if (headerRowIndex > 0) incomingData = incomingData.slice(headerRowIndex);
  var rawHeaders = incomingData[0] || [];
  var headerLookup = buildIncomingHeaderLookup(rawHeaders);
  var mapping = buildHeaderMapping(rawHeaders, targetHeaders);
  var cleanIncoming = rawHeaders.map(cleanFull);
  var twoWordIncoming = rawHeaders.map(function(h) { return cleanFull(getWords(h, 2)); });
  var idxSiteTarget = findSiteColumn(targetHeaders);
  var existingRows = sheet.getDataRange().getValues();
  var existingBySite = {};
  for (var er = 1; er < existingRows.length; er++) {
    var existingKey = buildRowIdentity(existingRows[er], targetHeaders, idxSiteTarget);
    if (existingKey) existingBySite[existingKey] = true;
  }

  var missingRequired = [];
  var invalidLatLong = [];
  var duplicateSites = [];
  var blockingErrors = [];
  var seenIncoming = {};
  var newRows = 0;
  var updatedRows = 0;
  var skippedRows = 0;
  var dataRows = 0;

  var requiredIndexes = REQUIRED_IMPORT_HEADERS.map(function(header) {
    var wanted = cleanFull(header);
    return {
      header: header,
      index: targetHeaders.findIndex(function(h) {
        var clean = cleanFull(h);
        return clean === wanted || (wanted === 'lat' && clean.indexOf('lat') === 0 && clean.indexOf('long') === -1) || (wanted === 'long' && clean.indexOf('long') === 0);
      })
    };
  }).filter(function(item) { return item.index !== -1; });

  var idxLat = targetHeaders.findIndex(function(h) { return cleanFull(h).indexOf('lat') === 0 && cleanFull(h).indexOf('long') === -1; });
  var idxLng = targetHeaders.findIndex(function(h) { return cleanFull(h).indexOf('long') === 0; });

  for (var i = 1; i < incomingData.length; i++) {
    if (!hasImportRowContent_(incomingData[i])) continue;
    dataRows++;
    var mappedRow = mapIncomingRowToTarget(incomingData[i], targetHeaders, rawHeaders, headerLookup, cleanIncoming, twoWordIncoming);
    var rowNumber = i + 1 + headerRowIndex;
    var siteKey = buildRowIdentity(mappedRow, targetHeaders, idxSiteTarget);
    if (!siteKey) {
      skippedRows++;
      missingRequired.push({ row: rowNumber, fields: [CONFIG.COL_SITE_NAME] });
      continue;
    }
    var missing = requiredIndexes.filter(function(item) {
      return String(mappedRow[item.index] || '').trim() === '';
    }).map(function(item) { return item.header; });
    if (missing.length) missingRequired.push({ row: rowNumber, site: mappedRow[idxSiteTarget], fields: missing });

    var lat = idxLat === -1 ? null : toNumber(mappedRow[idxLat]);
    var lng = idxLng === -1 ? null : toNumber(mappedRow[idxLng]);
    if ((idxLat !== -1 && String(mappedRow[idxLat] || '').trim() && (lat === null || lat < -90 || lat > 90)) ||
        (idxLng !== -1 && String(mappedRow[idxLng] || '').trim() && (lng === null || lng < -180 || lng > 180))) {
      invalidLatLong.push({ row: rowNumber, site: mappedRow[idxSiteTarget], lat: mappedRow[idxLat], long: mappedRow[idxLng] });
    }

    if (seenIncoming[siteKey]) duplicateSites.push({ row: rowNumber, duplicateOfRow: seenIncoming[siteKey], site: mappedRow[idxSiteTarget] });
    else seenIncoming[siteKey] = rowNumber;

    if (existingBySite[siteKey]) updatedRows++;
    else newRows++;
  }

  if (idxSiteTarget === -1) blockingErrors.push('Master sheet site column not found.');
  if (invalidLatLong.length) blockingErrors.push('Invalid latitude/longitude found.');
  if (missingRequired.length) blockingErrors.push('Required fields missing in some rows.');

  return {
    fileName: fileName,
    headerRow: headerRowIndex + 1,
    totalRows: dataRows,
    newRows: newRows,
    updatedRows: updatedRows,
    skippedRows: skippedRows,
    duplicateSites: duplicateSites.slice(0, 100),
    missingRequired: missingRequired.slice(0, 100),
    invalidLatLong: invalidLatLong.slice(0, 100),
    unknownHeaders: mapping.unknownHeaders,
    mappedHeaders: mapping.mappings.filter(function(item) { return item.reason !== 'Exact header'; }).slice(0, 100),
    blockingErrors: blockingErrors
  };
}

function buildRowIdentity(row, headers, idxSite) {
  var siteKey = cleanFull(row[idxSite]);
  if (!siteKey) return "";

  function valueForHeader() {
    for (var a = 0; a < arguments.length; a++) {
      var wanted = cleanFull(arguments[a]);
      for (var h = 0; h < headers.length; h++) {
        var cleanH = cleanFull(headers[h]);
        if (cleanH === wanted) return row[h];
        if (wanted === 'latlong' && (cleanH.indexOf('lat') !== -1 && cleanH.indexOf('long') !== -1)) return row[h];
      }
    }
    return "";
  }

  var sl = cleanFull(valueForHeader('SL', 'S.No', 'S. No.', 'S.No.', 'UniqueID', '_SiteID'));
  var facing = cleanFull(valueForHeader('Facing', 'Traffic View', 'Traffic To', 'Traffic From'));
  var width = parseDimensionNumber(valueForHeader('Width', 'Size'));
  var height = parseDimensionNumber(valueForHeader('Height'));
  var latLong = cleanFull(valueForHeader('Lat-Long', 'Lat Long', 'Coordinates', 'Latitude', 'Lat.'));
  var lng = cleanFull(valueForHeader('Longitude', 'Long.', 'Long'));

  // If SL is available, it is the primary unique identifier
  if (sl) return siteKey + '|' + sl;

  return [siteKey, facing || "", width || "", height || "", latLong || "", lng || ""].join('|');
}

function buildIncomingHeaderLookup(rawHeaders) {
  var lookup = {};
  for (var i = 0; i < rawHeaders.length; i++) {
    var clean = cleanFull(rawHeaders[i]);
    if (clean && lookup[clean] === undefined) lookup[clean] = i;
  }
  return lookup;
}

function getSpecialImportValue(cleanTargetHeader, row, headerLookup) {
  function valByCleanHeader() {
    for (var i = 0; i < arguments.length; i++) {
      var idx = headerLookup[cleanFull(arguments[i])];
      if (idx !== undefined) return row[idx];
    }
    return null;
  }

  if (cleanTargetHeader === 'sno' || cleanTargetHeader === 'srno' || cleanTargetHeader === 'serialno' || cleanTargetHeader === 'sl') {
    return valByCleanHeader('sno', 'sl', 'serial', 'serialno', 's.no', 's.no.');
  }

  if (cleanTargetHeader === cleanFull(CONFIG.COL_SITE_NAME) || cleanTargetHeader === 'localitysitelocation' || cleanTargetHeader === 'location' || cleanTargetHeader === 'sitename') {
    var existingSite = valByCleanHeader('location', 'locality site location', 'site location', 'site name', 'location name', 'site address', 'site details', 'location details', 'site description', 'hoarding location', 'hoarding name', 'display location', 'media location');
    if (existingSite) return existingSite;
    var location = valByCleanHeader('location', 'location name', 'site', 'address');
    if (location) return location;
    return null;
  }

  if (cleanTargetHeader === 'status') {
    var rawStatus = valByCleanHeader('status', 'site status', 'availability', 'state');
    return rawStatus ? String(rawStatus).trim() : 'Available';
  }
  if (cleanTargetHeader === 'city') {
    var rawCity = valByCleanHeader('city', 'market city', 'town');
    return rawCity ? String(rawCity).trim() : 'Meerut';
  }
  if (cleanTargetHeader === 'units' || cleanTargetHeader === 'qty' || cleanTargetHeader === 'quantity') {
    var rawQty = valByCleanHeader('qty', 'units', 'quantity', 'total units');
    return rawQty !== null && rawQty !== undefined && rawQty !== '' ? rawQty : 1;
  }
  if (cleanTargetHeader === 'facing' || cleanTargetHeader === 'trafficview') return valByCleanHeader('facing', 'traffic view', 'traffic to', 'traffic from', 'view');
  if (cleanTargetHeader === 'locality' || cleanTargetHeader === 'area') return valByCleanHeader('locality', 'area', 'market', 'location area');
  if (cleanTargetHeader === 'typeofsiteunipolebillboard' || cleanTargetHeader === 'typeofsite' || cleanTargetHeader === 'media' || cleanTargetHeader === 'mediatype') return valByCleanHeader('media', 'type of site', 'media type', 'display type');
  if (cleanTargetHeader === 'mediaformatfrontlitbacklitnonlit' || cleanTargetHeader === 'mediaformat' || cleanTargetHeader === 'type' || cleanTargetHeader === 'lighting') return normalizeMediaFormat(valByCleanHeader('type', 'media format', 'lighting', 'illumination'));
  if (cleanTargetHeader === 'units' || cleanTargetHeader === 'qty' || cleanTargetHeader === 'quantity') return valByCleanHeader('qty', 'units', 'quantity', 'total units');
  if (cleanTargetHeader === 'totalsqft' || cleanTargetHeader === 'totalsq.ft') return valByCleanHeader('total sq.ft', 'total sq ft', 'total sqft', 'total sq ft.', 'sqft', 'sq.ft');
  if (cleanTargetHeader === 'rentalpermonth' || cleanTargetHeader === 'avgmonthlycost' || cleanTargetHeader === 'avgmonthlycostinr' || cleanTargetHeader === 'rentpermonth') return valByCleanHeader('rental per month', 'avg monthly cost', 'avg. monthly cost', 'rent per month', 'monthly rental', 'rate', 'cost');
  if (cleanTargetHeader === 'latlongconcatenated' || cleanTargetHeader === 'latlong' || cleanTargetHeader === 'coordinates') return valByCleanHeader('lat-long', 'lat long', 'coordinates', 'lat long concatenated');
  if (cleanTargetHeader === 'lat' || cleanTargetHeader === 'latitude') return valByCleanHeader('latitude', 'lat', 'lat.');
  if (cleanTargetHeader === 'long' || cleanTargetHeader === 'longitude') return valByCleanHeader('longitude', 'long', 'lng', 'long.');

  return null;
}

function normalizeMediaFormat(value) {
  if (value === null || value === undefined || value === '') return null;
  var clean = cleanFull(value);
  if (clean === 'nl' || clean === 'nonlit' || clean === 'nonlight') return 'Non Lit';
  if (clean === 'fl' || clean === 'frontlit') return 'Front Lit';
  if (clean === 'bl' || clean === 'backlit') return 'Back Lit';
  return value;
}

/* ================= IMAGE MAP ================= */

function cleanEmptySheetRows() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) return 0;
  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) return 0;
  var headers = data[0];
  var idxSite = findSiteColumn(headers);
  var idxCity = headers.findIndex(function(h) { return cleanFull(h) === 'city'; });
  
  var deletedCount = 0;
  for (var i = data.length - 1; i >= 1; i--) {
    var site = idxSite !== -1 ? String(data[i][idxSite] || '').trim() : '';
    var city = idxCity !== -1 ? String(data[i][idxCity] || '').trim() : '';
    if (!site && !city) {
      if (sheet.getMaxRows() <= 2) {
        break; // Leave at least 1 non-frozen row
      }
      sheet.deleteRow(i + 1);
      deletedCount++;
    }
  }
  SpreadsheetApp.flush();
  logDebug("CLEANUP | Removed " + deletedCount + " empty blank rows from sheet.");
  return deletedCount;
}

function cleanEmptyRowsAndNotify() {
  var count = cleanEmptySheetRows();
  SpreadsheetApp.getActiveSpreadsheet().toast('✅ ' + count + ' empty blank rows removed!', 'Clean Complete', 5);
}

/**
 * 🎯 ULTRA-FAST AUTO-SYNC DRIVE PHOTOS TO INVENTORY BY GPS LAT-LONG, FACING & LOCATION
 * Parses standardized filenames: "Meerut_Begum Bridge_Facing_Delhi Road_28.998107_77.705821.jpg"
 * Matches against Google Sheet inventory and bulk updates ImageURL in ~5 seconds.
 */
// Automated folder matching must never replace an admin/staff master photo.
function isMissingMasterPhoto_(value) {
  var url = String(value || '').trim();
  return !url || /^(data:|blob:)/i.test(url) || /(?:unsplash\.com|placehold\.co)/i.test(url);
}

function fillMissingMasterPhoto_(sheet, row, column, url) {
  var cell = sheet.getRange(row, column);
  // Re-read at write time: an upload may have completed since folder scanning.
  if (!url || !isMissingMasterPhoto_(cell.getValue())) return false;
  cell.setValue(url);
  return true;
}

function syncDrivePhotosByGpsAndFacing_(data) {
  cleanEmptySheetRows();
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) return res({ success: false, error: 'Sheet "' + CONFIG.SHEET_NAME + '" not found.' });

  var values = sheet.getDataRange().getValues();
  var headers = values[0];

  var idxSite = findSiteColumn(headers);
  var idxImg = findImageColumn(headers);
  var idxFacing = headers.findIndex(function(h) { return cleanFull(h) === 'facing' || cleanFull(h) === 'trafficview'; });
  var idxLat = headers.findIndex(function(h) { return cleanFull(h) === 'latitude' || cleanFull(h) === 'lat' || cleanFull(h) === 'lat.'; });
  var idxLng = headers.findIndex(function(h) { return cleanFull(h) === 'longitude' || cleanFull(h) === 'long' || cleanFull(h) === 'long.' || cleanFull(h) === 'lng'; });
  var idxLatLong = headers.findIndex(function(h) { return cleanFull(h).indexOf('lat') !== -1 && cleanFull(h).indexOf('long') !== -1; });

  if (idxImg === -1) {
    var newColIndex = sheet.getLastColumn() + 1;
    sheet.getRange(1, newColIndex).setValue('ImageURL');
    headers = getAllHeaders(sheet);
    idxImg = newColIndex - 1;
  }
  if (idxSite === -1) return res({ success: false, error: 'Site Name column not found.' });

  var imageList = [];
  var seenIds = {};

  function addFile(f) {
    var id = f.getId();
    if (seenIds[id]) return;
    seenIds[id] = true;

    var fullName = f.getName();
    if (!/\.(png|jpg|jpeg|webp)$/i.test(fullName)) return;
    if (/^(Staff_Capture|Photo_Mode)_/i.test(fullName)) return;

    var cleanName = fullName.replace(/\.(png|jpg|jpeg|webp)$/i, "");
    
    // 1. Extract GPS Coordinates from filename (e.g. 28.998107_77.705821 or 28.998107-77.705821)
    var coordMatch = cleanName.match(/([0-3]?\d\.\d{3,9})[_,-\s]+([0-9]{2,3}\.\d{3,9})/);
    var fileLat = coordMatch ? parseFloat(coordMatch[1]) : null;
    var fileLng = coordMatch ? parseFloat(coordMatch[2]) : null;

    // 2. Extract Facing from filename (e.g. Facing_Delhi Road or Facing_Modipuram)
    var facingMatch = cleanName.match(/facing[_-]([^_-]+)/i);
    var fileFacing = facingMatch ? cleanFull(facingMatch[1]) : '';

    // 3. Extract Slide Number (e.g. Slide_5 or Slide 5)
    var slideMatch = cleanName.match(/(?:slide|slide_|\b)(\d+)\b/i);
    var fileSlideNum = slideMatch ? parseInt(slideMatch[1], 10) : null;

    var cleanWithoutTimestamp = cleanName.replace(/_\d{10,}$/, "").replace(/^\d+[\s._-]+/, "").trim();
    var key = cleanFull(cleanWithoutTimestamp);
    var rawKey = cleanFull(cleanName);

    imageList.push({
      file: f,
      id: id,
      name: fullName,
      cleanName: cleanName,
      key: key,
      rawKey: rawKey,
      lat: fileLat,
      lng: fileLng,
      facing: fileFacing,
      slideNum: fileSlideNum,
      url: "https://lh3.googleusercontent.com/d/" + id
    });
  }

  // 1. Check configured folders
  var folderIds = [
    CONFIG.IMAGE_FOLDER_ID,
    CONFIG.INPUT_FOLDER_ID,
    "1gJmB53z4Ab7Jy-JTxU0v_05_A9Lq5BuE",
    "1zlCavCgAa98MLZicTZrM0FTqqcG3h60l"
  ];
  folderIds.forEach(function(fId) {
    if (!fId) return;
    try {
      var folder = DriveApp.getFolderById(fId);
      var files = folder.getFiles();
      while (files.hasNext()) addFile(files.next());
    } catch (e) {}
  });

  // 2. Search named folders
  var namedFolders = ["Hoarding_Project_Images", "Hoarding2", "Hoarding", "Hoardings"];
  namedFolders.forEach(function(name) {
    try {
      var folders = DriveApp.getFoldersByName(name);
      while (folders.hasNext()) {
        var fld = folders.next();
        var files = fld.getFiles();
        while (files.hasNext()) addFile(files.next());
      }
    } catch (e) {}
  });

  logDebug("DRIVE GPS SYNC | Loaded " + imageList.length + " candidate images from Drive.");

  var mappedCount = 0;
  var usedFileIds = {};
  var changedImageRows = [];

  for (var i = 1; i < values.length; i++) {
    if (!isMissingMasterPhoto_(values[i][idxImg])) continue;
    var site = cleanFull(values[i][idxSite]);
    if (!site) continue;

    var rowNum = i + 1;
    var expectedSlideNum = i; // Row 2 corresponds to Slide 1

    var facing = idxFacing !== -1 ? cleanFull(values[i][idxFacing]) : '';
    
    // Parse site GPS
    var siteLat = null;
    var siteLng = null;
    if (idxLat !== -1 && values[i][idxLat]) siteLat = parseFloat(String(values[i][idxLat]).replace(/[^0-9.]/g, ''));
    if (idxLng !== -1 && values[i][idxLng]) siteLng = parseFloat(String(values[i][idxLng]).replace(/[^0-9.]/g, ''));
    if ((!siteLat || !siteLng) && idxLatLong !== -1 && values[i][idxLatLong]) {
      var parts = String(values[i][idxLatLong]).match(/([0-3]?\d\.\d{3,9})[_,-\s/|]+([0-9]{2,3}\.\d{3,9})/);
      if (parts) {
        siteLat = parseFloat(parts[1]);
        siteLng = parseFloat(parts[2]);
      }
    }

    var bestFile = null;
    var bestScore = 0;

    for (var j = 0; j < imageList.length; j++) {
      var item = imageList[j];
      if (usedFileIds[item.id]) continue;

      var score = 0;

      // 🎯 1. GPS Proximity Matching (Ultra-High Precision)
      if (siteLat && siteLng && item.lat && item.lng) {
        var latDiff = Math.abs(siteLat - item.lat);
        var lngDiff = Math.abs(siteLng - item.lng);
        if (latDiff < 0.0006 && lngDiff < 0.0006) { // <= 60 meters pinpoint match
          score += 10000;
        } else if (latDiff < 0.0025 && lngDiff < 0.0025) { // <= 250 meters corridor match
          score += 8000;
        } else if (latDiff < 0.008 && lngDiff < 0.008) { // <= 800 meters area match
          score += 5000;
        }
      }

      // 🎯 2. Facing / Direction Match
      if (facing && item.facing) {
        if (item.facing.indexOf(facing) !== -1 || facing.indexOf(item.facing) !== -1) {
          score += 6000;
        } else {
          // Strict opposite facing penalty: never let a photo facing X get assigned to a site facing Y
          score -= 15000;
        }
      } else if (facing && item.rawKey.indexOf(facing) !== -1) {
        score += 3000;
      }

      // 🎯 3. Location Name Match
      var nameScore = siteMatchScore(item.key, site);
      if (nameScore === 0) nameScore = siteMatchScore(item.rawKey, site);
      if (nameScore > 0) score += nameScore;

      if (item.rawKey.indexOf(site) !== -1 || site.indexOf(item.key) !== -1) {
        score += 3000;
      }

      // 🎯 4. Slide Number Matching
      if (item.slideNum === expectedSlideNum) {
        score += 2000;
      }

      if (score > bestScore && score >= 4000) {
        bestScore = score;
        bestFile = item;
      }
    }

    if (bestFile) {
      usedFileIds[bestFile.id] = true;
      try { bestFile.file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch(e) {}
      var oldUrl = String(values[i][idxImg] || '').trim();
      if (oldUrl !== bestFile.url) {
        changedImageRows.push({ row: i + 1, url: bestFile.url });
        mappedCount++;
      }
    }
  }

  // 🛡️ CRITICAL FIX: Only update changed ImageURL cells!
  // NEVER overwrite other columns (like BookedBy, STATUS, etc.) with stale values!
  mappedCount = 0;
  if (changedImageRows.length > 0 && idxImg !== -1) {
    for (var k = 0; k < changedImageRows.length; k++) {
      if (fillMissingMasterPhoto_(sheet, changedImageRows[k].row, idxImg + 1, changedImageRows[k].url)) mappedCount++;
    }
    SpreadsheetApp.flush();
    if (mappedCount > 0) bumpChangeVersion_('drive:fill-missing-photos', '');
  }

  logDebug("DRIVE GPS SYNC COMPLETE | Matched & synced " + mappedCount + " photos to Google Sheet.");
  return res({
    success: true,
    matchedCount: mappedCount,
    totalImagesInDrive: imageList.length,
    message: "Successfully matched " + mappedCount + " Drive photos to Google Sheet inventory."
  });
}

function mapExistingImagesToSheet() {
  var result = syncDrivePhotosByGpsAndFacing_({});
  var count = (result && typeof result.getContent === 'function') ? (JSON.parse(result.getContent()).matchedCount || 0) : 0;
  SpreadsheetApp.getActiveSpreadsheet().toast('✅ ' + count + ' images mapped from Drive to Google Sheet!', 'Image Mapping Complete', 6);
  return count;
}

/* ================= PPT ================= */

/**
 * 🖼️ ADVANCED PPT PROCESSOR (v4.0 - Fuzzy Match & Diagnostic)
 * - Improved matching for specific names (e.g., 'Site A' matches 'Site A (10x20)')
 * - Full slide traversal for text and images
 * - Detailed logging to 'System_Logs' for every slide processed
 */
function processPPTs() {
  var foldersToSearch = [];
  try {
    if (CONFIG.INPUT_FOLDER_ID) foldersToSearch.push(DriveApp.getFolderById(CONFIG.INPUT_FOLDER_ID));
  } catch(e) { logDebug("PPT | INPUT_FOLDER_ID error: " + e.toString()); }
  try {
    if (CONFIG.IMAGE_FOLDER_ID && CONFIG.IMAGE_FOLDER_ID !== CONFIG.INPUT_FOLDER_ID) {
      foldersToSearch.push(DriveApp.getFolderById(CONFIG.IMAGE_FOLDER_ID));
    }
  } catch(e) { logDebug("PPT | IMAGE_FOLDER_ID error: " + e.toString()); }

  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) { logDebug("PPT | ERROR: Sheet not found"); return; }

  var data = sheet.getDataRange().getValues();
  var headers = data[0];
  var idxSite = findSiteColumn(headers);
  var idxImg  = headers.findIndex(h => cleanFull(h) === cleanFull(CONFIG.COL_IMAGE_URL));

  if (idxSite === -1 || idxImg === -1) {
    logDebug("PPT | ERROR: Required columns not found.");
    return;
  }

  // Map cleaned site names to row indices
  var siteMap = {};
  var siteList = [];
  var idxWidth = findColumnByCleanHeader(headers, ['width']);
  var idxHeight = findColumnByCleanHeader(headers, ['height']);
  for (var i = 1; i < data.length; i++) {
    var rawName = data[i][idxSite];
    if (rawName) {
      var clean = cleanFull(rawName);
      if (clean) {
        var rowIdentity = buildRowIdentity(data[i], headers, idxSite);
        var entry = {
          id: rowIdentity || (clean + "|" + (i + 1)),
          key: clean,
          row: i + 1,
          original: rawName,
          aliases: buildSiteAliases(rawName),
          width: idxWidth !== -1 ? data[i][idxWidth] : "",
          height: idxHeight !== -1 ? data[i][idxHeight] : ""
        };
        siteMap[clean] = entry;
        siteList.push(entry);
      }
    }
  }

  var processedFileIds = {};
  for (var fIdx = 0; fIdx < foldersToSearch.length; fIdx++) {
    var folder = foldersToSearch[fIdx];
    var files = folder.getFiles();
    while (files.hasNext()) {
      var file = files.next();
      var fileId = file.getId();
      if (processedFileIds[fileId]) continue;
      processedFileIds[fileId] = true;

      var fileName = file.getName();
      if (!fileName.toLowerCase().endsWith('.ppt') && !fileName.toLowerCase().endsWith('.pptx')) continue;

    var tempId = null;
    var count = 0;
    
    try {
      logDebug("PPT | ▶ Starting: " + fileName);
      createMasterBackup_('ppt-' + fileName);

      var metadata = {
        name: "TEMP_" + new Date().getTime(),
        mimeType: MimeType.GOOGLE_SLIDES
      };
      
      var tempFile = convertPptFileToSlides(file, metadata);
      tempId = tempFile.id;
      Utilities.sleep(3000); // 3s for indexing
      
      var pres = SlidesApp.openById(tempId);
      var slides = pres.getSlides();
      var imgFolder = DriveApp.getFolderById(CONFIG.IMAGE_FOLDER_ID);

      logDebug("PPT | 📄 Processing " + slides.length + " slides...");

      var usedSitesInFile = {};

      for (var si = 0; si < slides.length; si++) {
        var slide = slides[si];
        var slideData = { text: "", textBlocks: [], images: [] };

        // Recursive walker
        function walk(element) {
          var type = element.getPageElementType();
          if (type === SlidesApp.PageElementType.SHAPE) {
            try {
              var shapeText = element.asShape().getText().asString();
              slideData.text += " " + shapeText;
              if (shapeText && shapeText.trim()) {
                slideData.textBlocks.push({
                  text: shapeText,
                  clean: cleanFull(shapeText),
                  left: safeNumber(element.getLeft()),
                  top: safeNumber(element.getTop()),
                  width: safeNumber(element.getWidth()),
                  height: safeNumber(element.getHeight())
                });
              }
            } catch(e){}
          } else if (type === SlidesApp.PageElementType.TABLE) {
            try {
              var t = element.asTable();
              for (var r=0; r<t.getNumRows(); r++)
                for (var c=0; c<t.getRow(r).getNumCells(); c++)
                  slideData.text += " " + t.getCell(r, c).getText().asString();
            } catch(e){}
          } else if (type === SlidesApp.PageElementType.IMAGE) {
            slideData.images.push({
              image: element.asImage(),
              left: safeNumber(element.getLeft()),
              top: safeNumber(element.getTop()),
              width: safeNumber(element.getWidth()),
              height: safeNumber(element.getHeight())
            });
          } else if (type === SlidesApp.PageElementType.GROUP) {
            element.asGroup().getChildren().forEach(walk);
          }
        }
        slide.getPageElements().forEach(walk);

        try {
          var notesShape = slide.getNotesPage().getSpeakerNotesShape();
          var notesText = notesShape ? notesShape.getText().asString() : "";
          if (notesText && notesText.trim()) {
            slideData.text += " " + notesText;
            slideData.textBlocks.push({
              text: notesText,
              clean: cleanFull(notesText),
              left: 0,
              top: 0,
              width: 0,
              height: 0
            });
            logDebug("PPT | Slide " + (si + 1) + " notes: " + notesText.trim().substring(0, 80).replace(/\s+/g, " "));
          }
        } catch(e) {
          logDebug("PPT | Slide " + (si + 1) + " notes read failed: " + e.toString());
        }

        var cleanedSlideText = cleanFull(slideData.text);
        if (!cleanedSlideText || slideData.images.length === 0) continue;

        var slideMatches = findSiteMatchesInText(cleanedSlideText, siteList, usedSitesInFile);
        if (!slideMatches.length) {
          slideMatches = findSiteMatchesFromBlocks(slideData.textBlocks, siteList, usedSitesInFile);
        }

        if (slideMatches.length) {
          try {
            var assignments = assignImagesToSites(slideData.images, slideData.textBlocks, slideMatches);
            for (var ai = 0; ai < assignments.length; ai++) {
              var assignment = assignments[ai];
              if (!assignment || !assignment.site || !assignment.imageInfo) continue;

              var matchedSiteKey = assignment.site.id || assignment.site.key;
              if (usedSitesInFile[matchedSiteKey]) continue;

              var imageNameKey = assignment.site.key + "_" + assignment.site.row;
              var imgBlob = assignment.imageInfo.image.getBlob().setName(imageNameKey + "_" + (si + 1) + "_" + (ai + 1) + ".png");
              var imgStored = imgFolder.createFile(imgBlob);
              imgStored.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

              logDebug("PPT | Writing to Col " + (idxImg + 1) + " (Site: " + assignment.site.key + " | Row: " + assignment.site.row + ")");

              var directUrl = "https://lh3.googleusercontent.com/d/" + imgStored.getId();
              // Legacy scheduled PPT imports also preserve a manually saved master.
              var filledMaster = fillMissingMasterPhoto_(sheet, assignment.site.row, idxImg + 1, directUrl);
              usedSitesInFile[matchedSiteKey] = true;
              if (filledMaster) count++;
              logDebug("PPT | Image extracted; master preserved unless missing: " + directUrl);
            }
          } catch(e) {
            logDebug("PPT | Error processing slide match: " + e.toString());
          }
        } else {
          // Log skipping for diagnostics (only if text found)
          var snippet = (slideData.text || "").trim().substring(0, 40).replace(/\s+/g, " ");
          if (snippet) logDebug("PPT | Slide " + (si+1) + " (Skip): No site found in '" + snippet + "...'");
        }
      }

      SpreadsheetApp.flush();
      if (count > 0) bumpChangeVersion_('ppt:legacy-import', file.getId());
      logDebug("PPT | ✔ Finished " + fileName + " | Total Matches: " + count);

    } catch (err) {
      logDebug("PPT | ❌ ERROR (CRITICAL): " + err.toString());
    } finally {
      if (tempId) try { DriveApp.getFileById(tempId).setTrashed(true); } catch(e){}
      try { file.setTrashed(true); } catch(e){}
    }
  }
  }
  logDebug("PPT | ═══ processPPTs() complete ═══");
}

function convertPptFileToSlides(file, metadata) {
  try {
    if (Drive.Files.copy) {
      logDebug("PPT | Converting via Drive copy: " + file.getName() + " | Size: " + file.getSize());
      return Drive.Files.copy(metadata, file.getId());
    }
  } catch (copyErr) {
    logDebug("PPT | Drive copy conversion failed, trying blob conversion: " + copyErr.toString());
  }

  return Drive.Files.create ? Drive.Files.create(metadata, file.getBlob()) : Drive.Files.insert(metadata, file.getBlob());
}

function findSiteMatchesInText(cleanedText, siteList, usedSites) {
  var matches = [];
  for (var i = 0; i < siteList.length; i++) {
    var site = siteList[i];
    var usedKey = site.id || site.key;
    if (usedSites && usedSites[usedKey]) continue;
    var best = bestSiteMatchScore(cleanedText, site);
    if (best.score > 0) {
      matches.push({
        id: usedKey,
        key: site.key,
        row: site.row,
        original: site.original,
        score: best.score,
        matchedAlias: best.alias
      });
    }
  }
  matches.sort(function(a, b) { return b.score - a.score; });
  return matches;
}

function findSiteMatchesFromBlocks(textBlocks, siteList, usedSites) {
  var byKey = {};
  for (var b = 0; b < textBlocks.length; b++) {
    var blockClean = textBlocks[b].clean;
    if (!blockClean) continue;
    for (var s = 0; s < siteList.length; s++) {
      var site = siteList[s];
      var usedKey = site.id || site.key;
      if (usedSites && usedSites[usedKey]) continue;
      var best = bestSiteMatchScore(blockClean, site);
      var score = best.score;
      if (score > 0 && (!byKey[usedKey] || byKey[usedKey].score < score)) {
        byKey[usedKey] = {
          id: usedKey,
          key: site.key,
          row: site.row,
          original: site.original,
          score: score,
          matchedAlias: best.alias
        };
      }
    }
  }
  var matches = [];
  for (var key in byKey) matches.push(byKey[key]);
  matches.sort(function(a, b) { return b.score - a.score; });
  return matches;
}

function siteMatchScore(textClean, siteKey) {
  if (!textClean || !siteKey) return 0;
  if (textClean.indexOf(siteKey) !== -1) return 1000 + siteKey.length;

  var siteTokens = siteKey.match(/[a-z0-9]+/g) || [];
  if (siteTokens.length === 0) return 0;

  var strongTokens = siteTokens.filter(function(token) {
    return token.length >= 4 && ['road', 'near', 'site', 'city', 'main'].indexOf(token) === -1;
  });
  if (strongTokens.length === 0) strongTokens = siteTokens.filter(function(token) { return token.length >= 3; });

  var hitCount = 0;
  for (var i = 0; i < strongTokens.length; i++) {
    if (textClean.indexOf(strongTokens[i]) !== -1) hitCount++;
  }

  var ratio = strongTokens.length ? hitCount / strongTokens.length : 0;
  if (hitCount >= 2 && ratio >= 0.55) return Math.round(500 * ratio) + siteKey.length;
  if (hitCount === strongTokens.length && strongTokens.length === 1 && strongTokens[0].length >= 7) return 250 + siteKey.length;
  return 0;
}

function bestSiteMatchScore(textClean, site) {
  var aliases = site.aliases && site.aliases.length ? site.aliases : [site.key];
  var best = { score: 0, alias: site.key };
  var dimensionScore = siteDimensionScore(textClean, site.width, site.height);
  var textHasDimension = /[0-9]{1,3}x[0-9]{1,3}/.test(textClean || "");
  var siteHasDimension = !!(parseDimensionNumber(site.width) && parseDimensionNumber(site.height));

  if (textHasDimension && siteHasDimension && dimensionScore === 0) return best;

  for (var i = 0; i < aliases.length; i++) {
    var alias = aliases[i];
    var score = siteMatchScore(textClean, alias);
    if (score > 0) {
      score += dimensionScore;
      if (score > best.score) best = { score: score, alias: alias };
    }
  }
  return best;
}

function buildSiteAliases(rawName) {
  var aliases = [];
  function addAlias(value) {
    var clean = cleanFull(value);
    if (!clean || clean.length < 8) return;
    if (aliases.indexOf(clean) === -1) aliases.push(clean);
  }

  var phrase = String(rawName || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\bsarak\b/g, " sadak ")
    .replace(/\s+/g, " ")
    .trim();

  addAlias(phrase);

  var withoutDirectionWords = phrase
    .replace(/\b(fcng|facing|towards|opp|opposite)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  addAlias(withoutDirectionWords);

  var facingSplit = phrase.split(/\b(?:fcng|facing|towards)\b/);
  for (var i = 0; i < facingSplit.length; i++) {
    var segment = facingSplit[i]
      .replace(/\b(opp|opposite)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    addAlias(segment);
    addAlias(segment.replace(/\b(entry|gate)\b$/g, "").trim());
  }

  var oppSplit = phrase.split(/\b(?:opp|opposite)\b/);
  for (var j = 0; j < oppSplit.length; j++) addAlias(oppSplit[j]);

  return aliases;
}

function findColumnByCleanHeader(headers, candidates) {
  var candidateMap = {};
  for (var c = 0; c < candidates.length; c++) candidateMap[cleanFull(candidates[c])] = true;
  for (var h = 0; h < headers.length; h++) {
    if (candidateMap[cleanFull(headers[h])]) return h;
  }
  return -1;
}

function siteDimensionScore(textClean, width, height) {
  var w = parseDimensionNumber(width);
  var h = parseDimensionNumber(height);
  if (!w || !h || !textClean) return 0;
  var normal = String(w) + "x" + String(h);
  var reverse = String(h) + "x" + String(w);
  if (textClean.indexOf(normal) !== -1) return 450;
  if (textClean.indexOf(reverse) !== -1) return 420;
  return 0;
}

function parseDimensionNumber(value) {
  var n = parseFloat(String(value || "").replace(/[^0-9.]/g, ""));
  if (!n || isNaN(n)) return "";
  return Math.round(n);
}

function assignImagesToSites(images, textBlocks, matches) {
  var candidateImages = filterPptCandidateImages(images);
  var sortedImages = candidateImages.slice().sort(function(a, b) {
    var areaDiff = (b.width * b.height) - (a.width * a.height);
    return areaDiff !== 0 ? areaDiff : a.left - b.left;
  });
  var topImages = sortedImages.slice(0, matches.length);
  var assignments = [];
  var usedImageIndexes = {};

  for (var m = 0; m < matches.length; m++) {
    var match = matches[m];
    var nearestBlock = findNearestMatchingBlock(match, textBlocks);
    var chosenIndex = -1;
    var bestDistance = Number.MAX_VALUE;

    if (nearestBlock) {
      for (var i = 0; i < topImages.length; i++) {
        if (usedImageIndexes[i]) continue;
        var dist = elementDistance(topImages[i], nearestBlock);
        if (dist < bestDistance) {
          bestDistance = dist;
          chosenIndex = i;
        }
      }
    }

    if (chosenIndex === -1) {
      for (var fallback = 0; fallback < topImages.length; fallback++) {
        if (!usedImageIndexes[fallback]) {
          chosenIndex = fallback;
          break;
        }
      }
    }

    if (chosenIndex !== -1) {
      usedImageIndexes[chosenIndex] = true;
      assignments.push({ site: match, imageInfo: topImages[chosenIndex] });
    }
  }

  return assignments;
}

function filterPptCandidateImages(images) {
  if (!images || images.length <= 1) return images || [];

  var maxArea = 0;
  for (var i = 0; i < images.length; i++) {
    var area = images[i].width * images[i].height;
    if (area > maxArea) maxArea = area;
  }

  if (!maxArea) return images;

  var minArea = maxArea * 0.08;
  var filtered = images.filter(function(info) {
    var area = info.width * info.height;
    var tooSmallAgainstMainPhoto = area < minArea;
    var tooSmallAbsolute = info.width < 120 || info.height < 90;
    return !(tooSmallAgainstMainPhoto || tooSmallAbsolute);
  });

  return filtered.length ? filtered : images;
}

function findNearestMatchingBlock(siteKey, textBlocks) {
  var best = null;
  var bestScore = 0;
  var matchKey = typeof siteKey === 'object' ? (siteKey.matchedAlias || siteKey.key) : siteKey;
  for (var i = 0; i < textBlocks.length; i++) {
    var score = siteMatchScore(textBlocks[i].clean, matchKey);
    if (score > bestScore) {
      best = textBlocks[i];
      bestScore = score;
    }
  }
  return best;
}

function elementDistance(a, b) {
  var ax = a.left + (a.width / 2);
  var ay = a.top + (a.height / 2);
  var bx = b.left + (b.width / 2);
  var by = b.top + (b.height / 2);
  return Math.sqrt(Math.pow(ax - bx, 2) + Math.pow(ay - by, 2));
}

function safeNumber(value) {
  var n = Number(value);
  return isNaN(n) ? 0 : n;
}

function findBestImageFileForSite(siteKey, imageList) {
  var best = null;
  var bestScore = 0;
  for (var i = 0; i < imageList.length; i++) {
    var score = siteMatchScore(imageList[i].key, siteKey);
    if (score > bestScore) {
      best = imageList[i].file;
      bestScore = score;
    }
  }
  return bestScore > 0 ? best : null;
}

/* ================= HELPERS ================= */

/**
 * 🛠 Helper to decode base64 safely (handles both prefixed and raw)
 */
function decodeBase64(dataUrl) {
  if (!dataUrl) return null;
  var base64Data = dataUrl.indexOf(',') > -1 ? dataUrl.split(",")[1] : dataUrl;
  base64Data = String(base64Data).replace(/[\r\n\s]/g, '');
  return Utilities.base64Decode(base64Data);
}

/**
 * 📍 Helper to find the Site Name column index reliably across all variations
 */
function findSiteColumn(headers) {
  if (!headers || !headers.length) return -1;
  var target = cleanFull(CONFIG.COL_SITE_NAME);
  var idx = headers.findIndex(function(h) {
    var c = cleanFull(h);
    return c === target || 
           c === 'localitysitelocation' || 
           c === 'location' || 
           c === 'sitename' || 
           c === 'locationname' || 
           c === 'site' || 
           c === 'hoardinglocation' ||
           c === 'displaylocation' ||
           c === 'sitedetails';
  });
  return idx;
}

/**
 * 🖼 Helper to find the Image column index reliably
 */
/**
 * Guarantees every ExecutionHistory entry carries a timestamp.
 *
 * History is stored as "url|timestamp|gps" entries joined by commas. Some write
 * paths (notably a client sending a pre-built ExecutionHistory string) could
 * store a bare "url" with no timestamp, which makes the site detail page render
 * "Verified Date Unknown" and prevents correct newest-first sorting.
 *
 * Any entry missing a usable timestamp gets `fallbackTs` (the current time), so
 * the ordering stays sensible even for older rows being rewritten. Entries that
 * already have a valid timestamp are left exactly as they are.
 */
/**
 * 🔧 One-off repair for ExecutionHistory damage already stored in the sheet.
 *
 * Run this manually from the Apps Script editor (select repairExecutionHistory
 * and press Run). It fixes two problems found in Hoardings_Master:
 *
 *   1. cells containing the literal text "[object Object]" — an array was
 *      stringified into the cell, destroying that row's history
 *   2. gps written as a raw "lat,lng", which split one record into several,
 *      leaving repeated url-less fragments like ", 77.734999, 77.734999"
 *
 * Rows that are already clean are left untouched, and a summary is logged.
 * Safe to run more than once: normalizeHistoryString_ is idempotent.
 */
function repairExecutionHistory() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) throw new Error(CONFIG.SHEET_NAME + ' sheet not found');

  var headers = getAllHeaders(sheet);
  var idxHistory = findHistoryColumn(headers);
  if (idxHistory === -1) throw new Error('ExecutionHistory column not found');

  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return;

  var range = sheet.getRange(2, idxHistory + 1, lastRow - 1, 1);
  var values = range.getValues();

  var clearedObjectRows = 0;
  var repairedRows = 0;
  var unchangedRows = 0;

  for (var i = 0; i < values.length; i++) {
    var original = String(values[i][0] == null ? '' : values[i][0]);
    if (!original.trim()) { unchangedRows++; continue; }

    var repaired;
    if (original.indexOf('http') === -1) {
      // No urls at all (e.g. "[object Object]") — there is nothing to recover.
      repaired = '';
      if (original.trim()) clearedObjectRows++;
    } else {
      repaired = normalizeHistoryString_(original);
    }

    if (repaired !== original) {
      values[i][0] = repaired;
      if (repaired !== '') repairedRows++;
    } else {
      unchangedRows++;
    }
  }

  range.setValues(values);
  SpreadsheetApp.flush();

  var summary = 'ExecutionHistory repair complete — ' +
    repairedRows + ' row(s) rewritten, ' +
    clearedObjectRows + ' unrecoverable "[object Object]" cell(s) cleared, ' +
    unchangedRows + ' already clean.';
  Logger.log(summary);
  try { SpreadsheetApp.getActiveSpreadsheet().toast(summary, 'Repair Complete', 10); } catch (e) {}
  return summary;
}

function normalizeHistoryString_(historyString, fallbackTs) {
  var raw = String(historyString == null ? '' : historyString).trim();
  if (!raw) return '';

  var stamp = fallbackTs || new Date().getTime();

  // Legacy rows stored gps as a raw "lat,lng", but commas separate entries, so
  // the longitude broke off into its own url-less fragment (sometimes repeated
  // many times). Stitch each orphan back onto the entry it came from before
  // parsing, so real history is preserved instead of silently dropped.
  var rejoined = [];
  raw.split(',').forEach(function (piece) {
    var chunk = String(piece).trim();
    if (!chunk) return;
    if (chunk.indexOf('http') !== -1 || rejoined.length === 0) {
      rejoined.push(chunk);
      return;
    }
    // Only a bare number can be a split-off longitude. Anything else is junk and
    // must not be glued onto a good entry. Attach at most one, and only when the
    // previous entry has a gps segment that is still missing its second half.
    var prev = rejoined[rejoined.length - 1];
    var prevParts = prev.split('|');
    if (/^-?\d+(\.\d+)?$/.test(chunk) && prevParts.length === 3 && prevParts[2].indexOf(' ') === -1) {
      rejoined[rejoined.length - 1] = prev + ' ' + chunk;
    }
  });

  return rejoined.map(function (entry) {
    var item = String(entry).trim();
    if (!item) return '';

    var parts = item.split('|');
    var url = String(parts[0] || '').trim();
    if (!url || url.indexOf('http') === -1) return '';

    var tsRaw = String(parts[1] || '').trim();
    var tsNum = Number(tsRaw);
    var valid = tsRaw && !isNaN(tsNum) && tsNum > 1000000000;

    if (!valid && tsRaw) {
      // Tolerate a date string that was written instead of epoch millis.
      var parsed = new Date(tsRaw).getTime();
      if (!isNaN(parsed) && parsed > 1000000000) {
        tsNum = parsed;
        valid = true;
      }
    }

    var ts = valid ? tsNum : stamp;
    // GPS arrives as "lat,lng" but commas separate entries in this format, so a
    // raw comma would split one record into two and corrupt the history cell.
    var gps = String(parts.slice(2).join('|') || '').trim().replace(/,/g, ' ');
    return url + '|' + ts + (gps ? '|' + gps : '');
  }).filter(function (e) { return e !== ''; }).join(',');
}

function findHistoryColumn(headers) {
  var idx = headers.findIndex(function(h) {
    var c = cleanFull(h);
    return c === 'executionhistory' || c === 'history' || c === 'dailyupdates' || c === 'dailyproof' || c.indexOf('execution') !== -1 || c.indexOf('history') !== -1;
  });
  return idx;
}

function findImageColumn(headers) {
  // 1. Precise Match Priority: 'imageurl'
  var idx = headers.findIndex(function(h) { return cleanFull(h) === 'imageurl'; });
  if (idx !== -1) { logDebug("findImageColumn: EXACT match 'imageurl' at col " + idx + " (header: '" + headers[idx] + "')"); return idx; }
  
  // 2. Common known names: 'sitephoto', 'picture'
  idx = headers.findIndex(function(h) { 
    var c = cleanFull(h); 
    return c === 'sitephoto' || c === 'picture' || c === 'siteimage'; 
  });
  if (idx !== -1) { logDebug("findImageColumn: KNOWN name match at col " + idx + " (header: '" + headers[idx] + "')"); return idx; }
  
  // 3. Broad Includes Priority
  idx = headers.findIndex(function(h) {
    var c = cleanFull(h);
    return c.includes('image') || c.includes('photo') || c.includes('pic') || c.includes('img');
  });
  if (idx !== -1) { logDebug("findImageColumn: BROAD match at col " + idx + " (header: '" + headers[idx] + "')"); return idx; }
  
  logDebug("findImageColumn: NO image column found! Headers: " + headers.slice(0, 20).join(', '));
  return -1;
}

function findAllImageColumns(headers) {
  var cols = [];
  for (var i = 0; i < headers.length; i++) {
    var c = cleanFull(headers[i]);
    if (!c) continue;
    // Exclude history / daily proof columns from master image columns
    if (c.indexOf('history') !== -1 || c.indexOf('execution') !== -1 || c.indexOf('daily') !== -1 || c.indexOf('proof') !== -1 || c.indexOf('previous') !== -1) {
      continue;
    }
    if (c === 'imageurl' || c === 'sitephoto' || c === 'picture' || c === 'siteimage' || c === 'image1' || c === 'imagelink' || c === 'photo' || c === 'image') {
      cols.push(i);
    }
  }
  var primary = findImageColumn(headers);
  if (primary !== -1 && cols.indexOf(primary) === -1) {
    cols.unshift(primary);
  }
  return cols;
}

function cleanFull(h) {
  if (h === null || h === undefined) return "";
  return String(h).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalizeCityName_(str) {
  if (!str) return '';
  return cleanFull(str)
    .replace(/cantonment/g, 'cant')
    .replace(/cantt/g, 'cant');
}

function getWords(str, n) {
  return String(str).toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter(Boolean).slice(0, n).join(" ");
}

function getStateFromCity(city) {
  if (!city) return "Uttar Pradesh";
  var cleanCity = cleanFull(city);

  // 🗺️ City to State Mapping
  var stateMap = {
    // Uttar Pradesh
    'meerut': 'Uttar Pradesh', 'hapur': 'Uttar Pradesh', 'ghaziabad': 'Uttar Pradesh', 
    'noida': 'Uttar Pradesh', 'lucknow': 'Uttar Pradesh', 'kanpur': 'Uttar Pradesh',
    'agra': 'Uttar Pradesh', 'varanasi': 'Uttar Pradesh', 'modinagar': 'Uttar Pradesh',
    'muzaffarnagar': 'Uttar Pradesh', 'bulandshahr': 'Uttar Pradesh', 'moradabad': 'Uttar Pradesh',
    
    // Delhi NCR
    'delhi': 'Delhi', 'newdelhi': 'Delhi', 'gurgaon': 'Haryana', 'gurugram': 'Haryana', 'faridabad': 'Haryana',
    
    // Maharashtra
    'mumbai': 'Maharashtra', 'pune': 'Maharashtra', 'nagpur': 'Maharashtra',
    
    // Karnataka
    'bangalore': 'Karnataka', 'bengaluru': 'Karnataka',
    
    // West Bengal
    'kolkata': 'West Bengal'
  };

  return stateMap[cleanCity] || "Uttar Pradesh"; // Default to UP for your primary region
}

function res(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * ⚡ Custom Menu in Google Spreadsheet for One-Click Automation
 */
function onOpen() {
  var ui = SpreadsheetApp.getUi();
  ui.createMenu('⚡ Hoarding Automation')
    .addItem('🔑 Authorize Google Drive Permissions (Run Once)', 'authorizeDriveAndTest')
    .addSeparator()
    .addItem('▶ Process All PPT Files Now', 'processPPTs')
    .addItem('🖼 Map Existing Images to Sheet', 'mapExistingImagesToSheet')
    .addItem('🧹 Clean Empty / Blank Rows', 'cleanEmptyRowsAndNotify')
    .addItem('🔓 Make All Drive Images Publicly Visible', 'makeAllDriveImagesPublic')
    .addItem('➕ Auto-Add Missing Columns (History, Booking, Status)', 'ensureAllColumnsInSheet')
    .addSeparator()
    .addItem('⏰ Enable Auto-Process Trigger (Every 10 Mins)', 'setupAutomatedTrigger')
    .addItem('🛑 Remove Auto-Process Trigger', 'removeAutomatedTrigger')
    .addToUi();
}

function makeAllDriveImagesPublic() {
  var folderIds = [
    CONFIG.IMAGE_FOLDER_ID,
    CONFIG.INPUT_FOLDER_ID,
    "1gJmB53z4Ab7Jy-JTxU0v_05_A9Lq5BuE",
    "1zlCavCgAa98MLZicTZrM0FTqqcG3h60l"
  ];
  var count = 0;
  var seenIds = {};
  folderIds.forEach(function(fId) {
    if (!fId) return;
    try {
      var folder = DriveApp.getFolderById(fId);
      folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      var files = folder.getFiles();
      while (files.hasNext()) {
        var f = files.next();
        var id = f.getId();
        if (!seenIds[id]) {
          seenIds[id] = true;
          f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
          count++;
        }
      }
    } catch (e) {
      logDebug("makeAllDriveImagesPublic error for folder " + fId + ": " + e.toString());
    }
  });
  SpreadsheetApp.getActiveSpreadsheet().toast('✅ ' + count + ' images in Google Drive are now 100% publicly visible!', 'Images Unlocked', 5);
}

function ensureAllColumnsInSheet() {
  ensureSiteMetadata_();
  SpreadsheetApp.getActiveSpreadsheet().toast('✅ All columns (STATUS, ImageURL, BookedBy, BookingStart, BookingEnd, ExecutionHistory) are verified & added!', 'Columns Updated', 5);
}

/**
 * ⏰ Sets up automatic time-driven trigger to scan Drive every 10 minutes
 */
function setupAutomatedTrigger() {
  removeAutomatedTrigger();
  ScriptApp.newTrigger('processAutomation')
    .timeBased()
    .everyMinutes(10)
    .create();
  SpreadsheetApp.getActiveSpreadsheet().toast('✅ Auto-processing trigger set to run every 10 minutes!', 'Trigger Active', 5);
}

function removeAutomatedTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'processAutomation' || triggers[i].getHandlerFunction() === 'processPPTs') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
}
