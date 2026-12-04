import type { Parts } from './parts';

const signs = [-1, 1] as const;
const quarter = Math.PI / 2;

export function climate(p: Parts, form: string) {
  if (['ceiling', 'standing', 'exhaust'].includes(form)) {
    const standing = form === 'standing';
    const ceiling = form === 'ceiling';
    const y = standing ? .755 : .5;
    if (standing) {
      p.cylinder('Base plate', 0, .04, 0, .83, .08, .61, 'frame');
      p.rod('Pedestal', [0, .079, -.07], [0, y, -.14], .086, 'metal');
    }
    if (ceiling) p.cylinder('Ceiling stem', 0, .75, 0, .14, .50, .14, 'frame');
    const bladeCount = form === 'exhaust' ? 5 : 3;
    for (let i = 0; i < bladeCount; i++) {
      const a = i * Math.PI * 2 / bladeCount;
      if (ceiling) p.round('Fan blades', Math.sin(a) * .28, y, Math.cos(a) * .28, .15, .083, .43, 'wood', 0, a);
      else p.round('Fan blades', Math.sin(a) * .18, y + Math.cos(a) * .18, .15, .14, .32, .10, 'frame', 0, 0, -a);
    }
    p.ball('Hub', 0, y, ceiling ? 0 : .22, .27, ceiling ? .28 : .24, .25, 'metal');
    if (!ceiling) {
      p.ring('Guard rim', 0, y, .255, .86, .07, .49, 'metal', quarter);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        p.rod('Guard wires', [0, y, .30], [.40 * Math.sin(a), y + .235 * Math.cos(a), .27], .015, 'metal');
      }
    }
    return;
  }
  if (form === 'robot') {
    p.cylinder('Body', 0, .41, 0, .99, .81, .99, 'frame');
    p.cylinder('Lidar turret', .09, .845, -.06, .34, .28, .34, 'main');
    p.ring('Collision bumper', 0, .37, 0, 1.02, .16, 1.02, 'black');
    p.round('Controls', -.22, .819, .14, .14, .049, .13, 'water');
    return;
  }
  if (form === 'vacuum') {
    p.round('Floor head', 0, .055, .14, 1, .10, .54, 'frame');
    p.rod('Wand', [0, .04, -.06], [0, .76, -.19], .078, 'metal');
    p.round('Motor housing', 0, .86, -.13, .38, .28, .38, 'frame', -.14);
    p.round('Dust bin', .06, .74, -.045, .31, .21, .33, 'glass', -.1);
    p.ring('Grip', 0, .925, .07, .36, .085, .30, 'main', quarter);
    return;
  }
  if (form === 'radiator') {
    for (let i = -3; i <= 3; i++) p.round('Radiator fins', i * .143, .55, 0, .104, .80, .91, 'white');
    p.rod('Mounting rail', [-.47, .12, .31], [.47, .12, .31], .06, 'metal');
    for (const s of signs) p.cylinder('Wheels', s * .38, .046, .31, .15, .073, .14, 'frame', quarter);
    return;
  }
  const cylindrical = ['purifier', 'humidifier'].includes(form);
  p.shape(cylindrical ? 'cylinder' : 'round', 'Housing', 0, .49, 0, .98, .97, .96, 'white');
  if (cylindrical) {
    p.ring('Top vent rim', 0, .946, 0, .82, .08, .82, 'metal');
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5;
      p.rod('Vent grille', [.09 * Math.cos(a), .979, .09 * Math.sin(a)], [.36 * Math.cos(a), .979, .36 * Math.sin(a)], .019, 'frame');
    }
    if (form === 'humidifier') p.cylinder('Mist nozzle', 0, .982, 0, .22, .061, .22, 'water');
  } else {
    const y = form === 'ac' ? .25 : .41;
    p.round('Vent fascia', 0, y, .472, .92, .34, .062, 'frame');
    for (let i = -1; i <= 1; i++) p.round('Vent slats', 0, y + i * .105, .512, .89, .035, .027, 'metal');
  }
  p.round('Status display', .21, .79, .485, .24, .11, .04, 'water');
}

