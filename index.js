/**
 * GSREE - ML-Powered Prediction Engine Orchestrator
 * 
 * Uses trained ML models for structural analysis:
 *   - LSTM (TensorFlow.js) for crack growth & collapse probability predictions
 *   - Random Forest (ml-random-forest) for risk classification
 *   - Physics engine as fallback if ML models aren't trained
 * 
 * The weather impact and reinforcement engines remain rule-based.
 */

const path = require('path');
const fs = require('fs');

// ML Models
const { LSTMPredictor } = require('./ml/lstmModel');
const { RiskRandomForest } = require('./ml/randomForestModel');
const { extractFeatures, denormalizeOutput, OUTPUT_RANGES } = require('./ml/featureEngineering');

// Physics Engine (fallback + weather/reinforcement)
const { predictCrackGrowth: physicsCrackGrowth } = require('./crackGrowth');
const { predictCollapseProbability: physicsCollapseProbability } = require('./collapseProbability');
const { generateReinforcementSuggestions } = require('./reinforcement');
const { calculateWeatherImpact } = require('./weatherImpact');

// ========== ML MODEL INSTANCES ==========
let crackLSTM = null;
let collapseLSTM = null;
let riskRF = null;
let mlModelsLoaded = false;

/**
 * Load all trained ML models (called once at server startup)
 */
async function loadMLModels() {
  console.log('\n  🧠 Loading ML models...');

  try {
    // Load LSTM models
    crackLSTM = new LSTMPredictor('crack_growth', 51);
    const crackLoaded = await crackLSTM.load();

    collapseLSTM = new LSTMPredictor('collapse_probability', 51);
    const collapseLoaded = await collapseLSTM.load();

    // Load Random Forest models
    riskRF = new RiskRandomForest();
    const rfLoaded = riskRF.load();

    mlModelsLoaded = crackLoaded && collapseLoaded && rfLoaded;

    if (mlModelsLoaded) {
      console.log('  ✅ All ML models loaded successfully');
      console.log('  → Using: LSTM (crack growth + collapse) + Random Forest (risk classification)');
    } else {
      console.log('  ⚠️  Some ML models not found. Using physics engine fallback.');
      console.log('     Run "npm run ml:setup" to train models.');
    }
  } catch (err) {
    console.error('  ❌ ML model loading failed:', err.message);
    console.log('  → Falling back to physics engine');
    mlModelsLoaded = false;
  }

  return mlModelsLoaded;
}

/**
 * Run complete structural risk analysis using ML models
 * @param {Object} params - All input parameters
 * @returns {Object} Complete analysis results
 */
function runAnalysis(params) {
  const {
    material_type = 'concrete',
    building_type = 'residential',
    age_years = 0,
    floors = 1,
    dead_load = 5.0,
    live_load = 2.0,
    seismic_zone = 'II',
    wind_speed = 0,
    climate_zone = 'temperate',
    avg_temperature = 25,
    avg_humidity = 50,
    annual_rainfall = 800,
    freeze_thaw_cycles = 0,
    initial_crack_length = 0.5,
    prediction_years = 50
  } = params;

  const analysisParams = {
    material_type, building_type, age_years, floors,
    dead_load, live_load, seismic_zone, wind_speed,
    climate_zone, avg_temperature, avg_humidity,
    annual_rainfall, freeze_thaw_cycles,
    initial_crack_length, prediction_years
  };

  // 1. Weather Impact Analysis (always rule-based)
  const weatherImpact = calculateWeatherImpact(analysisParams);

  let crackGrowth, collapseProbability, riskScore, riskLevel;
  let engineUsed = 'physics';

  if (mlModelsLoaded) {
    // ========== ML MODEL PREDICTIONS ==========
    engineUsed = 'ml';
    const features = extractFeatures(analysisParams);

    // 2. LSTM: Crack Growth Prediction
    crackGrowth = predictCrackGrowthML(features, analysisParams);

    // 3. LSTM: Collapse Probability Prediction
    collapseProbability = predictCollapseProbabilityML(features, analysisParams);

    // 4. Random Forest: Risk Classification
    const rfPrediction = riskRF.predict(features);
    riskScore = rfPrediction.riskScore;
    riskLevel = rfPrediction.riskLevel;

    // Override riskScore in collapseProbability
    collapseProbability.riskScore = riskScore;
    collapseProbability.riskLevel = riskLevel;

  } else {
    // ========== PHYSICS ENGINE FALLBACK ==========
    crackGrowth = physicsCrackGrowth(analysisParams);
    collapseProbability = physicsCollapseProbability(analysisParams);
    riskScore = collapseProbability.riskScore;
    riskLevel = collapseProbability.riskLevel;
  }

  // 5. Generate Reinforcement Suggestions (always rule-based)
  const reinforcements = generateReinforcementSuggestions({
    ...analysisParams,
    risk_score: riskScore,
    risk_level: riskLevel,
    crack_data: crackGrowth,
    collapse_data: collapseProbability,
    weather_data: weatherImpact
  });

  // Compile summary
  const summary = {
    riskScore: riskScore,
    riskLevel: riskLevel,
    currentCrackLength: crackGrowth.timeline[0].crackLength,
    predictedFinalCrack: crackGrowth.finalCrack,
    crackCriticalYear: crackGrowth.criticalYear,
    currentCollapseProb: collapseProbability.probabilityCurve[0].percentProbability,
    characteristicLife: collapseProbability.characteristicLife,
    weatherSeverity: weatherImpact.severity,
    topRecommendation: reinforcements[0]?.method || 'No immediate action required',
    totalRecommendations: reinforcements.length,
    floors: parseInt(floors)
  };

  return {
    summary,
    crackGrowth,
    collapseProbability,
    weatherImpact,
    reinforcements,
    metadata: {
      analysisDate: new Date().toISOString(),
      engineVersion: '2.0.0-ML',
      engineUsed,
      models: engineUsed === 'ml' ? {
        crackGrowth: 'LSTM (TensorFlow.js)',
        collapseProbability: 'LSTM (TensorFlow.js)',
        riskClassification: 'Random Forest (ml-random-forest)',
        trainingData: {
          riskModel: 'Kaggle Earthquake Building Damage Dataset',
          timeSeriesModels: 'Physics Engine Synthetic Data'
        }
      } : { fallback: 'Physics Engine (Paris\' Law + Weibull Distribution)' },
      predictionYears: prediction_years,
      inputParameters: analysisParams
    }
  };
}

