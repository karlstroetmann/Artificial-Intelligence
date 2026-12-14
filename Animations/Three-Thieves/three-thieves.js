/* The Three Thieves Puzzle: an animation for the lecture on Artificial Intelligence.

   The rules are those of Exercise 1 in Chapter 2 of the lecture notes:
   - The boat carries at least one thief, who rows it, and at most two items: either two thieves or one
     thief together with one bag of gold.
   - After every crossing, both shores are checked.  If there is at least one thief on a shore and the gold
     in the bags on this shore is more than the gold that the thieves on this shore own, then these thieves
     take the gold and run away.

   The object Rules contains the rules and does not depend on the browser, so that it can be tested with
   Node.js.  The rest of the script draws the scene and reacts to the clicks.
*/
'use strict';

const Rules = (() => {
  const THIEVES = [
    { id: 'A', name: 'Ariel',    gold: 1000, color: '#c62828' },
    { id: 'B', name: 'Benjamin', gold:  700, color: '#1565c0' },
    { id: 'C', name: 'Claude',   gold:  300, color: '#2e7d32' },
  ];
  /* The thieves and their bags.  The index of an item is its position on the shore. */
  const ITEMS = [
    ...THIEVES.map((t, index) => ({ ...t, kind: 'thief', index })),
    ...THIEVES.map((t, index) => ({ id: 'bag' + t.id, name: `${t.name}'s bag`, owner: t.id, gold: t.gold,
                                    color: t.color, kind: 'bag', index })),
  ];
  const ITEM = Object.fromEntries(ITEMS.map(item => [item.id, item]));

  const other   = side => side === 'left' ? 'right' : 'left';
  const sum     = ids => ids.reduce((total, id) => total + ITEM[id].gold, 0);
  const thieves = ids => ids.filter(id => ITEM[id].kind === 'thief');
  const bags    = ids => ids.filter(id => ITEM[id].kind === 'bag');

  /* A state stores the place of every item ('left', 'right', or 'boat'), the side of the boat, the items
     on the two seats of the boat (null for an empty seat), and the number of crossings. */
  function initialState() {
    return { place: Object.fromEntries(ITEMS.map(item => [item.id, 'left'])), boat: 'left',
             seats: [null, null], crossings: 0 };
  }

  const onBoat  = state => state.seats.filter(id => id !== null);
  const onShore = (state, side) => ITEMS.map(item => item.id).filter(id => state.place[id] === side);

  /* The reason why the item id cannot get on the boat, or '' if it can. */
  function boardingProblem(state, id) {
    if (state.place[id] !== state.boat) {
      return 'The boat is on the other side of the river.';
    }
    const load = [...onBoat(state), id];
    if (load.length > 2 || bags(load).length > 1) {
      return 'The boat can carry either two thieves or one thief together with one bag of gold.';
    }
    return '';
  }

  function board(state, id) {
    state.place[id] = 'boat';
    state.seats[state.seats.indexOf(null)] = id;
  }

  function leave(state, id) {
    state.place[id] = state.boat;
    state.seats[state.seats.indexOf(id)] = null;
  }

  /* The reason why the boat cannot cross the river, or '' if it can. */
  function crossingProblem(state) {
    return thieves(onBoat(state)).length === 0 ? 'Somebody has to row the boat: put a thief on it.' : '';
  }

  function cross(state) {
    state.boat = other(state.boat);
    state.crossings += 1;
  }

  /* The items on the boat go ashore. */
  function land(state) {
    for (const id of onBoat(state)) {
      state.place[id] = state.boat;
    }
    state.seats = [null, null];
  }

  /* True if the thieves among the items ids are left with more gold than they own. */
  function problem(ids) {
    const present = thieves(ids);
    return present.length > 0 && sum(bags(ids)) > sum(present);
  }

  const solved = state => ITEMS.every(item => state.place[item.id] === 'right');

  return { THIEVES, ITEMS, ITEM, other, sum, thieves, bags, initialState, onBoat, onShore, boardingProblem,
           board, leave, crossingProblem, cross, land, problem, solved };
})();

if (typeof module !== 'undefined') {
  module.exports = Rules;
}