export function light(p: Parts, form: string) {
  if (['panels', 'strip', 'track', 'linear'].includes(form)) {
    p.round('Rail', 0, form === 'strip' ? .32 : .86, 0, 1, form === 'strip' ? .60 : .18, .50, 'frame');
    if (form === 'panels') {
      for (let i = -1; i <= 1; i++) p.shape('octagon', 'Diffuser panels', i * .335, .40 + (i % 2) * .20, .16, .38, .21, .56, 'light', quarter);
    } else if (form === 'track') {
      for (let i = -1; i <= 1; i++) {
        p.cylinder('Spotlight housing', i * .29, .43, 0, .20, .65, .46, 'frame', i * .2, 0, i * .32);
        p.cylinder('Lenses', i * .29 + i * .071, .11, 0, .16, .06, .39, 'light', i * .2, 0, i * .32);
      }
    } else if (form === 'strip') {
      for (let i = 0; i < 15; i++) p.box('LED diodes', -.44 + i * .063, .69, 0, .047, .12, .35, 'light');
    } else {
      for (const x of signs) p.rod('Suspension', [x * .38, .24, .0], [x * .38, .84, .0], .035, 'metal');
      p.round('Linear shade', 0, .20, 0, .98, .24, .76, 'frame');
      p.round('Diffuser', 0, .075, 0, .95, .067, .70, 'light');
    }
    return;
  }
  if (['halo', 'branch', 'candle'].includes(form)) {
    p.cylinder('Ceiling canopy', 0, .96, 0, .24, .08, .24, 'metal');
    const count = form === 'halo' ? 3 : 5;
    for (let i = 0; i < count; i++) {
      const a = i * Math.PI * 2 / count;
      const x = Math.sin(a) * .41;
      const z = Math.cos(a) * .41;
      p.rod('Chandelier arms', [0, .91, 0], [x, .32 + i % 2 * .10, z], form === 'halo' ? .018 : .034, 'copper');
      if (form === 'branch') p.ball('Opal globes', x, .26 + i % 2 * .1, z, .24, .34, .24, 'light');
      if (form === 'candle') {
        p.cylinder('Candle cups', x, .30, z, .17, .12, .16, 'copper');
        p.ball('Candle bulbs', x, .48, z, .081, .23, .071, 'light');
      }
    }
    if (form === 'halo') {
      p.ring('Ring frame', 0, .32, 0, 1, .088, .99, 'metal');
      p.ring('Ring diffuser', 0, .274, 0, .96, .072, .95, 'light');
    }
    return;
  }
  const hanging = ['globe', 'disc', 'paper', 'moor'].includes(form);
  const down = ['flush', 'recessed'].includes(form);
  const wall = ['sconce', 'deco'].includes(form);
  if (hanging || down) {
    p.cylinder('Canopy', 0, .961, 0, down ? .98 : .30, .078, down ? .98 : .30, 'metal');
    if (hanging) p.rod('Cord', [0, .56, 0], [0, .95, 0], .034, 'frame');
    if (form === 'globe' || form === 'paper') p.ball('Shade', 0, .35, 0, .99, .67, .99, form === 'paper' ? 'soft' : 'light');
    else if (form === 'moor') p.shape('octagon', 'Pierced lantern', 0, .36, 0, .95, .63, .95, 'copper');
    else p.cylinder('Shade', 0, down ? .54 : .39, 0, 1, down ? .53 : .17, .99, 'metal');
    p.ball('Diffuser', 0, down ? .31 : .32, 0, .86, down ? .49 : .22, .86, 'light');
    if (form === 'paper' || form === 'moor') for (const y of [.16, .26, .36, .46, .56]) p.ring('Shade ribs', 0, y, 0, y === .16 || y === .56 ? .75 : .98, .011, y === .16 || y === .56 ? .75 : .98, form === 'moor' ? 'copper' : 'secondary');
    return;
  }
  if (wall) p.round('Wall mounting plate', 0, .55, -.36, .52, .66, .13, 'copper');
  else if (form === 'tripod') {
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3;
      p.rod('Tripod legs', [Math.cos(a) * .44, .018, Math.sin(a) * .43], [Math.cos(a) * .06, .70, Math.sin(a) * .06], .066, 'wood');
    }
  } else {
    p.cylinder('Base', form === 'arc' ? -.32 : 0, .055, -.08, form === 'arc' ? .34 : .70, .11, .74, form === 'oil' ? 'copper' : 'frame');
    p.rod('Stem', [form === 'arc' ? -.32 : 0, .08, -.08], [form === 'arc' ? -.32 : form === 'task' ? -.24 : 0, form === 'arc' ? .86 : .65, -.08], .064, 'metal');
    if (form === 'arc') p.rod('Arc arm', [-.32, .85, -.08], [.28, .94, .12], .047, 'metal');
  }
  const x = form === 'arc' ? .32 : 0;
  if (form === 'andon') {
    p.box('Paper panels', 0, .57, 0, .77, .80, .74, 'light');
    for (const s of signs) for (const t of signs) p.box('Wood frame', s * .38, .57, t * .38, .076, .86, .073, 'wood');
  } else if (['bulb', 'oil', 'sconce', 'deco'].includes(form)) {
    p.ball('Glass shade', x, .71, .08, form === 'oil' ? .44 : .79, .54, .79, form === 'oil' ? 'glass' : 'light');
    if (form === 'oil') p.ball('Flame bulb', 0, .57, .05, .15, .35, .14, 'light');
  } else {
    p.shape('cone', 'Lampshade', x, .78, .09, form === 'arc' ? .42 : .96, .40, .98, form === 'task' ? 'metal' : 'main', form === 'task' ? -.48 : 0, 0, form === 'task' ? -.27 : 0);
    p.ball('Diffuser', x, .63, .11, form === 'arc' ? .34 : .73, .14, .74, 'light');
  }
  if (form === 'tiffany') for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    p.rod('Stained-glass seams', [.45 * Math.cos(a), .59, .44 * Math.sin(a) + .09], [.23 * Math.cos(a), .98, .22 * Math.sin(a) + .09], .023, 'copper');
  }
}

