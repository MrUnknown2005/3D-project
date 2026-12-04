import type { Parts } from './parts';

const signs = [-1, 1] as const;
const quarter = Math.PI / 2;

export function screen(p: Parts, form: string) {
  if (['projector', 'console', 'tower', 'printer', 'keyboard'].includes(form)) {
    const z = .425;
    if (form === 'keyboard') {
      p.round('Keyboard plate', -.15, .23, 0, .71, .43, .83, 'frame');
      for (let row = 0; row < 4; row++) for (let col = 0; col < 11; col++) {
        p.round('Keys', -.45 + col * .061, .45, -.27 + row * .155, .048, .075, .12, row === 0 ? 'accent' : 'main');
      }
      p.round('Mouse', .35, .28, .07, .26, .57, .71, 'black');
      p.round('Mouse wheel', .35, .58, .23, .046, .12, .105, 'accent');
      return;
    }
    p.round('Housing', 0, .50, 0, .95, .92, .92, form === 'console' || form === 'printer' || form === 'projector' ? 'white' : 'frame');
    if (form === 'projector') {
      p.ring('Lens bezel', .26, .48, .497, .37, .10, .60, 'black', quarter);
      p.ball('Projection lens', .26, .48, .523, .29, .45, .16, 'water');
    }
    if (form === 'printer') {
      p.round('Paper output slot', 0, .36, .475, .76, .22, .09, 'black');
      p.round('Output tray', 0, .24, .60, .70, .079, .56, 'frame');
      p.box('Paper', -.035, .286, .64, .52, .02, .49, 'white');
    }
    if (form === 'console') for (const s of signs) p.round('Side shells', s * .43, .55, .0, .13, 1.05, .88, 'white', 0, 0, s * .075);
    for (let i = 0; i < 4; i++) p.round('Vent slots', -.25 + i * .07, .52, z + .051, .033, form === 'projector' ? .37 : .60, .035, 'black');
    p.ball('Power light', .31, .82, z + .064, .073, .073, .024, 'water');
    return;
  }
  const screens = form === 'gaming' ? 2 : 1;
  const laptop = form === 'laptop';
  const wall = form === 'wall';
  const crt = form === 'crt';
  if (laptop || form === 'gaming') screen(p, 'keyboard');
  for (let i = 0; i < screens; i++) {
    const x = screens === 2 ? (i - .5) * .49 : 0;
    const base = wall ? .50 : laptop ? .68 : crt ? .52 : .62;
    const w = screens === 2 ? .48 : .98;
    const h = wall ? .99 : laptop ? .65 : crt ? .91 : .76;
    const z = laptop ? -.31 : crt ? 0 : -.09;
    const depth = crt ? .92 : .13;
    p.round('Display housing', x, base, z, w, h, depth, crt ? 'wood' : 'frame', laptop ? -.24 : 0);
    p.round('Display panel', x, base + (crt ? .063 : .007), z + depth * .51, w * .91, h * .85, .033, 'black', laptop ? -.24 : 0);
    p.round('Display reflection', x - .05 * w, base + h * .18, z + depth * .65, w * .56, h * .20, .018, 'water', laptop ? -.24 : 0, 0, -.13);
    if (!laptop && !wall && !crt) {
      p.round('Stand', x, .16, z, w * .13, .32, .11, 'frame');
      p.round('Stand base', x, .04, z + .07, w * .60, .08, .65, 'frame');
    }
  }
  if (crt) for (const x of [-.16, 0, .16]) p.cylinder('Control knobs', x, .10, .5, .083, .067, .088, 'copper', quarter);
}

function speaker(p: Parts, x: number, width: number, height: number, sub: boolean, z = 0) {
  p.round('Speaker cabinet', x, height * .5, z, width, height, .92, 'frame');
  const count = sub ? 1 : height > .85 ? 3 : 2;
  for (let i = 0; i < count; i++) {
    const y = height * (i + 1) / (count + 1);
    const w = width * (i === count - 1 && !sub ? .36 : .66);
    const h = height * (sub ? .58 : .25);
    p.ring('Cone surround', x, y, z + .477, w * 1.12, .08, h * 1.13, 'black', quarter);
    p.ball('Speaker cones', x, y, z + .503, w, h, .077, 'metal');
    p.ball('Dust caps', x, y, z + .552, w * .36, h * .36, .045, 'black');
  }
}

