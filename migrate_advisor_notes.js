const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const migrate = async () => {
  try {
    console.log('Creating "advisor_student_notes" table...');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS advisor_student_notes (
        id SERIAL PRIMARY KEY,
        advisor_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        student_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        content TEXT DEFAULT '',
        meeting_notes TEXT DEFAULT '',
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(advisor_id, student_id)
      );
    `);

    console.log('Migration successful: Advisor student notes table created.');
    process.exit(0);
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  }
};

migrate();
