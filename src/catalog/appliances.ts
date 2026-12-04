import type { Parts } from './parts';

const signs = [-1, 1] as const;
const quarterTurn = Math.PI / 2;

export function cook(p: Parts, form: string) {
  if (['hood', 'chimney'].includes(form)) {
    p.round('Extractor chimney', 0, .65, -.18, .37, .71, .55, 'metal');
    p.round('Hood canopy', 0, .27, 0, 1, .13, 1, 'metal', form === 'hood' ? -.10 : 0);
    p.round('Cooktop light', 0, .196, .30, .71, .03, .14, 'light');
    p.round('Touch controls', .26, .28, .5, .26, .06, .02, 'black');
    return;
  }
  const cooktop = ['induction', 'hob'].includes(form);
  const controlHeight = .82;
  p.round('Appliance housing', 0, cooktop ? .48 : .49, 0, 1, cooktop ? .75 : .97, .97, form === 'cast' || form === 'wood' ? 'frame' : form === 'retro' ? 'main' : 'metal');
  if (['gas', 'electric', 'induction', 'hob', 'cast', 'retro', 'wood'].includes(form)) {
    p.round('Cooktop', 0, cooktop ? .84 : .984, -.025, .97, cooktop ? .14 : .06, .93, 'black');
    for (const x of signs) for (const z of signs) {
      const diameter = x === z ? .29 : .22;
      p.ring('Burner rings', x * .25, cooktop ? .925 : 1.027, z * .23 - .04, diameter, cooktop ? .1 : .041, diameter, form === 'induction' ? 'metal' : 'frame');
      if (['gas', 'hob', 'cast', 'retro', 'wood'].includes(form)) {
        p.box('Grates', x * .25, cooktop ? 1.02 : 1.057, z * .23 - .04, .055, cooktop ? .12 : .046, diameter * 1.15, 'frame');
        p.box('Grates', x * .25, cooktop ? 1.02 : 1.057, z * .23 - .04, diameter * 1.15, cooktop ? .12 : .046, .052, 'frame');
      }
    }
  }
  if (cooktop) {
    p.round('Touch panel', 0, .907, .427, .37, .029, .11, 'frame');
    return;
  }
  if (form === 'warming') {
    p.round('Drawer front', 0, .50, .44, .95, .86, .10, 'main');
    p.round('Pull handle', 0, .64, .51, .73, .12, .09, 'metal');
    return;
  }
  const microwave = form === 'microwave';
  p.round('Door trim', microwave ? -.10 : 0, microwave ? .49 : .444, .43, microwave ? .75 : .95, microwave ? .83 : .64, .11, 'frame');
  p.round('Door glass', microwave ? -.11 : 0, microwave ? .48 : .411, .491, microwave ? .64 : .82, microwave ? .64 : .46, .029, 'black');
  p.round('Glass reflection', microwave ? -.12 : 0, microwave ? .58 : .51, .507, microwave ? .57 : .74, .049, .013, 'water');
  p.round('Door handle', microwave ? .22 : 0, microwave ? .49 : .65, .531, microwave ? .045 : .75, microwave ? .60 : .048, .070, 'metal');
  if (microwave) {
    for (let i = 0; i < 4; i++) p.round('Control buttons', .367, .34 + .108 * i, .501, .145, .069, .03, i === 3 ? 'water' : 'black');
  } else {
    p.round('Control panel', 0, controlHeight, .452, .95, .14, .073, 'frame');
    p.round('Digital display', 0, controlHeight, .495, .23, .055, .018, 'water');
    for (const x of [-.36, -.23, .23, .36]) p.cylinder('Knobs', x, controlHeight, .51, .098, .074, .098, 'metal', quarterTurn);
  }
  if (form === 'wood') p.cylinder('Flue', .29, 1.29, -.28, .21, .55, .25, 'frame');
}

