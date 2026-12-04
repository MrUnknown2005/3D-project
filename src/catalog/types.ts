export type AssetMount = 'floor' | 'surface' | 'wall' | 'ceiling';
export type AssetEra = 'Modern' | 'Historical' | 'Imported';
export type AssetSize = [number, number, number];

export type CatalogAsset = {
  id: string;
  name: string;
  category: string;
  style: string;
  country?: string;
  period?: string;
  furnitureType?: string;
  materials?: string[];
  reference?: string;
  authoredSize?: boolean;
  dimensionStatus?: 'pending' | 'measured' | 'unavailable';
  era: AssetEra;
  region: string;
  tags: string[];
  size: AssetSize;
  mount: AssetMount;
  recipe?: string;
  form?: string;
  palette?: number;
  themePalette?: [number,number,number,number];
  source?: string;
  license?: string;
  modelUrl?: string;
  fixture?: "indoor" | "outdoor";
  balconyMount?: boolean;
  deckEdge?: boolean;
};

