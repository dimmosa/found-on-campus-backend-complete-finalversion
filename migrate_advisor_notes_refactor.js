const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const migrate = async () => {
  try {
    console.log('Refactoring "advisor_student_notes" table...');
    
    // Drop the old table if it exists to clean up the unique constraints
    await pool.query('DROP TABLE IF EXISTS advisor_student_notes CASCADE');

    await pool.query(`
      CREATE TABLE advisor_student_notes (
        id SERIAL PRIMARY KEY,
        owner_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        target_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        content TEXT DEFAULT '',
        meeting_notes TEXT DEFAULT '',
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(owner_id, target_id)
      );
    `);

    console.log('Migration successful: Flexible notes table created.');
    process.exit(0);
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  }
};

migrate();