export function audio(p: Parts, form: string) {
  if (['record', 'suitcase', 'gramophone'].includes(form)) {
    const h = form === 'gramophone' ? .29 : .31;
    p.round('Plinth', 0, h * .50, 0, .97, h, .91, form === 'record' ? 'wood' : 'main');
    p.cylinder('Platter', -.09, h + .027, .02, .70, .074, .76, 'metal');
    p.cylinder('Record', -.09, h + .073, .02, .64, .023, .70, 'black');
    p.cylinder('Record label', -.09, h + .091, .02, .20, .017, .22, 'accent');
    p.rod('Tone arm', [.36, h + .09, -.25], [.24, h + .14, .12], .04, 'metal');
    if (form === 'suitcase') p.round('Open suitcase lid', 0, .65, -.44, .98, .71, .09, 'main', -.22);
    if (form === 'gramophone') {
      p.rod('Horn tube', [.36, .34, -.14], [.36, .67, -.21], .055, 'copper');
      p.shape('flared', 'Acoustic horn', .22, .75, .13, .62, .55, .63, 'copper', quarter * .72, 0, -.30);
      p.ring('Horn rim', .19, .81, .37, .63, .058, .63, 'copper', quarter * .72, 0, -.30);
    }
  } else if (['radio', 'cathedral', 'hifi', 'soundbar'].includes(form)) {
    if (form === 'cathedral') p.ball('Arched case', 0, .50, 0, .93, .98, .94, 'wood');
    p.round('Cabinet', 0, form === 'cathedral' ? .35 : .47, 0, 1, form === 'cathedral' ? .68 : .89, .94, form === 'cathedral' ? 'wood' : 'frame');
    p.round('Speaker grille', form === 'radio' ? -.20 : 0, .50, .48, form === 'radio' ? .52 : .87, .65, .075, 'black');
    for (let i = 0; i < 8; i++) p.round('Grille pattern', -.37 + i * .095, .52, .526, .031, form === 'cathedral' ? .56 : .40, .024, form === 'cathedral' ? 'copper' : 'frame');
    if (form !== 'soundbar') {
      p.round('Dial display', .268, .69, .526, .26, .135, .054, form === 'cathedral' ? 'accent' : 'water');
      p.cylinder('Tuning knob', .32, .30, .543, .16, .071, .17, 'metal', quarter);
    }
  } else if (form === 'smart') {
    p.ball('Fabric grille', 0, .47, 0, .98, .93, .98, 'main');
    p.cylinder('Base', 0, .07, 0, .68, .13, .68, 'frame');
    p.ring('Status ring', 0, .802, 0, .51, .035, .51, 'water');
  } else if (form === 'sub') speaker(p, 0, .96, .97, true);
  else for (const s of signs) speaker(p, s * .27, .41, form === 'theater' ? .99 : .80, false);
}

export function smart(p: Parts, form: string) {
  if (form === 'rotary') {
    p.round('Telephone base', 0, .24, 0, .95, .47, .90, 'main');
    p.ring('Rotary dial', 0, .50, .08, .57, .11, .61, 'copper', -.14);
    for (let i = 0; i < 10; i++) p.ball('Dial apertures', .22 * Math.cos(i * .628), .556, .08 + .24 * Math.sin(i * .628), .075, .024, .079, 'black');
    p.round('Handset', 0, .68, -.29, 1, .32, .31, 'main');
    for (const s of signs) p.ball('Receiver caps', s * .375, .59, -.26, .24, .36, .46, 'main');
    return;
  }
  if (form === 'camera') {
    p.cylinder('Base', 0, .08, 0, .94, .16, .94, 'white');
    p.rod('Support', [0, .12, -.082], [0, .56, -.09], .21, 'frame');
    p.ball('Camera shell', 0, .66, 0, .91, .63, .85, 'white');
    p.ball('Camera face', 0, .68, .33, .68, .48, .27, 'black');
    p.ball('Lens', 0, .68, .464, .24, .21, .14, 'water');
    return;
  }
  if (['thermostat', 'plug', 'motion'].includes(form)) p.cylinder('Housing', 0, .50, -.05, 1, .55, .98, 'white', quarter);
  else p.round('Housing', 0, .5, -.08, .99, .98, .77, form === 'doorbell' || form === 'lock' ? 'metal' : 'white');
  if (form === 'thermostat' || form === 'motion') {
    p.cylinder(form === 'motion' ? 'Sensor face' : 'Display ring', 0, .50, .33, .81, .15, .81, form === 'motion' ? 'glass' : 'black', quarter);
    if (form === 'thermostat') p.round('Display', 0, .51, .42, .40, .20, .044, 'water');
  } else if (form === 'switch') p.round('Switch rocker', 0, .5, .401, .67, .67, .21, 'main', -.08);
  else if (form === 'outlet' || form === 'plug') {
    for (const s of signs) p.round('Socket openings', s * .18, .58, .43, .106, .259, .042, 'frame');
    p.ball('Ground opening', 0, .32, .44, .15, .15, .049, 'black');
  } else {
    p.round('Control face', 0, .50, .35, .72, .84, .23, 'black');
    p.ball(form === 'doorbell' ? 'Camera lens' : 'Status light', 0, .73, .49, .32, .23, .11, 'water');
    p.cylinder('Button', 0, .29, .483, .46, .095, .24, 'metal', quarter);
  }
}

