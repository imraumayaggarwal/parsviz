/**
 * visualizer.js  (fixed)
 *
 * Fixes:
 *  1. renderDFA — SVG width was read from rightPanel.clientWidth which is 0
 *     when the DFA tab is not visible.  Now uses a fixed design width (860)
 *     and sets the svg viewBox so it scales correctly regardless of when
 *     the tab is first shown.
 *  2. Arrow endpoints — edges were drawn centre-to-centre so arrowheads
 *     were hidden under node circles.  Endpoints are now offset to the
 *     circle perimeter along the direction of travel.
 *  3. Self-loop geometry corrected (was using raw center coords as endpoints).
 *  4. State itemset panel — background colour now uses CSS variable so it
 *     works in both light and dark themes.
 */

const Visualizer = (() => {

  // ── FIRST / FOLLOW ──────────────────────────────────────────────────────────
  function renderFirstFollow(grammarObject, containerElementId) {
    const el = document.getElementById(containerElementId);
    el.className = 'ff-grid';
    el.innerHTML = '';

    for (const nt of grammarObject.nonTerminals) {
      // Only skip the LR augmented start symbol (e.g. "E'" from "E'" -> E).
      // LL(1) helper NTs like E' and T' must be shown — they are real grammar symbols.
      // We detect the augmented start by checking it has exactly one production
      // whose RHS is the original start symbol. Since renderFirstFollow only runs
      // for LL(1) (LR renderers have their own path), no skipping is needed here.
      // DO NOT skip any NT here.

      const firstArr  = [...(grammarObject.firstSets[nt]  || [])].sort();
      const followArr = [...(grammarObject.followSets[nt] || [])].sort();

      const card = document.createElement('div');
      card.className = 'ff-card';

      const empty = '<span class="ff-token" style="opacity:.4">∅</span>';
      const firstHTML  = firstArr.map(t  => `<span class="ff-token">${t}</span>`).join('') || empty;
      const followHTML = followArr.map(t => `<span class="ff-token follow">${t}</span>`).join('') || empty;

      card.innerHTML = `
        <div class="ff-card-nt">${nt}</div>
        <div class="ff-row">
          <div class="ff-label">FIRST</div>
          <div class="ff-tokens">${firstHTML}</div>
        </div>
        <div class="ff-row" style="margin-top:8px">
          <div class="ff-label">FOLLOW</div>
          <div class="ff-tokens">${followHTML}</div>
        </div>`;

      el.appendChild(card);
    }
  }

  // ── PARSING TABLE ───────────────────────────────────────────────────────────
  function renderParsingTable(grammarObject, parsingResult, containerElementId) {
    const el = document.getElementById(containerElementId);
    el.className = 'table-scroll';
    el.innerHTML = '';

    if (parsingResult.type === 'll1') {
      renderLL1ParsingTable(grammarObject, parsingResult, el);
    } else {
      renderLRParsingTable(grammarObject, parsingResult, el);
    }
  }

  function renderLL1ParsingTable(grammar, result, container) {
    const { table } = result;
    const { nonTerminals, terminals, productions } = grammar;
    const cols = [...terminals, '$'];

    const tbl  = document.createElement('table');
    tbl.className = 'parse-table';

    const thead = tbl.createTHead();
    const hr    = thead.insertRow();
    hr.insertCell().innerHTML = '<th>NT \\ T</th>';
    for (const t of cols) {
      const th = document.createElement('th');
      th.textContent = t;
      hr.appendChild(th);
    }

    const tbody = tbl.createTBody();
    for (const nt of nonTerminals) {
      // No filtering here — E', T', S'' etc. are valid LL(1) non-terminals
      // produced by left-recursion elimination. Only LR augmented symbols
      // (handled in renderLRParsingTable) should ever be filtered.
      const row = tbody.insertRow();

      const lbl = row.insertCell();
      lbl.className = 'row-label';
      lbl.textContent = nt;

      for (const t of cols) {
        const cell  = row.insertCell();
        const entry = table[nt] && table[nt][t];

        if (entry === undefined) {
          cell.textContent = '';
        } else {
          const idx  = Array.isArray(entry) ? entry[0] : entry;
          const prod = productions[idx];
          const text = `${prod.lhs} → ${prod.rhs.join(' ')}`;
          if (Array.isArray(entry)) {
            cell.textContent = text + ' ⚠';
            cell.className   = 'conflict';
          } else {
            cell.textContent = text;
          }
        }
      }
    }

    container.appendChild(tbl);
  }

  function renderLRParsingTable(grammar, result, container) {
    const { action: actionTable, gotoTable, augGrammar } = result;
    const nStates   = actionTable.length;
    const { terminals, nonTerminals } = augGrammar;
    const actionCols = [...terminals, '$'];
    // Only exclude the augmented start symbol (added by LR0.augment, always
    // augGrammar.startSymbol). Never filter by name pattern — user grammars
    // may have legitimate NTs like E', T', S''.
    const augStartSymbol = augGrammar.startSymbol;
    const gotoCols = nonTerminals.filter(nt => nt !== augStartSymbol);

    const tbl = document.createElement('table');
    tbl.className = 'parse-table';

    const thead = tbl.createTHead();

    // Group header row
    const grpRow = thead.insertRow();
    grpRow.insertCell();
    const actionGH = document.createElement('th');
    actionGH.colSpan   = actionCols.length;
    actionGH.textContent = 'ACTION';
    grpRow.appendChild(actionGH);
    const gotoGH = document.createElement('th');
    gotoGH.colSpan   = gotoCols.length;
    gotoGH.textContent = 'GOTO';
    gotoGH.className  = 'nt-header';
    grpRow.appendChild(gotoGH);

    // Symbol header row
    const symRow = thead.insertRow();
    const stateH = document.createElement('th');
    stateH.textContent = 'State';
    symRow.appendChild(stateH);
    for (const t of actionCols) {
      const th = document.createElement('th'); th.textContent = t; symRow.appendChild(th);
    }
    for (const nt of gotoCols) {
      const th = document.createElement('th'); th.textContent = nt; th.className = 'nt-header'; symRow.appendChild(th);
    }

    const tbody = tbl.createTBody();
    for (let i = 0; i < nStates; i++) {
      const row = tbody.insertRow();
      const lbl = row.insertCell(); lbl.className = 'row-label'; lbl.textContent = i;

      for (const t of actionCols) {
        const cell  = row.insertCell();
        const entry = actionTable[i][t] || '';
        const text  = Array.isArray(entry) ? entry.join('/') : entry;
        cell.textContent = text;
        if (entry === 'acc')                            cell.className = 'accept-cell';
        else if (typeof entry === 'string' && entry.startsWith('s')) cell.className = 'shift-cell';
        else if (typeof entry === 'string' && entry.startsWith('r')) cell.className = 'reduce-cell';
        else if (Array.isArray(entry))                  cell.className = 'conflict';
      }

      for (const nt of gotoCols) {
        const cell  = row.insertCell();
        cell.className = 'goto-cell';
        const next  = gotoTable[i][nt];
        cell.textContent = next !== undefined ? next : '';
      }
    }

    container.appendChild(tbl);
  }

  // ── DFA ─────────────────────────────────────────────────────────────────────
  function renderDFA(result, containerId) {
    const container = document.getElementById(containerId);

    if (result.type === 'll1') {
      container.innerHTML =
        '<div class="empty-state"><div class="empty-icon">◎</div>' +
        '<div class="empty-text">DFA not applicable for LL(1)</div></div>';
      return;
    }

    const { dfa, augGrammar } = result;
    const { states, transitions } = dfa;
    const productions = augGrammar.productions;

    container.innerHTML = '';

    // ── wrapper ──────────────────────────────────────────────────────────────
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'display:flex;gap:24px;align-items:flex-start;padding:16px;min-height:500px;';

    // ── LEFT: state itemset panel ────────────────────────────────────────────
    const leftPanel = document.createElement('div');
    leftPanel.style.cssText =
      'min-width:300px;max-width:320px;overflow-y:auto;max-height:600px;padding-right:8px;';

    const leftTitle = document.createElement('div');
    leftTitle.textContent = 'State Itemsets';
    leftTitle.style.cssText =
      'font-size:13px;font-weight:600;margin-bottom:10px;color:var(--accent);' +
      'position:sticky;top:0;background:var(--bg-app);padding-bottom:6px;';
    leftPanel.appendChild(leftTitle);

    states.forEach((itemset, idx) => {
      const box = document.createElement('div');
      box.style.cssText =
        `border:${idx === 0 ? '2px solid var(--accent)' : '1px solid var(--border)'};` +
        'border-radius:6px;padding:10px;background:var(--bg-card);' +
        'font-family:var(--font-mono);font-size:11px;margin-bottom:10px;';

      const lbl = document.createElement('div');
      lbl.style.cssText = 'font-weight:600;color:var(--accent);margin-bottom:6px;';
      lbl.textContent   = `State ${idx}`;
      box.appendChild(lbl);

      for (const item of itemset) {
        const prod = productions[item.prodIdx];
        const rhs  = [...prod.rhs];
        rhs.splice(item.dot, 0, '•');

        // Show lookahead for LR(1)/LALR(1) items
        const laStr = item.lookahead
          ? ' [' + [...item.lookahead].sort().join(',') + ']'
          : '';

        const line = document.createElement('div');
        line.style.cssText = 'color:var(--text-secondary);margin-bottom:3px;';
        line.textContent   = `${prod.lhs} → ${rhs.join(' ')}${laStr}`;
        box.appendChild(line);
      }

      leftPanel.appendChild(box);
    });

    wrapper.appendChild(leftPanel);

    // ── RIGHT: D3 graph ──────────────────────────────────────────────────────
    const rightPanel = document.createElement('div');
    rightPanel.style.cssText = 'flex:1;min-width:0;';

    const rightTitle = document.createElement('div');
    rightTitle.textContent = 'State Transitions';
    rightTitle.style.cssText =
      'font-size:13px;font-weight:600;margin-bottom:10px;color:var(--accent);';
    rightPanel.appendChild(rightTitle);

    // Fixed design width so SVG renders correctly even when tab is hidden.
    const W  = 860;
    const NR = nodeRadius = 24;

    // Determine rows/cols for a grid layout (more stable than pure circle for large grammars)
    const n    = states.length;
    const cols = Math.max(1, Math.ceil(Math.sqrt(n * 1.5)));
    const rows = Math.ceil(n / cols);
    const H    = Math.max(400, rows * 180 + 80);

    // Compute initial positions on a grid
    const basePos = states.map((_, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      return {
        x: 80 + col * ((W - 120) / Math.max(cols - 1, 1)),
        y: 60 + row * 160
      };
    });

    const isDark = !document.documentElement.getAttribute('data-theme') ||
                   document.documentElement.getAttribute('data-theme') === 'dark';

    const colorAccent    = isDark ? '#7c6dfa' : '#4f46e5';
    const colorEdge      = isDark ? '#7c6dfa' : '#4f46e5';
    const colorEdgeLabel = isDark ? '#3dd6c8' : '#0891b2';
    const nodeColors     = [
      '#2563EB','#60A5FA','#F97316','#FCD34D',
      '#10B981','#34D399','#EF4444','#FB7185',
      '#A78BFA','#C4B5FD'
    ];
    const getColor = i => nodeColors[i % nodeColors.length];

    // --- build merged transition map ---
    const tmap = {};
    for (const t of transitions) {
      const key = `${t.from}-${t.to}`;
      if (!tmap[key]) tmap[key] = [];
      tmap[key].push(t.symbol);
    }

    // Mutable node positions (updated during drag)
    const pos = states.map((_, i) => ({ x: basePos[i].x, y: basePos[i].y, id: i }));

    const svg = d3.select(rightPanel).append('svg')
      .attr('width', '100%')
      .attr('viewBox', `0 0 ${W} ${H}`)
      .attr('preserveAspectRatio', 'xMidYMid meet')
      .style('display', 'block');

    // Arrow marker
    svg.append('defs').append('marker')
      .attr('id', 'dfa-arrow')
      .attr('viewBox', '0 0 10 10').attr('refX', 8).attr('refY', 5)
      .attr('markerWidth', 6).attr('markerHeight', 6).attr('orient', 'auto-start-reverse')
      .append('path').attr('d', 'M2 1L8 5L2 9')
      .attr('fill', 'none').attr('stroke', colorEdge)
      .attr('stroke-width', 1.5)
      .attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round');

    const edgeGroup  = svg.append('g');
    const nodeGroup  = svg.append('g');
    const labelGroup = svg.append('g');

    // ── helper: compute edge endpoints offset to circle perimeter ──
    function edgeEndpoints(p1, p2) {
      const dx   = p2.x - p1.x;
      const dy   = p2.y - p1.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      return {
        x1: p1.x + (dx / dist) * NR,
        y1: p1.y + (dy / dist) * NR,
        x2: p2.x - (dx / dist) * (NR + 4), // +4 so arrowhead clears the circle
        y2: p2.y - (dy / dist) * (NR + 4)
      };
    }

    function renderEdges() {
      edgeGroup.selectAll('*').remove();

      for (const [key, syms] of Object.entries(tmap)) {
        const [from, to] = key.split('-').map(Number);
        const p1 = pos[from];
        const p2 = pos[to];
        const label = syms.join(', ');

        if (from === to) {
          // Self-loop: draw a small arc above the node
          const loopR = 28;
          const lx    = p1.x;
          const ly    = p1.y - NR;
          // Control point well above the node
          edgeGroup.append('path')
            .attr('d',
              `M${p1.x - NR * 0.6},${p1.y - NR * 0.8} ` +
              `C${p1.x - loopR * 1.4},${p1.y - NR - loopR * 2} ` +
              ` ${p1.x + loopR * 1.4},${p1.y - NR - loopR * 2} ` +
              ` ${p1.x + NR * 0.6},${p1.y - NR * 0.8}`)
            .attr('fill', 'none')
            .attr('stroke', colorEdge)
            .attr('stroke-width', 2)
            .attr('marker-end', 'url(#dfa-arrow)');

          edgeGroup.append('text')
            .attr('x', lx)
            .attr('y', p1.y - NR - loopR * 2 - 6)
            .attr('text-anchor', 'middle')
            .attr('fill', colorEdgeLabel)
            .attr('font-size', 11)
            .attr('font-weight', '600')
            .attr('font-family', 'JetBrains Mono, monospace')
            .text(label);
        } else {
          const { x1, y1, x2, y2 } = edgeEndpoints(p1, p2);
          const mx = (x1 + x2) / 2;
          const my = (y1 + y2) / 2;
          const dx = x2 - x1; const dy = y2 - y1;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          // Perpendicular offset for curve
          const perp = 28;
          const cpx  = mx - (dy / dist) * perp;
          const cpy  = my + (dx / dist) * perp;

          edgeGroup.append('path')
            .attr('d', `M${x1},${y1} Q${cpx},${cpy} ${x2},${y2}`)
            .attr('fill', 'none')
            .attr('stroke', colorEdge)
            .attr('stroke-width', 1.8)
            .attr('marker-end', 'url(#dfa-arrow)');

          // Label at midpoint of the quadratic bezier (t=0.5)
          const lx = 0.25 * x1 + 0.5 * cpx + 0.25 * x2;
          const ly = 0.25 * y1 + 0.5 * cpy + 0.25 * y2;

          edgeGroup.append('text')
            .attr('x', lx)
            .attr('y', ly - 6)
            .attr('text-anchor', 'middle')
            .attr('fill', colorEdgeLabel)
            .attr('font-size', 10)
            .attr('font-weight', '600')
            .attr('font-family', 'JetBrains Mono, monospace')
            .text(label);
        }
      }
    }

    function renderNodes() {
      nodeGroup.selectAll('*').remove();
      labelGroup.selectAll('*').remove();

      // Drag behaviour
      const drag = d3.drag()
        .on('drag', (event, d) => {
          d.x = event.x;
          d.y = event.y;
          nodeGroup.selectAll('circle').attr('cx', nd => nd.x).attr('cy', nd => nd.y);
          labelGroup.selectAll('text').attr('x', nd => nd.x).attr('y', nd => nd.y);
          renderEdges();
        })
        .on('end', (_, d) => {
          const ox = basePos[d.id].x;
          const oy = basePos[d.id].y;
          nodeGroup.selectAll('circle').filter(nd => nd.id === d.id)
            .transition().duration(400).ease(d3.easeCubicOut)
            .attr('cx', ox).attr('cy', oy)
            .on('end', () => { d.x = ox; d.y = oy; });
          labelGroup.selectAll('text').filter(nd => nd.id === d.id)
            .transition().duration(400).ease(d3.easeCubicOut)
            .attr('x', ox).attr('y', oy);
          // Re-render edges smoothly
          setTimeout(renderEdges, 410);
        });

      nodeGroup.selectAll('circle')
        .data(pos).enter()
        .append('circle')
        .attr('cx', d => d.x).attr('cy', d => d.y)
        .attr('r', NR)
        .attr('fill', d => getColor(d.id))
        .attr('stroke', '#ffffff').attr('stroke-width', 2)
        .style('cursor', 'grab')
        .call(drag);

      labelGroup.selectAll('text')
        .data(pos).enter()
        .append('text')
        .attr('x', d => d.x).attr('y', d => d.y)
        .attr('text-anchor', 'middle').attr('dominant-baseline', 'middle')
        .attr('fill', '#ffffff')
        .attr('font-size', 14).attr('font-weight', '600')
        .attr('font-family', 'Syne, sans-serif')
        .attr('pointer-events', 'none')
        .text(d => d.id);
    }

    renderEdges();
    renderNodes();

    wrapper.appendChild(rightPanel);
    container.appendChild(wrapper);
  }

  var nodeRadius = 24; // shared between renderDFA closures

  // ── PARSE TREE ──────────────────────────────────────────────────────────────
  function renderParseTree(grammar, result, containerId) {
    const el = document.getElementById(containerId);
    el.innerHTML =
      '<div class="empty-state"><div class="empty-icon">⋮</div>' +
      '<div class="empty-text">Parse tree coming in next update — check Step Trace for derivation</div></div>';
  }

  // ── STEP TRACE ───────────────────────────────────────────────────────────────
  function renderStepTrace(steps, containerId) {
    const el = document.getElementById(containerId);
    el.className = 'steps-table-wrap';
    el.innerHTML = '';

    const tbl = document.createElement('table');
    tbl.className = 'steps-table';
    tbl.id = 'steps-inner-table';

    const thead = tbl.createTHead();
    const hr    = thead.insertRow();
    ['#', 'Stack', 'Input', 'Action', 'Production'].forEach(h => {
      const th = document.createElement('th'); th.textContent = h; hr.appendChild(th);
    });

    const tbody = tbl.createTBody();
    steps.forEach((s, i) => {
      const row = tbody.insertRow();
      row.dataset.stepIdx = i;
      [s.step, s.stack, s.input, s.action, s.production].forEach((val, ci) => {
        const cell = row.insertCell();
        cell.textContent = val;
        if (ci === 3) {
          if (s.action === 'accept')                          cell.className = 'step-action-accept';
          else if (s.action === 'error')                      cell.className = 'step-action-error';
          else if (s.action === 'shift')                      cell.className = 'step-action-shift';
          else if (s.action === 'reduce' || s.action === 'predict') cell.className = 'step-action-reduce';
        }
      });
    });

    el.appendChild(tbl);
  }

  function highlightStep(idx) {
    const rows = document.querySelectorAll('#steps-inner-table tbody tr');
    rows.forEach(r => r.classList.remove('active-row'));
    if (rows[idx]) {
      rows[idx].classList.add('active-row');
      rows[idx].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  return {
    renderFirstFollow,
    renderParsingTable,
    renderDFA,
    renderParseTree,
    renderStepTrace,
    highlightStep
  };
})();