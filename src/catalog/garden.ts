import type { Parts } from "./parts";
import type { AssetSize, CatalogAsset } from "./types";

type Entry = [name: string, form: string, size: AssetSize, palette?: number];
const collections: [string, string, Entry[]][] = [
  ["Living room", "interior", [
    ["Split-back lounge chair","lounge",[.82,.78,.81]], ["Cantilever reading chair","cantilever",[.62,.79,.69]], ["Tub swivel chair","tub",[.77,.75,.77]],
    ["Floating media credenza","media",[1.95,.42,.43]], ["Low tambour credenza","tambour",[1.58,.65,.44]], ["Open ladder bookcase","ladder",[.81,1.87,.34]],
    ["Offset shelving tower","tower",[.68,1.72,.36]], ["Sculptural plinth table","plinth",[.88,.37,.78]], ["Nest of pebble tables","nest",[1.05,.47,.62]],
    ["Cantilever laptop table","laptop",[.41,.62,.51]],
  ]],
  ["Dining & workspace", "interior", [
    ["Trestle work table","trestle",[1.64,.76,.72]], ["Double-pedestal dining table","pedestal",[2.12,.75,1.02]], ["Fluted bistro table","bistro",[.76,.74,.76]],
    ["Wall-lean console","console",[1.2,.81,.29]], ["Roll-top writing desk","rolltop",[1.18,1.12,.58]], ["Lift-top standing desk","standing",[1.42,1.1,.72]],
    ["Wishbone dining chair","wishbone",[.57,.83,.57]], ["Spindle counter stool","spindle",[.46,.91,.49]], ["Bucket desk chair","bucket",[.67,.99,.67]],
    ["Three-tier bar cart","cart",[.71,.88,.42]],
  ]],
  ["Bedroom & entry", "interior", [
    ["Platform bed with ledges","platform",[2.24,.76,2.28]], ["Wingback platform bed","wingbed",[1.85,1.22,2.16]], ["Cane-front nightstand","nightstand",[.48,.55,.43]],
    ["Floating bedside shelf","bedside",[.58,.34,.34]], ["Tallboy dresser","tallboy",[.76,1.29,.48]], ["Open garment rail","garment",[1.12,1.56,.48]],
    ["Two-tone wardrobe","wardrobe",[1.3,2.02,.6]], ["Shoe bench with cubbies","shoe",[1.08,.51,.37]],
    ["Quilted storage ottoman","quilt",[.93,.47,.55]],
  ]],
  ["Outdoor seating & dining", "yard", [
    ["Slatted garden bench","bench",[1.55,.86,.58]], ["Concrete ribbon bench","ribbon",[1.72,.46,.46]], ["Curved park bench","arcbench",[1.83,.76,.63]],
    ["Low rope lounge chair","rope",[.78,.73,.88]], ["Teak sun lounger","lounger",[.72,.79,1.97]], ["Poolside daybed with canopy","daybed",[1.54,1.82,2.02]],
    ["Canvas deck chair","deckchair",[.64,.91,.86]], ["Patio dining set","patio",[2.6,.89,2.23]], ["Round café dining set","cafe",[1.71,.81,1.75]],
    ["Picnic table with benches","picnic",[1.82,.75,1.48]], ["Garden swing seat","swing",[1.62,1.97,1.15]], ["Outdoor sectional with chaise","sectional",[2.61,.79,1.84]],
  ]],
  ["Outdoor structures & lights", "yard", [
    ["Slatted timber pergola","pergola",[3.8,2.65,3.17]], ["Cantilever shade canopy","canopy",[3.45,2.62,2.91]], ["Retractable shade pavilion","pavilion",[3.4,2.53,3.08]],
    ["Horizontal privacy fence","fence",[2.06,1.71,.17]], ["Open picket garden fence","picket",[1.91,1.05,.19]], ["Steel mesh trellis","trellis",[1.18,1.89,.22]],
    ["Walk-through garden arbor","arbor",[1.49,2.31,.86]], ["Raised outdoor workbench","workbench",[1.56,.98,.62]], ["Round fire bowl","fire",[.91,.47,.91]],
    ["Low solar path light","path",[.16,.52,.16]], ["Hooded bollard path light","bollard",[.16,.73,.16]], ["Garden globe light","globe",[.32,.59,.32]],
    ["Adjustable landscape spotlight","spot",[.18,.26,.24]], ["Outdoor wall lantern","lantern",[.23,.37,.25]], ["Patio column lantern","column",[.33,1.11,.33]],
  ]],
  ["Trees & palms", "plant", [
    ["English oak shade tree","oak",[4.6,5.8,4.2]], ["Red maple shade tree","maple",[3.6,4.8,3.6],2], ["Silver birch","birch",[2.3,5.5,2.3]],
    ["Quaking aspen","aspen",[2.5,5.2,2.2]], ["Weeping willow","willow",[5.1,4.5,4.6]], ["Olive tree","olive",[2.58,3.13,2.33]],
    ["Norway spruce","spruce",[2.65,6.4,2.55]], ["Italian cypress","cypress",[.9,5.3,.9]], ["Scots pine","pine",[3.8,5.8,3.57]],
    ["Blue cedar","cedar",[3.3,4.83,3.4],3], ["Date palm","date",[3.35,5.9,3.35]], ["Fan palm","fan",[2.76,4.7,2.76]],
    ["Coconut palm","coconut",[4.2,7.1,4.2]], ["Japanese flowering cherry","cherry",[3.7,3.9,3.57],2], ["Pink magnolia tree","magnolia",[3.1,3.2,3],5],
  ]],
  ["Hedges, flowers & grasses", "plant", [
    ["Clipped boxwood hedge","boxwood",[1.55,.84,.68]], ["Columnar yew pair","yew",[1.23,1.68,.65]], ["Layered privet hedge","privet",[1.68,1.34,.85]],
    ["Hydrangea mound","hydrangea",[.91,.78,.88],3], ["Lavender drift","lavender",[.86,.56,.67],3], ["Coneflower clump","coneflower",[.61,.76,.54],2],
    ["Tulip cluster","tulip",[.59,.52,.56],2], ["White daisy meadow clump","daisy",[.65,.53,.55],5], ["Upright ornamental grass","grass",[.63,.95,.63]],
    ["Sword fern","fern",[.88,.49,.83]], ["Agave rosette","agave",[.95,.61,.95]],
  ]],
  ["Planters & water features", "yard", [
    ["Tapered ceramic planter","pot",[.52,.61,.52]], ["Long corten planter","trough",[1.25,.48,.41],2], ["Terraced herb planter","herb",[.96,.82,.59]],
    ["Shallow bowl planter","bowl",[.72,.34,.72]], ["Raised timber garden bed","bed",[1.96,.52,1.12]], ["Stacked-disc fountain","discs",[1.02,.93,1.02]],
    ["Reflecting basin fountain","basin",[1.42,.55,1.08]], ["Wall spillway fountain","spillway",[1.13,1.31,.67]],
  ]],
];

