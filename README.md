# PARSVIZ - Parse Grammar Visualizer

A web-based tool to understand parsing algorithms and grammar analysis. Built for students and educators who want to actually *see* how parsers work instead of just reading about them.

## What's This About?

If you've ever wondered "how does a parser actually work?" or sat through a compiler course thinking "this would make way more sense with a visualization," this is for you.

PARSVIZ lets you:
- Define your own grammar rules (LL(1), LR(0), SLR(1), LALR(1))
- Watch the parser execute step-by-step on your test input
- See the FIRST/FOLLOW sets being computed
- Visualize the DFA (Deterministic Finite Automaton) state machine
- Check parsing tables for conflicts
- Toggle between dark and light themes (because parsing at 2 AM is real)

## Getting Started

### Prerequisites
- Node.js (any recent version)
- npm

### Installation & Running

```bash
# Clone or download the project
cd parsviz

# Install dependencies
npm install

# Start the development server
npm start
```

The app opens at `http://localhost:3000`

## How To Use It

1. **Enter Your Grammar** - Type grammar rules in the input area:
   ```
   E -> E + T | T
   T -> T * F | F
   F -> ( E ) | id
   ```

2. **Pick a Parser** - Select LL(1), LR(0), SLR(1), or LALR(1)

3. **Enter Test Input** - Type some tokens to parse:
   ```
   id + id * id
   ```

4. **Hit "Visualize"** - Or press Ctrl+Enter

5. **Explore the Tabs**:
   - **FIRST/FOLLOW**: See what terminals can start/follow each non-terminal
   - **Parse Table**: The actual decision table the parser uses
   - **DFA**: Interactive state diagram (drag nodes around!)
   - **Step Trace**: Watch each parsing step unfold
   - **Parse Tree**: (Coming soon)

## Example Grammars

Click the example buttons to auto-load some classic grammars:
- **Basic Arithmetic** - Simple expression grammar
- **Simple Grammar** - Minimal example to learn the concepts
- **Dangling Else** - The classic grammar ambiguity problem

## Features

### Dark / Light Mode
Toggle with the moon/sun icon in the top-right. Your preference is saved.

### Interactive DFA Visualization
- Drag state nodes around to rearrange the diagram
- Nodes snap back when you release them (with animation)
- Self-loops are clearly visible as bezier curves
- Color-coded states make it easier to follow transitions
- Labels show which symbols trigger transitions

### Step-by-Step Execution
Navigate through each parsing step with the control buttons. Great for understanding exactly what the parser is doing.

### Conflict Detection
If your grammar has conflicts (multiple valid actions for same state/symbol), PARSVIZ shows you where and what's conflicting. Handy for debugging grammar design.

## Technical Details

### Frontend
- **HTML5/CSS3** for layout and styling
- **Vanilla JavaScript** for core logic (no frameworks to get in the way)
- **D3.js v7** for interactive visualization

### Parsing Algorithms Implemented
- **LL(1)**: Predictive top-down parsing
- **LR(0)**: Classic shift-reduce parsing
- **SLR(1)**: LR(0) with lookahead optimization
- **LALR(1)**: Yet more optimized (fewer states than SLR)

### Architecture
```
index.html          → Main page structure
├── css/
│   ├── style.css   → Layout and components
│   └── theme.css   → Dark/light theme variables
├── js/
│   ├── app.js      → Main controller
│   ├── grammar.js  → Grammar parsing + FIRST/FOLLOW computation
│   ├── ui.js       → UI interactions (tabs, buttons, etc.)
│   ├── visualizer.js → Rendering all panels
│   └── parsers/
│       ├── ll1.js  → LL(1) parser implementation
│       ├── lr0.js  → LR(0) parser
│       ├── slr1.js → SLR(1) parser
│       └── lalr1.js → LALR(1) parser
└── server/
    ├── server.js   → Express backend
    └── routes.js   → API endpoints
```

## File Format

Grammar syntax is straightforward:
```
NonTerminal -> production1 | production2
NonTerminal -> another_production
```

- Non-terminals must start with uppercase letters
- Terminals are lowercase or symbols
- Use `ε` (or just `epsilon`) for epsilon productions
- One rule per line
- Separate alternatives with `|`

## Browser Support

Works on any modern browser:
- Chrome/Chromium
- Firefox
- Safari
- Edge

(If it doesn't work, you probably have JavaScript disabled - check your settings!)

## Project Status

### Done
- ✅ Grammar input and parsing
- ✅ FIRST/FOLLOW computation
- ✅ LL(1) parser with table display
- ✅ LR(0) parser with DFA
- ✅ SLR(1) parser
- ✅ LALR(1) parser
- ✅ DFA visualization with interactive nodes
- ✅ Dark/light theme system
- ✅ Step-by-step tracing
- ✅ Conflict detection

### Coming Soon
- 🚧 Parse tree visualization
- 🚧 Grammar examples library
- 🚧 Export diagrams as images
- 🚧 More detailed error messages

## Known Quirks

- Self-loops on DFA states only show if there's a transition from a state to itself. (Makes sense, right?)
- Very large grammars (50+ rules) might create DFA diagrams that are hard to visualize. Dragging helps!
- LALR(1) computation can take a moment on complex grammars - this is normal.

## Troubleshooting

**"No rule for X on Y" error**
- Your grammar probably doesn't cover that input. Check you're using the right grammar and input.

**DFA not showing**
- LL(1) parsers don't use a DFA - it's a top-down algorithm. Try an LR parser instead.

**Conflicts detected**
- Your grammar has ambiguity. The parser can't decide which rule to apply in some situation. This is actually useful feedback for understanding grammar design!

**Nothing happens when I click Visualize**
- Check the error box below the grammar input - it'll tell you what's wrong.

## Educational Use

This is built as a teaching tool. Use it in your compiler course, share it with classmates, fork it, modify it. If you improve it, let me know!

## License

MIT - do whatever you want with it.

## Author's Note

Built because watching students struggle with parsing concepts in lectures is painful. A good visualization beats a thousand explanations. Hope this helps you understand parsing better!

Questions? Ideas? Found a bug? The code is here - feel free to explore and improve it.

---

**Version**: 1.0  
**Last Updated**: 2026  
**Status**: Stable for educational use
