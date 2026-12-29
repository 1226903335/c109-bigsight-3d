/**
 * 3D Multi-Floor A* Pathfinder & Turn-by-Turn Instruction Generator
 * Supports dynamic attachment of any arbitrary start/end point (GPS, clicked point, or specific booth space),
 * AND Comic Market directed crowd-control gates (open / one-way forward / one-way backward / closed).
 */
import { FLOOR_Y, NAV_NODES, NAV_EDGES, HALL_BY_ID, ACCESS_GATES, CORPORATE_BOOTHS, CIRCLE_BLOCKS } from './venue-data.js';

// Map every directed node pair "u->v" to its governing access gate (if any)
const EDGE_GATE_MAP = new Map();
for (const gate of ACCESS_GATES) {
  if (!gate.edges) continue;
  for (const [gFrom, gTo] of gate.edges) {
    EDGE_GATE_MAP.set(`${gFrom}->${gTo}`, { gate, dir: 'forward' });
    EDGE_GATE_MAP.set(`${gTo}->${gFrom}`, { gate, dir: 'backward' });
  }
}

// Build directed adjacency list once (each half-edge knows its governing gate & direction)
const ADJ = new Map();
for (const id of Object.keys(NAV_NODES)) {
  ADJ.set(id, []);
}

function dist3D(a, b) {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  const dy = (FLOOR_Y[a.floor] ?? 0) - (FLOOR_Y[b.floor] ?? 0);
  return Math.hypot(dx, dz, dy);
}

for (const [uId, vId, mode] of NAV_EDGES) {
  const u = NAV_NODES[uId];
  const v = NAV_NODES[vId];
  if (!u || !v) continue;
  const baseDist = dist3D(u, v);
  // Slight cost preference for moving walkways, slight penalty for floor changes & outdoor traffic-light crossings,
  // plus congestion penalty on the West Atrium 2F <-> South 2F pinch so East/Central -> South/West 4F routes via
  // the wide 7-Eleven / South 2F moving walkway concourse (avoiding West Hall crowd bottlenecks!).
  const weightFactor =
    mode === 'moving_walk' ? 0.85 :
    mode === 'escalator' ? 1.35 :
    mode === 'crosswalk' ? 1.12 :
    mode === 'outdoor' ? 1.05 : 1.0;
  const isWestSouthPinch =
    (uId === 'west_atrium_2f' && vId === 'south_2f_north') ||
    (uId === 'south_2f_north' && vId === 'west_atrium_2f');
  const cost =
    baseDist * weightFactor +
    (mode === 'escalator' ? 12 : mode === 'crosswalk' ? 14 : 0) +
    (isWestSouthPinch ? 45 : 0);

  const fwdGate = EDGE_GATE_MAP.get(`${uId}->${vId}`) || null;
  const bwdGate = EDGE_GATE_MAP.get(`${vId}->${uId}`) || null;

  ADJ.get(uId).push({
    to: vId,
    dist: baseDist,
    cost,
    mode,
    gateId: fwdGate ? fwdGate.gate.id : null,
    gateDir: fwdGate ? fwdGate.dir : null,
    gate: fwdGate ? fwdGate.gate : null,
  });
  ADJ.get(vId).push({
    to: uId,
    dist: baseDist,
    cost,
    mode,
    gateId: bwdGate ? bwdGate.gate.id : null,
    gateDir: bwdGate ? bwdGate.dir : null,
    gate: bwdGate ? bwdGate.gate : null,
  });
}

function isEdgeAllowed(edge, gateStates) {
  if (!edge.gateId || !gateStates) return true;
  const st = gateStates[edge.gateId] || 'open';
  if (st === 'open') return true;
  if (st === 'closed') return false;
  return st === edge.gateDir;
}

/**
 * Find the nearest navigation graph node(s) on the matching floor (or fallback to any floor).
 * When a point is inside an active circle hall, attach via its hall entry node so routes
 * walk cleanly down the main front aisle & booth lanes instead of cutting diagonally through tables!
 */
