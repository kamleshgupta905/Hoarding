import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { getAdminSession } from './secureApi';
import firebaseConfig from '../../firebase-applet-config.json';
import blueprint from '../../firebase-blueprint.json';

// Initialize Firebase App, Firestore (with named database ID), and Auth
const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

/**
 * Structured Firestore Error Handler (Mandatory per Firebase Integration Specification)
 */
export function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId || null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Startup connectivity check against Firestore server
 */
export async function testConnection() {
  if (typeof window === 'undefined') return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined' && typeof process !== 'object') {
  testConnection();
}

// Parse validation bounds from firebase-blueprint.json
const HOARDING_PROPS = blueprint?.entities?.Hoarding?.properties || {};
const ID_REGEX = new RegExp(HOARDING_PROPS.hoardingId?.pattern || '^[a-zA-Z0-9_\\-]+$');

const clampStr = (val, propName, fallback = '') => {
  const maxLen = HOARDING_PROPS[propName]?.maxLength || 300;
  const str = String(val ?? fallback).trim();
  return str.slice(0, maxLen);
};

export function toSafeFirestoreId(rawId, fallbackSeed = '') {
  const candidate = String(rawId || fallbackSeed || `ADH-${Date.now()}`)
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, HOARDING_PROPS.hoardingId?.maxLength || 128);
  if (candidate && ID_REGEX.test(candidate)) {
    return candidate;
  }
  return `ADH-${Date.now()}`;
}

export function computeRealtimeMatchingKeys(site = {}, explicitId = '') {
  const keys = new Set();
  const addClean = (val) => {
    const str = String(val || '').trim().toLowerCase();
    if (str && !/^\d+$/.test(str)) keys.add(str);
  };

  addClean(explicitId);
  addClean(site.UniqueID || site['Unique ID'] || site.ID || site._SiteID || site.hoardingId);
  if (explicitId) addClean(toSafeFirestoreId(explicitId));

  const city = String(site.City || site.city || '').trim().toLowerCase();
  const loc = String(
    site['Locality Site Location'] ||
      site['Location '] ||
      site.Location ||
      site['Site Name'] ||
      site.location ||
      ''
  )
    .trim()
    .toLowerCase();
  const facing = String(site.Facing || site['Traffic View'] || site.facing || '').trim().toLowerCase();

  if (loc && facing) {
    keys.add(`${loc}_${facing}`);
    keys.add(toSafeFirestoreId(`${loc}_${facing}`).toLowerCase());
    if (city) {
      keys.add(`${city}_${loc}_${facing}`);
      keys.add(toSafeFirestoreId(`${city}_${loc}_${facing}`).toLowerCase());
    }
  } else if (loc) {
    if (city) {
      keys.add(`${city}_${loc}`);
      keys.add(toSafeFirestoreId(`${city}_${loc}`).toLowerCase());
    }
    if (loc.length > 5 && loc !== 'hoarding site' && loc !== 'unipole') {
      keys.add(loc);
    }
  }

  return Array.from(keys);
}

/**
 * Sanitizes a hoarding object to strictly satisfy firebase-blueprint.json and firestore.rules
 * Note: Images are NEVER stored as base64 in Firestore; only Google Drive / HTTP URLs are persisted.
 */
