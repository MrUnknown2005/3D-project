import { catalog } from "./catalog";
import { chooseFlooring, entity, floorForRoom, makeOpening, newProject, objectEntity, polygonEntity, wallBetween, type Entity, type Point, type Vec3 } from "./model";

const models = new Map(catalog.map(asset => [asset.id, asset]));

export function sampleProject() {
  const project = newProject("Courtyard House");
  project.plot = { width: 15, depth: 11, finish: { color: "#b5baa2", texture: "concrete", roughness: .93 } };
  const room = (name: string, points: Point[], flooring: string) => {
    const region = polygonEntity(points, "room", name);
    const floor = floorForRoom(region, chooseFlooring(flooring));
    project.entities.push(region, floor);
  };
  room("Living and dining", [[-5.1,-3.55],[1.25,-3.55],[1.25,3.35],[-5.1,3.35]], "Hardwood");
  room("Kitchen", [[1.25,-3.55],[5.2,-3.55],[5.2,.75],[1.25,.75]], "Terrazzo");
  room("Bath", [[1.25,.75],[3.78,.75],[3.78,3.35],[1.25,3.35]], "Ceramic tile");
  room("Entry terrace", [[3.78,.75],[5.2,.75],[5.2,3.35],[3.78,3.35]], "Outdoor paving");
  const deck = polygonEntity([[-5.48,3.35],[5.57,3.35],[5.57,4.15],[-5.48,4.15]], "floor", "Front porch", .13, -.013);
  deck.finishes.Top = chooseFlooring("Concrete");
  project.entities.push(deck);
  const wall = (name: string, a: Point, b: Point, height: number, color?: string) => {
    const item = wallBetween(a,b,height,.17,name)!;
    if (color) item.finishes["Face A"] = { color };
    project.entities.push(item);
    return item;
  };
  const rear = wall("Garden wall", [-5.1,-3.55],[1.25,-3.55],2.67,"#f0e5d2");
  const flank = wall("West wall", [-5.1,3.3],[-5.1,-3.55],2.67,"#a9ad91");
  const kitchen = wall("Kitchen wall", [1.25,-3.55],[5.2,-3.55],2.67,"#d9d1b8");
  const bath = wall("Bathroom divider", [1.25,.75],[3.78,.75],1.62,"#82928a");
  wall("Bathroom return", [1.25,2.38],[1.25,.75],1.62,"#e5dbca");
  wall("Porch parapet", [5.2,3.35],[5.2,1.2],.39,"#c3bd9c");
  const windows = [[rear,-.55,2.55,1.23], [flank,.65,1.55,1.14], [kitchen,.32,1.4,.94]] as const;
  for (const [host, offset, width, height] of windows) {
    const pane = makeOpening(host, "Window", offset);
    pane.size[0] = width; pane.size[1] = height;
    pane.position[1] = host === kitchen ? 1.18 : .78;
    project.entities.push(pane);
  }
  const opening = makeOpening(bath, "Passage", -.68);
  opening.size[1] = 1.48;
  opening.size[0] = .72;
  project.entities.push(opening);
  const place = (id: string, point: Vec3, yaw = 0, color?: string) => {
    const asset = models.get(id);
    if (!asset) return;
    const item = objectEntity(asset, point, yaw);
    if (color) item.finishes.Overall = { color };
    project.entities.push(item);
    return item;
  };
  const resize = (item: Entity | undefined, size: Vec3) => { if (item) item.size = size; };
  resize(place("textured-round-rug", [-2.42,.077,.19],0,"#c9a999"), [3.55,.037,3.1]);
  place("modular-sectional-sofa", [-2.58,.075,-2.12],0,"#b4a78d");
  place("oval-coffee-table", [-2.47,.115,.1],-.13);
  place("low-lounge-chair", [-4.14,.078,1.18],.72,"#a96d52");
  place("round-ottoman", [-3.58,.118,.66],0,"#af8c69");
  place("slatted-tv-stand", [-2.29,.07,2.54],Math.PI);
  place("ultra-slim-smart-tv", [-2.29,.57,2.57],Math.PI);
  place("tall-indoor-olive-tree", [-4.57,.075,-2.83]);
  resize(place("tall-indoor-olive-tree", [4.65,.075,2.76]), [.58,1.5,.59]);
  place("round-pedestal-dining-table", [.08,.075,1.56]);
  for (const [x,z,yaw] of [[-.85,1.56,Math.PI/2],[.94,1.56,-Math.PI/2],[.08,2.42,Math.PI],[.08,.72,0]]) {
    place("molded-dining-chair", [x,.075,z],yaw,"#7b8d73");
  }
  for (const x of [1.75,2.58,3.41,4.24]) resize(place("lower-kitchen-cabinet", [x,.071,-3.06],0,"#a5ab90"), [.83,.9,.67]);
  place("induction-cooktop", [2.57,.97,-3.05]);
  place("waterfall-kitchen-island", [3.48,.071,-1.22]);
  place("anderson-opal-desk-lamp", [2.32,.971,-3.06]);
  place("wall-hung-toilet", [3.24,.08,1.36],0);
  place("oval-vessel-basin", [3.31,.82,2.52],Math.PI);
  resize(place("lower-kitchen-cabinet", [3.3,.073,2.52],Math.PI,"#b7a287"), [.68,.75,.49]);
  place("freestanding-bathtub", [1.93,.073,2.21],Math.PI/2);
  const step = entity("floor", "Entry step", [0,-.055,4.22],[3.4,.125,.29]);
  step.finishes.Top = chooseFlooring("Concrete");
  project.entities.push(step);
  return project;
}

