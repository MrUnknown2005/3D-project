import type { Parts } from './parts';

const signs = [-1, 1] as const;

export function sofa(p: Parts, form: string) {
  const sections = form === 'love' ? 2 : form === 'cinema' ? 4 : 3;
  const sectional = ['sectional', 'chaise', 'cinema', 'outdoor'].includes(form);
  const back = form === 'low' ? .68 : .75;
  const backHeight = form === 'tuxedo' ? .34 : .49;
  const rounded = ['curved', 'chester', 'faint'].includes(form);
  const baseTone = ['teak', 'outdoor'].includes(form) ? 'wood' : 'main';
  p.round('Base', 0, .26, -.11, .95, .28, .69, baseTone);
  const length = .76 / sections;
  for (let index = 0; index < sections; index++) {
    const x = -.38 + length * (index + .5);
    const end = index === 0 && form === 'cinema' || index === sections - 1 && sectional;
    const depth = end ? .98 : rounded ? .55 + .08 * index : .57;
    const offset = end ? .075 : -.10;
    if (end) p.round('Base', x, .24, .29, length + .05, .23, .59, baseTone);
    p.round('Seat cushions', x, .43, offset, length - .009, .20, depth, 'secondary');
    p.round('Backrest', x, back, -.365, length + .006, backHeight, .205, 'main', -.1, 0, rounded ? (index - 1) * .065 : 0);
    if (index === 0 || index === sections - 1) {
      p.round('Throw pillows', x, .64, -.23, length * .61, .27, .105, 'accent', -.19, (index ? -1 : 1) * .20, .16);
    }
  }
  for (const side of signs) {
    const singleFaintArm = form === 'faint' && side === 1;
    if (!singleFaintArm) {
      const armHeight = ['chester', 'tuxedo'].includes(form) ? .46 : form === 'box' ? .32 : .24;
      p.round('Armrests', side * .444, .39 + armHeight * .43, -.10, rounded ? .16 : .115, armHeight, .65, 'main');
    }
    for (const z of [-.36, sectional && side === 1 ? .45 : .14]) {
      p.shape('cone', 'Legs', side * .38, .068, z, .065, .14, .072, form === 'outdoor' ? 'frame' : 'wood', .10, 0, side * .17);
    }
  }
  if (form === 'chester' || form === 'lawson') {
    for (let index = 0; index < 9; index++) {
      p.ball('Tuft buttons', -.37 + index * .0925, .73 + index % 2 * .13, -.264, .026, .024, .022, 'accent');
    }
  }
  if (form === 'sleeper') p.round('Pull-out handle', 0, .23, .242, .16, .07, .038, 'frame');
}

