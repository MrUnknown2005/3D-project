import type { Finish, Point } from "./model";

export const windowStyles = ["Fixed picture", "Casement", "Sash", "Sliding", "Tilt-and-turn", "Awning", "Hopper", "Pivot", "Folding", "Louvered"] as const;
export const windowShapes = ["Rectangle", "Arch", "Round", "Bay", "Bow"] as const;
export type WindowDesign = {
  style: typeof windowStyles[number];
  shape: typeof windowShapes[number];
  bars?: number;
  frame?: number;
  projection?: number;
};
export type WindowPreset = {
  id: string;
  name: string;
  design: WindowDesign;
  size: [number, number, number];
  sill: number;
  countries: string[];
  region: string;
  reference?: string;
  source?: string;
  finishes?: Record<string, Finish>;
};

// The named buildings document the reference window or facade. Presets are simplified, editable interpretations.
type Reference = [country: string, region: string, building: string, article: string, name: string, shape: WindowDesign["shape"], style: WindowDesign["style"], bars: number, size: [number, number], source?: string];
const references: Reference[] = [
  ["United Kingdom", "Europe", "Royal Crescent, Bath", "Royal_Crescent", "Bath Georgian sash", "Rectangle", "Sash", 3, [1.34, 1.86]],
  ["United Kingdom", "Europe", "Bedford Park, London", "Bedford_Park,_London", "Bedford Park angular bay", "Bay", "Sash", 1, [2.25, 1.68]],
  ["United Kingdom", "Europe", "Royal Pavilion, Brighton", "Royal_Pavilion", "Brighton Pavilion bowed glazing", "Bow", "Casement", 1, [2.12, 1.84], "https://www.brighton-hove.gov.uk/sites/brighton-hove.gov.uk/files/SP030%20Historic%20Character%20Assessment%20Report%202007.pdf#page=46"],
  ["France", "Europe", "Notre-Dame de Paris", "Notre-Dame_de_Paris", "Paris west rose", "Round", "Fixed picture", 8, [2.18, 2.18]],
  ["France", "Europe", "Palace of Versailles", "Hall_of_Mirrors", "Versailles gallery arch", "Arch", "Casement", 3, [1.56, 2.32]],
  ["Spain", "Europe", "Casa Batlló", "Casa_Batll%C3%B3", "Barcelona bowed gallery", "Bow", "Fixed picture", 5, [2.8, 1.42]],
  ["Spain", "Europe", "Alhambra", "Alhambra", "Granada court arch", "Arch", "Fixed picture", 2, [0.72, 1.05]],
  ["Portugal", "Europe", "Monastery of the Hieronymites", "Jer%C3%B3nimos_Monastery", "Lisbon Manueline arch", "Arch", "Fixed picture", 4, [1.02, 1.93]],
  ["Portugal", "Europe", "Pena Palace", "Pena_Palace", "Sintra palace arch", "Arch", "Casement", 2, [0.81, 1.4]],
  ["Germany", "Europe", "Bauhaus Dessau", "Bauhaus_Dessau", "Dessau studio glazing", "Rectangle", "Casement", 3, [1.82, 1.54]],
  ["Germany", "Europe", "Reichstag building", "Reichstag_building", "Berlin Reichstag arch", "Arch", "Fixed picture", 4, [1.37, 1.86]],
  ["Italy", "Europe", "Palazzo Rucellai", "Palazzo_Rucellai", "Florence palazzo arch", "Arch", "Fixed picture", 2, [0.88, 1.62]],
  ["Italy", "Europe", "Villa Rotonda", "Villa_Capra_%22La_Rotonda%22", "Vicenza villa casement", "Rectangle", "Casement", 2, [0.93, 1.83]],
  ["Netherlands", "Europe", "Rietveld Schröder House", "Rietveld_Schr%C3%B6der_House", "Utrecht corner casement", "Rectangle", "Casement", 1, [1.24, 1.03]],
  ["Netherlands", "Europe", "Royal Palace of Amsterdam", "Royal_Palace_of_Amsterdam", "Amsterdam palace sash", "Rectangle", "Sash", 3, [1.32, 1.97]],
  ["Belgium", "Europe", "Hôtel Tassel", "H%C3%B4tel_Tassel", "Brussels Art Nouveau bay", "Bow", "Casement", 3, [2.08, 1.56], "https://monument.heritage.brussels/fr/buildings/15890"],
  ["Belgium", "Europe", "Stoclet Palace", "Stoclet_Palace", "Brussels Secession glazing", "Rectangle", "Fixed picture", 4, [1.23, 1.64]],
  ["Switzerland", "Europe", "Haus zum Ritter, Schaffhausen", "Haus_zum_Ritter", "Schaffhausen painted-house casement", "Rectangle", "Casement", 2, [0.97, 1.33], "https://schaffhauserland.ch/map/poi/haus-zum-ritter-6c263c8f-e0d6-4f6a-9f7c-874f976b244c.html"],
  ["Switzerland", "Europe", "Basel Minster", "Basel_Minster", "Basel minster rose", "Round", "Fixed picture", 8, [1.68, 1.68]],
  ["Sweden", "Europe", "Stockholm City Hall", "Stockholm_City_Hall", "Stockholm civic arch", "Arch", "Fixed picture", 3, [1.12, 1.9]],
  ["Sweden", "Europe", "Stockholm Palace", "Stockholm_Palace", "Stockholm palace casement", "Rectangle", "Casement", 3, [1.15, 1.77]],
  ["Denmark", "Europe", "Rosenborg Castle", "Rosenborg_Castle", "Copenhagen castle cross-window", "Rectangle", "Casement", 2, [1.3, 1.73]],
  ["Denmark", "Europe", "Aarhus City Hall", "Aarhus_City_Hall", "Aarhus modernist grid", "Rectangle", "Fixed picture", 4, [1.61, 1.18]],
  ["Poland", "Europe", "Wawel Castle", "Wawel_Castle", "Kraków Renaissance cross-window", "Rectangle", "Casement", 2, [1.02, 1.52]],
  ["Poland", "Europe", "Centennial Hall, Wrocław", "Centennial_Hall", "Wrocław hall clerestory", "Rectangle", "Fixed picture", 5, [2.1, 1.32]],
  ["Austria", "Europe", "Schönbrunn Palace", "Sch%C3%B6nbrunn_Palace", "Vienna palace casement", "Rectangle", "Casement", 3, [1.41, 2.02]],
  ["Austria", "Europe", "Karlskirche", "Karlskirche", "Vienna Baroque oval", "Round", "Fixed picture", 2, [0.81, 1.04]],
  ["Czechia", "Europe", "Villa Tugendhat", "Villa_Tugendhat", "Brno retractable glass wall", "Rectangle", "Sliding", 1, [2.76, 2.18]],
  ["Czechia", "Europe", "Prague Astronomical Clock tower", "Prague_Astronomical_Clock", "Old Town tower arch", "Arch", "Fixed picture", 2, [0.79, 1.37]],
  ["Turkey", "Europe", "Hagia Sophia", "Hagia_Sophia", "Istanbul dome clerestory", "Arch", "Fixed picture", 2, [0.82, 1.43]],
  ["Turkey", "Europe", "Süleymaniye Mosque", "S%C3%BCleymaniye_Mosque", "Istanbul mosque glazing", "Arch", "Fixed picture", 4, [1.03, 1.74]],
  ["Iran", "Asia", "Nasir al-Mulk Mosque", "Nasir_al-Mulk_Mosque", "Shiraz stained-glass arch", "Arch", "Fixed picture", 5, [1.29, 1.76]],
  ["Iran", "Asia", "Tabatabaei House", "Tabatabaei_House", "Kashan orosi sash", "Rectangle", "Sash", 4, [1.49, 2.25]],
  ["India", "Asia", "Hawa Mahal", "Hawa_Mahal", "Jaipur jharokha screen", "Arch", "Fixed picture", 3, [0.68, 0.97]],
  ["India", "Asia", "Red Fort", "Red_Fort", "Delhi marble jali", "Rectangle", "Fixed picture", 6, [0.82, 1.12]],
  ["China", "Asia", "Humble Administrator’s Garden", "Humble_Administrator%27s_Garden", "Suzhou moon window", "Round", "Fixed picture", 5, [1.11, 1.11]],
  ["China", "Asia", "Forbidden City", "Forbidden_City", "Beijing lattice casement", "Rectangle", "Casement", 5, [1.23, 1.06]],
  ["Japan", "Asia", "Katsura Imperial Villa", "Katsura_Imperial_Villa", "Kyoto shōji slider", "Rectangle", "Sliding", 4, [1.67, 1.76]],
  ["Japan", "Asia", "Genkō-an", "Genk%C5%8D-an", "Kyoto round contemplation window", "Round", "Fixed picture", 1, [1.03, 1.03], "https://kyoto.travel/en/destinations/genkoan-temple/"],
  ["South Korea", "Asia", "Changdeokgung", "Changdeokgung", "Seoul palace lattice", "Rectangle", "Casement", 4, [1.19, 1.31]],
  ["South Korea", "Asia", "Bukchon Hanok Village", "Bukchon_Hanok_Village", "Bukchon hanok folding lattice", "Rectangle", "Folding", 4, [1.57, 1.17]],
  ["Vietnam", "Asia", "Hội An Ancient Town", "H%E1%BB%99i_An", "Hội An timber shutters", "Rectangle", "Louvered", 2, [1.14, 1.44]],
  ["Vietnam", "Asia", "Saigon Central Post Office", "Saigon_Central_Post_Office", "Saigon post office arch", "Arch", "Fixed picture", 3, [1.66, 2.04]],
  ["Egypt", "Africa", "Bayt al-Suhaymi", "Bayt_Al-Suhaymi", "Cairo projecting mashrabiya", "Bay", "Fixed picture", 6, [1.29, 1.69]],
  ["Egypt", "Africa", "Mosque-Madrasa of Sultan Hasan", "Mosque-Madrasa_of_Sultan_Hasan", "Cairo madrasa grille", "Arch", "Fixed picture", 4, [0.96, 1.59]],
  ["Morocco", "Africa", "Bahia Palace", "Bahia_Palace", "Marrakesh palace grille", "Rectangle", "Fixed picture", 5, [0.59, 0.88]],
  ["Morocco", "Africa", "Ben Youssef Madrasa", "Ben_Youssef_Madrasa", "Marrakesh court arch", "Arch", "Fixed picture", 3, [0.66, 1.12]],
  ["South Africa", "Africa", "Groot Constantia", "Groot_Constantia", "Cape Dutch sash", "Rectangle", "Sash", 3, [1.03, 1.35]],
  ["South Africa", "Africa", "Union Buildings", "Union_Buildings", "Pretoria civic arch", "Arch", "Fixed picture", 3, [1.51, 1.79]],
  ["United States", "North America", "The Painted Ladies, San Francisco", "Painted_ladies", "San Francisco Victorian bay", "Bay", "Sash", 2, [2.02, 1.93]],
  ["United States", "North America", "Fallingwater", "Fallingwater", "Pennsylvania corner casement", "Rectangle", "Casement", 3, [1.76, 1.15]],
  ["Canada", "North America", "Château Frontenac", "Ch%C3%A2teau_Frontenac", "Québec château casement", "Rectangle", "Casement", 2, [0.95, 1.72]],
  ["Canada", "North America", "Parliament Hill", "Parliament_Hill", "Ottawa Gothic glazing", "Arch", "Fixed picture", 3, [1.46, 2.35]],
  ["Mexico", "North America", "Casa Estudio Luis Barragán", "Luis_Barrag%C3%A1n_House_and_Studio", "Tacubaya cross-mullion picture", "Rectangle", "Fixed picture", 2, [1.88, 1.93]],
  ["Mexico", "North America", "Palacio de Bellas Artes", "Palacio_de_Bellas_Artes", "Mexico City palace arch", "Arch", "Fixed picture", 3, [1.71, 2.12]],
  ["Brazil", "South America", "São Francisco de Assis, Ouro Preto", "Church_of_S%C3%A3o_Francisco_de_Assis,_Ouro_Preto", "Ouro Preto oculus", "Round", "Fixed picture", 2, [0.69, 0.69]],
  ["Brazil", "South America", "Casa de Vidro", "Glass_House_(Lina_Bo_Bardi)", "São Paulo Glass House glazing", "Rectangle", "Sliding", 3, [2.44, 1.86], "https://www.getty.edu/publications-reports/item/2K7KX3"],
  ["Argentina", "South America", "Palacio Barolo", "Palacio_Barolo", "Buenos Aires Barolo arch", "Arch", "Fixed picture", 3, [0.91, 1.51]],
  ["Argentina", "South America", "Casa Rosada", "Casa_Rosada", "Buenos Aires palace casement", "Rectangle", "Casement", 2, [1.21, 1.79]],
  ["Peru", "South America", "Torre Tagle Palace", "Torre_Tagle_Palace", "Lima enclosed balcony lattice", "Bay", "Fixed picture", 6, [2.73, 1.34]],
  ["Peru", "South America", "Cusco Cathedral", "Cusco_Cathedral", "Cusco cathedral arch", "Arch", "Fixed picture", 2, [1.17, 1.93]],
  ["Australia", "Oceania", "Sydney Opera House", "Sydney_Opera_House", "Sydney harbour picture glazing", "Rectangle", "Fixed picture", 5, [2.12, 2.39]],
  ["Australia", "Oceania", "Royal Exhibition Building, Melbourne", "Royal_Exhibition_Building", "Melbourne exhibition arch", "Arch", "Fixed picture", 3, [1.77, 2.21]],
  ["New Zealand", "Oceania", "Old Government Buildings, Wellington", "Government_Buildings,_Wellington", "Wellington timber sash", "Rectangle", "Sash", 2, [1.18, 1.32], "https://www.heritage.org.nz/list-details/37/Government-Buildings-Former"],
  ["New Zealand", "Oceania", "Dunedin Railway Station", "Dunedin_Railway_Station", "Dunedin station arch", "Arch", "Fixed picture", 3, [1.42, 1.81]],
];

