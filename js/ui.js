/**
 * ui.js - User Interface Interaction Handler
 * 
 * Manages all interactive elements on the page:
 * - Tab navigation (FIRST/FOLLOW, Parse Table, DFA, etc.)
 * - Parser algorithm selection buttons
 * - Step-by-step trace navigation
 * - Error message display
 * - Conflict detection banner
 * - Pre-loaded grammar examples for quick testing
 * 
 * This module acts as a bridge between DOM elements and the main
 * application logic, translating user actions into callbacks.
 */

const UI = (() => {

  // Track current position in parsing step-trace
  let currentStepIndex = 0;
  let totalStepsAvailable = 0;

  /**
   * Initialize tab switching functionality.
   * When user clicks a tab, hide all panels and show the selected one.
   */
  function initializeTabSwitching() {
    const allTabButtons = document.querySelectorAll('.tab');
    
    allTabButtons.forEach(tabButton => {
      tabButton.addEventListener('click', function() {
        // Remove active state from all tabs and panels
        document.querySelectorAll('.tab').forEach(tab => {
          tab.classList.remove('active');
        });
        document.querySelectorAll('.tab-panel').forEach(panel => {
          panel.classList.remove('active');
        });
        
        // Activate clicked tab
        tabButton.classList.add('active');
        
        // Show corresponding panel
        const targetPanelId = 'tab-' + tabButton.dataset.tab;
        const targetPanel = document.getElementById(targetPanelId);
        if (targetPanel) {
          targetPanel.classList.add('active');
        }
      });
    });
  }

  /**
   * Initialize parser algorithm selector buttons.
   * When user clicks a parser type, notify the application controller.
   */
  function initializeParserSelection(onParserSelectionChange) {
    const parserButtons = document.querySelectorAll('.parser-btn');
    
    parserButtons.forEach(btn => {
      btn.addEventListener('click', function() {
        // Update UI to reflect selection
        parserButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        // Notify application of parser change
        const selectedParserType = btn.dataset.parser;
        onParserSelectionChange(selectedParserType);
      });
    });
  }

  /**
   * Get the currently selected parser type from UI state.
   */
  function getSelectedParser() {
    const activeParserButton = document.querySelector('.parser-btn.active');
    return activeParserButton ? activeParserButton.dataset.parser : 'll1';
  }

  /**
   * Initialize step navigation buttons (first, prev, next, last).
   * These let users browse through the step-by-step execution trace.
   */
  function initializeStepNavigationControls() {
    const firstStepBtn = document.getElementById('step-first');
    const prevStepBtn = document.getElementById('step-prev');
    const nextStepBtn = document.getElementById('step-next');
    const lastStepBtn = document.getElementById('step-last');

    if (firstStepBtn) {
      firstStepBtn.addEventListener('click', () => goToStep(0));
    }
    if (prevStepBtn) {
      prevStepBtn.addEventListener('click', () => goToStep(currentStepIndex - 1));
    }
    if (nextStepBtn) {
      nextStepBtn.addEventListener('click', () => goToStep(currentStepIndex + 1));
    }
    if (lastStepBtn) {
      lastStepBtn.addEventListener('click', () => goToStep(totalStepsAvailable - 1));
    }
  }

  /**
   * Move to a specific step in the trace and update display.
   * Clamps index to valid range and updates visualizer highlight.
   */
  function goToStep(targetStepIndex) {
    // Don't do anything if no steps available
    if (totalStepsAvailable === 0) return;
    
    // Clamp index to valid range [0, totalStepsAvailable - 1]
    currentStepIndex = Math.max(0, Math.min(targetStepIndex, totalStepsAvailable - 1));
    
    // Update step counter display
    const stepCounterElement = document.getElementById('step-counter');
    if (stepCounterElement) {
      stepCounterElement.textContent = `Step ${currentStepIndex + 1} / ${totalStepsAvailable}`;
    }
    
    // Ask visualizer to highlight the current step
    if (Visualizer && Visualizer.highlightStep) {
      Visualizer.highlightStep(currentStepIndex);
    }
  }

  /**
   * Reset step tracker after new parse execution.
   * Called when parsing is run to show step 1 of the new trace.
   */
  function resetStepTracker(newStepsArray) {
    totalStepsAvailable = newStepsArray ? newStepsArray.length : 0;
    currentStepIndex = 0;
    
    // Update step counter display
    const stepCounterElement = document.getElementById('step-counter');
    if (stepCounterElement) {
      const displayText = totalStepsAvailable > 0 
        ? `Step 1 / ${totalStepsAvailable}` 
        : '—';
      stepCounterElement.textContent = displayText;
    }
    
    // Highlight first step if available
    if (totalStepsAvailable > 0 && Visualizer && Visualizer.highlightStep) {
      Visualizer.highlightStep(0);
    }
  }

  /**
   * Display user-facing error message in the error div.
   */
  function showErrorMessage(errorMessage) {
    const errorElement = document.getElementById('grammar-error');
    if (errorElement) {
      errorElement.textContent = errorMessage;
      errorElement.classList.remove('hidden');
    }
  }

  /**
   * Clear any displayed error message.
   */
  function clearErrorMessage() {
    const errorElement = document.getElementById('grammar-error');
    if (errorElement) {
      errorElement.classList.add('hidden');
    }
  }

  /**
   * Show conflict detection banner if conflicts exist.
   * Displays first few conflicts as quick reference.
   */
  function displayConflictWarning(conflictArray, parserTypeName) {
    const conflictBannerElement = document.getElementById('conflict-banner');
    
    if (!conflictBannerElement) return;
    
    // Hide banner if no conflicts
    if (!conflictArray || conflictArray.length === 0) {
      conflictBannerElement.classList.add('hidden');
      return;
    }
    
    // Show banner with conflict details
    conflictBannerElement.classList.remove('hidden');
    
    // Build conflict summary text
    const numConflicts = conflictArray.length;
    const parserTypeUpper = parserTypeName.toUpperCase();
    
    // Extract first few conflicts for display
    const firstFewConflicts = conflictArray.slice(0, 3);
    const conflictDescriptions = firstFewConflicts.map(conflictItem => {
      if (conflictItem.state !== undefined) {
        // LR parser conflict (state-based)
        return `State ${conflictItem.state} on "${conflictItem.symbol}"`;
      } else {
        // LL parser conflict (non-terminal-based)
        return `${conflictItem.nt} on "${conflictItem.terminal}"`;
      }
    }).join(' · ');
    
    const ellipsis = numConflicts > 3 ? ' · …' : '';
    const fullMessage = `⚠ ${numConflicts} conflict(s) detected in ${parserTypeUpper} table. ${conflictDescriptions}${ellipsis}`;
    
    conflictBannerElement.innerHTML = fullMessage;
  }

  /**
   * Pre-defined examples for quick testing and demonstration.
   * Users can click example buttons to load these grammars.
   */
  const PREDEFINED_EXAMPLES = {
    arithmetic: {
      name: 'Basic Arithmetic (LL(1))',
      grammar: `E -> T E'\nE' -> + T E' | ε\nT -> F T'\nT' -> * F T' | ε\nF -> ( E ) | id`,
      input: 'id + id * id'
    },
    arithmetic_slr: {
      name: 'Basic Arithmetic (LR)',
      grammar: `E -> E + T | T\nT -> T * F | F\nF -> ( E ) | id`,
      input: 'id + id * id'
    },
    simple: {
      name: 'Simple Grammar',
      grammar: `S -> A B\nA -> a\nB -> b`,
      input: 'a b'
    },
    dangling: {
      name: 'Dangling Else',
      grammar: `S -> i E t S S'\nS' -> e S | ε\nE -> b`,
      input: 'i b t i b t a e a'
    }
  };

  /**
   * Initialize example grammar buttons.
   * Clicking an example loads its grammar and test input.
   */
  function initializeExampleButtons() {
    const exampleButtons = document.querySelectorAll('.example-btn');
    
    exampleButtons.forEach(btn => {
      btn.addEventListener('click', function() {
        const exampleKey = btn.dataset.example;
        const exampleData = PREDEFINED_EXAMPLES[exampleKey];
        
        if (!exampleData) {
          console.warn(`Example "${exampleKey}" not found`);
          return;
        }
        
        // Load example into input fields
        const grammarInputField = document.getElementById('grammar-input');
        const inputStringField = document.getElementById('input-string');
        
        if (grammarInputField) {
          grammarInputField.value = exampleData.grammar;
        }
        if (inputStringField) {
          inputStringField.value = exampleData.input;
        }
      });
    });
  }

  /**
   * Main initialization function called once on page load.
   * Sets up all event listeners and initial UI state.
   */
  function initializeUI(onParserSelectionCallback) {
    initializeTabSwitching();
    initializeParserSelection(onParserSelectionCallback);
    initializeStepNavigationControls();
    initializeExampleButtons();
  }

  // ──── API ────
  // Export public methods that other modules can call
  return {
    init: initializeUI,
    getSelectedParser: getSelectedParser,
    resetSteps: resetStepTracker,
    showError: showErrorMessage,
    clearError: clearErrorMessage,
    showConflicts: displayConflictWarning
  };
})();