export function table(p: Parts, form: string) {
  if (form === 'nesting') {
    for (const [offset, height, width, depth] of [[-.22, 1, .58, .76], [.18, .82, .50, .65], [.37, .66, .38, .52]]) {
      p.cylinder('Tabletops', offset, height - .045, .04, width, .09, depth, 'wood');
      for (const [x, z] of [[-.26, -.20], [.26, -.20], [0, .29]]) {
        p.rod('Legs', [offset + x * width, height - .09, .04 + z * depth], [offset + x * width * 1.34, 0, .04 + z * depth * 1.34], .028, 'frame');
      }
    }
    return;
  }
  const vanity = form === 'vanity';
  const top = vanity ? .57 : .95;
  const round = ['oval', 'pedestal', 'round', 'conference', 'bar', 'tea', 'tray', 'bistro', 'kidney', 'iron'].includes(form);
  const onPedestal = ['pedestal', 'round', 'bar', 'tea', 'tray', 'bistro', 'inlay'].includes(form);
  if (round) p.cylinder('Tabletop', 0, top, 0, 1, .10, .98, form === 'tray' ? 'copper' : 'wood');
  else if (form === 'inlay') p.shape('octagon', 'Tabletop', 0, top, 0, 1, .10, .98, 'wood');
  else p.round('Tabletop', 0, top, 0, 1, .10, 1, form === 'glass' ? 'glass' : form === 'countertop' ? 'white' : ['gaming', 'standing'].includes(form) ? 'black' : 'wood');

  if (form === 'countertop') return;
  if (form === 'teak') {
    for (const x of [-.36, -.24, -.12, 0, .12, .24, .36]) p.box('Slat seams', x, top + .052, 0, .007, .006, .94, 'frame');
  }
  if (form === 'live' || form === 'kidney') {
    for (const s of signs) p.round('Organic edge', s * .25, top, s * .43, .56, .10, .22, 'wood', 0, s * .21);
  }
  if (form === 'cantilever') {
    p.round('Base', 0, .05, 0, .89, .09, .75, 'frame');
    p.box('Frame', -.37, .48, -.14, .065, .86, .14, 'frame');
    return;
  }
  if (onPedestal) {
    const spindle = ['tea', 'tray', 'bistro'].includes(form);
    p.shape(spindle ? 'flared' : 'cylinder', 'Pedestal', 0, .46, 0, spindle ? .31 : .29, .88, spindle ? .31 : .29, form === 'bistro' ? 'frame' : 'wood');
    p.cylinder('Base', 0, .047, 0, .69, .095, .68, form === 'tray' ? 'copper' : 'frame');
    if (spindle) p.ball('Turning detail', 0, .50, 0, .32, .23, .34, 'copper');
    if (['tray', 'tea', 'inlay'].includes(form)) p.ring('Tray trim', 0, top + .07, 0, .91, .029, .9, 'copper');
    return;
  }
  if (form === 'waterfall' || form === 'breakfast') {
    for (const side of signs) p.round('Side panels', side * .453, .46, 0, .091, .92, .96, 'wood');
    return;
  }
  if (['fold', 'iron', 'gateleg'].includes(form)) {
    for (const side of signs) {
      p.rod('Folding frame', [-.37, 0, side * .33], [.34, top - .06, side * .29], .048, 'frame');
      p.rod('Folding frame', [.37, 0, side * .33], [-.34, top - .06, side * .29], .048, 'frame');
    }
  } else if (['standing', 'gaming', 'trestle', 'refectory', 'conference'].includes(form)) {
    for (const side of signs) {
      p.box('Leg frame', side * .35, (top - .06) * .5, .02, .074, top - .06, .092, 'frame');
      p.box('Foot beams', side * .35, .039, 0, .095, .078, .82, 'frame');
    }
    p.box('Crossbeam', 0, .31, .02, .70, .082, .088, 'frame');
  } else {
    const curved = ['cabriole', 'gilt'].includes(form);
    for (const side of signs) for (const front of signs) {
      const footX = side * (form === 'console' ? .34 : .40);
      const footZ = front * .37;
      const tone = ['glass', 'live'].includes(form) ? 'frame' : 'wood';
      if (curved) {
        p.rod('Legs', [footX, .02, footZ], [footX * .82, .33, footZ * .74], .043, tone);
        p.rod('Legs', [footX * .82, .33, footZ * .74], [footX * .78, top - .05, footZ * .8], .074, tone);
        p.ball('Leg carving', footX * .82, .53, footZ * .82, .086, .26, .093, 'copper');
      } else {
        p.rod('Legs', [footX, .018, footZ], [side * .34, top - .045, front * .31], ['dining', 'teak'].includes(form) ? .074 : .049, tone);
      }
    }
  }
  if (['desktop', 'student', 'writing', 'bedside', 'cabriole', 'gilt', 'vanity'].includes(form)) {
    const wide = ['desktop', 'student'].includes(form) ? .35 : .82;
    const x = wide < .5 ? .25 : 0;
    p.round('Drawer body', x, top - .14, -.01, wide, .20, .81, 'wood');
    p.round('Drawer front', x, top - .14, .40, wide * .93, .16, .043, 'secondary');
    p.round('Drawer pull', x, top - .14, .434, Math.min(.19, wide * .55), .031, .034, 'copper');
  }
  if (vanity) {
    p.ball('Mirror frame', 0, .82, -.38, .52, .39, .065, 'copper');
    p.ball('Mirror', 0, .82, -.34, .48, .35, .027, 'water');
  }
}

