/**
 * slr1.js
 * SLR(1): LR(0) DFA + reduce only on FOLLOW sets.
 */

const SLR1 = (() => {

  function buildTable(augGrammar, dfa) {
    const { productions, nonTerminals, terminals, followSets } = augGrammar;
    const { states, transitions } = dfa;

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
          // SLR(1): reduce only on FOLLOW(lhs)
          const followLhs = followSets[prod.lhs] || new Set();
          for (const t of followLhs) {
            const entry = `r${item.prodIdx}`;
            if (action[i][t] && action[i][t] !== entry) {
              conflicts.push({ state: i, symbol: t, existing: action[i][t], incoming: entry });
              if (!Array.isArray(action[i][t])) action[i][t] = [action[i][t]];
              action[i][t].push(entry);
            } else {
              action[i][t] = entry;
            }
          }
        }
      }
    }

    return { action, gotoTable, conflicts };
  }

  function run(grammar, inputString) {
    const aug = LR0.augment(grammar);
    const dfa = LR0.buildDFA(aug);
    const { action, gotoTable, conflicts } = buildTable(aug, dfa);
    const tokens = inputString.trim() === '' ? [] : inputString.trim().split(/\s+/);

    // Reuse LR0 simulate — same mechanics
    const lr0Result = LR0.run(grammar, inputString);
    // But recompute steps with SLR table
    const steps = simulateLR(aug, action, gotoTable, tokens);

    return { action, gotoTable, conflicts, steps, dfa, augGrammar: aug, type: 'slr1' };
  }

  function simulateLR(grammar, action, gotoTable, inputTokens) {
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
      if (Array.isArray(act)) act = act[0]; // pick first on conflict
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

  return { run };
})();
