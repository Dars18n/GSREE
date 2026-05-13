/**
 * Crack Growth Prediction Engine
 * Based on Paris' Law: da/dN = C × (ΔK)^m
 * 
 * Where:
 *   da/dN = crack growth rate per cycle
 *   C, m  = material constants
 *   ΔK    = stress intensity factor range
 */

// Material constants for Paris' Law
const MATERIAL_CONSTANTS = {
  concrete: { C: 3.0e-10, m: 3.1, threshold_K: 0.5, fracture_toughness: 1.5 },
  steel:    { C: 6.9e-12, m: 3.0, threshold_K: 5.0, fracture_toughness: 50.0 },
  wood:     { C: 1.0e-8,  m: 2.5, threshold_K: 0.3, fracture_toughness: 1.0 },
  masonry:  { C: 5.0e-10, m: 3.3, threshold_K: 0.3, fracture_toughness: 0.8 },
  composite:{ C: 1.5e-11, m: 2.8, threshold_K: 2.0, fracture_toughness: 30.0 }
};

// Cycles per year based on load type
const ANNUAL_CYCLES = {
  residential: 365 * 50,     // daily load cycles
  commercial:  365 * 200,    // higher traffic
  industrial:  365 * 500,    // machinery vibrations
  bridge:      365 * 2000,   // vehicle crossings
  dam:         365 * 10,     // seasonal load
  tower:       365 * 100     // wind sway cycles
};

/**
 * Calculate stress intensity factor
 * K = σ × √(π × a) × Y(a/W)
 */
function stressIntensityFactor(stress, crackLength, geometryFactor = 1.12) {
  return stress * Math.sqrt(Math.PI * crackLength * 1e-3) * geometryFactor;
}

/**
 * Temperature correction factor
 * Higher temperatures accelerate crack growth in most materials
 */
function temperatureFactor(avgTemp, material) {
  const refTemp = 20; // reference temperature in °C
  const delta = avgTemp - refTemp;
  
  const sensitivity = {
    concrete: 0.008,
    steel: 0.005,
    wood: 0.012,
    masonry: 0.007,
    composite: 0.004
  };

  return 1 + sensitivity[material] * delta;
}

/**
 * Humidity correction factor
 * Moisture accelerates degradation especially in concrete and wood
 */
function humidityFactor(avgHumidity, material) {
  const humiditySensitivity = {
    concrete: 0.006,
    steel: 0.008,    // rust acceleration
    wood: 0.015,     // very sensitive
    masonry: 0.005,
    composite: 0.002
  };

  const refHumidity = 50;
  return 1 + humiditySensitivity[material] * (avgHumidity - refHumidity);
}

/**
 * Predict crack growth over time
 * @param {Object} params - Input parameters
 * @returns {Object} Timeline data with crack lengths
 */
function predictCrackGrowth(params) {
  const {
    material_type = 'concrete',
    building_type = 'residential',
    initial_crack_length = 0.5, // mm
    dead_load = 5.0,            // kN/m²
    live_load = 2.0,            // kN/m²
    age_years = 0,
    prediction_years = 50,
    avg_temperature = 25,
    avg_humidity = 50,
    freeze_thaw_cycles = 0
  } = params;

  const mat = MATERIAL_CONSTANTS[material_type];
  const annualCycles = ANNUAL_CYCLES[building_type] || ANNUAL_CYCLES.residential;
  
  // Calculate applied stress (simplified)
  const totalLoad = dead_load + live_load;
  const stressRange = totalLoad * 0.1; // MPa (simplified conversion)
  
  // Environmental correction factors
  const tempFactor = temperatureFactor(avg_temperature, material_type);
  const humFactor = humidityFactor(avg_humidity, material_type);
  const freezeThawFactor = 1 + (freeze_thaw_cycles * 0.002);
  const envFactor = tempFactor * humFactor * freezeThawFactor;

  // Simulate aging effect on initial crack
  let currentCrackLength = initial_crack_length;
  if (age_years > 0) {
    // Account for existing degradation
    currentCrackLength += age_years * 0.02 * envFactor;
  }

  const timeline = [];
  const startYear = new Date().getFullYear();
  
  for (let year = 0; year <= prediction_years; year++) {
    const deltaK = stressIntensityFactor(stressRange, currentCrackLength);
    
    // Paris' Law growth rate with environmental correction
    let growthRate = mat.C * Math.pow(Math.max(deltaK, mat.threshold_K * 0.1), mat.m);
    growthRate *= envFactor;
    
    // Age-dependent acceleration (structures degrade faster as they age)
    const ageFactor = 1 + 0.01 * (age_years + year);
    growthRate *= ageFactor;
    
    // Critical check
    const isCritical = currentCrackLength > (initial_crack_length * 20) || 
                       deltaK > mat.fracture_toughness * 0.8;

    timeline.push({
      year: startYear + year,
      yearIndex: year,
      crackLength: Math.round(currentCrackLength * 1000) / 1000,  // mm, 3 decimal places
      growthRate: Math.round(growthRate * annualCycles * 1e6) / 1e6,  // mm per year
      stressIntensity: Math.round(deltaK * 1000) / 1000,
      isCritical
    });

    // Update crack length for next year
    currentCrackLength += growthRate * annualCycles;
    
    // Cap at a realistic maximum
    if (currentCrackLength > 500) {
      currentCrackLength = 500;
    }
  }

  return {
    timeline,
    initialCrack: initial_crack_length,
    finalCrack: timeline[timeline.length - 1].crackLength,
    criticalYear: timeline.find(t => t.isCritical)?.year || null,
    materialConstants: mat,
    environmentalFactor: Math.round(envFactor * 1000) / 1000
  };
}

module.exports = { predictCrackGrowth, MATERIAL_CONSTANTS, ANNUAL_CYCLES };