if (typeof document !== 'undefined') {
  (() => {
    const SVG = 'http://www.w3.org/2000/svg';
    const scene   = document.getElementById('scene');
    const message = document.getElementById('message');
    const counter = document.getElementById('crossings');

    const factor = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.25 : 1;
    const TIME = { board: 450 * factor, cross: 1600 * factor, land: 500 * factor, run: 1800 * factor };
    const PAN  = { left: -0.6, right: 0.6 };   // the place of a sound between the left and the right speaker

    /* The scene is 1000 units wide: the left shore ends at 320, the right shore starts at 680. */
    const SLOT_X  = [70, 160, 250];          // positions on the left shore; on the right shore, 680 is added
    const THIEF_Y = 405;                     // where the thieves stand
    const BAG_Y   = 500;                     // where the bags lie
    const BOAT_X  = { left: 420, right: 580 };
    const DECK_Y  = 445;
    const SEAT_DX = [-48, 48];
    const BAG_SCALE = { 1000: 1, 700: 0.88, 300: 0.76 };
    const INTRO = 'Click on a thief or a bag of gold to put it on the boat. Click on the boat to cross the river.';

    const nodes = {};                         // the group of every item
    let boatNode, arrowNode, state, busy, over;
    let generation = 0;                       // increased by every reset, so that old animations stop

    const fmt   = n => n.toLocaleString('en-US');
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

    function el(name, attributes = {}, parent = null) {
      const node = document.createElementNS(SVG, name);
      for (const [key, value] of Object.entries(attributes)) {
        node.setAttribute(key, value);
      }
      if (parent) {
        parent.appendChild(node);
      }
      return node;
    }

    function say(text, kind = '') {
      message.textContent = text;
      message.className = kind;
    }

    function drawBackground() {
      const defs = el('defs', {}, scene);
      const sky = el('linearGradient', { id: 'sky', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      el('stop', { offset: 0, 'stop-color': '#9fd3f7' }, sky);
      el('stop', { offset: 1, 'stop-color': '#e6f4fd' }, sky);
      for (const t of Rules.THIEVES) {
        const stripes = el('pattern', { id: `stripes-${t.id}`, width: 8, height: 10,
                                        patternUnits: 'userSpaceOnUse' }, defs);
        el('rect', { width: 8, height: 10, fill: t.color }, stripes);
        el('rect', { y: 6, width: 8, height: 4, fill: '#ffffff', opacity: 0.85 }, stripes);
      }
      el('rect', { y: 110, width: 1000, height: 190, fill: 'url(#sky)' }, scene);
      el('circle', { cx: 880, cy: 170, r: 32, fill: '#ffe082' }, scene);
      for (const [x, y] of [[180, 185], [560, 160]]) {
        const cloud = el('g', { fill: '#ffffff', opacity: 0.9 }, scene);
        el('ellipse', { cx: x, cy: y, rx: 46, ry: 16 }, cloud);
        el('ellipse', { cx: x + 22, cy: y - 12, rx: 26, ry: 16 }, cloud);
        el('ellipse', { cx: x - 20, cy: y - 8, rx: 20, ry: 12 }, cloud);
      }
      el('path', { d: 'M 0 300 Q 150 250 300 290 Q 500 240 700 290 Q 850 250 1000 285 L 1000 300 Z',
                   fill: '#a5d6a7' }, scene);
      el('rect', { x: 0,   y: 300, width: 320, height: 240, fill: '#8bc34a' }, scene);
      el('rect', { x: 680, y: 300, width: 320, height: 240, fill: '#8bc34a' }, scene);
      el('rect', { x: 300, y: 300, width: 20,  height: 240, fill: '#e6cf9a' }, scene);
      el('rect', { x: 680, y: 300, width: 20,  height: 240, fill: '#e6cf9a' }, scene);
      el('rect', { x: 320, y: 300, width: 360, height: 240, fill: '#4f9fdc' }, scene);
      el('text', { x: 160, y: 530, class: 'shore-label' }, scene).textContent = 'left shore';
      el('text', { x: 840, y: 530, class: 'shore-label' }, scene).textContent = 'right shore';
    }

    function wavePath(y, from, to) {
      let d = `M ${from} ${y}`;
      for (let x = from; x < to; x += 30) {
        d += ` q 7.5 -5 15 0 q 7.5 5 15 0`;
      }
      return d;
    }

    function drawWater() {
      for (const y of [330, 370, 410]) {
        el('path', { d: wavePath(y, 335, 665), class: 'wave' }, scene);
      }
      el('rect', { x: 320, y: 476, width: 360, height: 64, fill: '#4f9fdc' }, scene);
      for (const y of [478, 505]) {
        el('path', { d: wavePath(y, 320, 680), class: 'wave' }, scene);
      }
    }

    function makeButton(node, label, action) {
      node.setAttribute('tabindex', 0);
      node.setAttribute('role', 'button');
      node.setAttribute('aria-label', label);
      node.addEventListener('click', action);
      node.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          action();
        }
      });
    }

    function drawBoat() {
      boatNode = el('g', { class: 'boat' }, scene);
      el('path', { class: 'hull', d: 'M -100 0 L 100 0 L 80 34 L -80 34 Z' }, boatNode);
      el('rect', { class: 'rim', x: -103, y: -6, width: 206, height: 8, rx: 3 }, boatNode);
      arrowNode = el('path', { class: 'arrow', d: 'M -22 15 L 8 15 L 8 9 L 24 19 L 8 29 L 8 23 L -22 23 Z' },
                     boatNode);
      makeButton(boatNode, 'the boat: cross the river', crossRiver);
    }

    function drawThief(item) {
      const node  = el('g', { class: 'item thief', 'data-id': item.id }, scene);
      const shape = el('g', { class: 'figure' }, node);
      el('rect', { x: -13, y: -44, width: 10, height: 42, rx: 3, fill: '#37474f' }, shape);
      el('rect', { x: 3,   y: -44, width: 10, height: 42, rx: 3, fill: '#37474f' }, shape);
      el('ellipse', { cx: -9, cy: -2, rx: 9, ry: 4, fill: '#212121' }, shape);
      el('ellipse', { cx: 9,  cy: -2, rx: 9, ry: 4, fill: '#212121' }, shape);
      el('rect', { x: -29, y: -94, width: 10, height: 40, rx: 5, fill: item.color }, shape);
      el('rect', { x: 19,  y: -94, width: 10, height: 40, rx: 5, fill: item.color }, shape);
      el('rect', { x: -21, y: -98, width: 42, height: 60, rx: 10, fill: `url(#stripes-${item.id})` }, shape);
      el('circle', { cy: -115, r: 17, fill: '#f1c27d' }, shape);
      el('path', { d: 'M -17 -117 A 17 17 0 0 1 17 -117 Z', fill: '#263238' }, shape);
      el('rect', { x: -18, y: -117, width: 36, height: 9, rx: 4, fill: '#111111' }, shape);
      el('circle', { cx: -7, cy: -112.5, r: 2.6, fill: '#ffffff' }, shape);
      el('circle', { cx: 7,  cy: -112.5, r: 2.6, fill: '#ffffff' }, shape);
      el('path', { d: 'M -5 -103 Q 0 -100 5 -103', fill: 'none', stroke: '#6d4c41', 'stroke-width': 1.5 },
         shape);
      el('text', { y: -152, class: 'name' }, shape).textContent = item.name;
      el('text', { y: -139, class: 'gold' }, shape).textContent = `owns ${fmt(item.gold)}`;
      return node;
    }

    function drawBag(item) {
      const node  = el('g', { class: 'item bag', 'data-id': item.id }, scene);
      const shape = el('g', { class: 'figure' }, node);
      const k = BAG_SCALE[item.gold];
      const sack = el('g', { transform: `scale(${k})` }, shape);
      el('path', { class: 'sack', d: 'M -24 0 C -36 -16 -30 -38 -11 -46 L -16 -58 Q -8 -52 -4 -56 '
                                     + 'Q 0 -62 4 -56 Q 8 -52 16 -58 L 11 -46 C 30 -38 36 -16 24 0 Q 0 5 -24 0 Z' },
         sack);
      el('rect', { x: -13, y: -50, width: 26, height: 6, rx: 2, fill: item.color }, sack);
      el('text', { y: -17 * k, class: 'amount' }, shape).textContent = fmt(item.gold);
      return node;
    }

    function target(id) {
      const item = Rules.ITEM[id];
      const place = state.place[id];
      if (place === 'boat') {
        return [BOAT_X[state.boat] + SEAT_DX[state.seats.indexOf(id)], DECK_Y];
      }
      const y = item.kind === 'thief' ? THIEF_Y : BAG_Y;
      if (place === 'gone-left') {
        return [-140, y];
      }
      if (place === 'gone-right') {
        return [1140, y];
      }
      return [SLOT_X[item.index] + (place === 'left' ? 0 : 680), y];
    }

    function move(node, x, y, duration) {
      node.style.transitionDuration = `${duration}ms`;
      node.style.transform = `translate(${x}px, ${y}px)`;
    }

    /* Moves the given items, and the boat if withBoat is true, to their places in the current state. */
    function show(ids, duration, withBoat = false) {
      for (const id of ids) {
        move(nodes[id], ...target(id), duration);
      }
      if (withBoat) {
        move(boatNode, BOAT_X[state.boat], DECK_Y, duration);
      }
      counter.textContent = state.crossings;
    }

    /* The arrow on the boat shows the direction of the next crossing. */
    function pointArrow() {
      arrowNode.setAttribute('transform', state.boat === 'left' ? '' : 'scale(-1, 1)');
    }

    function clickItem(id) {
      if (busy || over) {
        return;
      }
      if (state.place[id] === 'boat') {
        Rules.leave(state, id);
      } else {
        const reason = Rules.boardingProblem(state, id);
        if (reason) {
          say(reason);
          return;
        }
        Rules.board(state, id);
      }
      Sounds.load(Rules.ITEM[id].kind !== 'thief');
      say('');
      show([id], TIME.board);
    }

    async function runAway(side, ids, run) {
      over = true;
      const thieves = Rules.thieves(ids);
      const owned = Rules.sum(thieves);
      const total = Rules.sum(Rules.bags(ids));
      for (const id of ids) {
        state.place[id] = `gone-${side}`;
      }
      for (const id of thieves) {
        nodes[id].classList.add('running');
      }
      Sounds.escape(TIME.run / 1000 + 0.6, thieves.length, PAN[side], side === 'left' ? -1 : 1);
      show(ids, TIME.run);
      await sleep(TIME.run);
      if (run !== generation) {
        return;
      }
      const names = thieves.map(id => Rules.ITEM[id].name);
      const text = names.length === 1
        ? `${names[0]} owns ${fmt(owned)} gold coins, but is left on the ${side} shore with ${fmt(total)}. `
          + `${names[0]} takes the gold and runs away.`
        : `${names.join(' and ')} own ${fmt(owned)} gold coins together, but are left on the ${side} shore `
          + `with ${fmt(total)}. They take the gold and run away.`;
      say(`${text} Press “Reset” to try again.`, 'bad');
    }

    async function crossRiver() {
      if (busy || over) {
        return;
      }
      const reason = Rules.crossingProblem(state);
      if (reason) {
        say(reason);
        return;
      }
      const run = generation;
      busy = true;
      say('');
      const from = state.boat;
      const passengers = Rules.onBoat(state);
      Rules.cross(state);
      Sounds.engine(TIME.cross / 1000, PAN[from], PAN[state.boat]);
      show(passengers, TIME.cross, true);
      const behind = Rules.onShore(state, from);
      const escape = Rules.problem(behind)
        ? sleep(0.3 * TIME.cross).then(() => run === generation && runAway(from, behind, run))
        : null;
      await sleep(TIME.cross);
      if (run !== generation) {
        return;
      }
      Rules.land(state);
      pointArrow();
      show(passengers, TIME.land);
      await sleep(TIME.land);
      if (run !== generation) {
        return;
      }
      const there = Rules.onShore(state, state.boat);
      if (escape) {
        await escape;
      } else if (Rules.problem(there)) {
        await runAway(state.boat, there, run);
      } else if (Rules.solved(state)) {
        over = true;
        for (const t of Rules.THIEVES) {
          nodes[t.id].classList.add('cheering');
        }
        Sounds.fanfare();
        say(`All three thieves have crossed the river with their gold in ${state.crossings} crossings. `
            + 'Well done!', 'good');
      }
      if (run === generation) {
        busy = false;
      }
    }

    function reset() {
      generation += 1;
      Sounds.silence();
      state = Rules.initialState();
      busy = false;
      over = false;
      for (const node of Object.values(nodes)) {
        node.classList.remove('running', 'cheering');
      }
      show(Rules.ITEMS.map(item => item.id), 0, true);
      pointArrow();
      say(INTRO);
    }

    drawBackground();
    drawBoat();
    drawWater();
    for (const item of Rules.ITEMS) {
      nodes[item.id] = item.kind === 'thief' ? drawThief(item) : drawBag(item);
      const label = item.kind === 'thief'
        ? `${item.name}, who owns ${fmt(item.gold)} gold coins`
        : `${item.name} with ${fmt(item.gold)} gold coins`;
      makeButton(nodes[item.id], label, () => clickItem(item.id));
    }
    document.getElementById('reset').addEventListener('click', reset);
    Sound.button(document.getElementById('sound'));
    reset();
  })();
}