function findAttachmentNodes(point, maxCount = 2) {
  if (point.hallId && HALL_BY_ID[point.hallId]) {
    const hall = HALL_BY_ID[point.hallId];
    const hallEntries = Object.values(NAV_NODES).filter(
      (n) => n.hallId === point.hallId && n.type === 'hall_entry' && n.floor === point.floor
    );
    if (hallEntries.length > 0) {
      return hallEntries
        .map((n) => {
          const d = Math.hypot(n.x - point.x, n.z - point.z);
          return { node: n, dist: d, rawDist: d };
        })
        .sort((a, b) => a.dist - b.dist);
    }
    const entry = NAV_NODES[hall.entryNode];
    if (entry && entry.floor === point.floor) {
      const d = Math.hypot(entry.x - point.x, entry.z - point.z);
      return [{ node: entry, dist: d, rawDist: d }];
    }
  }

  const all = Object.values(NAV_NODES);
  const sameFloor = all.filter((n) => n.floor === point.floor);
  const pool = sameFloor.length > 0 ? sameFloor : all;

  const sorted = pool
    .map((n) => {
      let d = Math.hypot(n.x - point.x, n.z - point.z);
      if (point.hallId && n.hallId && point.hallId !== n.hallId) {
        d += 80;
      }
      return { node: n, dist: d, rawDist: Math.hypot(n.x - point.x, n.z - point.z) };
    })
    .sort((a, b) => a.dist - b.dist);

  return sorted.slice(0, maxCount);
}

/**
 * Obstacle-avoiding 2D orthogonal grid A* inside ANY Corporate or Circle Hall
 * Guarantees routes ALWAYS glide cleanly down real open aisles (including 2-tier East 7 / West 1-2 layouts)
 * and NEVER cut diagonally through circle tables or corporate pavilions!
 */
