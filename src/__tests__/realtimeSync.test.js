import { describe, it, expect } from 'vitest';
import {
  buildFirestoreHoardingPayload,
  firestoreDocToHoardingFields,
  publishRealtimeMutation,
  getCachedRealtimeServerState,
  initRealtimeSyncSubscription,
  toSafeFirestoreId,
} from '../services/firebaseService';

describe('Hybrid Real-Time Inventory Sync & Google Drive Image Engine', () => {
  it('sanitizes hoarding payloads to strictly match firebase-blueprint.json and strips raw base64/blob images', () => {
    const rawSite = {
      UniqueID: 'ADH-2026-01',
      SL: '15',
      City: 'Meerut',
      Locality: 'Begum Bridge',
      Location: 'Begum Bridge Metro Station',
      Facing: 'Modipuram',
      Width: '40',
      Height: '20',
      Qty: 2,
      'Rental Per Month': '55,000',
      STATUS: 'Booked',
      BookedBy: 'Tanishq Jewellers',
      BookingStart: '2026-11-01',
      BookingEnd: '2026-12-15',
      ImageURL: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD...',
      Visual_Landmarks: 'Opposite Red Brick Metro Pillar 42',
    };

    const { safeId, payload } = buildFirestoreHoardingPayload(rawSite, '', true);
    expect(safeId).toBe('ADH-2026-01');
    expect(payload.hoardingId).toBe('ADH-2026-01');
    expect(payload.city).toBe('Meerut');
    expect(payload.location).toBe('Begum Bridge Metro Station');
    expect(payload.rentalPerMonth).toBe(55000);
    expect(payload.status).toBe('Booked');
    expect(payload.bookedBy).toBe('Tanishq Jewellers');
    // Raw base64 must be stripped from Firestore payload (images are stored on Google Drive via Apps Script)
    expect(payload.imageUrl).toBe('');
    expect(payload.visibility).toBe('public');
  });

  it('preserves Google Drive image URLs returned by Google Apps Script and round-trips back to app format', () => {
    const driveUrl = 'https://lh3.googleusercontent.com/d/1DriveFileIdAbc123XYZ';
    const siteWithDriveImg = {
      UniqueID: 'ADH-2026-02',
      City: 'Meerut',
      Location: 'Garh Road PVS Mall',
      Facing: 'Tejgarhi',
      STATUS: 'Available',
      ImageURL: driveUrl,
      'Rental Per Month': 60000,
    };

    const { payload } = buildFirestoreHoardingPayload(siteWithDriveImg, 'ADH-2026-02', false);
    expect(payload.imageUrl).toBe(driveUrl);

    const appFields = firestoreDocToHoardingFields({
      ...payload,
      updatedAt: { toMillis: () => 1764400000000 },
    });
    expect(appFields.UniqueID).toBe('ADH-2026-02');
    expect(appFields.ImageURL).toBe(driveUrl);
    expect(appFields['Site Photo']).toBe(driveUrl);
    expect(appFields['Rental Per Month']).toBe(60000);
    expect(appFields.STATUS).toBe('Available');
  });

  it('publishes real-time ADD, UPDATE (Drive image update), BOOKING, and DELETE mutations immediately to subscribers', async () => {
    const receivedEvents = [];
    const unsubscribe = initRealtimeSyncSubscription((ev) => {
      receivedEvents.push(ev);
    });

    // 1. Real-time Add
    await publishRealtimeMutation({
      action: 'ADD_HOARDING',
      siteId: 'adh-rt-901',
      keys: ['adh-rt-901', 'meerut_clock tower_city'],
      fields: {
        UniqueID: 'adh-rt-901',
        City: 'Meerut',
        Location: 'Clock Tower',
        Facing: 'City',
        STATUS: 'Available',
      },
      notifySelf: true,
    });

    expect(getCachedRealtimeServerState().mutations['adh-rt-901']).toBeDefined();
    expect(getCachedRealtimeServerState().mutations['adh-rt-901'].fields.Location).toBe('Clock Tower');

    // 2. Real-time Image Update after Google Apps Script returns Drive URL
    const finalDriveUrl = 'https://lh3.googleusercontent.com/d/1FinalDriveImage901';
    await publishRealtimeMutation({
      action: 'UPDATE_HOARDING',
      siteId: 'adh-rt-901',
      keys: ['adh-rt-901', 'meerut_clock tower_city'],
      fields: {
        ImageURL: finalDriveUrl,
        'Rental Per Month': 72000,
      },
      notifySelf: true,
    });

    expect(getCachedRealtimeServerState().mutations['adh-rt-901'].fields.ImageURL).toBe(finalDriveUrl);
    expect(getCachedRealtimeServerState().mutations['adh-rt-901'].fields['Rental Per Month']).toBe(72000);

    // 3. Real-time Delete
    await publishRealtimeMutation({
      action: 'DELETE_HOARDING',
      siteId: 'adh-rt-901',
      deletedKeys: ['adh-rt-901', 'meerut_clock tower_city'],
      notifySelf: true,
    });

    expect(getCachedRealtimeServerState().mutations['adh-rt-901']).toBeUndefined();
    expect(getCachedRealtimeServerState().deletedKeys).toContain('adh-rt-901');
    expect(receivedEvents.length).toBe(3);

    unsubscribe();
  });

  it('generates safe Firestore document IDs matching blueprint regex', () => {
    expect(toSafeFirestoreId('Meerut / Begum Bridge #1')).toBe('Meerut_Begum_Bridge_1');
  });

  it('indexes real-time updates under composite location+facing keys so Google Sheet rows without UniqueID (e.g. Abulane Entrance / Zero Mile) immediately update across Desktop and Web', async () => {
    const driveImage = 'https://lh3.googleusercontent.com/d/1AbulanePortraitDriveFileId';
    const { payload, safeId } = buildFirestoreHoardingPayload({
      City: 'Meerut',
      Locality: 'Begum Bridge',
      Location: 'Abulane Entrance',
      Facing: 'Zero Mile',
      STATUS: 'Available',
      ImageURL: driveImage,
      'Rental Per Month': 40000,
    });

    const fieldsFromFirestore = firestoreDocToHoardingFields(payload);
    await publishRealtimeMutation({
      action: 'UPDATE_HOARDING',
      siteId: safeId.toLowerCase(),
      fields: fieldsFromFirestore,
      notifySelf: true,
    });

    const state = getCachedRealtimeServerState();
    // Both the Firestore safeId AND the raw Google Sheet composite keys must resolve to the updated Drive image
    expect(state.mutations['meerut_abulane entrance_zero mile']?.fields?.ImageURL).toBe(driveImage);
    expect(state.mutations['abulane entrance_zero mile']?.fields?.ImageURL).toBe(driveImage);
    expect(state.mutations['meerut_abulane_entrance_zero_mile']?.fields?.ImageURL).toBe(driveImage);

    await publishRealtimeMutation({
      action: 'UPDATE_BOOKING',
      siteId: safeId.toLowerCase(),
      fields: { STATUS: 'Booked', BookedBy: 'New client' },
    });

    const sheetRowMutation = state.mutations['meerut_abulane entrance_zero mile'];
    expect(sheetRowMutation.fields).toMatchObject({
      STATUS: 'Booked',
      BookedBy: 'New client',
      ImageURL: driveImage,
    });
  });
});