export function buildFirestoreHoardingPayload(site = {}, hoardingId = '', isCreate = false) {
  const rawCandidateId = String(hoardingId || site.UniqueID || site['Unique ID'] || site.ID || site._SiteID || '').trim();
  const validCandidateId = rawCandidateId && !/^\d+$/.test(rawCandidateId) ? rawCandidateId : '';
  const safeId = toSafeFirestoreId(
    validCandidateId,
    `${site.City || site.city || 'Meerut'}_${site['Locality Site Location'] || site['Location '] || site.Location || 'Site'}_${site.Facing || site['Traffic View'] || ''}`
  );

  const rawImg =
    site.ImageURL ||
    site.imageurl ||
    site['Image URL'] ||
    site['Site Photo'] ||
    site['IMAGE 1'] ||
    site.image ||
    '';
  const cleanImageUrl =
    typeof rawImg === 'string' && !rawImg.startsWith('data:image/') && !rawImg.startsWith('blob:')
      ? clampStr(rawImg, 'imageUrl')
      : '';

  const rawStatus = String(site.STATUS || site.status || site.Status || 'Available').trim();
  const validStatuses = HOARDING_PROPS.status?.enum || ['Available', 'Booked', 'Occupied', 'Disabled'];
  const status = validStatuses.includes(rawStatus) ? rawStatus : 'Available';

  const rawPrice = site['Rental Per Month'] ?? site['Avg Monthly Cost (INR)'] ?? site.Price ?? 0;
  const parsedPrice =
    typeof rawPrice === 'string'
      ? parseFloat(rawPrice.replace(/[^0-9.]/g, '')) || 0
      : Number(rawPrice) || 0;
  const rentalPerMonth = Math.min(100000000, Math.max(0, parsedPrice));

  const rawQty = Number(site.Qty || site.Units || 1);
  const qty = Number.isFinite(rawQty) ? Math.min(1000, Math.max(0, rawQty)) : 1;

  const scheduleStr = Array.isArray(site.BookingSchedule)
    ? JSON.stringify(site.BookingSchedule)
    : typeof site.BookingSchedule === 'string'
      ? site.BookingSchedule
      : '[]';

  const rawExecHist = typeof site.ExecutionHistory === 'string' ? site.ExecutionHistory : '';
  const cleanExecHist = rawExecHist.includes('data:image/')
    ? rawExecHist
        .split(',')
        .filter((p) => !p.includes('data:image/'))
        .join(',')
    : rawExecHist;

  const adminSess = typeof getAdminSession === 'function' ? getAdminSession() : '';
  const uid =
    auth.currentUser?.uid ||
    (adminSess ? toSafeFirestoreId(`sess_${String(adminSess).slice(0, 64)}`) : 'sess_admin_default');

  const payload = {
    hoardingId: safeId,
    sl: clampStr(site.SL || site['S. No.'] || site['SL NO'] || '', 'sl'),
    city: clampStr(site.City || site.city || 'Meerut', 'city', 'Meerut') || 'Meerut',
    locality: clampStr(site.Locality || site.Area || '', 'locality'),
    location:
      clampStr(
        site.Location || site['Location '] || site['Locality Site Location'] || 'Hoarding Site',
        'location',
        'Hoarding Site'
      ) || 'Hoarding Site',
    facing: clampStr(site.Facing || site['Traffic View'] || '', 'facing'),
    trafficFrom: clampStr(site['Traffic From'] || '', 'trafficFrom'),
    trafficTo: clampStr(site['Traffic To'] || '', 'trafficTo'),
    media: clampStr(site.Media || site['Type of Site (Unipole/Billboard)'] || 'Unipole', 'media'),
    illumination: clampStr(
      site.Type || site['Media Format (Front Lit / Back Lit / Non Lit)'] || 'NL',
      'illumination'
    ),
    width: clampStr(site.Width || '', 'width'),
    height: clampStr(site.Height || '', 'height'),
    qty,
    totalSqFt: clampStr(site['Total SQ.ft'] || site['Total Sq. Ft'] || '', 'totalSqFt'),
    rentalPerMonth,
    latitude: clampStr(site.Latitude || '', 'latitude'),
    longitude: clampStr(site.Longitude || '', 'longitude'),
    imageUrl: cleanImageUrl,
    executionHistory: clampStr(cleanExecHist, 'executionHistory'),
    visualLandmarks: clampStr(
      site.Visual_Landmarks || site['Visual Landmarks'] || site.Structure_Notes || '',
      'visualLandmarks'
    ),
    status,
    bookedBy: clampStr(site.BookedBy || '', 'bookedBy'),
    bookingStart: clampStr(site.BookingStart || '', 'bookingStart'),
    bookingEnd: clampStr(site.BookingEnd || '', 'bookingEnd'),
    bookingScheduleJson: clampStr(scheduleStr, 'bookingScheduleJson'),
    visibility: site.visibility === 'archived' ? 'archived' : 'public',
    updatedByUid: toSafeFirestoreId(uid, 'sess_admin_default'),
    updatedAt: serverTimestamp(),
  };

  if (isCreate) {
    payload.createdAt = serverTimestamp();
  }

  return { safeId, payload };
}

/**
 * Converts a Firestore Hoarding document back to the normalized application hoarding object format
 */
