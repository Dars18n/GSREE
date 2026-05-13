/**
 * Earthquake Building Damage Dataset Generator
 * 
 * Generates a Kaggle-style CSV dataset for training the Random Forest model.
 * Based on the structure of "Richter's Predictor: Modeling Earthquake Damage"
 * (https://www.kaggle.com/competitions/richters-predictor-modeling-earthquake-damage)
 * 
 * Features are adapted to match GSREE's structural analysis domain.
 * The damage_grade labels are assigned using realistic structural engineering
 * correlations between building properties and vulnerability.
 * 
 * Usage: node engine/ml/generateDataset.js
 */

const fs = require('fs');
const path = require('path');

// ========== CONFIGURATION ==========
const NUM_SAMPLES = 2000;
const OUTPUT_DIR = path.join(__dirname, 'data');
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'earthquake_building_damage.csv');

// ========== DISTRIBUTION HELPERS ==========

/**
 * Weighted random selection from a distribution
 * @param {Array} items - Array of [value, weight] pairs
 */
function weightedRandom(items) {
  const totalWeight = items.reduce((sum, [, w]) => sum + w, 0);
  let rand = Math.random() * totalWeight;
  for (const [value, weight] of items) {
    rand -= weight;
    if (rand <= 0) return value;
  }
  return items[items.length - 1][0];
}

/**
 * Random integer in range [min, max]
 */
function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Random float in range [min, max], rounded to decimals
 */
function randFloat(min, max, decimals = 1) {
  const val = min + Math.random() * (max - min);
  return Math.round(val * Math.pow(10, decimals)) / Math.pow(10, decimals);
}

/**
 * Normal distribution approximation (Box-Muller)
 */
