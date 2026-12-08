import type { MetadataRoute } from "next";

// FBB-140: de demo, de API en persoonlijke menu's draaien op de server. Een crawler die ze afloopt kost
// rekentijd en verbruik op Vercel, dus die houden we daar weg. De homepage blijft open voor linkvoorbeelden.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/demo", "/api", "/menu"] }],
  };
}
