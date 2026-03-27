/**
 * lr0.js
 * Builds LR(0) items, DFA states, and the LR(0) parsing table.
 */

const LR0 = (() => {

  // Augment grammar: add S' -> startSymbol
  function augment(grammar) {
    const augStart = grammar.startSymbol + "'";
    const augProd = { lhs: augStart, rhs: [grammar.startSymbol] };
    return {
      ...grammar,
      productions: [augProd, ...grammar.productions],
      startSymbol: augStart,
      nonTerminals: [augStart, ...grammar.nonTerminals],
    };
  }

  // An LR(0) item is { prodIdx, dot } where dot is position in rhs
  function itemKey(prodIdx, dot) { return `${prodIdx}:${dot}`; }

  function closure(items, grammar) {
    const { productions, nonTerminals } = grammar;
    const itemSet = new Map();
    for (const it of items) itemSet.set(itemKey(it.prodIdx, it.dot), it);

    let changed = true;
    while (changed) {
      changed = false;
      for (const item of [...itemSet.values()]) {
        const rhs = productions[item.prodIdx].rhs;
        if (item.dot >= rhs.length) continue;
        const sym = rhs[item.dot];
        if (!nonTerminals.includes(sym)) continue;
        for (let i = 0; i < productions.length; i++) {
          if (productions[i].lhs !== sym) continue;
          const key = itemKey(i, 0);
          if (!itemSet.has(key)) {
            itemSet.set(key, { prodIdx: i, dot: 0 });
            changed = true;
          }
        }
      }
    }
    return [...itemSet.values()];
  }

  function goto(items, symbol, grammar) {
    const { productions } = grammar;
    const moved = [];
    for (const item of items) {
      const rhs = productions[item.prodIdx].rhs;
      if (item.dot < rhs.length && rhs[item.dot] === symbol) {
        moved.push({ prodIdx: item.prodIdx, dot: item.dot + 1 });
      }
    }
    if (moved.length === 0) return null;
    return closure(moved, grammar);
  }

  function stateKey(items) {
    return items.map(it => itemKey(it.prodIdx, it.dot)).sort().join('|');
  }

  function buildDFA(grammar) {
    const { productions, nonTerminals, terminals } = grammar;
    const allSymbols = [...nonTerminals, ...terminals];

    const startItems = closure([{ prodIdx: 0, dot: 0 }], grammar);
    const states = [startItems];
    const stateMap = new Map([[stateKey(startItems), 0]]);
    const transitions = []; // { from, symbol, to }

    let i = 0;
    while (i < states.length) {
      const state = states[i];
      for (const sym of allSymbols) {
        const nextItems = goto(state, sym, grammar);
        if (!nextItems) { i === i; continue; }
        const key = stateKey(nextItems);
        if (!stateMap.has(key)) {
          stateMap.set(key, states.length);
          states.push(nextItems);
        }
        transitions.push({ from: i, symbol: sym, to: stateMap.get(key) });
      }
      i++;
    }
    return { states, transitions, stateMap };
  }

  function buildTable(grammar, dfa) {
    const { productions, nonTerminals, terminals } = grammar;
    const { states, transitions } = dfa;
    const augStartProd = productions[0];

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
        if (item.dot < rhs.length) continue; // not a reduce item

        if (item.prodIdx === 0 && item.dot === productions[0].rhs.length) {
          // Accept
          action[i]['$'] = 'acc';
        } else {
          const entry = `r${item.prodIdx}`;
          for (const t of [...terminals, '$']) {
            if (action[i][t] && action[i][t] !== entry) {
              conflicts.push({ state: i, symbol: t, existing: action[i][t], incoming: entry });
            }
            action[i][t] = entry;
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
    const stack = [0]; // state stack
    let ptr = 0;
    let stepNum = 1;

    while (true) {
      const state = stack[stack.length - 1];
      const token = tokens[ptr];
      const act = action[state] && action[state][token];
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
        steps.push({ step: stepNum++, stack: stackStr, input: tokens.slice(ptr).join(' '), action: `shift`, production: `→ state ${nextState}` });
        stack.push(token);
        stack.push(nextState);
        ptr++;
        continue;
      }

      if (act.startsWith('r')) {
        const prodIdx = parseInt(act.slice(1));
        const prod = productions[prodIdx];
        const rhsLen = prod.rhs[0] === 'ε' ? 0 : prod.rhs.length;
        const prodStr = `${prod.lhs} -> ${prod.rhs.join(' ')}`;
        steps.push({ step: stepNum++, stack: stackStr, input: tokens.slice(ptr).join(' '), action: `reduce`, production: prodStr });
        for (let i = 0; i < rhsLen * 2; i++) stack.pop();
        const topState = stack[stack.length - 1];
        stack.push(prod.lhs);
        stack.push(gotoTable[topState][prod.lhs]);
        continue;
      }
    }
    return steps;
  }

  function run(grammar, inputString) {
    const aug = augment(grammar);
    const dfa = buildDFA(aug);
    const { action, gotoTable, conflicts } = buildTable(aug, dfa);
    const tokens = inputString.trim() === '' ? [] : inputString.trim().split(/\s+/);
    const steps = simulate(aug, action, gotoTable, tokens);
    return { action, gotoTable, conflicts, steps, dfa, augGrammar: aug, type: 'lr0' };
  }

  return { run, augment, buildDFA, buildTable };
})();
