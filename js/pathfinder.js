/**
 * 3D Multi-Floor A* Pathfinder & Turn-by-Turn Instruction Generator
 * Supports dynamic attachment of any arbitrary start/end point (GPS, clicked point, or specific booth space),
 * AND Comic Market directed crowd-control gates (open / one-way forward / one-way backward / closed).
 */
import { FLOOR_Y, NAV_NODES, NAV_EDGES, HALL_BY_ID, ACCESS_GATES, CORPORATE_BOOTHS } from './venue-data.js';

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
  // Slight cost preference for moving walkways, slight penalty for floor changes so A* avoids unnecessary stairs
  const weightFactor =
    mode === 'moving_walk' ? 0.85 :
    mode === 'escalator' ? 1.35 :
    mode === 'outdoor' ? 1.05 : 1.0;
  const cost = baseDist * weightFactor + (mode === 'escalator' ? 12 : 0);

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
 * Snap a lane coordinate inside a circle hall to the exact center of the nearest OPEN aisle gap
 * between booth island tables so First-Person walkthroughs glide cleanly down open aisles!
 */
function snapToOpenAisleCoord(hallId, val) {
  const aisleSpecs = {
    east1: { start: 239.3, step: 7.4, min: 239.3, max: 320.7 },
    east2: { start: 339.08, step: 5.85, min: 339.08, max: 421.0 },
    east3: { start: 439.3, step: 7.4, min: 439.3, max: 520.7 },
    east7: { start: 579.52, step: 4.95, min: 579.52, max: 688.4 },
    west1: { start: 94.25, step: 7.5, min: 94.25, max: 214.25 },
    west2: { start: 94.25, step: 7.5, min: 94.25, max: 214.25 },
    south1: { start: 165.8, step: 6.4, min: 165.8, max: 229.8 },
    south2: { start: 242.5, step: 7.0, min: 242.5, max: 305.5 },
  };
  const spec = aisleSpecs[hallId];
  if (!spec) return val;
  const idx = Math.round((val - spec.start) / spec.step);
  return Math.max(spec.min, Math.min(spec.max, spec.start + idx * spec.step));
}

/**
 * Obstacle-avoiding 2D orthogonal grid A* inside a Corporate Hall (West 3/4, South 3/4)
 * Guarantees routes NEVER cut diagonally through corporate pavilions!
 */
