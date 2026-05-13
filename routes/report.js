const express = require('express');
const router = express.Router();
const PDFDocument = require('pdfkit');
const pool = require('../db/database');

// GET /api/report/:id - Generate PDF report
router.get('/report/:id', async (req, res) => {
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
    const crackData = JSON.parse(analysis.crack_growth_data || '{}');
    const collapseData = JSON.parse(analysis.collapse_probability_data || '{}');
    const reinforcementData = JSON.parse(analysis.reinforcement_data || '[]');
    const weatherData = JSON.parse(analysis.weather_impact_data || '{}');

    // Create PDF
    const doc = new PDFDocument({ margin: 50, size: 'A4' });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=GSREE_Report_${req.params.id.slice(0, 8)}.pdf`);
    doc.pipe(res);

    // === HEADER ===
    doc.fontSize(22).fillColor('#0a0e27')
       .text('GENERATIVE STRUCTURAL RISK', { align: 'center' });
    doc.fontSize(22).fillColor('#00d4ff')
       .text('EVOLUTION ENGINE', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(10).fillColor('#666')
       .text(`Report ID: ${req.params.id}`, { align: 'center' });
    doc.text(`Generated: ${new Date().toLocaleString()}`, { align: 'center' });
    doc.moveDown(1);

    // Divider
    doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke('#00d4ff');
    doc.moveDown(1);

    // === BUILDING INFO ===
    doc.fontSize(16).fillColor('#0a0e27').text('Building Information');
    doc.moveDown(0.5);
    doc.fontSize(11).fillColor('#333');
    doc.text(`Name: ${analysis.building_name}`);
    doc.text(`Type: ${analysis.building_type.charAt(0).toUpperCase() + analysis.building_type.slice(1)}`);
    doc.text(`Age: ${analysis.age_years} years`);
    doc.text(`Floors: ${analysis.floors}`);
    doc.text(`Location: ${analysis.location || 'N/A'}`);
    doc.text(`Material: ${analysis.material_type.charAt(0).toUpperCase() + analysis.material_type.slice(1)}`);
    doc.moveDown(1);

    // === RISK SUMMARY ===
    doc.fontSize(16).fillColor('#0a0e27').text('Risk Assessment Summary');
    doc.moveDown(0.5);
    
    const riskColor = analysis.risk_level === 'critical' ? '#ff0000' :
                      analysis.risk_level === 'high' ? '#ff6b35' :
                      analysis.risk_level === 'moderate' ? '#ffa500' : '#00c853';
    
    doc.fontSize(14).fillColor(riskColor)
       .text(`Overall Risk Score: ${analysis.risk_score}/100 (${analysis.risk_level.toUpperCase()})`);
    doc.moveDown(0.5);

    doc.fontSize(11).fillColor('#333');
    if (collapseData.characteristicLife) {
      doc.text(`Characteristic Life: ${collapseData.characteristicLife} years`);
    }
    if (crackData.finalCrack) {
      doc.text(`Predicted Crack Length (${analysis.prediction_years}yr): ${crackData.finalCrack} mm`);
    }
    if (crackData.criticalYear) {
      doc.text(`Critical Year: ${crackData.criticalYear}`);
    }
    if (collapseData.probabilityCurve) {
      doc.text(`Current Collapse Probability: ${collapseData.probabilityCurve[0].percentProbability}%`);
    }
    doc.moveDown(1);

    // === LOAD DATA ===
    doc.fontSize(16).fillColor('#0a0e27').text('Load & Environmental Data');
    doc.moveDown(0.5);
    doc.fontSize(11).fillColor('#333');
    doc.text(`Dead Load: ${analysis.dead_load} kN/m²`);
    doc.text(`Live Load: ${analysis.live_load} kN/m²`);
    doc.text(`Seismic Zone: ${analysis.seismic_zone}`);
    doc.text(`Wind Speed: ${analysis.wind_speed} km/h`);
    doc.text(`Climate Zone: ${analysis.climate_zone}`);
    doc.text(`Avg Temperature: ${analysis.avg_temperature}°C`);
    doc.text(`Avg Humidity: ${analysis.avg_humidity}%`);
    doc.text(`Annual Rainfall: ${analysis.annual_rainfall} mm`);
    doc.moveDown(1);

    // === WEATHER IMPACT ===
    if (weatherData.impactScores) {
      doc.addPage();
      doc.fontSize(16).fillColor('#0a0e27').text('Weather Impact Analysis');
      doc.moveDown(0.5);
      doc.fontSize(11).fillColor('#333');
      doc.text(`Overall Weather Severity: ${weatherData.severity?.toUpperCase()}`);
      doc.text(`Moisture Impact: ${weatherData.impactScores.moisture}/100`);
      doc.text(`Temperature Impact: ${weatherData.impactScores.temperature}/100`);
      doc.text(`Freeze-Thaw Impact: ${weatherData.impactScores.freezeThaw}/100`);
      doc.text(`UV Radiation Impact: ${weatherData.impactScores.uvRadiation}/100`);
      doc.text(`Corrosion Rate: ${weatherData.corrosionRate} mm/year`);
      doc.moveDown(1);
    }

    // === CRACK GROWTH DATA TABLE ===
    if (crackData.timeline && crackData.timeline.length > 0) {
      doc.fontSize(16).fillColor('#0a0e27').text('Crack Growth Timeline (Key Years)');
      doc.moveDown(0.5);
      doc.fontSize(9).fillColor('#333');
      
      // Show every 5 years
      const keyYears = crackData.timeline.filter((_, i) => i % 5 === 0 || i === crackData.timeline.length - 1);
      
      // Table header
      doc.font('Helvetica-Bold');
      doc.text('Year    | Crack (mm)  | Growth Rate (mm/yr) | Stress Intensity | Status', { continued: false });
      doc.font('Helvetica');
      doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke('#ccc');
      
      for (const point of keyYears) {
        const status = point.isCritical ? 'CRITICAL' : 'Normal';
        doc.text(
          `${point.year}    | ${point.crackLength.toFixed(3).padEnd(11)} | ${point.growthRate.toFixed(4).padEnd(19)} | ${point.stressIntensity.toFixed(3).padEnd(16)} | ${status}`
        );
      }
      doc.moveDown(1);
    }

    // === REINFORCEMENT SUGGESTIONS ===
    if (reinforcementData.length > 0) {
      doc.addPage();
      doc.fontSize(16).fillColor('#0a0e27').text('Reinforcement Recommendations');
      doc.moveDown(0.5);
      
      for (const suggestion of reinforcementData.slice(0, 6)) {
        const urgencyColor = suggestion.urgency === 'critical' ? '#ff0000' :
                            suggestion.urgency === 'high' ? '#ff6b35' :
                            suggestion.urgency === 'medium' ? '#ffa500' : '#00c853';
        
        doc.fontSize(12).fillColor('#0a0e27')
           .text(`${suggestion.priorityRank}. ${suggestion.method}`);
        doc.fontSize(10).fillColor(urgencyColor)
           .text(`Urgency: ${suggestion.urgency.toUpperCase()} | Effectiveness: ${suggestion.effectivenessRating}%`);
        doc.fontSize(10).fillColor('#333')
           .text(suggestion.description);
        doc.text(`Estimated Cost: ${suggestion.estimatedCost}`);
        doc.text(`Durability: ${suggestion.durabilityYears} years`);
        doc.moveDown(0.8);
      }
    }

    // === FOOTER ===
    doc.moveDown(2);
    doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke('#00d4ff');
    doc.moveDown(0.5);
    doc.fontSize(8).fillColor('#999')
       .text('This report was generated by the Generative Structural Risk Evolution Engine (GSREE).', { align: 'center' });
    doc.text("Predictions are based on LSTM Neural Networks and Random Forest ML models.", { align: 'center' });
    doc.text('This is a predictive tool and should be verified by a licensed structural engineer.', { align: 'center' });

    doc.end();

  } catch (error) {
    console.error('Report generation error:', error);
    res.status(500).json({ error: 'Failed to generate report' });
  }
});

module.exports = router;
