import type { CatalogAsset } from "./catalog/types";

export const gardenCategories = [
  "Tables & Dining Sets", "Chairs & Loungers", "Benches & Swings", "Trees & Palms", "Hedges & Shrubs",
  "Flowers & Grasses", "Planters & Raised Beds", "Pergolas & Shade", "Fences & Trellises",
  "Fountains & Fire Features", "Outdoor Lights",
] as const;
type GardenCategory = typeof gardenCategories[number];

const forms: Record<GardenCategory, string[]> = {
  "Tables & Dining Sets": ["patio","cafe","picnic","workbench","teak","bistro","enamel","offset","pellet","sear","seaside","pebble","rope-table"],
  "Chairs & Loungers": ["rope","lounger","daybed","deckchair","sectional","garden","outdoor","woven-chair","garden-loveseat"],
  "Benches & Swings": ["bench","ribbon","arcbench","swing","park","hammock","garden-bench"],
  "Trees & Palms": ["oak","maple","birch","aspen","willow","olive","spruce","cypress","pine","cedar","date","fan","coconut","cherry","magnolia"],
  "Hedges & Shrubs": ["boxwood","yew","privet","hydrangea"],
  "Flowers & Grasses": ["lavender","coneflower","tulip","daisy","grass","fern","agave"],
  "Planters & Raised Beds": ["pot","planter","trough","herb","bowl","bed","box","wicker","urn","deck"],
  "Pergolas & Shade": ["pergola","canopy","pavilion","arbor","umbrella"],
  "Fences & Trellises": ["fence","picket","trellis"],
  "Fountains & Fire Features": ["discs","basin","spillway","fire","grill","pit"],
  "Outdoor Lights": ["path","path-light","bollard","globe","spot","lantern","column"],
};
const byForm = new Map(gardenCategories.flatMap(category => forms[category].map(form => [form, category] as const)));

export function gardenCategory(asset: CatalogAsset) {
  if (!asset.tags.includes("garden") && asset.category !== "Outdoor & Garden") return undefined;
  return byForm.get(asset.form ?? "");
}

