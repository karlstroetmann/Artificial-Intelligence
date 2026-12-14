/* Search Algorithms: an animation for the lecture on Artificial Intelligence.

   The animation runs the search algorithms of Chapter 2 of the lecture notes on a grid.  Every algorithm
   follows the listing of the lecture notes; only bidirectional A* follows the notebook
   12-Bidirectional-A-Star-Search.  While an algorithm runs, it records a trace: for every step the cells whose
   colour changes, and the data for the description of the step.  The animation then moves forwards and
   backwards through this trace.

   The object Search contains the grids, the algorithms, and the traces and does not depend on the browser, so
   that it can be tested with Node.js.  The rest of the script draws the grid and reacts to the controls.
*/
'use strict';

const Search = (() => {
  const DENSITY   = 0.3;          // the probability that a cell is an obstacle
  const MAX_STEPS = 100000;       // a search is stopped after this many steps
  const FREE = 0, FRONTIER = 1, VISITED = 2, PATH = 3;
  const KINDS = ['free', 'frontier', 'visited', 'path'];

  /* A grid of size n has the cells (x, y) with 0 <= x, y <= n.  The cell (x, y) is stored at the index
     y * (n + 1) + x; wall[i] is 1 if the cell i is an obstacle.  The start is (0, 0), the goal is (n, n). */
  const START = 0;
  const goalOf = grid => grid.size * grid.size - 1;
  const xy     = (grid, i) => [i % grid.size, Math.floor(i / grid.size)];

  /* The free cells to the right, below, to the left, and above the cell s. */
  function nextStates(grid, s) {
    const [x, y] = xy(grid, s);
    const result = [];
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const u = x + dx;
      const v = y + dy;
      if (0 <= u && u < grid.size && 0 <= v && v < grid.size && !grid.wall[v * grid.size + u]) {
        result.push(v * grid.size + u);
      }
    }
    return result;
  }

  /* The Manhattan distance, which is the heuristic of the informed searches. */
  function manhattan(grid, a, b) {
    const [xa, ya] = xy(grid, a);
    const [xb, yb] = xy(grid, b);
    return Math.abs(xa - xb) + Math.abs(ya - yb);
  }

  function pathTo(state, parent) {
    const path = [state];
    while (parent.get(state) !== state) {
      state = parent.get(state);
      path.unshift(state);
    }
    return path;
  }

  /* A priority queue of pairs (prio, Path) that are ordered as Python orders them: by the priority, and paths
     with the same priority lexicographically.  Therefore, the paths leave the queue in the same order as they
     leave the queue of heapq in the lecture notes. */
  function less(a, b) {
    if (a.prio !== b.prio) {
      return a.prio < b.prio;
    }
    const n = Math.min(a.path.length, b.path.length);
    for (let i = 0; i < n; i++) {
      if (a.path[i] !== b.path[i]) {
        return a.path[i] < b.path[i];
      }
    }
    return a.path.length < b.path.length;
  }

  class Heap {
    constructor() {
      this.heap = [];
    }
    get size() {
      return this.heap.length;
    }
    peek() {
      return this.heap[0];
    }
    push(entry) {
      const h = this.heap;
      h.push(entry);
      for (let i = h.length - 1; i > 0;) {
        const p = (i - 1) >> 1;
        if (!less(h[i], h[p])) {
          break;
        }
        [h[i], h[p]] = [h[p], h[i]];
        i = p;
      }
    }
    pop() {
      const h = this.heap;
      const top = h[0];
      const last = h.pop();
      if (h.length > 0) {
        h[0] = last;
        for (let i = 0; ;) {
          const l = 2 * i + 1;
          const r = l + 1;
          let m = i;
          if (l < h.length && less(h[l], h[m])) {
            m = l;
          }
          if (r < h.length && less(h[r], h[m])) {
            m = r;
          }
          if (m === i) {
            break;
          }
          [h[i], h[m]] = [h[m], h[i]];
          i = m;
        }
      }
      return top;
    }
  }

  /* The recorder of a trace.  set(cell, kind) changes the colour of a cell, and step(info) ends a step.  The
     search is stopped when step returns true. */
  class Stop extends Error {}

  function recorder(grid) {
    const kind = new Uint8Array(grid.wall.length);
    const steps = [];
    let changes = [];
    return {
      kind,
      steps,
      set(cell, k) {
        const old = kind[cell];
        if (old !== k) {
          changes.push(cell, old, k);
          kind[cell] = k;
        }
      },
      step(info) {
        steps.push({ changes, info });
        changes = [];
        if (steps.length > MAX_STEPS) {
          throw new Stop();
        }
      },
      /* The last step shows the path in red. */
      found(path, info) {
        for (const cell of path) {
          this.set(cell, PATH);
        }
        steps.push({ changes, info: { ...info, end: 'found', length: path.length - 1 } });
        changes = [];
        return path;
      },
      end(info) {
        steps.push({ changes, info });
        changes = [];
        return null;
      },
    };
  }

  /* The algorithms.  Each one gets the grid, the function next that computes the neighbours of a state, and
     the recorder rec, and returns the path that it finds, or null. */

  /* Figure 2.6.  The last picture is drawn as by search_show in the notebook 04-Breadth-First-Search. */
  function bfs(grid, next, rec) {
    const goal = goalOf(grid);
    let Frontier = new Set([START]);
    const Visited = new Set();
    const Parent = new Map([[START, START]]);
    rec.set(START, FRONTIER);
    rec.step({ frontier: 1, visited: 0 });
    while (Frontier.size > 0) {
      const NewFrontier = new Set();
      for (const s of Frontier) {
        for (const ns of next(s)) {
          if (!Visited.has(ns) && !Frontier.has(ns)) {
            NewFrontier.add(ns);
            Parent.set(ns, s);
            if (ns === goal) {
              Frontier.forEach(v => rec.set(v, VISITED));
              NewFrontier.forEach(v => rec.set(v, FRONTIER));
              return rec.found(pathTo(goal, Parent), { visited: Visited.size + Frontier.size });
            }
          }
        }
      }
      for (const s of Frontier) {
        Visited.add(s);
        rec.set(s, VISITED);
      }
      Frontier = NewFrontier;
      Frontier.forEach(s => rec.set(s, FRONTIER));
      if (Frontier.size === 0) {
        return rec.end({ end: 'empty' });
      }
      rec.step({ frontier: Frontier.size, visited: Visited.size });
    }
    return null;
  }

  /* Figure 2.9. */
  function bfsQueue(grid, next, rec) {
    const goal = goalOf(grid);
    const Frontier = [START];
    let head = 0;
    const Parent = new Map([[START, START]]);
    rec.set(START, FRONTIER);
    rec.step({ frontier: 1 });
    while (head < Frontier.length) {
      const state = Frontier[head++];
      rec.set(state, VISITED);
      if (state === goal) {
        return rec.found(pathTo(state, Parent), { state, visited: head });
      }
      let added = 0;
      for (const ns of next(state)) {
        if (!Parent.has(ns)) {
          Parent.set(ns, state);
          Frontier.push(ns);
          rec.set(ns, FRONTIER);
          added += 1;
        }
      }
      rec.step({ state, added, frontier: Frontier.length - head });
    }
    return rec.end({ end: 'empty' });
  }

  /* Figure 2.10. */
  function dfsStack(grid, next, rec) {
    const goal = goalOf(grid);
    const Stack = [START];
    const Parent = new Map([[START, START]]);
    rec.set(START, FRONTIER);
    rec.step({ frontier: 1 });
    while (Stack.length > 0) {
      const state = Stack.pop();
      rec.set(state, VISITED);
      let added = 0;
      for (const ns of next(state)) {
        if (!Parent.has(ns)) {
          Parent.set(ns, state);
          if (ns === goal) {
            return rec.found(pathTo(goal, Parent), { state });
          }
          Stack.push(ns);
          rec.set(ns, FRONTIER);
          added += 1;
        }
      }
      rec.step({ state, added, frontier: Stack.length });
    }
    return rec.end({ end: 'empty' });
  }

  /* A recursive depth first search from the start, as used by the functions dfs (Figure 2.11), dls (Figure
     2.12), and dl_search (Figure 2.24).  The recursion is simulated with a stack of frames, since the paths
     can be longer than the stack of JavaScript.  call(ns, Path) is the check at the start of a call with the
     state ns: it returns 'goal', 'leaf' if the call returns at once, a number if the call is cut off and returns
     this number, or 'go' if the call loops over the neighbours of ns.  The result is the path to the goal, or
     the smallest number returned by a call of the first frame. */
  function recursive(grid, next, rec, call, info) {
    const goal = goalOf(grid);
    const Path = [START];
    const onPath = new Uint8Array(grid.wall.length);
    onPath[START] = 1;
    const frames = [{ next: next(START), i: 0, smallest: Infinity }];
    while (frames.length > 0) {
      const frame = frames[frames.length - 1];
      if (frame.i < frame.next.length) {
        const ns = frame.next[frame.i++];
        if (onPath[ns]) {
          continue;
        }
        const check = call(ns, Path.length + 1);
        if (typeof check === 'number') {             // the call is cut off
          frame.smallest = Math.min(frame.smallest, check);
          continue;
        }
        Path.push(ns);
        onPath[ns] = 1;
        rec.set(ns, FRONTIER);
        if (ns === goal) {
          return Path.slice();
        }
        if (check === 'leaf') {
          rec.step(info(ns, Path.length - 1));
          Path.pop();
          onPath[ns] = 0;
          rec.set(ns, VISITED);
          continue;
        }
        frames.push({ next: next(ns), i: 0, smallest: Infinity });
        rec.step(info(ns, Path.length - 1));
      } else {
        frames.pop();
        if (frames.length === 0) {
          return frame.smallest;
        }
        const top = frames[frames.length - 1];
        top.smallest = Math.min(top.smallest, frame.smallest);
        const s = Path.pop();
        onPath[s] = 0;
        rec.set(s, VISITED);
      }
    }
    return null;
  }

  /* Clears the colours of the last iteration of iterative deepening. */
  function clear(rec) {
    rec.kind.forEach((k, cell) => {
      if (k !== FREE) {
        rec.set(cell, FREE);
      }
    });
  }

  /* Figure 2.11. */
  function dfs(grid, next, rec) {
    rec.set(START, FRONTIER);
    rec.step({ state: START, depth: 0 });
    const result = recursive(grid, next, rec, () => 'go', (state, depth) => ({ state, depth }));
    return Array.isArray(result) ? rec.found(result, {}) : rec.end({ end: 'exhausted' });
  }

  /* Figure 2.12. */
  function iterativeDeepening(grid, next, rec) {
    for (let limit = 1; ; limit++) {
      clear(rec);
      rec.set(START, FRONTIER);
      rec.step({ state: START, depth: 0, limit, first: true });
      if (limit === 1) {
        continue;                                    // dls returns at once, since len(Path) == limit
      }
      const result = recursive(grid, next, rec, (ns, length) => length === limit ? 'leaf' : 'go',
                               (state, depth) => ({ state, depth, limit }));
      if (Array.isArray(result)) {
        return rec.found(result, { limit });
      }
      if (limit > grid.wall.length) {
        return rec.end({ end: 'exhausted' });
      }
    }
  }

  /* Figure 2.24. */
  function idaStar(grid, next, rec) {
    const goal = goalOf(grid);
    const h = s => manhattan(grid, s, goal);
    let limit = h(START);
    for (;;) {
      clear(rec);
      rec.set(START, FRONTIER);
      rec.step({ state: START, depth: 0, total: h(START), limit, first: true });
      const result = recursive(grid, next, rec,
                               (ns, length) => length - 1 + h(ns) > limit ? length - 1 + h(ns) : 'go',
                               (state, depth) => ({ state, depth, total: depth + h(state), limit }));
      if (Array.isArray(result)) {
        return rec.found(result, { limit });
      }
      if (result === Infinity) {
        return rec.end({ end: 'exhausted' });
      }
      limit = result;
    }
  }

  /* Figures 2.15, 2.16, and 2.17. */
  function bidirectionalBfs(grid, next, rec) {
    const goal = goalOf(grid);
    const FrontierA = new Set([START]);
    const ParentA = new Map([[START, START]]);
    const FrontierB = new Set([goal]);
    const ParentB = new Map([[goal, goal]]);
    const combinePaths = (state, PA, PB) => pathTo(state, PA).slice(0, -1).concat(pathTo(state, PB).reverse());
    function bfsOneStep(Frontier, PA, PB) {
      const NewFrontier = new Set();
      for (const s of Frontier) {
        for (const ns of next(s)) {
          if (!PA.has(ns)) {
            NewFrontier.add(ns);
            PA.set(ns, s);
            if (PB.has(ns)) {
              NewFrontier.forEach(v => rec.set(v, FRONTIER));
              return combinePaths(ns, PA, PB);
            }
          }
        }
      }
      Frontier.forEach(s => rec.set(s, VISITED));
      Frontier.clear();
      NewFrontier.forEach(s => {
        Frontier.add(s);
        rec.set(s, FRONTIER);
      });
      return null;
    }
    rec.set(START, FRONTIER);
    rec.set(goal, FRONTIER);
    rec.step({ a: 1, b: 1 });
    while (FrontierA.size > 0 && FrontierB.size > 0) {
      let Path = bfsOneStep(FrontierA, ParentA, ParentB);
      if (Path) {
        return rec.found(Path, { side: 'A' });
      }
      rec.step({ side: 'A', a: FrontierA.size, b: FrontierB.size });
      Path = bfsOneStep(FrontierB, ParentB, ParentA);
      if (Path) {
        return rec.found(Path.reverse(), { side: 'B' });
      }
      rec.step({ side: 'B', a: FrontierA.size, b: FrontierB.size });
    }
    return rec.end({ end: 'empty' });
  }

  /* Best first search (Figure 2.20) and A* (Figure 2.21).  Iterations of the while loop that only remove a
     visited state from PrioQueue are part of the next step. */
  function bestFirst(grid, next, rec, aStar) {
    const goal = goalOf(grid);
    const h = s => manhattan(grid, s, goal);
    const Visited = new Uint8Array(grid.wall.length);
    const queued = new Int32Array(grid.wall.length);   // the number of paths in PrioQueue that end in a cell
    const show = cell => rec.set(cell, Visited[cell] ? VISITED : queued[cell] > 0 ? FRONTIER : FREE);
    const PrioQueue = new Heap();
    PrioQueue.push({ prio: h(START), path: [START] });
    queued[START] += 1;
    show(START);
    let visited = 0;
    rec.step({ queue: 1, visited });
    while (PrioQueue.size > 0) {
      const { prio, path } = PrioQueue.pop();
      const state = path[path.length - 1];
      queued[state] -= 1;
      show(state);
      if (!aStar && state === goal) {
        return rec.found(path, { visited });
      }
      if (Visited[state]) {
        continue;
      }
      if (aStar && state === goal) {
        return rec.found(path, { visited });
      }
      for (const ns of next(state)) {
        if (!Visited[ns]) {
          PrioQueue.push({ prio: aStar ? path.length + h(ns) : h(ns), path: path.concat([ns]) });
          queued[ns] += 1;
          show(ns);
        }
      }
      Visited[state] = 1;
      visited += 1;
      show(state);
      rec.step({ state, prio, queue: PrioQueue.size, visited });
    }
    return rec.end({ end: 'empty' });
  }

  /* Bidirectional A*, as in the notebook 12-Bidirectional-A-Star-Search.  Iterations of the while loop in
     which search_os returns at once, since the state has already been visited, are part of the next step. */
  function bidirectionalAStar(grid, next, rec) {
    const goal = goalOf(grid);
    const h = (s, t) => manhattan(grid, s, t);
    const VisitedA = new Map();
    const VisitedB = new Map();
    const queued = new Int32Array(grid.wall.length);
    const show = cell => rec.set(cell, VisitedA.has(cell) || VisitedB.has(cell) ? VISITED
                                       : queued[cell] > 0 ? FRONTIER : FREE);
    const PrioQueueA = new Heap();
    const PrioQueueB = new Heap();
    PrioQueueA.push({ prio: h(START, goal), path: [START] });
    PrioQueueB.push({ prio: h(goal, START), path: [goal] });
    queued[START] += 1;
    queued[goal] += 1;
    show(START);
    show(goal);
    rec.step({ a: 1, b: 1 });
    function searchOs(PQ, Path, target, VA, VB, side, prio) {
      const state = Path[Path.length - 1];
      if (VA.has(state)) {
        return null;
      }
      if (VB.has(state)) {
        return Path.slice(0, -1).concat(VB.get(state).slice().reverse());
      }
      for (const ns of next(state)) {
        if (!VA.has(ns)) {
          const prio1 = Path.length + h(ns, target);
          const prio2 = 2 * Path.length;
          PQ.push({ prio: Math.max(prio1, prio2), path: Path.concat([ns]) });
          queued[ns] += 1;
          show(ns);
        }
      }
      VA.set(state, Path);
      show(state);
      rec.step({ side, state, prio, a: PrioQueueA.size, b: PrioQueueB.size, visited: VisitedA.size + VisitedB.size });
      return null;
    }
    while (PrioQueueA.size > 0 && PrioQueueB.size > 0) {
      const a = PrioQueueA.peek().prio;
      const b = PrioQueueB.peek().prio;
      if (a <= b) {
        const { path } = PrioQueueA.pop();
        queued[path[path.length - 1]] -= 1;
        show(path[path.length - 1]);
        const Result = searchOs(PrioQueueA, path, goal, VisitedA, VisitedB, 'A', a);
        if (Result) {
          return rec.found(Result, { visited: VisitedA.size + VisitedB.size });
        }
      } else {
        const { path } = PrioQueueB.pop();
        queued[path[path.length - 1]] -= 1;
        show(path[path.length - 1]);
        const Result = searchOs(PrioQueueB, path, START, VisitedB, VisitedA, 'B', b);
        if (Result) {
          return rec.found(Result.reverse(), { visited: VisitedA.size + VisitedB.size });
        }
      }
    }
    return rec.end({ end: 'empty' });
  }

  const ALGORITHMS = {
    'bfs':           { run: bfs, name: 'Breadth first search', figure: '2.6', shortest: true },
    'bfs-queue':     { run: bfsQueue, name: 'Breadth first search with a queue', figure: '2.9', shortest: true },
    'dfs-stack':     { run: dfsStack, name: 'Depth first search with a stack', figure: '2.10' },
    'dfs':           { run: dfs, name: 'Recursive depth first search', figure: '2.11' },
    'id':            { run: iterativeDeepening, name: 'Iterative deepening', figure: '2.12', shortest: true },
    'bidirectional': { run: bidirectionalBfs, name: 'Bidirectional breadth first search', figure: '2.15–2.17' },
    'best-first':    { run: (g, n, r) => bestFirst(g, n, r, false), name: 'Best first search', figure: '2.20' },
    'a-star':        { run: (g, n, r) => bestFirst(g, n, r, true), name: 'A* search', figure: '2.21', shortest: true },
    'bi-a-star':     { run: bidirectionalAStar, name: 'Bidirectional A* search', figure: '2.22' },
    'ida-star':      { run: idaStar, name: 'Iterative deepening A* search', figure: '2.24', shortest: true },
  };

  /* Runs the algorithm with the given key on the grid.  The result contains the steps of the trace and the path
     that has been found; next can be replaced, e.g. to record the states whose neighbours are computed. */
  function run(grid, key, next = s => nextStates(grid, s)) {
    const rec = recorder(grid);
    let path;
    try {
      path = ALGORITHMS[key].run(grid, next, rec);
    } catch (error) {
      if (!(error instanceof Stop)) {
        throw error;
      }
      path = null;
      rec.steps[rec.steps.length - 1].info = { end: 'stopped' };
    }
    return { steps: rec.steps, path };
  }

  /* A path from the start to the goal with as few obstacles on it as possible; it may pass through
     obstacles.  Stepping into an obstacle costs 1, stepping into a free cell costs 0, and the cheapest path is
     found by a breadth first search over the costs: bucket holds the cells whose cost is d.  The neighbours
     are tried in a random order, so that different paths are found. */
  function clearestPath(grid, random) {
    const { size, wall } = grid;
    const goal   = goalOf(grid);
    const cost   = new Float64Array(size * size).fill(Infinity);
    const parent = new Int32Array(size * size);
    const moves  = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    cost[START] = 0;
    let bucket = [START];
    for (let d = 0; cost[goal] > d; d++) {
      const next = [];
      while (bucket.length > 0) {
        const s = bucket.pop();
        if (cost[s] < d) {
          continue;                                  // s has been reached more cheaply
        }
        const [x, y] = xy(grid, s);
        for (let k = moves.length - 1; k > 0; k--) {   // shuffle the moves
          const j = Math.floor(random() * (k + 1));
          [moves[k], moves[j]] = [moves[j], moves[k]];
        }
        for (const [dx, dy] of moves) {
          const u = x + dx;
          const v = y + dy;
          const t = v * size + u;
          if (0 <= u && u < size && 0 <= v && v < size && d + wall[t] < cost[t]) {
            cost[t] = d + wall[t];
            parent[t] = s;
            (wall[t] ? next : bucket).push(t);
          }
        }
      }
      bucket = next;
    }
    const path = [goal];
    while (path[path.length - 1] !== START) {
      path.push(parent[path[path.length - 1]]);
    }
    return path;
  }

  /* A random grid of size n in which the goal can be reached from the start.  Every cell except the start
     and the goal is an obstacle with the probability density.  If none of the first ATTEMPTS grids is
     solvable, which happens when there are many obstacles, the obstacles on a path with as few of them as
     possible are removed from the last grid. */
  const ATTEMPTS = 20;
  function makeGrid(n, density = DENSITY, random = Math.random) {
    const size = n + 1;
    for (let attempt = 1; ; attempt++) {
      const wall = new Uint8Array(size * size);
      for (let i = 0; i < wall.length; i++) {
        wall[i] = random() < density ? 1 : 0;
      }
      const grid = { n, size, wall };
      wall[START] = 0;
      wall[goalOf(grid)] = 0;
      const path = clearestPath(grid, random);
      if (path.every(i => !wall[i]) || attempt === ATTEMPTS) {
        for (const i of path) {
          wall[i] = 0;
        }
        return grid;
      }
    }
  }

  return { DENSITY, MAX_STEPS, KINDS, START, ALGORITHMS, goalOf, xy, nextStates, manhattan, run, makeGrid };
})();

