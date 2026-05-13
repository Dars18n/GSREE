/**
 * GSREE Random Forest Model Module
 * Uses ml-random-forest for risk classification and scoring
 * 
 * Trained on Kaggle-style earthquake building damage dataset (CSV).
 * 
 * Two RF models:
 *   1. Risk Score Regressor: Predicts risk_score (0-100)
 *   2. Risk Level Classifier: Predicts damage_grade (1=low, 2=medium, 3=high)
 */

const { RandomForestRegression, RandomForestClassifier } = require('ml-random-forest');
const fs = require('fs');
const path = require('path');
const { normalizeFeatures, csvRowToFeatures, damageGradeToRisk, riskIdxToLevel, FEATURE_NAMES } = require('./featureEngineering');

const MODELS_DIR = path.join(__dirname, 'models');

// ========== RANDOM FOREST PREDICTOR ==========

class RiskRandomForest {
  constructor() {
    this.regressor = null;     // RandomForestRegression: predicts risk score (0-100)
    this.classifier = null;    // RandomForestClassifier: predicts damage grade (1, 2, 3)
    this.trained = false;
    this.metrics = null;
  }

  /**
   * Load and parse the CSV dataset
   * @param {string} csvPath - Path to earthquake_building_damage.csv
   * @returns {Object} Parsed dataset with features and labels
   */
  loadCSVDataset(csvPath) {
    console.log(`  Loading CSV dataset: ${csvPath}`);
    const raw = fs.readFileSync(csvPath, 'utf8');
    const lines = raw.trim().split('\n');
    const headers = lines[0].split(',');

    const rows = lines.slice(1).map(line => {
      const values = line.split(',');
      const row = {};
      headers.forEach((h, i) => row[h] = values[i]);
      return row;
    });

    console.log(`  Parsed ${rows.length} rows × ${headers.length} columns`);

    // Extract features and labels
    const X = rows.map(row => csvRowToFeatures(row));
    const damageGrades = rows.map(row => parseInt(row.damage_grade));
    
    // Map damage grades to risk scores for regression target
    const riskScores = damageGrades.map(grade => {
      const risk = damageGradeToRisk(grade);
      // Add some variance to the score for richer regression training
      const noise = (Math.random() - 0.5) * 20;
      return Math.max(0, Math.min(100, risk.riskScore + noise));
    });

    return { X, damageGrades, riskScores, numSamples: rows.length };
  }

  /**
   * Split dataset into train and test sets
   * @param {Array} X - Feature arrays
   * @param {Array} y - Labels
   * @param {number} testRatio - Fraction for test set (default 0.2)
   * @returns {Object} { xTrain, xTest, yTrain, yTest }
   */
  trainTestSplit(X, y, testRatio = 0.2) {
    // Shuffle indices
    const indices = Array.from({ length: X.length }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }

    const splitIdx = Math.floor(X.length * (1 - testRatio));
    const trainIdx = indices.slice(0, splitIdx);
    const testIdx = indices.slice(splitIdx);

    return {
      xTrain: trainIdx.map(i => X[i]),
      xTest: testIdx.map(i => X[i]),
      yTrain: trainIdx.map(i => y[i]),
      yTest: testIdx.map(i => y[i])
    };
  }

  /**
   * Train both RF models on the earthquake damage dataset
   * @param {string} csvPath - Path to the CSV dataset
   * @returns {Object} Training metrics
   */
  train(csvPath) {
    const { X, damageGrades, riskScores, numSamples } = this.loadCSVDataset(csvPath);

    console.log(`\n  Training Random Forest models on ${numSamples} samples...`);

    // --- Risk Score Regressor ---
    console.log('\n  [1/2] Training Risk Score Regressor...');
    const regSplit = this.trainTestSplit(X, riskScores, 0.2);
    
    this.regressor = new RandomForestRegression({
      nEstimators: 50,
      maxFeatures: 0.7,
      seed: 42,
      replacement: true,
      useSampleBagging: true
    });

    const regStart = Date.now();
    this.regressor.train(regSplit.xTrain, regSplit.yTrain);
    const regTime = ((Date.now() - regStart) / 1000).toFixed(2);

    // Evaluate regressor
    const regPredictions = this.regressor.predict(regSplit.xTest);
    const regMSE = this._mse(regSplit.yTest, regPredictions);
    const regMAE = this._mae(regSplit.yTest, regPredictions);
    const regR2 = this._r2(regSplit.yTest, regPredictions);

    console.log(`    ✅ Regressor trained in ${regTime}s`);
    console.log(`       MSE: ${regMSE.toFixed(4)} | MAE: ${regMAE.toFixed(4)} | R²: ${regR2.toFixed(4)}`);

    // --- Damage Grade Classifier ---
    console.log('\n  [2/2] Training Damage Grade Classifier...');
    const clsSplit = this.trainTestSplit(X, damageGrades, 0.2);

    this.classifier = new RandomForestClassifier({
      nEstimators: 50,
      maxFeatures: 0.7,
      seed: 42,
      replacement: true,
      useSampleBagging: true
    });

    const clsStart = Date.now();
    this.classifier.train(clsSplit.xTrain, clsSplit.yTrain);
    const clsTime = ((Date.now() - clsStart) / 1000).toFixed(2);

    // Evaluate classifier
    const clsPredictions = this.classifier.predict(clsSplit.xTest);
    const clsAccuracy = this._accuracy(clsSplit.yTest, clsPredictions);
    const confMatrix = this._confusionMatrix(clsSplit.yTest, clsPredictions, [1, 2, 3]);

    console.log(`    ✅ Classifier trained in ${clsTime}s`);
    console.log(`       Accuracy: ${(clsAccuracy * 100).toFixed(2)}%`);
    console.log(`       Confusion Matrix:`);
    console.log(`         Predicted →   1     2     3`);
    confMatrix.forEach((row, i) => {
      console.log(`         Actual ${i + 1}:  ${row.map(v => String(v).padStart(4)).join('  ')}`);
    });

    this.trained = true;
    this.metrics = {
      regressor: { mse: regMSE, mae: regMAE, r2: regR2, trainTime: regTime },
      classifier: { accuracy: clsAccuracy, trainTime: clsTime, confusionMatrix: confMatrix }
    };

    return this.metrics;
  }

