/**
 * ll1.js
 * Builds the LL(1) parsing table and simulates parsing on an input string.
 */

const LL1 = (() => {

  /**
   * Build the LL(1) parsing table.
   * Returns { table, conflicts } where table[A][a] = production index (or array if conflict).
   */
  function buildTable(grammar) {
    const { productions, nonTerminals, terminals, firstSets, followSets, firstOfSequence } = grammar;
    const table = {};
    const conflicts = [];

    for (const nt of nonTerminals) {
      table[nt] = {};
    }

    productions.forEach((prod, idx) => {
      const { lhs, rhs } = prod;
      const firstRhs = firstOfSequence(rhs, firstSets);

      for (const terminal of firstRhs) {
        if (terminal === 'ε') continue;
        if (table[lhs][terminal] !== undefined) {
          conflicts.push({ nt: lhs, terminal, existing: table[lhs][terminal], incoming: idx });
          if (!Array.isArray(table[lhs][terminal])) {
            table[lhs][terminal] = [table[lhs][terminal]];
          }
          table[lhs][terminal].push(idx);
        } else {
          table[lhs][terminal] = idx;
        }
      }

      if (firstRhs.has('ε')) {
        for (const terminal of followSets[lhs]) {
          if (table[lhs][terminal] !== undefined) {
            conflicts.push({ nt: lhs, terminal, existing: table[lhs][terminal], incoming: idx });
            if (!Array.isArray(table[lhs][terminal])) {
              table[lhs][terminal] = [table[lhs][terminal]];
            }
            table[lhs][terminal].push(idx);
          } else {
            table[lhs][terminal] = idx;
          }
        }
      }
    });

    return { table, conflicts };
  }

  /**
   * Simulate LL(1) parsing on a token array.
   * Returns an array of step objects for the trace panel.
   */
  function simulate(grammar, table, inputTokens) {
    const { productions, startSymbol } = grammar;
    const tokens = [...inputTokens, '$'];
    const steps = [];
    const stack = ['$', startSymbol];
    let ptr = 0;
    let stepNum = 1;

    while (true) {
      const top = stack[stack.length - 1];
      const current = tokens[ptr];
      const stackStr = [...stack].reverse().join(' ');

      if (top === '$' && current === '$') {
        steps.push({
          step: stepNum++,
          stack: stackStr,
          input: tokens.slice(ptr).join(' '),
          action: 'accept',
          production: '—',
        });
        break;
      }

      if (top === current) {
        steps.push({
          step: stepNum++,
          stack: stackStr,
          input: tokens.slice(ptr).join(' '),
          action: `match ${current}`,
          production: '—',
        });
        stack.pop();
        ptr++;
        continue;
      }

      if (grammar.nonTerminals.includes(top)) {
        const entry = table[top] && table[top][current];
        if (entry === undefined) {
          steps.push({
            step: stepNum++,
            stack: stackStr,
            input: tokens.slice(ptr).join(' '),
            action: 'error',
            production: `No rule for ${top} on ${current}`,
          });
          break;
        }
        const prodIdx = Array.isArray(entry) ? entry[0] : entry;
        const prod = productions[prodIdx];
        const prodStr = `${prod.lhs} -> ${prod.rhs.join(' ')}`;
        steps.push({
          step: stepNum++,
          stack: stackStr,
          input: tokens.slice(ptr).join(' '),
          action: 'predict',
          production: prodStr,
        });
        stack.pop();
        if (!(prod.rhs.length === 1 && prod.rhs[0] === 'ε')) {
          for (let i = prod.rhs.length - 1; i >= 0; i--) {
            stack.push(prod.rhs[i]);
          }
        }
        continue;
      }

      // Terminal mismatch
      steps.push({
        step: stepNum++,
        stack: stackStr,
        input: tokens.slice(ptr).join(' '),
        action: 'error',
        production: `Expected ${top}, got ${current}`,
      });
      break;
    }

    return steps;
  }

  /**
   * Main entry point called by app.js
   */
  function run(grammar, inputString) {
    const { table, conflicts } = buildTable(grammar);
    const tokens = inputString.trim() === '' ? [] : inputString.trim().split(/\s+/);
    const steps = simulate(grammar, table, tokens);
    return { table, conflicts, steps, type: 'll1' };
  }

  return { run, buildTable };
})();
