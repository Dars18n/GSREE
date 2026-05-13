const mysql = require('mysql2/promise');
require('dotenv').config();

async function setupDatabase() {
  console.log('🔧 Setting up GSREE database...\n');

  // Connect without database first to create it
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'darshan1810'
  });

  const dbName = process.env.DB_NAME || 'gsree_db';

  // Create database
  await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
  await connection.query(`USE \`${dbName}\``);
  console.log(`✅ Database "${dbName}" created/verified`);

  // Create buildings table
  await connection.query(`
    CREATE TABLE IF NOT EXISTS buildings (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      building_type ENUM('residential', 'commercial', 'industrial', 'bridge', 'dam', 'tower') NOT NULL,
      age_years INT NOT NULL,
      floors INT DEFAULT 1,
      location VARCHAR(255),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  console.log('✅ Table "buildings" created');

  // Create analyses table
  await connection.query(`
    CREATE TABLE IF NOT EXISTS analyses (
      id VARCHAR(36) PRIMARY KEY,
      building_id VARCHAR(36) NOT NULL,
      material_type ENUM('concrete', 'steel', 'wood', 'masonry', 'composite') NOT NULL,
      dead_load FLOAT NOT NULL COMMENT 'in kN/m²',
      live_load FLOAT NOT NULL COMMENT 'in kN/m²',
      seismic_zone ENUM('I', 'II', 'III', 'IV', 'V') DEFAULT 'II',
      wind_speed FLOAT DEFAULT 0 COMMENT 'in km/h',
      climate_zone ENUM('tropical', 'arid', 'temperate', 'cold', 'polar') DEFAULT 'temperate',
      avg_temperature FLOAT DEFAULT 25 COMMENT 'in °C',
      avg_humidity FLOAT DEFAULT 50 COMMENT 'in percentage',
      annual_rainfall FLOAT DEFAULT 800 COMMENT 'in mm',
      freeze_thaw_cycles INT DEFAULT 0,
      initial_crack_length FLOAT DEFAULT 0.5 COMMENT 'in mm',
      prediction_years INT DEFAULT 50,
      risk_score FLOAT,
      risk_level ENUM('low', 'moderate', 'high', 'critical') DEFAULT 'low',
      crack_growth_data JSON,
      collapse_probability_data JSON,
      reinforcement_data JSON,
      weather_impact_data JSON,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (building_id) REFERENCES buildings(id) ON DELETE CASCADE
    )
  `);
  console.log('✅ Table "analyses" created');

  // Create reinforcement_suggestions table
  await connection.query(`
    CREATE TABLE IF NOT EXISTS reinforcement_suggestions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      analysis_id VARCHAR(36) NOT NULL,
      method VARCHAR(255) NOT NULL,
      description TEXT,
      urgency ENUM('low', 'medium', 'high', 'critical') NOT NULL,
      estimated_cost VARCHAR(100),
      effectiveness_rating FLOAT COMMENT '0-100 scale',
      priority_rank INT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (analysis_id) REFERENCES analyses(id) ON DELETE CASCADE
    )
  `);
  console.log('✅ Table "reinforcement_suggestions" created');

  // Create indexes
  await connection.query(`
    CREATE INDEX IF NOT EXISTS idx_analyses_building ON analyses(building_id)
  `).catch(() => {});
  await connection.query(`
    CREATE INDEX IF NOT EXISTS idx_analyses_risk ON analyses(risk_level)
  `).catch(() => {});
  await connection.query(`
    CREATE INDEX IF NOT EXISTS idx_reinforcement_analysis ON reinforcement_suggestions(analysis_id)
  `).catch(() => {});
  console.log('✅ Indexes created');

  await connection.end();
  console.log('\n🎉 Database setup complete!');
}

setupDatabase().catch(err => {
  console.error('❌ Database setup failed:', err.message);
  console.log('\n💡 Make sure MySQL is running and credentials in .env are correct.');
  process.exit(1);
});
