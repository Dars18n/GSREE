const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const analysisRoutes = require('./routes/analysis');
const reportRoutes = require('./routes/report');
const chatRoutes = require('./routes/chat');
const { loadMLModels } = require('./engine');


const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static frontend files
app.use(express.static(path.join(__dirname, 'public')));

// API Routes
app.use('/api', analysisRoutes);
app.use('/api', reportRoutes);
app.use('/api', chatRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', engine: 'GSREE v1.0.0', timestamp: new Date().toISOString() });
});

// Catch-all: serve index.html for SPA
app.get('/{*path}', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start server
app.listen(PORT, async () => {
  console.log(`
  ╔══════════════════════════════════════════════════╗
  ║                                                  ║
  ║   🏗️  GSREE - Structural Risk Evolution Engine   ║
  ║   🧠 ML-Powered: LSTM + Random Forest           ║
  ║                                                  ║
  ║   Server running at: http://localhost:${PORT}       ║
  ║   API endpoint:      http://localhost:${PORT}/api   ║
  ║                                                  ║
  ╚══════════════════════════════════════════════════╝
  `);

  // Load trained ML models (non-blocking)
  await loadMLModels();
});

module.exports = app;
