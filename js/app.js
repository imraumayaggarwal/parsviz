/**
 * app.js - Main application controller for PARSVIZ
 * 
 * This module handles the overall application flow:
 * - User input management (grammar and test strings)
 * - Parser selection and execution
 * - Result visualization through various panels
 * - Theme management for dark/light mode switching
 * 
 * The application uses a modular architecture where each
 * component (Grammar, Parsers, UI, Visualizer) is independently
 * managed but coordinated through this central controller.
 */

(function () {
  // Global state variables that persist across invocations
  let selectedParserType = 'll1';  // tracks which parser algorithm user selected
  let mostRecentParseResult = null;  // caches the last successful parse result

  // ============================================================
  // THEME MANAGEMENT
  // ============================================================
  // These functions handle the dark/light mode toggling feature.
  // User preference is persisted in localStorage so it survives page reloads.
  
  function initializeThemeOnPageLoad() {
    // Check if user has previously set a theme preference
    const userThemePreference = localStorage.getItem('parsviz-theme');
    const themeToApply = userThemePreference ? userThemePreference : 'dark';
    
    // Apply the theme by setting data attribute on root element
    document.documentElement.setAttribute('data-theme', themeToApply);
    
    // Sync the visual icon to match current theme
    updateThemeToggleIcon(themeToApply);
  }

  function updateThemeToggleIcon(currentThemeName) {
    // Find the theme icon element in the top-right corner
    const themeIconElement = document.querySelector('.theme-icon');
    
    if (themeIconElement) {
      // Show moon icon in dark mode, sun icon in light mode
      if (currentThemeName === 'light') {
        themeIconElement.textContent = '🌙';  // moon emoji for light theme
      } else {
        themeIconElement.textContent = '☀️';  // sun emoji for dark theme
      }
    }
  }

  function handleThemeToggleClick() {
    // Get current theme from DOM attribute
    const activeTheme = document.documentElement.getAttribute('data-theme') || 'dark';
    
    // Flip the theme
    const newTheme = (activeTheme === 'dark') ? 'light' : 'dark';
    
    // Apply to document and save preference
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('parsviz-theme', newTheme);
    
    // Update icon visual
    updateThemeToggleIcon(newTheme);
  }

  // Attach theme toggle button listener
  const themeToggleButton = document.getElementById('theme-toggle');
  if (themeToggleButton) {
    themeToggleButton.addEventListener('click', handleThemeToggleClick);
  }

  // Initialize theme on page load
  initializeThemeOnPageLoad();

  // ============================================================
  // EVENT LISTENERS AND INITIALIZATION
  // ============================================================
  
  // Initialize UI module and listen for parser selection changes
  UI.init(function onParserSelected(selectedParser) {
    selectedParserType = selectedParser;
  });

  // Listen for main "Visualize" button click
  document.getElementById('run-btn').addEventListener('click', function() {
    executeParsingWorkflow();
  });

  // Also allow Ctrl+Enter to trigger parsing (common editor pattern)
  document.getElementById('grammar-input').addEventListener('keydown', function(keyEvent) {
    const isCtrlEnter = keyEvent.ctrlKey && keyEvent.key === 'Enter';
    if (isCtrlEnter) {
      executeParsingWorkflow();
      keyEvent.preventDefault();
    }
  });

  // ============================================================
  // MAIN PARSING WORKFLOW
  // ============================================================
  
  function executeParsingWorkflow() {
    // Clear any previous error messages from UI
    UI.clearError();

    // Step 1: Get user input from DOM
    const grammarRawText = document.getElementById('grammar-input').value;
    const inputStringToTest = document.getElementById('input-string').value.trim();

    // Step 2: Parse and validate grammar rules
    let parsedGrammarObject;
    try {
      parsedGrammarObject = Grammar.build(grammarRawText);
    } catch (grammarParsingError) {
      UI.showError(grammarParsingError.message);
      return;  // Stop workflow on grammar error
    }

    // Step 3: Execute the selected parsing algorithm
    let parsingResult;
    try {
      switch (selectedParserType) {
        case 'll1':
          parsingResult = LL1.run(parsedGrammarObject, inputStringToTest);
          break;
        case 'lr0':
          parsingResult = LR0.run(parsedGrammarObject, inputStringToTest);
          break;
        case 'slr1':
          parsingResult = SLR1.run(parsedGrammarObject, inputStringToTest);
          break;
        case 'lalr1':
          parsingResult = LALR1.run(parsedGrammarObject, inputStringToTest);
          break;
        default:
          // Default to LL(1) if somehow invalid parser type reaches here
          parsingResult = LL1.run(parsedGrammarObject, inputStringToTest);
      }
    } catch (parserExecutionError) {
      const errorMessage = 'Parser error: ' + parserExecutionError.message;
      UI.showError(errorMessage);
      console.error(parserExecutionError);
      return;  // Stop workflow on parser error
    }

    // Step 4: Cache the result for potential future use
    mostRecentParseResult = parsingResult;

    // Step 5: Update all visualization panels with results
    // Each panel renders independently based on the result data
    Visualizer.renderFirstFollow(parsedGrammarObject, 'ff-output');
    Visualizer.renderParsingTable(parsedGrammarObject, parsingResult, 'table-output');
    Visualizer.renderDFA(parsingResult, 'dfa-output');
    Visualizer.renderParseTree(parsedGrammarObject, parsingResult, 'tree-output');
    Visualizer.renderStepTrace(parsingResult.steps, 'steps-output');

    // Step 6: Display any conflicts detected and reset step navigation
    UI.showConflicts(parsingResult.conflicts, selectedParserType);
    UI.resetSteps(parsingResult.steps);
  }

})();