function routeInHallWithObstacles(hallId, fromPt, toPt, obstacles, step = 1.5, pad = 0.65) {
  const hall = HALL_BY_ID[hallId];
  if (!hall) return [{ from: fromPt, to: toPt, mode: 'walk', dist: dist3D(fromPt, toPt) }];

  const minX = Math.floor(hall.x - hall.w / 2 + 1);
  const maxX = Math.ceil(hall.x + hall.w / 2 - 1);
  const minZ = Math.floor(hall.z - hall.d / 2 + 1);
  const maxZ = Math.ceil(hall.z + hall.d / 2 - 1);
  const cols = Math.max(2, Math.floor((maxX - minX) / step) + 1);
  const rows = Math.max(2, Math.floor((maxZ - minZ) / step) + 1);

  const toGrid = (x, z) => ({
    c: Math.max(0, Math.min(cols - 1, Math.round((x - minX) / step))),
    r: Math.max(0, Math.min(rows - 1, Math.round((z - minZ) / step))),
  });
  const toWorld = (c, r) => ({ x: minX + c * step, z: minZ + r * step });

  // Precompute expanded obstacle bounding boxes:
  // For exterior perimeter wall booths (`wallSide`), seal ALL cells behind the wall booth to the hall outer edge
  // so routes NEVER wrap behind exhibitors' backs! Also seal interior toilet cutouts (`blockBehind`).
  const obstacleBoxes = [];
  for (const b of obstacles) {
    let x0 = b.x - b.w / 2 - pad;
    let x1 = b.x + b.w / 2 + pad;
    let z0 = b.z - b.d / 2 - pad;
    let z1 = b.z + b.d / 2 + pad;
    if (b.kind === 'wall' && b.wallSide) {
      if (b.wallSide === 'E') x1 = Infinity;
      else if (b.wallSide === 'W') x0 = -Infinity;
      else if (b.wallSide === 'S') z1 = Infinity;
      else if (b.wallSide === 'N') z0 = -Infinity;
    }
    obstacleBoxes.push({ x0, x1, z0, z1, block: b });
    if (b.blockBehind) {
      obstacleBoxes.push({
        x0: b.blockBehind.minX - pad,
        x1: b.blockBehind.maxX + pad,
        z0: b.blockBehind.minZ - pad,
        z1: b.blockBehind.maxZ + pad,
        block: null,
      });
    }
  }

  // Build obstacle grid with clearance around every table/booth box
  const blocked = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    const wz = minZ + r * step;
    for (let c = 0; c < cols; c++) {
      const wx = minX + c * step;
      for (const box of obstacleBoxes) {
        if (wx >= box.x0 && wx <= box.x1 && wz >= box.z0 && wz <= box.z1) {
          blocked[r * cols + c] = 1;
          break;
        }
      }
    }
  }

  // If a point sits on a wall booth table, project it directly onto its inward-facing hall aisle
  // so even corner spaces (e.g. め-40, め-57, A-01, A-48) ALWAYS approach from the front aisle!
  const projectWallFront = (pt) => {
    for (const b of obstacles) {
      if (b.kind !== 'wall') continue;
      if (Math.abs(pt.x - b.x) <= b.w / 2 + pad && Math.abs(pt.z - b.z) <= b.d / 2 + pad) {
        const face =
          b.faceSide ||
          (b.wallSide === 'S' ? 'N' : b.wallSide === 'N' ? 'S' : b.wallSide === 'E' ? 'W' : b.wallSide === 'W' ? 'E' : null);
        if (face === 'N') return { x: pt.x, z: b.z - b.d / 2 - pad - step * 0.8 };
        if (face === 'S') return { x: pt.x, z: b.z + b.d / 2 + pad + step * 0.8 };
        if (face === 'W') return { x: b.x - b.w / 2 - pad - step * 0.8, z: pt.z };
        if (face === 'E') return { x: b.x + b.w / 2 + pad + step * 0.8, z: pt.z };
      }
    }
    return pt;
  };

  // Snap a point (which may sit inside a booth/table center) to the nearest open aisle cell!
  const snapFree = (pt) => {
    const anchor = projectWallFront(pt);
    const g = toGrid(anchor.x, anchor.z);
    if (!blocked[g.r * cols + g.c]) return g;
    let best = g;
    let bestD = Infinity;
    for (let rad = 1; rad <= 24; rad++) {
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          if (Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
          const nr = g.r + dr;
          const nc = g.c + dc;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
          if (blocked[nr * cols + nc]) continue;
          const w = toWorld(nc, nr);
          const d = Math.hypot(w.x - anchor.x, w.z - anchor.z);
          if (d < bestD) {
            bestD = d;
            best = { c: nc, r: nr };
          }
        }
      }
      if (bestD < Infinity) return best;
    }
    return best;
  };

  const sCell = snapFree(fromPt);
  const eCell = snapFree(toPt);
  const startKey = sCell.r * cols + sCell.c;
  const endKey = eCell.r * cols + eCell.c;

  // Orthogonal 4-direction A* with mild turn penalty for clean straight aisles
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const gScore = new Float32Array(cols * rows).fill(Infinity);
  const fScore = new Float32Array(cols * rows).fill(Infinity);
  const cameFrom = new Int32Array(cols * rows).fill(-1);
  const dirFrom = new Int8Array(cols * rows).fill(-1);
  const inOpen = new Uint8Array(cols * rows);
  const openList = [startKey];
  inOpen[startKey] = 1;
  gScore[startKey] = 0;
  fScore[startKey] = (Math.abs(eCell.c - sCell.c) + Math.abs(eCell.r - sCell.r)) * step;

  let found = false;
  while (openList.length > 0) {
    let bestIdx = 0;
    let bestF = fScore[openList[0]];
    for (let i = 1; i < openList.length; i++) {
      const f = fScore[openList[i]];
      if (f < bestF) {
        bestF = f;
        bestIdx = i;
      }
    }
    const cur = openList[bestIdx];
    openList[bestIdx] = openList[openList.length - 1];
    openList.pop();
    inOpen[cur] = 0;

    if (cur === endKey) {
      found = true;
      break;
    }

    const cr = Math.floor(cur / cols);
    const cc = cur % cols;
    const prevDir = dirFrom[cur];

    for (let dIdx = 0; dIdx < 4; dIdx++) {
      const nc = cc + dirs[dIdx][0];
      const nr = cr + dirs[dIdx][1];
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const nk = nr * cols + nc;
      if (blocked[nk] && nk !== endKey) continue;
      const turnPenalty = prevDir >= 0 && prevDir !== dIdx ? 0.65 : 0;
      const tentG = gScore[cur] + step + turnPenalty;
      if (tentG < gScore[nk]) {
        cameFrom[nk] = cur;
        dirFrom[nk] = dIdx;
        gScore[nk] = tentG;
        fScore[nk] = tentG + (Math.abs(eCell.c - nc) + Math.abs(eCell.r - nr)) * step;
        if (!inOpen[nk]) {
          inOpen[nk] = 1;
          openList.push(nk);
        }
      }
    }
  }

  if (!found) {
    return [{ from: fromPt, to: toPt, mode: 'walk', dist: dist3D(fromPt, toPt) }];
  }

  // Reconstruct and simplify collinear orthogonal cells into crisp aisle corners!
  const rawGrid = [];
  let k = endKey;
  while (k !== -1) {
    rawGrid.unshift({ c: k % cols, r: Math.floor(k / cols) });
    k = cameFrom[k];
  }

  const corners = [rawGrid[0]];
  for (let i = 1; i < rawGrid.length - 1; i++) {
    const a = rawGrid[i - 1];
    const b = rawGrid[i];
    const c = rawGrid[i + 1];
    if (b.c - a.c !== c.c - b.c || b.r - a.r !== c.r - b.r) {
      corners.push(b);
    }
  }
  if (rawGrid.length > 1) corners.push(rawGrid[rawGrid.length - 1]);

  const aisleLabel = hall.type === 'corporate' ? `${hall.name} 展位过道` : `${hall.name} 摊位过道`;
  const waypoints = [];
  const firstWorld = toWorld(corners[0].c, corners[0].r);
  const startInsideBooth = blocked[toGrid(fromPt.x, fromPt.z).r * cols + toGrid(fromPt.x, fromPt.z).c] === 1;
  const endInsideBooth = blocked[toGrid(toPt.x, toPt.z).r * cols + toGrid(toPt.x, toPt.z).c] === 1;

  if (startInsideBooth) {
    waypoints.push({ ...fromPt, x: firstWorld.x, z: firstWorld.z });
  } else {
    waypoints.push(fromPt);
    if (Math.hypot(firstWorld.x - fromPt.x, firstWorld.z - fromPt.z) > 1.5) {
      waypoints.push({ id: `__grid_s_${hallId}__`, x: firstWorld.x, z: firstWorld.z, floor: fromPt.floor, label: aisleLabel, jp: `${hall.jpName} 通路`, hallId });
    }
  }

  for (let i = 1; i < corners.length - 1; i++) {
    const w = toWorld(corners[i].c, corners[i].r);
    waypoints.push({
      id: `__grid_${hallId}_${i}__`,
      x: w.x,
      z: w.z,
      floor: fromPt.floor,
      label: aisleLabel,
      jp: `${hall.jpName} 通路`,
      hallId,
    });
  }

  const lastWorld = toWorld(corners[corners.length - 1].c, corners[corners.length - 1].r);
  if (endInsideBooth) {
    // Stop cleanly in the open aisle right outside the booth/table facade without clipping inside!
    waypoints.push({ ...toPt, x: lastWorld.x, z: lastWorld.z });
  } else {
    if (Math.hypot(lastWorld.x - toPt.x, lastWorld.z - toPt.z) > 1.5) {
      waypoints.push({ id: `__grid_e_${hallId}__`, x: lastWorld.x, z: lastWorld.z, floor: fromPt.floor, label: aisleLabel, jp: `${hall.jpName} 通路`, hallId });
    }
    waypoints.push(toPt);
  }

  const segs = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const d = dist3D(waypoints[i], waypoints[i + 1]);
    if (d < 0.2 && waypoints.length > 2) continue;
    segs.push({ from: waypoints[i], to: waypoints[i + 1], mode: 'walk', dist: d });
  }
  return segs.length > 0 ? segs : [{ from: fromPt, to: toPt, mode: 'walk', dist: dist3D(fromPt, toPt) }];
}

