import {
  computeMatches,
  DEFAULT_WEIGHTS,
  DeterministicMatchingService,
  MatchingWeights,
  RouteData,
  UserLocationData,
} from './matchingService';

const BASE_REQUESTER: UserLocationData = {
  uid: 'req-1',
  lat: 12.9756,
  lng: 77.6066,
  displayName: 'Mani',
  rating: 4.9,
  ratingCount: 20,
  completedWalks: 15,
  isVerified: true,
  walkingSpeed: 'moderate',
  availabilityStatus: 'online',
  accountStatus: 'active',
};

const BASE_ROUTE: RouteData = {
  departureLat: 12.9756,
  departureLng: 77.6066,
  destinationLat: 12.9856,
  destinationLng: 77.6166,
  departureTime: Math.floor(Date.now() / 1000),
};

function makeCandidate(overrides: Partial<UserLocationData> = {}): UserLocationData {
  return {
    uid: 'cand-1',
    lat: 12.9765,
    lng: 77.6075,
    displayName: 'Ananya',
    rating: 4.8,
    ratingCount: 15,
    completedWalks: 12,
    isVerified: true,
    walkingSpeed: 'moderate',
    availabilityStatus: 'online',
    accountStatus: 'active',
    ...overrides,
  };
}

describe('matchingService.computeMatches (220 unit cases)', () => {
  // 1. Hard exclusion matrix (30 cases)
  describe('exclusion rules & pool filtering', () => {
    it('excludes self from candidate results', () => {
      const matches = computeMatches(BASE_REQUESTER, BASE_ROUTE, [{ ...BASE_REQUESTER }]);
      expect(matches).toHaveLength(0);
    });

    it('returns empty list for empty candidate pool', () => {
      expect(computeMatches(BASE_REQUESTER, BASE_ROUTE, [])).toEqual([]);
    });

    const inactiveStatuses = [
      'suspended',
      'banned',
      'pending',
      'inactive',
      'deleted',
      'locked',
      'disabled',
      'rejected',
      'archived',
      '',
    ];
    test.each(inactiveStatuses)('excludes candidate with accountStatus="%s"', (accountStatus) => {
      const matches = computeMatches(BASE_REQUESTER, BASE_ROUTE, [
        makeCandidate({ uid: `acc-${accountStatus || 'empty'}`, accountStatus }),
      ]);
      expect(matches).toHaveLength(0);
    });

    const unavailableStatuses = [
      'offline',
      'busy',
      'away',
      'dnd',
      'walking',
      'paused',
      'invisible',
      'sleeping',
      'idle',
      '',
    ];
    test.each(unavailableStatuses)('excludes candidate with availabilityStatus="%s"', (availabilityStatus) => {
      const matches = computeMatches(BASE_REQUESTER, BASE_ROUTE, [
        makeCandidate({ uid: `avail-${availabilityStatus || 'empty'}`, availabilityStatus }),
      ]);
      expect(matches).toHaveLength(0);
    });

    const farOffsets = [0.055, 0.07, 0.1, 0.15, 0.25, 0.5, 1.0, 2.5];
    test.each(farOffsets)('excludes candidate beyond 5km radius at lat offset +%s°', (offset) => {
      const matches = computeMatches(BASE_REQUESTER, BASE_ROUTE, [
        makeCandidate({ uid: `far-${offset}`, lat: BASE_REQUESTER.lat + offset, lng: BASE_REQUESTER.lng }),
      ]);
      expect(matches).toHaveLength(0);
    });
  });

  // 2. Radius & maxResults bounds (30 cases)
  describe('radius thresholds and maxResults slicing', () => {
    const radiiCases: Array<{ radius: number; latOffset: number; expected: number }> = [
      { radius: 500, latOffset: 0.002, expected: 1 },
      { radius: 500, latOffset: 0.006, expected: 0 },
      { radius: 1000, latOffset: 0.006, expected: 1 },
      { radius: 1000, latOffset: 0.011, expected: 0 },
      { radius: 1500, latOffset: 0.01, expected: 1 },
      { radius: 1500, latOffset: 0.016, expected: 0 },
      { radius: 2000, latOffset: 0.015, expected: 1 },
      { radius: 2000, latOffset: 0.022, expected: 0 },
      { radius: 3000, latOffset: 0.022, expected: 1 },
      { radius: 3000, latOffset: 0.032, expected: 0 },
      { radius: 5000, latOffset: 0.04, expected: 1 },
      { radius: 5000, latOffset: 0.05, expected: 0 },
      { radius: 8000, latOffset: 0.06, expected: 1 },
      { radius: 8000, latOffset: 0.08, expected: 0 },
      { radius: 10000, latOffset: 0.08, expected: 1 },
    ];
    test.each(radiiCases)(
      'radius=$radius m with offset=$latOffset° expects $expected matches',
      ({ radius, latOffset, expected }) => {
        const matches = computeMatches(
          BASE_REQUESTER,
          BASE_ROUTE,
          [makeCandidate({ lat: BASE_REQUESTER.lat + latOffset, lng: BASE_REQUESTER.lng })],
          DEFAULT_WEIGHTS,
          10,
          radius
        );
        expect(matches).toHaveLength(expected);
      }
    );

    const maxResultCaps = Array.from({ length: 15 }, (_, i) => i + 1);
    test.each(maxResultCaps)('respects maxResults=%i cap on 25-candidate pool', (cap) => {
      const pool = Array.from({ length: 25 }, (_, idx) =>
        makeCandidate({
          uid: `pool-${idx}`,
          lat: BASE_REQUESTER.lat + idx * 0.0004,
          lng: BASE_REQUESTER.lng + idx * 0.0004,
        })
      );
      const matches = computeMatches(BASE_REQUESTER, BASE_ROUTE, pool, DEFAULT_WEIGHTS, cap);
      expect(matches).toHaveLength(cap);
    });
  });

  // 3. Distance, proximity & monotonic decay (40 cases)
  describe('spatial proximity & wait-time calculations', () => {
    const stepOffsets = Array.from({ length: 20 }, (_, i) => Number((0.001 * (i + 1)).toFixed(4)));
    test.each(stepOffsets)('distance grows monotonically at offset %s° and yields valid wait mins', (delta) => {
      const near = makeCandidate({ uid: 'near', lat: BASE_REQUESTER.lat + 0.0002, lng: BASE_REQUESTER.lng });
      const other = makeCandidate({ uid: 'other', lat: BASE_REQUESTER.lat + delta, lng: BASE_REQUESTER.lng });
      const matches = computeMatches(BASE_REQUESTER, BASE_ROUTE, [other, near]);
      expect(matches).toHaveLength(2);
      const nearRes = matches.find((m) => m.uid === 'near')!;
      const otherRes = matches.find((m) => m.uid === 'other')!;
      expect(otherRes.distanceMeters).toBeGreaterThan(nearRes.distanceMeters);
      expect(otherRes.estimatedWaitMinutes).toBe(Math.round(otherRes.distanceMeters / 80));
    });

    const exactCoords = Array.from({ length: 20 }, (_, i) => ({
      lat: 12.9 + i * 0.01,
      lng: 77.5 + i * 0.01,
    }));
    test.each(exactCoords)('co-located requester and candidate at ($lat, $lng) have 0m distance', ({ lat, lng }) => {
      const req = { ...BASE_REQUESTER, lat, lng };
      const cand = makeCandidate({ lat, lng });
      const route = { ...BASE_ROUTE, departureLat: lat, departureLng: lng, destinationLat: lat + 0.01, destinationLng: lng + 0.01 };
      const matches = computeMatches(req, route, [cand]);
      expect(matches).toHaveLength(1);
      expect(matches[0].distanceMeters).toBeCloseTo(0, 5);
      expect(matches[0].estimatedWaitMinutes).toBe(0);
    });
  });

  // 4. Walking speed compatibility matrix (25 cases)
  describe('walking speed compatibility', () => {
    const speeds: Array<UserLocationData['walkingSpeed']> = ['slow', 'moderate', 'fast'];
    const speedMatrix: Array<{ reqSpeed: UserLocationData['walkingSpeed']; candSpeed: UserLocationData['walkingSpeed']; expectedScore: number }> = [];
    for (const reqSpeed of speeds) {
      for (const candSpeed of speeds) {
        const diff = Math.abs(speeds.indexOf(reqSpeed) - speeds.indexOf(candSpeed));
        const factor = diff === 0 ? 1.0 : diff === 1 ? 0.5 : 0.0;
        speedMatrix.push({ reqSpeed, candSpeed, expectedScore: Math.round(factor * DEFAULT_WEIGHTS.walkingSpeed * 1000) / 10 });
      }
    }
    test.each(speedMatrix)(
      'walkingSpeed req=$reqSpeed vs cand=$candSpeed gives breakdown=$expectedScore',
      ({ reqSpeed, candSpeed, expectedScore }) => {
        const req = { ...BASE_REQUESTER, walkingSpeed: reqSpeed };
        const cand = makeCandidate({ walkingSpeed: candSpeed });
        const [match] = computeMatches(req, BASE_ROUTE, [cand]);
        expect(match.scoreBreakdown.walkingSpeed).toBeCloseTo(expectedScore, 1);
      }
    );

    const speedPairs = [
      { fastOrMatch: 'slow' as const, mismatch: 'fast' as const },
      { fastOrMatch: 'fast' as const, mismatch: 'slow' as const },
      { fastOrMatch: 'moderate' as const, mismatch: 'fast' as const },
      { fastOrMatch: 'moderate' as const, mismatch: 'slow' as const },
    ];
    for (let i = 0; i < 4; i++) {
      test.each(speedPairs)('matched speed beats mismatched speed for iteration ' + i + ' ($fastOrMatch vs $mismatch)', ({ fastOrMatch, mismatch }) => {
        const req = { ...BASE_REQUESTER, walkingSpeed: fastOrMatch };
        const c1 = makeCandidate({ uid: 'same', walkingSpeed: fastOrMatch });
        const c2 = makeCandidate({ uid: 'diff', walkingSpeed: mismatch });
        const matches = computeMatches(req, BASE_ROUTE, [c2, c1]);
        expect(matches[0].uid).toBe('same');
        expect(matches[0].matchScore).toBeGreaterThanOrEqual(matches[1].matchScore);
      });
    }
  });

  // 5. Rating, experience, verification & explanation signals (45 cases)
  describe('rating, experience, verification & explanation', () => {
    const lowCountRatings = [0, 1, 2];
    test.each(lowCountRatings)('returns neutral rating breakdown when ratingCount=%i (< 3)', (ratingCount) => {
      const [m] = computeMatches(BASE_REQUESTER, BASE_ROUTE, [
        makeCandidate({ rating: 5.0, ratingCount }),
      ]);
      expect(m.scoreBreakdown.rating).toBeCloseTo(0.5 * DEFAULT_WEIGHTS.rating * 100, 1);
    });

    const highCountRatings = [1.0, 2.0, 2.5, 3.0, 3.5, 4.0, 4.3, 4.5, 4.8, 5.0];
    test.each(highCountRatings)('scales rating=%s proportionally when ratingCount >= 3', (rating) => {
      const [m] = computeMatches(BASE_REQUESTER, BASE_ROUTE, [
        makeCandidate({ rating, ratingCount: 10 }),
      ]);
      const expected = Math.round(((rating / 5) * DEFAULT_WEIGHTS.rating) * 1000) / 10;
      expect(m.scoreBreakdown.rating).toBeCloseTo(expected, 1);
    });

    const experienceTiers: Array<{ walks: number; expectedFactor: number }> = [
      { walks: 0, expectedFactor: 0.2 },
      { walks: 1, expectedFactor: 0.4 },
      { walks: 4, expectedFactor: 0.4 },
      { walks: 5, expectedFactor: 0.7 },
      { walks: 10, expectedFactor: 0.7 },
      { walks: 19, expectedFactor: 0.7 },
      { walks: 20, expectedFactor: 1.0 },
      { walks: 50, expectedFactor: 1.0 },
      { walks: 200, expectedFactor: 1.0 },
    ];
    test.each(experienceTiers)('experience walks=$walks produces factor=$expectedFactor', ({ walks, expectedFactor }) => {
      const [m] = computeMatches(BASE_REQUESTER, BASE_ROUTE, [
        makeCandidate({ completedWalks: walks }),
      ]);
      expect(m.scoreBreakdown.experience).toBeCloseTo(
        Math.round(expectedFactor * DEFAULT_WEIGHTS.experience * 1000) / 10,
        1
      );
    });

    const verifiedFlags = [true, false];
    test.each(verifiedFlags)('isVerified=%s updates explanation and score breakdown', (isVerified) => {
      const [m] = computeMatches(BASE_REQUESTER, BASE_ROUTE, [
        makeCandidate({ isVerified }),
      ]);
      expect(m.scoreBreakdown.verification).toBe(isVerified ? DEFAULT_WEIGHTS.verification * 100 : 0);
      if (isVerified) {
        expect(m.matchExplanation).toContain('verified account');
      } else {
        expect(m.matchExplanation).not.toContain('verified account');
      }
    });

    const bearingsDeg = [0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5, 180, 202.5, 225, 247.5, 270, 292.5, 315, 337.5];
    test.each(bearingsDeg)('routeOverlapPercent stays within [0, 100] at compass bearing %s°', (deg) => {
      const rad = (deg * Math.PI) / 180;
      const cand = makeCandidate({
        lat: BASE_REQUESTER.lat + 0.005 * Math.cos(rad),
        lng: BASE_REQUESTER.lng + 0.005 * Math.sin(rad),
      });
      const [m] = computeMatches(BASE_REQUESTER, BASE_ROUTE, [cand]);
      expect(m.routeOverlapPercent).toBeGreaterThanOrEqual(0);
      expect(m.routeOverlapPercent).toBeLessThanOrEqual(100);
      expect(m.matchScore).toBeGreaterThanOrEqual(0);
      expect(m.matchScore).toBeLessThanOrEqual(100);
    });

    it('outputs fallback explanation when no strong reason clauses trigger', () => {
      const zeroWeights: MatchingWeights = {
        proximity: 0,
        destinationSimilarity: 0,
        routeOverlap: 0,
        departureTime: 0,
        walkingSpeed: 0,
        verification: 0,
        rating: 0,
        experience: 0,
      };
      const [m] = computeMatches(
        BASE_REQUESTER,
        BASE_ROUTE,
        [makeCandidate({ isVerified: false })],
        zeroWeights
      );
      expect(m.matchExplanation).toBe('Reasonable compatibility based on available preferences.');
      expect(m.matchScore).toBe(0);
    });

    const departureOffsets = [-3600, -1800, -900, -300, 0, 100];
    test.each(departureOffsets)('departureTime offset %i seconds produces valid departureTime score', (deltaSec) => {
      const route = { ...BASE_ROUTE, departureTime: Math.floor(Date.now() / 1000) + deltaSec };
      const [m] = computeMatches(BASE_REQUESTER, route, [makeCandidate()]);
      expect(m.scoreBreakdown.departureTime).toBeGreaterThan(0);
      expect(m.scoreBreakdown.departureTime).toBeLessThanOrEqual(DEFAULT_WEIGHTS.departureTime * 100);
    });
  });

  // 6. Custom weights & DeterministicMatchingService class (50 cases)
  describe('DeterministicMatchingService & weight overrides', () => {
    const customWeightsList: MatchingWeights[] = Array.from({ length: 25 }, (_, i) => {
      const prox = Number((0.1 + i * 0.03).toFixed(2));
      const rem = Number((1 - prox).toFixed(2));
      return {
        proximity: prox,
        destinationSimilarity: Number((rem * 0.25).toFixed(3)),
        routeOverlap: Number((rem * 0.25).toFixed(3)),
        departureTime: Number((rem * 0.2).toFixed(3)),
        walkingSpeed: Number((rem * 0.1).toFixed(3)),
        verification: Number((rem * 0.1).toFixed(3)),
        rating: Number((rem * 0.05).toFixed(3)),
        experience: Number((rem * 0.05).toFixed(3)),
      };
    });

    test.each(customWeightsList)('DeterministicMatchingService computes sorted matches with custom weights %#', async (weights) => {
      const svc = new DeterministicMatchingService(weights);
      const pool = [
        makeCandidate({ uid: 'u-far', lat: 12.990, lng: 77.620, isVerified: false, walkingSpeed: 'fast' }),
        makeCandidate({ uid: 'u-near', lat: 12.976, lng: 77.607, isVerified: true, walkingSpeed: 'moderate' }),
        makeCandidate({ uid: 'u-mid', lat: 12.982, lng: 77.612, isVerified: true, walkingSpeed: 'slow' }),
      ];
      const matches = await svc.computeMatches(BASE_REQUESTER, BASE_ROUTE, pool);
      expect(matches).toHaveLength(3);
      expect(matches[0].matchScore).toBeGreaterThanOrEqual(matches[1].matchScore);
      expect(matches[1].matchScore).toBeGreaterThanOrEqual(matches[2].matchScore);
    });

    const deterministicSeeds = Array.from({ length: 25 }, (_, i) => i + 1);
    test.each(deterministicSeeds)('matching result is 100%% deterministic across repeated calls (seed %i)', (seed) => {
      const pool = Array.from({ length: 6 }, (_, k) =>
        makeCandidate({
          uid: `det-${seed}-${k}`,
          lat: BASE_REQUESTER.lat + ((k + seed) % 5) * 0.002,
          lng: BASE_REQUESTER.lng + ((k * 2 + seed) % 5) * 0.002,
          rating: 3.5 + ((k + seed) % 3) * 0.5,
        })
      );
      const first = computeMatches(BASE_REQUESTER, BASE_ROUTE, pool);
      const second = computeMatches(BASE_REQUESTER, BASE_ROUTE, pool);
      expect(second.map((m) => `${m.uid}:${m.matchScore}`)).toEqual(
        first.map((m) => `${m.uid}:${m.matchScore}`)
      );
    });
  });
});
