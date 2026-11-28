import { STORE_DETAILS } from "@/lib/storeDetails";
import { PUBLIC_SITE_KEYS, getPublicSiteConfig, normalizePublicSite } from "@/lib/publicSite";

/**
 * Contact details shown on each website, built from that site's location in the
 * inventory system (Setup > Locations). Browser-safe: no database imports.
 * Anything the location doesn't have falls back to the built-in company details.
 */

export function splitPhoneNumbers(value) {
  return String(value || "")
    .split(/[,;/|]+/)
    .map((phone) => phone.trim())
    .filter(Boolean);
}

export function toSiteDetails(location, siteKey) {
  const key = normalizePublicSite(siteKey);
  const site = getPublicSiteConfig(key);
  const phones = splitPhoneNumbers(location?.phone);

  return {
    siteKey: key,
    displayName: site.displayName,
    businessName: key === PUBLIC_SITE_KEYS.HOTEL ? site.displayName : STORE_DETAILS.businessName,
    locationId: location?._id ? String(location._id) : null,
    locationName: location?.name || "",
    phoneNumbers: phones.length ? phones : STORE_DETAILS.phoneNumbers,
    email: String(location?.email || "").trim() || STORE_DETAILS.email,
    address: String(location?.address || "").trim(),
    locationCode: String(location?.code || "").trim() || STORE_DETAILS.locationCode,
    country: STORE_DETAILS.country,
    fromInventory: Boolean(location),
  };
}

export function getFallbackSiteDetails(siteKey) {
  return toSiteDetails(null, siteKey);
}
