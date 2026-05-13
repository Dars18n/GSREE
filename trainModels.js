/**
 * GSREE ML Model Training Orchestrator
 * 
 * Trains all ML models in the correct order:
 *   1. Random Forest (from Kaggle-style CSV dataset)
 *   2. LSTM Crack Growth (from physics engine synthetic data)
 *   3. LSTM Collapse Probability (from physics engine synthetic data)
 * 
 * Usage: npm run ml:train
 *        (After running: npm run ml:generate-data)
 */

const path = require('path');
const fs = require('fs');

// ML modules
const { RiskRandomForest } = require('./randomForestModel');
const { LSTMPredictor } = require('./lstmModel');
const { extractFeatures, normalizeOutput } = require('./featureEngineering');

// Physics engine (used as oracle for LSTM training data)
const { predictCrackGrowth } = require('../crackGrowth');
const { predictCollapseProbability } = require('../collapseProbability');

// ========== CONFIGURATION ==========
const CSV_PATH = path.join(__dirname, 'data', 'earthquake_building_damage.csv');
const LSTM_SAMPLES = 800;        // Number of synthetic samples for LSTM training
const LSTM_EPOCHS = 20;          // Training epochs
const PREDICTION_STEPS = 51;     // Years 0-50

// ========== LSTM TRAINING DATA GENERATION ==========

/**
 * Generate synthetic training data for LSTM models using the physics engine
 * Each sample = random building config → physics engine → year-by-year prediction
 */
function generateLSTMTrainingData(numSamples) {
  console.log(`\n  Generating ${numSamples} synthetic time-series samples via physics engine...`);
  
  const materials = ['concrete', 'steel', 'wood', 'masonry', 'composite'];
  const buildingTypes = ['residential', 'commercial', 'industrial', 'bridge', 'dam', 'tower'];
  const seismicZones = ['I', 'II', 'III', 'IV', 'V'];
  const climateZones = ['tropical', 'arid', 'temperate', 'cold', 'polar'];

  const crackData = { X: [], y: [] };
  const collapseData = { X: [], y: [] };

  for (let i = 0; i < numSamples; i++) {
    // Random building configuration
    const params = {
      material_type: materials[Math.floor(Math.random() * materials.length)],
      building_type: buildingTypes[Math.floor(Math.random() * buildingTypes.length)],
      age_years: Math.floor(Math.random() * 80),
      floors: Math.floor(Math.random() * 50) + 1,
      dead_load: 2 + Math.random() * 18,
      live_load: 1 + Math.random() * 10,
      seismic_zone: seismicZones[Math.floor(Math.random() * seismicZones.length)],
      wind_speed: Math.floor(Math.random() * 200),
      climate_zone: climateZones[Math.floor(Math.random() * climateZones.length)],
      avg_temperature: -20 + Math.random() * 60,
      avg_humidity: 10 + Math.random() * 80,
      annual_rainfall: Math.random() * 3000,
      freeze_thaw_cycles: Math.floor(Math.random() * 100),
      initial_crack_length: 0.1 + Math.random() * 5,
      prediction_years: PREDICTION_STEPS - 1  // 50 years
    };

    // Extract feature vector
    const features = extractFeatures(params);

    // Run physics engine to get ground truth
    try {
      // Crack growth prediction
      const crackResult = predictCrackGrowth(params);
      const crackTimeline = crackResult.timeline.map(t => t.crackLength);
      // Ensure correct length
      while (crackTimeline.length < PREDICTION_STEPS) crackTimeline.push(crackTimeline[crackTimeline.length - 1]);
      const crackNorm = normalizeOutput(crackTimeline.slice(0, PREDICTION_STEPS), 'crack_length');

      crackData.X.push(features);
      crackData.y.push(crackNorm);

      // Collapse probability prediction
      const collapseResult = predictCollapseProbability(params);
      const collapseTimeline = collapseResult.probabilityCurve.map(p => p.probability);
      while (collapseTimeline.length < PREDICTION_STEPS) collapseTimeline.push(collapseTimeline[collapseTimeline.length - 1]);
      const collapseNorm = normalizeOutput(collapseTimeline.slice(0, PREDICTION_STEPS), 'collapse_probability');

      collapseData.X.push(features);
      collapseData.y.push(collapseNorm);
    } catch (err) {
      // Skip invalid configurations
      continue;
    }

    if ((i + 1) % 500 === 0) {
      console.log(`    Generated ${i + 1}/${numSamples} samples...`);
    }
  }

  console.log(`  ✅ Generated ${crackData.X.length} crack growth samples`);
  console.log(`  ✅ Generated ${collapseData.X.length} collapse probability samples`);

  return { crackData, collapseData };
}

// ========== MAIN TRAINING PIPELINE ==========

