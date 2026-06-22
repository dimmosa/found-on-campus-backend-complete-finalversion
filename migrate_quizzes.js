const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const migrate = async () => {
  try {
    console.log('Creating "quizzes" table...');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS quizzes (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        course_id INTEGER REFERENCES student_courses(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        content_ids JSONB DEFAULT '[]',
        num_questions INTEGER NOT NULL,
        question_types VARCHAR(100) NOT NULL,
        status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'completed'
        score INTEGER DEFAULT 0,
        total_marks INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    console.log('Creating "quiz_questions" table...');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS quiz_questions (
        id SERIAL PRIMARY KEY,
        quiz_id INTEGER REFERENCES quizzes(id) ON DELETE CASCADE,
        question TEXT NOT NULL,
        type VARCHAR(50) NOT NULL, -- 'mcq', 'short'
        options JSONB, -- For MCQ: ["Option A", "Option B", ...]
        correct_answer TEXT NOT NULL,
        student_answer TEXT,
        is_correct BOOLEAN,
        marks INTEGER DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    console.log('Migration successful: Quiz tables created.');
    process.exit(0);
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  }
};

migrate();
