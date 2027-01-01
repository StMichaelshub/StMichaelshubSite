import Store from "@/models/Store";
import { mongooseConnect } from "@/lib/mongoose";
import {
  PUBLIC_SITE_KEYS,
  getPublicSiteLocationTokens,
  normalizePublicSite,
} from "@/lib/publicSite";
import { toSiteDetails, getFallbackSiteDetails } from "@/lib/siteDetails";
import { loadStockRules, locationIdOf } from "@/lib/locationStock";

/**
 * Which inventory location each website belongs to (server only).
 *
 * 1. The location an admin marked for that website in Setup > Locations.
 * 2. Otherwise the old behaviour: a location whose name/code contains
 *    "warehouse"/"store" or "hotel", or the only location left.
 */

const CACHE_MS = 60 * 1000;
const cache = globalThis.__stMichaelsSiteLocations ?? { locations: null, expiresAt: 0, pending: null };
if (!globalThis.__stMichaelsSiteLocations) {
  globalThis.__stMichaelsSiteLocations = cache;
}

const normalizeToken = (value) =>
  typeof value === "string" ? value.trim().toLowerCase().replace(/[^a-z0-9]/g, "") : "";

function locationMatchesSiteName(location, siteKey) {
  const acceptedTokens = getPublicSiteLocationTokens(siteKey).map(normalizeToken);
  const fields = [location?.name, location?.code, location?.address].map(normalizeToken).filter(Boolean);
  return fields.some((field) => acceptedTokens.some((token) => token && field.includes(token)));
}

export function pickSiteLocation(locations = [], siteKey) {
  const key = normalizePublicSite(siteKey);
  const active = (Array.isArray(locations) ? locations : []).filter((location) => location?.isActive !== false);
  if (!active.length) return null;

  const explicit = active.find((location) => location.publicSite === key);
  if (explicit) return explicit;

  // Locations explicitly given to the other website are never guessed for this one.
  const unassigned = active.filter((location) => !location.publicSite);
  const byName = unassigned.find((location) => locationMatchesSiteName(location, key));
  if (byName) return byName;

  const hotelLike = unassigned.filter((location) => locationMatchesSiteName(location, PUBLIC_SITE_KEYS.HOTEL));
  if (key === PUBLIC_SITE_KEYS.HOTEL) {
    return hotelLike.length === 1 ? hotelLike[0] : unassigned.length === 1 ? unassigned[0] : null;
  }
  const notHotel = unassigned.filter((location) => !hotelLike.includes(location));
  return notHotel.length === 1 ? notHotel[0] : unassigned.length === 1 ? unassigned[0] : null;
}

async function loadLocations() {
  if (cache.locations && cache.expiresAt > Date.now()) return cache.locations;
  if (!cache.pending) {
    cache.pending = (async () => {
      const connection = await mongooseConnect({ allowFailure: true });
      if (!connection) return cache.locations || [];
      const store = await Store.findOne({}, { locations: 1 }).lean();
      cache.locations = Array.isArray(store?.locations) ? store.locations : [];
      cache.expiresAt = Date.now() + CACHE_MS;
      return cache.locations;
    })().finally(() => {
      cache.pending = null;
    });
  }
  return cache.pending;
}

export async function getSiteLocation(siteKey) {
  try {
    return pickSiteLocation(await loadLocations(), siteKey);
  } catch (error) {
    console.warn("Could not load site location:", error.message);
    return null;
  }
}

/** Extra names/ids that mark a product as belonging to this website (follows renames). */
export async function getSiteLocationTokens(siteKey) {
  if (!siteKey) return [];
  const location = await getSiteLocation(siteKey);
  return location ? [location.name, String(location._id)].filter(Boolean) : [];
}

/** The stock rules, and the location a website sells from: the main one when none is linked to it. */
export async function getSiteStock(siteKey) {
  const rules = await loadStockRules(Store);
  return { rules, locationId: siteKey ? locationIdOf(rules, (await getSiteLocation(siteKey))?._id) : "" };
}

export async function getSiteContactDetails(siteKey) {
  const location = await getSiteLocation(siteKey);
  return location ? toSiteDetails(location, siteKey) : getFallbackSiteDetails(siteKey);
}