export const gardenCatalog: CatalogAsset[] = collections.flatMap(([category, recipe, entries]) => entries.map(([name, form, size, palette], index) => ({
  id: "studio-" + form, name, category, recipe, form, size, palette: palette ?? index % 6,
  mount: form === "lantern" ? "wall" : "floor", era: "Modern", region: "International",
  style: recipe === "plant" ? "Garden planting" : "Contemporary",
  tags: recipe === "interior" ? [form, "indoor"] : [form, "garden", "outdoor", ...(recipe === "plant" && size[1] > 2 ? ["tree"] : [])],
  fixture: ["path", "bollard", "globe", "spot", "lantern", "column"].includes(form) ? "outdoor" : undefined,
})));

const sides = [-1, 1];
const circle = Math.PI * 2;

export function plant(p: Parts, form: string) {
  const foliage = (x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0) =>
    p.ball("Foliage", x, y, z, w, h, d, form === "maple" || form === "cedar" ? "accent" : "leaf", 0, 0, tilt);
  if (["date","fan","coconut"].includes(form)) {
    const lean = form === "coconut" ? .33 : .04;
    p.rod("Trunk", [-lean, 0, 0], [0, .76, 0], .09, "wood");
    p.rod("Trunk", [0, .76, 0], [lean * .28, .86, 0], .063, "wood");
    for (let i = 0; i < (form === "fan" ? 10 : 8); i++) {
      const a = i * circle / 8;
      const reach = form === "fan" ? .46 : .62;
      p.ball("Fronds", Math.sin(a) * reach / 2 + lean * .28, .84 - i % 2 * .068, Math.cos(a) * reach / 2,
        form === "fan" ? .28 : .14, .065, reach, "leaf", .22 + i % 3 * .18, a);
    }
    return;
  }
  if (["spruce","cypress","pine","cedar","yew"].includes(form)) {
    if (form === "cypress" || form === "yew") {
      for (const x of form === "cypress" ? [0] : [-.28, .28]) {
        p.cylinder("Trunk", x, .38, 0, .1, .76, .1, "wood");
        foliage(x, .56, 0, .28, .88 - Math.max(0,x) * .55, .29, .04);
      }
      return;
    }
    p.cylinder("Trunk", 0, .4, 0, .08, .8, .08, "wood");
    for (let i = 0; i < 5; i++) {
      const spread = .86 - i * .15;
      const y = .32 + i * .128;
      if (form === "spruce") p.shape("cone", "Needles", 0, y, 0, spread, .42, spread, "leaf");
      else foliage(Math.sin(i * 2) * (form === "pine" ? .23 : .11), y, Math.cos(i * 3) * .11,
        spread, form === "pine" ? .19 : .13, spread * .85);
    }
    return;
  }
  if (["oak","maple","birch","aspen","willow","olive","cherry","magnolia"].includes(form)) {
    const slim = ["birch", "aspen"].includes(form);
    const weeping = form === "willow";
    p.rod("Trunk", [0,0,0], [.025,.75,0], slim ? .045 : .086, slim ? "white" : "wood");
    for (let i = 0; i < 7; i++) {
      const a = i * 2.39996, r = (slim ? .19 : .32) * (1 - i * .059);
      const x = r * Math.cos(a), z = r * Math.sin(a), y = .57 + .049 * i;
      p.rod("Branches", [0,.35 + i * .04,0], [x,y,z], .029, slim ? "white" : "wood");
      foliage(x, y, z, slim ? .38 : .54, weeping ? .56 : form === "olive" ? .28 : .36, .48, -x);
      if (form === "cherry" || form === "magnolia") {
        p.ball("Blossoms", x + .09, y + .09, z + .05, .36, .25, .32, "secondary");
        p.ball("Blossoms", x - .10, y + .09, z - .10, .24, .17, .22, form === "magnolia" ? "soft" : "main");
      }
    }
    return;
  }
  if (["boxwood","privet","hydrangea"].includes(form)) {
    for (let i = 0; i < 7; i++) {
      const x = (i / 6 - .5) * .83;
      const y = form === "privet" ? .53 + .1 * Math.sin(i * 2) : .42;
      if (form === "boxwood") p.round("Clipped foliage", x, y, 0, .27, .68, .67, "leaf");
      else foliage(x, y, Math.sin(i) * .13, .36, .63, .63);
      if (form === "hydrangea") p.ball("Flower heads", x, y + .3, Math.sin(i * 2) * .26, .24, .24, .27, "main");
    }
    return;
  }
  const grasses = ["grass","fern","agave"].includes(form);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.39996, r = .14 + i % 5 * .063, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const y = .29 + (i * 7 % 11) * .041;
    if (grasses) {
      const width = form === "agave" ? .13 : form === "fern" ? .094 : .042;
      p.ball("Leaves", x * .62, y / 2, z * .62, width, y * 1.4, width * .72,
        i % 4 === 1 ? "accent" : "leaf", Math.sin(a) * .53, a, -Math.cos(a) * .53);
    } else {
      p.rod("Stems", [x * .2,0,z * .2], [x,y,z], .019, "leaf");
      foliage(x * .7 + .04, y * .38, z * .7, .13, .047, .08, -.45);
      p.ball("Petals", x, y, z, form === "tulip" ? .11 : .16, form === "tulip" ? .16 : .072, .13, form === "daisy" ? "soft" : "main");
      if (form !== "tulip") p.ball("Flower centers", x, y + .032, z, .057, .049, .057, "accent");
    }
  }
}