export const windowPresets: WindowPreset[] = references.map(([country, region, reference, article, name, shape, style, bars, [width, height], source]) => ({
  id: "window-" + article.toLowerCase(),
  name, countries: [country], region, reference,
  source: source ?? "https://en.wikipedia.org/wiki/" + article,
  design: { style, shape, bars },
  size: [width, height, shape === "Bay" || shape === "Bow" ? .34 * width : shape === "Arch" ? .16 : .14],
  sill: shape === "Round" ? 1.15 : .88,
}));

const contemporary: [WindowDesign["style"], string, string[], string][] = [
  ["Tilt-and-turn", "Tilt-and-turn double", ["Germany"], "https://www.schueco.com/de-en/home-owners/products/windows"],
  ["Awning", "Top-hung awning", ["United States"], "https://www.andersenwindows.com/windows-and-doors/windows/awning-windows/"],
  ["Hopper", "Bottom-hung hopper", ["United States"], "https://thermal-gard.com/hopper/"],
  ["Pivot", "Center-pivot glazing", ["Denmark", "Australia", "New Zealand"], "https://contenthub.velux.com/api/public/content/6af00-e0a73-c3470_downloadOriginal#page=1"],
  ["Folding", "Folding glass window", ["United States"], "https://www.nanawall.com/glass-walls/windows/folding"],
  ["Louvered", "Adjustable glass louvers", ["Australia"], "https://www.breezway.com.au/products/altair-louvre-window/"],
];
for (const [style, name, countries, source] of contemporary) {
  windowPresets.push({
    id: "window-" + style.toLowerCase(), name, countries, region: references.find(row => row[0] === countries[0])![1],
    source, design: { style, shape: "Rectangle", bars: style === "Folding" ? 4 : 1 }, size: [1.2, .9, .14], sill: .95,
  });
}