// ========== ML PREDICTION HELPERS ==========

/**
 * Use LSTM to predict crack growth, formatted like the physics engine output
 */
function predictCrackGrowthML(features, params) {
  const rawPrediction = crackLSTM.predict(features, 'crack_length');
  const predictionYears = parseInt(params.prediction_years) || 50;
  const startYear = new Date().getFullYear();

  // Ensure non-decreasing crack lengths (physical constraint)
  const crackLengths = [];
  let maxSoFar = Math.max(0, rawPrediction[0]);
  for (let i = 0; i <= predictionYears && i < rawPrediction.length; i++) {
    const val = Math.max(0, rawPrediction[i]);
    maxSoFar = Math.max(maxSoFar, val);
    crackLengths.push(maxSoFar);
  }

  // Build timeline in the same format as physics engine
  const timeline = crackLengths.map((crackLength, i) => {
    const prevCrack = i > 0 ? crackLengths[i - 1] : crackLength;
    const growthRate = crackLength - prevCrack;
    const isCritical = crackLength > (params.initial_crack_length * 20);

    return {
      year: startYear + i,
      yearIndex: i,
      crackLength: Math.round(crackLength * 1000) / 1000,
      growthRate: Math.round(growthRate * 1000000) / 1000000,
      stressIntensity: Math.round(crackLength * 0.05 * 1000) / 1000,
      isCritical
    };
  });

  return {
    timeline,
    initialCrack: parseFloat(params.initial_crack_length),
    finalCrack: timeline[timeline.length - 1].crackLength,
    criticalYear: timeline.find(t => t.isCritical)?.year || null,
    environmentalFactor: 1.0,
    modelType: 'LSTM'
  };
}

/**
 * Use LSTM to predict collapse probability, formatted like the physics engine output
 */
function predictCollapseProbabilityML(features, params) {
  const rawPrediction = collapseLSTM.predict(features, 'collapse_probability');
  const predictionYears = parseInt(params.prediction_years) || 50;
  const startYear = new Date().getFullYear();
  const age = parseInt(params.age_years) || 0;

  // Build probability curve
  const THRESHOLD_WATCH = 0.05;
  const THRESHOLD_WARNING = 0.15;
  const THRESHOLD_DANGER = 0.30;
  const THRESHOLD_CRITICAL = 0.50;

  let watchYear = null, warningYear = null, dangerYear = null, criticalYear = null;

  const probabilityCurve = [];
  for (let i = 0; i <= predictionYears && i < rawPrediction.length; i++) {
    const probability = Math.max(0, Math.min(0.99, rawPrediction[i]));
    const percentProbability = Math.round(probability * 10000) / 100;

    let riskLevel = 'safe';
    if (probability >= THRESHOLD_CRITICAL) riskLevel = 'critical';
    else if (probability >= THRESHOLD_DANGER) riskLevel = 'danger';
    else if (probability >= THRESHOLD_WARNING) riskLevel = 'warning';
    else if (probability >= THRESHOLD_WATCH) riskLevel = 'watch';

    if (!watchYear && probability >= THRESHOLD_WATCH) watchYear = startYear + i;
    if (!warningYear && probability >= THRESHOLD_WARNING) warningYear = startYear + i;
    if (!dangerYear && probability >= THRESHOLD_DANGER) dangerYear = startYear + i;
    if (!criticalYear && probability >= THRESHOLD_CRITICAL) criticalYear = startYear + i;

    probabilityCurve.push({
      year: startYear + i,
      yearIndex: i,
      totalAge: age + i,
      probability: Math.round(probability * 10000) / 10000,
      percentProbability,
      riskLevel,
      minersDamage: 0,
      weibullComponent: probability
    });
  }

  // Estimate characteristic life from probability curve
  const fiftyPercentIdx = probabilityCurve.findIndex(p => p.probability >= 0.5);
  const characteristicLife = fiftyPercentIdx > 0 ? age + fiftyPercentIdx : age + predictionYears * 1.5;

  return {
    probabilityCurve,
    riskScore: 0,   // Will be overridden by RF prediction
    riskLevel: 'low',
    characteristicLife: Math.round(characteristicLife * 10) / 10,
    thresholds: { watchYear, warningYear, dangerYear, criticalYear },
    modelType: 'LSTM'
  };
}

module.exports = { runAnalysis, loadMLModels };
