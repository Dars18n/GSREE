const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const pool = require('../db/database');
const { runAnalysis } = require('../engine');

// POST /api/analyze - Run a new structural analysis
router.post('/analyze', async (req, res) => {
  try {
    const {
      building_name, building_type = 'residential', age_years = 0, floors = 1, location = '',
      material_type = 'concrete', dead_load = 5.0, live_load = 2.0,
      seismic_zone = 'II', wind_speed = 0,
      climate_zone = 'temperate', avg_temperature = 25, avg_humidity = 50,
      annual_rainfall = 800, freeze_thaw_cycles = 0,
      initial_crack_length = 0.5, prediction_years = 50
    } = req.body;

    // Validate required fields
    if (!building_name) {
      return res.status(400).json({ error: 'Building name is required' });
    }

    // Create or find building
    const buildingId = uuidv4();
    await pool.execute(
      'INSERT INTO buildings (id, name, building_type, age_years, floors, location) VALUES (?, ?, ?, ?, ?, ?)',
      [buildingId, building_name, building_type, parseInt(age_years), parseInt(floors), location]
    );

    // Run AI analysis
    const results = runAnalysis({
      material_type, building_type,
      age_years: parseInt(age_years),
      floors: parseInt(floors),
      dead_load: parseFloat(dead_load),
      live_load: parseFloat(live_load),
      seismic_zone, wind_speed: parseFloat(wind_speed),
      climate_zone,
      avg_temperature: parseFloat(avg_temperature),
      avg_humidity: parseFloat(avg_humidity),
      annual_rainfall: parseFloat(annual_rainfall),
      freeze_thaw_cycles: parseInt(freeze_thaw_cycles),
      initial_crack_length: parseFloat(initial_crack_length),
      prediction_years: parseInt(prediction_years)
    });

    // Save analysis to database
    const analysisId = uuidv4();
    await pool.execute(
      `INSERT INTO analyses (
        id, building_id, material_type, dead_load, live_load, seismic_zone, wind_speed,
        climate_zone, avg_temperature, avg_humidity, annual_rainfall, freeze_thaw_cycles,
        initial_crack_length, prediction_years, risk_score, risk_level,
        crack_growth_data, collapse_probability_data, reinforcement_data, weather_impact_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        analysisId, buildingId, material_type,
        parseFloat(dead_load), parseFloat(live_load),
        seismic_zone, parseFloat(wind_speed),
        climate_zone, parseFloat(avg_temperature), parseFloat(avg_humidity),
        parseFloat(annual_rainfall), parseInt(freeze_thaw_cycles),
        parseFloat(initial_crack_length), parseInt(prediction_years),
        results.summary.riskScore, results.summary.riskLevel,
        JSON.stringify(results.crackGrowth),
        JSON.stringify(results.collapseProbability),
        JSON.stringify(results.reinforcements),
        JSON.stringify(results.weatherImpact)
      ]
    );

    // Save reinforcement suggestions
    for (const suggestion of results.reinforcements) {
      await pool.execute(
        `INSERT INTO reinforcement_suggestions 
         (analysis_id, method, description, urgency, estimated_cost, effectiveness_rating, priority_rank)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [analysisId, suggestion.method, suggestion.description, suggestion.urgency,
         suggestion.estimatedCost, suggestion.effectivenessRating, suggestion.priorityRank]
      );
    }

    res.json({
      success: true,
      analysisId,
      buildingId,
      results
    });

  } catch (error) {
    console.error('Analysis error:', error);
    res.status(500).json({ error: 'Analysis failed: ' + error.message });
  }
});

// GET /api/analyses - List all analyses
router.get('/analyses', async (req, res) => {
  try {
    const [rows] = await pool.execute(`
      SELECT a.id, a.risk_score, a.risk_level, a.material_type, a.prediction_years,
             a.created_at, b.name as building_name, b.building_type, b.age_years, b.floors, b.location
      FROM analyses a
      JOIN buildings b ON a.building_id = b.id
      ORDER BY a.created_at DESC
    `);
    res.json({ success: true, analyses: rows });
  } catch (error) {
    console.error('Fetch analyses error:', error);
    res.status(500).json({ error: 'Failed to fetch analyses' });
  }
});

// GET /api/analysis/:id - Get specific analysis
router.get('/analysis/:id', async (req, res) => {
  try {
    const [rows] = await pool.execute(`
      SELECT a.*, b.name as building_name, b.building_type, b.age_years, b.floors, b.location
      FROM analyses a
      JOIN buildings b ON a.building_id = b.id
      WHERE a.id = ?
    `, [req.params.id]);

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Analysis not found' });
    }

    const analysis = rows[0];
    
    // Parse JSON fields
    analysis.crack_growth_data = JSON.parse(analysis.crack_growth_data || '{}');
    analysis.collapse_probability_data = JSON.parse(analysis.collapse_probability_data || '{}');
    analysis.reinforcement_data = JSON.parse(analysis.reinforcement_data || '[]');
    analysis.weather_impact_data = JSON.parse(analysis.weather_impact_data || '{}');

    res.json({ success: true, analysis });
  } catch (error) {
    console.error('Fetch analysis error:', error);
    res.status(500).json({ error: 'Failed to fetch analysis' });
  }
});

// DELETE /api/analysis/:id - Delete an analysis
router.delete('/analysis/:id', async (req, res) => {
  try {
    const [result] = await pool.execute('DELETE FROM analyses WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Analysis not found' });
    }
    res.json({ success: true, message: 'Analysis deleted' });
  } catch (error) {
    console.error('Delete analysis error:', error);
    res.status(500).json({ error: 'Failed to delete analysis' });
  }
});

module.exports = router;