export const windowCountries = [...new Set(windowPresets.flatMap(item => item.countries))].sort();
export const windowRegions = [...new Set(windowPresets.map(item => item.region))].sort();
export const windowRegionFor = new Map(references.map(([country, region]) => [country, region]));
export const windowCoverage = windowCountries.map(country => ({
  country,
  region: windowRegionFor.get(country)!,
  presets: windowPresets.filter(preset => preset.countries.includes(country)).length,
}));

export function windowOutline(shape: WindowDesign["shape"], width: number, height: number): Point[] {
  const half = width / 2;
  if (shape === "Round") return Array.from({ length: 40 }, (_, index) => {
    const angle = Math.PI * 2 * index / 40;
    return [half * Math.cos(angle), height / 2 * (1 + Math.sin(angle))];
  });
  if (shape === "Arch") {
    const rise = Math.min(height * .45, half);
    return [[-half, 0], [half, 0], ...Array.from({ length: 25 }, (_, index): Point => {
      const angle = Math.PI * index / 24;
      return [index === 0 ? half : index === 24 ? -half : half * Math.cos(angle), height - rise + rise * Math.sin(angle)];
    })];
  }
  return [[-half, 0], [half, 0], [half, height], [-half, height]];
}

export function windowPlan(design: WindowDesign, width: number, depth: number): Point[] {
  const half = width / 2;
  if (design.shape === "Bay") return [[-half, 0], [-width * .29, depth], [width * .29, depth], [half, 0]];
  if (design.shape === "Bow") return Array.from({ length: 9 }, (_, index) => {
    const t = index / 4 - 1;
    return [half * t, depth * (1 - t * t)];
  });
  return [[-half, 0], [half, 0]];
}