export function outdoor(p: Parts, form: string) {
  if (['hammock', 'swing', 'umbrella'].includes(form)) {
    if (form === 'umbrella') {
      p.round('Weighted base', -.30, .029, 0, .35, .055, .43, 'frame');
      p.rod('Cantilever pole', [-.32, .05, 0], [-.32, .92, 0], .048, 'frame');
      p.rod('Cantilever arm', [-.32, .92, 0], [.10, .97, 0], .039, 'frame');
      p.shape('cone', 'Umbrella canopy', .10, .86, 0, .96, .19, .98, 'main');
      for (let index = 0; index < 8; index++) {
        const a = index * Math.PI / 4;
        p.rod('Umbrella ribs', [.1, .91, 0], [.1 + .45 * Math.cos(a), .767, .47 * Math.sin(a)], .018, 'frame');
      }
    } else if (form === 'swing') {
      p.ring('Stand base', 0, .04, 0, .97, .076, .99, 'frame');
      p.rod('Upright stand', [0, .06, -.39], [0, .92, -.32], .069, 'frame');
      p.rod('Hanging arm', [0, .92, -.32], [0, .98, .015], .060, 'frame');
      p.rod('Chain', [0, .97, .015], [0, .73, .015], .034, 'metal');
      p.ball('Woven shell', 0, .47, 0, .84, .55, .85, 'wood', -.10);
      p.ball('Seat cushion', 0, .42, .20, .66, .27, .63, 'soft');
      p.ring('Shell rim', 0, .50, .27, .81, .084, .50, 'wood', quarter - .15);
    } else {
      for (const s of signs) {
        p.rod('Stand', [s * .43, .04, 0], [s * .48, .93, 0], .041, 'frame');
        p.rod('Ground feet', [s * .41, .05, -.39], [s * .41, .05, .39], .055, 'frame');
        for (const z of [-.21, 0, .21]) p.rod('Hanging rope', [s * .48, .92, 0], [s * .33, .68, z], .018, 'soft');
      }
      for (let i = 0; i < 11; i++) {
        const x = (i - 5) * .064;
        p.round('Hammock fabric', x, .34 + 3.2 * x * x, 0, .084, .065, .46 - x * x, i % 3 ? 'main' : 'accent', 0, 0, x * 2);
      }
    }
    return;
  }
  if (['bistro', 'enamel'].includes(form)) {
    p.cylinder('Cafe tabletop', 0, .88, 0, .46, .09, .80, 'main');
    p.cylinder('Table column', 0, .46, 0, .082, .82, .12, 'frame');
    p.cylinder('Table foot', 0, .067, 0, .35, .13, .58, 'frame');
    for (const s of signs) {
      p.round('Chair seats', s * .37, .46, .20, .24, .065, .49, 'accent');
      p.round('Chair backs', s * .456, .68, .19, .035, .34, .53, 'main');
      for (const t of signs) p.rod('Chair legs', [.36 * s + t * .08, .02, .26], [.36 * s + t * .065, .43, .09], .036, 'frame');
    }
    return;
  }
  if (form === 'box') {
    p.round('Planter box', 0, .6, 0, .98, .56, .9, 'wood');
    p.round('Soil', 0, .897, 0, .86, .043, .79, 'black');
    for (const x of signs) for (const z of signs) p.round('Legs', .42 * x, .19, .39 * z, .071, .40, .088, 'wood');
    for (let i = -2; i <= 2; i++) p.ball('Plants', i * .17, .923, .06, .2, .21, .44, 'leaf');
    return;
  }
  if (form === 'grill') {
    p.round('Grill body', 0, .67, 0, .73, .24, .71, 'frame');
    p.round('Grill lid', 0, .82, -.025, .72, .25, .73, 'black');
    p.round('Heatproof handle', 0, .825, .40, .41, .048, .10, 'metal');
    for (const s of signs) {
      p.rod('Cart legs', [s * .35, .07, .28], [s * .28, .57, .27], .06, 'frame');
      p.round('Side trays', s * .43, .65, 0, .16, .066, .78, 'metal');
    }
  } else {
    p.shape('flared', 'Fire bowl', 0, .57, 0, 1, .66, 1, form === 'brazier' ? 'main' : 'frame');
    p.ring('Rim', 0, .915, 0, .99, .076, .99, 'metal');
    for (const s of signs) p.round('Fuel logs', s * .16, .907, .01, .16, .063, .58, 'wood', 0, s * .42);
  }
}