export function chair(p: Parts, form: string) {
  const castors = ['ergonomic', 'executive', 'racer', 'draft'].includes(form);
  const stool = ['stool', 'saddle', 'swivel'].includes(form);
  const swivel = castors || form === 'swivel';
  const low = ['club', 'lounge', 'recliner', 'planter', 'tatami', 'baroque', 'lounger'].includes(form);
  const rocking = ['scroll', 'rocker'].includes(form);
  const bench = ['park', 'brassbench'].includes(form);
  const seatHeight = ['stool', 'saddle'].includes(form) ? .91 : form === 'draft' ? .57 : form === 'tatami' ? .15 : low ? .46 : .50;
  const tone = ['garden', 'ladder', 'windsor', 'planter', 'spindle', 'bistro', 'bent', 'park'].includes(form) ? 'wood' : 'main';
  if (form === 'lounger') {
    p.round('Seat', 0, .31, .12, .91, .10, .73, 'main');
    p.round('Tilting backrest', 0, .55, -.33, .81, .13, .56, 'secondary', -.69);
    for (const s of signs) {
      p.box('Frame', s * .43, .21, 0, .055, .10, .97, 'wood');
      for (const z of [-.38, .37]) p.rod('Legs', [s * .43, 0, z], [s * .44, .27, z * .88], .052, 'frame');
    }
    return;
  }
  const seatWidth = bench ? .96 : form === 'club' ? .84 : .82;
  if (form === 'swivel') p.cylinder('Seat', 0, seatHeight, .03, seatWidth, .10, .81, tone);
  else if (form === 'saddle') p.ball('Seat', 0, seatHeight, .025, .96, .18, .78, tone);
  else p.round('Seat', 0, seatHeight, .05, seatWidth, low ? .19 : .11, low ? .86 : .78, tone);

  if (!stool || form === 'swivel') {
    const top = castors ? .96 : low ? .89 : .98;
    if (['spindle', 'windsor', 'ladder', 'park', 'bent', 'brassbench', 'garden', 'bistro'].includes(form)) {
      if (['windsor', 'spindle'].includes(form)) {
        for (let index = 0; index < 7; index++) {
          const x = -.36 + index * .12;
          p.rod('Back spindles', [x * .90, seatHeight, -.28], [x, top - .04 * Math.abs(x), -.38], .034, tone);
        }
        p.round('Crest rail', 0, top - .016, -.38, .79, .067, .078, tone);
      } else {
        const count = ['garden', 'bent', 'bistro'].includes(form) ? 2 : 3;
        for (let index = 0; index < count; index++) {
          p.round('Back slats', 0, top - .09 - index * .13, -.385 + index * .025, seatWidth * .94, .071, .064, tone, -.16);
        }
      }
      for (const s of signs) p.rod('Back frame', [s * .36, seatHeight, -.26], [s * .39, top, -.4], .055, tone);
    } else {
      const tapered = ['shell', 'recliner', 'racer', 'ergonomic'].includes(form);
      p.round('Backrest', 0, (top + seatHeight) * .5, -.35, seatWidth * (tapered ? .87 : .93), top - seatHeight + .12, low ? .22 : .095, form === 'ergonomic' ? 'black' : 'secondary', low ? -.25 : -.10);
      if (form === 'racer') {
        for (const side of signs) p.round('Side bolsters', side * .31, .78, -.29, .13, .42, .10, 'accent', -.1, 0, side * -.19);
        p.round('Head pillow', 0, .94, -.26, .41, .13, .12, 'black');
      }
    }
  }
  if (swivel) {
    p.cylinder('Lift column', 0, seatHeight * .49, 0, .113, seatHeight * .92, .111, 'metal');
    if (castors) {
      for (let index = 0; index < 5; index++) {
        const angle = index * Math.PI * .4;
        const x = Math.sin(angle) * .43;
        const z = Math.cos(angle) * .43;
        p.rod('Star base', [0, .15, 0], [x, .068, z], .065, 'frame');
        p.cylinder('Casters', x, .047, z, .105, .052, .103, 'black', Math.PI / 2, angle);
      }
    } else {
      p.cylinder('Pedestal base', 0, .034, 0, .87, .068, .88, 'metal');
    }
    if (stool || form === 'draft') p.ring('Footrest', 0, .28, 0, .48, .05, .48, 'metal');
  } else if (form !== 'tatami') {
    for (const x of signs) for (const z of signs) {
      const upperX = x * seatWidth * .39;
      const lowerX = x * seatWidth * (form === 'shell' ? .52 : .45);
      const lowerZ = rocking ? z * .34 : form === 'fold' ? -z * .33 : z * .38;
      p.rod('Legs', [lowerX, rocking ? .09 : 0, lowerZ], [upperX, seatHeight - .05, z * .25], low ? .083 : .046, form === 'cantilever' ? 'metal' : 'wood');
    }
    if (form === 'cantilever') {
      for (const x of signs) p.rod('Sled frame', [x * .42, .032, -.36], [x * .42, .032, .36], .06, 'metal');
    }
  }
  if (rocking) {
    for (const side of signs) {
      p.round('Rockers', side * .38, .06, .10, .085, .075, .72, 'wood');
      p.round('Rockers', side * .38, .102, -.29, .086, .065, .23, 'wood', -.22);
      p.round('Rockers', side * .38, .112, .47, .086, .065, .23, 'wood', .25);
    }
  }
  if (castors || low && form !== 'tatami' || form === 'park') {
    for (const s of signs) {
      p.round('Armrests', s * seatWidth * .52, seatHeight + .24, .01, .104, .076, .53, low ? 'main' : 'frame');
      p.rod('Arm supports', [s * seatWidth * .48, seatHeight + .01, .15], [s * seatWidth * .52, seatHeight + .20, .15], .054, 'frame');
    }
  }
  if (form === 'recliner') p.round('Footrest cushion', 0, .29, .44, .70, .24, .086, 'main', -.21);
}

