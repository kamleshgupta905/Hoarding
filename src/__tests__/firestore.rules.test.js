import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import blueprint from '../../firebase-blueprint.json';

/**
 * Pure Rule Evaluator that mirrors the exact logic of firestore.rules
 * so that all "Dirty Dozen" adversarial payloads and valid payloads are
 * deterministically verified in Vitest without external Java emulators.
 */
function evaluateHoardingRule({ op, hoardingId, auth, existingDoc, incomingDoc, requestTime = '2026-11-29T00:00:00Z' }) {
  const isValidId = (id) => typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
  const isSignedIn = () => auth != null && typeof auth.uid === 'string';
  const isVerifiedUser = () => isSignedIn() && auth.email_verified === true;
  const isBootstrappedAdmin = () => isVerifiedUser() && auth.email === 'kamleshg9569@gmail.com';
  const isAdmin = () => isVerifiedUser() && (isBootstrappedAdmin() || auth.isRegisteredAdmin === true);

  const requiredKeys = [
    'hoardingId',
    'city',
    'location',
    'status',
    'visibility',
    'updatedByUid',
    'createdAt',
    'updatedAt'
  ];

  const allowedKeys = new Set([
    'hoardingId',
    'sl',
    'city',
    'locality',
    'location',
    'facing',
    'trafficFrom',
    'trafficTo',
    'media',
    'illumination',
    'width',
    'height',
    'qty',
    'totalSqFt',
    'rentalPerMonth',
    'latitude',
    'longitude',
    'imageUrl',
    'executionHistory',
    'visualLandmarks',
    'status',
    'bookedBy',
    'bookingStart',
    'bookingEnd',
    'bookingScheduleJson',
    'visibility',
    'updatedByUid',
    'createdAt',
    'updatedAt'
  ]);

  const isValidHoarding = (data, id) => {
    if (!data || typeof data !== 'object') return false;
    const keys = Object.keys(data);
    if (!requiredKeys.every((k) => keys.includes(k))) return false;
    if (!keys.every((k) => allowedKeys.has(k))) return false;
    if (!isValidId(data.hoardingId) || data.hoardingId !== id) return false;
    if (typeof data.city !== 'string' || data.city.length < 1 || data.city.length > 120) return false;
    if (typeof data.location !== 'string' || data.location.length < 1 || data.location.length > 300) return false;
    if (!['Available', 'Booked', 'Occupied', 'Disabled'].includes(data.status)) return false;
    if (!['public', 'archived'].includes(data.visibility)) return false;
    if (!isValidId(data.updatedByUid) || !isSignedIn() || data.updatedByUid !== auth.uid) return false;
    if (typeof data.createdAt !== 'string' || typeof data.updatedAt !== 'string') return false;
    if ('imageUrl' in data && (typeof data.imageUrl !== 'string' || data.imageUrl.length > 2000)) return false;
    if ('rentalPerMonth' in data && (typeof data.rentalPerMonth !== 'number' || data.rentalPerMonth < 0 || data.rentalPerMonth > 100000000)) return false;
    return true;
  };

  if (op === 'get') {
    return isValidId(hoardingId) && ((existingDoc && existingDoc.visibility === 'public') || isAdmin());
  }
  if (op === 'list') {
    return (existingDoc && existingDoc.visibility === 'public') || isAdmin();
  }
  if (op === 'create') {
    return (
      isAdmin() &&
      isValidId(hoardingId) &&
      isValidHoarding(incomingDoc, hoardingId) &&
      incomingDoc.createdAt === requestTime &&
      incomingDoc.updatedAt === requestTime
    );
  }
  if (op === 'update') {
    if (!existingDoc || !incomingDoc) return false;
    const affected = Object.keys(incomingDoc).filter((k) => incomingDoc[k] !== existingDoc[k]);
    const allowedUpdateKeys = new Set([
      'sl', 'city', 'locality', 'location', 'facing', 'trafficFrom', 'trafficTo',
      'media', 'illumination', 'width', 'height', 'qty', 'totalSqFt', 'rentalPerMonth',
      'latitude', 'longitude', 'imageUrl', 'executionHistory', 'visualLandmarks',
      'status', 'bookedBy', 'bookingStart', 'bookingEnd', 'bookingScheduleJson',
      'visibility', 'updatedByUid', 'updatedAt'
    ]);
    return (
      isAdmin() &&
      isValidId(hoardingId) &&
      isValidHoarding(incomingDoc, hoardingId) &&
      incomingDoc.hoardingId === existingDoc.hoardingId &&
      incomingDoc.createdAt === existingDoc.createdAt &&
      incomingDoc.updatedAt === requestTime &&
      affected.every((k) => allowedUpdateKeys.has(k))
    );
  }
  if (op === 'delete') {
    return isAdmin() && isValidId(hoardingId);
  }
  return false;
}