export function firestoreDocToHoardingFields(docData = {}) {
  if (!docData || typeof docData !== 'object') return null;
  let parsedSchedule = [];
  if (typeof docData.bookingScheduleJson === 'string' && docData.bookingScheduleJson.startsWith('[')) {
    try {
      const parsed = JSON.parse(docData.bookingScheduleJson);
      if (Array.isArray(parsed)) parsedSchedule = parsed;
    } catch {}
  }

  const img = docData.imageUrl || '';
  const updatedAtMs =
    docData.updatedAt && typeof docData.updatedAt.toMillis === 'function'
      ? docData.updatedAt.toMillis()
      : Date.now();

  return {
    UniqueID: docData.hoardingId,
    'Unique ID': docData.hoardingId,
    ID: docData.hoardingId,
    _SiteID: docData.hoardingId,
    SL: docData.sl || '',
    'S. No.': docData.sl || '',
    City: docData.city || 'Meerut',
    city: docData.city || 'Meerut',
    Locality: docData.locality || '',
    Area: docData.locality || '',
    Location: docData.location || '',
    'Location ': docData.location || '',
    'Locality Site Location': docData.location || '',
    Facing: docData.facing || '',
    'Traffic View': docData.facing || '',
    'Traffic From': docData.trafficFrom || '',
    'Traffic To': docData.trafficTo || '',
    Media: docData.media || 'Unipole',
    'Type of Site (Unipole/Billboard)': docData.media || 'Unipole',
    Type: docData.illumination || 'NL',
    'Media Format (Front Lit / Back Lit / Non Lit)': docData.illumination || 'NL',
    Width: docData.width || '',
    Height: docData.height || '',
    Qty: docData.qty ?? 1,
    Units: docData.qty ?? 1,
    'Total SQ.ft': docData.totalSqFt || '',
    'Rental Per Month': docData.rentalPerMonth ?? 0,
    'Avg Monthly Cost (INR)': docData.rentalPerMonth ?? 0,
    Price: docData.rentalPerMonth ?? 0,
    Latitude: docData.latitude || '',
    Longitude: docData.longitude || '',
    ...(img
      ? {
          ImageURL: img,
          imageurl: img,
          'Image URL': img,
          'Site Photo': img,
          'IMAGE 1': img,
          Picture: img,
          'Image Link': img,
          imageLink: img,
          Image: img,
          image: img,
          Photo: img,
          photo: img,
        }
      : {}),
    ExecutionHistory: docData.executionHistory || '',
    Visual_Landmarks: docData.visualLandmarks || '',
    'Visual Landmarks': docData.visualLandmarks || '',
    Structure_Notes: docData.visualLandmarks || '',
    STATUS: docData.status || 'Available',
    status: docData.status || 'Available',
    Status: docData.status || 'Available',
    BookedBy: docData.bookedBy || '',
    BookingStart: docData.bookingStart || '',
    BookingEnd: docData.bookingEnd || '',
    BookingSchedule: parsedSchedule,
    _RealtimeUpdatedAt: updatedAtMs,
  };
}

/**
 * Upserts a hoarding document in Firestore when authenticated via Admin Portal or Firebase Auth
 */
