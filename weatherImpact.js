/**
 * Weather Impact Engine
 * Models environmental degradation factors:
 *   - Temperature cycling
 *   - Humidity & moisture
 *   - Freeze-thaw cycles
 *   - UV degradation
 *   - Rainfall erosion
 *   - Corrosion rates
 */

// Climate zone baseline degradation rates (% per year)
const CLIMATE_DEGRADATION = {
  tropical:  { base: 1.8, humidity: 0.85, temp: 0.6, uv: 0.9 },
  arid:      { base: 1.2, humidity: 0.2,  temp: 0.9, uv: 1.2 },
  temperate: { base: 1.0, humidity: 0.5,  temp: 0.4, uv: 0.5 },
  cold:      { base: 1.5, humidity: 0.4,  temp: 0.3, uv: 0.3 },
  polar:     { base: 1.8, humidity: 0.3,  temp: 0.2, uv: 0.2 }
};

// Material susceptibility to weather (multiplier)
const MATERIAL_WEATHER_SENSITIVITY = {
  concrete:  { moisture: 1.2, temperature: 0.8, freeze: 1.5, uv: 0.3, corrosion: 0.5 },
  steel:     { moisture: 1.5, temperature: 0.6, freeze: 0.3, uv: 0.2, corrosion: 2.0 },
  wood:      { moisture: 2.0, temperature: 0.5, freeze: 0.8, uv: 1.0, corrosion: 0.1 },
  masonry:   { moisture: 1.3, temperature: 0.7, freeze: 1.8, uv: 0.2, corrosion: 0.3 },
  composite: { moisture: 0.5, temperature: 0.4, freeze: 0.4, uv: 0.8, corrosion: 0.1 }
};

/**
 * Corrosion rate model (Feliu model variant)
 * Rate = k × RH^n × exp(-Q/RT) × pollution_factor
 */
function corrosionRate(humidity, temperature, material) {
  const k = { concrete: 0.02, steel: 0.08, wood: 0.01, masonry: 0.015, composite: 0.005 };
  const n = 2.5;
  const Q = 3000; // activation energy (simplified)
  const R = 8.314;
  const T = temperature + 273.15; // Kelvin
  
  const rate = k[material] * Math.pow(humidity / 100, n) * Math.exp(-Q / (R * T));
  return Math.round(rate * 10000) / 10000; // mm/year
}

/**
 * Freeze-thaw damage model
 * Damage increases exponentially with number of cycles
 */
function freezeThawDamage(cycles, material, years) {
  const sensitivity = MATERIAL_WEATHER_SENSITIVITY[material]?.freeze || 1.0;
  const cumulativeDamage = sensitivity * cycles * years * 0.0001;
  return Math.min(cumulativeDamage, 1.0); // normalized 0-1
}

/**
 * Calculate comprehensive weather impact
 * @param {Object} params - Weather and material parameters
 * @returns {Object} Weather impact analysis
 */
