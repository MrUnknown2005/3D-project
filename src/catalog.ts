import { anderson,andersonCatalog } from './catalog/anderson';
import { buildRoofAsset,isRoof,type RoofSettings } from './roof-profiles';
import type { Vec3 } from './model';
import type { Object3D } from 'three';
import { bath, fixture } from './catalog/fixtures';
import { cook, large, small } from './catalog/appliances';
import { audio, screen, smart } from './catalog/electronics';
import { climate, decor, light, outdoor } from './catalog/extras';
import { bed, cabinet, chair, seat, sofa, table } from './catalog/furniture';
import { architecture, architectureCatalog } from "./catalog/architecture";
import { designSeat, designTable, themeFurniture } from "./catalog/collections";
import { gardenCatalog, interior, plant, yard } from "./catalog/garden";
import { historicalCatalog } from './catalog/historical';
import { buildKenney, kenneyFurniture } from './catalog/kenney';
import { buildWorldFurniture, worldFurniture } from './catalog/world-furniture';
import { modernCatalog } from './catalog/modern';
import { Parts } from './catalog/parts';
import { renderThumbnail } from './catalog/preview';
import type { CatalogAsset } from './catalog/types';

export type { AssetEra, AssetMount, AssetSize, CatalogAsset } from './catalog/types';

export const catalog: CatalogAsset[] = [...modernCatalog, ...gardenCatalog, ...historicalCatalog, ...architectureCatalog, ...themeFurniture,...andersonCatalog,...worldFurniture,...kenneyFurniture];

const recipes: Record<string, (parts: Parts, form: string) => void> = {
  anderson, architecture, audio, bath, bed, cabinet, chair, climate, cook, decor, designSeat, designTable, fixture,
  interior, large, light, outdoor, plant, screen, seat, small, smart, sofa, table, yard, worldFurniture: buildWorldFurniture, kenney: buildKenney,
};

export function buildAsset(asset: CatalogAsset, roof?:RoofSettings, size?:Vec3): Object3D {
  if(isRoof(asset.id))return buildRoofAsset(asset.id,size??asset.size,roof);
  const parts = new Parts(asset);
  const recipe = recipes[asset.recipe ?? ''];
  if (recipe) {
    recipe(parts, asset.form ?? '');
  } else {
    parts.round('Model placeholder', 0, .5, 0, 1, 1, 1, 'main');
    parts.round('Placeholder label', 0, .62, .494, .66, .19, .026, 'secondary');
  }
  return parts.finish();
}

const previewCache = new Map<string, string>();

export function thumbnail(asset: CatalogAsset): string {
  const cached = previewCache.get(asset.id);
  if (cached !== undefined) return cached;
  if (typeof document === 'undefined') return '';
  const image = renderThumbnail(buildAsset(asset));
  if (image) previewCache.set(asset.id, image);
  return image;
}

