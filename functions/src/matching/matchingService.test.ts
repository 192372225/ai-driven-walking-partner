import {
  computeMatches,
  DEFAULT_WEIGHTS,
  RouteData,
  UserLocationData,
} from './matchingService';

describe('matchingService.computeMatches', () => {
  const requester: UserLocationData = {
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

  const route: RouteData = {
    departureLat: 12.9756,
    departureLng: 77.6066,
    destinationLat: 12.9856,
    destinationLng: 77.6166,
    departureTime: Math.floor(Date.now() / 1000),
  };

  it('excludes self, inactive, offline, and >5km candidates', () => {
    const candidates: UserLocationData[] = [
      { ...requester }, // self
      { ...requester, uid: 'inactive-1', accountStatus: 'suspended' },
      { ...requester, uid: 'offline-1', availabilityStatus: 'offline' },
      { ...requester, uid: 'far-1', lat: 13.10, lng: 77.70 }, // > 5km
      { ...requester, uid: 'near-1', displayName: 'Ananya', lat: 12.9766, lng: 77.6076 },
    ];

    const matches = computeMatches(requester, route, candidates, DEFAULT_WEIGHTS);
    expect(matches).toHaveLength(1);
    expect(matches[0].uid).toBe('near-1');
    expect(matches[0].matchScore).toBeGreaterThan(50);
    expect(matches[0].matchExplanation).toContain('Matched because:');
  });

  it('ranks closer, verified, pace-matched partners higher', () => {
    const candidates: UserLocationData[] = [
      {
        uid: 'best',
        lat: 12.9760,
        lng: 77.6070,
        displayName: 'Priya',
        rating: 4.9,
        ratingCount: 30,
        completedWalks: 25,
        isVerified: true,
        walkingSpeed: 'moderate',
        availabilityStatus: 'online',
        accountStatus: 'active',
      },
      {
        uid: 'worse',
        lat: 12.9900,
        lng: 77.6200,
        displayName: 'Rohan',
        rating: 3.5,
        ratingCount: 10,
        completedWalks: 1,
        isVerified: false,
        walkingSpeed: 'fast',
        availabilityStatus: 'online',
        accountStatus: 'active',
      },
    ];

    const matches = computeMatches(requester, route, candidates, DEFAULT_WEIGHTS);
    expect(matches.map((m) => m.uid)).toEqual(['best', 'worse']);
    expect(matches[0].matchScore).toBeGreaterThan(matches[1].matchScore);
  });
});