export function seat(p: Parts, form: string) {
  if (form === 'bean') {
    p.ball('Outer fabric', 0, .38, .03, 1, .75, .99, 'main', .33);
    p.ball('Back fabric', 0, .61, -.19, .84, .78, .79, 'main', .31);
    p.ball('Seat panel', 0, .54, .17, .78, .16, .69, 'secondary', -.28);
    return;
  }
  const round = ['round', 'pouf', 'carved'].includes(form);
  if (round) {
    p.cylinder('Body', 0, .43, 0, .94, .73, .95, 'main');
    p.ball('Top cushion', 0, .80, 0, .97, .33, .96, 'secondary');
  } else {
    const bench = form === 'bench';
    if (!bench) p.round('Body', 0, .48, 0, .96, .68, .92, form === 'pidha' ? 'wood' : 'main');
    p.round('Top cushion', 0, .86, 0, 1, bench ? .17 : .25, .91, form === 'pidha' ? 'accent' : 'secondary');
    for (const x of signs) for (const z of signs) {
      p.rod('Legs', [x * .42, 0, z * .33], [x * .37, bench ? .79 : .18, z * .25], .072, 'wood');
    }
    if (['trunk', 'storage'].includes(form)) p.round('Lift tab', 0, .68, .46, .15, .13, .027, 'accent');
  }
  if (form === 'pouf' || form === 'pidha') {
    for (let i = 0; i < 12; i++) {
      const a = Math.PI * i / 6;
      if (form === 'pouf') p.rod('Woven ribs', [.45 * Math.cos(a), .13, .45 * Math.sin(a)], [.46 * Math.cos(a), .8, .46 * Math.sin(a)], .019, 'accent');
      else p.box('Woven ribs', -.44 + i * .08, .985, 0, .021, .018, .93, 'secondary');
    }
  }
}