function posts(p: Parts, y: number, depth = .35, name = "Legs") {
  for (const x of sides) for (const z of sides) p.box(name, x * .43, y / 2, z * depth, .055, y, .055, "frame");
}

export function interior(p: Parts, form: string) {
  if (["lounge","cantilever","tub","wishbone","spindle","bucket"].includes(form)) {
    const seat = form === "spindle" ? .64 : .43;
    if (form === "cantilever") {
      for (const x of sides) {
        p.rod("Tubular frame",[x*.41,.03,-.43],[x*.41,.03,.42],.06,"metal");
        p.rod("Tubular frame",[x*.41,.03,.42],[x*.41,seat,.34],.06,"metal");
      }
    } else if (form === "tub" || form === "bucket") {
      p.cylinder("Swivel base",0,.048,0,.67,.096,.67,"frame");
      p.cylinder("Swivel stem",0,.22,0,.11,.4,.11,"metal");
      if (form === "bucket") for (let i = 0; i < 5; i++) {
        const a = i * circle / 5;
        p.rod("Wheel spokes",[0,.11,0],[.54*Math.sin(a),.07,.54*Math.cos(a)],.044,"frame");
        p.ball("Casters",.54*Math.sin(a),.04,.54*Math.cos(a),.1,.08,.1,"frame");
      }
    } else posts(p,seat - .03);
    p.round("Seat",0,seat,0,.96,.16,.86,form === "wishbone" ? "wood" : "main");
    p.round("Back",0,(seat+1)/2,-.4,.91,1-seat,.16,form === "wishbone" ? "wood" : "secondary",-.14);
    if (["lounge","tub","wishbone","bucket"].includes(form)) for (const x of sides) p.round("Armrests",x*.44,seat+.20,-.086,.13,.12,.66,"main");
    if (form === "spindle") for (const x of sides) p.rod("Footrest",[x*.42,.27,-.33],[x*.42,.27,.34],.04,"wood");
    return;
  }
  if (["trestle","pedestal","bistro","plinth","nest","laptop","console","standing","rolltop","cart"].includes(form)) {
    const round = ["plinth","nest","bistro"].includes(form);
    const top = form === "cart" ? .88 : form === "rolltop" ? .65 : .95;
    p.shape(round ? "cylinder" : "round","Worktop",0,top,0,1,.10,1,"wood");
    if (["plinth","pedestal","bistro","nest"].includes(form)) {
      for (const x of form === "pedestal" ? [-.25,.25] : [0]) p.cylinder("Pedestal",x,top*.46,0,.37,top*.92,.57,"main");
      if (form === "nest") {
        p.cylinder("Lower tabletop",.52,.63,.24,.65,.08,.65,"secondary");
        p.cylinder("Lower pedestal",.52,.29,.24,.25,.58,.25,"frame");
      }
      if (form === "bistro") for (let i=0;i<14;i++) p.cylinder("Fluting",.2*Math.sin(i*circle/14),.44,.27*Math.cos(i*circle/14),.045,.86,.045,"main");
    } else if (form === "laptop" || form === "standing") {
      for (const x of form === "standing" ? [-.37,.37] : [0]) {
        p.box("Foot",x,.045,0,.16,.09,.88,"frame");
        p.box("Upright",x,.49,-.34,.12,.94,.12,"frame");
      }
    } else {
      posts(p,top,.39);
      if (form === "trestle") for (const x of sides) p.rod("Braces",[0,.25,0],[x*.43,.75,0],.085,"wood");
      if (form === "rolltop") {
        p.round("Tambour cover",0,.86,-.32,1,.43,.37,"main");
        p.box("Rear organizer",0,.78,-.12,.91,.14,.21,"wood");
      }
      if (form === "cart") {
        for (const y of [.22,.54]) p.round("Shelves",0,y,0,1,.078,1,"main");
        for (const x of sides) for (const z of sides) p.ball("Wheels",x*.43,.059,z*.39,.105,.118,.14,"frame");
      }
    }
    return;
  }
  if (form === "platform" || form === "wingbed") {
    p.round("Platform",0,.25,0,.88,.22,1,"wood");
    p.round("Mattress",0,.44,.09,.78,.21,.82,"white");
    p.round("Bedspread",0,.553,.27,.79,.055,.45,"main");
    p.round("Headboard",0,.61,-.43,.89,.78,.13,"secondary");
    for (const x of sides) {
      p.round("Pillows",x*.193,.577,-.219,.32,.10,.23,"soft");
      p.round(form === "platform" ? "Bedside ledges" : "Upholstered wings",x*.47,form === "platform" ? .36 : .65,-.36,.14,form === "platform" ? .085 : .7,.24,"main");
    }
    return;
  }
  if (form === "garment") {
    posts(p,.95,.31);
    p.rod("Rail",[-.45,.92,0],[.45,.92,0],.045,"metal");
    p.box("Shoe shelf",0,.18,0,1,.063,.82,"wood");
    return;
  }
  const open = ["ladder","tower","shoe","bedside"].includes(form);
  const levels = ["tallboy","tower","ladder"].includes(form) ? 5 : ["media","shoe","nightstand","wardrobe"].includes(form) ? 2 : 3;
  const base = form === "media" || form === "bedside" ? .06 : .16;
  if (base > .1) posts(p,base);
  p.round("Case",0,.94,0,1,.085,.97,"wood");
  p.box("Bottom",0,base,0,1,.065,.97,"wood");
  for (const x of sides) p.box("Sides",x*.47,(base+.94)/2,0,.06,.94-base,.94,"wood");
  for (let i=0; i<levels; i++) {
    const h=(.87-base)/levels, y=base+(i+.5)*h;
    if (open) {
      p.box("Shelves",form === "tower" && i%2 ? .063 : 0,y-.43*h,0,.94,.045,.93,"main");
      if (form !== "ladder") p.box("Dividers",i%2 ? -.24 : .15,y,0,.05,h,.93,"secondary");
    } else {
      p.round("Fronts",0,y,.47,.92,h-.026,.075,i%2 ? "secondary" : "main");
      if (form === "tambour" || form === "nightstand" || form === "quilt") {
        for (let k=0;k<13;k++) p.round(form === "quilt" ? "Tufting" : "Fluting",(k-6)*.065,y,.514,.026,h*.8,.019,"secondary");
      }
      if (form !== "quilt") p.box("Pulls",0,y,.525,.22,.025,.033,"metal");
    }
  }
  if (form === "quilt" || form === "shoe") p.round("Seat cushion",0,1,0,1,.15,.96,"main");
}

