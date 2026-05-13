/**
 * GSREE LSTM Model Module
 * Long Short-Term Memory neural networks for time-series structural prediction
 * 
 * Two LSTM models:
 *   1. Crack Growth LSTM: Predicts crack length over years
 *   2. Collapse Probability LSTM: Predicts collapse probability curve over years
 * 
 * Architecture: Input(14) → LSTM(64) → Dense(32) → Dense(prediction_steps)
 * 
 * Uses @tensorflow/tfjs (pure JavaScript - works on all platforms)
 */

const tf = require('@tensorflow/tfjs');
const fs = require('fs');
const path = require('path');
const { NUM_FEATURES, normalizeFeatures, normalizeOutput, denormalizeOutput, OUTPUT_RANGES } = require('./featureEngineering');

const MODELS_DIR = path.join(__dirname, 'models');

// ========== MODEL ARCHITECTURE ==========

/**
 * Build an LSTM model for time-series prediction
 * @param {number} inputFeatures - Number of input features
 * @param {number} outputSteps - Number of time steps to predict
 * @returns {tf.Sequential} Compiled LSTM model
 */
function buildLSTMModel(inputFeatures, outputSteps) {
  const model = tf.sequential();

  // LSTM layer: processes the input sequence
  model.add(tf.layers.lstm({
    units: 64,
    inputShape: [1, inputFeatures],
    returnSequences: false,
    kernelInitializer: 'glorotUniform',
    recurrentInitializer: 'orthogonal'
  }));

  // Dropout for regularization
  model.add(tf.layers.dropout({ rate: 0.2 }));

  // Dense hidden layer
  model.add(tf.layers.dense({
    units: 32,
    activation: 'relu',
    kernelInitializer: 'heNormal'
  }));

  model.add(tf.layers.dropout({ rate: 0.1 }));

  // Output layer: one value per prediction year
  model.add(tf.layers.dense({
    units: outputSteps,
    activation: 'sigmoid'  // output in [0, 1] for normalized values
  }));

  model.compile({
    optimizer: tf.train.adam(0.001),
    loss: 'meanSquaredError',
    metrics: ['mse']
  });

  return model;
}

// ========== LSTM MODEL CLASS ==========

class LSTMPredictor {
  /**
   * @param {string} name - Model name ('crack_growth' or 'collapse_probability')
   * @param {number} outputSteps - Number of prediction years (default 51 = years 0-50)
   */
  constructor(name, outputSteps = 51) {
    this.name = name;
    this.outputSteps = outputSteps;
    this.model = null;
    this.modelDir = path.join(MODELS_DIR, `lstm_${name}`);
    this.trained = false;
  }

  /**
   * Build the model architecture
   */
  build() {
    this.model = buildLSTMModel(NUM_FEATURES, this.outputSteps);
    console.log(`  Built LSTM model [${this.name}]: ${NUM_FEATURES} features → ${this.outputSteps} steps`);
  }

  /**
   * Train the model on prepared data
   * @param {number[][]} X - Input features array [samples × features]
   * @param {number[][]} y - Output sequences [samples × outputSteps], already normalized [0,1]
   * @param {Object} options - Training options
   * @returns {Object} Training history with loss values
   */
  async train(X, y, options = {}) {
    const {
      epochs = 50,
      batchSize = 32,
      validationSplit = 0.2,
      verbose = true
    } = options;

    if (!this.model) this.build();

    // Normalize features
    const xNorm = X.map(row => normalizeFeatures(row));

    // Reshape for LSTM: [samples, timesteps=1, features]
    const xTensor = tf.tensor3d(xNorm.map(row => [row]));
    const yTensor = tf.tensor2d(y);

    console.log(`  Training [${this.name}]: ${X.length} samples, ${epochs} epochs...`);
    const startTime = Date.now();

    const history = await this.model.fit(xTensor, yTensor, {
      epochs,
      batchSize,
      validationSplit,
      shuffle: true,
      callbacks: verbose ? {
        onEpochEnd: (epoch, logs) => {
          if (epoch % 10 === 0 || epoch === epochs - 1) {
            const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
            console.log(`    Epoch ${epoch + 1}/${epochs} — loss: ${logs.loss.toFixed(6)}, val_loss: ${logs.val_loss.toFixed(6)} [${elapsed}s]`);
          }
        }
      } : undefined
    });

    // Cleanup tensors
    xTensor.dispose();
    yTensor.dispose();

    this.trained = true;
    const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`  ✅ Training complete [${this.name}] in ${totalTime}s`);

