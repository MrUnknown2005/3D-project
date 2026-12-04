import type { CatalogAsset } from "./catalog/types.ts";

export type Facet = "category" | "type" | "style" | "country" | "region" | "period" | "material" | "mount" | "source";
export const facets: [Facet, string][] = [
  ["category","Category"],["style","Theme"],["type","Furniture type"],["country","Country"],
  ["region","Region"],["period","Period"],["material","Material"],["mount","Placement"],["source","Source"],
];
const typeNames: Record<string,string> = {
  sofa:"Sofa", chair:"Chair", bed:"Bed & daybed", cabinet:"Cabinet", table:"Table", designTable:"Table",
  light:"Lighting", plant:"Plant", climate:"Heating & cooling", cook:"Kitchen appliance",
};
const expressions: [RegExp,string][] = [
  [/bench|settee|loveseat/i,"Bench & settee"],[/stool|ottoman/i,"Stool"],[/chair|lounger|rocker/i,"Chair"],
  [/sofa|sectional/i,"Sofa"],[/table|desk/i,"Table"],[/daybed|\bbed\b/i,"Bed & daybed"],
  [/shelf|bookcase/i,"Shelf"],[/ cabinet|sideboard|wardrobe|dresser/i,"Cabinet"],[/chest|trunk/i,"Chest"],
];
const materialWords = [
  "Wood","Cedar","Pine","Oak","Walnut","Ash","Birch","Teak","Maple","Rattan","Cane","Bamboo","Rush",
  "Leather","Wool","Linen","Steel","Iron","Aluminum","Brass","Copper","Glass","Stone","Marble","Concrete","Ceramic",
];
const countryRegion: Record<string,string> = {
  "United States":"North America", Canada:"North America", Mexico:"North America", Guatemala:"North America",
  Brazil:"South America", Argentina:"South America", Chile:"South America", Colombia:"South America", Peru:"South America",
  Morocco:"Africa", Ghana:"Africa", Nigeria:"Africa", Ethiopia:"Africa", Egypt:"Africa",
  "United Kingdom":"Europe", England:"Europe", France:"Europe", Spain:"Europe", Italy:"Europe", Austria:"Europe",
  Denmark:"Europe", Finland:"Europe", Germany:"Europe", Netherlands:"Europe", Sweden:"Europe", Greece:"Europe",
  Japan:"Asia", China:"Asia", "South Korea":"Asia", Korea:"Asia", India:"Asia", Indonesia:"Asia",
  Philippines:"Asia", Turkey:"Asia", Australia:"Oceania", "New Zealand":"Oceania",
};
const mountNames = { floor:"Floor", surface:"Surface", wall:"Wall", ceiling:"Ceiling" } as const;
export type IndexedDesign = { asset:CatalogAsset; values:Record<Facet,string[]>; text:string };
export const wordsOf = (query:string) => query.toLocaleLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu,"").trim().split(/\s+/).filter(Boolean);
export function searchable(text:string) { return wordsOf(text).join(" "); }
export function matches(query:string[], text:string) { return query.every(word=>text.includes(word)); }

export function indexDesign(asset:CatalogAsset):IndexedDesign {
  const name=[asset.name,...asset.tags].join(" ");
  const country=asset.country || (countryRegion[asset.region] ? asset.region : "");
  const byName=expressions.find(([pattern])=>pattern.test(asset.name))?.[1];
  const materials=asset.materials ?? materialWords.filter(material=>new RegExp("\\b"+material+"\\b","i").test(name));
  const values:IndexedDesign["values"]={
    category:[asset.category], type:[asset.furnitureType??byName??typeNames[asset.recipe??""]??asset.category],
    style:[asset.style], country:[country||"Unspecified"],
    region:[country && countryRegion[asset.region] ? countryRegion[asset.region] : asset.region],
    period:[asset.period ?? asset.era],
    material:materials.length ? [...new Set([...materials, ...(materials.some(value=>/wood|oak|pine|teak|birch|beech|cedar|cypress|narra|maple|almond|elm|ash|walnut|rimu|kauri|jacaranda|algarr|huanghuali|mahogany|ebony/i.test(value)) ? ["Wood"] : [])])] : ["Unspecified"],
    mount:[mountNames[asset.mount]], source:[asset.source??(asset.era==="Imported"?"Local import":"Habitat Studio originals")],
  };
  return {asset, values, text:searchable([name,asset.era,...Object.values(values).flat()].join(" "))};
}

export function coverage(designs:IndexedDesign[], key:Facet) {
  const counts=new Map<string,number>();
  for(const design of designs)for(const value of design.values[key])counts.set(value,(counts.get(value)??0)+1);
  return [...counts].sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true}));
}