export function yard(p: Parts, form: string) {
  if (p.asset.fixture) {
    const wall = form === "lantern";
    const y = form === "spot" ? .47 : .9;
    if (wall) {
      p.box("Wall plate",0,.5,-.3,.54,.9,.13,"frame");
      p.box("Bracket",0,.68,-.06,.14,.14,.47,"metal");
    } else {
      p.cylinder("Base",0,.066,0,.7,.13,.7,"frame");
      p.cylinder("Post",0,y*.5,0,form === "bollard" ? .51 : .22,y,.29,"frame");
    }
    if (form === "globe") p.ball("Globe",0,y,0,.73,.46,.73,"light");
    else if (form === "spot") {
      p.cylinder("Spot housing",0,y,0,.7,.5,.7,"frame",Math.PI/3);
      p.cylinder("Lens",0,y+.14,.23,.53,.07,.53,"light",Math.PI/3);
    } else {
      p.shape(form === "path" ? "cylinder" : "round","Lens",0,y,.06,.53,.22,.53,"light");
      p.shape(form === "path" ? "cylinder" : "box","Cap",0,y+.13,.06,.71,.08,.71,"frame");
    }
    return;
  }
  if (["pergola","canopy","pavilion","fence","picket","trellis","arbor","swing"].includes(form)) {
    const fenced = ["fence","picket","trellis"].includes(form);
    const narrow = fenced || form === "canopy";
    const tone = form === "trellis" || form === "canopy" ? "frame" : "wood";
    for (const x of sides) for (const z of narrow ? [-1] : sides) {
      p.box("Posts",x*.45,.49,z*.41,.075,.98,.085,tone);
      if (form === "canopy" || form === "swing") p.rod("Braces",[x*.45,.46,z*.41],[x*.25,.9,0],.045,tone);
    }
    if (fenced) {
      for (const y of [.22,.78]) p.box("Rails",0,y,-.27,1,.07,.15,tone);
      for (let i=0;i<11;i++) {
        if (form === "fence") p.box("Horizontal slats",0,.1+i*.073,0,.91,.057,.095,"wood");
        else p.box(form === "trellis" ? "Lattice" : "Pickets",-.43+i*.086,.49,0,.035,.84,.06,tone,0,0,form === "trellis" ? .20 : 0);
        if (form === "trellis") p.box("Lattice",0,.11+i*.07,.025,.92,.025,.04,tone);
      }
    } else {
      for (const z of sides) p.box("Beams",0,.93,z*.4,1,.084,.092,tone);
      if (form === "pavilion" || form === "canopy") p.round("Fabric shade",0,.98,.029,.98,.051,.96,"soft",form === "canopy" ? .07 : 0);
      else for (let i=0;i<10;i++) p.box("Roof slats",-.45+i*.1,.984,0,.043,.053,1,tone);
      if (form === "swing") {
        for (const x of sides) p.rod("Hangers",[x*.31,.9,0],[x*.31,.38,0],.021,"metal");
        p.round("Swing seat",0,.36,0,.72,.095,.42,"main");
        p.round("Backrest",0,.49,-.19,.72,.22,.065,"wood");
      }
    }
    return;
  }
  if (["pot","trough","herb","bowl","bed","discs","basin","spillway","fire"].includes(form)) {
    const round = ["pot","bowl","discs","fire"].includes(form);
    const body = form === "spillway" ? .29 : form === "discs" ? .33 : .78;
    const water = ["discs","basin","spillway"].includes(form);
    const color = ["trough","bed","herb"].includes(form) ? "wood" : "main";
    for (const [y,z] of form === "herb" ? [[.28,.25],[.6,0],[.91,-.25]] : [[body,0]]) {
      p.shape(round ? "flared" : "round",water ? "Basin" : "Container",0,y/2,z,.95,y,form === "herb" ? .34 : .95,color);
      p.shape(round ? "cylinder" : "round",water ? "Water" : form === "fire" ? "Fire bed" : "Soil",0,y+.005,z,.85,.025,form === "herb" ? .28 : .85,water ? "water" : "wood");
      if (round) p.ring("Rim",0,y,0,.96,.065,.96,color);
    }
    if (form === "discs") {
      for (let i=0;i<3;i++) p.cylinder("Cascade bowls",0,.51+i*.22,0,.63-i*.16,.087,.63-i*.16,"secondary");
      p.cylinder("Water jet",0,.72,0,.021,.54,.021,"water");
    }
    if (form === "spillway") {
      p.box("Backplate",0,.52,-.37,1,1,.16,"secondary");
      p.box("Spill lip",0,.83,-.21,.54,.075,.23,"metal");
      p.box("Water curtain",0,.54,-.108,.46,.56,.038,"water");
    }
    if (form === "basin") for (const x of sides) p.cylinder("Water jets",x*.23,.69,0,.035,.31,.035,"water");
    return;
  }
  if (["patio","cafe","picnic","workbench"].includes(form)) {
    const cafe = form === "cafe";
    p.shape(cafe ? "cylinder" : "round","Tabletop",0,.94,0,.64,.1,.56,"wood");
    for (const x of sides) for (const z of sides) p.box("Table legs",x*.25,.46,z*.18,.045,.91,.045,"frame");
    if (form === "workbench") p.box("Tool shelf",0,.34,0,.63,.065,.52,"main");
    else if (form === "picnic") for (const z of sides) {
      p.box("Bench seats",0,.5,z*.41,.93,.076,.22,"wood");
      for (const x of sides) p.rod("Bench support",[x*.28,0,0],[x*.36,.47,z*.43],.058,"wood");
    } else for (let i=0;i<(cafe ? 2 : 6);i++) {
      const angle = i*circle/(cafe ? 2 : 6);
      const x=.43*Math.sin(angle), z=.43*Math.cos(angle);
      p.round("Chair seats",x,.52,z,.19,.07,.21,"main",0,angle);
      p.round("Chair backs",x*1.22,.68,z*1.22,.19,.3,.045,"secondary",0,angle);
      p.box("Chair supports",x,.255,z,.074,.51,.12,"frame",0,angle);
    }
    return;
  }
  const long = ["lounger","daybed","sectional"].includes(form);
  const bench = ["bench","ribbon","arcbench"].includes(form);
  const seat = form === "daybed" ? .30 : .46;
  posts(p,seat,.38);
  if (form === "ribbon") p.round("Concrete seat",0,.52,0,1,.18,.76,"secondary");
  else for (let i=0;i<(long ? 12 : 6);i++) {
    const count=long ? 12 : 6, z=(i/(count-1)-.5)*.89;
    p.round("Seat slats",0,seat,z,1,.075,.74/count,bench ? "wood" : "main");
  }
  if (form !== "ribbon") {
    p.round("Backrest",0,seat+.24,long ? -.35 : -.40,.96,.43,.10,bench ? "wood" : "secondary",form === "lounger" ? -.68 : -.16);
    if (form === "arcbench") for (const x of sides) p.round("Bent back ends",x*.36,.72,-.34,.29,.35,.09,"wood",-.13,x*.45);
    if (form === "rope" || form === "deckchair") {
      for (let i=0;i<9;i++) p.rod("Woven back",[i*.1-.4,seat,-.33],[i*.1-.4,.89,-.45],.025,"soft");
      for (const x of sides) p.rod("Side frames",[x*.46,.03,.36],[x*.46,.91,-.44],.051,"frame");
    }
  }
  if (form === "sectional") {
    p.round("Chaise cushion",.27,seat,.43,.46,.12,.68,"main");
    p.round("Side arm",-.47,seat+.12,-.13,.09,.19,.56,"secondary");
  }
  if (form === "daybed") {
    for (const x of sides) for (const z of sides) p.box("Canopy posts",x*.46,.61,z*.42,.04,1.22,.048,"frame");
    p.round("Canopy",0,1.24,0,1,.055,.96,"soft");
  }
}
