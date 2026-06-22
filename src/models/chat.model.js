const db = require('../config/db');

const Chat = {
  create: async ({ userId, title, contextType, contextId }) => {
    const result = await db.query(
      `INSERT INTO chats (user_id, title, context_type, context_id) 
       VALUES ($1, $2, $3, $4) 
       RETURNING *`,
      [userId, title, contextType, contextId]
    );
    return result.rows[0];
  },

  addMessage: async ({ chatId, role, content, attachmentUrl }) => {
    const result = await db.query(
      `INSERT INTO chat_messages (chat_id, role, content, attachment_url) 
       VALUES ($1, $2, $3, $4) 
       RETURNING *`,
      [chatId, role, content, attachmentUrl]
    );
    // Update chat timestamp
    await db.query(`UPDATE chats SET updated_at = CURRENT_TIMESTAMP WHERE id = $1`, [chatId]);
    return result.rows[0];
  },

  findAllByUserId: async (userId) => {
    const result = await db.query(
      `SELECT * FROM chats WHERE user_id = $1 ORDER BY updated_at DESC`,
      [userId]
    );
    return result.rows;
  },

  findById: async (id, userId) => {
    const chatResult = await db.query(
      `SELECT * FROM chats WHERE id = $1 AND user_id = $2`,
      [id, userId]
    );
    if (chatResult.rows.length === 0) return null;

    const messagesResult = await db.query(
      `SELECT * FROM chat_messages WHERE chat_id = $1 ORDER BY created_at ASC`,
      [id]
    );

    return {
      ...chatResult.rows[0],
      messages: messagesResult.rows
    };
  },

  delete: async (id, userId) => {
    await db.query(`DELETE FROM chats WHERE id = $1 AND user_id = $2`, [id, userId]);
  }
};

module.exports = Chat;
