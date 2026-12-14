export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export interface MatchEvaluation {
  distanceKm: number | null;
  distanceLabel: string;
  isClaimable: boolean;
  reasons: string[];
  matchScore: number; // 0-100 higher is better match
}

export function evaluateBatchMatch(params: {
  batchStatus: string;
  safetyStatus: string;
  safeTillAt: Date;
  remainingPortions: number;
  dietType: string;
  storageType: string;
  pickupLat: number;
  pickupLng: number;
  ngoLat?: number | null;
  ngoLng?: number | null;
  ngoVerified: boolean;
  ngoAccepting: boolean;
  ngoAvailablePortions: number;
  ngoAcceptedDiets: string[];
  ngoSupportedStorage: string[];
  maxRadiusKm: number;
}): MatchEvaluation {
  const reasons: string[] = [];
  const now = Date.now();
  const remainingMin = (params.safeTillAt.getTime() - now) / 60000;

  let distanceKm: number | null = null;
  let distanceLabel = "Location not set";
  if (
    params.ngoLat !== null &&
    params.ngoLat !== undefined &&
    params.ngoLng !== null &&
    params.ngoLng !== undefined
  ) {
    distanceKm = haversineKm(params.ngoLat, params.ngoLng, params.pickupLat, params.pickupLng);
    distanceLabel = `~${distanceKm.toFixed(1)} km (approx. straight-line)`;
  }

  if (!params.ngoVerified) {
    reasons.push("Your NGO must be verified by an administrator before claiming food.");
  }
  if (!params.ngoAccepting) {
    reasons.push("Your NGO availability is currently paused in Capacity Management.");
  }
  if (!["available", "partially_allocated"].includes(params.batchStatus)) {
    reasons.push(`Batch is currently ${params.batchStatus.replaceAll("_", " ")}.`);
  }
  if (params.safetyStatus === "failed" || params.safetyStatus === "expired") {
    reasons.push("Batch did not pass safety eligibility or has expired.");
  }
  if (remainingMin <= 15) {
    reasons.push("Less than 15 minutes remain before the operational safety deadline.");
  }
  if (params.remainingPortions <= 0) {
    reasons.push("No remaining portions available in this batch.");
  }
  if (params.ngoAvailablePortions <= 0) {
    reasons.push("Your remaining daily receiving capacity is 0 portions.");
  }
  if (
    params.ngoAcceptedDiets.length > 0 &&
    !params.ngoAcceptedDiets.includes(params.dietType)
  ) {
    reasons.push(
      `Your NGO profile does not accept ${params.dietType.replaceAll("_", "-")} food.`
    );
  }
  if (
    params.ngoSupportedStorage.length > 0 &&
    !params.ngoSupportedStorage.includes(params.storageType)
  ) {
    reasons.push(
      `Requires ${params.storageType.replaceAll("_", " ")} handling, not enabled in your capacity settings.`
    );
  }
  if (distanceKm !== null && distanceKm > params.maxRadiusKm) {
    reasons.push(
      `Outside your selected ${params.maxRadiusKm} km search radius (~${distanceKm.toFixed(1)} km).`
    );
  }

  // Compute match score (urgency + proximity + capacity fit)
  let score = 50;
  if (distanceKm !== null) {
    score += Math.max(0, 30 - distanceKm * 2);
  }
  if (remainingMin > 30 && remainingMin <= 180) {
    score += 15; // prioritise batches needing timely rescue
  } else if (remainingMin > 180) {
    score += 10;
  }
  if (params.ngoAvailablePortions >= params.remainingPortions) {
    score += 5;
  }
  score = Math.max(0, Math.min(100, Math.round(score)));

  return {
    distanceKm,
    distanceLabel,
    isClaimable: reasons.length === 0,
    reasons,
    matchScore: reasons.length === 0 ? score : Math.min(score, 25),
  };
}

export function buildOsmDirectionsUrl(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
): string {
  return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${fromLat}%2C${fromLng}%3B${toLat}%2C${toLng}`;
}

export function buildGoogleMapsDirectionsUrl(
  toLat: number,
  toLng: number,
  fromLat?: number,
  fromLng?: number
): string {
  const origin =
    fromLat !== undefined && fromLng !== undefined
      ? `&origin=${fromLat},${fromLng}`
      : "";
  return `https://www.google.com/maps/dir/?api=1${origin}&destination=${toLat},${toLng}&travelmode=driving`;
}