/**
 * Insert clean orthogonal open-aisle waypoints when moving inside any Corporate or Circle Hall,
 * ensuring First-Person walkthroughs follow real open aisles and NEVER walk over circle tables or corporate pavilions!
 */
function expandHallAisleSegment(fromPt, toPt, mode) {
  if (fromPt.floor !== toPt.floor || mode !== 'walk') {
    return [{ from: fromPt, to: toPt, mode, dist: dist3D(fromPt, toPt) }];
  }

  // Corporate hall obstacle-free orthogonal routing (West 3/4, South 3/4)
  const corpHallId =
    (fromPt.hallId && HALL_BY_ID[fromPt.hallId]?.type === 'corporate' && (toPt.hallId === fromPt.hallId || toPt.id === '__END__'))
      ? fromPt.hallId
      : (toPt.hallId && HALL_BY_ID[toPt.hallId]?.type === 'corporate' && (fromPt.hallId === toPt.hallId || fromPt.id === '__START__'))
        ? toPt.hallId
        : null;
  if (corpHallId) {
    const booths = CORPORATE_BOOTHS.filter((b) => b.hallId === corpHallId);
    return routeInHallWithObstacles(corpHallId, fromPt, toPt, booths, 1.5, 0.65);
  }

  // Circle hall obstacle-free orthogonal routing (East 1-3, East 7 2-tier, West 1-2 2-tier, South 1-2)
  const circleHallId =
    (fromPt.hallId && HALL_BY_ID[fromPt.hallId]?.type === 'circle' && (toPt.hallId === fromPt.hallId || toPt.id === '__END__'))
      ? fromPt.hallId
      : (toPt.hallId && HALL_BY_ID[toPt.hallId]?.type === 'circle' && (fromPt.hallId === toPt.hallId || fromPt.id === '__START__'))
        ? toPt.hallId
        : null;
  if (circleHallId) {
    const isEntryOrInside =
      fromPt.id === '__START__' || toPt.id === '__END__' ||
      (fromPt.hallId === circleHallId && toPt.hallId === circleHallId);
    if (isEntryOrInside) {
      const dx = Math.abs(toPt.x - fromPt.x);
      const dz = Math.abs(toPt.z - fromPt.z);
      if (dx >= 2.5 || dz >= 2.5) {
        const blocks = CIRCLE_BLOCKS.filter((b) => b.hallId === circleHallId);
        return routeInHallWithObstacles(circleHallId, fromPt, toPt, blocks, 1.0, 0.45);
      }
    }
  }

  return [{ from: fromPt, to: toPt, mode, dist: dist3D(fromPt, toPt) }];
}

