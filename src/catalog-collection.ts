import { readPreference, savePreference } from "./preferences.ts";
import type { CatalogAsset } from "./catalog/types.ts";

export type CollectionModel = {
  assetId:string; name?:string; category?:string; furnitureType?:string; style?:string; country?:string; region?:string;
  period?:string; materials?:string[]; tags?:string[]; mount?:CatalogAsset["mount"]; size?:CatalogAsset["size"];
  reference?:string; license?:string;
};
export type LocalCollection = { version:1; name:string; models:CollectionModel[] };
const collectionKey="habitat-model-collections";
const textKeys=["name","category","furnitureType","style","country","region","period","license"] as const;

export function parseCollection(value:unknown):LocalCollection {
  if (!value || typeof value!=="object") throw new Error("Choose a Habitat furniture collection JSON file.");
  const raw=value as Partial<LocalCollection>;
  if (raw.version!==1 || typeof raw.name!=="string" || !raw.name.trim() || raw.name.length>120 ||
      !Array.isArray(raw.models) || !raw.models.length || raw.models.length>500)
    throw new Error("Collection needs version 1, a name, and 1–500 models.");
  const ids=new Set<string>();
  const models=raw.models.map(source=>{
    if(!source || typeof source.assetId!=="string" || !/^import:[\w-]{1,128}$/.test(source.assetId) || ids.has(source.assetId))
      throw new Error("Each model must have a different local assetId beginning with import:.");
    ids.add(source.assetId);
    const model:CollectionModel={assetId:source.assetId};
    for(const key of textKeys){
      const field=source[key];
      if(field===undefined)continue;
      if(typeof field!=="string" || !field.trim() || field.length>150)throw new Error("Invalid model field: "+key);
      model[key]=field.trim();
    }
    for(const key of ["materials","tags"] as const){
      const field=source[key];
      if(field===undefined)continue;
      if(!Array.isArray(field)||field.length>24||field.some(value=>typeof value!=="string"||!value.trim()||value.length>80))
        throw new Error("Invalid model field: "+key);
      model[key]=[...new Set(field.map(value=>value.trim()))];
    }
    if(source.size!==undefined){
      if(!Array.isArray(source.size)||source.size.length!==3||source.size.some(value=>!Number.isFinite(value)||value<.01||value>250))
        throw new Error("Model size must be [width, height, depth] in metres.");
      model.size=[...source.size];
    }
    if(source.mount!==undefined){
      if(!["floor","wall","surface","ceiling"].includes(source.mount))throw new Error("Invalid model placement.");
      model.mount=source.mount;
    }
    if(source.reference!==undefined){
      const url=typeof source.reference==="string"&&source.reference.length<=600?URL.parse(source.reference):null;
      if(!url||url.protocol!=="https:")throw new Error("Model references must use an HTTPS URL.");
      model.reference=url.href;
    }
    return model;
  });
  return {version:1,name:raw.name.trim(),models};
}

export function readCollections():LocalCollection[] {
  try{
    const rows=JSON.parse(readPreference(collectionKey)??"[]");
    return Array.isArray(rows)?rows.map(parseCollection):[];
  }catch{return [];}
}
export function saveCollections(collections:LocalCollection[]) {
  return savePreference(collectionKey,JSON.stringify(collections));
}
export function applyCollections(assets:CatalogAsset[],collections:LocalCollection[]){
  const metadata=new Map(collections.flatMap(collection=>collection.models.map(item=>[item.assetId,{item,source:collection.name}] as const)));
  return assets.map(asset=>{
    const definition=metadata.get(asset.id);
    if(!definition)return asset;
    const {assetId,...fields}=definition.item;
    return {...asset,...fields,authoredSize:Boolean(fields.size),source:definition.source};
  });
}
