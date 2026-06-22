const { pool } = require('../config/db');

const StudentCourse = {
  create: async ({ userId, name, description }) => {
    const query = `
      INSERT INTO student_courses (user_id, name, description)
      VALUES ($1, $2, $3)
      RETURNING *
    `;
    const values = [userId, name, description];
    const { rows } = await pool.query(query, values);
    return rows[0];
  },

  findAllByUserId: async (userId) => {
    const query = `
      SELECT * FROM student_courses
      WHERE user_id = $1
      ORDER BY created_at DESC
    `;
    const { rows } = await pool.query(query, [userId]);
    return rows;
  },

  findById: async (id, userId) => {
    const query = `
      SELECT * FROM student_courses
      WHERE id = $1 AND user_id = $2
    `;
    const { rows } = await pool.query(query, [id, userId]);
    return rows[0];
  },

  update: async (id, userId, { name, description }) => {
    const query = `
      UPDATE student_courses
      SET name = $1, description = $2, updated_at = CURRENT_TIMESTAMP
      WHERE id = $3 AND user_id = $4
      RETURNING *
    `;
    const { rows } = await pool.query(query, [name, description, id, userId]);
    return rows[0];
  },

  delete: async (id, userId) => {
    const query = `
      DELETE FROM student_courses
      WHERE id = $1 AND user_id = $2
    `;
    await pool.query(query, [id, userId]);
    return true;
  }
};

module.exports = StudentCourse;