/**
 * Remove any same-floor collinear 180° backtracks (A -> B -> C where AB reverses back onto BC)
 * so paths never overshoot right and double back left along a corridor!
 */
function pruneCollinearBacktracks(points, segments) {
  let pts = [...points];
  let segs = [...segments];
  let changed = true;

  while (changed && segs.length >= 2) {
    changed = false;
    for (let i = 0; i < segs.length - 1; i++) {
      const s1 = segs[i];
      const s2 = segs[i + 1];
      if (s1.from.floor !== s1.to.floor || s2.from.floor !== s2.to.floor) continue;
      if (s1.mode !== 'walk' || s2.mode !== 'walk') continue;

      const v1x = s1.to.x - s1.from.x;
      const v1z = s1.to.z - s1.from.z;
      const v2x = s2.to.x - s2.from.x;
      const v2z = s2.to.z - s2.from.z;
      const len1 = Math.hypot(v1x, v1z);
      const len2 = Math.hypot(v2x, v2z);
      if (len1 < 0.1 || len2 < 0.1) continue;

      const dot = (v1x * v2x + v1z * v2z) / (len1 * len2);
      if (dot < -0.94) {
        // Opposite collinear segments: bypass the overshoot middle vertex!
        const merged = {
          from: s1.from,
          to: s2.to,
          mode: s1.mode,
          dist: dist3D(s1.from, s2.to),
          gateMeta: s1.gateMeta || s2.gateMeta || null,
        };
        pts.splice(i + 1, 1);
        segs.splice(i, 2, merged);
        changed = true;
        break;
      }
    }
  }
  return { points: pts, segments: segs };
}

/**
 * Internal A* search using optional directed gateStates map (`null` = unrestricted physical graph)
 */