  /**
   * Predict risk score and level for a building
   * @param {number[]} features - Raw feature vector (14 values)
   * @returns {Object} { riskScore, riskLevel, damageGrade }
   */
  predict(features) {
    if (!this.trained) {
      throw new Error('Random Forest models not trained or loaded');
    }

    // Predict risk score (regression)
    const rawScore = this.regressor.predict([features])[0];
    const riskScore = Math.max(0, Math.min(100, Math.round(rawScore * 100) / 100));

    // Predict damage grade (classification)
    const damageGrade = this.classifier.predict([features])[0];
    
    // Determine risk level from both predictions
    let riskLevel;
    if (riskScore > 70 || damageGrade === 3) riskLevel = 'critical';
    else if (riskScore > 50 || (damageGrade === 3 && riskScore > 40)) riskLevel = 'high';
    else if (riskScore > 25 || damageGrade === 2) riskLevel = 'moderate';
    else riskLevel = 'low';

    return { riskScore, riskLevel, damageGrade };
  }

  /**
   * Save models to JSON files
   */
  save() {
    if (!fs.existsSync(MODELS_DIR)) {
      fs.mkdirSync(MODELS_DIR, { recursive: true });
    }

    const regPath = path.join(MODELS_DIR, 'rf_risk_regressor.json');
    const clsPath = path.join(MODELS_DIR, 'rf_risk_classifier.json');
    const metaPath = path.join(MODELS_DIR, 'rf_metadata.json');

    fs.writeFileSync(regPath, JSON.stringify(this.regressor.toJSON()));
    fs.writeFileSync(clsPath, JSON.stringify(this.classifier.toJSON()));
    fs.writeFileSync(metaPath, JSON.stringify({
      trainedAt: new Date().toISOString(),
      metrics: this.metrics,
      features: FEATURE_NAMES
    }, null, 2));

    console.log(`  💾 Saved RF models → ${MODELS_DIR}`);
  }

  /**
   * Load models from JSON files
   * @returns {boolean} True if models loaded successfully
   */
  load() {
    const regPath = path.join(MODELS_DIR, 'rf_risk_regressor.json');
    const clsPath = path.join(MODELS_DIR, 'rf_risk_classifier.json');

    if (!fs.existsSync(regPath) || !fs.existsSync(clsPath)) return false;

    try {
      const regJSON = JSON.parse(fs.readFileSync(regPath, 'utf8'));
      const clsJSON = JSON.parse(fs.readFileSync(clsPath, 'utf8'));

      this.regressor = RandomForestRegression.load(regJSON);
      this.classifier = RandomForestClassifier.load(clsJSON);
      this.trained = true;

      console.log(`  📂 Loaded RF models from ${MODELS_DIR}`);
      return true;
    } catch (err) {
      console.error('  ❌ Failed to load RF models:', err.message);
      return false;
    }
  }

  // ========== METRICS HELPERS ==========

  _mse(actual, predicted) {
    const sum = actual.reduce((acc, val, i) => acc + Math.pow(val - predicted[i], 2), 0);
    return sum / actual.length;
  }

  _mae(actual, predicted) {
    const sum = actual.reduce((acc, val, i) => acc + Math.abs(val - predicted[i]), 0);
    return sum / actual.length;
  }

  _r2(actual, predicted) {
    const mean = actual.reduce((a, b) => a + b, 0) / actual.length;
    const ssRes = actual.reduce((acc, val, i) => acc + Math.pow(val - predicted[i], 2), 0);
    const ssTot = actual.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0);
    return 1 - (ssRes / ssTot);
  }

  _accuracy(actual, predicted) {
    const correct = actual.filter((val, i) => val === predicted[i]).length;
    return correct / actual.length;
  }

  _confusionMatrix(actual, predicted, classes) {
    const matrix = classes.map(() => classes.map(() => 0));
    actual.forEach((a, i) => {
      const aIdx = classes.indexOf(a);
      const pIdx = classes.indexOf(predicted[i]);
      if (aIdx >= 0 && pIdx >= 0) matrix[aIdx][pIdx]++;
    });
    return matrix;
  }
}

module.exports = { RiskRandomForest };
