import type { Parts } from './parts';

const signs = [-1, 1] as const;
const quarterTurn = Math.PI / 2;

function basin(p: Parts, x: number, y: number, z: number, w: number, h: number, d: number, rectangular = false, tone: 'white' | 'metal' = 'white') {
  if (rectangular) {
    p.round('Basin', x, y - h * .24, z, w, h * .74, d, tone);
    p.round('Bowl interior', x, y + h * .13, z, w * .84, h * .12, d * .78, 'water');
    p.round('Basin rim', x, y + h * .21, z - d * .42, w, h * .12, d * .17, tone);
    p.round('Basin rim', x, y + h * .21, z + d * .42, w, h * .12, d * .17, tone);
  } else {
    p.ball('Basin', x, y - h * .22, z, w * .93, h, d * .94, tone);
    p.ring('Basin rim', x, y + h * .04, z, w, h * .23, d, tone);
    p.ball('Bowl interior', x, y - h * .04, z, w * .72, h * .21, d * .69, 'water');
  }
  p.cylinder('Drain', x, y + h * .13, z, w * .09, h * .075, d * .09, 'metal');
}

function tap(p: Parts, x: number, y: number, z: number, scale: number) {
  p.cylinder('Faucet', x, y + scale * .32, z, scale * .29, scale * .64, scale * .24, 'metal');
  p.rod('Faucet spout', [x, y + scale * .65, z], [x, y + scale * .67, z + scale * .47], scale * .18, 'metal');
  p.rod('Faucet spout', [x, y + scale * .67, z + scale * .47], [x, y + scale * .50, z + scale * .52], scale * .18, 'metal');
  p.round('Faucet handle', x, y + scale * .81, z, scale * .43, scale * .10, scale * .18, 'metal');
}

export function bath(p: Parts, form: string) {
  if (['walltoilet', 'toilet', 'smart', 'bidet', 'urinal', 'pull'].includes(form)) {
    const hanging = form === 'walltoilet';
    const urinal = form === 'urinal';
    const tank = ['toilet', 'smart', 'pull'].includes(form);
    const bowl = urinal ? .46 : form === 'pull' ? .28 : .54;
    if (!hanging && !urinal) p.round('Pedestal', 0, bowl * .42, .083, .68, bowl * .92, .51, 'white');
    if (hanging || urinal) p.round('Wall support', 0, bowl * .76, -.38, .73, .57, .21, 'white');
    if (tank) {
      const y = form === 'pull' ? 1.1 : .74;
      p.round('Cistern', 0, y, -.34, form === 'smart' ? .72 : .90, form === 'pull' ? .24 : .42, .28, 'white');
      p.round('Flush button', .24, y + (form === 'pull' ? .096 : .22), -.31, .16, .022, .10, 'metal');
      if (form === 'pull') {
        p.rod('Flush pipe', [0, bowl * .78, -.39], [0, .99, -.39], .034, 'copper');
        p.rod('Pull chain', [.3, .7, -.39], [.3, 1.105, -.39], .011, 'copper');
      }
    }
    p.ball('Porcelain bowl', 0, bowl - .065, .10, .92, .44, .74, 'white', urinal ? -.30 : 0);
    p.ring(form === 'bidet' || urinal ? 'Basin rim' : 'Seat', 0, bowl + .08, .12, .93, .126, .74, 'white', urinal ? -.35 : 0);
    p.ball('Bowl interior', 0, bowl + .043, .14, .68, .17, .56, 'water', urinal ? -.35 : 0);
    if (!urinal && form !== 'bidet') p.round('Seat hinges', 0, bowl + .15, -.24, .46, .075, .16, 'white');
    if (form === 'bidet') tap(p, 0, bowl + .092, -.19, .15);
    return;
  }
  if (['shower', 'corner'].includes(form)) {
    p.round('Shower tray', 0, .025, 0, 1, .05, 1, 'white');
    p.rod('Glass brackets', [-.475, .045, -.455], [-.475, .92, -.455], .032, 'metal');
    p.rod('Glass brackets', [-.475, .045, .455], [-.475, .92, .455], .032, 'metal');
    p.box('Side glass', -.469, .485, 0, .018, .87, .95, 'glass');
    if (form === 'corner') {
      p.box('Door glass', 0, .485, .455, .93, .87, .021, 'glass');
      p.rod('Handle', [.23, .43, .493], [.23, .60, .493], .032, 'metal');
    }
    p.rod('Riser', [.21, .30, -.421], [.21, .85, -.421], .026, 'metal');
    p.rod('Riser', [.21, .85, -.421], [.21, .88, -.16], .024, 'metal');
    p.cylinder('Showerhead', .21, .865, -.14, .22, .032, .24, 'metal');
    p.cylinder('Drain', .23, .056, .015, .10, .012, .11, 'metal');
    return;
  }
  if (['tub', 'inset', 'jacuzzi', 'claw', 'copper'].includes(form)) {
    const rectangular = ['inset', 'jacuzzi'].includes(form);
    const tone = form === 'copper' ? 'copper' : 'white';
    const body = form === 'tub' ? 'round' : rectangular ? 'round' : 'ball';
    const elevated = ['claw', 'copper'].includes(form);
    p.shape(body, 'Bath shell', 0, elevated ? .52 : .42, 0, .98, .81, .92, tone, 0, 0, form === 'copper' ? -.11 : 0);
    if (rectangular) {
      p.round('Rim', 0, .82, 0, 1, .13, 1, 'white');
      p.round('Bath interior', 0, .893, 0, .83, .034, .78, 'water');
    } else {
      p.ring('Bath rim', 0, .85, 0, 1, .145, .97, tone, 0, 0, form === 'copper' ? -.11 : 0);
      p.ball('Bath interior', 0, .83, 0, .73, .149, .71, 'water', 0, 0, form === 'copper' ? -.10 : 0);
    }
    if (form === 'claw') for (const x of signs) for (const z of signs) p.ball('Claw feet', x * .33, .087, z * .29, .18, .189, .18, 'copper');
    if (form === 'jacuzzi') for (const x of [-.28, -.1, .1, .28]) p.cylinder('Jets', x, .926, -.29, .055, .017, .055, 'metal');
    tap(p, -.37, .88, -.38, .13);
    return;
  }
  const vanity = ['vanity', 'double'].includes(form);
  if (vanity) {
    p.round('Vanity body', 0, .44, 0, .96, .82, .92, 'wood');
    for (const q of signs) {
      p.round('Cabinet fronts', q * .233, .45, .46, .453, .76, .057, 'main');
      p.round('Vanity handles', q * .23, .68, .50, .23, .036, .036, 'metal');
    }
    p.round('Countertop', 0, .87, 0, 1.02, .09, .98, 'white');
  }
  if (form === 'pedestal') p.shape('cone', 'Pedestal', 0, .38, -.09, .29, .76, .47, 'white');
  const y = vanity ? .93 : form === 'pedestal' ? .83 : .42;
  const h = vanity ? .12 : form === 'pedestal' ? .24 : .73;
  const num = ['kitchen', 'double'].includes(form) ? 2 : 1;
  for (let i = 0; i < num; i++) {
    const x = num === 2 ? (i - .5) * .50 : 0;
    basin(p, x, y, .01, num === 2 ? .49 : .98, h, .88, ['sink', 'kitchen', 'double', 'apron'].includes(form), form === 'kitchen' ? 'metal' : 'white');
    if (vanity || form === 'pedestal') tap(p, x, y + .01, -.38, .16);
  }
  if (form === 'kitchen') tap(p, 0, .70, -.37, .27);
  if (form === 'pattern') for (let i = 0; i < 10; i++) {
    const a = i * Math.PI * .2;
    p.ball('Blue rim pattern', .425 * Math.cos(a), y + h * .12, .39 * Math.sin(a), .071, .04, .075, 'accent');
  }
}