function runAStar(start, end, gateStates = null) {
  const START_ID = '__START__';
  const END_ID = '__END__';

  const startNode = { id: START_ID, name: start.label || '当前位置', jp: '', x: start.x, z: start.z, floor: start.floor };
  const endNode = { id: END_ID, name: end.label || '目标位置', jp: '', x: end.x, z: end.z, floor: end.floor };

  const startLinks = start.nodeId && NAV_NODES[start.nodeId]
    ? [{ node: NAV_NODES[start.nodeId], rawDist: dist3D(startNode, NAV_NODES[start.nodeId]) }]
    : findAttachmentNodes(start, 2);

  const endLinks = end.nodeId && NAV_NODES[end.nodeId]
    ? [{ node: NAV_NODES[end.nodeId], rawDist: dist3D(endNode, NAV_NODES[end.nodeId]) }]
    : findAttachmentNodes(end, 2);

  const getNeighbors = (id) => {
    if (id === START_ID) {
      return startLinks.map((l) => ({ to: l.node.id, dist: l.rawDist, cost: l.rawDist, mode: 'walk', gateId: null, gateDir: null, gate: null }));
    }
    const base = (ADJ.get(id) || []).filter((e) => isEdgeAllowed(e, gateStates));
    const endMatch = endLinks.find((l) => l.node.id === id);
    if (endMatch) {
      return [...base, { to: END_ID, dist: endMatch.rawDist, cost: endMatch.rawDist, mode: 'walk', gateId: null, gateDir: null, gate: null }];
    }
    return base;
  };

  const getNode = (id) => (id === START_ID ? startNode : id === END_ID ? endNode : NAV_NODES[id]);

  const openSet = new Set([START_ID]);
  const cameFrom = new Map();
  const edgeUsed = new Map();
  const gScore = new Map([[START_ID, 0]]);
  const fScore = new Map([[START_ID, dist3D(startNode, endNode)]]);

  while (openSet.size > 0) {
    let current = null;
    let bestF = Infinity;
    for (const id of openSet) {
      const f = fScore.get(id) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        current = id;
      }
    }

    if (current === END_ID) {
      const ids = [];
      let cur = END_ID;
      while (cur) {
        ids.unshift(cur);
        cur = cameFrom.get(cur);
      }

      const rawPoints = [];
      const segments = [];
      const traversedGates = [];
      for (let i = 0; i < ids.length; i++) {
        const n = getNode(ids[i]);
        const edge = edgeUsed.get(ids[i]);
        if (edge && edge.gate) {
          traversedGates.push({ gate: edge.gate, dir: edge.gateDir });
        }

        const prev = rawPoints[rawPoints.length - 1];
        if (prev && prev.floor === n.floor && Math.hypot(prev.x - n.x, prev.z - n.z) < 1.2) {
          if (i === ids.length - 1) rawPoints[rawPoints.length - 1] = n;
          continue;
        }
        const ptObj = {
          id: n.id,
          x: n.x,
          z: n.z,
          floor: n.floor,
          type: n.type || '',
          label: n.name,
          jp: n.jp || '',
          hallId: n.hallId || (n.id === START_ID ? start.hallId : n.id === END_ID ? end.hallId : undefined),
        };
        if (rawPoints.length > 0) {
          const prevPt = rawPoints[rawPoints.length - 1];
          const gateMeta = edge && edge.gate
            ? {
                gate: edge.gate,
                dir: edge.gateDir,
                status: gateStates ? (gateStates[edge.gate.id] || 'open') : 'open',
              }
            : null;
          const expanded = expandHallAisleSegment(prevPt, ptObj, edge?.mode || 'walk');
          for (let j = 0; j < expanded.length; j++) {
            const seg = expanded[j];
            seg.gateMeta = gateMeta;
            segments.push(seg);
            if (j === 0 && seg.from !== prevPt) {
              rawPoints[rawPoints.length - 1] = seg.from;
            }
            rawPoints.push(seg.to);
          }
        } else {
          rawPoints.push(ptObj);
        }
      }

      const cleaned = pruneCollinearBacktracks(rawPoints, segments);
      const res = formatRouteResult(cleaned.points, cleaned.segments);
      res.traversedGates = traversedGates;
      return res;
    }

    openSet.delete(current);
    const curG = gScore.get(current) ?? Infinity;

    for (const edge of getNeighbors(current)) {
      const tentativeG = curG + edge.cost;
      if (tentativeG < (gScore.get(edge.to) ?? Infinity)) {
        cameFrom.set(edge.to, current);
        edgeUsed.set(edge.to, edge);
        gScore.set(edge.to, tentativeG);
        fScore.set(edge.to, tentativeG + dist3D(getNode(edge.to), endNode));
        openSet.add(edge.to);
      }
    }
  }

  return null;
}

/**
 * Compute shortest 3D multi-floor path between any start and end point,
 * respecting active Comiket one-way & closed gate restrictions!
 *   point = { x, z, floor: '1F'|'2F'|'4F', label, hallId?, nodeId? }
 *   gateStates = { [gateId]: 'open' | 'forward' | 'backward' | 'closed' } | null
 */
