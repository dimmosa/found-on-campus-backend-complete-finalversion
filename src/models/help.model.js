const db = require('../config/db');

const Ticket = {
  findAllByUserId: async (userId) => {
    const result = await db.query(
      'SELECT * FROM help_tickets WHERE user_id = $1 ORDER BY created_at DESC',
      [userId]
    );
    return result.rows;
  },

  create: async (ticketData) => {
    const { userId, title, priority, description } = ticketData;
    const result = await db.query(
      `INSERT INTO help_tickets (user_id, title, priority, description) 
       VALUES ($1, $2, $3, $4) 
       RETURNING *`,
      [userId, title, priority, description]
    );
    return result.rows[0];
  },

  findAllByDepartment: async (department) => {
    const result = await db.query(
      `SELECT h.*, u.full_name as student_name, u.email as student_email 
       FROM help_tickets h
       JOIN users u ON h.user_id = u.id
       WHERE u.department = $1
       ORDER BY h.created_at DESC`,
      [department]
    );
    return result.rows;
  },

  updateStatus: async (id, status) => {
    const result = await db.query(
      'UPDATE help_tickets SET status = $1 WHERE id = $2 RETURNING *',
      [status, id]
    );
    return result.rows[0];
  }
};

module.exports = Ticket;
