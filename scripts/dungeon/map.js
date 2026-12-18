// map.js — the interactive SVG map for a cluster (inline and fullscreen).
//
// Reads the cluster model: cluster.rooms (nodes, with neighbors) and cluster.map
// ({ edges: Map, nodeRatios }). Card text and TOMB icons come from each room's
// card model (cards.js), so the map always matches the cards.
//
// Each build registers its window/document listeners on an AbortController and
// aborts the previous build's controller for the same view, so redrawing never
// piles up listeners. Pointer events make dragging and panning work on touch.

const CONN_ICONS = ['', 'O', 'UL', 'L', 'T', 'S', '✕'];

function svgEl(tag, attrs = {}, children = []) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const c of children) el.appendChild(c);
  return el;
}

// Zoom functions keyed by `${clusterId}` or `${clusterId}-fs`
const svgZoomControls = {};

// AbortController of the live build for each view key
const mapControllers = {};

function abortMapListeners(clusterId) {
  for (const key of [String(clusterId), `${clusterId}-fs`]) {
    if (mapControllers[key]) { mapControllers[key].abort(); delete mapControllers[key]; }
  }
}

// Active floor index per tower node in fullscreen: key = `${clusterId}-${nodeIdx}`
const towerActiveFloor = {};

function zoomSVG(clusterId, fullscreen, delta) {
  const key = clusterId + (fullscreen ? '-fs' : '');
  if (svgZoomControls[key]) svgZoomControls[key](delta);
}

// Cycle active floor for a tower node in fullscreen and redraw
function cycleTowerFloor(clusterId, nodeIdx, floorIdx) {
  towerActiveFloor[`${clusterId}-${nodeIdx}`] = floorIdx;
  const cluster = clusters[clusterId];
  if (!cluster) return;
  const body = document.getElementById('map-fullscreen-body');
  if (body) {
    // Preserve current viewBox before rebuild
    const existingSvg = body.querySelector('svg');
    const savedViewBox = existingSvg ? existingSvg.getAttribute('viewBox') : null;

    body.innerHTML = '';
    const svg = buildSVGMap(cluster, true);
    svg.style.width = '100%';
    svg.style.height = '100%';
    body.appendChild(svg);

    // Restore viewBox so pan/zoom position is unchanged
    if (savedViewBox) {
      const [x, y, w, h] = savedViewBox.split(' ').map(Number);
      const restoreFn = svgZoomControls[`${clusterId}-fs-restore`];
      if (restoreFn) restoreFn(x, y, w, h);
      else svg.setAttribute('viewBox', savedViewBox);
    }

    // Fade in the new front card content immediately
    const nodeG = svg.querySelector(`.node-group[data-idx="${nodeIdx}"]`);
    if (nodeG) {
      const fo = nodeG.querySelector('foreignObject');
      const headerText = nodeG.querySelector('[data-front-card] text');
      [fo && fo.firstChild, headerText].forEach(el => {
        if (!el) return;
        el.style.opacity = '0';
        requestAnimationFrame(() => {
          el.style.transition = 'opacity 0.15s ease';
          el.style.opacity = '1';
        });
      });
    }
  }
}