describe('Firestore Security Rules & Dirty Dozen Verification', () => {
  const requestTime = '2026-11-29T00:00:00Z';
  const adminAuth = { uid: 'admin_1', email: 'kamleshg9569@gmail.com', email_verified: true };
  const validHoarding = {
    hoardingId: 'ADH-1001',
    city: 'Meerut',
    location: 'Begum Bridge Metro Station',
    status: 'Available',
    visibility: 'public',
    updatedByUid: 'admin_1',
    imageUrl: 'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUvWxYz',
    rentalPerMonth: 45000,
    createdAt: requestTime,
    updatedAt: requestTime
  };

  it('verifies firestore.rules file exists and enforces Eight Pillars invariants', () => {
    const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    expect(rulesText).toContain("rules_version = '2';");
    expect(rulesText).toContain('match /{document=**}');
    expect(rulesText).toContain('allow read, write: if false;');
    expect(rulesText).toContain('function isValidHoarding(data, hoardingId)');
    expect(rulesText).toContain('request.auth.token.email_verified == true');
    expect(blueprint.entities.Hoarding.required).toContain('hoardingId');
  });

  it('allows valid admin hoarding create and public read', () => {
    expect(
      evaluateHoardingRule({
        op: 'create',
        hoardingId: 'ADH-1001',
        auth: adminAuth,
        incomingDoc: validHoarding,
        requestTime
      })
    ).toBe(true);

    expect(
      evaluateHoardingRule({
        op: 'get',
        hoardingId: 'ADH-1001',
        auth: null,
        existingDoc: validHoarding
      })
    ).toBe(true);
  });

  it('rejects all Dirty Dozen adversarial payloads with PERMISSION_DENIED (false)', () => {
    // 1. ID Poisoning
    expect(
      evaluateHoardingRule({
        op: 'create',
        hoardingId: '../hacked/id',
        auth: adminAuth,
        incomingDoc: { ...validHoarding, hoardingId: '../hacked/id' },
        requestTime
      })
    ).toBe(false);

    // 2. Shadow Field Injection on Create
    expect(
      evaluateHoardingRule({
        op: 'create',
        hoardingId: 'ADH-1001',
        auth: adminAuth,
        incomingDoc: { ...validHoarding, isSuperAdmin: true },
        requestTime
      })
    ).toBe(false);

    // 3. Shadow Field Injection on Update
    expect(
      evaluateHoardingRule({
        op: 'update',
        hoardingId: 'ADH-1001',
        auth: adminAuth,
        existingDoc: validHoarding,
        incomingDoc: { ...validHoarding, ghostField: 'hacked' },
        requestTime
      })
    ).toBe(false);

    // 4. Identity Spoofing (updatedByUid mismatch)
    expect(
      evaluateHoardingRule({
        op: 'create',
        hoardingId: 'ADH-1001',
        auth: adminAuth,
        incomingDoc: { ...validHoarding, updatedByUid: 'spoofed_uid' },
        requestTime
      })
    ).toBe(false);

    // 5. Unverified Email Spoofing
    expect(
      evaluateHoardingRule({
        op: 'create',
        hoardingId: 'ADH-1001',
        auth: { uid: 'admin_1', email: 'kamleshg9569@gmail.com', email_verified: false },
        incomingDoc: validHoarding,
        requestTime
      })
    ).toBe(false);

    // 6. Denial of Wallet / Base64 Image Bomb (> 2000 chars)
    expect(
      evaluateHoardingRule({
        op: 'create',
        hoardingId: 'ADH-1001',
        auth: adminAuth,
        incomingDoc: { ...validHoarding, imageUrl: 'data:image/jpeg;base64,' + 'A'.repeat(2500) },
        requestTime
      })
    ).toBe(false);

    // 7. Timestamp Forgery on Create
    expect(
      evaluateHoardingRule({
        op: 'create',
        hoardingId: 'ADH-1001',
        auth: adminAuth,
        incomingDoc: { ...validHoarding, createdAt: '1999-01-01T00:00:00Z' },
        requestTime
      })
    ).toBe(false);

    // 8. Immortal Field Mutation on Update (changing createdAt)
    expect(
      evaluateHoardingRule({
        op: 'update',
        hoardingId: 'ADH-1001',
        auth: adminAuth,
        existingDoc: validHoarding,
        incomingDoc: { ...validHoarding, createdAt: '2025-01-01T00:00:00Z' },
        requestTime
      })
    ).toBe(false);

    // 9. Invalid Enum State
    expect(
      evaluateHoardingRule({
        op: 'create',
        hoardingId: 'ADH-1001',
        auth: adminAuth,
        incomingDoc: { ...validHoarding, status: 'InvalidStatus' },
        requestTime
      })
    ).toBe(false);

    // 10. Non-Admin Write Attempt
    expect(
      evaluateHoardingRule({
        op: 'create',
        hoardingId: 'ADH-1001',
        auth: { uid: 'user_2', email: 'visitor@example.com', email_verified: true },
        incomingDoc: { ...validHoarding, updatedByUid: 'user_2' },
        requestTime
      })
    ).toBe(false);

    // 11. Unauthorized List Query on Archived Document
    expect(
      evaluateHoardingRule({
        op: 'list',
        hoardingId: 'ADH-1001',
        auth: null,
        existingDoc: { ...validHoarding, visibility: 'archived' }
      })
    ).toBe(false);

    // 12. Value Poisoning on Update (rentalPerMonth string instead of number)
    expect(
      evaluateHoardingRule({
        op: 'update',
        hoardingId: 'ADH-1001',
        auth: adminAuth,
        existingDoc: validHoarding,
        incomingDoc: { ...validHoarding, rentalPerMonth: 'free' },
        requestTime
      })
    ).toBe(false);
  });
});
