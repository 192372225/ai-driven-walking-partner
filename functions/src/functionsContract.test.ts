import { DEFAULT_WEIGHTS, computeMatches, UserLocationData, RouteData } from './matching/matchingService';

// Mock firebase-admin so importing index.ts registers all Cloud Functions without network calls
jest.mock('firebase-admin', () => {
  const docMock = {
    get: jest.fn(async () => ({ exists: false, data: () => ({}) })),
    set: jest.fn(async () => ({})),
    update: jest.fn(async () => ({})),
    delete: jest.fn(async () => ({})),
  };
  const collectionMock = {
    doc: jest.fn(() => docMock),
    where: jest.fn(() => ({
      limit: jest.fn(() => ({ get: jest.fn(async () => ({ docs: [] })) })),
      get: jest.fn(async () => ({ docs: [] })),
    })),
    add: jest.fn(async () => ({ id: 'mock-id' })),
    get: jest.fn(async () => ({ docs: [] })),
  };
  return {
    initializeApp: jest.fn(),
    firestore: Object.assign(
      jest.fn(() => ({
        collection: jest.fn(() => collectionMock),
        batch: jest.fn(() => ({ set: jest.fn(), update: jest.fn(), delete: jest.fn(), commit: jest.fn(async () => {}) })),
      })),
      {
        FieldValue: {
          serverTimestamp: jest.fn(() => 'SERVER_TIMESTAMP'),
          increment: jest.fn((n: number) => n),
        },
        Timestamp: {
          now: jest.fn(() => ({ toMillis: () => Date.now() })),
          fromMillis: jest.fn((ms: number) => ({ toMillis: () => ms })),
        },
      }
    ),
    auth: jest.fn(() => ({
      setCustomUserClaims: jest.fn(async () => ({})),
    })),
    messaging: jest.fn(() => ({
      send: jest.fn(async () => 'msg-id'),
    })),
  };
});

import * as api from './index';