export async function upsertFirestoreHoarding(site, explicitId = '') {
  const { safeId, payload } = buildFirestoreHoardingPayload(site, explicitId, false);
  const path = `hoardings/${safeId}`;
  const docRef = doc(db, 'hoardings', safeId);

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      const createPayload = {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(docRef, createPayload);
    } else {
      const existingData = snap.data();
      // Preserve existing clean Drive image URL in Firestore if current mutation didn't include a new Drive URL yet
      const finalImageUrl = payload.imageUrl || existingData.imageUrl || '';
      const updatePayload = {
        ...payload,
        imageUrl: finalImageUrl,
        hoardingId: existingData.hoardingId || safeId,
        createdAt: existingData.createdAt,
        updatedAt: serverTimestamp(),
      };
      await updateDoc(docRef, updatePayload);
    }
    return safeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Soft-archives (deletes) a hoarding document in Firestore so all connected devices
 * (Vercel Web, Desktop .exe, Mobile) receive the real-time deletion event via onSnapshot
 */
export async function deleteFirestoreHoarding(hoardingId, deletedKeys = []) {
  if (!hoardingId) return;
  const safeId = toSafeFirestoreId(hoardingId);
  const path = `hoardings/${safeId}`;
  const docRef = doc(db, 'hoardings', safeId);

  try {
    const encodedKeys = Array.isArray(deletedKeys) && deletedKeys.length > 0
      ? deletedKeys.slice(0, 6).join('|')
      : safeId;
    const { payload } = buildFirestoreHoardingPayload(
      {
        UniqueID: safeId,
        City: 'Archived',
        Location: encodedKeys,
        STATUS: 'Disabled',
        visibility: 'archived',
      },
      safeId,
      false
    );
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = snap.data();
      await updateDoc(docRef, {
        ...payload,
        hoardingId: existingData.hoardingId || safeId,
        createdAt: existingData.createdAt,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (auth.currentUser) {
      try {
        await deleteDoc(docRef);
        return;
      } catch {}
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Optional Google Sign-In helper for Firebase Admin writes
 */
export async function signInFirebaseAdminWithGoogle() {
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export function subscribeFirebaseAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

// ============================================================================
// ⚡ UNIFIED REAL-TIME SYNC ENGINE (WebSocket + Server Store + Firestore + BroadcastChannel)
// ============================================================================

const CLIENT_SENDER_ID = `client_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
let wsConnection = null;
let wsReconnectTimer = null;
let broadcastChannel = null;
const realtimeListeners = new Set();
let cachedServerRealtimeState = {
  version: 0,
  deleteAllAt: 0,
  deletedKeys: [],
  mutations: {},
};

function notifyRealtimeListeners(event) {
  realtimeListeners.forEach((listener) => {
    try {
      listener(event, cachedServerRealtimeState);
    } catch (err) {
      console.warn('[Realtime Sync] Listener error:', err);
    }
  });
}

function mergeIncomingRealtimeEventIntoLocalCache(event) {
  if (!event || typeof event !== 'object') return;
  const action = String(event.action || '').trim();
  const now = Number(event.updatedAt) || Date.now();
  if (event.version) {
    cachedServerRealtimeState.version = Math.max(
      cachedServerRealtimeState.version,
      Number(event.version) || 0
    );
  }

  if (action === 'DELETE_ALL_HOARDINGS' || action === 'deleteAllHoardings') {
    cachedServerRealtimeState.deleteAllAt = now;
    cachedServerRealtimeState.mutations = {};
    const incomingDeleted = Array.isArray(event.deletedKeys) ? event.deletedKeys : [];
    cachedServerRealtimeState.deletedKeys = Array.from(
      new Set([...cachedServerRealtimeState.deletedKeys, ...incomingDeleted])
    );
    return;
  }

  if (
    action === 'DELETE_HOARDING' ||
    action === 'BULK_DELETE_HOARDINGS' ||
    action === 'deleteHoarding' ||
    action === 'deleteCityHoardings'
  ) {
    const incomingDeleted = Array.isArray(event.deletedKeys)
      ? event.deletedKeys.map((k) => String(k || '').trim().toLowerCase()).filter(Boolean)
      : [];
    if (event.siteId) {
      incomingDeleted.push(String(event.siteId).trim().toLowerCase());
    }
    const deletedSet = new Set([...cachedServerRealtimeState.deletedKeys, ...incomingDeleted]);
    cachedServerRealtimeState.deletedKeys = Array.from(deletedSet);

    Object.keys(cachedServerRealtimeState.mutations).forEach((k) => {
      const entry = cachedServerRealtimeState.mutations[k];
      if (
        deletedSet.has(k) ||
        (entry?.keys && entry.keys.some((ek) => deletedSet.has(String(ek).toLowerCase())))
      ) {
        delete cachedServerRealtimeState.mutations[k];
      }
    });
    return;
  }

  if (
    action === 'ADD_HOARDING' ||
    action === 'UPDATE_HOARDING' ||
    action === 'UPDATE_BOOKING' ||
    action === 'addHoarding' ||
    action === 'updateHoarding'
  ) {
    const fields = event.fields && typeof event.fields === 'object' ? event.fields : {};
    const siteId = String(
      event.siteId ||
        fields.UniqueID ||
        fields['Unique ID'] ||
        fields.ID ||
        fields._SiteID ||
        ''
    )
      .trim()
      .toLowerCase();
    const explicitKeys = Array.isArray(event.keys)
      ? event.keys.map((k) => String(k || '').trim().toLowerCase()).filter(Boolean)
      : [];
    const derivedKeys = computeRealtimeMatchingKeys(fields, siteId);
    const primaryKey = siteId || explicitKeys[0] || derivedKeys[0] || `site_${now}`;
    const prev = cachedServerRealtimeState.mutations[primaryKey];
    const allKeys = Array.from(new Set([primaryKey, ...explicitKeys, ...derivedKeys, ...(prev?.keys || [])]));

    if (allKeys.length > 0) {
      const keySet = new Set(allKeys);
      cachedServerRealtimeState.deletedKeys = cachedServerRealtimeState.deletedKeys.filter(
        (dk) => !keySet.has(dk)
      );
    }

    const mergedFields = {
      ...(prev?.fields || {}),
      ...fields,
    };
    // Protect an existing Drive image URL from being overwritten by an empty image field
    if (prev?.fields?.ImageURL && !fields.ImageURL) {
      const keepImg = prev.fields.ImageURL;
      Object.assign(mergedFields, {
        ImageURL: keepImg,
        imageurl: keepImg,
        'Image URL': keepImg,
        'Site Photo': keepImg,
        'IMAGE 1': keepImg,
        Picture: keepImg,
        'Image Link': keepImg,
        imageLink: keepImg,
        Image: keepImg,
        image: keepImg,
        Photo: keepImg,
        photo: keepImg,
      });
    }

    const mutationRecord = {
      siteId: primaryKey,
      keys: allKeys,
      fields: mergedFields,
      action: action === 'addHoarding' || action === 'ADD_HOARDING' ? 'ADD_HOARDING' : 'UPDATE_HOARDING',
      updatedAt: now,
    };

    // Index under primaryKey AND every composite matching key so normalizeHoarding(sheetRow)
    // always finds the mutation even when the Google Sheet row lacks an auto-generated UniqueID
    cachedServerRealtimeState.mutations[primaryKey] = mutationRecord;
    allKeys.forEach((k) => {
      if (k) cachedServerRealtimeState.mutations[k] = mutationRecord;
    });
  }
}

/**
 * Fetches the authoritative real-time state from the backend server
 */
export async function fetchRealtimeServerState() {
  if (
    typeof window === 'undefined' ||
    !window.location ||
    !window.location.host ||
    window.location.protocol === 'file:' ||
    window.location.host.includes('vercel.app') ||
    typeof fetch !== 'function'
  ) {
    return cachedServerRealtimeState;
  }
  try {
    const res = await fetch(`/api/realtime/state?_t=${Date.now()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (res && res.ok) {
      const data = await res.json();
      if (data && data.ok && data.state) {
        cachedServerRealtimeState = {
          version: Number(data.state.version) || 1,
          deleteAllAt: Number(data.state.deleteAllAt) || 0,
          deletedKeys: Array.isArray(data.state.deletedKeys) ? data.state.deletedKeys : [],
          mutations:
            data.state.mutations && typeof data.state.mutations === 'object'
              ? { ...cachedServerRealtimeState.mutations, ...data.state.mutations }
              : cachedServerRealtimeState.mutations,
        };
      }
    }
  } catch {
    // Offline or static host: gracefully use in-memory + Firestore state
  }
  return cachedServerRealtimeState;
}

export function getCachedRealtimeServerState() {
  return cachedServerRealtimeState;
}

export function reconcileRealtimeDeletedKeys(liveKeysSet) {
  if (!liveKeysSet || !(liveKeysSet instanceof Set)) return;
  if (Array.isArray(cachedServerRealtimeState.deletedKeys)) {
    cachedServerRealtimeState.deletedKeys = cachedServerRealtimeState.deletedKeys.filter((k) =>
      liveKeysSet.has(String(k).trim().toLowerCase())
    );
  }
}

/**
 * Publishes an inventory CRUD or booking mutation in real time across:
 * 1) Local in-memory real-time state
 * 2) Cross-tab BroadcastChannel
 * 3) Server-authoritative REST + WebSocket broadcast (/api/realtime/mutate & /ws/realtime)
 * 4) Firebase Firestore real-time database (works across Web, Desktop .exe, Mobile)
 */
export async function publishRealtimeMutation(mutation = {}) {
  const derivedKeys = computeRealtimeMatchingKeys(mutation.fields || {}, mutation.siteId || '');
  const mergedKeys = Array.from(
    new Set([
      ...(Array.isArray(mutation.keys) ? mutation.keys : []),
      ...derivedKeys,
    ])
  );
  const payload = {
    ...mutation,
    keys: mergedKeys,
    updatedAt: mutation.updatedAt || Date.now(),
    senderId: CLIENT_SENDER_ID,
  };

  // 1. Update local state cache immediately
  mergeIncomingRealtimeEventIntoLocalCache(payload);

  // 2. Broadcast across local browser tabs via BroadcastChannel
  if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
    try {
      if (!broadcastChannel) {
        broadcastChannel = new BroadcastChannel('adh_realtime_sync');
      }
      if (broadcastChannel) {
        broadcastChannel.postMessage({
          type: 'REALTIME_MUTATION',
          ...payload,
        });
      }
    } catch {}
  }

  // 3. Notify local listeners in current tab if requested
  if (mutation.notifySelf) {
    notifyRealtimeListeners({
      type: 'REALTIME_MUTATION',
      ...payload,
    });
  }

  // 4. Push to Server Real-Time Hub (REST + WebSocket broadcast when running full-stack server)
  if (
    typeof window !== 'undefined' &&
    window.location &&
    window.location.host &&
    window.location.protocol !== 'file:' &&
    !window.location.host.includes('vercel.app') &&
    typeof fetch === 'function'
  ) {
    fetch('/api/realtime/mutate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {
      if (wsConnection && wsConnection.readyState === 1) {
        try {
          wsConnection.send(
            JSON.stringify({
              type: 'REALTIME_MUTATE',
              ...payload,
            })
          );
        } catch {}
      }
    });
  }

  // 5. Sync to Firebase Firestore across Vercel Web, Desktop .exe (file://), and Mobile APK
  const isVitest =
    typeof import.meta !== 'undefined' && Boolean(import.meta.env && import.meta.env.VITEST);
  if (typeof window !== 'undefined' && !isVitest) {
    const action = String(payload.action || '').trim();
    if (
      (action === 'ADD_HOARDING' ||
        action === 'UPDATE_HOARDING' ||
        action === 'UPDATE_BOOKING' ||
        action === 'addHoarding' ||
        action === 'updateHoarding') &&
      payload.fields
    ) {
      upsertFirestoreHoarding(payload.fields, payload.siteId).catch((err) => {
        console.warn('[Firestore Real-Time Sync] Write notice:', err.message);
      });
    } else if (
      action === 'DELETE_HOARDING' ||
      action === 'BULK_DELETE_HOARDINGS' ||
      action === 'deleteHoarding' ||
      action === 'deleteCityHoardings'
    ) {
      const delId = payload.siteId || (Array.isArray(payload.deletedKeys) ? payload.deletedKeys[0] : '');
      if (delId) {
        deleteFirestoreHoarding(delId, payload.deletedKeys).catch((err) => {
          console.warn('[Firestore Real-Time Sync] Delete notice:', err.message);
        });
      }
    }
  }
}

/**
 * Connects to the real-time WebSocket stream, BroadcastChannel, and Firestore onSnapshot
 */
export function initRealtimeSyncSubscription(onMutationCallback) {
  if (typeof onMutationCallback === 'function') {
    realtimeListeners.add(onMutationCallback);
  }

  const isVitest =
    typeof import.meta !== 'undefined' && Boolean(import.meta.env && import.meta.env.VITEST);
  if (typeof window === 'undefined' || isVitest) {
    return () => {
      if (typeof onMutationCallback === 'function') {
        realtimeListeners.delete(onMutationCallback);
      }
    };
  }

  // 1. Setup BroadcastChannel for instant multi-tab sync
  try {
    if (!broadcastChannel && typeof BroadcastChannel !== 'undefined') {
      broadcastChannel = new BroadcastChannel('adh_realtime_sync');
      broadcastChannel.onmessage = (ev) => {
        const data = ev?.data;
        if (data && data.type === 'REALTIME_MUTATION' && data.senderId !== CLIENT_SENDER_ID) {
          mergeIncomingRealtimeEventIntoLocalCache(data);
          notifyRealtimeListeners(data);
        }
      };
    }
  } catch {}

  // 2. Setup WebSocket connection to /ws/realtime (when running on full-stack Node/Express server)
  const connectWebSocket = () => {
    if (typeof WebSocket === 'undefined') return;
    if (wsConnection && (wsConnection.readyState === 0 || wsConnection.readyState === 1)) {
      return;
    }
    try {
      const protocol = window.location?.protocol === 'https:' ? 'wss:' : 'ws:';
      const host = window.location?.host || '';
      if (!host || host.includes('vercel.app') || window.location?.protocol === 'file:') return;
      const wsUrl = `${protocol}//${host}/ws/realtime`;
      const ws = new WebSocket(wsUrl);
      wsConnection = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'REALTIME_INIT' && msg.state) {
            cachedServerRealtimeState = {
              version: Number(msg.state.version) || 1,
              deleteAllAt: Number(msg.state.deleteAllAt) || 0,
              deletedKeys: Array.isArray(msg.state.deletedKeys) ? msg.state.deletedKeys : [],
              mutations:
                msg.state.mutations && typeof msg.state.mutations === 'object'
                  ? { ...cachedServerRealtimeState.mutations, ...msg.state.mutations }
                  : cachedServerRealtimeState.mutations,
            };
            notifyRealtimeListeners({ type: 'REALTIME_INIT', state: cachedServerRealtimeState });
          } else if (msg.type === 'REALTIME_MUTATION' && msg.senderId !== CLIENT_SENDER_ID) {
            mergeIncomingRealtimeEventIntoLocalCache(msg);
            notifyRealtimeListeners(msg);
          }
        } catch {}
      };

      ws.onclose = () => {
        wsConnection = null;
        if (wsReconnectTimer) clearTimeout(wsReconnectTimer);
        wsReconnectTimer = setTimeout(connectWebSocket, 4000);
      };

      ws.onerror = () => {
        try {
          ws.close();
        } catch {}
      };
    } catch {}
  };

  connectWebSocket();

  // 3. Setup Firestore onSnapshot listener for /hoardings (works globally across Vercel, Desktop .exe, Mobile & Cloud Run)
  let unsubscribeFirestore = null;
  try {
    const hoardingsQuery = query(
      collection(db, 'hoardings'),
      where('visibility', 'in', ['public', 'archived'])
    );
    unsubscribeFirestore = onSnapshot(
      hoardingsQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        snapshot.docChanges().forEach((change) => {
          const docData = change.doc.data();
          const hoardingId = String(docData?.hoardingId || change.doc.id).trim().toLowerCase();
          if (change.type === 'removed' || docData?.visibility === 'archived') {
            const extraKeys =
              typeof docData?.location === 'string' && docData.location.includes('|')
                ? docData.location.split('|').map((k) => k.trim().toLowerCase()).filter(Boolean)
                : [];
            const delEvent = {
              type: 'REALTIME_MUTATION',
              action: 'DELETE_HOARDING',
              siteId: hoardingId,
              deletedKeys: Array.from(new Set([hoardingId, ...extraKeys])),
              updatedAt: Date.now(),
            };
            mergeIncomingRealtimeEventIntoLocalCache(delEvent);
            notifyRealtimeListeners(delEvent);
          } else if (change.type === 'added' || change.type === 'modified') {
            const fields = firestoreDocToHoardingFields(docData);
            if (fields) {
              const allMatchingKeys = computeRealtimeMatchingKeys(fields, hoardingId);
              const upEvent = {
                type: 'REALTIME_MUTATION',
                action: change.type === 'added' ? 'ADD_HOARDING' : 'UPDATE_HOARDING',
                siteId: hoardingId,
                keys: allMatchingKeys,
                fields,
                updatedAt: fields._RealtimeUpdatedAt || Date.now(),
              };
              mergeIncomingRealtimeEventIntoLocalCache(upEvent);
              notifyRealtimeListeners(upEvent);
            }
          }
        });
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'hoardings');
        } catch {
          // caught after structured logging
        }
      }
    );
  } catch {}

  return () => {
    if (typeof onMutationCallback === 'function') {
      realtimeListeners.delete(onMutationCallback);
    }
    if (unsubscribeFirestore) {
      try {
        unsubscribeFirestore();
      } catch {}
    }
  };
}
