const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const seed = async () => {
  try {
    const userId = 3; // Based on your terminal logs showing User 3

    console.log('Seeding test data for AI Study Path...');

    // 1. Ensure courses exist
    const course1 = await pool.query(
      "INSERT INTO student_courses (user_id, name, description) VALUES ($1, 'Advanced Calculus', 'Complex mathematical analysis') RETURNING id",
      [userId]
    );
    const course2 = await pool.query(
      "INSERT INTO student_courses (user_id, name, description) VALUES ($1, 'Data Structures', 'Algorithm design and analysis') RETURNING id",
      [userId]
    );
    const course3 = await pool.query(
      "INSERT INTO student_courses (user_id, name, description) VALUES ($1, 'English Literature', 'Classical literature study') RETURNING id",
      [userId]
    );

    const mathId = course1.rows[0].id;
    const csId = course2.rows[0].id;
    const engId = course3.rows[0].id;

    // 2. Add Assignments with different deadlines
    // Urgent & Important
    await pool.query(
      "INSERT INTO student_assignments (user_id, title, course, course_id, due_date, status, priority) VALUES ($1, $2, $3, $4, CURRENT_DATE + INTERVAL '1 day', 'Not Started', 'high')",
      [userId, 'Final Calculus Set', 'Advanced Calculus', mathId]
    );

    // High Priority
    await pool.query(
      "INSERT INTO student_assignments (user_id, title, course, course_id, due_date, status, priority) VALUES ($1, $2, $3, $4, CURRENT_DATE + INTERVAL '3 days', 'Not Started', 'medium')",
      [userId, 'Binary Tree Implementation', 'Data Structures', csId]
    );

    // Normal Priority
    await pool.query(
      "INSERT INTO student_assignments (user_id, title, course, course_id, due_date, status, priority) VALUES ($1, $2, $3, $4, CURRENT_DATE + INTERVAL '10 days', 'Not Started', 'low')",
      [userId, 'Poetry Analysis', 'English Literature', engId]
    );

    // 3. Add Quiz results (Mathematics is hard, English is easy)
    await pool.query(
      "INSERT INTO quizzes (user_id, course_id, title, score, status, total_marks, num_questions, question_types, content_ids) VALUES ($1, $2, 'Calculus Quiz 1', 45, 'completed', 100, 5, 'mcq', '[]')",
      [userId, mathId]
    );
    await pool.query(
      "INSERT INTO quizzes (user_id, course_id, title, score, status, total_marks, num_questions, question_types, content_ids) VALUES ($1, $2, 'English Vocab Test', 95, 'completed', 100, 5, 'mcq', '[]')",
      [userId, engId]
    );

    console.log('Test data seeded successfully!');
    process.exit(0);
  } catch (err) {
    console.error('Seeding error:', err);
    process.exit(1);
  }
};

seed();
