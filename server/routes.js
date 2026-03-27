/**
 * routes.js
 * REST API for saving and retrieving named grammars (in-memory store).
 * In production you'd replace this with a real DB.
 */

const express = require('express');
const router  = express.Router();

// In-memory grammar store: { name -> { grammar, inputString, createdAt } }
const store = {};

// GET /api/grammars — list all saved grammars
router.get('/grammars', (req, res) => {
  const list = Object.entries(store).map(([name, data]) => ({
    name,
    createdAt: data.createdAt,
    preview: data.grammar.slice(0, 60),
  }));
  res.json(list);
});

// GET /api/grammars/:name — load a grammar
router.get('/grammars/:name', (req, res) => {
  const item = store[req.params.name];
  if (!item) return res.status(404).json({ error: 'Not found' });
  res.json(item);
});

// POST /api/grammars — save a grammar
router.post('/grammars', (req, res) => {
  const { name, grammar, inputString } = req.body;
  if (!name || !grammar) return res.status(400).json({ error: 'name and grammar are required' });
  store[name] = { grammar, inputString: inputString || '', createdAt: new Date().toISOString() };
  res.status(201).json({ message: 'Saved', name });
});

// DELETE /api/grammars/:name — delete a grammar
router.delete('/grammars/:name', (req, res) => {
  if (!store[req.params.name]) return res.status(404).json({ error: 'Not found' });
  delete store[req.params.name];
  res.json({ message: 'Deleted' });
});

module.exports = router;
