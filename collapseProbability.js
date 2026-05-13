/**
 * Collapse Probability Engine
 * Based on:
 *   - Weibull Distribution for failure probability
 *   - Miner's Rule for cumulative fatigue damage
 *   - Load combination factors per IS 456 / Eurocode
 */

/**
 * Weibull CDF: P(t) = 1 - exp(-(t/η)^β)
 * η (eta) = scale parameter (characteristic life)
 * β (beta) = shape parameter
 */

// Material-specific Weibull parameters
const WEIBULL_PARAMS = {
  concrete: { beta: 2.5, eta_base: 80 },   // ~80 year characteristic life
  steel:    { beta: 3.0, eta_base: 100 },   // ~100 year characteristic life
  wood:     { beta: 2.0, eta_base: 50 },    // ~50 year characteristic life
  masonry:  { beta: 2.2, eta_base: 70 },    // ~70 year characteristic life
  composite:{ beta: 3.5, eta_base: 120 }    // ~120 year characteristic life
};

// Seismic zone multipliers (Indian Standards IS 1893)
const SEISMIC_FACTORS = {
  'I':   0.05,
  'II':  0.10,
  'III': 0.15,
  'IV':  0.25,
  'V':   0.35
};

/**
 * Calculate Weibull failure probability
 */
function weibullCDF(t, beta, eta) {
  if (t <= 0) return 0;
  return 1 - Math.exp(-Math.pow(t / eta, beta));
}

/**
 * Miner's Rule cumulative damage
 * D = Σ(ni / Ni) where D >= 1.0 means failure
 */
function minersDamage(age, annualCycles, fatigueLife) {
  return (age * annualCycles) / fatigueLife;
}

/**
 * Load combination factor
 * Based on: 1.5(DL) + 1.5(LL) + earthquake/wind effects
 */
function loadCombinationFactor(deadLoad, liveLoad, seismicZone, windSpeed) {
  const seismicFactor = SEISMIC_FACTORS[seismicZone] || 0.10;
  const windFactor = Math.min(windSpeed / 200, 0.5); // normalized
  
  const totalDesignLoad = 1.5 * deadLoad + 1.5 * liveLoad;
  const overloadRatio = totalDesignLoad / (deadLoad + liveLoad);
  
  // Combined environmental load factor
  return overloadRatio * (1 + seismicFactor + windFactor);
}

/**
 * Predict collapse probability over time
 * @param {Object} params - Analysis parameters
 * @returns {Object} Probability curve data
 */
function predictCollapseProbability(params) {
  const {
    material_type = 'concrete',
    building_type = 'residential',
    age_years = 0,
    prediction_years = 50,
    dead_load = 5.0,
    live_load = 2.0,
    seismic_zone = 'II',
    wind_speed = 0,
    avg_temperature = 25,
    avg_humidity = 50,
    freeze_thaw_cycles = 0,
    floors = 1
  } = params;

  const weibull = WEIBULL_PARAMS[material_type];
  
  // Adjust characteristic life based on environmental factors
  let eta = weibull.eta_base;
  
  // Temperature degradation
  if (avg_temperature > 35) eta *= 0.85;
  else if (avg_temperature > 30) eta *= 0.92;
  else if (avg_temperature < -10) eta *= 0.80;
  
  // Humidity degradation
  if (avg_humidity > 80) eta *= 0.88;
  else if (avg_humidity > 65) eta *= 0.94;
  
  // Freeze-thaw degradation
  eta *= Math.max(0.5, 1 - freeze_thaw_cycles * 0.003);
  
  // Height/floor factor (taller = more risk)
  eta *= Math.max(0.6, 1 - floors * 0.008);
  
  // Load combination
  const lcf = loadCombinationFactor(dead_load, live_load, seismic_zone, wind_speed);
  eta /= Math.pow(lcf / 2.5, 0.5); // normalize against base load
  
  const startYear = new Date().getFullYear();
  const probabilityCurve = [];
  
  // Risk thresholds
  const THRESHOLD_WATCH = 0.05;     // 5% - watch
  const THRESHOLD_WARNING = 0.15;   // 15% - warning
  const THRESHOLD_DANGER = 0.30;    // 30% - danger
  const THRESHOLD_CRITICAL = 0.50;  // 50% - critical
  
  let watchYear = null;
  let warningYear = null;
  let dangerYear = null;
  let criticalYear = null;

  for (let year = 0; year <= prediction_years; year++) {
    const totalAge = age_years + year;
    const probability = weibullCDF(totalAge, weibull.beta, eta);
    
    // Miner's cumulative damage contribution
    const minersDmg = Math.min(minersDamage(totalAge, 365, eta * 365) * 0.1, 0.3);
    
    // Combined probability (capped at 0.99)
    const combinedProb = Math.min(probability + minersDmg * (1 - probability), 0.99);
    
    // Determine risk level
    let riskLevel = 'safe';
    if (combinedProb >= THRESHOLD_CRITICAL) riskLevel = 'critical';
    else if (combinedProb >= THRESHOLD_DANGER) riskLevel = 'danger';
    else if (combinedProb >= THRESHOLD_WARNING) riskLevel = 'warning';
    else if (combinedProb >= THRESHOLD_WATCH) riskLevel = 'watch';
    
    // Track threshold crossings
    if (!watchYear && combinedProb >= THRESHOLD_WATCH) watchYear = startYear + year;
    if (!warningYear && combinedProb >= THRESHOLD_WARNING) warningYear = startYear + year;
    if (!dangerYear && combinedProb >= THRESHOLD_DANGER) dangerYear = startYear + year;
    if (!criticalYear && combinedProb >= THRESHOLD_CRITICAL) criticalYear = startYear + year;

    probabilityCurve.push({
      year: startYear + year,
      yearIndex: year,
      totalAge,
      probability: Math.round(combinedProb * 10000) / 10000,
      percentProbability: Math.round(combinedProb * 10000) / 100,
      riskLevel,
      minersDamage: Math.round(minersDmg * 10000) / 10000,
      weibullComponent: Math.round(probability * 10000) / 10000
    });
  }

  // Calculate overall risk score (0-100)
  const currentProb = probabilityCurve[0].probability;
  const fiveYearProb = probabilityCurve[Math.min(5, prediction_years)]?.probability || currentProb;
  const riskScore = Math.round(
    (currentProb * 40 + fiveYearProb * 35 + (floors / 30) * 15 + (SEISMIC_FACTORS[seismic_zone] || 0.1) * 10 / 0.35) * 100
  ) / 100;

  return {
    probabilityCurve,
    riskScore: Math.min(riskScore, 100),
    riskLevel: riskScore > 70 ? 'critical' : riskScore > 50 ? 'high' : riskScore > 25 ? 'moderate' : 'low',
    characteristicLife: Math.round(eta * 10) / 10,
    thresholds: {
      watchYear,
      warningYear,
      dangerYear,
      criticalYear
    },
    weibullParams: { beta: weibull.beta, eta: Math.round(eta * 10) / 10 }
  };
}

module.exports = { predictCollapseProbability, WEIBULL_PARAMS, SEISMIC_FACTORS };