export function bed(p: Parts, form: string) {
  if (form === 'mattress' || form === 'futon') {
    p.round('Mattress', 0, .49, 0, .99, .98, 1, 'soft');
    p.round('Edge piping', 0, .52, 0, 1.01, .069, 1.01, 'secondary');
    for (const x of [-.3, 0, .3]) for (const z of [-.32, 0, .32]) p.ball('Quilting', x, .984, z, .022, .023, .023, 'soft');
    return;
  }
  if (form === 'headboard' || form === 'carved') {
    p.round('Headboard', 0, .50, -.05, .96, .98, .35, form === 'carved' ? 'wood' : 'main');
    for (let i = 0; i < 9; i++) p.round('Tufted panels', -.405 + i * .102, .48, .14, .096, .83 - .027 * Math.abs(i - 4), .19, form === 'carved' ? 'copper' : 'secondary');
    return;
  }
  const lofted = ['bunk', 'loft', 'canopy', 'mughal', 'house'].includes(form);
  const low = ['platform', 'frame', 'charpoy'].includes(form);
  const platform = low ? .23 : lofted ? .16 : .28;
  const wood = form === 'iron' ? 'frame' : 'wood';
  const deck = (y: number) => {
    p.round('Bed frame', 0, y, 0, .99, .13, 1, wood);
    if (form === 'charpoy' || form === 'frame') {
      for (let i = 0; i < 12; i++) p.box('Slats and weave', 0, y + .073, -.44 + i * .08, .82, .038, form === 'charpoy' ? .047 : .053, 'accent');
      return;
    }
    p.round('Mattress', 0, y + .135, .025, .87, .17, .91, 'soft');
    p.round('Duvet', 0, y + .218, .17, .87, .052, .62, 'main');
    p.round('Folded throw', 0, y + .251, .262, .89, .028, .21, 'accent');
    const pillows = ['single', 'bunk', 'loft', 'house', 'day'].includes(form) ? [0] : [-.20, .20];
    for (const x of pillows) p.round('Pillows', x, y + .249, -.29, pillows.length === 1 ? .63 : .35, .095, .24, 'soft', -.08);
  };
  if (form !== 'loft') deck(platform);
  if (['bunk', 'loft'].includes(form)) deck(.73);
  if (!['charpoy', 'frame', 'loft', 'bunk'].includes(form)) {
    p.round('Headboard', 0, lofted ? .32 : .62, -.455, 1, lofted ? .48 : .67, .07, form === 'king' ? 'secondary' : wood, form === 'sleigh' ? -.19 : 0);
    if (form === 'sleigh') p.round('Footboard', 0, .38, .455, 1.01, .37, .07, wood, .20);
    if (form === 'iron') for (let i = 0; i < 7; i++) p.rod('Headboard spindles', [-.37 + i * .125, .30, -.45], [-.37 + i * .125, .94, -.45], .026, 'metal');
  }
  for (const x of signs) for (const z of signs) {
    const height = lofted ? form === 'house' ? .75 : .99 : platform;
    p.box('Bed posts', x * .45, height * .5, z * .44, lofted ? .053 : .074, height, lofted ? .054 : .072, wood);
  }
  if (['canopy', 'mughal', 'house'].includes(form)) {
    for (const side of signs) {
      p.rod('Canopy frame', [side * .45, form === 'house' ? .75 : .98, -.44], [side * .45, form === 'house' ? .75 : .98, .44], .042, wood);
      for (const z of signs) p.rod('Canopy frame', [side * .45, form === 'house' ? .75 : .98, z * .44], [0, form === 'house' ? 1.05 : .98, z * .44], .041, wood);
      if (form === 'mughal') p.round('Bed curtains', side * .45, .70, -.24, .047, .58, .36, 'accent');
    }
  }
  if (['bunk', 'loft'].includes(form)) {
    for (const s of signs) p.rod('Ladder rails', [s * .14 + .20, 0, .53], [s * .14 + .20, .84, .46], .035, wood);
    for (let i = 0; i < 5; i++) p.round('Ladder steps', .20, .14 * (i + 1), .52 - i * .01, .31, .028, .04, wood);
    if (form === 'loft') p.round('Desk surface', -.07, .36, -.09, .72, .042, .79, 'secondary');
    p.round('Safety rails', 0, .95, -.44, .94, .045, .067, wood);
  }
  if (form === 'storage') {
    for (const z of signs) {
      p.round('Storage drawer', .493, .17, z * .23, .04, .18, .42, 'secondary');
      p.round('Drawer pulls', .526, .17, z * .23, .045, .031, .14, 'metal');
    }
  }
  if (form === 'day') p.round('Side back rail', -.45, .51, 0, .065, .37, .88, wood);
}