export function large(p: Parts, form: string) {
  const tall = ['fridge', 'french', 'side', 'retro'].includes(form);
  const finish = form === 'retro' ? 'main' : ['washer', 'dryer', 'dishwasher', 'water', 'freezer'].includes(form) ? 'white' : 'metal';
  p.round('Housing', 0, .49, -.025, 1, .98, .96, finish);
  if (tall) {
    const lower = form === 'french' ? .352 : form === 'fridge' ? .71 : 0;
    if (lower > 0) {
      p.round('Lower door', 0, lower * .50, .434, .95, lower - .015, .12, finish);
      p.round('Lower door handle', -.31, lower * .77, .52, .028, form === 'french' ? .036 : .23, .064, 'metal');
      if (form === 'french') p.round('Freezer drawer handle', 0, lower - .092, .52, .62, .026, .065, 'frame');
    }
    const count = ['french', 'side'].includes(form) ? 2 : 1;
    const height = 1 - lower;
    for (let i = 0; i < count; i++) {
      const x = (i + .5) / count - .5;
      p.round('Upper doors', x * .945, lower + height * .50, .44, .95 / count - .014, height - .022, .12, finish);
      p.round('Door handles', count === 2 ? x * .29 : -.35, lower + height * .49, .526, .026, height * .58, .066, form === 'retro' ? 'copper' : 'frame');
    }
    if (form === 'side') {
      p.round('Water dispenser', -.27, .61, .507, .27, .25, .026, 'frame');
      p.round('Control display', -.27, .73, .531, .19, .048, .02, 'water');
    }
  } else if (['washer', 'dryer'].includes(form)) {
    p.ring('Drum door rim', 0, .44, .47, .77, .14, .68, 'metal', quarterTurn);
    p.ball('Drum door glass', 0, .44, .501, .59, .57, .07, 'black');
    p.ball('Drum glass reflection', -.15, .52, .528, .22, .18, .024, 'water', 0, 0, -.32);
    p.round('Controls', 0, .835, .465, .93, .24, .064, 'soft');
    p.round('Digital display', .26, .837, .505, .29, .10, .027, 'black');
    p.cylinder('Control dial', -.17, .837, .52, .19, .067, .19, 'metal', quarterTurn);
  } else if (form === 'freezer') {
    p.round('Chest lid', 0, .945, 0, 1.012, .12, .98, 'white');
    p.round('Handle', 0, .80, .485, .49, .052, .10, 'metal');
  } else if (form === 'wine') {
    p.round('Door glass', 0, .52, .477, .89, .90, .081, 'black');
    for (let row = 0; row < 5; row++) {
      p.round('Bottle shelf rails', 0, .20 + row * .145, .519, .81, .042, .025, 'wood');
      for (let col = 0; col < 5; col++) p.ball('Bottle ends', -.315 + col * .151, .255 + row * .145, .523, .077, .076, .031, 'leaf');
    }
    p.round('Handle', .42, .52, .541, .063, .61, .056, 'metal');
  } else if (form === 'water') {
    p.round('Dispensing niche', 0, .65, .481, .76, .36, .06, 'frame');
    p.round('Drip tray', 0, .47, .508, .76, .046, .20, 'metal');
    for (const x of signs) p.cylinder('Spouts', x * .18, .73, .56, .11, .11, .11, 'metal');
    p.cylinder('Water bottle', 0, 1.13, 0, .86, .41, .87, 'water');
  } else {
    p.round('Door panel', 0, .46, .473, .96, .89, .08, 'soft');
    p.round('Handle', 0, .78, .53, .73, .044, .073, 'metal');
    p.round('Control panel', 0, .915, .525, .92, .13, .036, 'frame');
    p.round('Display', .26, .915, .55, .23, .058, .018, 'water');
  }
}

