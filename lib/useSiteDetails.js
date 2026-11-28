import { useCallback, useEffect, useSyncExternalStore } from "react";
import { normalizePublicSite } from "@/lib/publicSite";
import { getFallbackSiteDetails } from "@/lib/siteDetails";

// Kept for the whole visit so moving between pages doesn't flicker.
const loadedDetails = {};
const fallbackDetails = {};
const pendingRequests = {};
const listeners = new Set();

const getFallback = (siteKey) => {
  if (!fallbackDetails[siteKey]) fallbackDetails[siteKey] = getFallbackSiteDetails(siteKey);
  return fallbackDetails[siteKey];
};

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

function loadSiteDetails(siteKey) {
  if (loadedDetails[siteKey] || pendingRequests[siteKey]) return;
  pendingRequests[siteKey] = fetch(`/api/public/site-details?site=${siteKey}`)
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => {
      if (data?.details) {
        loadedDetails[siteKey] = data.details;
        listeners.forEach((listener) => listener());
      }
    })
    .catch(() => {})
    .finally(() => {
      delete pendingRequests[siteKey];
    });
}

/**
 * Contact details for the store or hotel website, from its inventory location.
 * The first render uses the built-in details (same on server and browser), then
 * it switches to the live ones once loaded.
 */
export function useSiteDetails(siteKey) {
  const key = normalizePublicSite(siteKey);

  useEffect(() => {
    loadSiteDetails(key);
  }, [key]);

  const getSnapshot = useCallback(() => loadedDetails[key] || getFallback(key), [key]);
  const getServerSnapshot = useCallback(() => getFallback(key), [key]);

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