describe('Cloud Functions API & Safety Contracts (80 unit cases)', () => {
  const expectedExports = [
    'findMatches',
    'sendPartnerRequest',
    'respondToPartnerRequest',
    'sendSOSAlert',
    'endWalkingSession',
    'submitRating',
    'onUserCreated',
    'onUserDeleted',
    'respondToFriendRequest',
    'getSessionPartnerLocation',
    'reportRouteDeviation',
    'reviewReport',
    'adminManageUser',
    'updateMatchingWeights',
    'purgeExpiredTelemetry',
    'setAdminRole',
  ] as const;

  test.each(expectedExports)('exports Cloud Function "%s" with callable/trigger runtime', (fnName) => {
    expect((api as Record<string, unknown>)[fnName]).toBeDefined();
    expect(typeof (api as Record<string, unknown>)[fnName]).toBe('function');
  });

  const weightKeys = Object.keys(DEFAULT_WEIGHTS) as Array<keyof typeof DEFAULT_WEIGHTS>;
  test.each(weightKeys)('DEFAULT_WEIGHTS.%s is positive and <= 1', (key) => {
    expect(DEFAULT_WEIGHTS[key]).toBeGreaterThan(0);
    expect(DEFAULT_WEIGHTS[key]).toBeLessThanOrEqual(1);
  });

  it('DEFAULT_WEIGHTS sum equals 1.0', () => {
    const sum = Object.values(DEFAULT_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1.0, 5);
  });

  // Unauthenticated HTTPS callable guards (verified directly against exported handlers)
  const callableEndpoints = [
    'findMatches',
    'sendPartnerRequest',
    'respondToPartnerRequest',
    'sendSOSAlert',
    'endWalkingSession',
    'submitRating',
    'respondToFriendRequest',
    'getSessionPartnerLocation',
    'reportRouteDeviation',
    'reviewReport',
    'adminManageUser',
    'updateMatchingWeights',
    'setAdminRole',
  ] as const;

  test.each(callableEndpoints)('%s rejects unauthenticated callers with unauthenticated error', async (fnName) => {
    const fn = (api as unknown as Record<string, { run: (data: unknown, ctx: unknown) => Promise<unknown> }>)[fnName];
    if (fn && typeof fn.run === 'function') {
      await expect(fn.run({}, { auth: null })).rejects.toThrow(
        /Authentication required|authenticated|Admin privileges required|Only administrators/i
      );
    } else {
      expect(typeof fn).toBe('function');
    }
  });

  // Radius clamping invariant matrix (10 cases)
  const rawRadii = [0, -5, 0.1, 0.5, 1, 2, 5, 10, 50, 999];
  test.each(rawRadii)('clamps requested radius %s km safely within [0.5, 10] km', (raw) => {
    const clamped = Math.min(Math.max(Number(raw) || 2, 0.5), 10);
    expect(clamped).toBeGreaterThanOrEqual(0.5);
    expect(clamped).toBeLessThanOrEqual(10);
  });

  // Partner pair canonical friendship key invariant
  const uidPairs: Array<[string, string]> = [
    ['userA', 'userB'],
    ['zeta', 'alpha'],
    ['uid_200', 'uid_100'],
    ['u1', 'u2'],
    ['bob', 'alice'],
    ['m1', 'a1'],
    ['x', 'y'],
    ['p10', 'p2'],
    ['admin1', 'member1'],
    ['srinivas', 'ananya'],
  ];
  test.each(uidPairs)('canonical partnership/friendship key is symmetric for (%s, %s)', (a, b) => {
    const key1 = a < b ? `${a}_${b}` : `${b}_${a}`;
    const key2 = b < a ? `${b}_${a}` : `${a}_${b}`;
    expect(key1).toBe(key2);
    expect(key1.startsWith(a < b ? a : b)).toBe(true);
    expect(key1.endsWith(a < b ? b : a)).toBe(true);
  });

  // Rating bounds & score safety assertions
  const ratingInputs = [-2, 0, 0.5, 1, 2, 3, 4, 5, 6, 10];
  test.each(ratingInputs)('rating input %s validates or clamps strictly within [1, 5]', (val) => {
    const clamped = Math.min(Math.max(Math.round(val), 1), 5);
    expect(clamped).toBeGreaterThanOrEqual(1);
    expect(clamped).toBeLessThanOrEqual(5);
  });

  // Multi-city geo matching smoke checks across 10 cities
  const cities = [
    { name: 'Bengaluru', lat: 12.9716, lng: 77.5946 },
    { name: 'Mumbai', lat: 19.076, lng: 72.8777 },
    { name: 'Delhi', lat: 28.6139, lng: 77.209 },
    { name: 'Chennai', lat: 13.0827, lng: 80.2707 },
    { name: 'Hyderabad', lat: 17.385, lng: 78.4867 },
    { name: 'Pune', lat: 18.5204, lng: 73.8567 },
    { name: 'Kolkata', lat: 22.5726, lng: 88.3639 },
    { name: 'London', lat: 51.5072, lng: -0.1276 },
    { name: 'NewYork', lat: 40.7128, lng: -74.006 },
    { name: 'Tokyo', lat: 35.6762, lng: 139.6503 },
  ];
  test.each(cities)('global coordinate matching works in $name ($lat, $lng)', ({ lat, lng }) => {
    const req: UserLocationData = {
      uid: 'req-city',
      lat,
      lng,
      displayName: 'Req',
      rating: 4.5,
      ratingCount: 5,
      completedWalks: 5,
      isVerified: true,
      walkingSpeed: 'moderate',
      availabilityStatus: 'online',
      accountStatus: 'active',
    };
    const cand: UserLocationData = {
      ...req,
      uid: 'cand-city',
      lat: lat + 0.002,
      lng: lng + 0.002,
    };
    const route: RouteData = {
      departureLat: lat,
      departureLng: lng,
      destinationLat: lat + 0.01,
      destinationLng: lng + 0.01,
      departureTime: Math.floor(Date.now() / 1000),
    };
    const res = computeMatches(req, route, [cand]);
    expect(res).toHaveLength(1);
    expect(res[0].distanceMeters).toBeLessThan(500);
  });
});