export function fixture(p: Parts, form: string) {
  if (['mirror', 'leanmirror', 'sun'].includes(form)) {
    const kind = form === 'leanmirror' ? 'round' : 'ball';
    const rotate = form === 'leanmirror' ? -.09 : 0;
    p.shape(kind, 'Mirror frame', 0, .51, -.05, 1, .97, .83, form === 'sun' ? 'copper' : 'metal', rotate);
    p.shape(kind, 'Mirror surface', 0, .51, .30, .89, .89, .26, 'water', rotate);
    if (form === 'sun') for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      p.rod('Sunburst rays', [.37 * Math.cos(a), .51 + .37 * Math.sin(a), 0], [.57 * Math.cos(a), .51 + .57 * Math.sin(a), 0], .031, 'copper');
    }
  } else if (['ladder', 'heat', 'rail'].includes(form)) {
    for (const x of signs) p.rod('Uprights', [x * .43, .04, .25], [x * .43, .96, -.24], .066, form === 'ladder' ? 'wood' : 'metal');
    const count = form === 'rail' ? 2 : form === 'heat' ? 8 : 5;
    for (let i = 0; i < count; i++) {
      const y = .17 + .70 * i / Math.max(1, count - 1);
      p.rod('Towel rails', [-.46, y, .27 - y * .50], [.46, y, .27 - y * .50], .07, form === 'ladder' ? 'wood' : 'metal');
    }
    if (form === 'ladder') p.round('Hand towel', -.14, .55, .27, .35, .36, .12, 'soft', -.18);
  } else if (['rain', 'panel'].includes(form)) {
    if (form === 'panel') p.round('Backplate', 0, .51, -.41, .73, .97, .16, 'metal');
    p.rod('Riser', [0, .14, -.37], [0, .94, -.37], .09, 'metal');
    p.rod('Shower arm', [0, .94, -.37], [0, .94, .11], .09, 'metal');
    p.cylinder('Showerhead', 0, .92, .11, .96, .048, .80, 'metal');
    p.cylinder('Mixer control', 0, .20, -.30, .34, .15, .25, 'frame', quarterTurn);
  } else if (form === 'paper') {
    p.round('Mounting plate', 0, .73, -.41, .70, .46, .13, 'metal');
    p.rod('Holder arm', [-.4, .56, -.36], [-.4, .51, .26], .095, 'metal');
    p.cylinder('Paper roll', 0, .52, .14, .64, .72, .69, 'soft', 0, 0, quarterTurn);
    p.round('Loose paper', .03, .17, .38, .66, .31, .035, 'soft');
  } else if (form === 'soap') {
    p.round('Dispenser bottle', 0, .34, 0, .84, .67, .88, 'main');
    p.cylinder('Pump stem', 0, .73, 0, .31, .19, .31, 'metal');
    p.round('Pump handle', .12, .86, .05, .66, .16, .26, 'metal');
  } else if (form === 'shelf') {
    p.round('Glass shelf', 0, .68, .04, 1, .22, .91, 'glass');
    for (const x of signs) p.round('Brackets', x * .37, .26, -.15, .092, .51, .57, 'metal');
  } else {
    tap(p, 0, .05, -.26, .97);
    if (form === 'cross' || form === 'mixer') for (const x of signs) {
      p.cylinder('Control knob', x * .41, .156, -.30, .17, .27, .17, 'metal');
      p.round('Knob grips', x * .41, .30, -.30, .24, .064, .083, form === 'cross' ? 'white' : 'metal');
      if (form === 'cross') p.round('Knob grips', x * .41, .30, -.30, .083, .065, .24, 'white');
    }
  }
}

