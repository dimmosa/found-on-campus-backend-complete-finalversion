const db = require('../config/db');

class Notification {
  static async create({ userId, type, title, message, priority = 'regular', relatedId = null }) {
    const result = await db.query(
      `INSERT INTO notifications (user_id, type, title, message, priority, related_id) 
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [userId, type, title, message, priority, relatedId]
    );
    return result.rows[0];
  }

  static async findByUserId(userId) {
    const result = await db.query(
      'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC',
      [userId]
    );
    return result.rows;
  }

  static async markAsRead(id, userId) {
    const result = await db.query(
      'UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2 RETURNING *',
      [id, userId]
    );
    return result.rows[0];
  }

  static async markAllAsRead(userId) {
    const result = await db.query(
      'UPDATE notifications SET is_read = true WHERE user_id = $1 RETURNING *',
      [userId]
    );
    return result.rows;
  }

  static async delete(id, userId) {
    await db.query('DELETE FROM notifications WHERE id = $1 AND user_id = $2', [id, userId]);
    return true;
  }

  // For marketplace/lostfound batching
  static async getUnnotifiedCount(type) {
      const result = await db.query(
          "SELECT COUNT(*) FROM notifications WHERE type = $1 AND is_read = false",
          [type]
      );
      return parseInt(result.rows[0].count);
  }
}

module.exports = Notification;