function calculateWeatherImpact(params) {
  const {
    material_type = 'concrete',
    climate_zone = 'temperate',
    avg_temperature = 25,
    avg_humidity = 50,
    annual_rainfall = 800,
    freeze_thaw_cycles = 0,
    prediction_years = 50,
    age_years = 0
  } = params;

  const climate = CLIMATE_DEGRADATION[climate_zone];
  const matSensitivity = MATERIAL_WEATHER_SENSITIVITY[material_type];
  
  // Calculate individual impact scores (0-100)
  const moistureImpact = Math.min(
    (avg_humidity / 100) * matSensitivity.moisture * climate.humidity * 50,
    100
  );
  
  const temperatureImpact = Math.min(
    (Math.abs(avg_temperature - 20) / 30) * matSensitivity.temperature * climate.temp * 50,
    100
  );
  
  const freezeThawImpact = Math.min(
    freeze_thaw_cycles * matSensitivity.freeze * 0.5,
    100
  );
  
  const uvImpact = Math.min(
    matSensitivity.uv * climate.uv * 30,
    100
  );
  
  const rainfallImpact = Math.min(
    (annual_rainfall / 2000) * matSensitivity.moisture * 40,
    100
  );
  
  const corrRate = corrosionRate(avg_humidity, avg_temperature, material_type);
  const corrosionImpact = Math.min(corrRate * matSensitivity.corrosion * 500, 100);
  
  // Overall weather degradation multiplier
  const overallMultiplier = (
    moistureImpact * 0.25 +
    temperatureImpact * 0.15 +
    freezeThawImpact * 0.20 +
    uvImpact * 0.10 +
    rainfallImpact * 0.15 +
    corrosionImpact * 0.15
  ) / 50;

  // Year-by-year degradation timeline
  const degradationTimeline = [];
  const startYear = new Date().getFullYear();
  let cumulativeDegradation = age_years * climate.base * overallMultiplier * 0.01;

  for (let year = 0; year <= prediction_years; year++) {
    const annualRate = climate.base * overallMultiplier * (1 + 0.005 * (age_years + year));
    cumulativeDegradation += annualRate * 0.01;
    
    degradationTimeline.push({
      year: startYear + year,
      yearIndex: year,
      annualDegradationRate: Math.round(annualRate * 100) / 100,
      cumulativeDegradation: Math.round(Math.min(cumulativeDegradation, 1.0) * 10000) / 10000,
      percentDegraded: Math.round(Math.min(cumulativeDegradation * 100, 100) * 100) / 100
    });
  }

  // Severity assessment
  const overallScore = Math.round(
    (moistureImpact + temperatureImpact + freezeThawImpact + uvImpact + rainfallImpact + corrosionImpact) / 6
  );

  return {
    impactScores: {
      moisture: Math.round(moistureImpact * 10) / 10,
      temperature: Math.round(temperatureImpact * 10) / 10,
      freezeThaw: Math.round(freezeThawImpact * 10) / 10,
      uvRadiation: Math.round(uvImpact * 10) / 10,
      rainfall: Math.round(rainfallImpact * 10) / 10,
      corrosion: Math.round(corrosionImpact * 10) / 10
    },
    overallScore,
    overallMultiplier: Math.round(overallMultiplier * 1000) / 1000,
    corrosionRate: corrRate,
    degradationTimeline,
    severity: overallScore > 70 ? 'severe' : overallScore > 45 ? 'moderate' : overallScore > 20 ? 'mild' : 'minimal',
    recommendations: generateWeatherRecommendations(material_type, { moistureImpact, temperatureImpact, freezeThawImpact, corrosionImpact })
  };
}

function generateWeatherRecommendations(material, impacts) {
  const recs = [];
  
  if (impacts.moistureImpact > 40) {
    recs.push({
      factor: 'Moisture',
      action: 'Apply waterproof membrane or sealant coating',
      priority: impacts.moistureImpact > 70 ? 'high' : 'medium'
    });
  }
  
  if (impacts.temperatureImpact > 35) {
    recs.push({
      factor: 'Temperature',
      action: 'Install thermal insulation or expansion joints',
      priority: impacts.temperatureImpact > 60 ? 'high' : 'medium'
    });
  }
  
  if (impacts.freezeThawImpact > 30) {
    recs.push({
      factor: 'Freeze-Thaw',
      action: material === 'concrete' ? 'Use air-entrained concrete for repairs' : 'Apply protective coating',
      priority: impacts.freezeThawImpact > 60 ? 'high' : 'medium'
    });
  }
  
  if (impacts.corrosionImpact > 30) {
    recs.push({
      factor: 'Corrosion',
      action: material === 'steel' ? 'Apply galvanized or epoxy coating' : 'Seal exposed reinforcement',
      priority: impacts.corrosionImpact > 60 ? 'high' : 'medium'
    });
  }
  
  return recs;
}

module.exports = { calculateWeatherImpact, CLIMATE_DEGRADATION, MATERIAL_WEATHER_SENSITIVITY };
