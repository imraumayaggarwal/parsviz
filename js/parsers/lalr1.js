/**
 * lalr1.js
 * LALR(1): merges LR(1) states with the same LR(0) core, giving per-item lookaheads.
 */

const LALR1 = (() => {

  function itemKey(prodIdx, dot) { return `${prodIdx}:${dot}`; }

  // LR(1) closure
  function closure1(items, grammar) {
    const { productions, nonTerminals, firstSets, firstOfSequence } = grammar;
    const map = new Map();
    for (const it of items) {
      const key = `${itemKey(it.prodIdx, it.dot)}|${[...it.lookahead].sort().join(',')}`;
      map.set(key, it);
    }

    let changed = true;
    while (changed) {
      changed = false;
      for (const item of [...map.values()]) {
        const rhs = productions[item.prodIdx].rhs;
        if (item.dot >= rhs.length) continue;
        const B = rhs[item.dot];
        if (!nonTerminals.includes(B)) continue;

        const beta = rhs.slice(item.dot + 1);
        for (const la of item.lookahead) {
          const seq = beta.length > 0 ? [...beta, la] : [la];
          const firstSeq = firstOfSequence(seq, firstSets);

          for (let i = 0; i < productions.length; i++) {
            if (productions[i].lhs !== B) continue;
            for (const t of firstSeq) {
              if (t === 'ε') continue;
              const key = `${itemKey(i, 0)}|${t}`;
              if (!map.has(key)) {
                map.set(key, { prodIdx: i, dot: 0, lookahead: new Set([t]) });
                changed = true;
              } else {
                const existing = map.get(key);
                if (!existing.lookahead.has(t)) {
                  existing.lookahead.add(t);
                  changed = true;
                }
              }
            }
          }
        }
      }
    }
    return [...map.values()];
  }

  function goto1(items, symbol, grammar) {
    const { productions } = grammar;
    const moved = [];
    for (const item of items) {
      const rhs = productions[item.prodIdx].rhs;
      if (item.dot < rhs.length && rhs[item.dot] === symbol) {
        moved.push({ prodIdx: item.prodIdx, dot: item.dot + 1, lookahead: new Set(item.lookahead) });
      }
    }
    if (!moved.length) return null;
    return closure1(moved, grammar);
  }

  function coreKey(items) {
    return items.map(it => itemKey(it.prodIdx, it.dot)).sort().join('|');
  }

  function buildLALR(grammar) {
    const { productions, nonTerminals, terminals } = grammar;
    const allSymbols = [...nonTerminals, ...terminals];

    const start = closure1([{ prodIdx: 0, dot: 0, lookahead: new Set(['$']) }], grammar);
    const states = [start];
    const coreMap = new Map([[coreKey(start), 0]]);
    const transitions = [];

    let i = 0;
    while (i < states.length) {
      for (const sym of allSymbols) {
        const next = goto1(states[i], sym, grammar);
        if (!next) { continue; }
        const key = coreKey(next);
        if (!coreMap.has(key)) {
          coreMap.set(key, states.length);
          states.push(next);
          transitions.push({ from: i, symbol: sym, to: states.length - 1 });
        } else {
          const existIdx = coreMap.get(key);
          // Merge lookaheads
          for (const newItem of next) {
            const existing = states[existIdx].find(
              e => e.prodIdx === newItem.prodIdx && e.dot === newItem.dot
            );
            if (existing) {
              for (const la of newItem.lookahead) existing.lookahead.add(la);
            }
          }
          transitions.push({ from: i, symbol: sym, to: existIdx });
        }
      }
      i++;
    }

    return { states, transitions };
  }

  function buildTable(grammar, lalrDfa) {
    const { productions, nonTerminals } = grammar;
    const { states, transitions } = lalrDfa;

    const action = states.map(() => ({}));
    const gotoTable = states.map(() => ({}));
    const conflicts = [];

    for (const { from, symbol, to } of transitions) {
      if (nonTerminals.includes(symbol)) {
        gotoTable[from][symbol] = to;
      } else {
        const entry = `s${to}`;
        if (action[from][symbol] && action[from][symbol] !== entry) {
          conflicts.push({ state: from, symbol, existing: action[from][symbol], incoming: entry });
        }
        action[from][symbol] = entry;
      }
    }

    for (let i = 0; i < states.length; i++) {
      for (const item of states[i]) {
        const prod = productions[item.prodIdx];
        const rhs = prod.rhs[0] === 'ε' ? [] : prod.rhs;
        if (item.dot < rhs.length) continue;

        if (item.prodIdx === 0) {
          action[i]['$'] = 'acc';
        } else {
          for (const la of item.lookahead) {
            const entry = `r${item.prodIdx}`;
            if (action[i][la] && action[i][la] !== entry) {
              conflicts.push({ state: i, symbol: la, existing: action[i][la], incoming: entry });
              if (!Array.isArray(action[i][la])) action[i][la] = [action[i][la]];
              action[i][la].push(entry);
            } else {
              action[i][la] = entry;
            }
          }
        }
      }
    }

    return { action, gotoTable, conflicts };
  }

  function simulate(grammar, action, gotoTable, inputTokens) {
    const { productions } = grammar;
    const tokens = [...inputTokens, '$'];
    const steps = [];
    const stack = [0];
    let ptr = 0;
    let stepNum = 1;

    while (true) {
      const state = stack[stack.length - 1];
      const token = tokens[ptr];
      let act = action[state] && action[state][token];
      if (Array.isArray(act)) act = act[0];
      const stackStr = stack.join(' ');

      if (!act) {
        steps.push({ step: stepNum++, stack: stackStr, input: tokens.slice(ptr).join(' '), action: 'error', production: `No action for state ${state} on ${token}` });
        break;
      }
      if (act === 'acc') {
        steps.push({ step: stepNum++, stack: stackStr, input: tokens.slice(ptr).join(' '), action: 'accept', production: '—' });
        break;
      }
      if (act.startsWith('s')) {
        const nextState = parseInt(act.slice(1));
        steps.push({ step: stepNum++, stack: stackStr, input: tokens.slice(ptr).join(' '), action: 'shift', production: `→ state ${nextState}` });
        stack.push(token); stack.push(nextState); ptr++;
        continue;
      }
      if (act.startsWith('r')) {
        const prodIdx = parseInt(act.slice(1));
        const prod = productions[prodIdx];
        const rhsLen = prod.rhs[0] === 'ε' ? 0 : prod.rhs.length;
        const prodStr = `${prod.lhs} -> ${prod.rhs.join(' ')}`;
        steps.push({ step: stepNum++, stack: stackStr, input: tokens.slice(ptr).join(' '), action: 'reduce', production: prodStr });
        for (let i = 0; i < rhsLen * 2; i++) stack.pop();
        const topState = stack[stack.length - 1];
        stack.push(prod.lhs); stack.push(gotoTable[topState][prod.lhs]);
        continue;
      }
    }
    return steps;
  }

  function run(grammar, inputString) {
    const aug = LR0.augment(grammar);
    const lalrDfa = buildLALR(aug);
    const { action, gotoTable, conflicts } = buildTable(aug, lalrDfa);
    const tokens = inputString.trim() === '' ? [] : inputString.trim().split(/\s+/);
    const steps = simulate(aug, action, gotoTable, tokens);
    // Also build LR(0) DFA for visual display
    const lr0dfa = LR0.buildDFA(aug);
    return { action, gotoTable, conflicts, steps, dfa: lr0dfa, augGrammar: aug, type: 'lalr1' };
  }

  return { run };
})();
