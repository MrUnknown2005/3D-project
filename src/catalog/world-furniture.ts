import { slug } from "./modern";
import type { Parts } from "./parts";
import type { AssetSize, CatalogAsset } from "./types";

// These are authored interpretations. Period and country describe the reference tradition.
type Collection = [country: string, region: string, style: string, reference: string, designs: string];
const collections: Collection[] = [
  ["United States","North America","American vernacular","https://www.metmuseum.org/essays/the-shakers",
    `Shaker ladder-back chair|chair slats taper|.48 .96 .51|19|Maple, Rush
     Appalachian split-seat rocker|chair weave rocker|.61 1.02 .76|19|Oak, Ash
     Mission spindle settle|bench spindle block|1.66 .92 .59|20|Oak, Leather
     Shaker trestle dining table|table board trestle|1.79 .74 .8|19|Maple`],
  ["Canada","North America","Canadian vernacular","https://www.thecanadianencyclopedia.ca/en/article/furniture",
    `Québec paneled pine armoire|cabinet panels plinth|1.17 1.92 .54|19|Pine
     Newfoundland painted settle|bench panels plinth|1.42 1.04 .52|19|Pine
     Cottage sawbuck table|table board trestle|1.56 .75 .75|19|Pine
     Canadian molded birch lounge|chair shell splay|.65 .75 .73|20|Birch`],
  ["Mexico","North America","Mexican vernacular","https://blanton.emuseum.com/collections/2391/art-of-the-spanish-americas-silver-and-furniture/objects",
    `Jalisco equipal chair|chair tub weave|.68 .82 .64|Traditional|Leather, Wood
     Equipal barrel bench|bench tub weave|1.52 .83 .69|Modern|Leather, Wood
     Poblano painted chest|chest painted plinth|.97 .46 .43|19|Pine, Iron
     Hacienda rush dining chair|chair rush turned|.54 .99 .53|Traditional|Wood, Rush`],
  ["Guatemala","North America","Guatemalan vernacular","https://www.si.edu/search/collection-images?edan_q=Guatemala%20petate",
    `Petate woven low stool|stool weave splay|.49 .39 .37|Traditional|Palm, Pine
     Highlands pine bench|bench board trestle|1.49 .49 .44|Traditional|Pine
     Colonial carved coffer|chest carved block|1.07 .60 .53|18|Wood, Iron
     Petate rope-seat chair|chair rush block|.49 .81 .52|Traditional|Pine, Palm`],
  ["Brazil","South America","Brazilian modernism","https://www.moma.org/calendar/exhibitions/5657",
    `Jacaranda sling armchair|chair sling taper|.74 .78 .76|20|Jacaranda, Leather
     Palhinha cane lounge|chair weave splay|.69 .81 .72|20|Cane, Wood
     Modernist three-leg table|table disc tripod|.84 .40 .79|20|Wood
     Woven low reading stool|stool rush taper|.46 .35 .42|20|Fiber, Wood`],
  ["Argentina","South America","Argentine craft and modernism","https://www.moma.org/collection/works/4393",
    `Buenos Aires butterfly chair|chair butterfly wire|.86 .90 .89|20|Steel, Leather
     Gaucho leather tripod stool|stool sling tripod|.45 .48 .42|Traditional|Leather, Wood
     Algarrobo plank bench|bench board block|1.47 .47 .47|19|Algarrobo
     Cane-front console|cabinet weave taper|1.38 .73 .43|Modern|Cane, Wood`],
  ["Chile","South America","Chilean woodworking and weaving","https://www.museodeartesdecorativas.gob.cl/colecciones",
    `Chiloé timber chest|chest slats block|1.15 .56 .51|19|Wood, Iron
     Paja teatina woven stool|stool rush splay|.48 .41 .39|Traditional|Straw, Wood
     Raulí trestle table|table board trestle|1.74 .75 .85|20|Raulí
     Valparaíso café chair|chair curved wire|.44 .83 .48|20|Iron, Wood`],
  ["Colombia","South America","Colombian fiber craft","https://artesaniasdecolombia.com.co/",
    `Fique sling chair|chair sling splay|.61 .83 .69|Modern|Fique, Wood
     Guadua veranda bench|bench slats tubular|1.55 .81 .58|Modern|Bamboo
     Guadua tray table|table tray tubular|.56 .50 .55|Modern|Bamboo, Wood
     Woven fique footstool|stool weave disc|.48 .34 .48|Traditional|Fique, Wood`],
  ["Peru","South America","Andean craft","https://blanton.emuseum.com/collections/2391/art-of-the-spanish-americas-silver-and-furniture/objects",
    `Cusco carved chair|chair carved turned|.57 1.03 .56|18|Wood, Leather
     Andean totora stool|stool rush plinth|.43 .37 .42|Traditional|Reed
     Cusco paneled chest|chest panels block|1.03 .54 .45|18|Wood, Iron
     Andean textile daybed|bed painted block|1.79 .56 .76|Modern|Wool, Wood`],
  ["Morocco","Africa","Moroccan craft","https://www.metmuseum.org/art/collection/search?q=Morocco%20furniture",
    `Moroccan brass tray table|table tray folding|.68 .51 .68|19|Brass, Cedar
     Carved cedar coffer|chest carved plinth|1.10 .55 .48|19|Cedar, Brass
     Salon low banquette|bench painted plinth|1.69 .67 .70|Traditional|Wood, Textile
     Braided palm stool|stool weave block|.39 .36 .43|Traditional|Palm, Wood`],
  ["Ghana","Africa","Ghanaian wood and fiber craft","https://africa.si.edu/collection/object/nmafa_81-11-13",
    `Asante crescent stool|stool crescent arc|.56 .39 .30|19|Wood
     Pierced crescent footstool|stool crescent carved|.47 .30 .29|Traditional|Wood
     Woven veranda bench|bench weave tubular|1.37 .77 .53|Modern|Rattan
     Spindle-back craft chair|chair spindle splay|.53 .92 .54|Modern|Wood`],
  ["Nigeria","Africa","Nigerian carving and weaving","https://www.museum.manchester.ac.uk/galleries/africa-hub",
    `Yoruba carved low stool|stool carved plinth|.49 .37 .46|19|Wood
     Nupe geometric stool|stool carved tripod|.49 .31 .48|19|Wood
     Igbo tripod seat|stool disc tripod|.37 .37 .39|Traditional|Wood
     Nigerian woven veranda chair|chair weave tubular|.63 .84 .64|Modern|Rattan`],
  ["Ethiopia","Africa","Ethiopian coffee and seating traditions","https://www.metmuseum.org/art/collection/search?q=Ethiopia%20stool",
    `Berchuma low stool|stool disc tripod|.37 .29 .36|Traditional|Wood
     Ethiopian carved high-back chair|chair carved block|.56 .91 .49|19|Wood
     Woven mesob serving stand|table basket plinth|.59 .65 .59|Traditional|Grass
     Coffee ceremony low table|table disc splay|.43 .26 .43|Traditional|Wood`],
  ["Egypt","Africa","Egyptian furniture traditions","https://www.metmuseum.org/art/collection/search?q=Egyptian%20stool",
    `Ancient Egyptian folding stool study|stool sling folding|.47 .43 .40|Antiquity|Ebony, Leather
     Egyptian inlaid tray table|table tray carved|.52 .49 .52|19|Wood, Shell
     Mashrabiya folding screen|screen lattice folding|1.50 1.56 .19|19|Wood
     Cairo spindle side chair|chair spindle turned|.47 .86 .52|19|Wood`],
  ["United Kingdom","Europe","British cabinetmaking","https://www.vam.ac.uk/collections/furniture",
    `Windsor comb-back chair|chair spindle turned|.61 1.03 .56|18|Elm, Ash
     Oak gateleg table|table gateleg turned|1.31 .74 .92|17|Oak
     Arts and Crafts rush seat|chair rush block|.52 .93 .53|19|Oak, Rush
     Georgian bowed chest|chest curved taper|1.03 .87 .56|18|Mahogany, Brass`],
  ["France","Europe","French cabinetmaking","https://www.madparis.fr/Mobilier-et-objets-d-art",
    `Louis XVI oval-back fauteuil|chair oval turned|.64 .95 .57|18|Beech, Textile
     French cabriole salon bench|bench oval curved|1.29 .74 .54|18|Beech, Textile
     Provincial bonnetière|cabinet arch plinth|.88 1.89 .48|19|Oak, Iron
     Art Deco lacquer side table|table disc plinth|.54 .57 .54|20|Wood, Lacquer`],
  ["Spain","Europe","Iberian cabinetmaking","https://www.cultura.gob.es/mnartesdecorativas/colecciones.html",
    `Castilian bargueño cabinet|cabinet carved trestle|1.02 1.32 .48|17|Walnut, Iron
     Andalusian rush chair|chair rush turned|.48 .89 .48|Traditional|Wood, Rush
     Catalan folding campaign stool|stool sling folding|.48 .46 .41|19|Leather, Wood
     Spanish refectory table|table board trestle|2.04 .78 .85|17|Walnut, Iron`],
  ["Italy","Europe","Italian craft and modern design","https://www.triennale.org/en/museo-del-design-italiano",
    `Chiavari cane chair|chair spindle taper|.44 .85 .49|19|Beech, Cane
     Florentine painted cassone|chest painted plinth|1.35 .61 .55|16|Wood
     Bellini-era channel lounge study|chair channels plinth|.83 .78 .84|20|Textile
     Curved marble plinth table|table disc plinth|.91 .39 .83|20|Marble`],
  ["Austria","Europe","Viennese furniture design","https://www.mak.at/en/collection/furniture_and_woodwork",
    `Viennese bentwood café chair|chair curved tubular|.44 .86 .49|19|Beech, Cane
     Secession slatted armchair|chair slats block|.61 .95 .66|20|Beech
     Vienna bentwood hall stand|stand curved turned|.62 1.84 .62|19|Beech
     Viennese geometric side table|table tray block|.55 .57 .55|20|Stained wood`],
  ["Denmark","Europe","Danish modernism","https://designmuseum.dk/en/exhibition/the-danish-chair/",
    `Danish wishbone-back chair study|chair wishbone taper|.56 .76 .53|20|Oak, Paper cord
     Teak raised sideboard|cabinet slats taper|1.66 .78 .45|20|Teak
     Danish woven lounge chair|chair weave splay|.66 .79 .76|20|Oak, Paper cord
     Drop-leaf Nordic table|table gateleg taper|1.48 .73 .82|20|Teak`],
  ["Finland","Europe","Finnish modernism","https://www.alvaraalto.fi/en/architecture/alvar-aaltos-furniture/",
    `Bent birch stacking stool|stool disc curved|.38 .45 .38|20|Birch
     Molded birch reading chair|chair shell curved|.64 .74 .76|20|Birch
     Nordic birch daybed|bed slats taper|1.92 .54 .81|20|Birch, Textile
     Finnish bent-leg tea table|table rounded curved|.68 .51 .54|20|Birch`],
  ["Germany","Europe","Bauhaus and German design","https://www.bauhaus.de/en/",
    `Tubular cantilever chair study|chair rush cantilever|.55 .81 .57|20|Steel, Cane
     Bauhaus sling lounge study|chair sling wire|.78 .76 .79|20|Steel, Leather
     Stacking geometric side tables|table rounded wire|.62 .57 .53|20|Steel, Wood
     Industrial steel storage unit|cabinet panels block|.90 1.15 .42|20|Steel`],
  ["Japan","Asia","Japanese domestic furniture","https://www.metmuseum.org/art/collection/search?q=tansu",
    `Step tansu storage|cabinet stairs plinth|1.40 1.22 .45|19|Cedar, Iron
     Low chabudai table|table disc folding|.92 .34 .92|20|Wood
     Zaisu floor chair|chair shell floor|.49 .52 .56|20|Wood, Textile
     Shōji room screen study|screen lattice folding|1.57 1.70 .18|Traditional|Wood, Paper`],
  ["China","Asia","Chinese hardwood furniture","https://www.metmuseum.org/art/collection/search?q=Ming%20furniture",
    `Ming horseshoe chair study|chair wishbone turned|.62 .96 .58|17|Huanghuali
     Ming recessed-leg altar table|table tray trestle|1.66 .86 .43|17|Wood
     Qing round-corner cabinet|cabinet rounded taper|1.02 1.72 .49|18|Elm, Brass
     Drum garden seat study|stool basket plinth|.44 .47 .44|18|Ceramic`],
  ["South Korea","Asia","Korean domestic furniture","https://www.metmuseum.org/art/collection/search?q=Korea%20furniture%20Joseon",
    `Soban tray table|table tray curved|.53 .30 .42|19|Wood
     Bandaji blanket chest|chest panels plinth|.96 .69 .43|19|Wood, Iron
     Late Joseon raised cabinet|cabinet painted block|.87 1.40 .41|19|Wood, Brass
     Korean low pedestal stand|table disc plinth|.39 .28 .39|Traditional|Wood`],
  ["India","Asia","Indian domestic furniture","https://www.vam.ac.uk/collections/south-asia",
    `Charpai rope daybed|bed rush turned|1.89 .49 .82|Traditional|Wood, Rope
     Rajasthani painted chest|chest painted turned|.95 .54 .44|19|Wood
     Colonial planter’s lounge|chair weave curved|.72 .92 1.04|19|Teak, Cane
     Turned-leg chowki|table board turned|.58 .31 .54|Traditional|Wood`],
  ["Indonesia","Asia","Indonesian wood and rattan craft","https://www.metmuseum.org/art/collection/search?q=Indonesia%20furniture",
    `Javanese carved teak bench|bench carved block|1.64 .90 .56|19|Teak
     Jepara carved storage chest|chest carved curved|1.11 .59 .52|19|Teak
     Indonesian woven peacock chair|chair fan tubular|.95 1.33 .74|20|Rattan
     Javanese slatted tea table|table slats block|.81 .45 .64|Modern|Teak`],
  ["Philippines","Asia","Philippine furniture and weaving","https://www.nationalmuseum.gov.ph/our-collections/ethnology/",
    `Philippine peacock lounge|chair fan weave|.91 1.31 .81|20|Rattan
     Solihiya dining chair|chair weave turned|.51 .91 .52|Traditional|Cane, Narra
     Inlaid narra storage chest|chest painted plinth|1.17 .56 .57|19|Narra, Shell
     Bent rattan settee|bench tub tubular|1.43 .84 .62|20|Rattan`],
  ["Australia","Oceania","Australian cabinetmaking and modernism","https://collection.powerhouse.com.au/object/266262",
    `Australian cedar chiffonier|cabinet panels plinth|1.36 1.19 .48|19|Red cedar
     Colonial cedar hall chair|chair carved turned|.48 .93 .52|19|Red cedar
     Australian modern plywood lounge|chair shell tubular|.67 .79 .73|20|Plywood, Steel
     Australian slatted outdoor bench|bench slats splay|1.55 .47 .43|Modern|Eucalyptus`],
  ["New Zealand","Oceania","Aotearoa furniture craft","https://www.aucklandmuseum.com/discover/research/crafting-aotearoa/arts-and-crafts-furniture-revival",
    `Kauri spinning chair|chair carved taper|.42 .91 .42|19|Kauri
     Kauri needlework footstool|stool painted plinth|.46 .32 .37|19|Kauri, Wool
     Rimu turned-leg side table|table rounded turned|.52 .54 .51|20|Rimu
     Chip-carved colonial box|chest carved block|.83 .45 .39|19|Kauri`],
];
const furnitureTypes: Record<string, [type: string, category: string]> = {
  chair:["Chair","Seating"], bench:["Bench & settee","Seating"], stool:["Stool","Seating"],
  table:["Table","Tables"], cabinet:["Cabinet","Storage furniture"], chest:["Chest","Storage furniture"],
  bed:["Bed & daybed","Beds & daybeds"], screen:["Room divider","Storage furniture"], stand:["Hall stand","Storage furniture"],
};
const outdoors = new Set(["Australian slatted outdoor bench", "Drum garden seat study"]);
export const worldFurniture: CatalogAsset[] = collections.flatMap(([country,region,style,reference,rows]) =>
  rows.split("\n").map((row,index)=>{
    const [name,form,dimensions,era,materials]=row.trim().split("|");
    const [type,category]=furnitureTypes[form.split(" ")[0]];
    const period=/^\d+$/.test(era)?era+"th century":era;
    const garden=outdoors.has(name);
    return {id:"world-"+slug(country)+"-"+slug(name),name,form,category:garden?"Outdoor & Garden":category,recipe:"worldFurniture",
      region,country,style,size:dimensions.split(" ").map(Number) as AssetSize,
      era:era==="20"||era==="Modern"?"Modern":"Historical",period,materials:materials.split(", "),furnitureType:type,
      tags:[type,...(garden?["garden"]:[])],mount:"floor",palette:(index+country.length)%6,
      source:"World Furniture · original models",reference};
  }));