export function findRoute(start, end, gateStates = null) {
  if (!start || !end) return null;

  // Same hall & same floor routing (respecting open aisles & booth obstacles — NEVER diagonal across tables!)
  if (
    start.floor === end.floor &&
    start.hallId &&
    end.hallId &&
    start.hallId === end.hallId
  ) {
    const hall = HALL_BY_ID[start.hallId];
    const pStart = { id: '__START__', x: start.x, z: start.z, floor: start.floor, label: start.label || '起点', hallId: start.hallId };
    const pEnd = { id: '__END__', x: end.x, z: end.z, floor: end.floor, label: end.label || '终点', hallId: end.hallId };

    let segs;
    if (hall && hall.type === 'corporate') {
      const booths = CORPORATE_BOOTHS.filter((b) => b.hallId === hall.id);
      segs = routeInHallWithObstacles(hall.id, pStart, pEnd, booths, 1.5, 0.65);
    } else if (hall && hall.type === 'circle') {
      const blocks = CIRCLE_BLOCKS.filter((b) => b.hallId === hall.id);
      segs = routeInHallWithObstacles(hall.id, pStart, pEnd, blocks, 1.0, 0.45);
    } else {
      segs = [{ from: pStart, to: pEnd, mode: 'walk', dist: dist3D(pStart, pEnd) }];
    }

    const pts = [segs[0].from, ...segs.map((s) => s.to)];
    const cleaned = pruneCollinearBacktracks(pts, segs);
    const res = formatRouteResult(cleaned.points, cleaned.segments);
    res.extraDist = 0;
    res.usedOneWayGates = [];
    res.bypassedGates = [];
    return res;
  }

  const route = runAStar(start, end, gateStates);
  const hasRestrictions =
    gateStates && Object.values(gateStates).some((st) => st && st !== 'open');

  if (!route) {
    if (hasRestrictions) {
      const freeRoute = runAStar(start, end, null);
      if (freeRoute) {
        const seen = new Set();
        const blockingGates = [];
        for (const tg of freeRoute.traversedGates || []) {
          const st = gateStates[tg.gate.id] || 'open';
          if (st === 'closed' || (st !== 'open' && st !== tg.dir)) {
            if (!seen.has(tg.gate.id)) {
              seen.add(tg.gate.id);
              blockingGates.push({
                gate: tg.gate,
                status: st,
                neededDir: tg.dir,
              });
            }
          }
        }
        return {
          unreachable: true,
          blockingGates,
          freeRouteDist: freeRoute.totalDist,
          points: [],
          segments: [],
          steps: [],
          totalDist: 0,
        };
      }
    }
    return null;
  }

  // Deduplicate active one-way gates actually traversed on this route
  const usedOneWayGates = [];
  const seenUsed = new Set();
  if (gateStates) {
    for (const tg of route.traversedGates || []) {
      const st = gateStates[tg.gate.id] || 'open';
      if ((st === 'forward' || st === 'backward') && !seenUsed.has(tg.gate.id)) {
        seenUsed.add(tg.gate.id);
        usedOneWayGates.push({
          gate: tg.gate,
          status: st,
          label: st === 'forward' ? tg.gate.forwardLabel : tg.gate.backwardLabel,
        });
      }
    }
  }

  // Compare against unconstrained shortest route to report detour distance & bypassed gates!
  let extraDist = 0;
  const bypassedGates = [];
  if (hasRestrictions) {
    const freeRoute = runAStar(start, end, null);
    if (freeRoute) {
      extraDist = Math.max(0, route.totalDist - freeRoute.totalDist);
      const seenBypassed = new Set();
      for (const tg of freeRoute.traversedGates || []) {
        const st = gateStates[tg.gate.id] || 'open';
        if (st === 'closed' || (st !== 'open' && st !== tg.dir)) {
          if (!seenBypassed.has(tg.gate.id)) {
            seenBypassed.add(tg.gate.id);
            bypassedGates.push({
              gate: tg.gate,
              status: st,
            });
          }
        }
      }
    }
  }

  route.extraDist = extraDist;
  route.usedOneWayGates = usedOneWayGates;
  route.bypassedGates = bypassedGates;
  return route;
}

/**
 * Format route summary, walking time estimates (normal vs C109 crowded!), and turn-by-turn steps
 */
