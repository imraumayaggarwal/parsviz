/**
 * visualizer.js - Grammar Analysis Visualization System
 * 
 * This module handles the rendering of all diagnostic output:
 * - FIRST and FOLLOW set visualizations (cards showing computed sets)
 * - Parsing tables (both LL(1) and LR family parsers)
 * - Deterministic Finite Automaton (DFA) graphs with D3.js
 * - Parse tree display (placeholder for future implementation)
 * - Step-by-step trace table showing parser execution
 * 
 * Requires D3 v7 library loaded before this script (via CDN in index.html)
 * to support interactive graph visualization.
 * 
 * Architecture: Each render function takes a grammar/result + container ID
 * and is responsible for DOM manipulation within that container.
 */

const Visualizer = (() => {

  /**
   * Display FIRST and FOLLOW sets for all non-terminals.
   * Each non-terminal gets a card showing both sets side-by-side.
   * 
   * FIRST(A) = set of terminals that can appear first in strings from A
   * FOLLOW(A) = set of terminals that can appear after A in valid parses
   * 
   * These are fundamental for parser construction.
   */
  function renderFirstFollow(grammarObject, containerElementId) {
    // Get the container element and clear it
    const containerElement = document.getElementById(containerElementId);
    containerElement.className = 'ff-grid';
    containerElement.innerHTML = '';  // Wipe any previous content

    // Iterate through all non-terminals in the grammar
    for (const nonTerminalSymbol of grammarObject.nonTerminals) {
      // Skip augmented non-terminals (marked with apostrophe)
      // These are used internally by LR parsers but shouldn't display
      if (nonTerminalSymbol.endsWith("'")) {
        continue;
      }

      // Get the computed FIRST and FOLLOW sets for this non-terminal
      // Convert Sets to sorted arrays for consistent display
      const firstSetOfNT = [...(grammarObject.firstSets[nonTerminalSymbol] || [])].sort();
      const followSetOfNT = [...(grammarObject.followSets[nonTerminalSymbol] || [])].sort();

      // Create a card DOM element for this non-terminal
      const cardElement = document.createElement('div');
      cardElement.className = 'ff-card';
      
      // Build the card's HTML content
      // Show non-terminal name, then FIRST tokens, then FOLLOW tokens
      const emptySetDisplayText = '<span class="ff-token" style="opacity:.4">∅</span>';
      const firstTokensHTML = firstSetOfNT
        .map(token => `<span class="ff-token">${token}</span>`)
        .join('');
      const followTokensHTML = followSetOfNT
        .map(token => `<span class="ff-token follow">${token}</span>`)
        .join('');
      
      cardElement.innerHTML = `
        <div class="ff-card-nt">${nonTerminalSymbol}</div>
        <div class="ff-row">
          <div class="ff-label">FIRST</div>
          <div class="ff-tokens">${firstTokensHTML || emptySetDisplayText}</div>
        </div>
        <div class="ff-row" style="margin-top:8px">
          <div class="ff-label">FOLLOW</div>
          <div class="ff-tokens">${followTokensHTML || emptySetDisplayText}</div>
        </div>`;
      
      // Add the card to the container
      containerElement.appendChild(cardElement);
    }
  }

  /**
   * Dispatch to appropriate table renderer based on parser type.
   * LL(1) parsers have a different table structure than LR family parsers,
   * so we need to render them differently.
   */
  function renderParsingTable(grammarObject, parsingResult, containerElementId) {
    // Get container and set up for rendering
    const containerElement = document.getElementById(containerElementId);
    containerElement.className = 'table-scroll';
    containerElement.innerHTML = '';  // Clear previous render

    // Check parser type and delegate to appropriate renderer
    const parserAlgorithmType = parsingResult.type;

    if (parserAlgorithmType === 'll1') {
      // LL(1) uses predictive parsing table
      renderLL1ParsingTable(grammarObject, parsingResult, containerElement);
    } else {
      // LR family (LR0, SLR1, LALR1) uses action/goto table structure
      renderLRParsingTable(grammarObject, parsingResult, containerElement);
    }
  }

  /**
   * Render LL(1) parsing table.
   * 
   * LL(1) table is indexed by [NonTerminal][Terminal] and contains
   * the production rule to apply. Multiple entries = conflicts.
   * 
   * Structure:
   * - Rows: non-terminals from grammar
   * - Columns: terminals + end-marker ($)
   * - Cells: production rules (lhs → rhs)
   */
  function renderLL1ParsingTable(grammarObject, parsingResult, containerElement) {
    const { table: ll1PredictionTable } = parsingResult;
    const { nonTerminals, terminals, productions } = grammarObject;
    const columnHeaders = [...terminals, '$'];  // Columns are all terminals plus end marker

    // Create and configure table element
    const tableElement = document.createElement('table');
    tableElement.className = 'parse-table';

    // === BUILD TABLE HEADER ===
    const tableHead = tableElement.createTHead();
    const headerRow = tableHead.insertRow();
    
    // Top-left corner cell (shows this is NT vs T table)
    headerRow.insertCell().innerHTML = '<th>NT \\ T</th>';
    
    // Terminal column headers
    for (const terminalSymbol of columnHeaders) {
      const headerCell = document.createElement('th');
      headerCell.textContent = terminalSymbol;
      headerRow.appendChild(headerCell);
    }

    // === BUILD TABLE BODY ===
    const tableBody = tableElement.createTBody();
    
    for (const nonTerminalSymbol of nonTerminals) {
      // Skip augmented non-terminals
      if (nonTerminalSymbol.endsWith("'")) continue;

      // Create row for this non-terminal
      const rowElement = tableBody.insertRow();
      
      // Row label (non-terminal name)
      const labelCell = rowElement.insertCell();
      labelCell.className = 'row-label';
      labelCell.textContent = nonTerminalSymbol;

      // Data cells (one per terminal)
      for (const terminalSymbol of columnHeaders) {
        const tableCell = rowElement.insertCell();
        
        // Look up parsing action for this [NT, T] pair
        const tableEntry = ll1PredictionTable[nonTerminalSymbol] && 
                          ll1PredictionTable[nonTerminalSymbol][terminalSymbol];
        
        if (tableEntry === undefined) {
          // Empty cell means error (no matching production)
          tableCell.textContent = '';
        } else {
          // Get the production index and format the display
          const productionIndex = Array.isArray(tableEntry) ? tableEntry[0] : tableEntry;
          const productionRule = productions[productionIndex];
          const productionText = `${productionRule.lhs} → ${productionRule.rhs.join(' ')}`;
          
          // Check for conflicts (multiple productions possible)
          if (Array.isArray(tableEntry)) {
            // Conflict detected!
            tableCell.textContent = productionText + ' ⚠';
            tableCell.className = 'conflict';
          } else {
            tableCell.textContent = productionText;
          }
        }
      }
    }
    
    containerElement.appendChild(tableElement);
  }

  /**
   * Render LR family parsing table (ACTION and GOTO tables).
   * 
   * LR parsers use state-based tables:
   * - ACTION[state][symbol] = shift/reduce/accept action
   * - GOTO[state][non-terminal] = next state number
   * 
   * This table is much larger than LL(1) but more powerful.
   * Conflicts appear as multiple actions for the same cell.
   */
  function renderLRParsingTable(grammarObject, parsingResult, containerElement) {
    // Extract table data from result
    // augGrammar has the grammar plus augmentation (start' -> start $)
    const { action: actionTable, gotoTable, augGrammar } = parsingResult;
    const numberOfStates = actionTable.length;  // Number of DFA states
    const { terminals, nonTerminals } = augGrammar;
    
    // Columns: terminals (ACTION) and non-terminals (GOTO)
    const actionTableColumns = [...terminals, '$'];  // $ is end-of-input marker
    const gotoTableColumns = nonTerminals.filter(nt => !nt.endsWith("'"));  // Skip augmented

    // Create and configure table element
    const tableElement = document.createElement('table');
    tableElement.className = 'parse-table';

    // === CREATE TABLE HEADER ===
    const tableHead = tableElement.createTHead();
    
    // First: group-label row showing ACTION and GOTO sections
    const groupLabelRow = tableHead.insertRow();
    groupLabelRow.insertCell();  // Empty cell under State column
    
    // ACTION group header
    const actionGroupHeaderCell = document.createElement('th');
    actionGroupHeaderCell.colSpan = actionTableColumns.length;
    actionGroupHeaderCell.textContent = 'ACTION';
    groupLabelRow.appendChild(actionGroupHeaderCell);
    
    // GOTO group header
    const gotoGroupHeaderCell = document.createElement('th');
    gotoGroupHeaderCell.colSpan = gotoTableColumns.length;
    gotoGroupHeaderCell.textContent = 'GOTO';
    gotoGroupHeaderCell.className = 'nt-header';
    groupLabelRow.appendChild(gotoGroupHeaderCell);

    // Second: column headers row (individual symbols)
    const columnHeaderRow = tableHead.insertRow();
    const stateHeaderCell = document.createElement('th');
    stateHeaderCell.textContent = 'State';
    columnHeaderRow.appendChild(stateHeaderCell);
    
    // Action column headers (terminals)
    for (const terminalCol of actionTableColumns) {
      const headerCell = document.createElement('th');
      headerCell.textContent = terminalCol;
      columnHeaderRow.appendChild(headerCell);
    }
    
    // Goto column headers (non-terminals)
    for (const ntCol of gotoTableColumns) {
      const headerCell = document.createElement('th');
      headerCell.textContent = ntCol;
      headerCell.className = 'nt-header';
      columnHeaderRow.appendChild(headerCell);
    }

    // === CREATE TABLE BODY ===
    const tableBody = tableElement.createTBody();
    
    // One row per DFA state
    for (let stateIndex = 0; stateIndex < numberOfStates; stateIndex++) {
      const stateRow = tableBody.insertRow();
      
      // State number label
      const stateNumberCell = stateRow.insertCell();
      stateNumberCell.className = 'row-label';
      stateNumberCell.textContent = stateIndex;

      // ACTION table cells for this state
      for (const terminalSymbol of actionTableColumns) {
        const actionCell = stateRow.insertCell();
        const actionEntry = actionTable[stateIndex][terminalSymbol] || '';
        
        // Format action entry
        const actionDisplayText = Array.isArray(actionEntry) 
          ? actionEntry.join('/') 
          : actionEntry;
        actionCell.textContent = actionDisplayText;
        
        // Color-code actions: shift/reduce/accept
        if (actionEntry === 'acc') {
          actionCell.className = 'accept-cell';
        } else if (typeof actionEntry === 'string' && actionEntry.startsWith('s')) {
          // Shift action (s + state number)
          actionCell.className = 'shift-cell';
        } else if (typeof actionEntry === 'string' && actionEntry.startsWith('r')) {
          // Reduce action (r + production number)
          actionCell.className = 'reduce-cell';
        } else if (Array.isArray(actionEntry)) {
          // Multiple actions = conflict (should not happen in ideal parsers)
          actionCell.className = 'conflict';
        }
      }
      
      // GOTO table cells for this state
      for (const ntSymbol of gotoTableColumns) {
        const gotoCell = stateRow.insertCell();
        gotoCell.className = 'goto-cell';
        
        // GOTO table contains state numbers or empty
        const nextState = gotoTable[stateIndex][ntSymbol];
        gotoCell.textContent = nextState !== undefined ? nextState : '';
      }
    }

    containerElement.appendChild(tableElement);
  }

  /* ── DFA ────────────────────────────────────────────────── */
  function renderDFA(result, containerId) {
    if (result.type === 'll1') {
      document.getElementById(containerId).innerHTML =
        '<div class="empty-state"><div class="empty-icon">◎</div><div class="empty-text">DFA not applicable for LL(1)</div></div>';
      return;
    }

    const { dfa, augGrammar } = result;
    const { states, transitions } = dfa;
    const productions = augGrammar.productions;

    const container = document.getElementById(containerId);
    container.innerHTML = '';

    // Create wrapper for side-by-side layout
    const wrapper = document.createElement('div');
    wrapper.style.display = 'flex';
    wrapper.style.gap = '30px';
    wrapper.style.alignItems = 'flex-start';
    wrapper.style.padding = '20px';
    wrapper.style.height = container.clientHeight || '500px';

    // ========== LEFT PANEL: STATE ITEMSET TABLE ==========
    const leftPanel = document.createElement('div');
    leftPanel.style.minWidth = '350px';
    leftPanel.style.flexShrink = 0;
    leftPanel.style.overflowY = 'auto';
    leftPanel.style.maxHeight = 'calc(100% - 40px)';
    leftPanel.style.paddingRight = '10px';

    const tableTitle = document.createElement('div');
    tableTitle.textContent = 'State Itemsets';
    tableTitle.style.fontSize = '14px';
    tableTitle.style.fontWeight = '600';
    tableTitle.style.marginBottom = '12px';
    tableTitle.style.color = '#7c6dfa';
    tableTitle.style.position = 'sticky';
    tableTitle.style.top = '0';
    tableTitle.style.backgroundColor = '#0d0f13';
    tableTitle.style.paddingBottom = '8px';
    leftPanel.appendChild(tableTitle);

    const stateList = document.createElement('div');
    stateList.style.display = 'flex';
    stateList.style.flexDirection = 'column';
    stateList.style.gap = '12px';

    states.forEach((itemset, stateIdx) => {
      const stateBox = document.createElement('div');
      stateBox.style.border = stateIdx === 0 ? '2px solid #7c6dfa' : '1px solid #2a2d3e';
      stateBox.style.borderRadius = '6px';
      stateBox.style.padding = '10px';
      stateBox.style.backgroundColor = '#1c1f29';
      stateBox.style.fontFamily = 'JetBrains Mono, monospace';
      stateBox.style.fontSize = '11px';

      const stateLabel = document.createElement('div');
      stateLabel.style.fontWeight = '600';
      stateLabel.style.color = '#7c6dfa';
      stateLabel.style.marginBottom = '8px';
      stateLabel.textContent = `State ${stateIdx}`;
      stateBox.appendChild(stateLabel);

      itemset.forEach(item => {
        const prod = productions[item.prodIdx];
        const rhs = [...prod.rhs];
        rhs.splice(item.dot, 0, '•');
        const itemStr = `${prod.lhs} → ${rhs.join(' ')}`;

        const itemLine = document.createElement('div');
        itemLine.style.color = '#8b8fa8';
        itemLine.style.marginBottom = '4px';
        itemLine.textContent = itemStr;
        stateBox.appendChild(itemLine);
      });

      stateList.appendChild(stateBox);
    });

    leftPanel.appendChild(stateList);
    wrapper.appendChild(leftPanel);

    // ========== RIGHT PANEL: CIRCULAR GRAPH ==========
    const rightPanel = document.createElement('div');
    rightPanel.style.flex = '1';
    rightPanel.style.minWidth = 'max(500px, 50vw)';

    const graphTitle = document.createElement('div');
    graphTitle.textContent = 'State Transitions';
    graphTitle.style.fontSize = '14px';
    graphTitle.style.fontWeight = '600';
    graphTitle.style.marginBottom = '12px';
    graphTitle.style.color = '#7c6dfa';
    rightPanel.appendChild(graphTitle);

    // Detect theme for color adjustments
    const isDarkTheme = !document.documentElement.getAttribute('data-theme') || 
                        document.documentElement.getAttribute('data-theme') === 'dark';
    const colors = {
      accent: isDarkTheme ? '#7c6dfa' : '#4f46e5',
      accent2: isDarkTheme ? '#3dd6c8' : '#0891b2',
      edge: isDarkTheme ? '#7c6dfa' : '#4f46e5',
      edgeLabel: isDarkTheme ? '#3dd6c8' : '#0891b2'
    };

    const W = rightPanel.clientWidth || 600;
    const H = Math.max(400, Math.ceil(states.length / 4) * 150);
    const centerX = W / 2, centerY = H / 2;
    const radius = Math.min(W, H) / 3;
    const nodeRadius = 24;

    const svg = d3.select(rightPanel).append('svg')
      .attr('width', W)
      .attr('height', H)
      .style('display', 'block');

    // Arrow marker for graph
    svg.append('defs').append('marker')
      .attr('id', 'dfa-circle-arrow')
      .attr('viewBox', '0 0 10 10').attr('refX', 8).attr('refY', 5)
      .attr('markerWidth', 6).attr('markerHeight', 6).attr('orient', 'auto-start-reverse')
      .append('path').attr('d', 'M2 1L8 5L2 9').attr('fill', 'none')
      .attr('stroke', colors.accent).attr('stroke-width', 1.5)
      .attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round');

    // Calculate circular positions
    const pos = {};
    states.forEach((_, i) => {
      const angle = (i / states.length) * 2 * Math.PI - Math.PI / 2;
      pos[i] = {
        x: centerX + radius * Math.cos(angle),
        y: centerY + radius * Math.sin(angle),
      };
    });

    // Simple bright rainbow colors
    const rainbowColors = [
      '#2563EB', // Blue
      '#60A5FA', // Light Blue
      '#F97316', // Orange
      '#FCD34D', // Yellow
      '#10B981', // Green
      '#34D399', // Light Green
      '#EF4444', // Red
      '#FB7185', // Pink
      '#A78BFA', // Purple
      '#C4B5FD'  // Light Purple
    ];
    const getStateColor = (idx) => rainbowColors[idx % rainbowColors.length];

    // SVG group for transitions (drawn first)
    const transitionGroup = svg.append('g');
    const nodeCircles = svg.append('g');
    const nodeLabels = svg.append('g');

    // Track positions for updates during drag
    const nodeData = states.map((_, i) => ({
      id: i,
      x: pos[i].x,
      y: pos[i].y
    }));

    // Build transition map
    const tmap = {};
    for (const t of transitions) {
      const key = `${t.from}-${t.to}`;
      if (!tmap[key]) tmap[key] = [];
      tmap[key].push(t.symbol);
    }

    // Function to render all edges
    const renderEdges = () => {
      transitionGroup.selectAll('*').remove();

      for (const [key, syms] of Object.entries(tmap)) {
        const [from, to] = key.split('-').map(Number);
        const p1 = nodeData[from];
        const p2 = nodeData[to];

        if (from === to) {
          // Self-loop - drawn around the blob's perimeter
          const bulgeDistance = 90;
          const startAngle = Math.PI * 0.25; // upper right of blob
          const endAngle = Math.PI * 0.75; // upper left of blob

          const x1 = p1.x + nodeRadius * Math.cos(startAngle);
          const y1 = p1.y + nodeRadius * Math.sin(startAngle);
          const x2 = p1.x + nodeRadius * Math.cos(endAngle);
          const y2 = p1.y + nodeRadius * Math.sin(endAngle);

          const bulgeX = p1.x;
          const bulgeY = p1.y - bulgeDistance;

          // Draw smooth quadratic bezier loop around node
          transitionGroup.append('path')
            .attr('d', `M${x1},${y1} Q${bulgeX},${bulgeY} ${x2},${y2}`)
            .attr('fill', 'none')
            .attr('stroke', colors.edge)
            .attr('stroke-width', 3)
            .attr('marker-end', 'url(#dfa-circle-arrow)');

          transitionGroup.append('text')
            .attr('x', bulgeX)
            .attr('y', bulgeY - 15)
            .attr('text-anchor', 'middle')
            .attr('dominant-baseline', 'middle')
            .attr('fill', colors.edgeLabel)
            .attr('font-size', 11)
            .attr('font-weight', '600')
            .attr('font-family', 'JetBrains Mono, monospace')
            .text(syms.join(', '));
        } else {
          // Regular edge with curve
          const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
          const dx = p2.x - p1.x, dy = p2.y - p1.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const perpX = -dy / dist * 30, perpY = dx / dist * 30;

          transitionGroup.append('path')
            .attr('d', `M${p1.x},${p1.y} Q${mx + perpX},${my + perpY} ${p2.x},${p2.y}`)
            .attr('fill', 'none')
            .attr('stroke', colors.edge)
            .attr('stroke-width', 2)
            .attr('marker-end', 'url(#dfa-circle-arrow)');

          transitionGroup.append('text')
            .attr('x', mx + perpX)
            .attr('y', my + perpY - 8)
            .attr('text-anchor', 'middle')
            .attr('fill', colors.edgeLabel)
            .attr('font-size', 10)
            .attr('font-weight', '600')
            .attr('font-family', 'JetBrains Mono, monospace')
            .text(syms.join(', '));
        }
      }
    };

    // Function to render all nodes
    const renderNodes = () => {
      nodeCircles.selectAll('circle').remove();
      nodeLabels.selectAll('text').remove();

      nodeCircles.selectAll('circle')
        .data(nodeData)
        .enter()
        .append('circle')
        .attr('cx', d => d.x)
        .attr('cy', d => d.y)
        .attr('r', nodeRadius)
        .attr('fill', d => getStateColor(d.id))
        .attr('stroke', '#ffffff')
        .attr('stroke-width', 2)
        .style('cursor', 'grab')
        .style('filter', isDarkTheme ? 'drop-shadow(0 0 8px rgba(0, 0, 0, 0.3))' : 'drop-shadow(0 0 8px rgba(0, 0, 0, 0.2))')
        .call(drag);

      nodeLabels.selectAll('text')
        .data(nodeData)
        .enter()
        .append('text')
        .attr('x', d => d.x)
        .attr('y', d => d.y)
        .attr('text-anchor', 'middle')
        .attr('dominant-baseline', 'middle')
        .attr('fill', '#ffffff')
        .attr('font-size', 14)
        .attr('font-weight', '600')
        .attr('font-family', 'Syne, sans-serif')
        .attr('pointer-events', 'none')
        .text(d => d.id);
    };

    // Drag behavior with snap-back on release
    const drag = d3.drag()
      .on('drag', (event, d) => {
        d.x = event.x;
        d.y = event.y;
        nodeCircles.selectAll('circle')
          .attr('cx', node => node.x)
          .attr('cy', node => node.y);
        nodeLabels.selectAll('text')
          .attr('x', node => node.x)
          .attr('y', node => node.y);
        renderEdges();
      })
      .on('end', (event, d) => {
        // Snap back to original position with smooth transition
        const originalX = pos[d.id].x;
        const originalY = pos[d.id].y;

        nodeCircles.selectAll('circle')
          .filter(node => node.id === d.id)
          .transition()
          .duration(400)
          .ease(d3.easeCubicOut)
          .attr('cx', originalX)
          .attr('cy', originalY)
          .on('end', () => {
            d.x = originalX;
            d.y = originalY;
          });

        nodeLabels.selectAll('text')
          .filter(node => node.id === d.id)
          .transition()
          .duration(400)
          .ease(d3.easeCubicOut)
          .attr('x', originalX)
          .attr('y', originalY);

        // Animate edges back smoothly
        d3.select(svg.node()).transition()
          .duration(400)
          .ease(d3.easeCubicOut)
          .on('end', renderEdges)
          .tween('edges', () => {
            return (t) => {
              const currentX = d.x + (originalX - d.x) * t;
              const currentY = d.y + (originalY - d.y) * t;
              
              // Update temp node position for edge renders
              const tempX = d.x, tempY = d.y;
              d.x = currentX;
              d.y = currentY;
              renderEdges();
              d.x = tempX;
              d.y = tempY;
            };
          });
      });

    // Initial render
    renderEdges();
    renderNodes();

    rightPanel.appendChild(svg.node());
    wrapper.appendChild(rightPanel);

    container.appendChild(wrapper);
  }

  /* ── PARSE TREE (LL1) ───────────────────────────────────── */
  function renderParseTree(grammar, result, containerId) {
    const container = document.getElementById(containerId);
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">⋮</div><div class="empty-text">Parse tree coming in next update — check Step Trace for derivation</div></div>';
  }

  /* ── STEP TRACE ─────────────────────────────────────────── */
  function renderStepTrace(steps, containerId) {
    const el = document.getElementById(containerId);
    el.className = 'steps-table-wrap';
    el.innerHTML = '';

    const tbl = document.createElement('table');
    tbl.className = 'steps-table';
    tbl.id = 'steps-inner-table';

    const thead = tbl.createTHead();
    const hr = thead.insertRow();
    ['#', 'Stack', 'Input', 'Action', 'Production'].forEach(h => {
      const th = document.createElement('th');
      th.textContent = h;
      hr.appendChild(th);
    });

    const tbody = tbl.createTBody();
    steps.forEach((s, i) => {
      const row = tbody.insertRow();
      row.dataset.stepIdx = i;
      [s.step, s.stack, s.input, s.action, s.production].forEach((val, ci) => {
        const cell = row.insertCell();
        cell.textContent = val;
        if (ci === 3) {
          if (s.action === 'accept') cell.className = 'step-action-accept';
          else if (s.action === 'error')  cell.className = 'step-action-error';
          else if (s.action === 'shift')  cell.className = 'step-action-shift';
          else if (s.action === 'reduce' || s.action === 'predict') cell.className = 'step-action-reduce';
        }
      });
    });

    el.appendChild(tbl);
  }

  function highlightStep(idx) {
    const allRows = document.querySelectorAll('#steps-inner-table tbody tr');
    allRows.forEach(row => {
      row.classList.remove('active-row');
    });
    
    if (allRows[idx]) {
      allRows[idx].classList.add('active-row');
      allRows[idx].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  // ===== PUBLIC API =====
  return { 
    renderFirstFollow, 
    renderParsingTable, 
    renderDFA, 
    renderParseTree, 
    renderStepTrace, 
    highlightStep 
  };
})();
