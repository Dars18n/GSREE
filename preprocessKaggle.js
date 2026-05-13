/**
 * Kaggle Dataset Preprocessor for GSREE
 * 
 * Converts the "Richter's Predictor: Modeling Earthquake Damage" dataset
 * from Kaggle into the format needed by our Random Forest training pipeline.
 * 
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * HOW TO USE:
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * 
 * 1. Go to: https://www.kaggle.com/competitions/richters-predictor-modeling-earthquake-damage/data
 * 2. Download these two files:
 *      - train_values.csv
 *      - train_labels.csv
 * 3. Place both files in: engine/ml/data/
 * 4. Run: npm run ml:preprocess
 * 5. Then train: npm run ml:train
 * 
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * 
 * Kaggle Dataset Info:
 *   - 260,601 buildings from 2015 Nepal Gorkha earthquake
 *   - Features: floors, age, material type, foundation, location, etc.
 *   - Target: damage_grade (1=low, 2=medium, 3=almost_destroyed)
 *   
 * This script:
 *   1. Reads & merges both CSV files
 *   2. Maps Kaggle features → GSREE feature format
 *   3. Subsamples to 3000 rows (for training speed)
 *   4. Saves as earthquake_building_damage.csv
 */

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const VALUES_FILE = path.join(DATA_DIR, 'train_values.csv');
const LABELS_FILE = path.join(DATA_DIR, 'train_labels.csv');
const OUTPUT_FILE = path.join(DATA_DIR, 'earthquake_building_damage.csv');
const SAMPLE_SIZE = 3000; // How many rows to use (full dataset is 260K)

// ========================================
// CSV PARSING (no external dependency)
// ========================================

function parseCSV(filepath) {
  const raw = fs.readFileSync(filepath, 'utf8');
  const lines = raw.trim().split('\n');
  const headers = lines[0].split(',').map(h => h.trim());

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(',').map(v => v.trim());
    if (values.length !== headers.length) continue;
    const row = {};
    headers.forEach((h, idx) => row[h] = values[idx]);
    rows.push(row);
  }
  return { headers, rows };
}

// ========================================
// FEATURE MAPPING: Kaggle → GSREE
// ========================================

/**
 * Determine material_type (0-4) from Kaggle superstructure flags
 * 0=concrete, 1=steel, 2=wood, 3=masonry, 4=composite
 */
function mapMaterialType(row) {
  if (row.has_superstructure_rc_engineered === '1') return 0; // Reinforced concrete (engineered)
  if (row.has_superstructure_rc_non_engineered === '1') return 0; // RC non-engineered → still concrete
  if (row.has_superstructure_cement_mortar_brick === '1') return 3; // Masonry
  if (row.has_superstructure_cement_mortar_stone === '1') return 3; // Masonry
  if (row.has_superstructure_timber === '1') return 2; // Wood
  if (row.has_superstructure_bamboo === '1') return 2; // Wood (bamboo)
  if (row.has_superstructure_mud_mortar_brick === '1') return 3; // Masonry
  if (row.has_superstructure_mud_mortar_stone === '1') return 3; // Masonry
  if (row.has_superstructure_stone_flag === '1') return 3; // Masonry
  if (row.has_superstructure_adobe_mud === '1') return 3; // Masonry (adobe)
  if (row.has_superstructure_other === '1') return 4; // Composite/Other
  return 3; // Default: masonry (most common in Nepal)
}

/**
 * Map geo_level_1_id to seismic zone (1-5)
 * Nepal is in high seismic zone. We distribute across zones based on location.
 */
function mapSeismicZone(geoLevel1) {
  const id = parseInt(geoLevel1) || 0;
  // Nepal's districts vary from moderate to very high seismic risk
  // Map the 31 geo_level_1 IDs to zones 2-5
  if (id <= 6) return 5;  // Very high (epicenter area)
  if (id <= 12) return 4; // High
  if (id <= 20) return 3; // Moderate-High
  if (id <= 25) return 2; // Moderate
  return 3; // Default moderate-high
}

/**
 * Estimate dead load from area and height percentages
 * Dead load = self-weight of structure (kN/m²)
 */
function estimateDeadLoad(row) {
  const area = parseInt(row.area_percentage) || 10;
  const height = parseInt(row.height_percentage) || 5;
  // Approximate: denser/taller structures → higher dead load
  const base = 3.0 + (area / 100) * 8 + (height / 100) * 5;
  return Math.round(Math.max(2, Math.min(20, base)) * 10) / 10;
}

/**
 * Estimate live load from building usage
 */
function estimateLiveLoad(row) {
  const families = parseInt(row.count_families) || 1;
  // More families → more occupancy load
  const base = 1.5 + families * 0.5;
  return Math.round(Math.max(1, Math.min(12, base)) * 10) / 10;
}

/**
 * Map climate based on geographic location (Nepal context)
 * 0=tropical, 1=arid, 2=temperate, 3=cold, 4=polar
 */
function mapClimate(row) {
  const height = parseInt(row.height_percentage) || 5;
  const geoLevel1 = parseInt(row.geo_level_1_id) || 15;
  // Higher altitude regions → colder climate
  if (geoLevel1 <= 5) return 3;  // Mountain regions → cold
  if (geoLevel1 <= 15) return 2; // Mid-hills → temperate
  return 0; // Terai → tropical
}

/**
 * Convert one Kaggle row → GSREE format row
 */
