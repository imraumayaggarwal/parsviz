/**
 * server.js
 * Lightweight Express server. Serves the frontend and exposes a REST API
 * for saving/loading named grammars.
 */

const express = require('express');
const cors    = require('cors');
const path    = require('path');
const routes  = require('./routes');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Serve frontend static files from parent directory
app.use(express.static(path.join(__dirname, '..')));

// API routes
app.use('/api', routes);

// Fallback: serve index.html for any unknown route
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n  PARSVIZ running at http://localhost:${PORT}\n`);
});
