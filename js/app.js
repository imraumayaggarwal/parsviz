/**
 * app.js  (fixed)
 *
 * Fixes:
 *  1. conversionState.pendingAccept flag is wrapped in try/finally so it
 *     always resets to false, even when Grammar.build or a parser throws.
 *     Previously an exception left pendingAccept=true permanently, silently
 *     skipping all future detection.
 *  2. showConversionModal now calls GrammarFixer.fixGrammar inside its own
 *     try/catch and shows a clear error if conversion itself fails.
 *  3. Minor: UI.showConflicts → passed correct parser type string.
 */

(function () {
  let selectedParserType    = 'll1';
  let mostRecentParseResult = null;

  // ── theme ───────────────────────────────────────────────────────────────────
  function initializeThemeOnPageLoad() {
    const pref  = localStorage.getItem('parsviz-theme') || 'dark';
    document.documentElement.setAttribute('data-theme', pref);
    updateThemeToggleIcon(pref);
  }

  function updateThemeToggleIcon(theme) {
    const icon = document.querySelector('.theme-icon');
    if (icon) icon.textContent = theme === 'light' ? '🌙' : '☀️';
  }

  function handleThemeToggleClick() {
    const cur  = document.documentElement.getAttribute('data-theme') || 'dark';
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('parsviz-theme', next);
    updateThemeToggleIcon(next);
  }

  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) themeBtn.addEventListener('click', handleThemeToggleClick);
  initializeThemeOnPageLoad();

  // ── modal ───────────────────────────────────────────────────────────────────
  let conversionState = {
    originalGrammarText:  '',
    convertedGrammarText: '',
    pendingAccept:        false
  };

  function showConversionModal(issues, originalGrammar) {
    const modalEl       = document.getElementById('conversion-modal');
    const messageDiv    = document.getElementById('modal-message');
    const originalDiv   = document.getElementById('modal-original-grammar');
    const convertedDiv  = document.getElementById('modal-converted-grammar');

    let msg = '<div class="modal-message-warning">';

    if (issues.leftRecursion.detected) {
      const aff = issues.leftRecursion.affected.join(', ');
      msg +=
        `<strong>Left Recursion Detected:</strong> Non-terminals [${aff}] have ` +
        `direct or indirect left recursion.<br><br>` +
        `LL(1) parsers cannot handle left recursion. The grammar has been ` +
        `converted to use right recursion with ε-productions.`;
    }

    if (issues.leftFactoring.detected && issues.leftFactoring.affectedNonTerminals.length > 0) {
      if (issues.leftRecursion.detected) msg += '<br><br>';
      const aff = issues.leftFactoring.affectedNonTerminals.join(', ');
      msg +=
        `<strong>Left Factoring Required:</strong> Non-terminals [${aff}] share ` +
        `common prefixes.<br><br>` +
        `Common prefixes have been factored out to eliminate LL(1) conflicts.`;
    }

    msg += '</div>';
    messageDiv.innerHTML = msg;
    originalDiv.textContent = originalGrammar;

    // Attempt conversion and show result (or error)
    try {
      const converted = GrammarFixer.fixGrammar(originalGrammar);
      convertedDiv.textContent = converted;
      conversionState.originalGrammarText  = originalGrammar;
      conversionState.convertedGrammarText = converted;
    } catch (e) {
      convertedDiv.textContent = 'Conversion error: ' + e.message;
      conversionState.convertedGrammarText = '';
    }

    modalEl.classList.remove('hidden');
  }

  function closeConversionModal() {
    document.getElementById('conversion-modal').classList.add('hidden');
  }

  document.getElementById('modal-close-btn').addEventListener('click', closeConversionModal);
  document.getElementById('modal-cancel-btn').addEventListener('click', closeConversionModal);

  document.getElementById('modal-apply-btn').addEventListener('click', function () {
    if (!conversionState.convertedGrammarText) return; // conversion failed

    document.getElementById('grammar-input').value = conversionState.convertedGrammarText;
    closeConversionModal();

    // Use try/finally so pendingAccept is ALWAYS reset
    conversionState.pendingAccept = true;
    try {
      executeParsingWorkflow();
    } finally {
      conversionState.pendingAccept = false;
    }
  });

  // ── init ────────────────────────────────────────────────────────────────────
  UI.init(function (parser) { selectedParserType = parser; });

  document.getElementById('run-btn').addEventListener('click', function () {
    executeParsingWorkflow();
  });

  document.getElementById('grammar-input').addEventListener('keydown', function (e) {
    if (e.ctrlKey && e.key === 'Enter') { executeParsingWorkflow(); e.preventDefault(); }
  });

  // ── main workflow ────────────────────────────────────────────────────────────
  function executeParsingWorkflow() {
    UI.clearError();

    const grammarText   = document.getElementById('grammar-input').value;
    const inputString   = document.getElementById('input-string').value.trim();

    // Detection pass (skip if we just applied a conversion)
    if (!conversionState.pendingAccept) {
      let parsed = null;
      try { parsed = Grammar.build(grammarText); } catch (_) { /* will re-throw below */ }

      if (parsed && selectedParserType === 'll1') {
        const detection = GrammarFixer.detectIssues(parsed);
        if (detection.hasIssues) {
          showConversionModal(detection.issues, grammarText);
          return;
        }
      }
    }

    // Parse grammar
    let grammar;
    try {
      grammar = Grammar.build(grammarText);
    } catch (e) {
      UI.showError(e.message);
      return;
    }

    // Run parser
    let result;
    try {
      switch (selectedParserType) {
        case 'll1':   result = LL1.run(grammar, inputString);   break;
        case 'lr0':   result = LR0.run(grammar, inputString);   break;
        case 'slr1':  result = SLR1.run(grammar, inputString);  break;
        case 'lalr1': result = LALR1.run(grammar, inputString); break;
        default:      result = LL1.run(grammar, inputString);
      }
    } catch (e) {
      UI.showError('Parser error: ' + e.message);
      console.error(e);
      return;
    }

    mostRecentParseResult = result;

    Visualizer.renderFirstFollow(grammar,  'ff-output');
    Visualizer.renderParsingTable(grammar, result, 'table-output');
    Visualizer.renderDFA(result,           'dfa-output');
    Visualizer.renderParseTree(grammar,    result, 'tree-output');
    Visualizer.renderStepTrace(result.steps, 'steps-output');

    UI.showConflicts(result.conflicts, selectedParserType);
    UI.resetSteps(result.steps);
  }
})();