/**
 * SafeWalk AI Matching Algorithm
 *
 * Explainable weighted matching service.
 * Weights are configurable from Firestore applicationSettings.
 *
 * Architecture is designed to be replaced by an ML model via the
 * MatchingInterface without changing the function signatures.
 */

export interface UserLocationData {
  uid: string;
  lat: number;
  lng: number;
  displayName: string;
  photoURL?: string;
  rating: number;
  ratingCount: number;
  completedWalks: number;
  isVerified: boolean;
  walkingSpeed: "slow" | "moderate" | "fast";
  availabilityStatus: string;
  accountStatus: string;
}

export interface RouteData {
  destinationLat: number;
  destinationLng: number;
  departureLat: number;
  departureLng: number;
  departureTime: number; // Unix timestamp
}

export interface MatchingWeights {
  proximity: number;       // 0–1
  destinationSimilarity: number;
  routeOverlap: number;
  departureTime: number;
  walkingSpeed: number;
  verification: number;
  rating: number;
  experience: number;
}

export interface MatchResult {
  uid: string;
  displayName: string;
  photoURL?: string;
  rating: number;
  ratingCount: number;
  completedWalks: number;
  isVerified: boolean;
  walkingSpeed: string;
  availabilityStatus: string;
  distanceMeters: number;
  matchScore: number;           // 0–100
  matchExplanation: string;
  routeOverlapPercent: number;  // 0–100
  estimatedWaitMinutes: number;
  scoreBreakdown: Record<string, number>;
}

// Default weights — configurable from Firestore applicationSettings
export const DEFAULT_WEIGHTS: MatchingWeights = {
  proximity: 0.25,
  destinationSimilarity: 0.20,
  routeOverlap: 0.20,
  departureTime: 0.15,
  walkingSpeed: 0.10,
  verification: 0.05,
  rating: 0.03,
  experience: 0.02,
};

/**
 * Calculate distance between two points using the Haversine formula.
 * Returns distance in meters.
 */
function haversineDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371e3; // Earth radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lng2 - lng1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

/**
 * Calculate proximity score (0–1).
 * Full score at 0m, zero score at maxRadiusMeters.
 */
function proximityScore(distanceMeters: number, maxRadiusMeters = 2000): number {
  if (distanceMeters >= maxRadiusMeters) return 0;
  return 1 - distanceMeters / maxRadiusMeters;
}

/**
 * Calculate destination similarity score (0–1).
 * Based on how close the candidate's destination is to the requester's.
 */
function destinationSimilarityScore(
  requesterDestLat: number,
  requesterDestLng: number,
  candidateLat: number,
  candidateLng: number
): number {
  // We don't have the candidate's destination in the basic profile.
  // Use a coarse approximation: how far the candidate currently is from
  // the requester's destination (lower = better match).
  const distToRequesterDest = haversineDistance(
    candidateLat,
    candidateLng,
    requesterDestLat,
    requesterDestLng
  );
  // Full score if within 500m of destination, zero at 5km+
  return Math.max(0, 1 - distToRequesterDest / 5000);
}

/**
 * Calculate route overlap estimate (0–100 percent).
 * This is a simplified bearing-based estimate.
 * A real implementation would use the Directions API.
 */
function estimateRouteOverlap(
  userLat: number,
  userLng: number,
  userDestLat: number,
  userDestLng: number,
  candidateLat: number,
  candidateLng: number
): number {
  // Simple heuristic: how aligned is the direction to the candidate
  // with the direction to the destination?
  const userBearing = Math.atan2(userDestLng - userLng, userDestLat - userLat);
  const candidateBearing = Math.atan2(
    candidateLng - userLng,
    candidateLat - userLat
  );
  const angleDiff = Math.abs(userBearing - candidateBearing);
  const normalizedAngle = Math.min(angleDiff, Math.PI * 2 - angleDiff);
  // Convert to 0–100 overlap estimate
  const overlapFraction = Math.max(0, 1 - normalizedAngle / Math.PI);
  return Math.round(overlapFraction * 100);
}

/**
 * Departure time compatibility score (0–1).
 * Full score within 5 minutes, zero at 30+ minutes apart.
 */
function departureTimeScore(
  requesterDepartureTs: number,
  _candidateUid: string // Candidate departure time would come from their preference
): number {
  // Without candidate departure time, return moderate score
  // In production this would compare candidate's set availability window
  const now = Date.now() / 1000;
  const diff = Math.abs(requesterDepartureTs - now);
  if (diff < 300) return 1.0; // Within 5 minutes
  if (diff < 900) return 0.8; // Within 15 minutes
  if (diff < 1800) return 0.5; // Within 30 minutes
  return 0.2;
}

/**
 * Walking speed compatibility score (0–1).
 */
function walkingSpeedScore(
  requesterSpeed: string,
  candidateSpeed: string
): number {
  if (requesterSpeed === candidateSpeed) return 1.0;
  const speeds = ["slow", "moderate", "fast"];
  const rIdx = speeds.indexOf(requesterSpeed);
  const cIdx = speeds.indexOf(candidateSpeed);
  if (rIdx === -1 || cIdx === -1) return 0.5;
  const diff = Math.abs(rIdx - cIdx);
  return diff === 1 ? 0.5 : 0.0;
}

/**
 * Rating score (0–1) — normalized to 5-star scale.
 * NOTE: Rating is one factor among many. Do not use as the primary signal.
 */
function ratingScore(rating: number, ratingCount: number): number {
  if (ratingCount < 3) return 0.5; // Insufficient data — return neutral
  return rating / 5;
}

/**
 * Experience score (0–1) based on completed walks.
 */
