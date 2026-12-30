import HotelLandingPage from "@/components/HotelHomePage";
import { resolveHotelCatalogSections } from "@/lib/hotelStorefront";
import { PUBLIC_SITE_KEYS, getPublicSiteConfig } from "@/lib/publicSite";
import { getStorefrontProducts } from "@/lib/storefrontCatalog";
import { getHeroContentForSite } from "@/lib/heroContent";

// The page shows three rooms, three dishes and the totals, so only those are sent to it.
const PREVIEW_COUNT = 3;

export default function HotelHomePage(props) {
  return <HotelLandingPage {...props} />;
}

export async function getServerSideProps() {
  try {
    const siteKey = PUBLIC_SITE_KEYS.HOTEL;
    const [resolvedProducts, heroContent] = await Promise.all([
      // No limit here: rooms are among the oldest products, so the newest few hold none of them.
      getStorefrontProducts({ site: siteKey }),
      getHeroContentForSite(siteKey),
    ]);
    const sections = resolveHotelCatalogSections(resolvedProducts);
    const { featuredRoom, roomCount, diningCount, startingRate } = sections;

    return {
      props: {
        site: getPublicSiteConfig(siteKey),
        featuredRoom: JSON.parse(JSON.stringify(featuredRoom)),
        rooms: JSON.parse(JSON.stringify(sections.rooms.slice(0, PREVIEW_COUNT))),
        dining: JSON.parse(JSON.stringify(sections.dining.slice(0, PREVIEW_COUNT))),
        sections: { roomCount, diningCount, startingRate },
        heroContent,
      },
    };
  } catch (error) {
    console.error("Hotel home page SSR error:", error);
    return {
      props: {
        site: getPublicSiteConfig(PUBLIC_SITE_KEYS.HOTEL),
        featuredRoom: null,
        rooms: [],
        dining: [],
        sections: resolveHotelCatalogSections([]),
        heroContent: { activeHero: null, secondaryHeroes: [], socialLinks: [] },
      },
    };
  }
}