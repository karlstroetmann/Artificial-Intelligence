/* The Missionaries and Cannibals Puzzle: an animation for the lecture on Artificial Intelligence.

   The rules are those of the first example in Chapter 2 of the lecture notes (Figure 2.2):
   - The boat carries one or two persons; both the missionaries and the cannibals can row it.
   - After every crossing, both shores are checked.  If there is at least one missionary on a shore and the
     cannibals on this shore outnumber the missionaries there, the missionaries have a problem: the cannibals
     put them on the grill.

   The object Rules contains the rules and does not depend on the browser, so that it can be tested with
   Node.js.  The rest of the script draws the scene and reacts to the clicks.
*/
'use strict';

const Rules = (() => {
  const SKIN = ['#ffdbac', '#8d5524', '#e0ac69', '#c68642', '#f1c27d', '#a1665e'];
  /* The index of a person is its position on the shore. */
  const PEOPLE = [
    ...[0, 1, 2].map(index => ({ id: `M${index + 1}`, kind: 'missionary', index, skin: SKIN[index] })),
    ...[0, 1, 2].map(index => ({ id: `C${index + 1}`, kind: 'cannibal', index, skin: SKIN[index + 3] })),
  ];
  const PERSON = Object.fromEntries(PEOPLE.map(person => [person.id, person]));

  const other        = side => side === 'west' ? 'east' : 'west';
  const missionaries = ids => ids.filter(id => PERSON[id].kind === 'missionary');
  const cannibals    = ids => ids.filter(id => PERSON[id].kind === 'cannibal');

  /* A state stores the place of every person ('west', 'east', or 'boat'), the side of the boat, the persons
     on the two seats of the boat (null for an empty seat), and the number of crossings. */
  function initialState() {
    return { place: Object.fromEntries(PEOPLE.map(person => [person.id, 'west'])), boat: 'west',
             seats: [null, null], crossings: 0 };
  }

  const onBoat  = state => state.seats.filter(id => id !== null);
  const onShore = (state, side) => PEOPLE.map(person => person.id).filter(id => state.place[id] === side);

  /* The reason why the person id cannot get on the boat, or '' if it can. */
  function boardingProblem(state, id) {
    if (state.place[id] !== state.boat) {
      return 'The boat is on the other side of the river.';
    }
    if (onBoat(state).length >= 2) {
      return 'The boat can carry at most two persons.';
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
    return onBoat(state).length === 0
      ? 'Somebody has to row the boat: put a missionary or a cannibal on it.' : '';
  }

  function cross(state) {
    state.boat = other(state.boat);
    state.crossings += 1;
  }

  /* The persons on the boat go ashore. */
  function land(state) {
    for (const id of onBoat(state)) {
      state.place[id] = state.boat;
    }
    state.seats = [null, null];
  }

  /* True if the missionaries among the persons ids are outnumbered by the cannibals among them. */
  function problem(ids) {
    const m = missionaries(ids).length;
    return m > 0 && cannibals(ids).length > m;
  }

  const solved = state => PEOPLE.every(person => state.place[person.id] === 'east');

  return { PEOPLE, PERSON, other, missionaries, cannibals, initialState, onBoat, onShore, boardingProblem,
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
    const TIME = { board: 450 * factor, cross: 1600 * factor, land: 500 * factor, grill: 900 * factor,
                   baptism: 900 * factor };

    /* The scene is 1000 units wide: the western shore ends at 320, the eastern shore starts at 680. */
    const SHORE_X = { west: 0, east: 680 };
    const BACK_X  = [60, 150, 240];         // the missionaries, relative to the shore
    const FRONT_X = [95, 185, 275];         // the cannibals, relative to the shore
    const BACK_Y  = 398;
    const FRONT_Y = 524;
    const BOAT_X  = { west: 420, east: 580 };
    const DECK_Y  = 445;
    const SEAT_DX = [-48, 48];
    const GRATE_Y = 470;
    const SHORE_NAME = { west: 'western', east: 'eastern' };
    const PAN    = { west: -0.6, east: 0.6 };   // the place of a sound between the left and the right speaker
    const FIRE   = 8;                           // the fire burns for 8 seconds
    const NUMBER = ['no', 'one', 'two', 'three'];
    const SHIRT  = ['#7b1fa2', '#00897b', '#ef6c00'];
    const HAIR   = ['#5d4037', null, '#9e9e9e'];
    const INTRO  = 'Click on a missionary or a cannibal to put them on the boat. Click on the boat to cross '
                 + 'the river.';

    const nodes = {};                         // the group of every person
    const scenePlace = {};                    // places on and around the grill, which override the state
    let boatNode, arrowNode, grillNode, state, busy, over;
    let generation = 0;                       // increased by every reset, so that old animations stop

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
      el('rect', { x: 0,   y: 300, width: 320, height: 265, fill: '#8bc34a' }, scene);
      el('rect', { x: 680, y: 300, width: 320, height: 265, fill: '#8bc34a' }, scene);
      el('rect', { x: 300, y: 300, width: 20,  height: 265, fill: '#e6cf9a' }, scene);
      el('rect', { x: 680, y: 300, width: 20,  height: 265, fill: '#e6cf9a' }, scene);
      el('rect', { x: 320, y: 300, width: 360, height: 265, fill: '#4f9fdc' }, scene);
      el('text', { x: 160, y: 553, class: 'shore-label' }, scene).textContent = 'western shore';
      el('text', { x: 840, y: 553, class: 'shore-label' }, scene).textContent = 'eastern shore';
    }

    function wavePath(y, from, to) {
      let d = `M ${from} ${y}`;
      for (let x = from; x < to; x += 30) {
        d += ' q 7.5 -5 15 0 q 7.5 5 15 0';
      }
      return d;
    }

    function drawWater() {
      for (const y of [330, 370, 410]) {
        el('path', { d: wavePath(y, 335, 665), class: 'wave' }, scene);
      }
      el('rect', { x: 320, y: 476, width: 360, height: 89, fill: '#4f9fdc' }, scene);
      for (const y of [478, 505, 532]) {
        el('path', { d: wavePath(y, 320, 680), class: 'wave' }, scene);
      }
    }

    /* The grill is drawn relative to the left end of a shore; it is moved to the shore where it is needed. */
    function drawGrill() {
      grillNode = el('g', { class: 'grill' }, scene);
      for (const [x1, x2] of [[68, 58], [252, 262]]) {
        el('line', { x1, y1: GRATE_Y + 4, x2, y2: 522, class: 'grill-leg' }, grillNode);
      }
      el('rect', { x: 95, y: 510, width: 130, height: 8, rx: 3, fill: '#6d4c41', transform: 'rotate(4 160 514)' },
         grillNode);
      el('rect', { x: 95, y: 510, width: 130, height: 8, rx: 3, fill: '#5d4037', transform: 'rotate(-4 160 514)' },
         grillNode);
      for (const [i, x] of [85, 115, 145, 175, 205, 235].entries()) {
        const place = el('g', { transform: `translate(${x} 514)` }, grillNode);
        el('path', { class: 'flame outer', d: 'M -15 0 Q -20 -26 0 -58 Q 20 -26 15 0 Z',
                     style: `animation-delay: ${-0.07 * i}s` }, place);
        el('path', { class: 'flame inner', d: 'M -8 0 Q -10 -16 0 -34 Q 10 -16 8 0 Z',
                     style: `animation-delay: ${-0.11 * i}s` }, place);
      }
      el('rect', { x: 52, y: GRATE_Y - 3, width: 216, height: 6, rx: 2, class: 'grate' }, grillNode);
      for (let x = 60; x <= 260; x += 16) {
        el('line', { x1: x, y1: GRATE_Y - 6, x2: x, y2: GRATE_Y + 6, class: 'grate-bar' }, grillNode);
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

    /* The head and the face of a person, in the style of paper cut-outs. */
    function drawHead(shape, person, mouth) {
      el('ellipse', { cy: -70, rx: 26, ry: 24, fill: person.skin }, shape);
      el('ellipse', { cx: -8, cy: -72, rx: 8.5, ry: 10, class: 'eye' }, shape);
      el('ellipse', { cx: 8,  cy: -72, rx: 8.5, ry: 10, class: 'eye' }, shape);
      el('circle', { cx: -4, cy: -71, r: 2.3, fill: '#111111' }, shape);
      el('circle', { cx: 4,  cy: -71, r: 2.3, fill: '#111111' }, shape);
      el('path', { d: mouth, class: 'mouth' }, shape);
    }

    function drawMissionary(person) {
      const node  = el('g', { class: 'person missionary', 'data-id': person.id }, scene);
      const shape = el('g', { class: 'figure' }, node);
      el('ellipse', { cx: -10, cy: -3, rx: 9, ry: 4, fill: '#3e2723' }, shape);
      el('ellipse', { cx: 10,  cy: -3, rx: 9, ry: 4, fill: '#3e2723' }, shape);
      el('path', { d: 'M -20 -48 L 20 -48 Q 27 -22 26 -4 L -26 -4 Q -27 -22 -20 -48 Z', fill: '#212121' }, shape);
      el('circle', { cx: -27, cy: -28, r: 6.5, fill: person.skin }, shape);
      el('circle', { cx: 27,  cy: -28, r: 6.5, fill: person.skin }, shape);
      el('rect', { x: -2, y: -38, width: 4, height: 15, fill: '#fbc02d' }, shape);
      el('rect', { x: -6, y: -34, width: 12, height: 4, fill: '#fbc02d' }, shape);
      drawHead(shape, person, 'M -6 -55 Q 0 -52 6 -55');
      el('rect', { x: -6, y: -49, width: 12, height: 5, fill: '#ffffff' }, shape);
      const hair = HAIR[person.index];
      if (hair) {
        el('path', { d: 'M -25 -78 A 26 24 0 0 1 25 -78 Q 0 -86 -25 -78 Z', fill: hair }, shape);
      }
      return node;
    }

    function drawCannibal(person) {
      const node  = el('g', { class: 'person cannibal', 'data-id': person.id }, scene);
      const shape = el('g', { class: 'figure' }, node);
      el('rect', { x: -14, y: -14, width: 11, height: 11, fill: '#5d4037' }, shape);
      el('rect', { x: 3,   y: -14, width: 11, height: 11, fill: '#5d4037' }, shape);
      el('ellipse', { cx: -10, cy: -3, rx: 9, ry: 4, fill: '#3e2723' }, shape);
      el('ellipse', { cx: 10,  cy: -3, rx: 9, ry: 4, fill: '#3e2723' }, shape);
      el('path', { d: 'M -20 -48 L 20 -48 Q 26 -28 24 -12 L -24 -12 Q -26 -28 -20 -48 Z',
                   fill: SHIRT[person.index] }, shape);
      el('path', { d: 'M -13 -40 L 13 -40 L 15 -13 L -15 -13 Z', fill: '#ffffff' }, shape);
      const fork = el('g', { class: 'fork' }, shape);
      el('line', { x1: 27, y1: -60, x2: 27, y2: -18 }, fork);
      el('path', { d: 'M 21 -70 L 21 -60 L 33 -60 L 33 -70 M 27 -70 L 27 -60' }, fork);
      el('circle', { cx: -27, cy: -28, r: 6.5, fill: person.skin }, shape);
      el('circle', { cx: 27,  cy: -28, r: 6.5, fill: person.skin }, shape);
      drawHead(shape, person, 'M -9 -57 Q 0 -50 9 -57');
      const hat = el('g', { class: 'hat' }, shape);
      el('circle', { cx: -11, cy: -104, r: 10 }, hat);
      el('circle', { cx: 11,  cy: -104, r: 10 }, hat);
      el('circle', { cx: 0,   cy: -109, r: 12 }, hat);
      el('rect', { x: -17, y: -99, width: 34, height: 10, rx: 2 }, hat);
      el('ellipse', { cy: -104, rx: 17, ry: 5, class: 'halo' }, shape);
      const drops = el('g', { class: 'drops' }, shape);
      for (const [x, y] of [[-9, -128], [0, -138], [9, -126]]) {
        el('ellipse', { cx: x, cy: y, rx: 2.5, ry: 4 }, drops);
      }
      return node;
    }

    function target(id) {
      if (scenePlace[id]) {
        return scenePlace[id];
      }
      const person = Rules.PERSON[id];
      const place = state.place[id];
      if (place === 'boat') {
        return { x: BOAT_X[state.boat] + SEAT_DX[state.seats.indexOf(id)], y: DECK_Y, angle: 0 };
      }
      const x0 = SHORE_X[place];
      return person.kind === 'missionary'
        ? { x: x0 + BACK_X[person.index],  y: BACK_Y,  angle: 0 }
        : { x: x0 + FRONT_X[person.index], y: FRONT_Y, angle: 0 };
    }

    function move(node, { x, y, angle }, duration) {
      node.style.transitionDuration = `${duration}ms`;
      node.style.transform = `translate(${x}px, ${y}px) rotate(${angle}deg)`;
    }

    /* Moves the given persons, and the boat if withBoat is true, to their places. */
    function show(ids, duration, withBoat = false) {
      for (const id of ids) {
        move(nodes[id], target(id), duration);
      }
      if (withBoat) {
        move(boatNode, { x: BOAT_X[state.boat], y: DECK_Y, angle: 0 }, duration);
      }
      counter.textContent = state.crossings;
    }

    /* The arrow on the boat shows the direction of the next crossing. */
    function pointArrow() {
      arrowNode.setAttribute('transform', state.boat === 'west' ? '' : 'scale(-1, 1)');
    }

    function clickPerson(id) {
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
      say('');
      show([id], TIME.board);
    }

    /* The cannibals on the shore side put the missionaries there on the grill. */
    async function grill(side, ids, run) {
      over = true;
      const x0 = SHORE_X[side];
      const victims = Rules.missionaries(ids);
      const eaters  = Rules.cannibals(ids);
      const centers = victims.length === 1 ? [160] : [110, 212];
      victims.forEach((id, k) => {
        scenePlace[id] = { x: x0 + centers[k] + 47, y: GRATE_Y - 27, angle: -90 };
      });
      eaters.forEach((id, k) => {
        scenePlace[id] = { x: x0 + [60, 160, 260][k], y: BACK_Y, angle: 0 };
      });
      grillNode.style.transform = `translate(${x0}px, 0px)`;
      grillNode.classList.add('lit');
      Sounds.fire(FIRE, PAN[side]);
      show(ids, TIME.grill);
      await sleep(TIME.grill);
      if (run !== generation) {
        return;
      }
      for (const id of victims) {
        nodes[id].classList.add('roasting');
      }
      Sounds.screams(victims.length, PAN[side]);
      for (const id of eaters) {
        nodes[id].classList.add('cheering');
      }
      const m = victims.length;
      const text = `On the ${SHORE_NAME[side]} shore, ${NUMBER[m]} ${m === 1 ? 'missionary is' : 'missionaries are'} `
                 + `left with ${NUMBER[eaters.length]} cannibals. The cannibals put `
                 + `${m === 1 ? 'the missionary' : 'the missionaries'} on the grill.`;
      say(`${text} Press “Reset” to try again.`, 'bad');
    }

    /* The missionaries baptize the cannibals, one after the other. */
    async function baptize(run) {
      over = true;
      Sounds.bells();
      for (const person of Rules.PEOPLE) {
        if (person.kind === 'missionary') {
          nodes[person.id].classList.add('cheering');
        }
      }
      for (const person of Rules.PEOPLE) {
        if (person.kind === 'cannibal') {
          nodes[person.id].classList.add('baptized');
          await sleep(TIME.baptism);
          if (run !== generation) {
            return;
          }
        }
      }
      say(`Everybody has crossed the river in ${state.crossings} crossings, and the missionaries baptize the `
          + 'cannibals. Well done!', 'good');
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
      const trouble = Rules.problem(behind)
        ? sleep(0.3 * TIME.cross).then(() => run === generation && grill(from, behind, run))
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
      if (trouble) {
        await trouble;
      } else if (Rules.problem(there)) {
        await grill(state.boat, there, run);
      } else if (Rules.solved(state)) {
        await baptize(run);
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
      for (const id of Object.keys(scenePlace)) {
        delete scenePlace[id];
      }
      for (const node of Object.values(nodes)) {
        node.classList.remove('roasting', 'cheering', 'baptized');
      }
      grillNode.classList.remove('lit');
      show(Rules.PEOPLE.map(person => person.id), 0, true);
      pointArrow();
      say(INTRO);
    }

    drawBackground();
    drawGrill();
    drawBoat();
    drawWater();
    for (const person of Rules.PEOPLE) {
      const missionary = person.kind === 'missionary';
      nodes[person.id] = missionary ? drawMissionary(person) : drawCannibal(person);
      makeButton(nodes[person.id], `${person.kind} ${person.index + 1}`, () => clickPerson(person.id));
    }
    document.getElementById('reset').addEventListener('click', reset);
    const soundButton = document.getElementById('sound');
    const showSound = () => {
      soundButton.textContent = Sounds.isOn() ? 'Sound: on' : 'Sound: off';
    };
    soundButton.addEventListener('click', () => {
      Sounds.setOn(!Sounds.isOn());
      showSound();
    });
    showSound();
    reset();
  })();
}