if (typeof module !== 'undefined') {
  module.exports = Search;
}

if (typeof document !== 'undefined') {
  (() => {
    const SVG = 'http://www.w3.org/2000/svg';
    const MAX_N = 99;
    const board    = document.getElementById('grid');
    const sizeBox  = document.getElementById('size');
    const speedBox = document.getElementById('speed');
    const densityBox = document.getElementById('density');
    const share    = document.getElementById('share');
    const choice   = document.getElementById('algorithm');
    const status   = document.getElementById('status');
    const legend   = document.getElementById('legend');
    const code     = document.getElementById('code');
    const rate     = document.getElementById('rate');
    const playButton = document.getElementById('play');

    let grid, trace, cells, step, frame = null;

    /* The code of the algorithms, as in the lecture notes, and the names that are coloured in it. */
    const CODE = {
      'bfs': [`def search(start, goal, next_states):
    Frontier = { start }
    Visited  = set()
    Parent   = { start: start }
    while Frontier:
        NewFrontier = set()
        for s in Frontier:
            for ns in next_states(s):
                if ns not in Visited and ns not in Frontier:
                    NewFrontier.add(ns)
                    Parent[ns] = s
                    if ns == goal:
                        return path_to(goal, Parent)
        Visited |= Frontier
        Frontier = NewFrontier`, ['Frontier'], ['Visited']],
      'bfs-queue': [`def search(start, goal, next_states):
    Frontier = deque([start])
    Parent   = { start: start }
    while Frontier:
        state = Frontier.popleft()
        if state == goal:
            return path_to(state, Parent)
        for ns in next_states(state):
            if ns not in Parent:
                Parent[ns] = state
                Frontier.append(ns)`, ['Frontier'], []],
      'dfs-stack': [`def search(start, goal, next_states):
    Stack  = [start]
    Parent = { start: start }
    while Stack:
        state = Stack.pop()
        for ns in next_states(state):
            if ns not in Parent:
                Parent[ns] = state
                if ns == goal:
                    return path_to(goal, Parent)
                Stack.append(ns)`, ['Stack'], []],
      'dfs': [`def search(start, goal, next_states):
    return dfs(start, goal, next_states, [start], { start })

def dfs(state, goal, next_states, Path, PathSet):
    if state == goal:
        return Path
    for ns in next_states(state):
        if ns not in PathSet:
            Result = dfs(ns, goal, next_states, Path + [ns], PathSet | {ns})
            if Result:
                return Result`, ['Path', 'PathSet'], []],
      'id': [`def search(start, goal, next_states):
    limit = 1
    while True:
        Path = dls(start, goal, next_states, [start], limit)
        if Path is not None:
            return Path
        limit += 1

def dls(state, goal, next_states, Path, limit):
    if state == goal:
        return Path
    if len(Path) == limit:
        return None
    for ns in next_states(state):
        if ns not in Path:
            Result = dls(ns, goal, next_states, Path + [ns], limit)
            if Result:
                return Result`, ['Path'], []],
      'bidirectional': [`def search(start, goal, next_states):
    FrontierA = { start }
    ParentA   = { start: start }
    FrontierB = { goal }
    ParentB   = { goal: goal }
    while FrontierA and FrontierB:
        if Path := bfs_one_step(FrontierA, ParentA, ParentB, next_states):
            return Path
        if Path := bfs_one_step(FrontierB, ParentB, ParentA, next_states):
            return Path[::-1]

def bfs_one_step(Frontier, ParentA, ParentB, next_states):
    NewFrontier = set()
    for s in Frontier:
        for ns in next_states(s):
            if ns not in ParentA:
                NewFrontier |= { ns }
                ParentA[ns]  = s
                if ns in ParentB:
                    return combinePaths(ns, ParentA, ParentB)
    Frontier.clear()
    Frontier.update(NewFrontier)

def combinePaths(state, ParentA, ParentB):
    Path1 = path_to(state, ParentA)
    Path2 = path_to(state, ParentB)
    return Path1[:-1] + Path2[::-1] # Path2 is reversed`, ['FrontierA', 'FrontierB', 'Frontier'], []],
      'best-first': [`def search(start, goal, next_states, heuristic):
    Visited   = set()
    PrioQueue = [ (heuristic(start, goal), [start]) ]
    while PrioQueue:
        _, Path = heapq.heappop(PrioQueue)
        state   = Path[-1]
        if state == goal:
            return Path
        if state in Visited:
            continue
        for ns in next_states(state):
            if ns not in Visited:
                prio = heuristic(ns, goal)
                heapq.heappush(PrioQueue, (prio, Path + [ns]))
        Visited.add(state)`, ['PrioQueue'], ['Visited']],
      'a-star': [`def search(start, goal, next_states, heuristic):
    Visited   = set()
    PrioQueue = [ (heuristic(start, goal), [start]) ]
    while PrioQueue:
        _, Path = heapq.heappop(PrioQueue)
        state   = Path[-1]
        if state in Visited:
            continue
        if state == goal:
            return Path
        for ns in next_states(state):
            if ns not in Visited:
                prio = len(Path) + heuristic(ns, goal)
                heapq.heappush(PrioQueue, (prio, Path + [ns]))
        Visited.add(state)`, ['PrioQueue'], ['Visited']],
      'bi-a-star': [`def search(start, goal, next_states, heuristic):
    VisitedA   = {}
    VisitedB   = {}
    PrioQueueA = [ (heuristic(start, goal), [start]) ]
    PrioQueueB = [ (heuristic(goal, start), [goal ]) ]
    while PrioQueueA and PrioQueueB:
        a, PathA = PrioQueueA[0]
        b, PathB = PrioQueueB[0]
        if a <= b:
            heapq.heappop(PrioQueueA)
            if Result := search_os(PrioQueueA, PathA, goal,
                                   VisitedA, VisitedB, next_states, heuristic):
                return Result
        else:
            heapq.heappop(PrioQueueB)
            if Result := search_os(PrioQueueB, PathB, start,
                                   VisitedB, VisitedA, next_states, heuristic):
                return Result[::-1]

def search_os(PQ, Path, goal, VisitedA, VisitedB, next_states, heuristic):
    state = Path[-1]
    if state in VisitedA:
        return None
    if state in VisitedB:
        return Path[:-1] + VisitedB[state][::-1]
    for ns in next_states(state):
        if ns not in VisitedA:
            prio1 = len(Path) + heuristic(ns, goal)
            prio2 = 2 * len(Path)
            prio  = max(prio1, prio2)
            heapq.heappush(PQ, (prio, Path + [ns]))
    VisitedA[state] = Path`, ['PrioQueueA', 'PrioQueueB', 'PQ'], ['VisitedA', 'VisitedB']],
      'ida-star': [`def search(start, goal, next_states, heuristic):
    limit = heuristic(start, goal)
    while True:
        Path = dl_search([start], goal, next_states, limit, heuristic)
        if isinstance(Path, list):
            return Path
        limit = Path

def dl_search(Path, goal, next_states, limit, heuristic):
    state    = Path[-1]
    distance = len(Path) - 1
    total    = distance + heuristic(state, goal)
    if total > limit:
        return total
    if state == goal:
        return Path
    smallest = float("Inf")  # infinity
    for ns in next_states(state):
        if ns not in Path:
            Solution = dl_search(Path+[ns], goal, next_states, limit, heuristic)
            if isinstance(Solution, list):
                return Solution
            smallest = min(smallest, Solution)
    return smallest`, ['Path'], []],
    };

    const MANHATTAN = 'The heuristic is the Manhattan distance '
      + '|x<sub>1</sub> − x<sub>2</sub>| + |y<sub>1</sub> − y<sub>2</sub>|.';
    const LEGEND = {
      'bfs': ['Every step is one iteration of the <code>while</code> loop.', 'Frontier', 'Visited'],
      'bfs-queue': ['Every step is one iteration of the <code>while</code> loop, which takes one state from the '
                    + 'queue <code>Frontier</code>.', 'Frontier', 'the states taken from Frontier'],
      'dfs-stack': ['Every step is one iteration of the <code>while</code> loop, which pops one state from '
                    + '<code>Stack</code>.', 'Stack', 'the states popped from Stack'],
      'dfs': ['Every step is one call of <code>dfs</code>.', 'Path', 'the states on which dfs has backtracked'],
      'id': ['Every step is one call of <code>dls</code>.  Every iteration of the <code>while</code> loop of '
             + '<code>search</code> starts again with a larger <code>limit</code>.', 'Path',
             'the states on which dls has backtracked in this iteration'],
      'bidirectional': ['Every step is one call of <code>bfs_one_step</code>, alternately from the start and from '
                        + 'the goal.', 'FrontierA and FrontierB', 'the other states in ParentA and ParentB'],
      'best-first': ['Every step is one iteration of the <code>while</code> loop that expands a state; iterations '
                     + 'that only remove a visited state are part of the next step.  ' + MANHATTAN,
                     'the last states of the paths in PrioQueue', 'Visited'],
      'a-star': ['Every step is one iteration of the <code>while</code> loop that expands a state; iterations '
                 + 'that only remove a visited state are part of the next step.  ' + MANHATTAN,
                 'the last states of the paths in PrioQueue', 'Visited'],
      'bi-a-star': ['Every step is one iteration of the <code>while</code> loop that expands a state; iterations '
                    + 'that only remove a visited state are part of the next step.  ' + MANHATTAN
                    + '  The code is that of the notebook <code>12-Bidirectional-A-Star-Search</code>.',
                    'the last states of the paths in PrioQueueA and PrioQueueB', 'VisitedA and VisitedB'],
      'ida-star': ['Every step is one call of <code>dl_search</code> whose estimate does not exceed '
                   + '<code>limit</code>; calls that are cut off are part of the step.  Every iteration of the '
                   + '<code>while</code> loop of <code>search</code> starts again with a larger <code>limit</code>.  '
                   + MANHATTAN, 'Path', 'the states on which dl_search has backtracked in this iteration'],
    };

    const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    function showCode(key) {
      const [text, frontier, visited] = CODE[key];
      const names = [...frontier.map(n => [n, 'frontier']), ...visited.map(n => [n, 'visited']),
                     ['path_to', 'path'], ['combinePaths', 'path']];
      const pattern = new RegExp(`\\b(${names.map(([n]) => n).join('|')})\\b`, 'g');
      const kind = Object.fromEntries(names);
      code.innerHTML = escape(text).replace(pattern, name => `<span class="${kind[name]}">${name}</span>`);
      const [steps, violet, blue] = LEGEND[key];
      legend.innerHTML = `${steps}  <span class="key frontier">Violet:</span> ${violet}.  `
        + `<span class="key visited">Blue:</span> ${blue}.  <span class="key path">Red:</span> the path to the goal.`;
    }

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

    const point = i => `(${Search.xy(grid, i).join(', ')})`;
    const states = k => k === 1 ? '1 state' : `${k} states`;
    const paths = k => k === 1 ? '1 path' : `${k} paths`;

    /* The description of a step. */
    function describe(key, info) {
      const k = `Step ${step}: `;
      const algorithm = Search.ALGORITHMS[key];
      if (info.end === 'found') {
        return `${k}The goal ${point(Search.goalOf(grid))} has been found.  The red path from the start to the `
          + `goal has length ${info.length}${algorithm.shortest ? '; it is a shortest path' : ''}.`;
      }
      if (info.end === 'stopped') {
        return `${k}The search has been stopped after ${Search.MAX_STEPS.toLocaleString('en')} steps.  `
          + 'Try a smaller grid.';
      }
      if (info.end) {
        return `${k}The goal cannot be reached.`;
      }
      switch (key) {
        case 'bfs':
          return step === 0 ? `${k}Frontier contains the start ${point(Search.START)}, and Visited is empty.`
            : `${k}Frontier contains ${states(info.frontier)} with a distance of ${step} from the start.  `
              + `Visited contains ${states(info.visited)}.`;
        case 'bfs-queue':
        case 'dfs-stack': {
          const [name, verb, added] = key === 'bfs-queue' ? ['Frontier', 'taken from', 'appended to']
            : ['Stack', 'popped from', 'pushed onto'];
          return step === 0 ? `${k}${name} contains the start ${point(Search.START)}.`
            : `${k}${point(info.state)} is ${verb} ${name}, and ${info.added} of its neighbours `
              + `${info.added === 1 ? 'is' : 'are'} ${added} ${name}.  ${name} contains ${states(info.frontier)}.`;
        }
        case 'dfs':
          return `${k}dfs is called for ${point(info.state)}; Path has length ${info.depth}.`;
        case 'id':
          return info.first ? `${k}A new iteration starts with limit = ${info.limit}.`
            : `${k}limit = ${info.limit}: dls is called for ${point(info.state)}; Path has length ${info.depth}.`;
        case 'ida-star':
          return info.first ? `${k}A new iteration starts with limit = ${info.limit}.`
            : `${k}limit = ${info.limit}: dl_search is called for ${point(info.state)}; Path has length `
              + `${info.depth}, and its estimate is ${info.depth} + ${info.total - info.depth} = ${info.total}.`;
        case 'bidirectional':
          return step === 0 ? `${k}FrontierA contains the start, FrontierB contains the goal.`
            : `${k}bfs_one_step has extended Frontier${info.side} (from the ${info.side === 'A' ? 'start' : 'goal'}).  `
              + `FrontierA contains ${states(info.a)}, FrontierB contains ${states(info.b)}.`;
        case 'best-first':
        case 'a-star':
          return step === 0 ? `${k}PrioQueue contains the path [${point(Search.START)}].`
            : `${k}The path to ${point(info.state)} with priority ${info.prio} is taken from PrioQueue, and `
              + `${point(info.state)} is expanded.  PrioQueue contains ${paths(info.queue)}, `
              + `Visited contains ${states(info.visited)}.`;
        case 'bi-a-star':
          return step === 0 ? `${k}PrioQueueA contains the path [${point(Search.START)}], PrioQueueB contains `
              + `the path [${point(Search.goalOf(grid))}].`
            : `${k}The path to ${point(info.state)} with priority ${info.prio} is taken from PrioQueue${info.side}, `
              + `and ${point(info.state)} is expanded.  PrioQueueA contains ${paths(info.a)}, PrioQueueB contains `
              + `${paths(info.b)}.`;
      }
      return k;
    }

    function create() {
      const n = Number(sizeBox.value);
      pause();
      if (!Number.isInteger(n) || n < 1 || n > MAX_N) {
        status.textContent = `Please enter a whole number n with 1 ≤ n ≤ ${MAX_N}.`;
        return;
      }
      grid = Search.makeGrid(n, density());
      draw();
      start();
    }

    /* Runs the chosen algorithm on the grid and shows its first step. */
    function start() {
      pause();
      trace = Search.run(grid, choice.value);
      for (let i = 0; i < cells.length; i++) {
        cells[i].setAttribute('class', grid.wall[i] ? 'wall' : 'free');
      }
      step = -1;
      show(0);
    }

    function draw() {
      board.replaceChildren();
      board.setAttribute('viewBox', `-0.1 -0.1 ${grid.size + 0.2} ${grid.size + 0.2}`);
      cells = [];
      for (let i = 0; i < grid.wall.length; i++) {
        const [x, y] = Search.xy(grid, i);
        cells.push(el('rect', { x, y, width: 1, height: 1 }, board));
      }
      for (const [i, label] of [[Search.START, 'S'], [Search.goalOf(grid), 'G']]) {
        const [x, y] = Search.xy(grid, i);
        el('text', { x: x + 0.5, y: y + 0.54, class: 'marker' }, board).textContent = label;
      }
    }

    /* Moves forwards or backwards to the step k. */
    function show(k) {
      while (step < k) {
        step += 1;
        const changes = trace.steps[step].changes;
        for (let j = 0; j < changes.length; j += 3) {
          cells[changes[j]].setAttribute('class', Search.KINDS[changes[j + 2]]);
        }
      }
      while (step > k) {
        const changes = trace.steps[step].changes;
        for (let j = changes.length - 3; j >= 0; j -= 3) {
          cells[changes[j]].setAttribute('class', Search.KINDS[changes[j + 1]]);
        }
        step -= 1;
      }
      status.textContent = describe(choice.value, trace.steps[step].info);
    }

    const last = () => trace.steps.length - 1;
    const stepsPerSecond = () => Math.round(10 ** (Number(speedBox.value) / 10));

    function showRate() {
      rate.textContent = `${stepsPerSecond()} steps/s`;
    }

    const density = () => Number(densityBox.value) / 100;

    function showShare() {
      share.textContent = `${densityBox.value}%`;
    }

    function pause() {
      if (frame !== null) {
        cancelAnimationFrame(frame);
        frame = null;
      }
      playButton.textContent = 'Play';
    }

    function play() {
      if (frame !== null) {
        pause();
        return;
      }
      let due = 1;                                   // the first step follows at once,
      if (step === last()) {
        show(0);
        due = 0;                                     // unless the search starts again
      }
      playButton.textContent = 'Pause';
      let before = performance.now();
      const tick = now => {
        due += (now - before) / 1000 * stepsPerSecond();
        before = now;
        if (due >= 1) {
          show(Math.min(last(), step + Math.floor(due)));
          due -= Math.floor(due);
        }
        if (step === last()) {
          frame = null;
          playButton.textContent = 'Play';
        } else {
          frame = requestAnimationFrame(tick);
        }
      };
      frame = requestAnimationFrame(tick);
    }

    const actions = {
      create: create,
      reset:  create,
      step:   () => { pause(); show(Math.min(last(), step + 1)); },
      back:   () => { pause(); show(Math.max(0, step - 1)); },
      play:   play,
    };
    for (const [id, action] of Object.entries(actions)) {
      document.getElementById(id).addEventListener('click', action);
    }
    for (const [key, algorithm] of Object.entries(Search.ALGORITHMS)) {
      const option = document.createElement('option');
      option.value = key;
      option.textContent = `${algorithm.name} (Figure${algorithm.figure.includes('–') ? 's' : ''} ${algorithm.figure})`;
      choice.appendChild(option);
    }
    choice.addEventListener('change', () => {
      showCode(choice.value);
      start();
      choice.blur();                                 // the arrow keys should step again
    });
    speedBox.addEventListener('input', showRate);
    densityBox.addEventListener('input', showShare);
    densityBox.addEventListener('change', create);

    const KEYS = { ArrowRight: 'step', ArrowLeft: 'back', p: 'play', P: 'play', c: 'create', C: 'create' };
    document.addEventListener('keydown', event => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      // In a text field or a list, the keys are typed.  On a slider, which keeps the focus after it has been
      // moved, the keys keep their meaning; the arrow keys up and down still move the slider.
      const typing = event.target.tagName === 'SELECT'
                     || (event.target.tagName === 'INPUT' && event.target.type !== 'range');
      if (typing) {
        if (event.target === sizeBox && event.key === 'Enter') {
          create();
        }
        return;
      }
      const id = KEYS[event.key];
      if (id) {
        event.preventDefault();
        actions[id]();
      }
    });

    showRate();
    showShare();
    showCode(choice.value);
    create();
  })();
}
