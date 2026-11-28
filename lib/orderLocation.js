import { getSiteLocation } from "@/lib/siteLocation";
import { getPublicSiteConfig, normalizePublicSite } from "@/lib/publicSite";

export async function resolveSiteOrderLocation(siteKey) {
  const normalizedSiteKey = normalizePublicSite(siteKey);
  // The location an admin linked to this website, else the old name-based guess.
  const location = await getSiteLocation(normalizedSiteKey);

  if (location) {
    return {
      locationId: location._id || null,
      locationName: location.name || "",
    };
  }

  const site = getPublicSiteConfig(normalizedSiteKey);
  return {
    locationId: null,
    locationName: site?.shortLabel || site?.label || "",
  };
}
