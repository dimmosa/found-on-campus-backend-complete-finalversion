const db = require('../config/db');

const Quiz = {
  create: async ({ userId, courseId, title, contentIds, numQuestions, questionTypes, totalMarks }) => {
    const result = await db.query(
      `INSERT INTO quizzes (user_id, course_id, title, content_ids, num_questions, question_types, total_marks, status) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending') 
       RETURNING *`,
      [userId, courseId, title, JSON.stringify(contentIds), numQuestions, questionTypes, totalMarks]
    );
    return result.rows[0];
  },

  addQuestions: async (quizId, questions) => {
    const queries = questions.map(q => {
      return db.query(
        `INSERT INTO quiz_questions (quiz_id, question, type, options, correct_answer, marks) 
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [quizId, q.question, q.type, JSON.stringify(q.options || []), q.correct_answer, q.marks || 1]
      );
    });
    const results = await Promise.all(queries);
    return results.map(r => r.rows[0]);
  },

  findAllByUserId: async (userId) => {
    const result = await db.query(
      `SELECT q.*, c.name as course_name 
       FROM quizzes q 
       JOIN student_courses c ON q.course_id = c.id 
       WHERE q.user_id = $1 
       ORDER BY q.created_at DESC`,
      [userId]
    );
    return result.rows;
  },

  findById: async (id, userId) => {
    const quizResult = await db.query(
      `SELECT q.*, c.name as course_name 
       FROM quizzes q 
       JOIN student_courses c ON q.course_id = c.id 
       WHERE q.id = $1 AND q.user_id = $2`,
      [id, userId]
    );
    if (quizResult.rows.length === 0) return null;

    const questionsResult = await db.query(
      `SELECT * FROM quiz_questions WHERE quiz_id = $1 ORDER BY id ASC`,
      [id]
    );

    return {
      ...quizResult.rows[0],
      questions: questionsResult.rows
    };
  },

  submitQuiz: async (quizId, userId, score, answers) => {
    // Update quiz status and score
    await db.query(
      `UPDATE quizzes SET status = 'completed', score = $1, updated_at = CURRENT_TIMESTAMP 
       WHERE id = $2 AND user_id = $3`,
      [score, quizId, userId]
    );

    // Update individual questions with student answers and correctness
    const queries = answers.map(a => {
      return db.query(
        `UPDATE quiz_questions 
         SET student_answer = $1, is_correct = $2 
         WHERE id = $3 AND quiz_id = $4`,
        [a.student_answer, a.is_correct, a.questionId, quizId]
      );
    });
    await Promise.all(queries);

    return Quiz.findById(quizId, userId);
  }
};

module.exports = Quiz;