export function small(p: Parts, form: string) {
  if (['blender', 'grinder', 'processor'].includes(form)) {
    p.round('Motor base', 0, .23, 0, .87, .44, .93, 'frame');
    p.shape('flared', 'Bowl', 0, .658, 0, form === 'processor' ? .98 : .76, .54, form === 'processor' ? .94 : .78, 'glass');
    p.cylinder('Lid', 0, .936, 0, .80, .085, .82, 'frame');
    if (form === 'processor') p.cylinder('Feed tube', .16, 1.05, -.09, .26, .25, .29, 'glass');
    if (form === 'blender') p.ring('Jug handle', .42, .66, 0, .27, .098, .32, 'frame', quarterTurn);
    p.cylinder('Speed dial', 0, .26, .492, .19, .064, .19, 'metal', quarterTurn);
    p.round('Jar blade', 0, .445, 0, .46, .054, .072, 'metal', 0, .56);
    return;
  }
  if (['stand', 'espresso', 'coffee'].includes(form)) {
    p.round('Base', 0, .081, 0, .99, .15, .98, 'frame');
    const x = form === 'stand' ? -.305 : 0;
    p.round('Body', x, .49, -.282, form === 'stand' ? .29 : .96, .81, .42, form === 'espresso' ? 'metal' : 'main');
    p.round('Upper housing', 0, .843, -.08, .97, .30, .77, form === 'espresso' ? 'metal' : 'main');
    p.ball(form === 'stand' ? 'Mixing bowl' : 'Coffee carafe', form === 'stand' ? .14 : 0, .34, .18, .65, .53, .59, form === 'stand' ? 'metal' : 'glass');
    p.ring('Handle', .29, .36, .29, .29, .075, .32, 'frame', quarterTurn);
    p.rod(form === 'stand' ? 'Whisk' : 'Drip outlet', [.05, .58, .16], [.05, .71, .16], .13, 'metal');
    for (const offset of signs) p.cylinder('Controls', x + offset * .12, .82, .335, .103, .056, .115, 'frame', quarterTurn);
    return;
  }
  if (['kettle', 'rice', 'pressure', 'slow', 'air'].includes(form)) {
    const tall = form === 'kettle' || form === 'air';
    const bottom = tall ? .48 : .38;
    p.shape(tall ? 'round' : 'ball', 'Body', 0, bottom, 0, tall ? .82 : .99, tall ? .88 : .75, .93, form === 'air' ? 'frame' : 'main');
    p.ring('Lid seam', 0, tall ? .90 : .67, 0, tall ? .72 : .89, .054, .87, 'frame');
    p.round('Lid', 0, tall ? .92 : .71, 0, tall ? .77 : .86, tall ? .105 : .20, .83, form === 'slow' ? 'glass' : 'secondary');
    if (form === 'kettle') {
      p.ring('Handle', .34, .58, -.05, .39, .09, .51, 'frame', quarterTurn);
      p.rod('Spout', [-.27, .61, 0], [-.50, .79, 0], .17, 'metal');
    } else if (form === 'air') {
      p.round('Basket face', 0, .32, .433, .71, .52, .11, 'black');
      p.round('Basket handle', 0, .34, .54, .13, .43, .16, 'metal');
      p.round('Digital display', 0, .747, .446, .44, .15, .03, 'water');
    } else {
      p.round('Lid handle', 0, .82, 0, .31, .10, .15, form === 'pressure' ? 'metal' : 'frame');
      p.round('Controls', 0, .34, .46, .34, .16, .057, 'frame');
      p.round('Display', 0, .36, .493, .20, .058, .02, 'water');
    }
    return;
  }
  if (form === 'disposal' || form === 'filter') {
    const count = form === 'filter' ? 3 : 1;
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * .30;
      p.cylinder('Canisters', x, .407, 0, count > 1 ? .25 : .91, .78, count > 1 ? .66 : .90, form === 'filter' ? 'white' : 'frame');
      p.cylinder('Thread collars', x, .81, 0, count > 1 ? .29 : .94, .101, count > 1 ? .73 : .90, 'metal');
    }
    p.round('Connection manifold', 0, .904, 0, count > 1 ? 1 : .48, .13, .25, 'metal');
    return;
  }
  p.round('Body', 0, .47, 0, .99, .92, .96, form === 'crank' ? 'wood' : 'main');
  if (form === 'toast') for (const x of signs) p.round('Toast slots', x * .23, .941, 0, .11, .032, .74, 'black');
  else if (form === 'sandwich') p.round('Hinged lid', 0, .67, 0, 1.01, .24, .95, 'frame', -.12);
  else p.ring('Hopper', 0, .94, 0, .74, .21, .71, 'metal');
  if (form === 'crank') {
    p.rod('Crank arm', [0, 1.08, 0], [.44, 1.22, .10], .083, 'copper');
    p.ball('Handle knob', .44, 1.25, .10, .22, .23, .22, 'wood');
  } else {
    p.round('Controls', -.34, .39, .49, .13, .12, .061, 'frame');
    p.round('Lever', .44, .52, .15, .16, .11, .21, 'metal');
  }
}

