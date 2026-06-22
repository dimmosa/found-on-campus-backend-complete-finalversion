const db = require('../config/db');

const StudentAssignment = {
  findAllByUserId: async (userId) => {
    const result = await db.query(
      'SELECT * FROM student_assignments WHERE user_id = $1 ORDER BY due_date ASC',
      [userId]
    );
    return result.rows;
  },

  findById: async (id, userId) => {
    const result = await db.query(
      'SELECT * FROM student_assignments WHERE id = $1 AND user_id = $2',
      [id, userId]
    );
    return result.rows[0];
  },

  create: async (data) => {
    const { userId, title, course, courseId, dueDate, status, priority, aiBrief, effort, requirements, scheduledSlot, pdfUrl } = data;
    const result = await db.query(
      `INSERT INTO student_assignments 
       (user_id, title, course, course_id, due_date, status, priority, ai_brief, effort, requirements, scheduled_slot, pdf_url) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) 
       RETURNING *`,
      [userId, title, course, courseId, dueDate, status || 'Not Started', priority || 'medium', aiBrief, effort, JSON.stringify(requirements), scheduledSlot, pdfUrl]
    );
    return result.rows[0];
  },

  updateStatus: async (id, userId, status) => {
    const result = await db.query(
      'UPDATE student_assignments SET status = $1 WHERE id = $2 AND user_id = $3 RETURNING *',
      [status, id, userId]
    );
    return result.rows[0];
  },

  delete: async (id, userId) => {
    const result = await db.query(
      'DELETE FROM student_assignments WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, userId]
    );
    return result.rows[0];
  }
};

module.exports = StudentAssignment;
