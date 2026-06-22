const db = require('../config/db');

const LostFoundItem = {
  findAll: async () => {
    const result = await db.query('SELECT * FROM lost_found_items ORDER BY created_at DESC');
    return result.rows;
  },

  findById: async (id) => {
    const result = await db.query('SELECT * FROM lost_found_items WHERE id = $1', [id]);
    return result.rows[0];
  },

  create: async (itemData) => {
    const { userId, title, category, status, location, date, description, imageUrl, contactInfo, reporterName } = itemData;
    const result = await db.query(
      `INSERT INTO lost_found_items 
       (user_id, title, category, status, location, date, description, image_url, contact_info, reporter_name) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) 
       RETURNING *`,
      [userId, title, category, status, location, date, description, imageUrl, contactInfo, reporterName]
    );
    return result.rows[0];
  },

  update: async (id, userId, itemData) => {
    const { title, category, status, location, date, description, imageUrl, contactInfo } = itemData;
    const result = await db.query(
      `UPDATE lost_found_items 
       SET title = $1, category = $2, status = $3, location = $4, date = $5, description = $6, image_url = $7, contact_info = $8
       WHERE id = $9 AND user_id = $10 
       RETURNING *`,
      [title, category, status, location, date, description, imageUrl, contactInfo, id, userId]
    );
    return result.rows[0];
  },

  delete: async (id, userId) => {
    const result = await db.query(
      'DELETE FROM lost_found_items WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, userId]
    );
    return result.rows[0];
  }
};

module.exports = LostFoundItem;