export function cabinet(p: Parts, form: string) {
  if (['screen', 'shoji', 'jharokha'].includes(form)) {
    for (let i = -1; i <= 1; i++) {
      const angle = i === 0 ? 0 : i * -.24;
      p.round('Panel frames', i * .31, .51, i === 0 ? -.04 : .035, .30, .96, .072, 'wood', 0, angle);
      p.box('Screens', i * .31, .51, i === 0 ? -.044 : .064, .25, .84, .037, 'soft', 0, angle);
      const count = form === 'shoji' ? 5 : form === 'jharokha' ? 7 : 3;
      for (let bar = 0; bar < count; bar++) p.box('Lattice', i * .31, .17 + bar * .66 / (count - 1), i === 0 ? -.011 : .09, .27, .021, .024, 'wood', 0, angle);
      p.box('Lattice', i * .31, .51, i === 0 ? -.009 : .09, .017, .82, .022, 'wood', 0, angle);
    }
    return;
  }
  const drawers = ['drawers', 'dresser', 'tower', 'filing', 'shoe', 'tansu', 'painted'].includes(form);
  const open = ['book', 'kitchenopen', 'ladder', 'cube', 'wire', 'wallbox', 'stack', 'display', 'night', 'peg'].includes(form);
  const mounted = ['floating', 'wallbox', 'stack', 'upper', 'kitchenopen', 'medicine', 'peg'].includes(form);
  const low = ['deck', 'oman', 'damchiya', 'bandaji'].includes(form);
  const bottom = mounted ? .03 : .13;
  const top = .96;
  const bodyColor = ['wire', 'locker', 'filing', 'utility'].includes(form) ? 'frame' : 'wood';
  const sideThickness = ['ladder', 'wire'].includes(form) ? .044 : .069;
  p.round('Top', 0, top, 0, 1, .072, .98, ['island', 'base', 'drawers'].includes(form) ? 'white' : bodyColor);
  p.round('Base', 0, bottom, 0, .96, .065, .92, bodyColor);
  if (!mounted) for (const x of signs) for (const z of signs) p.shape('cone', 'Feet', x * .40, .052, z * .34, .072, .106, .078, 'frame', .06, 0, x * .14);
  for (const x of signs) {
    p.round('Side panels', x * .46, (top + bottom) / 2, 0, sideThickness, top - bottom, .92, bodyColor, form === 'ladder' ? -.09 : 0);
  }
  if (!['ladder', 'wire'].includes(form)) p.round('Back panel', 0, (top + bottom) / 2, -.447, .9, top - bottom, .045, bodyColor);
  const count = form === 'display' || form === 'peg' ? 1 : ['stack', 'night', 'wallbox'].includes(form) ? 2 : 4;
  if (open || ['glass', 'edward'].includes(form)) {
    for (let i = 1; i < count; i++) {
      p.round('Shelves', 0, bottom + (top - bottom) * i / count, -.02, .9, form === 'wire' ? .022 : .053, .83 - (form === 'ladder' ? i * .08 : 0), bodyColor);
    }
    if (form === 'cube') p.round('Dividers', 0, .53, 0, .054, .82, .83, bodyColor);
    if (form === 'peg') {
      for (let i = -2; i <= 2; i++) p.rod('Hooks', [i * .16, .31, -.26], [i * .16, .20, .31], .067, 'wood');
    }
  }
  if (open) return;
  if (drawers) {
    const columns = form === 'dresser' ? 2 : 1;
    const rows = ['dresser', 'drawers', 'shoe'].includes(form) ? 3 : 4;
    for (let column = 0; column < columns; column++) for (let row = 0; row < rows; row++) {
      const x = -.44 + (column + .5) * .88 / columns;
      const height = (top - bottom - .036) / rows;
      const y = bottom + .011 + height * (row + .5);
      p.round('Drawer fronts', x, y, .44, .878 / columns - .008, height - .014, .094, row % 2 ? 'main' : 'secondary', form === 'shoe' ? -.13 : 0);
      p.round('Drawer pulls', x, y + height * .2, .501, .145, Math.min(.035, height * .22), .048, 'metal');
    }
    return;
  }
  const doorCount = ['utility', 'medicine', 'corner', 'hoosier', 'deck'].includes(form) ? 1 : ['media', 'floating', 'island', 'locker', 'bar', 'slat'].includes(form) ? 3 : 2;
  for (let i = 0; i < doorCount; i++) {
    const x = -.444 + (i + .5) * .888 / doorCount;
    const h = top - bottom - .076;
    const y = (top + bottom) / 2;
    const w = .888 / doorCount - .011;
    if (low && !['bandaji', 'damchiya'].includes(form)) {
      p.round('Chest front', x, y, .43, w, h, .10, 'main');
      continue;
    }
    const glazed = ['glass', 'edward', 'medicine'].includes(form);
    if (glazed) {
      const tone = form === 'medicine' ? 'water' : 'glass';
      p.round('Door glass', x, y, .45, w - .04, h - .05, .04, tone);
      for (const side of signs) p.round('Door frames', x + side * (w * .5 - .023), y, .45, .042, h, .071, bodyColor);
      for (const side of signs) p.round('Door frames', x, y + side * (h * .5 - .023), .45, w, .042, .071, bodyColor);
    } else {
      p.round('Door panels', x, y, .44, w, h, .083, ['slat', 'media', 'wedding'].includes(form) ? 'wood' : 'main');
      if (['cane', 'media', 'slat', 'wedding', 'deco', 'bandaji', 'damchiya'].includes(form)) {
        for (let rib = -3; rib <= 3; rib++) p.round('Door detailing', x + rib * w * .12, y, .488, w * .068, h * .79, .022, form === 'cane' ? 'secondary' : 'accent');
      }
    }
    if (form === 'wedding') p.cylinder('Brass escutcheon', x * .30, y, .504, .18, .021, .16, 'copper', Math.PI / 2);
    p.round('Handles', x + w * (i % 2 ? -.34 : .34), y + h * .12, .51, .054, form === 'pantry' ? .22 : .13, .035, form === 'wedding' ? 'copper' : 'metal');
  }
  if (low) p.round('Lid', 0, .94, .01, 1, .112, .99, 'wood');
  if (form === 'island') for (const x of signs) p.round('Waterfall sides', x * .467, .50, 0, .056, .91, .98, 'white');
}