async function main() {
  console.log();
  console.log('╔══════════════════════════════════════════════════════════╗');
  console.log('║           🧠 GSREE ML MODEL TRAINING PIPELINE          ║');
  console.log('║                                                        ║');
  console.log('║  Models: LSTM (TensorFlow.js) + Random Forest (mljs)   ║');
  console.log('║  Data: Kaggle CSV (RF) + Physics Engine Synthetic (LSTM) ║');
  console.log('╚══════════════════════════════════════════════════════════╝');
  console.log();

  const overallStart = Date.now();

  // ========================================
  // STEP 1: Train Random Forest on Kaggle CSV
  // ========================================
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 STEP 1: Random Forest Training');
  console.log('  Dataset: Earthquake Building Damage (Kaggle-style CSV)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  if (!fs.existsSync(CSV_PATH)) {
    console.error(`❌ Training dataset not found: ${CSV_PATH}`);
    console.error('');
    console.error('   Option 1 (Kaggle): Download from Kaggle and preprocess:');
    console.error('     → Download train_values.csv + train_labels.csv from:');
    console.error('       https://www.kaggle.com/competitions/richters-predictor-modeling-earthquake-damage/data');
    console.error('     → Place both files in: engine/ml/data/');
    console.error('     → Run: npm run ml:preprocess');
    console.error('');
    console.error('   Option 2 (Synthetic): Generate synthetic dataset:');
    console.error('     → Run: npm run ml:generate-data');
    console.error('');
    process.exit(1);
  }

  // Detect data source
  const kaggleValuesExist = fs.existsSync(path.join(__dirname, 'data', 'train_values.csv'));
  const dataSource = kaggleValuesExist ? 'Kaggle (Richter\'s Predictor - Nepal Earthquake)' : 'Synthetic (Generated)';
  console.log(`  Data source: ${dataSource}`);

  const rfModel = new RiskRandomForest();
  const rfMetrics = rfModel.train(CSV_PATH);
  rfModel.save();

  // ========================================
  // STEP 2: Generate LSTM Training Data
  // ========================================
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('🔬 STEP 2: LSTM Training Data Generation');
  console.log('  Source: Physics Engine (Paris\' Law + Weibull Distribution)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  const { crackData, collapseData } = generateLSTMTrainingData(LSTM_SAMPLES);

  // ========================================
  // STEP 3: Train LSTM - Crack Growth
  // ========================================
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📈 STEP 3: LSTM Crack Growth Training');
  console.log('  Architecture: LSTM(64) → Dense(32) → Dense(51)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  const crackLSTM = new LSTMPredictor('crack_growth', PREDICTION_STEPS);
  crackLSTM.build();
  
  const crackMetrics = await crackLSTM.train(crackData.X, crackData.y, {
    epochs: LSTM_EPOCHS,
    batchSize: 32,
    validationSplit: 0.2,
    verbose: true
  });
  
  await crackLSTM.save();

  // ========================================
  // STEP 4: Train LSTM - Collapse Probability
  // ========================================
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('🎯 STEP 4: LSTM Collapse Probability Training');
  console.log('  Architecture: LSTM(64) → Dense(32) → Dense(51)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  const collapseLSTM = new LSTMPredictor('collapse_probability', PREDICTION_STEPS);
  collapseLSTM.build();
  
  const collapseMetrics = await collapseLSTM.train(collapseData.X, collapseData.y, {
    epochs: LSTM_EPOCHS,
    batchSize: 32,
    validationSplit: 0.2,
    verbose: true
  });
  
  await collapseLSTM.save();

  // ========================================
  // SUMMARY
  // ========================================
  const totalTime = ((Date.now() - overallStart) / 1000).toFixed(1);

  console.log('\n');
  console.log('╔══════════════════════════════════════════════════════════╗');
  console.log('║              ✅ TRAINING COMPLETE                       ║');
  console.log('╠══════════════════════════════════════════════════════════╣');
  console.log('║                                                        ║');
  console.log('║  Random Forest (Kaggle CSV Dataset):                   ║');
  console.log(`║    Risk Regressor  → R²: ${rfMetrics.regressor.r2.toFixed(4).padEnd(8)} | MAE: ${rfMetrics.regressor.mae.toFixed(2).padEnd(6)}      ║`);
  console.log(`║    Risk Classifier → Accuracy: ${(rfMetrics.classifier.accuracy * 100).toFixed(1)}%              ║`);
  console.log('║                                                        ║');
  console.log('║  LSTM (Physics Engine Synthetic Data):                 ║');
  console.log(`║    Crack Growth     → Loss: ${crackMetrics.finalLoss.toFixed(6).padEnd(10)}            ║`);
  console.log(`║    Collapse Prob    → Loss: ${collapseMetrics.finalLoss.toFixed(6).padEnd(10)}            ║`);
  console.log('║                                                        ║');
  console.log(`║  Total Training Time: ${totalTime}s                          ║`);
  console.log('║                                                        ║');
  console.log('║  Models saved to: engine/ml/models/                    ║');
  console.log('╚══════════════════════════════════════════════════════════╝');
  console.log();
}

main().catch(err => {
  console.error('Training failed:', err);
  process.exit(1);
});