function randNormal(mean, std) {
  const u1 = Math.random();
  const u2 = Math.random();
  return mean + std * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

// ========== SAMPLE GENERATION ==========

/**
 * Material weakness scores (higher = more vulnerable to damage)
 * 0=concrete, 1=steel, 2=wood, 3=masonry, 4=composite
 */
const MATERIAL_VULNERABILITY = [0.30, 0.10, 0.70, 0.55, 0.15];

/**
 * Building type risk multipliers
 * 0=residential, 1=commercial, 2=industrial, 3=bridge, 4=dam, 5=tower
 */
const BUILDING_TYPE_RISK = [1.0, 0.9, 1.1, 1.3, 0.8, 1.2];

/**
 * Generate a single building sample with realistic damage grade
 */
function generateSample(id) {
  // --- Building Properties ---
  const floors = weightedRandom([
    [1, 0.08], [2, 0.14], [3, 0.14], [4, 0.12], [5, 0.10],
    [6, 0.08], [7, 0.06], [8, 0.05], [9, 0.04], [10, 0.04],
    [12, 0.03], [15, 0.03], [18, 0.02], [20, 0.02], [25, 0.02],
    [30, 0.01], [40, 0.01], [50, 0.01]
  ]);

  const age = Math.max(0, Math.round(randNormal(30, 20)));
  const material = randInt(0, 4);
  const buildingType = weightedRandom([
    [0, 0.40], [1, 0.25], [2, 0.15], [3, 0.08], [4, 0.05], [5, 0.07]
  ]);

  // --- Load Data ---
  const deadLoad = randFloat(2.0, 20.0, 1);
  const liveLoad = randFloat(1.0, 12.0, 1);

  // --- Seismic & Wind ---
  const seismicZone = weightedRandom([
    [1, 0.15], [2, 0.30], [3, 0.25], [4, 0.20], [5, 0.10]
  ]);
  const windSpeed = randInt(0, 200);

  // --- Climate & Weather ---
  const climate = randInt(0, 4);
  const temperature = climate === 0 ? randFloat(25, 40) :
                      climate === 1 ? randFloat(20, 45) :
                      climate === 2 ? randFloat(10, 30) :
                      climate === 3 ? randFloat(-10, 15) :
                                      randFloat(-30, 5);
  const humidity = climate === 0 ? randFloat(60, 95) :
                   climate === 1 ? randFloat(10, 40) :
                   climate === 2 ? randFloat(40, 70) :
                   climate === 3 ? randFloat(30, 60) :
                                   randFloat(20, 50);
  const rainfall = climate === 0 ? randFloat(1500, 3000, 0) :
                   climate === 1 ? randFloat(50, 500, 0) :
                   climate === 2 ? randFloat(600, 1500, 0) :
                   climate === 3 ? randFloat(400, 1200, 0) :
                                   randFloat(100, 400, 0);
  const freezeThaw = climate >= 3 ? randInt(10, 150) : climate === 2 ? randInt(0, 30) : 0;

  // --- Initial Crack ---
  const initialCrack = randFloat(0.1, 5.0, 1);

  // ========== CALCULATE DAMAGE GRADE ==========
  // Uses realistic structural engineering correlations
  let damageScore = 0;

  // 1. Age factor (25 pts max) — exponential degradation
  damageScore += Math.min(25, (Math.pow(age / 100, 1.5)) * 30);

  // 2. Height/floors factor (15 pts max) — taller buildings more vulnerable
  damageScore += Math.min(15, (floors / 50) * 20);

  // 3. Material vulnerability (20 pts max)
  damageScore += MATERIAL_VULNERABILITY[material] * 25;

  // 4. Seismic zone risk (20 pts max) — non-linear
  damageScore += Math.pow(seismicZone / 5, 1.3) * 22;

  // 5. Load stress (10 pts max)
  damageScore += Math.min(10, ((deadLoad + liveLoad) / 32) * 12);

  // 6. Weather degradation (10 pts max)
  const weatherScore = (humidity / 100) * 3 + (freezeThaw / 150) * 3 + (temperature > 35 ? 2 : temperature < -10 ? 2 : 0);
  damageScore += Math.min(10, weatherScore);

  // 7. Building type risk
  damageScore *= BUILDING_TYPE_RISK[buildingType];

  // 8. Wind speed factor
  if (windSpeed > 100) damageScore += (windSpeed - 100) * 0.03;

  // 9. Existing crack severity
  if (initialCrack > 2) damageScore += (initialCrack - 2) * 2;

  // 10. Add controlled noise for realism
  damageScore += randNormal(0, 6);

  // Clamp to [0, 100]
  damageScore = Math.max(0, Math.min(100, damageScore));

  // Assign damage_grade (Kaggle-style: 1=low, 2=medium, 3=high)
  let damageGrade;
  if (damageScore < 30) damageGrade = 1;
  else if (damageScore < 60) damageGrade = 2;
  else damageGrade = 3;

  return {
    building_id: id,
    count_floors: floors,
    age_years: Math.min(age, 200),
    material_type: material,
    building_type: buildingType,
    dead_load_kn: deadLoad,
    live_load_kn: liveLoad,
    seismic_zone: seismicZone,
    wind_speed_kmh: windSpeed,
    climate_zone: climate,
    avg_temperature_c: temperature,
    avg_humidity_pct: Math.round(humidity),
    annual_rainfall_mm: Math.round(rainfall),
    freeze_thaw_cycles: freezeThaw,
    initial_crack_mm: initialCrack,
    damage_grade: damageGrade
  };
}

// ========== MAIN ==========

function main() {
  console.log('╔══════════════════════════════════════════════════════╗');
  console.log('║  📊 GSREE Earthquake Building Damage Dataset Gen    ║');
  console.log('║  Based on Richter\'s Predictor (Kaggle) structure    ║');
  console.log('╚══════════════════════════════════════════════════════╝');
  console.log();

  // Generate samples
  console.log(`Generating ${NUM_SAMPLES} building samples...`);
  const samples = [];
  for (let i = 0; i < NUM_SAMPLES; i++) {
    samples.push(generateSample(i + 1));
  }

  // Compute distribution stats
  const gradeCount = { 1: 0, 2: 0, 3: 0 };
  samples.forEach(s => gradeCount[s.damage_grade]++);

  console.log('\nDamage Grade Distribution:');
  console.log(`  Grade 1 (Low):      ${gradeCount[1]} (${(gradeCount[1] / NUM_SAMPLES * 100).toFixed(1)}%)`);
  console.log(`  Grade 2 (Medium):   ${gradeCount[2]} (${(gradeCount[2] / NUM_SAMPLES * 100).toFixed(1)}%)`);
  console.log(`  Grade 3 (High):     ${gradeCount[3]} (${(gradeCount[3] / NUM_SAMPLES * 100).toFixed(1)}%)`);

  // Write CSV
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  const headers = Object.keys(samples[0]).join(',');
  const rows = samples.map(s => Object.values(s).join(','));
  const csv = [headers, ...rows].join('\n');
  fs.writeFileSync(OUTPUT_FILE, csv, 'utf8');

  const fileSizeKB = (Buffer.byteLength(csv) / 1024).toFixed(1);
  console.log(`\n✅ Dataset saved to: ${OUTPUT_FILE}`);
  console.log(`   File size: ${fileSizeKB} KB`);
  console.log(`   Samples: ${NUM_SAMPLES}`);
  console.log(`   Features: ${Object.keys(samples[0]).length - 2} (excluding id and target)`);
  console.log(`   Target: damage_grade (1=low, 2=medium, 3=high)`);
}

main();