function experienceScore(completedWalks: number): number {
  if (completedWalks === 0) return 0.2;
  if (completedWalks < 5) return 0.4;
  if (completedWalks < 20) return 0.7;
  return 1.0;
}

/**
 * Build a human-readable explanation for the match score.
 */
function buildExplanation(
  breakdown: Record<string, number>,
  candidate: UserLocationData,
  distanceMeters: number
): string {
  const reasons: string[] = [];

  if (breakdown.proximity > 0.7) {
    reasons.push(`${Math.round(distanceMeters)}m away`);
  }
  if (breakdown.destinationSimilarity > 0.6) {
    reasons.push("heading in a similar direction");
  }
  if (breakdown.routeOverlap > 0.5) {
    reasons.push("strong route overlap");
  }
  if (candidate.isVerified) {
    reasons.push("verified account");
  }
  if (breakdown.rating > 0.8) {
    reasons.push(`${candidate.rating.toFixed(1)}★ rating`);
  }
  if (breakdown.walkingSpeed > 0.8) {
    reasons.push("matching walk speed");
  }

  if (reasons.length === 0) {
    return "Reasonable compatibility based on available preferences.";
  }

  return `Matched because: ${reasons.join(", ")}.`;
}

/**
 * Main matching function.
 *
 * @param requester - The user requesting a partner.
 * @param requesterRoute - Their planned route.
 * @param candidates - Pool of available, non-blocked users.
 * @param weights - Configurable weights (from Firestore settings).
 * @param maxResults - Maximum results to return.
 * @returns Sorted array of MatchResult, best match first.
 */
export function computeMatches(
  requester: UserLocationData,
  requesterRoute: RouteData,
  candidates: UserLocationData[],
  weights: MatchingWeights = DEFAULT_WEIGHTS,
  maxResults = 10,
  maxRadiusMeters = 5000
): MatchResult[] {
  const results: MatchResult[] = [];

  for (const candidate of candidates) {
    // Hard exclusions
    if (candidate.uid === requester.uid) continue;
    if (candidate.accountStatus !== "active") continue;
    if (candidate.availabilityStatus !== "online") continue;

    const distanceMeters = haversineDistance(
      requester.lat,
      requester.lng,
      candidate.lat,
      candidate.lng
    );

    // Exclude candidates beyond configured radius
    if (distanceMeters > maxRadiusMeters) continue;

    // Calculate individual component scores
    const scoreBreakdown: Record<string, number> = {
      proximity: proximityScore(distanceMeters, maxRadiusMeters) * weights.proximity,
      destinationSimilarity:
        destinationSimilarityScore(
          requesterRoute.destinationLat,
          requesterRoute.destinationLng,
          candidate.lat,
          candidate.lng
        ) * weights.destinationSimilarity,
      routeOverlap:
        (estimateRouteOverlap(
          requesterRoute.departureLat,
          requesterRoute.departureLng,
          requesterRoute.destinationLat,
          requesterRoute.destinationLng,
          candidate.lat,
          candidate.lng
        ) / 100) * weights.routeOverlap,
      departureTime:
        departureTimeScore(requesterRoute.departureTime, candidate.uid) *
        weights.departureTime,
      walkingSpeed:
        walkingSpeedScore(requester.walkingSpeed, candidate.walkingSpeed) *
        weights.walkingSpeed,
      verification: (candidate.isVerified ? 1 : 0) * weights.verification,
      rating:
        ratingScore(candidate.rating, candidate.ratingCount) * weights.rating,
      experience:
        experienceScore(candidate.completedWalks) * weights.experience,
    };

    // Total score (weighted sum) × 100 for 0–100 scale
    const rawScore = Object.values(scoreBreakdown).reduce((a, b) => a + b, 0);
    const matchScore = Math.round(Math.min(rawScore, 1.0) * 100);

    const routeOverlapPercent = estimateRouteOverlap(
      requesterRoute.departureLat,
      requesterRoute.departureLng,
      requesterRoute.destinationLat,
      requesterRoute.destinationLng,
      candidate.lat,
      candidate.lng
    );

    const estimatedWaitMinutes = Math.round(distanceMeters / 80); // ~80m/min walking

    results.push({
      uid: candidate.uid,
      displayName: candidate.displayName,
      photoURL: candidate.photoURL,
      rating: candidate.rating,
      ratingCount: candidate.ratingCount,
      completedWalks: candidate.completedWalks,
      isVerified: candidate.isVerified,
      walkingSpeed: candidate.walkingSpeed,
      availabilityStatus: candidate.availabilityStatus,
      distanceMeters,
      matchScore,
      matchExplanation: buildExplanation(scoreBreakdown, candidate, distanceMeters),
      routeOverlapPercent,
      estimatedWaitMinutes,
      scoreBreakdown: Object.fromEntries(
        Object.entries(scoreBreakdown).map(([k, v]) => [k, Math.round(v * 1000) / 10])
      ),
    });
  }

  // Sort by matchScore descending
  results.sort((a, b) => b.matchScore - a.matchScore);

  return results.slice(0, maxResults);
}

/**
 * Future ML interface.
 * Replace this with an ML model call (Vertex AI, etc.) in production.
 */
export interface MatchingInterface {
  computeMatches(
    requester: UserLocationData,
    route: RouteData,
    candidates: UserLocationData[],
    options?: Record<string, unknown>
  ): Promise<MatchResult[]>;
}

export class DeterministicMatchingService implements MatchingInterface {
  private weights: MatchingWeights;

  constructor(weights: MatchingWeights = DEFAULT_WEIGHTS) {
    this.weights = weights;
  }

  async computeMatches(
    requester: UserLocationData,
    route: RouteData,
    candidates: UserLocationData[]
  ): Promise<MatchResult[]> {
    return computeMatches(requester, route, candidates, this.weights);
  }
}
