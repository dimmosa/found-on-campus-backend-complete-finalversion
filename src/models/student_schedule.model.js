const db = require('../config/db');

const StudentSchedule = {
  findAllByUserId: async (userId) => {
    const result = await db.query(
      'SELECT * FROM student_schedules WHERE user_id = $1 ORDER BY date ASC, start_time ASC',
      [userId]
    );
    return result.rows;
  },

  create: async (data) => {
    const { userId, title, type, date, startTime, endTime, location, course, description, priority } = data;
    const result = await db.query(
      `INSERT INTO student_schedules 
       (user_id, title, type, date, start_time, end_time, location, course, description, priority) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) 
       RETURNING *`,
      [userId, title, type, date, startTime, endTime, location, course, description, priority]
    );
    return result.rows[0];
  },

  update: async (id, userId, data) => {
    const { title, type, date, startTime, endTime, location, course, description, priority } = data;
    const result = await db.query(
      `UPDATE student_schedules 
       SET title = $1, type = $2, date = $3, start_time = $4, end_time = $5, 
           location = $6, course = $7, description = $8, priority = $9
       WHERE id = $10 AND user_id = $11 
       RETURNING *`,
      [title, type, date, startTime, endTime, location, course, description, priority, id, userId]
    );
    return result.rows[0];
  },

  delete: async (id, userId) => {
    const result = await db.query(
      'DELETE FROM student_schedules WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, userId]
    );
    return result.rows[0];
  },

  deleteByAssignmentTitle: async (userId, assignmentTitle) => {
    // Schedule rows are stored as "Assignment: <title>" — match exactly
    const result = await db.query(
      `DELETE FROM student_schedules
       WHERE user_id = $1 AND type = 'assignment' AND title = $2
       RETURNING id`,
      [userId, `Assignment: ${assignmentTitle}`]
    );
    return result.rows;
  }
};

module.exports = StudentSchedule;
