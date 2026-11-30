const EARTH_RADIUS_KM = 6371;

const toRadians = (deg) => (deg * Math.PI) / 180;

/**
 * Compute Haversine distance in kilometers between two lat/lng points.
 */
const haversineKm = (lat1, lon1, lat2, lon2) => {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c);
};

const normalize = (val) => (typeof val === 'string' ? val.trim().toLowerCase() : '');

const textIncludes = (haystack, needle) => {
  if (!haystack || !needle) return false;
  return haystack.includes(needle);
};

/**
 * Score how well a donor matches a blood request based on GPS distance
 * or structured/text location, plus donation eligibility (< 90 days check).
 */
const calculateMatchScore = (request, donor) => {
  let matchPercentage = 55;
  let distanceKm = null;
  let matchReason = 'Different region';

  const reqLat = Number(request?.latitude);
  const reqLng = Number(request?.longitude);
  const donLat = Number(donor?.latitude);
  const donLng = Number(donor?.longitude);

  const hasCoords =
    Number.isFinite(reqLat) &&
    Number.isFinite(reqLng) &&
    Number.isFinite(donLat) &&
    Number.isFinite(donLng) &&
    request?.latitude !== null &&
    request?.longitude !== null &&
    donor?.latitude !== null &&
    donor?.longitude !== null;

  if (hasCoords) {
    distanceKm = haversineKm(reqLat, reqLng, donLat, donLng);
    if (distanceKm <= 10) matchPercentage = 100;
    else if (distanceKm <= 30) matchPercentage = 95;
    else if (distanceKm <= 100) matchPercentage = 85;
    else if (distanceKm <= 250) matchPercentage = 78;
    else if (distanceKm <= 500) matchPercentage = 68;
    else matchPercentage = 55;

    matchReason = distanceKm <= 1 ? 'Within 1 km' : `~${distanceKm} km away`;
  } else {
    const reqLoc = normalize(request?.location);
    const reqCity = normalize(request?.city);
    const reqState = normalize(request?.state);
    const reqCountry = normalize(request?.country);

    const donCity = normalize(donor?.city);
    const donDistrict = normalize(donor?.district);
    const donState = normalize(donor?.state);
    const donCountry = normalize(donor?.country);
    const donLoc = normalize(donor?.location);

    if (
      donCity &&
      ((reqCity && donCity === reqCity) || textIncludes(reqLoc, donCity))
    ) {
      matchPercentage = 100;
      matchReason = `Same city (${donor.city})`;
    } else if (
      donDistrict &&
      ((reqCity && donDistrict === reqCity) || textIncludes(reqLoc, donDistrict))
    ) {
      matchPercentage = 90;
      matchReason = `Same district (${donor.district})`;
    } else if (
      donState &&
      ((reqState && donState === reqState) || textIncludes(reqLoc, donState))
    ) {
      matchPercentage = 80;
      matchReason = `Same state (${donor.state})`;
    } else if (donLoc && reqLoc && (textIncludes(reqLoc, donLoc) || textIncludes(donLoc, reqLoc))) {
      matchPercentage = 90;
      matchReason = 'Nearby location';
    } else if (
      donCountry &&
      ((reqCountry && donCountry === reqCountry) || textIncludes(reqLoc, donCountry) || !reqCountry)
    ) {
      matchPercentage = 70;
      matchReason = `Same country (${donor.country || 'India'})`;
    }
  }

  let recentlyDonated = false;
  let daysSinceLastDonation = null;
  if (donor?.lastDonationDate) {
    const diffMs = Date.now() - new Date(donor.lastDonationDate).getTime();
    daysSinceLastDonation = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    if (daysSinceLastDonation < 90) {
      recentlyDonated = true;
    }
  }

  return {
    matchPercentage,
    distanceKm,
    matchReason,
    recentlyDonated,
    daysSinceLastDonation,
  };
};

module.exports = { calculateMatchScore, haversineKm };