function routeInCorporateHall(hallId, fromPt, toPt) {
  const hall = HALL_BY_ID[hallId];
  if (!hall) return [{ from: fromPt, to: toPt, mode: 'walk', dist: dist3D(fromPt, toPt) }];

  const booths = CORPORATE_BOOTHS.filter((b) => b.hallId === hallId);
  const step = 1.5;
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

  // Build obstacle grid (0.65m clearance around every corporate booth box so all 127-booth aisles stay open!)
  const blocked = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    const wz = minZ + r * step;
    for (let c = 0; c < cols; c++) {
      const wx = minX + c * step;
      for (const b of booths) {
        if (Math.abs(wx - b.x) <= b.w / 2 + 0.65 && Math.abs(wz - b.z) <= b.d / 2 + 0.65) {
          blocked[r * cols + c] = 1;
          break;
        }
      }
    }
  }

  // Snap a point (which may sit inside a booth center) to the nearest open aisle cell!
  const snapFree = (pt) => {
    const g = toGrid(pt.x, pt.z);
    if (!blocked[g.r * cols + g.c]) return g;
    let best = g;
    let bestD = Infinity;
    for (let rad = 1; rad <= 20; rad++) {
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          if (Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
          const nr = g.r + dr;
          const nc = g.c + dc;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
          if (blocked[nr * cols + nc]) continue;
          const w = toWorld(nc, nr);
          const d = Math.hypot(w.x - pt.x, w.z - pt.z);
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

  // Assemble clean waypoints: start -> aisle corners -> stand right in front aisle facing target booth!
  const waypoints = [];
  const firstWorld = toWorld(corners[0].c, corners[0].r);
  const startInsideBooth = blocked[toGrid(fromPt.x, fromPt.z).r * cols + toGrid(fromPt.x, fromPt.z).c] === 1;
  const endInsideBooth = blocked[toGrid(toPt.x, toPt.z).r * cols + toGrid(toPt.x, toPt.z).c] === 1;

  if (startInsideBooth) {
    waypoints.push({ ...fromPt, x: firstWorld.x, z: firstWorld.z });
  } else {
    waypoints.push(fromPt);
    if (Math.hypot(firstWorld.x - fromPt.x, firstWorld.z - fromPt.z) > 1.5) {
      waypoints.push({ id: `__corp_s_${hallId}__`, x: firstWorld.x, z: firstWorld.z, floor: fromPt.floor, label: `${hall.name} 展位过道`, jp: `${hall.jpName} 通路`, hallId });
    }
  }

  for (let i = 1; i < corners.length - 1; i++) {
    const w = toWorld(corners[i].c, corners[i].r);
    waypoints.push({
      id: `__corp_${hallId}_${i}__`,
      x: w.x,
      z: w.z,
      floor: fromPt.floor,
      label: `${hall.name} 展位过道`,
      jp: `${hall.jpName} 通路`,
      hallId,
    });
  }

  const lastWorld = toWorld(corners[corners.length - 1].c, corners[corners.length - 1].r);
  if (endInsideBooth) {
    // Stop cleanly in the open aisle right outside the booth facade so route & FPV face the booth without clipping inside!
    waypoints.push({ ...toPt, x: lastWorld.x, z: lastWorld.z });
  } else {
    if (Math.hypot(lastWorld.x - toPt.x, lastWorld.z - toPt.z) > 1.5) {
      waypoints.push({ id: `__corp_e_${hallId}__`, x: lastWorld.x, z: lastWorld.z, floor: fromPt.floor, label: `${hall.name} 展位过道`, jp: `${hall.jpName} 通路`, hallId });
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
 * Insert clean orthogonal open-aisle waypoints when moving between a hall entrance and an interior booth,
 * ensuring First-Person walkthroughs follow real open aisles and NEVER walk over circle tables or corporate pavilions!
 */
function expandHallAisleSegment(fromPt, toPt, mode) {
  if (fromPt.floor !== toPt.floor || mode !== 'walk') {
    return [{ from: fromPt, to: toPt, mode, dist: dist3D(fromPt, toPt) }];
  }

  // Corporate hall obstacle-free orthogonal routing (West 3/4, South 3/4) — including entry<->booth AND internal cross-hall edges!
  const corpHallId =
    (fromPt.hallId && HALL_BY_ID[fromPt.hallId]?.type === 'corporate' && (toPt.hallId === fromPt.hallId || toPt.id === '__END__'))
      ? fromPt.hallId
      : (toPt.hallId && HALL_BY_ID[toPt.hallId]?.type === 'corporate' && (fromPt.hallId === toPt.hallId || fromPt.id === '__START__'))
        ? toPt.hallId
        : null;
  if (corpHallId) {
    return routeInCorporateHall(corpHallId, fromPt, toPt);
  }

  const hallId = toPt.id === '__END__' ? toPt.hallId : fromPt.id === '__START__' ? fromPt.hallId : null;
  if (!hallId || !HALL_BY_ID[hallId]) {
    return [{ from: fromPt, to: toPt, mode, dist: dist3D(fromPt, toPt) }];
  }
  const hall = HALL_BY_ID[hallId];
  if (hall.type !== 'circle') {
    return [{ from: fromPt, to: toPt, mode, dist: dist3D(fromPt, toPt) }];
  }

  // Strictly expand ONLY between a hall's entrance door and the virtual __START__ / __END__ booth point!
  // Never expand corridor-to-corridor edges like link_space -> e7_entry or e3_entry -> galleria_end_1f!
  const isEntryToBooth = fromPt.type === 'hall_entry' && fromPt.hallId === hallId && toPt.id === '__END__';
  const isBoothToEntry = toPt.type === 'hall_entry' && toPt.hallId === hallId && fromPt.id === '__START__';
  if (!isEntryToBooth && !isBoothToEntry) {
    return [{ from: fromPt, to: toPt, mode, dist: dist3D(fromPt, toPt) }];
  }

  const dx = Math.abs(toPt.x - fromPt.x);
  const dz = Math.abs(toPt.z - fromPt.z);
  if (dx < 4 && dz < 4) {
    return [{ from: fromPt, to: toPt, mode, dist: dist3D(fromPt, toPt) }];
  }

  const frontAisleHorizontal = ['east1', 'east2', 'east3', 'east7'].includes(hallId);
  const boothPt = isEntryToBooth ? toPt : fromPt;
  const entryPt = isEntryToBooth ? fromPt : toPt;
  const waypoints = [fromPt];

  if (frontAisleHorizontal) {
    const openX = snapToOpenAisleCoord(hallId, boothPt.x);
    const frontZ = entryPt.z;
    // Stand in the aisle directly in front of the target booth (avoiding stepping onto the wall table itself)
    const wallStopZ =
      hallId === 'east7'
        ? Math.max(-103, boothPt.z)
        : Math.min(98.5, boothPt.z);

    if (isEntryToBooth) {
      const p1 = { id: `__aisle_f_${hallId}__`, x: openX, z: frontZ, floor: fromPt.floor, label: `${hall.name} 主通道`, jp: `${hall.jpName} 通路`, hallId };
      const p2 = { id: `__aisle_l_${hallId}__`, x: openX, z: wallStopZ, floor: fromPt.floor, label: `${hall.name} 摊位过道`, jp: `${hall.jpName} 通路`, hallId };
      if (Math.hypot(p1.x - fromPt.x, p1.z - fromPt.z) > 2) waypoints.push(p1);
      if (Math.hypot(p2.x - toPt.x, p2.z - toPt.z) > 2.5) waypoints.push(p2);
    } else {
      const p1 = { id: `__aisle_l_${hallId}__`, x: openX, z: wallStopZ, floor: fromPt.floor, label: `${hall.name} 摊位过道`, jp: `${hall.jpName} 通路`, hallId };
      const p2 = { id: `__aisle_f_${hallId}__`, x: openX, z: frontZ, floor: fromPt.floor, label: `${hall.name} 主通道`, jp: `${hall.jpName} 通路`, hallId };
      if (Math.hypot(p1.x - fromPt.x, p1.z - fromPt.z) > 2.5) waypoints.push(p1);
      if (Math.hypot(p2.x - toPt.x, p2.z - toPt.z) > 2) waypoints.push(p2);
    }
  } else {
    const openZ = snapToOpenAisleCoord(hallId, boothPt.z);
    const frontX = entryPt.x;
    const wallStopX =
      hallId === 'west1'
        ? Math.min(95.5, boothPt.x)
        : hallId === 'west2'
          ? Math.max(-79.5, boothPt.x)
          : Math.max(-165.5, boothPt.x);

    if (isEntryToBooth) {
      const p1 = { id: `__aisle_f_${hallId}__`, x: frontX, z: openZ, floor: fromPt.floor, label: `${hall.name} 主通道`, jp: `${hall.jpName} 通路`, hallId };
      const p2 = { id: `__aisle_l_${hallId}__`, x: wallStopX, z: openZ, floor: fromPt.floor, label: `${hall.name} 摊位过道`, jp: `${hall.jpName} 通路`, hallId };
      if (Math.hypot(p1.x - fromPt.x, p1.z - fromPt.z) > 2) waypoints.push(p1);
      if (Math.hypot(p2.x - toPt.x, p2.z - toPt.z) > 2.5) waypoints.push(p2);
    } else {
      const p1 = { id: `__aisle_l_${hallId}__`, x: wallStopX, z: openZ, floor: fromPt.floor, label: `${hall.name} 摊位过道`, jp: `${hall.jpName} 通路`, hallId };
      const p2 = { id: `__aisle_f_${hallId}__`, x: frontX, z: openZ, floor: fromPt.floor, label: `${hall.name} 主通道`, jp: `${hall.jpName} 通路`, hallId };
      if (Math.hypot(p1.x - fromPt.x, p1.z - fromPt.z) > 2.5) waypoints.push(p1);
      if (Math.hypot(p2.x - toPt.x, p2.z - toPt.z) > 2) waypoints.push(p2);
    }
  }

  waypoints.push(toPt);
  const segs = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    segs.push({ from: waypoints[i], to: waypoints[i + 1], mode: 'walk', dist: dist3D(waypoints[i], waypoints[i + 1]) });
  }
  return segs;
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
      segs = routeInCorporateHall(hall.id, pStart, pEnd);
    } else if (hall && hall.type === 'circle') {
      const frontAisleHorizontal = ['east1', 'east2', 'east3', 'east7'].includes(hall.id);
      const entryNode = NAV_NODES[hall.entryNode];
      const wps = [pStart];
      if (frontAisleHorizontal) {
        const ax1 = snapToOpenAisleCoord(hall.id, pStart.x);
        const ax2 = snapToOpenAisleCoord(hall.id, pEnd.x);
        const frontZ = entryNode ? entryNode.z : hall.z - hall.d / 2 + 6;
        if (Math.abs(ax1 - ax2) < 2.2) {
          wps.push({ id: '__aisle_s__', x: ax1, z: pStart.z, floor: start.floor, label: `${hall.name} 摊位过道`, hallId: hall.id });
          wps.push({ id: '__aisle_e__', x: ax1, z: pEnd.z, floor: start.floor, label: `${hall.name} 摊位过道`, hallId: hall.id });
        } else {
          wps.push({ id: '__aisle_s1__', x: ax1, z: pStart.z, floor: start.floor, label: `${hall.name} 摊位过道`, hallId: hall.id });
          wps.push({ id: '__aisle_f1__', x: ax1, z: frontZ, floor: start.floor, label: `${hall.name} 主通道`, hallId: hall.id });
          wps.push({ id: '__aisle_f2__', x: ax2, z: frontZ, floor: start.floor, label: `${hall.name} 主通道`, hallId: hall.id });
          wps.push({ id: '__aisle_e1__', x: ax2, z: pEnd.z, floor: start.floor, label: `${hall.name} 摊位过道`, hallId: hall.id });
        }
      } else {
        const az1 = snapToOpenAisleCoord(hall.id, pStart.z);
        const az2 = snapToOpenAisleCoord(hall.id, pEnd.z);
        const frontX = entryNode ? entryNode.x : hall.x;
        if (Math.abs(az1 - az2) < 2.2) {
          wps.push({ id: '__aisle_s__', x: pStart.x, z: az1, floor: start.floor, label: `${hall.name} 摊位过道`, hallId: hall.id });
          wps.push({ id: '__aisle_e__', x: pEnd.x, z: az1, floor: start.floor, label: `${hall.name} 摊位过道`, hallId: hall.id });
        } else {
          wps.push({ id: '__aisle_s1__', x: pStart.x, z: az1, floor: start.floor, label: `${hall.name} 摊位过道`, hallId: hall.id });
          wps.push({ id: '__aisle_f1__', x: frontX, z: az1, floor: start.floor, label: `${hall.name} 主通道`, hallId: hall.id });
          wps.push({ id: '__aisle_f2__', x: frontX, z: az2, floor: start.floor, label: `${hall.name} 主通道`, hallId: hall.id });
          wps.push({ id: '__aisle_e1__', x: pEnd.x, z: az2, floor: start.floor, label: `${hall.name} 摊位过道`, hallId: hall.id });
        }
      }
      wps.push(pEnd);
      segs = [];
      for (let i = 0; i < wps.length - 1; i++) {
        const d = dist3D(wps[i], wps[i + 1]);
        if (d > 0.3) segs.push({ from: wps[i], to: wps[i + 1], mode: 'walk', dist: d });
      }
      if (segs.length === 0) segs = [{ from: pStart, to: pEnd, mode: 'walk', dist: dist3D(pStart, pEnd) }];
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
  const crossesEastWest =
    points.some((p) => p.x > 180) && points.some((p) => p.x < 120);

  // Normal speed: ~75 m/min (1.25 m/s) + 0.6 min per floor change
  const normalMin = Math.max(1, Math.round(totalDist / 75 + floorChanges * 0.6));
  // C109 Peak Crowd speed: ~38 m/min + 2 min per floor change + extra bottleneck for East<->West transfer
  const crowdMin = Math.max(
    normalMin + 1,
    Math.round(totalDist / 38 + floorChanges * 2.0 + (crossesEastWest ? 4 : 0))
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
    } else if (seg.mode === 'bridge') {
      icon = 'bridge';
      text = `通过联络通道前往 ${toLabel}${jpHint}`;
    } else if (seg.mode === 'outdoor') {
      icon = 'outdoor';
      text = `沿室外高架步道前往 ${toLabel}${jpHint}`;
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