function formatRouteResult(points, segments) {
  const totalDist = segments.reduce((acc, s) => acc + s.dist, 0);
  const floorChanges = segments.filter((s) => s.from.floor !== s.to.floor).length;
  const usesCrosswalk = segments.some((s) => s.mode === 'crosswalk');
  const crossesEastWest =
    points.some((p) => p.x > 180) && points.some((p) => p.x < 120);

  // Normal speed: ~75 m/min (1.25 m/s) + 0.6 min per floor change + 0.5 min traffic light
  const normalMin = Math.max(1, Math.round(totalDist / 75 + floorChanges * 0.6 + (usesCrosswalk ? 0.5 : 0)));
  // C109 Peak Crowd speed: ~38 m/min + 2 min per floor change + extra bottleneck for East<->West transfer / signal queue
  const crowdMin = Math.max(
    normalMin + 1,
    Math.round(totalDist / 38 + floorChanges * 2.0 + (crossesEastWest ? 4 : 0) + (usesCrosswalk ? 2 : 0))
  );

  // Merge consecutive steps into crisp, human-readable bilingual navigation instructions
  const steps = [];
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.dist < 2 && seg.from.floor === seg.to.floor) continue;

    let icon = 'walk';
    let text = '';
    const toLabel = seg.to.label || '目标点';
    const jpHint = seg.to.jp ? ` (${seg.to.jp})` : '';

    if (seg.from.floor !== seg.to.floor) {
      const goingUp = (FLOOR_Y[seg.to.floor] ?? 0) > (FLOOR_Y[seg.from.floor] ?? 0);
      icon = goingUp ? 'up' : 'down';
      text = `乘扶梯/电梯从 ${seg.from.floor} ${goingUp ? '上至' : '下至'} ${seg.to.floor} · ${toLabel}${jpHint}`;
    } else if (seg.mode === 'moving_walk') {
      icon = 'moving';
      text = `沿自动步道前往 ${toLabel}${jpHint}`;
    } else if (seg.mode === 'crosswalk') {
      icon = 'crosswalk';
      text = `经 1F 室外斑马线过马路前往 ${toLabel}${jpHint}（注意信号灯与警备员引导）`;
    } else if (seg.mode === 'bridge') {
      icon = 'bridge';
      text = `通过联络通道前往 ${toLabel}${jpHint}`;
    } else if (seg.mode === 'outdoor') {
      icon = 'outdoor';
      text = seg.from.floor === '1F'
        ? `沿 1F 室外外周通道前往 ${toLabel}${jpHint}`
        : `沿室外高架步道前往 ${toLabel}${jpHint}`;
    } else if (i === segments.length - 1) {
      icon = 'arrive';
      text = `抵达目标：${toLabel}`;
    } else {
      icon = 'walk';
      text = `步行前往 ${toLabel}${jpHint}`;
    }

    const gateTag =
      seg.gateMeta && (seg.gateMeta.status === 'forward' || seg.gateMeta.status === 'backward')
        ? (seg.gateMeta.status === 'forward' ? seg.gateMeta.gate.forwardLabel : seg.gateMeta.gate.backwardLabel)
        : '';

    // Merge consecutive identical-mode moving_walk steps so Galleria doesn't spam 4 lines
    const prevStep = steps[steps.length - 1];
    if (prevStep && prevStep.icon === 'moving' && icon === 'moving') {
      prevStep.dist += seg.dist;
      prevStep.text = `沿自动步道直行至 ${toLabel}${jpHint}`;
      prevStep.point = seg.to;
      if (gateTag && !prevStep.gateTag) prevStep.gateTag = gateTag;
    } else {
      steps.push({
        icon,
        text,
        dist: seg.dist,
        floor: seg.to.floor,
        point: seg.to,
        gateTag,
      });
    }
  }

  return {
    points,
    segments,
    steps,
    totalDist: Math.round(totalDist),
    normalMin,
    crowdMin,
    floorChanges,
    crossesEastWest,
    usesCrosswalk,
  };
}

/**
 * Check if a point (x, z) lies inside one of our defined halls on the given floor
 */
export function detectHallAtPosition(x, z, floor) {
  for (const hall of Object.values(HALL_BY_ID)) {
    if (hall.floor !== floor) continue;
    if (
      Math.abs(x - hall.x) <= hall.w / 2 &&
      Math.abs(z - hall.z) <= hall.d / 2
    ) {
      return hall;
    }
  }
  return null;
}
