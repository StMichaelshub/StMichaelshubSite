import { getSiteContactDetails } from "@/lib/siteLocation";
import { normalizePublicSite } from "@/lib/publicSite";

// GET /api/public/site-details?site=store|hotel
// Name, phone numbers, email and address for that website, from its inventory location.
export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ message: "Method Not Allowed" });
  }

  const siteKey = normalizePublicSite(typeof req.query.site === "string" ? req.query.site : "");
  const details = await getSiteContactDetails(siteKey);

  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
  return res.status(200).json({ details });
}
