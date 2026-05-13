/**
 * GSREE ML Feature Engineering Module
 * Handles encoding, normalization, and feature extraction for ML models
 */

// ========== ENCODING MAPS ==========

const MATERIAL_MAP = { concrete: 0, steel: 1, wood: 2, masonry: 3, composite: 4 };
const MATERIAL_REVERSE = ['concrete', 'steel', 'wood', 'masonry', 'composite'];

const BUILDING_TYPE_MAP = { residential: 0, commercial: 1, industrial: 2, bridge: 3, dam: 4, tower: 5 };
const BUILDING_TYPE_REVERSE = ['residential', 'commercial', 'industrial', 'bridge', 'dam', 'tower'];

const SEISMIC_MAP = { 'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5 };
const SEISMIC_REVERSE = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV', 5: 'V' };

const CLIMATE_MAP = { tropical: 0, arid: 1, temperate: 2, cold: 3, polar: 4 };
const CLIMATE_REVERSE = ['tropical', 'arid', 'temperate', 'cold', 'polar'];

// ========== NORMALIZATION RANGES ==========

// Feature normalization ranges [min, max]
const FEATURE_RANGES = {
  floors:              [1, 200],
  age_years:           [0, 200],
  material_type:       [0, 4],
  building_type:       [0, 5],
  dead_load:           [0, 50],
  live_load:           [0, 30],
  seismic_zone:        [1, 5],
  wind_speed:          [0, 400],
  climate_zone:        [0, 4],
  avg_temperature:     [-50, 60],
  avg_humidity:        [0, 100],
  annual_rainfall:     [0, 12000],
  freeze_thaw_cycles:  [0, 365],
  initial_crack_length:[0.1, 10]
};

// Output normalization ranges
const OUTPUT_RANGES = {
  crack_length:        [0, 500],
  collapse_probability:[0, 1],
  risk_score:          [0, 100]
};

// Feature column names (order matters!)
const FEATURE_NAMES = [
  'floors', 'age_years', 'material_type', 'building_type',
  'dead_load', 'live_load', 'seismic_zone', 'wind_speed',
  'climate_zone', 'avg_temperature', 'avg_humidity', 'annual_rainfall',
  'freeze_thaw_cycles', 'initial_crack_length'
];

const NUM_FEATURES = FEATURE_NAMES.length;

// ========== NORMALIZATION FUNCTIONS ==========

/**
 * Normalize a single value to [0, 1] range
 */
function normalize(value, min, max) {
  if (max === min) return 0;
  return Math.max(0, Math.min(1, (value - min) / (max - min)));
}

/**
 * Denormalize a value from [0, 1] back to original range
 */
function denormalize(value, min, max) {
  return value * (max - min) + min;
}

/**
 * Normalize an entire feature vector
 * @param {number[]} features - Raw feature values (14 elements)
 * @returns {number[]} Normalized feature values [0, 1]
 */
function normalizeFeatures(features) {
  const keys = Object.keys(FEATURE_RANGES);
  return features.map((val, i) => {
    const [min, max] = FEATURE_RANGES[keys[i]];
    return normalize(val, min, max);
  });
}

/**
 * Normalize output values (crack length or probability)
 */
function normalizeOutput(values, type = 'crack_length') {
  const [min, max] = OUTPUT_RANGES[type];
  return values.map(v => normalize(v, min, max));
}

/**
 * Denormalize output values back to original range
 */
function denormalizeOutput(values, type = 'crack_length') {
  const [min, max] = OUTPUT_RANGES[type];
  return values.map(v => denormalize(v, min, max));
}

// ========== FEATURE EXTRACTION ==========

/**
 * Extract raw feature vector from GSREE input parameters
 * @param {Object} params - GSREE input parameters
 * @returns {number[]} Raw feature vector (14 features)
 */
function extractFeatures(params) {
  return [
    parseInt(params.floors) || 1,
    parseInt(params.age_years) || 0,
    MATERIAL_MAP[params.material_type] ?? 0,
    BUILDING_TYPE_MAP[params.building_type] ?? 0,
    parseFloat(params.dead_load) || 5.0,
    parseFloat(params.live_load) || 2.0,
    SEISMIC_MAP[params.seismic_zone] ?? 2,
    parseFloat(params.wind_speed) || 0,
    CLIMATE_MAP[params.climate_zone] ?? 2,
    parseFloat(params.avg_temperature) || 25,
    parseFloat(params.avg_humidity) || 50,
    parseFloat(params.annual_rainfall) || 800,
    parseInt(params.freeze_thaw_cycles) || 0,
    parseFloat(params.initial_crack_length) || 0.5
  ];
}

/**
 * Extract and normalize feature vector
 * @param {Object} params - GSREE input parameters
 * @returns {number[]} Normalized feature vector [0, 1]
 */
function extractNormalizedFeatures(params) {
  return normalizeFeatures(extractFeatures(params));
}

/**
 * Convert CSV row (numeric values) to feature vector
 * @param {Object} row - CSV row with numeric columns
 * @returns {number[]} Feature vector
 */
function csvRowToFeatures(row) {
  return [
    parseInt(row.count_floors) || 1,
    parseInt(row.age_years) || 0,
    parseInt(row.material_type) || 0,
    parseInt(row.building_type) || 0,
    parseFloat(row.dead_load_kn) || 5.0,
    parseFloat(row.live_load_kn) || 2.0,
    parseInt(row.seismic_zone) || 2,
    parseFloat(row.wind_speed_kmh) || 0,
    parseInt(row.climate_zone) || 2,
    parseFloat(row.avg_temperature_c) || 25,
    parseFloat(row.avg_humidity_pct) || 50,
    parseFloat(row.annual_rainfall_mm) || 800,
    parseInt(row.freeze_thaw_cycles) || 0,
    parseFloat(row.initial_crack_mm) || 0.5
  ];
}

/**
 * Map damage_grade (1-3) to risk classification
 * @param {number} grade - Damage grade (1, 2, or 3)
 * @returns {{ riskScore: number, riskLevel: string, riskLevelIdx: number }}
 */
function damageGradeToRisk(grade) {
  switch (grade) {
    case 1: return { riskScore: 15, riskLevel: 'low', riskLevelIdx: 0 };
    case 2: return { riskScore: 45, riskLevel: 'moderate', riskLevelIdx: 1 };
    case 3: return { riskScore: 80, riskLevel: 'critical', riskLevelIdx: 2 };
    default: return { riskScore: 15, riskLevel: 'low', riskLevelIdx: 0 };
  }
}

/**
 * Map risk level index to risk label and update score range
 */
function riskIdxToLevel(idx) {
  const levels = ['low', 'moderate', 'critical'];
  return levels[Math.round(Math.max(0, Math.min(2, idx)))] || 'low';
}

module.exports = {
  // Encoding maps
  MATERIAL_MAP, MATERIAL_REVERSE,
  BUILDING_TYPE_MAP, BUILDING_TYPE_REVERSE,
  SEISMIC_MAP, SEISMIC_REVERSE,
  CLIMATE_MAP, CLIMATE_REVERSE,
  // Ranges
  FEATURE_RANGES, OUTPUT_RANGES, FEATURE_NAMES, NUM_FEATURES,
  // Functions
  normalize, denormalize,
  normalizeFeatures, normalizeOutput, denormalizeOutput,
  extractFeatures, extractNormalizedFeatures,
  csvRowToFeatures, damageGradeToRisk, riskIdxToLevel
};
