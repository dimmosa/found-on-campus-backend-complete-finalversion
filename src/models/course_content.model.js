const { pool } = require('../config/db');

const CourseContent = {
  create: async ({ courseId, type, title, content, fileUrl }) => {
    const query = `
      INSERT INTO course_content (course_id, type, title, content, file_url)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `;
    const values = [courseId, type, title, content, fileUrl];
    const { rows } = await pool.query(query, values);
    return rows[0];
  },

  findAllByCourseId: async (courseId) => {
    const query = `
      SELECT * FROM course_content
      WHERE course_id = $1
      ORDER BY created_at ASC
    `;
    const { rows } = await pool.query(query, [courseId]);
    return rows;
  },

  findById: async (id) => {
    const query = `
      SELECT * FROM course_content
      WHERE id = $1
    `;
    const { rows } = await pool.query(query, [id]);
    return rows[0];
  },

  update: async (id, { title, content, fileUrl }) => {
    const query = `
      UPDATE course_content
      SET title = $1, content = $2, file_url = $3, updated_at = CURRENT_TIMESTAMP
      WHERE id = $4
      RETURNING *
    `;
    const { rows } = await pool.query(query, [title, content, fileUrl, id]);
    return rows[0];
  },

  delete: async (id) => {
    const query = `
      DELETE FROM course_content
      WHERE id = $1
    `;
    await pool.query(query, [id]);
    return true;
  }
};

module.exports = CourseContent;
