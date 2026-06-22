const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const migrate = async () => {
  try {
    console.log('Creating "student_courses" table...');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS student_courses (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    console.log('Creating "course_content" table...');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS course_content (
        id SERIAL PRIMARY KEY,
        course_id INTEGER REFERENCES student_courses(id) ON DELETE CASCADE,
        type VARCHAR(50) NOT NULL, -- 'note', 'image', 'pdf', 'word'
        title VARCHAR(255) NOT NULL,
        content TEXT, -- For notes
        file_url TEXT, -- For images, pdfs, word
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    console.log('Migration successful: Courses tables created.');
    process.exit(0);
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  }
};

migrate();