const ends=[-1,1];
export function buildWorldFurniture(p:Parts,form:string) {
  const [type,detail,base]=form.split(" ");
  const height= p.asset.size[1];
  const seat=type==="chair"?Math.min(.64,.44/height):type==="bench"?Math.min(.91,.45/height):type==="bed"? .77 : .87;
  const top=type==="table"?.94:seat;
  const natural=p.asset.materials?.[0]==="Steel"?"metal":detail==="painted"?"accent":"wood";
  const fabric=detail==="painted"||detail==="channels"?"main":"secondary";
  const bronze=base==="wire"||base==="cantilever"?"metal":"wood";

  const useSurface=(y:number,width:number,depth:number,thickness:number,finish:typeof fabric|"wood"|"soft"="wood")=>{
    if (detail==="disc"||detail==="tray"||detail==="basket") p.cylinder("Top",0,y,0,width,thickness,depth,finish);
    else if (detail==="slats"||detail==="weave"||detail==="rush"){
      const across=detail==="slats"?7:11;
      for(let i=0;i<across;i++)p.round("Surface strips",0,y,((i+.5)/across-.5)*depth,width,thickness,depth/across*.88,finish);
      if(detail!=="slats")for(let i=-4;i<=4;i++)p.round("Cross weaving",i*width/10,y+.014,0,width*.018,thickness*.58,depth,"accent");
    } else if(detail==="shell"||detail==="oval")p.ball("Seat shell",0,y,0,width,thickness*1.52,depth,finish);
    else p.round("Top",0,y,0,width,thickness,depth,finish);
  };

  function legs(y:number){
    if(base==="floor"){p.round("Floor runners",0,.05,-.09,.85,.1,.83,"wood");return;}
    if(base==="plinth"||base==="arc"||base==="carved"){
      if(base==="arc"||base==="carved"){
        p.round("Raised foot",0,.05,0,.83,.1,.91,"wood");
        for(const x of ends)p.rod("Carved scrolls",[x*.3,.11,0],[x*.15,y,0],.15,"wood");
        p.ring("Central opening",0,y*.52,0,.35,.072,.39,"wood",Math.PI/2);
      }else if(detail==="basket"||detail==="disc")p.shape("flared","Pedestal",0,y*.49,0,.68,y,.68,natural);
      else p.round("Plinth",0,y*.50,0,.83,y,.76,natural);
      return;
    }
    if(base==="cantilever"||detail==="butterfly"){
      for(const x of ends){
        p.rod("Tubular frame",[x*.42,.04,.37],[x*.42,.04,-.40],.043,"metal");
        p.rod("Tubular frame",[x*.42,.04,.37],[x*.42,y,.30],.045,"metal");
        p.rod("Tubular frame",[x*.42,y,.3],[x*.42,y,-.41],.049,"metal");
      }
      return;
    }
    if(base==="trestle"||base==="folding"){
      for(const x of ends){
        if(base==="trestle"){
          p.box("Trestle upright",x*.34,y/2,0,.13,y,.23,"wood");
          p.round("Trestle foot",x*.34,.047,0,.21,.093,.95,"wood");
        }else for(const z of ends) p.rod("Folding brace",[x*.37,.058,z*.36],[x*.33,y,-z*.34],.087,bronze);
      }
      p.rod("Stretcher",[-.43,y*.29,0],[.43,y*.29,0],.087,"wood");
      return;
    }
    const anchors: [number,number][] = base==="tripod"?[[0,-.45],[-.37,.24],[.37,.24]]:[[-.37,-.36],[.37,-.36],[-.37,.36],[.37,.36]];
    for(const [x,z] of anchors){
      const spread=base==="splay"||base==="tripod"||base==="curved"||base==="rocker"?1.18:1;
      if(base==="turned"){
        p.cylinder("Turned leg",x,y*.48,z,.10,y,.10,"wood");
        for(const band of [.22,.48,.76])p.ball("Turning collars",x,y*band,z,.144,.104,.144,"wood");
      }else if(base==="block")p.round("Block leg",x,y/2,z,.135,y,.143,"wood");
      else {
        p.rod("Legs",[x*spread,.038,z*spread],[x*.91,y,z*.91],base==="tubular"||base==="wire"?.055:.087,bronze);
        if(base==="curved")p.rod("Bent brackets",[x*.91,y*.67,z*.91],[x*.61,y,z*.5],.083,"wood");
      }
    }
    if(base==="rocker")for(const x of ends){
      for(let i=0;i<8;i++){const z=(i-4)/8;
        p.rod("Rocker runners",[x*.428,.035+z*z*.31,z],[x*.428,.035+(z+.125)**2*.31,z+.125],.048,"wood");}
    }
  }

  if(type==="chair"||type==="bench") {
    legs(seat-.04);
    if(type==="bench"&&height<.55){useSurface(seat,.97,.92,.12,detail==="weave"?fabric:"wood");return;}
    useSurface(seat,detail==="tub"?.87:.94,.83,.076,detail==="slats"?"wood":fabric);
    const back=.94-seat, z=-.37;
    if(detail==="wishbone"||detail==="curved"||detail==="tub"||detail==="oval"||detail==="fan"){
      const spread=detail==="fan"?.48:detail==="tub"?.47:.44;
      let a:[number,number,number]|undefined;
      for(let i=0;i<=12;i++){
        const t=i*Math.PI/12;
        const b:[number,number,number]=[Math.cos(t)*spread,seat+back*(.48+.57*Math.sin(t)),z+.08*Math.cos(t)**4];
        if(a)p.rod("Bent back frame",a,b,detail==="tub"?.09:.058,"wood");
        a=b;
      }
      if(detail==="oval")p.ball("Oval upholstered back",0,seat+back*.56,z,.69,back*.95,.10,fabric);
      else for(const x of (detail==="wishbone"?[-.21,.21]:[-.38,-.25,-.125,0,.125,.25,.38]))
        p.rod("Back spokes",[x*(detail==="fan"?.54:.79),seat,z],[x,seat+back*(.63+.39*(1-Math.abs(x)*2)),z-.014],.025,"wood");
      if(detail==="tub"||detail==="wishbone")for(const x of ends)p.rod("Arms",[x*.43,seat+back*.38,.27],[x*.44,seat+back*.61,z],.063,"wood");
    }else if(detail==="sling"||detail==="shell"||detail==="butterfly"||detail==="channels"){
      if(detail==="butterfly")for(const x of ends)p.rod("Diagonal sling frame",[x*.36,.07,.36],[-x*.46,.96,z],.055,"metal");
      if(detail==="channels")for(const x of [-.31,-.10,.10,.31])p.round("Padded channels",x,seat+back*.47,z,.236,back*1.06,.23,fabric,-.25);
      else p.round("Reclining back",0,seat+back*.43,z,detail==="butterfly"?.95:.7,back*1.11,.106,fabric,-.25);
    }else{
      for(const x of ends)p.rod("Back uprights",[x*.41,seat,z],[x*.43,.97,z-.062],.056,"wood");
      if(detail==="spindle"||detail==="weave"||detail==="rush"){
        for(let i=-3;i<=3;i++)p.rod("Back spindles",[i*.105,seat,z],[i*.115,.94,z-.06],detail==="weave"?.048:.028,"wood");
        p.round("Top rail",0,.952,z-.059,.92,.058,.061,"wood");
        if(detail==="weave")for(let i=1;i<8;i++)p.rod("Cane cross weave",[-.36,seat+back*i/9,z+.025],[.36,seat+back*i/9,z-.02],.012,"secondary");
      }else for(let i=0;i<(detail==="slats"?4:2);i++){
        const y=seat+back*(.29+i*(detail==="slats"?.21:.58));
        p.round("Back boards",0,y,z,.84,back*(detail==="slats"?.135:.44),.06,natural);
        if(detail==="carved")for(const x of [-.22,0,.22])p.ball("Carved relief",x,y,z+.035,.16,.10,.028,"accent");
      }
    }
    return;
  }
  if(type==="table"||type==="stool"||type==="bed"){
    const y=type==="table"?top:type==="stool"?.91:seat;
    legs(y-.055);
    if(detail==="crescent"){
      for(let i=-5;i<=5;i++)p.round("Curved seat",i*.083,y+(i/5)**2*.07,0,.094,.095,.94,"wood",0,0,i*.025);
    }else if(detail==="basket"){
      p.shape("flared","Woven body",0,.45,0,.92,.87,.91,"secondary");
      for(let i=1;i<11;i++)p.ring("Coiled bands",0,i*.076,0,.61+i*.029,.028,.61+i*.029,"wood");
      p.ball("Lid finial",0,.934,0,.12,.15,.12,"wood");
    }else if(detail==="gateleg"){
      useSurface(y,.61,.92,.088);
      for(const x of ends)p.round("Hinged leaves at full extension",x*.38,y,0,.25,.082,.87,"wood");
      p.round("Swing frame",0,.33,0,.083,.60,.75,"wood");
    }else{
      const cushioned=type==="bed"&&detail!=="rush"||detail==="painted"||detail==="sling";
      useSurface(y,.98,.94,type==="bed"?.19:.11,cushioned?fabric:"wood");
      if(detail==="tray")p.ring("Raised lip",0,y+.038,0,.99,.026,.96,base==="folding"?"copper":"wood");
      if(type==="bed"&&detail!=="rush")p.round("Bolster",-.37,.91,0,.20,.17,.81,"soft");
    }
    return;
  }
  if(type==="screen"){
    for(const x of [-.32,0,.32]){
      const side=x===0?0:Math.sign(x)*.25;
      p.round("Panel frame",x,.51,0,.295,.97,.043,"wood",0,side);
      p.box("Panel infill",x,.51,.003,.269,.92,.027,p.asset.country==="Japan"?"soft":"secondary",0,side);
      for(const w of [-.08,0,.08])p.box("Vertical lattice",x+w,.51,.03,.012,.92,.032,"wood",0,side);
      for(let i=1;i<9;i++)p.box("Cross lattice",x,i/10+.01,.032,.28,.012,.031,"wood",0,side);
    }
    return;
  }
  if(type==="stand"){
    legs(.20);
    p.cylinder("Main stem",0,.51,0,.085,.92,.08,"wood");
    for(let i=0;i<6;i++){const a=i*Math.PI/3,x=Math.sin(a),z=Math.cos(a);
      p.rod("Outer hook",[x*.06,.72,z*.06],[x*.46,.90,z*.46],.042,"wood");
      p.rod("Returned hook",[x*.46,.90,z*.46],[x*.36,.97,z*.36],.042,"wood");}
    return;
  }
  const low=type==="chest"?.12:.20;
  legs(low);
  if(detail==="stairs"){
    for(let i=0;i<3;i++)p.box("Stepped case",(i-1)*.32,(.57+i*.20+low)/2,0,.32,.57+i*.20-low,.94,"wood");
    for(let i=0;i<3;i++)for(let j=0;j<i+2;j++){
      const y=.26+j*.20;
      p.round("Drawer fronts",(i-1)*.32,y,.47,.29,.18,.05,"secondary");
      p.ring("Iron pulls",(i-1)*.32,y,.507,.06,.03,.08,"metal",Math.PI/2);
    }
    return;
  }
  if(detail==="arch") {
    p.round("Arched bonnet",0,.92,0,.94,.17,.94,"wood");
    p.round("Central arch",0,.956,0,.63,.12,.95,"wood");
  }else if(type==="chest")p.round("Chest lid",0,.934,0,1,.13,.96,natural);
  p.round("Case",0,(1+low)/2-.035,0,.94,1-low-.07,.93,"wood");
  const rows=type==="cabinet"&&p.asset.size[1]>1.25?2:type==="chest"&&detail==="curved"?3:1;
  for(const x of ends)for(let i=0;i<rows;i++){
    const y=low+(1-low-.12)*(i+.5)/rows;
    p.round("Front panels",x*.227,y,.468,.424,(1-low-.12)/rows*.94,detail==="curved"?.13:.051,natural);
    if(detail==="weave"||detail==="slats")for(let r=0;r<8;r++)p.round("Inset slats",x*.227,y+(r-3.5)*.058,.50,.364,.035,.02,"secondary");
    if(detail==="carved"||detail==="painted")for(let r=0;r<3;r++)p.ball("Decorative insets",x*.227+(r-1)*.094,y,.507,.072,.19,.031,"accent");
    p.ring("Pulls",x*(type==="chest"?.23:.089),y,.527,.066,.038,.067,"copper",Math.PI/2);
  }
}
