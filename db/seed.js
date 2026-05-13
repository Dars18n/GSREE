const mysql = require('mysql2/promise');
const { v4: uuidv4 } = require('uuid');
require('dotenv').config();

async function seedDatabase() {
  console.log('🌱 Seeding GSREE database with sample data...\n');

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'gsree_db'
  });

  // Sample buildings
  const buildings = [
    { id: uuidv4(), name: 'Sunrise Apartments', building_type: 'residential', age_years: 25, floors: 8, location: 'Mumbai, India' },
    { id: uuidv4(), name: 'TechPark Tower', building_type: 'commercial', age_years: 15, floors: 20, location: 'Bangalore, India' },
    { id: uuidv4(), name: 'Mumbai-Pune Expressway Bridge #47', building_type: 'bridge', age_years: 22, floors: 1, location: 'Maharashtra, India' },
    { id: uuidv4(), name: 'Heritage Cotton Mill', building_type: 'industrial', age_years: 65, floors: 4, location: 'Ahmedabad, India' },
    { id: uuidv4(), name: 'Civic Center', building_type: 'commercial', age_years: 35, floors: 12, location: 'Delhi, India' }
  ];

  for (const b of buildings) {
    await connection.execute(
      'INSERT INTO buildings (id, name, building_type, age_years, floors, location) VALUES (?, ?, ?, ?, ?, ?)',
      [b.id, b.name, b.building_type, b.age_years, b.floors, b.location]
    );
  }
  console.log(`✅ Inserted ${buildings.length} sample buildings`);

  await connection.end();
  console.log('\n🎉 Seeding complete!');
}

seedDatabase().catch(err => {
  console.error('❌ Seeding failed:', err.message);
  console.log('\n💡 Run "npm run db:setup" first to create tables.');
  process.exit(1);
});