function buildSVGMap(cluster, fullscreen = false) {
  const clusterIdx = cluster.id;
  const nodes = cluster.rooms;
  const state = cluster.map;
  const { edges } = state;
  const svgId = `svgmap-${clusterIdx}${fullscreen ? '-fs' : ''}`;

  const viewKey = clusterIdx + (fullscreen ? '-fs' : '');
  if (mapControllers[viewKey]) mapControllers[viewKey].abort();
  const controller = new AbortController();
  mapControllers[viewKey] = controller;
  const signal = controller.signal;

  const TILE_H = fullscreen ? CELL_H * 2.5 : CELL_H;
  let maxC = 0, maxR = 0;
  for (const n of nodes) { maxC = Math.max(maxC, n.pos.col+n.fp.cols-1); maxR = Math.max(maxR, n.pos.row+n.fp.rows-1); }
  const cols = maxC+1+PAD*2, rows = maxR+1+PAD*2;
  const W = cols*CELL_W, H = rows * (fullscreen ? TILE_H : CELL_H);
  const baseW = W;

  const renderH = rows * TILE_H;
  const nodePos = state.nodeRatios.map(r => ({
    x: r.rx * baseW,
    y: r.ry * renderH,
  }));

  const svg = svgEl('svg', {
    id: svgId,
    width: W, height: H,
    viewBox: `0 0 ${W} ${H}`,
    style: `display:block;width:100%;height:auto;font-family:"National Park",sans-serif;user-select:none;cursor:default;touch-action:${fullscreen ? 'none' : 'pan-y'};`
  });

  const MIN_W = W / (fullscreen ? H / TILE_H : 10);
  const MAX_W = W / 0.3;
  const vb = { x: 0, y: 0, w: W, h: H };

  let contentMinX = 0, contentMinY = 0, contentMaxX = W, contentMaxY = H;

  function applyViewBox() {
    const PEEK = TILE_H * 0.6;
    vb.x = Math.min(contentMaxX - PEEK, Math.max(contentMinX - vb.w + PEEK, vb.x));
    vb.y = Math.min(contentMaxY - PEEK, Math.max(contentMinY - vb.h + PEEK, vb.y));
    svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
  }

  function toSVGCoords(clientX, clientY) {
    const pt = svg.createSVGPoint();
    pt.x = clientX; pt.y = clientY;
    const svgP = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x: svgP.x, y: svgP.y };
  }

  function getZoom() { return W / vb.w; }

  const bgRect = svgEl('rect', { width: W, height: H, fill: '#fff9f5' });
  svg.appendChild(bgRect);
  const dotGroup = svgEl('g', { opacity: '0.35' });
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    dotGroup.appendChild(svgEl('circle', { cx: c*CELL_W+CELL_W/2, cy: r*TILE_H+TILE_H/2, r: 1.5, fill: '#9ecee6' }));
  }
  svg.appendChild(dotGroup);

  const edgeLayer = svgEl('g', { id: `${svgId}-edges` });
  svg.appendChild(edgeLayer);

  const ghostLine1 = svgEl('line', { stroke: '#3fb5cc', 'stroke-width': '1', 'stroke-dasharray': '5,3', opacity: '0', 'pointer-events': 'none' });
  const ghostLine2 = svgEl('line', { stroke: '#3fb5cc', 'stroke-width': '1', 'stroke-dasharray': '5,3', opacity: '0', 'pointer-events': 'none' });
  svg.appendChild(ghostLine1);
  svg.appendChild(ghostLine2);

  const nodeLayer = svgEl('g', { id: `${svgId}-nodes` });
  svg.appendChild(nodeLayer);

  let connectMode = false;
  let connectFrom = null;
  let dragging = null;
  let suppressNodeClick = false;
  let highlightedNode = null;

  function boxEdgePoint(cx, cy, tx, ty, hw, hh) {
    const dx = tx - cx, dy = ty - cy;
    if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return { x: cx, y: cy };
    const tX = Math.abs(dx) > 0.001 ? hw / Math.abs(dx) : Infinity;
    const tY = Math.abs(dy) > 0.001 ? hh / Math.abs(dy) : Infinity;
    const t = Math.min(tX, tY);
    return { x: cx + dx * t, y: cy + dy * t };
  }

  function removeEdge(key, edge) {
    edges.delete(key);
    nodes[edge.i].neighbors = nodes[edge.i].neighbors.filter(x => x !== edge.j);
    nodes[edge.j].neighbors = nodes[edge.j].neighbors.filter(x => x !== edge.i);
  }

  function drawEdges() {
    edgeLayer.innerHTML = '';
    for (const [key, edge] of edges) {
      if (edge.level < 0) continue;
      const ax = nodePos[edge.i].x, ay = nodePos[edge.i].y;
      const bx = nodePos[edge.j].x, by = nodePos[edge.j].y;
      const dx = bx-ax, dy = by-ay, len = Math.sqrt(dx*dx+dy*dy);
      if (len < 1) continue;
      const px = -dy/len*9, py = dx/len*9;

      const niA = nodes[edge.i], niB = nodes[edge.j];
      const hwA = niA.fp.cols*CELL_W/2 - MARGIN, hhA = TILE_H/2 - MARGIN;
      const hwB = niB.fp.cols*CELL_W/2 - MARGIN, hhB = TILE_H/2 - MARGIN;
      const edgeA = boxEdgePoint(ax, ay, bx, by, hwA, hhA);
      const edgeB = boxEdgePoint(bx, by, ax, ay, hwB, hhB);
      const mx = (edgeA.x + edgeB.x) / 2, my = (edgeA.y + edgeB.y) / 2;

      const isGone = edge.level === 6;
      const isSecret = edge.level === 5;
      const edgeG = svgEl('g', { class: 'edge-group', 'data-key': key, style: 'cursor:pointer' });

      const lineStroke = isGone ? '#fa8072' : '#9ecee6';
      const lineAttrs = isGone ? { 'stroke-dasharray': '6,4', opacity: '0.5' }
                      : isSecret ? { 'stroke-dasharray': '2,4' } : {};
      edgeG.appendChild(svgEl('line', {
        x1: ax+px, y1: ay+py, x2: bx+px, y2: by+py,
        stroke: lineStroke, 'stroke-width': '1', 'stroke-linecap': 'round', ...lineAttrs
      }));
      edgeG.appendChild(svgEl('line', {
        x1: ax-px, y1: ay-py, x2: bx-px, y2: by-py,
        stroke: lineStroke, 'stroke-width': '1', 'stroke-linecap': 'round', ...lineAttrs
      }));
      edgeG.appendChild(svgEl('line', {
        x1: ax, y1: ay, x2: bx, y2: by,
        stroke: 'transparent', 'stroke-width': '16'
      }));

      const icon = CONN_ICONS[edge.level];
      const badgeR = 14;
      if (isGone) {
        const badgeG = svgEl('g');
        badgeG.appendChild(svgEl('circle', { cx: mx, cy: my, r: badgeR, fill: '#fff9f5', stroke: '#fa8072', 'stroke-width': '1' }));
        const xt = svgEl('text', {
          x: mx, y: my, 'text-anchor': 'middle', 'dominant-baseline': 'central',
          'font-size': '13', 'font-weight': 'bold', 'font-family': '"National Park",sans-serif', fill: '#fa8072'
        });
        xt.textContent = '✕';
        badgeG.appendChild(xt);
        edgeG.appendChild(badgeG);
      } else if (icon !== '') {
        const isTrapped = edge.level === 4;
        const badgeG = svgEl('g');
        badgeG.appendChild(svgEl('circle', { cx: mx, cy: my, r: badgeR, fill: '#fff9f5', stroke: isTrapped ? '#fa8072' : '#9ecee6', 'stroke-width': '0.75' }));
        badgeG.appendChild(svgEl('text', {
          x: mx, y: my, 'text-anchor': 'middle', 'dominant-baseline': 'central',
          'font-size': '11', 'font-weight': 'bold', 'font-family': '"National Park",sans-serif', fill: isTrapped ? '#fa8072' : '#262626'
        }));
        badgeG.querySelector('text').textContent = icon;
        edgeG.appendChild(badgeG);
      }

      edgeG.addEventListener('mouseenter', () => {
        if (connectMode || dragging) return;
        edgeG.querySelectorAll('line[stroke="#9ecee6"]').forEach(l => l.setAttribute('stroke', '#3fb5cc'));
        edgeG.querySelectorAll('circle[stroke="#9ecee6"]').forEach(c => c.setAttribute('stroke', '#3fb5cc'));
      });
      edgeG.addEventListener('mouseleave', () => {
        edgeG.querySelectorAll('line[stroke="#3fb5cc"]').forEach(l => l.setAttribute('stroke', '#9ecee6'));
        edgeG.querySelectorAll('circle[stroke="#3fb5cc"]').forEach(c => c.setAttribute('stroke', '#9ecee6'));
      });

      // Click cycles the door type; after "Gone" it removes the connection.
      edgeG.addEventListener('click', (e) => {
        if (connectMode || dragging) return;
        e.stopPropagation();
        if (edge.level === 6) removeEdge(key, edge);
        else edge.level = edge.level + 1;
        onMapChanged(cluster);
        drawEdges();
        drawNodes();
      });
      edgeG.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        removeEdge(key, edge);
        onMapChanged(cluster);
        drawEdges();
        drawNodes();
      });

      edgeLayer.appendChild(edgeG);
    }
  }

  function drawNodes() {
    nodeLayer.innerHTML = '';
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const cx = nodePos[i].x, cy = nodePos[i].y;
      const boxW = (fullscreen ? node.fp.cols*CELL_W : CELL_W) - MARGIN*2;
      const boxH = TILE_H - MARGIN*2;
      const x = cx - boxW/2, y = cy - boxH/2;
      const HEADER_H = 28;
      const isHighlighted = highlightedNode === i;

      // Tower stack setup (fullscreen only)
      const isTowerStack = fullscreen && node.kind === 'tower' && node.floors && node.floors.length > 1;
      const stackKey = `${clusterIdx}-${i}`;
      const activeFloorIdx = isTowerStack ? (towerActiveFloor[stackKey] || 0) : 0;
      const peekCount = isTowerStack ? node.floors.length - 1 : 0;
      const peekH = peekCount * HEADER_H;
      // Peek tabs sit above the front card: total visual top = y - peekH
      const totalVisualH = boxH + peekH;

      const g = svgEl('g', {
        class: 'node-group',
        'data-idx': i,
        style: 'cursor:grab'
      });

      // Shadow — covers full visual height including peek tabs
      g.appendChild(svgEl('rect', {
        x: x+3, y: y - peekH + 3, width: boxW, height: totalVisualH, rx: 5,
        fill: 'rgba(0,0,0,0.08)'
      }));

      const fillColor = isHighlighted ? '#e8f8fc' : '#fffefd';
      const strokeColor = isHighlighted ? '#3fb5cc' : '#9ecee6';
      const strokeW = isHighlighted ? '1.5' : '0.75';
      const letters = FLOOR_LETTERS;

      // ── Peek tabs (rendered before front card so front card paints over the bottom of each tab) ──
      if (isTowerStack) {
        // Collect non-active floors in order, assign tab slots top-to-bottom
        const otherFloors = node.floors.map((f, fi) => ({ f, fi })).filter(({ fi }) => fi !== activeFloorIdx);
        otherFloors.forEach(({ f, fi }, tabSlot) => {
          const tabY = y - peekH + tabSlot * HEADER_H;
          // Wrap visual elements so animateTransform moves them together
          const tabVisualGroup = svgEl('g');
          // Tab background — full card height, no border at rest
          tabVisualGroup.appendChild(svgEl('rect', {
            x, y: tabY, width: boxW, height: boxH, rx: 5,
            fill: '#f0f4f6', stroke: 'none'
          }));
          // Tab label
          const tabLabel = svgEl('text', {
            x: x + 10, y: tabY + HEADER_H / 2 + 1,
            'text-anchor': 'start', 'dominant-baseline': 'central',
            'font-size': fullscreen ? '14' : '22', 'font-weight': 'bold', fill: '#999',
            'font-family': '"National Park",sans-serif',
            'pointer-events': 'none'
          });
          tabLabel.textContent = `${node.roomNum}${letters[fi]}. ${f.card.title}`;
          tabVisualGroup.appendChild(tabLabel);
          g.appendChild(tabVisualGroup);
          // Clickable hit target — stopPropagation prevents connect-mode trigger
          const tabHit = svgEl('rect', {
            x, y: tabY, width: boxW, height: HEADER_H,
            fill: 'transparent', style: 'cursor:pointer'
          });
          // Hover: show blue border and whiten fill
          tabHit.addEventListener('mouseenter', () => {
            const r = tabVisualGroup.querySelector('rect');
            if (r) {
              r.setAttribute('fill', '#ffffff');
              r.setAttribute('stroke', strokeColor);
              r.setAttribute('stroke-width', '0.75');
            }
          });
          tabHit.addEventListener('mouseleave', () => {
            const r = tabVisualGroup.querySelector('rect');
            if (r) {
              r.setAttribute('fill', '#f0f4f6');
              r.setAttribute('stroke', 'none');
            }
          });
          tabHit.addEventListener('click', (e) => {
            e.stopPropagation();

            const PHASE1_DUR = 80;
            const PHASE2_DUR = 200;

            const PEEK_LEFT = boxW * 0.45;
            const slideDownY = peekH - tabSlot * HEADER_H;

            // On click: swap borders immediately
            const tabRect = tabVisualGroup.querySelector('rect');
            if (tabRect) tabRect.setAttribute('stroke', strokeColor);
            const frontRect = frontCardGroup.querySelector('rect');
            if (frontRect) frontRect.setAttribute('stroke', '#d0dde5');

            // Fade out front card content AND header text
            const fo = frontCardGroup.querySelector('foreignObject');
            if (fo && fo.firstChild) {
              fo.firstChild.style.transition = 'opacity 0.08s ease';
              fo.firstChild.style.opacity = '0';
            }
            const frontHeaderText = frontCardGroup.querySelector('text');
            if (frontHeaderText) {
              frontHeaderText.style.transition = 'opacity 0.08s ease';
              frontHeaderText.style.opacity = '0';
            }

            function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
            function easeInOut(t) { return t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t+2, 3)/2; }

            // Phase 1: incoming tab slides left only
            const p1Start = performance.now();
            function phase1(now) {
              const t = Math.min((now - p1Start) / PHASE1_DUR, 1);
              const e = easeOut(t);
              tabVisualGroup.setAttribute('transform', `translate(${-PEEK_LEFT * e} 0)`);
              if (t < 1) {
                requestAnimationFrame(phase1);
              } else {
                // Phase 1 done — start phase 2
                const p2Start = performance.now();
                function phase2(now) {
                  const t = Math.min((now - p2Start) / PHASE2_DUR, 1);
                  const e = easeInOut(t);

                  // Incoming: from (-PEEK_LEFT, 0) arc diagonally to (0, slideDownY)
                  const inX = -PEEK_LEFT * (1 - e);
                  const inY = slideDownY * e;
                  tabVisualGroup.setAttribute('transform', `translate(${inX} ${inY})`);

                  // Outgoing: slides straight up by slideDownY to its new peek slot
                  const outY = -slideDownY * e;
                  frontCardGroup.setAttribute('transform', `translate(0 ${outY})`);

                  if (t < 1) {
                    requestAnimationFrame(phase2);
                  } else {
                    cycleTowerFloor(clusterIdx, i, fi);
                  }
                }
                requestAnimationFrame(phase2);
              }
            }
            requestAnimationFrame(phase1);
          });
          g.appendChild(tabHit);
        });
      }

      // ── Front card ──
      // Wrap in a group so rAF animation can transform it as one unit
      const frontCardGroup = svgEl('g', isTowerStack ? { 'data-front-card': '1' } : {});

      // Main rect — sits at normal y, covers boxH (peek tabs extend above it)
      frontCardGroup.appendChild(svgEl('rect', {
        x, y, width: boxW, height: boxH, rx: 5,
        fill: fillColor, stroke: strokeColor, 'stroke-width': strokeW
      }));

      // Header divider
      frontCardGroup.appendChild(svgEl('line', {
        x1: x+5, y1: y+HEADER_H, x2: x+boxW-5, y2: y+HEADER_H,
        stroke: 'rgba(250,128,114,0.5)', 'stroke-width': '0.75'
      }));

      // Header label — shows active floor for tower stacks
      let headerLabel;
      if (isTowerStack) {
        const af = node.floors[activeFloorIdx];
        headerLabel = `${node.roomNum}${letters[activeFloorIdx]}. ${af.card.title}${node.isEntrance && activeFloorIdx === 0 ? ' ▲' : ''}`;
      } else {
        const title = nodeCards(node)[0].title;
        headerLabel = `${node.roomNum ? node.roomNum + '. ' : ''}${title}${node.isEntrance ? ' ▲' : ''}`;
      }
      const headerText = svgEl('text', {
        x: x+7, y: y+HEADER_H/2+1,
        'text-anchor': 'start', 'dominant-baseline': 'central',
        'font-size': fullscreen ? '14' : '22', 'font-weight': 'bold', fill: '#262626',
        'font-family': '"National Park",sans-serif'
      });
      headerText.textContent = headerLabel;
      frontCardGroup.appendChild(headerText);

      if (fullscreen) {
        // EDIT button links to active floor for tower stacks
        const editCardId = isTowerStack
          ? `card-${clusterIdx}-${i}-f${activeFloorIdx}`
          : node.kind === 'tower'
            ? `card-${clusterIdx}-${i}-f0`
            : `card-${clusterIdx}-${i}`;
        const btnW = 36, btnH = 16, btnX = x + boxW - btnW - 6, btnY = y + (HEADER_H - btnH) / 2;
        const editBtn = svgEl('g', { style: 'cursor:pointer', onclick: `event.stopPropagation(); scrollToCard('${editCardId}')` });
        editBtn.appendChild(svgEl('rect', {
          x: btnX, y: btnY, width: btnW, height: btnH, rx: 3,
          fill: 'none', stroke: 'var(--blue-light)', 'stroke-width': '0.75'
        }));
        const editLabel = svgEl('text', {
          x: btnX + btnW/2, y: btnY + btnH/2 + 1,
          'text-anchor': 'middle', 'dominant-baseline': 'central',
          'font-size': '9', 'font-weight': 'bold', 'letter-spacing': '0.5',
          fill: '#7d7d7d', 'font-family': '"National Park",sans-serif'
        });
        editLabel.textContent = 'EDIT';
        editBtn.appendChild(editLabel);
        frontCardGroup.appendChild(editBtn);
      }

      g.appendChild(frontCardGroup);

      // Lines come from the card models: TOMB icons for the inline map, the
      // full card text in fullscreen.
      const lines = [];
      if (fullscreen) {
        if (isTowerStack) {
          lines.push(...cardDetailLines(node.floors[activeFloorIdx].card));
        } else if (node.kind === 'tower') {
          node.floors.forEach((f, fi) => {
            if (fi > 0) lines.push({ text: '───' });
            lines.push({ text: 'Floor ' + (fi + 1), bold: true, bullet: 'none' });
            lines.push(...cardDetailLines(f.card));
          });
        } else {
          lines.push(...cardDetailLines(node.card));
        }
      } else {
        nodeCards(node).forEach((card, ci) => {
          if (ci > 0) lines.push({ redDivider: true });
          lines.push(...tombIcons(card));
        });
      }

      const LINE_H = fullscreen ? 18 : 21, PAD_X = 10;
      const maxLineW = boxW - PAD_X * 2;
      const fontSize = fullscreen ? 13 : 14;

      const _measureCanvas = document.createElement('canvas');
      const _mCtx = _measureCanvas.getContext('2d');
      function measureText(str, bold) {
        _mCtx.font = `${bold ? 'bold ' : ''}${fontSize}px "National Park", sans-serif`;
        return _mCtx.measureText(str).width;
      }

      function wrapLine(str, bold, maxW) {
        const w = maxW || maxLineW;
        const words = str.split(' ');
        const out = [];
        let cur = '';
        for (const wd of words) {
          const test = cur ? cur + ' ' + wd : wd;
          if (measureText(test, bold) > w && cur) { out.push(cur); cur = wd; }
          else { cur = test; }
        }
        if (cur) out.push(cur);
        return out.length ? out : [str];
      }

      if (!fullscreen) {
        // Mini-map: stacked TOMB icons
        const ICON_SIZE = 16, ICON_GAP = 3;
        const iconSet = lines.filter(l => l.tombIcon);
        if (iconSet.length > 0) {
          const totalIconW = iconSet.length * ICON_SIZE + (iconSet.length - 1) * ICON_GAP;
          const iconStartX = cx - totalIconW / 2;
          const iconY = y + HEADER_H + (boxH - HEADER_H) / 2 - ICON_SIZE / 2;
          iconSet.forEach((ic, ii) => {
            const ix = iconStartX + ii * (ICON_SIZE + ICON_GAP);
            const iconG = svgEl('g');
            iconG.appendChild(svgEl('rect', {
              x: ix, y: iconY, width: ICON_SIZE, height: ICON_SIZE, rx: 3,
              fill: 'none', stroke: ic.color, 'stroke-width': '0.75'
            }));
            const iconT = svgEl('text', {
              x: ix + ICON_SIZE/2, y: iconY + ICON_SIZE/2 + 1,
              'text-anchor': 'middle', 'dominant-baseline': 'central',
              'font-size': '9', 'font-weight': '300', fill: ic.color,
              'font-family': '"National Park",sans-serif'
            });
            iconT.textContent = ic.tombIcon;
            iconG.appendChild(iconT);
            g.appendChild(iconG);
          });
        }
      } else {
        // Fullscreen detail lines via foreignObject
        const fo = document.createElementNS('http://www.w3.org/2000/svg', 'foreignObject');
        fo.setAttribute('x', x + PAD_X);
        fo.setAttribute('y', y + HEADER_H + 4);
        fo.setAttribute('width', boxW - PAD_X * 2);
        fo.setAttribute('height', boxH - HEADER_H - 8);

        const BULLET_SIZE = 16;
        const BULLET_COLORS = { T: '#fa8072', O: '#262626', M: '#fa8072', B: '#3fb5cc', arrow: '#9ecee6' };

        const wrap = document.createElement('div');
        wrap.style.cssText = `font-size:${fontSize}px; font-family:"National Park",sans-serif; color:#262626; line-height:1.3; overflow:hidden; height:100%;`;

        for (const line of lines) {
          if (line.redDivider) {
            const div = document.createElement('div');
            div.style.cssText = `height:11px; display:flex; align-items:center; padding:0;`;
            const hr = document.createElement('div');
            hr.style.cssText = `flex:1; height:0.75px; background:rgba(250,128,114,0.5);`;
            div.appendChild(hr);
            wrap.appendChild(div);
            continue;
          }
          if (line.text === '───') {
            const div = document.createElement('div');
            div.style.cssText = `height:11px; display:flex; align-items:center; padding:0;`;
            const hr = document.createElement('div');
            hr.style.cssText = `flex:1; height:0.5px; background:#9ecee6;`;
            div.appendChild(hr);
            wrap.appendChild(div);
            continue;
          }

          const bullet = line.bullet;
          const isTOMB = bullet && 'TOMB'.includes(bullet);
          const isArrow = bullet === 'arrow';
          const isFloorLabel = bullet === 'none' && line.bold;
          const isDesc = line.isDesc;

          const row = document.createElement('div');
          row.style.cssText = `
            display:flex; align-items:flex-start; min-height:${LINE_H}px;
            border-bottom:0.5px solid rgba(158,206,230,0.5);
            padding: 2px 0;
          `;

          if (isFloorLabel) {
            const tCell = document.createElement('div');
            tCell.style.cssText = `flex:1; font-weight:bold; word-wrap:break-word; min-width:0;`;
            tCell.textContent = line.text || '';
            row.appendChild(tCell);
            wrap.appendChild(row);
            continue;
          }

          if (isDesc) {
            const tCell = document.createElement('div');
            tCell.style.cssText = `flex:1; word-wrap:break-word; min-width:0;`;
            tCell.textContent = line.text || '';
            row.appendChild(tCell);
            wrap.appendChild(row);
            continue;
          }

          const bCell = document.createElement('div');
          bCell.style.cssText = `
            flex-shrink:0; width:${BULLET_SIZE}px; height:${BULLET_SIZE}px;
            display:flex; align-items:center; justify-content:center;
            margin-right:6px; margin-top:1px;
          `;
          if (isTOMB) {
            bCell.style.cssText += `
              border:1px solid ${BULLET_COLORS[bullet]}; border-radius:3px;
              font-size:11px; font-weight:300; color:${BULLET_COLORS[bullet]};
            `;
            bCell.textContent = bullet;
          } else if (isArrow) {
            bCell.style.cssText += `font-size:9px; color:${BULLET_COLORS.arrow}; opacity:0.6;`;
            bCell.textContent = '▶';
          }
          row.appendChild(bCell);

          const tCell = document.createElement('div');
          tCell.style.cssText = `flex:1; word-wrap:break-word; overflow-wrap:break-word; min-width:0;`;
          tCell.innerHTML = sanitizeHTML(line.text);
          row.appendChild(tCell);
          wrap.appendChild(row);
        }

        fo.appendChild(wrap);
        frontCardGroup.appendChild(fo);
      }

      // Drag interaction (pointer events: mouse, pen and touch)
      g.style.touchAction = 'none';
      g.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        suppressNodeClick = false;
        if (connectMode) {
          e.stopPropagation();
          if (connectFrom !== null && connectFrom !== i) {
            const a = Math.min(connectFrom, i), b = Math.max(connectFrom, i);
            const key = `${a}-${b}`;
            if (!edges.has(key)) {
              edges.set(key, { i: a, j: b, level: 0 });
              nodes[a].neighbors.push(b);
              nodes[b].neighbors.push(a);
              onMapChanged(cluster);
            }
            exitConnectMode();
            drawEdges();
            drawNodes();
          }
          return;
        }
        e.stopPropagation();
        const { x: sx, y: sy } = toSVGCoords(e.clientX, e.clientY);
        dragging = {
          pointerId: e.pointerId,
          nodeIdx: i,
          startX: sx, startY: sy,
          origX: nodePos[i].x, origY: nodePos[i].y
        };
        g.style.cursor = 'grabbing';
      });

      g.addEventListener('click', (e) => {
        if (suppressNodeClick) { suppressNodeClick = false; e.stopPropagation(); return; }
        if (connectMode) return;
        e.stopPropagation();
        enterConnectMode(i);
      });

      nodeLayer.appendChild(g);
    }
  }

  function enterConnectMode(fromIdx) {
    connectMode = true;
    connectFrom = fromIdx;
    svg.style.cursor = 'crosshair';
    highlightedNode = fromIdx;
    hintText.setAttribute('opacity', '1');
    drawNodes();
  }

  function exitConnectMode() {
    connectMode = false;
    connectFrom = null;
    svg.style.cursor = 'default';
    ghostLine1.setAttribute('opacity', '0');
    ghostLine2.setAttribute('opacity', '0');
    highlightedNode = null;
    hintText.setAttribute('opacity', '0');
    drawNodes();
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && connectMode) exitConnectMode();
  }, { signal });

  // Node dragging follows the pointer anywhere on the page; nodes are redrawn on
  // every move, so the pointer can't be captured by the element it started on.
  window.addEventListener('pointermove', (e) => {
    if (!dragging || e.pointerId !== dragging.pointerId) return;
    const { x: mx, y: my } = toSVGCoords(e.clientX, e.clientY);
    nodePos[dragging.nodeIdx].x = dragging.origX + (mx - dragging.startX);
    nodePos[dragging.nodeIdx].y = dragging.origY + (my - dragging.startY);
    drawEdges();
    drawNodes();
  }, { signal });

  const endDrag = (e) => {
    if (!dragging || e.pointerId !== dragging.pointerId) return;
    const ni = dragging.nodeIdx;
    const dist = Math.hypot(nodePos[ni].x - dragging.origX, nodePos[ni].y - dragging.origY);
    if (dist > 5) {
      suppressNodeClick = true;   // the click that ends a drag shouldn't start connect mode
      state.nodeRatios[ni] = { rx: nodePos[ni].x / baseW, ry: nodePos[ni].y / renderH };
      onMapChanged(cluster);
    }
    dragging = null;
    drawNodes();
  };
  window.addEventListener('pointerup', endDrag, { signal });
  window.addEventListener('pointercancel', endDrag, { signal });

  // Connect-mode ghost line follows a hovering pointer.
  svg.addEventListener('pointermove', (e) => {
    if (dragging) return;
    const { x: mx, y: my } = toSVGCoords(e.clientX, e.clientY);
    if (connectMode && connectFrom !== null) {
      const ax = nodePos[connectFrom].x, ay = nodePos[connectFrom].y;
      const off = 4.5;
      const len = Math.sqrt((mx-ax)**2+(my-ay)**2);
      if (len > 1) {
        const px = -(my-ay)/len*off, py = (mx-ax)/len*off;
        ghostLine1.setAttribute('x1', ax+px); ghostLine1.setAttribute('y1', ay+py);
        ghostLine1.setAttribute('x2', mx+px); ghostLine1.setAttribute('y2', my+py);
        ghostLine1.setAttribute('opacity', '0.7');
        ghostLine2.setAttribute('x1', ax-px); ghostLine2.setAttribute('y1', ay-py);
        ghostLine2.setAttribute('x2', mx-px); ghostLine2.setAttribute('y2', my-py);
        ghostLine2.setAttribute('opacity', '0.7');
      }
    }
  });

  svg.addEventListener('click', (e) => {
    if (connectMode) {
      exitConnectMode();
      drawNodes();
    }
  });

  svg.addEventListener('contextmenu', (e) => {
    if (connectMode) {
      e.preventDefault();
      exitConnectMode();
      drawNodes();
    }
  });

  // Background panning (one pointer) and pinch zoom (two pointers).
  const bgPointers = new Map();
  let panStart = null, pinchStart = null;

  function zoomAround(mx, my, newW) {
    newW = Math.min(MAX_W, Math.max(MIN_W, newW));
    const actualScale = newW / vb.w;
    vb.x -= (mx - vb.x) * (actualScale - 1);
    vb.y -= (my - vb.y) * (actualScale - 1);
    vb.w = newW;
    vb.h = vb.w * H / W;
  }

  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const onBackground = e.target === svg || e.target === bgRect || dotGroup.contains(e.target);
    if (!onBackground) return;
    bgPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (bgPointers.size === 1) {
      panStart = { clientX: e.clientX, clientY: e.clientY, vbx: vb.x, vby: vb.y };
      svg.style.cursor = 'grabbing';
    } else if (bgPointers.size === 2) {
      const [a, b] = [...bgPointers.values()];
      pinchStart = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, w: vb.w };
      panStart = null;
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!bgPointers.has(e.pointerId)) return;
    bgPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinchStart && bgPointers.size >= 2) {
      const [a, b] = [...bgPointers.values()];
      const mid = toSVGCoords((a.x + b.x) / 2, (a.y + b.y) / 2);
      zoomAround(mid.x, mid.y, pinchStart.w * pinchStart.dist / (Math.hypot(a.x - b.x, a.y - b.y) || 1));
      applyViewBox();
    } else if (panStart) {
      const rect = svg.getBoundingClientRect();
      vb.x = panStart.vbx - (e.clientX - panStart.clientX) / rect.width  * vb.w;
      vb.y = panStart.vby - (e.clientY - panStart.clientY) / rect.height * vb.h;
      applyViewBox();
    }
  }, { signal });

  const endPan = (e) => {
    if (!bgPointers.delete(e.pointerId)) return;
    if (bgPointers.size < 2) pinchStart = null;
    if (bgPointers.size === 0) {
      panStart = null;
      svg.style.cursor = connectMode ? 'crosshair' : 'default';
    } else if (bgPointers.size === 1) {
      const [p] = [...bgPointers.values()];
      panStart = { clientX: p.x, clientY: p.y, vbx: vb.x, vby: vb.y };
    }
  };
  window.addEventListener('pointerup', endPan, { signal });
  window.addEventListener('pointercancel', endPan, { signal });

  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = svg.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) {
      const { x: mx, y: my } = toSVGCoords(e.clientX, e.clientY);
      const scale = 1 / (1 - e.deltaY * 0.01);
      zoomAround(mx, my, vb.w * scale);
    } else {
      vb.x += e.deltaX / rect.width  * vb.w;
      vb.y += e.deltaY / rect.height * vb.h;
    }
    applyViewBox();
  }, { passive: false });

  const hintText = svgEl('text', {
    id: `${svgId}-hint`,
    x: W/2, y: 18,
    'text-anchor': 'middle', 'dominant-baseline': 'central',
    'font-size': '14', fill: '#3fb5cc', 'font-weight': 'bold',
    'font-family': '"National Park",sans-serif',
    opacity: '0', 'pointer-events': 'none'
  });
  hintText.textContent = 'Click a room to connect — right-click or click background to cancel';
  svg.appendChild(hintText);

  drawEdges();
  drawNodes();

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const hw = (fullscreen ? nodes[i].fp.cols * CELL_W : CELL_W) / 2 - MARGIN;
    const hh = TILE_H / 2 - MARGIN;
    minX = Math.min(minX, nodePos[i].x - hw);
    maxX = Math.max(maxX, nodePos[i].x + hw);
    minY = Math.min(minY, nodePos[i].y - hh);
    maxY = Math.max(maxY, nodePos[i].y + hh);
  }
  const contentW = maxX - minX, contentH = maxY - minY;
  contentMinX = minX; contentMinY = minY; contentMaxX = maxX; contentMaxY = maxY;
  const FIT_PAD = 40;
  const fitZoom = Math.min(W / (contentW + FIT_PAD * 2), H / (contentH + FIT_PAD * 2), W / MIN_W);
  const fitW = W / fitZoom, fitH = H / fitZoom;
  const contentCx = (minX + maxX) / 2, contentCy = (minY + maxY) / 2;
  vb.x = contentCx - fitW / 2;
  vb.y = contentCy - fitH / 2;
  vb.w = fitW;
  vb.h = fitH;
  applyViewBox();

  const svgKey = clusterIdx + (fullscreen ? '-fs' : '');
  svgZoomControls[svgKey] = (delta) => {
    const scale = 1 / (1 + delta);
    const newW = Math.min(MAX_W, Math.max(MIN_W, vb.w * scale));
    const actualScale = newW / vb.w;
    const cx = vb.x + vb.w / 2, cy = vb.y + vb.h / 2;
    vb.x -= (cx - vb.x) * (actualScale - 1);
    vb.y -= (cy - vb.y) * (actualScale - 1);
    vb.w = newW;
    vb.h = vb.w * H / W;
    applyViewBox();
  };
  svgZoomControls[svgKey + '-restore'] = (x, y, w, h) => {
    vb.x = x; vb.y = y; vb.w = w; vb.h = h;
    applyViewBox();
  };

  return svg;
}

// ── Render ─────────────────────────────────────────────────────────────────────