export function decor(p: Parts, form: string) {
  if (['tree', 'plant', 'pot', 'vase', 'urn', 'basket', 'wicker', 'utensil', 'bin'].includes(form)) {
    const tree = ['tree', 'plant'].includes(form);
    const y = tree ? .23 : .43;
    const wide = tree ? .63 : .99;
    p.shape(form === 'pot' || form === 'tree' ? 'flared' : 'round', 'Container', 0, y, 0, wide, .86 * (tree ? .49 : 1), wide, form === 'bin' ? 'metal' : 'main');
    p.ring('Rim', 0, y * 2.01, 0, wide * .97, .062, wide * .97, 'secondary');
    if (tree) {
      p.cylinder('Soil', 0, .443, 0, wide * .81, .029, wide * .81, 'black');
      for (let i = 0; i < 8; i++) {
        const a = i * 2.39996;
        const yl = form === 'tree' ? .69 + i % 3 * .12 : .59 + i % 3 * .08;
        const x = .29 * Math.cos(a);
        const z = .29 * Math.sin(a);
        p.rod('Branches', [0, .45, 0], [x, yl, z], form === 'tree' ? .028 : .018, 'wood');
        for (let leaf = 0; leaf < (form === 'tree' ? 4 : 2); leaf++) p.ball('Foliage', x + .10 * Math.cos(a + leaf), yl + .033 * leaf, z + .10 * Math.sin(a + leaf), form === 'tree' ? .31 : .27, .089, form === 'tree' ? .21 : .40, 'leaf', .19, a + leaf, .34);
      }
    } else if (form === 'vase' || form === 'urn') {
      p.ball('Vessel profile', 0, .44, 0, .88, .82, .90, 'main');
      p.ring('Vessel neck', 0, .974, 0, .54, .09, .54, 'main');
    } else if (form === 'bin') p.round('Pedal', 0, .08, .51, .41, .078, .19, 'frame');
    else if (form === 'utensil') {
      for (let i = -2; i <= 2; i++) {
        p.rod('Utensil handles', [i * .115, .33, 0], [i * .16, .99 - Math.abs(i) * .06, .08], .058, 'wood');
        p.ball('Utensil heads', i * .16, .99 - Math.abs(i) * .06, .08, .15, .25, .064, 'wood');
      }
    } else if (form === 'basket' || form === 'wicker') {
      for (let i = 1; i < 12; i++) p.ring('Woven bands', 0, i * .067, 0, .96, .031, .96, i % 2 ? 'wood' : 'accent');
    }
    return;
  }
  if (['roundrug', 'rug', 'indigo', 'medallion', 'board'].includes(form)) {
    const round = form === 'roundrug';
    p.shape(round ? 'cylinder' : 'round', form === 'board' ? 'Cutting surface' : 'Rug', 0, .48, 0, .98, .92, 1, form === 'board' ? 'wood' : 'main');
    if (round) for (const s of [.26, .47, .68, .89]) p.ring('Woven rings', 0, .94, 0, s, .09, s, 'secondary');
    else if (form === 'board') p.ring('Handle hole rim', 0, .94, .40, .2, .10, .11, 'frame');
    else for (let i = 0; i < 7; i++) p.round('Pattern', 0, .96, -.405 + i * .135, .83, .076, i % 2 ? .076 : .024, i % 2 ? 'accent' : 'secondary');
    if (form === 'medallion') p.shape('octagon', 'Medallion', 0, 1.03, 0, .63, .076, .40, 'accent', 0, .385);
    return;
  }
  if (['print', 'panel', 'slats', 'tile', 'clock', 'mantel', 'cushion'].includes(form)) {
    if (form === 'cushion') {
      p.round('Cushion fabric', 0, .48, 0, 1, .96, .94, 'main', 0, 0, -.13);
      for (const x of signs) p.rod('Piping', [x * .43, .12, .42], [x * .43, .84, .42], .037, 'accent');
      return;
    }
    if (form === 'clock' || form === 'mantel') {
      p.cylinder('Clock frame', 0, .57, 0, .94, .61, .88, form === 'mantel' ? 'copper' : 'wood', quarter);
      p.cylinder('Clock face', 0, .57, .39, .82, .18, .78, 'soft', quarter);
      p.rod('Clock hands', [0, .57, .504], [.27, .77, .504], .04, 'frame');
      p.rod('Clock hands', [0, .57, .504], [-.12, .83, .504], .035, 'frame');
      if (form === 'mantel') p.round('Decorative plinth', 0, .14, 0, 1, .24, .94, 'copper');
      return;
    }
    p.round('Frame', 0, .50, -.08, .98, .99, .73, 'wood');
    if (form === 'slats') for (let i = -5; i <= 5; i++) p.round('Wall slats', i * .086, .50, .38, .052, .946, .29, 'wood');
    else {
      p.round('Surface', 0, .50, .27, .86, .89, .21, form === 'panel' ? 'main' : 'soft');
      if (form === 'panel') p.round('Edge trim', -.36, .51, .424, .06, .71, .14, 'metal');
      else for (let i = 0; i < 6; i++) p.ball('Inlay design', (i % 3 - 1) * .19, .30 + i * .077, .427, .24, .18, .107, i % 2 ? 'accent' : 'main', 0, 0, .35);
    }
    return;
  }
  if (['container', 'food', 'spice'].includes(form)) {
    for (let i = -1; i <= 1; i++) {
      const height = .46 + (i + 1) * .20;
      p.round('Jars', i * .313, height * .5, 0, .286, height, .77, 'glass');
      p.round('Lids', i * .313, height + .033, 0, .30, .093, .80, 'wood');
      p.round('Contents', i * .313, height * .24, 0, .241, height * .41, .59, i % 2 ? 'accent' : 'secondary');
    }
  } else if (form === 'knife') {
    p.round('Magnetic rail', 0, .53, -.34, 1, .28, .26, 'frame');
    for (let i = 0; i < 4; i++) {
      const x = -.36 + i * .24;
      p.round('Blades', x, .66 - i * .05, .03, .14, .58 - i * .08, .087, 'metal');
      p.round('Handles', x, .22 - i * .025, .06, .12, .38, .15, 'wood');
    }
  } else {
    for (const x of signs) p.rod('Dish rack supports', [x * .45, .02, 0], [x * .45, .76, 0], .068, 'metal');
    for (const y of [.22, .66]) {
      p.round('Rack tray', 0, y, 0, 1, .052, .96, 'metal');
      for (let i = -3; i <= 3; i++) p.ring('Plates', i * .124, y + .11, 0, .52, .058, .25, 'white', 0, 0, quarter);
    }
  }
}

