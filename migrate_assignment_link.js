const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const migrate = async () => {
  try {
    console.log('Adding "course_id" column to "student_assignments" table...');
    await pool.query(`
      ALTER TABLE student_assignments 
      ADD COLUMN IF NOT EXISTS course_id INTEGER REFERENCES student_courses(id) ON DELETE SET NULL;
    `);

    console.log('Migration successful: course_id added to student_assignments.');
    process.exit(0);
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  }
};

migrate();
