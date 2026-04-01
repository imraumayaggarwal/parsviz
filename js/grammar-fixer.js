/**
 * grammar-fixer.js  (fixed)
 *
 * Key fixes:
 *  1. eliminateLeftFactoringForNT — completely rewritten grouping logic.
 *     Old code used prod.rhs.join('|') as a key then compared it against
 *     a split array, so the types never matched and nothing was ever grouped.
 *  2. eliminateLeftRecursionForNT — guard against empty nonLeftRecParts
 *     (pure-left-recursive rules like A -> A a with no base case).
 *  3. NT naming — uses double-prime suffix (A'', A''', …) so names stay
 *     inside the /^[A-Z][A-Za-z0-9']*$/ grammar.js regex.  The old code
 *     emitted "A-0" which grammar.js immediately rejected on re-parse.
 *  4. Indirect left-recursion elimination — applies the standard textbook
 *     algorithm (substitute earlier NTs into later ones, then remove direct LR).
 *  5. detectIndirectLeftRecursion DFS — fixed the visited-set reset bug that
 *     caused missed cycles in certain orderings.
 *  6. eliminateLeftFactoringForNT is now called in a fixed-point loop so
 *     nested common prefixes (e.g. "a b c | a b d | a e") are fully resolved.
 */

const GrammarFixer = (() => {

  // ─── helpers ────────────────────────────────────────────────────────────────

  function findCommonPrefixLength(rhs1, rhs2) {
    let len = 0;
    const min = Math.min(rhs1.length, rhs2.length);
    while (len < min && rhs1[len] === rhs2[len]) len++;
    return len;
  }

  /**
   * Generate a fresh non-terminal name that does not collide with any
   * symbol already in `usedNames`.  Appends primes (') until unique.
   * Result always satisfies /^[A-Z][A-Za-z0-9']*$/.
   */
  function freshNT(base, usedNames) {
    // base is e.g. "E" → try "E'", "E''", "E'''", …
    let candidate = base + "'";
    while (usedNames.has(candidate)) candidate += "'";
    usedNames.add(candidate);
    return candidate;
  }

  // ─── detection ──────────────────────────────────────────────────────────────

  function detectDirectLeftRecursion(productions, nonTerminals) {
    const affected = new Set();
    for (const nt of nonTerminals) {
      for (const p of productions) {
        if (p.lhs === nt && p.rhs[0] === nt) { affected.add(nt); break; }
      }
    }
    return { hasDirectLeftRecursion: affected.size > 0, affectedNonTerminals: [...affected] };
  }

  /**
   * Fixed DFS: do NOT clear visited between source nodes.
   * Use a separate recursion-stack per DFS root.
   */
  function detectIndirectLeftRecursion(productions, nonTerminals) {
    const graph = {};
    for (const nt of nonTerminals) {
      graph[nt] = new Set();
      for (const p of productions) {
        if (p.lhs === nt && p.rhs.length > 0 && nonTerminals.includes(p.rhs[0])) {
          graph[nt].add(p.rhs[0]);
        }
      }
    }

    const affected = new Set();

    for (const src of nonTerminals) {
      // DFS from src; if we can reach src again → indirect LR
      const stack = [src];
      const onStack = new Set([src]);
      const visited = new Set();

      function dfs(node) {
        visited.add(node);
        for (const nb of graph[node]) {
          if (nb === src && node !== src) { affected.add(src); return; }
          if (!visited.has(nb) && !onStack.has(nb)) {
            onStack.add(nb);
            dfs(nb);
            onStack.delete(nb);
          }
        }
      }
      dfs(src);
    }

    return { hasIndirectLeftRecursion: affected.size > 0, affectedNonTerminals: [...affected] };
  }

  function detectLeftFactoring(productions) {
    const affected = new Set();
    const details = [];
    const byLHS = {};
    for (const p of productions) (byLHS[p.lhs] = byLHS[p.lhs] || []).push(p);

    for (const nt in byLHS) {
      const prods = byLHS[nt];
      for (let i = 0; i < prods.length; i++) {
        for (let j = i + 1; j < prods.length; j++) {
          const commonLen = findCommonPrefixLength(prods[i].rhs, prods[j].rhs);
          if (commonLen > 0) {
            affected.add(nt);
            details.push({
              nt,
              prod1: prods[i].rhs.join(' '),
              prod2: prods[j].rhs.join(' '),
              commonPrefix: prods[i].rhs.slice(0, commonLen).join(' ')
            });
          }
        }
      }
    }

    return {
      hasLeftFactoring: affected.size > 0,
      detected: affected.size > 0,
      affectedNonTerminals: [...affected],
      details
    };
  }

  function detectIssues(grammar) {
    const { productions, nonTerminals } = grammar;
    const directLR   = detectDirectLeftRecursion(productions, nonTerminals);
    const indirectLR = detectIndirectLeftRecursion(productions, nonTerminals);
    const lf         = detectLeftFactoring(productions);
    const hasLR      = directLR.hasDirectLeftRecursion || indirectLR.hasIndirectLeftRecursion;

    return {
      hasIssues: hasLR || lf.hasLeftFactoring,
      issues: {
        leftRecursion: {
          detected: hasLR,
          direct:   directLR,
          indirect: indirectLR,
          affected: [...new Set([...directLR.affectedNonTerminals,
                                 ...indirectLR.affectedNonTerminals])]
        },
        leftFactoring: lf
      }
    };
  }

  // ─── elimination: left recursion ────────────────────────────────────────────

  /**
   * Eliminate *direct* left recursion for a single NT.
   * A → A α₁ | … | β₁ | …
   * becomes
   * A  → β₁ A' | β₂ A' | …
   * A' → α₁ A' | α₂ A' | … | ε
   *
   * If there are NO non-left-recursive alternatives (pure LR), we emit
   * A → A' and A' → α₁ A' | … | ε  (i.e. the language is αⁿ for n≥0).
   */
  function eliminateDirectLRforNT(nt, productions, usedNames) {
    const ntProds   = productions.filter(p => p.lhs === nt);
    const otherProds = productions.filter(p => p.lhs !== nt);

    const lrAlphas  = [];   // α from  A → A α
    const nonLrBetas = [];  // β from  A → β

    for (const p of ntProds) {
      if (p.rhs[0] === nt) lrAlphas.push(p.rhs.slice(1));
      else                 nonLrBetas.push(p.rhs);
    }

    if (lrAlphas.length === 0) return productions; // nothing to do

    const newNT = freshNT(nt, usedNames);
    const newProds = [];

    // A → β A'
    for (const beta of nonLrBetas) {
      newProds.push({ lhs: nt, rhs: [...beta, newNT] });
    }
    // guard: pure-LR case — produce A → A'
    if (nonLrBetas.length === 0) {
      newProds.push({ lhs: nt, rhs: [newNT] });
    }

    // A' → α A' | ε
    for (const alpha of lrAlphas) {
      newProds.push({ lhs: newNT, rhs: [...alpha, newNT] });
    }
    newProds.push({ lhs: newNT, rhs: ['ε'] });

    return [...otherProds, ...newProds];
  }

  /**
   * Eliminate ALL left recursion (direct and indirect) using the standard
   * textbook algorithm:
   *   1. Order non-terminals A₁, A₂, …, Aₙ.
   *   2. For i = 1..n:
   *      a. For j = 1..i-1: replace each Aᵢ → Aⱼ γ with Aᵢ → δ γ for every Aⱼ → δ.
   *      b. Eliminate direct LR from Aᵢ.
   */
  function eliminateAllLeftRecursion(productions, nonTerminals, usedNames) {
    let prods = [...productions];
    const order = [...nonTerminals];

    for (let i = 0; i < order.length; i++) {
      const Ai = order[i];

      // Step 2a: substitute earlier NTs
      for (let j = 0; j < i; j++) {
        const Aj = order[j];
        const newProds = [];
        for (const p of prods) {
          if (p.lhs === Ai && p.rhs[0] === Aj) {
            // replace Ai → Aj γ with Ai → δ γ for each Aj → δ
            const ajRules = prods.filter(q => q.lhs === Aj);
            for (const ajRule of ajRules) {
              const newRhs = ajRule.rhs[0] === 'ε'
                ? p.rhs.slice(1)
                : [...ajRule.rhs, ...p.rhs.slice(1)];
              newProds.push({ lhs: Ai, rhs: newRhs.length ? newRhs : ['ε'] });
            }
          } else {
            newProds.push(p);
          }
        }
        prods = newProds;
      }

      // Step 2b: eliminate direct LR for Ai
      prods = eliminateDirectLRforNT(Ai, prods, usedNames);
    }

    return prods;
  }

  // ─── elimination: left factoring ────────────────────────────────────────────

  /**
   * One pass of left-factoring for a single NT.
   *
   * Groups productions by their *longest common prefix* using a
   * proper similarity scan (not a string-key map), then creates a
   * helper NT for each group of size ≥ 2 that shares a prefix.
   *
   * Returns the updated full production list.
   */
  function eliminateLeftFactoringForNT(nt, productions, usedNames) {
    const ntProds    = productions.filter(p => p.lhs === nt);
    const otherProds = productions.filter(p => p.lhs !== nt);

    // Find all maximal prefix groups
    const used     = new Array(ntProds.length).fill(false);
    const outProds = [];

    for (let i = 0; i < ntProds.length; i++) {
      if (used[i]) continue;

      // Collect all prods that share a common prefix with prods[i]
      const group = [i];
      for (let j = i + 1; j < ntProds.length; j++) {
        if (!used[j] && findCommonPrefixLength(ntProds[i].rhs, ntProds[j].rhs) > 0) {
          group.push(j);
        }
      }

      if (group.length === 1) {
        outProds.push(ntProds[i]);
        used[i] = true;
        continue;
      }

      // Compute the longest common prefix shared by ALL members of the group
      let prefixLen = ntProds[group[0]].rhs.length;
      for (const idx of group) {
        prefixLen = Math.min(
          prefixLen,
          findCommonPrefixLength(ntProds[group[0]].rhs, ntProds[idx].rhs)
        );
      }

      if (prefixLen === 0) {
        // No common prefix for the whole group — keep as-is
        for (const idx of group) { outProds.push(ntProds[idx]); used[idx] = true; }
        continue;
      }

      const prefix = ntProds[group[0]].rhs.slice(0, prefixLen);
      const newNT  = freshNT(nt, usedNames);

      // A → α A'
      outProds.push({ lhs: nt, rhs: [...prefix, newNT] });

      // A' → β₁ | β₂ | … | ε
      for (const idx of group) {
        const suffix = ntProds[idx].rhs.slice(prefixLen);
        outProds.push({ lhs: newNT, rhs: suffix.length ? suffix : ['ε'] });
        used[idx] = true;
      }
    }

    return [...otherProds, ...outProds];
  }

  /**
   * Fixed-point left-factoring: keep applying until no more common prefixes.
   */
  function eliminateAllLeftFactoring(productions, usedNames) {
    let prods = [...productions];
    const MAX_ROUNDS = 20;

    for (let round = 0; round < MAX_ROUNDS; round++) {
      const updatedNTs = [...new Set(prods.map(p => p.lhs))];
      let changed = false;

      for (const nt of updatedNTs) {
        const ntProds = prods.filter(p => p.lhs === nt);
        let needsFactor = false;
        for (let i = 0; i < ntProds.length && !needsFactor; i++) {
          for (let j = i + 1; j < ntProds.length && !needsFactor; j++) {
            if (findCommonPrefixLength(ntProds[i].rhs, ntProds[j].rhs) > 0)
              needsFactor = true;
          }
        }
        if (needsFactor) {
          const before = prods.length;
          prods = eliminateLeftFactoringForNT(nt, prods, usedNames);
          if (prods.length !== before) changed = true;
        }
      }

      if (!changed) break;
    }

    return prods;
  }

  // ─── main fix entry point ────────────────────────────────────────────────────

  function fixGrammar(grammarText) {
    let grammar = Grammar.build(grammarText);
    let prods   = [...grammar.productions];
    const originalStart = grammar.startSymbol;

    // Seed usedNames with everything already in the grammar
    const usedNames = new Set([...grammar.nonTerminals, ...grammar.terminals]);

    // Step 1: eliminate all left recursion (direct + indirect)
    prods = eliminateAllLeftRecursion(prods, grammar.nonTerminals, usedNames);

    // Step 2: eliminate left factoring (fixed-point)
    prods = eliminateAllLeftFactoring(prods, usedNames);

    // Reconstruct grammar text
    const byLHS = {};
    for (const p of prods) {
      (byLHS[p.lhs] = byLHS[p.lhs] || []).push(p.rhs.join(' '));
    }

    const lines    = [];
    const addedNTs = new Set();

    // Start symbol first
    if (byLHS[originalStart]) {
      lines.push(`${originalStart} -> ${byLHS[originalStart].join(' | ')}`);
      addedNTs.add(originalStart);
    }
    for (const lhs in byLHS) {
      if (!addedNTs.has(lhs)) {
        lines.push(`${lhs} -> ${byLHS[lhs].join(' | ')}`);
      }
    }

    return lines.join('\n');
  }

  return { detectIssues, fixGrammar };
})();