    // Return final metrics
    const finalLoss = history.history.loss[history.history.loss.length - 1];
    const finalValLoss = history.history.val_loss[history.history.val_loss.length - 1];
    return { finalLoss, finalValLoss, epochs, totalTime };
  }

  /**
   * Predict time series for given building parameters
   * @param {number[]} features - Raw feature vector (14 values)
   * @param {string} outputType - 'crack_length' or 'collapse_probability'
   * @returns {number[]} Predicted values, denormalized to real units
   */
  predict(features, outputType = 'crack_length') {
    if (!this.model || !this.trained) {
      throw new Error(`LSTM model [${this.name}] not trained or loaded`);
    }

    const normalized = normalizeFeatures(features);
    const inputTensor = tf.tensor3d([[normalized]]);  // [1, 1, features]
    const prediction = this.model.predict(inputTensor);
    const normalizedOutput = Array.from(prediction.dataSync());

    // Cleanup
    inputTensor.dispose();
    prediction.dispose();

    // Denormalize to real values
    return denormalizeOutput(normalizedOutput, outputType);
  }

  /**
   * Save model to disk using custom IO handler (works without tfjs-node)
   */
  async save() {
    if (!this.model) throw new Error('No model to save');

    if (!fs.existsSync(this.modelDir)) {
      fs.mkdirSync(this.modelDir, { recursive: true });
    }

    const savePath = path.join(this.modelDir, 'model.json');

    await this.model.save({
      save: async (artifacts) => {
        const modelJSON = {
          modelTopology: artifacts.modelTopology,
          weightSpecs: artifacts.weightSpecs,
          weightData: Buffer.from(artifacts.weightData).toString('base64'),
          format: 'gsree-lstm',
          name: this.name,
          outputSteps: this.outputSteps,
          savedAt: new Date().toISOString()
        };
        fs.writeFileSync(savePath, JSON.stringify(modelJSON));
        return {
          modelArtifactsInfo: {
            dateSaved: new Date(),
            modelTopologyType: 'JSON'
          }
        };
      }
    });

    console.log(`  💾 Saved [${this.name}] → ${savePath}`);
  }

  /**
   * Load model from disk
   * @returns {boolean} True if model loaded successfully
   */
  async load() {
    const modelPath = path.join(this.modelDir, 'model.json');
    if (!fs.existsSync(modelPath)) return false;

    try {
      const saved = JSON.parse(fs.readFileSync(modelPath, 'utf8'));
      this.outputSteps = saved.outputSteps || this.outputSteps;

      this.model = await tf.loadLayersModel({
        load: async () => ({
          modelTopology: saved.modelTopology,
          weightSpecs: saved.weightSpecs,
          weightData: new Uint8Array(Buffer.from(saved.weightData, 'base64')).buffer
        })
      });

      this.trained = true;
      console.log(`  📂 Loaded LSTM [${this.name}] from ${modelPath}`);
      return true;
    } catch (err) {
      console.error(`  ❌ Failed to load [${this.name}]:`, err.message);
      return false;
    }
  }

  /**
   * Evaluate model on test data
   * @param {number[][]} X - Test features
   * @param {number[][]} y - Test labels (normalized)
   * @returns {Object} Evaluation metrics
   */
  evaluate(X, y) {
    if (!this.model || !this.trained) return null;

    const xNorm = X.map(row => normalizeFeatures(row));
    const xTensor = tf.tensor3d(xNorm.map(row => [row]));
    const yTensor = tf.tensor2d(y);

    const result = this.model.evaluate(xTensor, yTensor);
    const loss = Array.isArray(result) ? result[0].dataSync()[0] : result.dataSync()[0];

    xTensor.dispose();
    yTensor.dispose();
    if (Array.isArray(result)) result.forEach(t => t.dispose());
    else result.dispose();

    return { testLoss: loss, testMSE: loss };
  }
}

module.exports = { LSTMPredictor, buildLSTMModel };