function convertRow(valuesRow, damageGrade, id) {
  const climate = mapClimate(valuesRow);
  const floors = parseInt(valuesRow.count_floors_pre_eq) || 1;
  const age = parseInt(valuesRow.age) || 0;

  return {
    building_id: id,
    count_floors: Math.min(floors, 200),
    age_years: Math.min(age, 200),
    material_type: mapMaterialType(valuesRow),
    building_type: 0, // Residential (Richter dataset is residential buildings)
    dead_load_kn: estimateDeadLoad(valuesRow),
    live_load_kn: estimateLiveLoad(valuesRow),
    seismic_zone: mapSeismicZone(valuesRow.geo_level_1_id),
    wind_speed_kmh: 30 + Math.floor(Math.random() * 50), // Nepal avg wind
    climate_zone: climate,
    avg_temperature_c: climate === 0 ? 28 : climate === 2 ? 18 : climate === 3 ? 8 : 20,
    avg_humidity_pct: climate === 0 ? 75 : climate === 2 ? 55 : climate === 3 ? 45 : 60,
    annual_rainfall_mm: climate === 0 ? 2000 : climate === 2 ? 1200 : climate === 3 ? 800 : 1500,
    freeze_thaw_cycles: climate === 3 ? 40 : climate === 2 ? 5 : 0,
    initial_crack_mm: Math.round((0.2 + age * 0.03 + (damageGrade - 1) * 0.8) * 10) / 10,
    damage_grade: damageGrade
  };
}

// ========================================
// MAIN PREPROCESSING PIPELINE
// ========================================

function main() {
  console.log();
  console.log('╔══════════════════════════════════════════════════════════╗');
  console.log('║  📥 GSREE Kaggle Dataset Preprocessor                  ║');
  console.log('║  Dataset: Richter\'s Predictor (Earthquake Damage)      ║');
  console.log('╚══════════════════════════════════════════════════════════╝');
  console.log();

  // Check if Kaggle files exist
  if (!fs.existsSync(VALUES_FILE)) {
    console.error('❌ File not found: train_values.csv');
    console.error('');
    console.error('Please download the dataset from Kaggle:');
    console.error('  https://www.kaggle.com/competitions/richters-predictor-modeling-earthquake-damage/data');
    console.error('');
    console.error('Download these files and place them in:');
    console.error(`  ${DATA_DIR}`);
    console.error('');
    console.error('Required files:');
    console.error('  ├── train_values.csv   (building features)');
    console.error('  └── train_labels.csv   (damage grades)');
    process.exit(1);
  }

  if (!fs.existsSync(LABELS_FILE)) {
    console.error('❌ File not found: train_labels.csv');
    console.error(`   Place it in: ${DATA_DIR}`);
    process.exit(1);
  }

  // Step 1: Parse CSVs
  console.log('Step 1: Reading Kaggle CSV files...');
  const { rows: valuesRows } = parseCSV(VALUES_FILE);
  const { rows: labelsRows } = parseCSV(LABELS_FILE);
  console.log(`  train_values.csv: ${valuesRows.length} rows`);
  console.log(`  train_labels.csv: ${labelsRows.length} rows`);

  // Step 2: Build label lookup
  console.log('\nStep 2: Merging features + labels...');
  const labelMap = {};
  labelsRows.forEach(row => {
    labelMap[row.building_id] = parseInt(row.damage_grade);
  });

  // Step 3: Merge and filter
  const merged = valuesRows
    .filter(row => labelMap[row.building_id] !== undefined)
    .map(row => ({ ...row, damage_grade: labelMap[row.building_id] }));
  console.log(`  Merged: ${merged.length} rows`);

  // Step 4: Stratified subsample
  console.log(`\nStep 3: Stratified subsampling to ${SAMPLE_SIZE} rows...`);
  
  // Group by damage_grade
  const byGrade = { 1: [], 2: [], 3: [] };
  merged.forEach(row => {
    if (byGrade[row.damage_grade]) byGrade[row.damage_grade].push(row);
  });

  // Proportional sampling
  const totalForSample = SAMPLE_SIZE;
  const sampled = [];
  
  for (const grade of [1, 2, 3]) {
    const pool = byGrade[grade];
    const proportion = pool.length / merged.length;
    const count = Math.round(totalForSample * proportion);
    
    // Shuffle and take count
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    sampled.push(...pool.slice(0, count));
  }

  console.log('  Distribution after sampling:');
  const counts = { 1: 0, 2: 0, 3: 0 };
  sampled.forEach(s => counts[s.damage_grade]++);
  console.log(`    Grade 1 (Low):    ${counts[1]} (${(counts[1] / sampled.length * 100).toFixed(1)}%)`);
  console.log(`    Grade 2 (Medium): ${counts[2]} (${(counts[2] / sampled.length * 100).toFixed(1)}%)`);
  console.log(`    Grade 3 (High):   ${counts[3]} (${(counts[3] / sampled.length * 100).toFixed(1)}%)`);

  // Step 5: Convert to GSREE format
  console.log('\nStep 4: Converting to GSREE feature format...');
  const converted = sampled.map((row, i) => convertRow(row, row.damage_grade, i + 1));

  // Step 6: Save CSV
  console.log('\nStep 5: Saving processed dataset...');
  const headers = Object.keys(converted[0]).join(',');
  const csvRows = converted.map(r => Object.values(r).join(','));
  const csv = [headers, ...csvRows].join('\n');

  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(OUTPUT_FILE, csv, 'utf8');

  const fileSizeKB = (Buffer.byteLength(csv) / 1024).toFixed(1);
  console.log(`\n✅ Preprocessed dataset saved!`);
  console.log(`   Output: ${OUTPUT_FILE}`);
  console.log(`   Size: ${fileSizeKB} KB`);
  console.log(`   Samples: ${sampled.length}`);
  console.log(`   Features: 14`);
  console.log(`   Source: Kaggle Richter's Predictor (Nepal Earthquake 2015)`);
  console.log();
  console.log('Next step: Run "npm run ml:train" to train the models.');
  console.log();
}

main();
