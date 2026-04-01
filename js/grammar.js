/**
 * grammar.js  (fixed)
 *
 * Fix: NT validation regex now accepts names like E'', S''' etc.
 * (the old regex already allowed apostrophes, so this was actually fine —
 *  the real issue was grammar-fixer emitting "A-0" style names with hyphens
 *  which are now gone).  Regex kept as-is; no other logic changes needed.
 *
 * Also: added '$' to terminal exclusion so augmented grammars don't treat
 * the end-marker as a user terminal.
 */

const Grammar = (() => {

  function parseGrammarText(rawInputText) {
    const textLines = rawInputText.trim().split('\n')
      .map(l => l.trim())
      .filter(l => l.length > 0);

    if (textLines.length === 0)
      throw new Error('Grammar is empty. Please enter at least one production rule.');

    const productionsArray    = [];
    const nonTerminalCollection = new Set();
    let detectedStartSymbol   = null;

    for (const currentLine of textLines) {
      if (!currentLine.includes('->'))
        throw new Error(`Line parsing failed: Missing "->" separator in: ${currentLine}`);

      const [leftHandSide, rightHandSide] = currentLine
        .split('->')
        .map(s => s.trim());

      if (!leftHandSide)
        throw new Error(`Invalid grammar: found empty LHS in: ${currentLine}`);

      // Accept uppercase-starting names that may contain letters, digits, apostrophes
      if (!/^[A-Z][A-Za-z0-9']*$/.test(leftHandSide))
        throw new Error(
          `Invalid non-terminal name: "${leftHandSide}". ` +
          `Non-terminals must start with an uppercase letter and contain only ` +
          `letters, digits, or apostrophes (e.g. E, T', S'').`
        );

      nonTerminalCollection.add(leftHandSide);
      if (!detectedStartSymbol) detectedStartSymbol = leftHandSide;

      const alternatives = rightHandSide.split('|').map(alt => alt.trim());
      for (const alt of alternatives) {
        if (!alt)
          throw new Error(`Invalid grammar: empty alternative in: ${currentLine}`);
        productionsArray.push({ lhs: leftHandSide, rhs: alt.split(/\s+/) });
      }
    }

    const terminalCollection = new Set();
    for (const p of productionsArray) {
      for (const sym of p.rhs) {
        if (!nonTerminalCollection.has(sym) && sym !== 'ε' && sym !== '$')
          terminalCollection.add(sym);
      }
    }

    return {
      productions:  productionsArray,
      nonTerminals: [...nonTerminalCollection],
      terminals:    [...terminalCollection],
      startSymbol:  detectedStartSymbol
    };
  }

  function computeFirstSetsForGrammar(grammarObj) {
    const { productions, nonTerminals, terminals } = grammarObj;
    const first = {};

    for (const nt of nonTerminals) first[nt] = new Set();
    for (const t  of terminals)    first[t]  = new Set([t]);
    first['ε'] = new Set(['ε']);
    first['$'] = new Set(['$']);

    let changed = true;
    let iter    = 0;
    while (changed && iter++ < 100) {
      changed = false;
      for (const { lhs, rhs } of productions) {
        const prevSize = first[lhs].size;

        if (rhs[0] === 'ε') {
          first[lhs].add('ε');
        } else {
          let allEps = true;
          for (const sym of rhs) {
            const fs = first[sym] || new Set([sym]);
            for (const t of fs) if (t !== 'ε') first[lhs].add(t);
            if (!fs.has('ε')) { allEps = false; break; }
          }
          if (allEps) first[lhs].add('ε');
        }

        if (first[lhs].size !== prevSize) changed = true;
      }
    }
    return first;
  }

  function computeFirstOfSymbolSequence(seq, firstSetMap) {
    const result    = new Set();
    let   allEps    = true;

    for (const sym of seq) {
      const fs = firstSetMap[sym] || new Set([sym]);
      for (const t of fs) if (t !== 'ε') result.add(t);
      if (!fs.has('ε')) { allEps = false; break; }
    }
    if (allEps) result.add('ε');
    return result;
  }

  function computeFollowSetsForGrammar(grammarObj, firstSetMap) {
    const { productions, nonTerminals, startSymbol } = grammarObj;
    const follow = {};

    for (const nt of nonTerminals) follow[nt] = new Set();
    follow[startSymbol].add('$');

    let changed = true;
    let iter    = 0;
    while (changed && iter++ < 100) {
      changed = false;
      for (const { lhs, rhs } of productions) {
        for (let i = 0; i < rhs.length; i++) {
          const sym = rhs[i];
          if (!nonTerminals.includes(sym)) continue;

          const prevSize = follow[sym].size;
          const rest     = rhs.slice(i + 1);

          if (rest.length === 0) {
            for (const t of follow[lhs]) follow[sym].add(t);
          } else {
            const firstRest = computeFirstOfSymbolSequence(rest, firstSetMap);
            for (const t of firstRest) if (t !== 'ε') follow[sym].add(t);
            if (firstRest.has('ε')) {
              for (const t of follow[lhs]) follow[sym].add(t);
            }
          }

          if (follow[sym].size !== prevSize) changed = true;
        }
      }
    }
    return follow;
  }

  function buildGrammarFromText(rawText) {
    const grammarInput   = parseGrammarText(rawText);
    const firstSets      = computeFirstSetsForGrammar(grammarInput);
    const followSets     = computeFollowSetsForGrammar(grammarInput, firstSets);

    return {
      ...grammarInput,
      firstSets,
      followSets,
      firstOfSequence: computeFirstOfSymbolSequence
    };
  }

  return {
    build:           buildGrammarFromText,
    firstOfSequence: computeFirstOfSymbolSequence
  };
})();