/**
 * grammar.js - Grammar Parser & Set Computation Module
 * 
 * Core responsibility: take a text-based grammar specification and produce
 * a structured grammar object along with FIRST and FOLLOW sets, which are
 * essential for all downstream parsing algorithms.
 * 
 * The implementation uses standard compiler theory techniques:
 * - Fixed-point iteration for FIRST/FOLLOW computation
 * - Depth-first analysis of production rules
 * - Set-based tracking to avoid redundant computation
 */

const Grammar = (() => {

  /**
   * Parse user-provided grammar text.
   * 
   * Input format (line-by-line):
   *   E -> E + T | T
   *   T -> F * T | F
   *   F -> ( E ) | id
   * 
   * Returns structured grammar object or throws descriptive error.
   */
  function parseGrammarText(rawInputText) {
    // Split into lines and clean up whitespace
    const textLines = rawInputText.trim().split('\n')
      .map(lineContent => lineContent.trim())
      .filter(lineContent => lineContent.length > 0);
    
    if (textLines.length === 0) {
      throw new Error('Grammar is empty. Please enter at least one production rule.');
    }

    const productionsArray = [];  // Collection of parsed production rules
    const nonTerminalCollection = new Set();  // Track all lhs symbols
    let detectedStartSymbol = null;

    // Process each grammar rule line
    for (const currentLine of textLines) {
      // Sanity check: must have arrow separator
      if (!currentLine.includes('->')) {
        throw new Error(`Line parsing failed: Missing "->" separator in: ${currentLine}`);
      }
      
      // Split LHS from RHS at the arrow
      const [leftHandSide, rightHandSide] = currentLine
        .split('->')
        .map(sectionText => sectionText.trim());

      // Validate LHS (non-terminal must be valid identifier starting with uppercase)
      if (!leftHandSide) {
        throw new Error(`Invalid grammar: found empty LHS in: ${currentLine}`);
      }
      
      if (!/^[A-Z][A-Za-z0-9']*$/.test(leftHandSide)) {
        throw new Error(
          `Invalid non-terminal name: "${leftHandSide}". ` +
          `Non-terminals must start with uppercase letter.`
        );
      }

      // Remember first non-terminal as start symbol
      nonTerminalCollection.add(leftHandSide);
      if (!detectedStartSymbol) {
        detectedStartSymbol = leftHandSide;
      }

      // Parse alternatives (separated by |)
      const alternatives = rightHandSide.split('|').map(alt => alt.trim());
      for (const currentAlternative of alternatives) {
        if (!currentAlternative) {
          throw new Error(`Invalid grammar: empty alternative in: ${currentLine}`);
        }
        
        // Split RHS into individual symbols
        const rhsSymbols = currentAlternative.split(/\s+/);
        productionsArray.push({
          lhs: leftHandSide,
          rhs: rhsSymbols
        });
      }
    }

    // Determine terminals: any symbol appearing on RHS that's not in non-terminals
    const terminalCollection = new Set();
    for (const productionRule of productionsArray) {
      for (const symbol of productionRule.rhs) {
        if (!nonTerminalCollection.has(symbol) && symbol !== 'ε') {
          terminalCollection.add(symbol);
        }
      }
    }

    return {
      productions: productionsArray,
      nonTerminals: [...nonTerminalCollection],
      terminals: [...terminalCollection],
      startSymbol: detectedStartSymbol
    };
  }

  /**
   * Compute FIRST sets using fixed-point iteration.
   * 
   * FIRST(X) = set of terminals that can appear as first symbol of a string
   *            derivable from X.
   * 
   * Algorithm: iterate through all productions, applying rules:
   *   - FIRST(epsilon) = {epsilon}
   *   - For X -> aB..., add non-epsilon symbols from FIRST(a) to FIRST(X)
   *   - If a can derive epsilon, continue to next symbol
   * Continue until no changes occur (fixed point reached).
   */
  function computeFirstSetsForGrammar(grammarObj) {
    const { productions, nonTerminals, terminals } = grammarObj;
    const firstSetMapping = {};

    // Initialize empty sets for each non-terminal
    for (const ntSymbol of nonTerminals) {
      firstSetMapping[ntSymbol] = new Set();
    }
    
    // Terminal's FIRST set is just itself
    for (const termSymbol of terminals) {
      firstSetMapping[termSymbol] = new Set([termSymbol]);
    }
    
    // Epsilon's FIRST set contains epsilon
    firstSetMapping['ε'] = new Set(['ε']);

    // Iterate until work is done (no new symbols added)
    let anyChangesThisIteration = true;
    let iterationCounter = 0;
    const maxIterationsAllowed = 100;  // Safety valve against infinite loops
    
    while (anyChangesThisIteration && iterationCounter < maxIterationsAllowed) {
      anyChangesThisIteration = false;
      iterationCounter += 1;

      // Examine each production rule
      for (const productionRule of productions) {
        const lhsSymbol = productionRule.lhs;
        const rhsSymbols = productionRule.rhs;
        const previousSetSize = firstSetMapping[lhsSymbol].size;

        // Special case: epsilon production
        if (rhsSymbols[0] === 'ε') {
          // A -> ε means ε ∈ FIRST(A)
          firstSetMapping[lhsSymbol].add('ε');
        } else {
          // Process RHS symbols left-to-right
          let allSymbolsCanDeriveEpsilon = true;
          
          for (const rhsSymbol of rhsSymbols) {
            const symbolFirstSet = firstSetMapping[rhsSymbol] || new Set();
            
            // Add non-epsilon terminals to FIRST(lhs)
            for (const terminalOrEpsilon of symbolFirstSet) {
              if (terminalOrEpsilon !== 'ε') {
                firstSetMapping[lhsSymbol].add(terminalOrEpsilon);
              }
            }
            
            // If this symbol can't derive epsilon, stop here
            if (!symbolFirstSet.has('ε')) {
              allSymbolsCanDeriveEpsilon = false;
              break;
            }
          }
          
          // If all RHS symbols can be epsilon, then lhs can too
          if (allSymbolsCanDeriveEpsilon) {
            firstSetMapping[lhsSymbol].add('ε');
          }
        }

        // Track if anything changed
        if (firstSetMapping[lhsSymbol].size !== previousSetSize) {
          anyChangesThisIteration = true;
        }
      }
    }

    return firstSetMapping;
  }

  /**
   * Helper: compute FIRST of a sequence of symbols.
   * Used by FOLLOW computation and by parsers.
   */
  function computeFirstOfSymbolSequence(symbolSequence, firstSetMap) {
    const resultFirstSet = new Set();
    
    let allSymbolsProduceEpsilon = true;
    
    for (const currentSymbol of symbolSequence) {
      const firstOfSymbol = firstSetMap[currentSymbol] || new Set([currentSymbol]);
      
      // Add non-epsilon terminals from FIRST(symbol)
      for (const element of firstOfSymbol) {
        if (element !== 'ε') {
          resultFirstSet.add(element);
        }
      }
      
      // If symbol doesn't produce epsilon, we're done
      if (!firstOfSymbol.has('ε')) {
        allSymbolsProduceEpsilon = false;
        break;
      }
    }
    
    // If all symbols produce epsilon (or sequence is empty), add epsilon
    if (allSymbolsProduceEpsilon) {
      resultFirstSet.add('ε');
    }
    
    return resultFirstSet;
  }

  /**
   * Compute FOLLOW sets using fixed-point iteration.
   * 
   * FOLLOW(A) = set of terminals that can appear immediately after A
   *             in some valid parse tree for the grammar.
   * 
   * Rules:
   *   - $ ∈ FOLLOW(start symbol)  [where $ is end-of-input]
   *   - For X -> ... A β, FOLLOW(A) gets:
   *     - FIRST(β) \ {ε}
   *     - If ε ∈ FIRST(β), then FOLLOW(X) ⊆ FOLLOW(A)
   * 
   * Iterate until fixed point.
   */
  function computeFollowSetsForGrammar(grammarObj, firstSetMap) {
    const { productions, nonTerminals, startSymbol } = grammarObj;
    const followSetMapping = {};
    
    // Initialize: empty sets for all non-terminals
    for (const ntSymbol of nonTerminals) {
      followSetMapping[ntSymbol] = new Set();
    }
    
    // Start symbol always has $ (end of input) in FOLLOW
    followSetMapping[startSymbol].add('$');

    // Fixed-point iteration
    let anyChangesThisIteration = true;
    let iterationCount = 0;
    const maxIterationsLimit = 100;

    while (anyChangesThisIteration && iterationCount < maxIterationsLimit) {
      anyChangesThisIteration = false;
      iterationCount += 1;

      // Process each production rule
      for (const prodRule of productions) {
        const lhsSymbol = prodRule.lhs;
        const rhsSymbols = prodRule.rhs;

        // Check each symbol in RHS
        for (let positionInRHS = 0; positionInRHS < rhsSymbols.length; positionInRHS++) {
          const currentItemSymbol = rhsSymbols[positionInRHS];
          
          // Only interested in non-terminals (terminals have no FOLLOW)
          if (!nonTerminals.includes(currentItemSymbol)) {
            continue;
          }

          const prevFollowSize = followSetMapping[currentItemSymbol].size;
          
          // Get what comes after this symbol in the RHS
          const remainingRHSSymbols = rhsSymbols.slice(positionInRHS + 1);

          if (remainingRHSSymbols.length === 0) {
            // Symbol is at end of production: add FOLLOW(lhs) to FOLLOW(symbol)
            for (const item of followSetMapping[lhsSymbol]) {
              followSetMapping[currentItemSymbol].add(item);
            }
          } else {
            // There are symbols after this one
            const firstOfRemainder = computeFirstOfSymbolSequence(
              remainingRHSSymbols,
              firstSetMap
            );
            
            // Add non-epsilon terminals from FIRST(remainder)
            for (const terminal of firstOfRemainder) {
              if (terminal !== 'ε') {
                followSetMapping[currentItemSymbol].add(terminal);
              }
            }
            
            // If epsilon in FIRST(remainder), add FOLLOW(lhs)
            if (firstOfRemainder.has('ε')) {
              for (const item of followSetMapping[lhsSymbol]) {
                followSetMapping[currentItemSymbol].add(item);
              }
            }
          }

          // Check if changed
          if (followSetMapping[currentItemSymbol].size !== prevFollowSize) {
            anyChangesThisIteration = true;
          }
        }
      }
    }

    return followSetMapping;
  }

  /**
   * Main entry point: parse grammar and compute all analysis sets.
   * Returns complete grammar object ready for parser use.
   */
  function buildGrammarFromText(rawText) {
    const grammarInput = parseGrammarText(rawText);
    const computedFirstSets = computeFirstSetsForGrammar(grammarInput);
    const computedFollowSets = computeFollowSetsForGrammar(grammarInput, computedFirstSets);
    
    // Return enriched grammar with all computed data
    return {
      ...grammarInput,
      firstSets: computedFirstSets,
      followSets: computedFollowSets,
      // Export helper for parser modules
      firstOfSequence: computeFirstOfSymbolSequence
    };
  }

  // Public API
  return {
    build: buildGrammarFromText,
    firstOfSequence: computeFirstOfSymbolSequence
  };
})();
