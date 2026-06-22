const db = require('../config/db');

class Resource {
  static async create({ userId, courseId, title, type, contentUrl, description, category }) {
    const result = await db.query(
      `INSERT INTO resources (user_id, course_id, title, type, content_url, description, category) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [userId, courseId, title, type, contentUrl, description, category]
    );
    return result.rows[0];
  }

  static async findByUserId(userId) {
    const result = await db.query(
      'SELECT * FROM resources WHERE user_id = $1 ORDER BY created_at DESC',
      [userId]
    );
    return result.rows;
  }

  static async findByCourse(userId, courseId) {
    const result = await db.query(
      'SELECT * FROM resources WHERE user_id = $1 AND course_id = $2 ORDER BY created_at DESC',
      [userId, courseId]
    );
    return result.rows;
  }

  static async delete(id, userId) {
    await db.query('DELETE FROM resources WHERE id = $1 AND user_id = $2', [id, userId]);
  }
}

module.exports = Resource;
