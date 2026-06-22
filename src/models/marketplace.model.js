const db = require('../config/db');

const MarketplaceItem = {
  findAll: async () => {
    const result = await db.query(
      'SELECT * FROM marketplace_items ORDER BY created_at DESC'
    );
    return result.rows;
  },

  findById: async (id) => {
    const result = await db.query('SELECT * FROM marketplace_items WHERE id = $1', [id]);
    return result.rows[0];
  },

  create: async (itemData) => {
    const { userId, title, price, category, condition, description, imageUrl, sellerName, sellerDept, location, contactInfo } = itemData;
    const result = await db.query(
      `INSERT INTO marketplace_items 
       (user_id, title, price, category, condition, description, image_url, seller_name, seller_dept, location, contact_info) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) 
       RETURNING *`,
      [userId, title, price, category, condition, description, imageUrl, sellerName, sellerDept, location, contactInfo]
    );
    return result.rows[0];
  },

  update: async (id, userId, itemData) => {
    const { title, price, category, condition, description, imageUrl, location, contactInfo } = itemData;
    const result = await db.query(
      `UPDATE marketplace_items 
       SET title = $1, price = $2, category = $3, condition = $4, description = $5, image_url = $6, location = $7, contact_info = $8
       WHERE id = $9 AND user_id = $10 
       RETURNING *`,
      [title, price, category, condition, description, imageUrl, location, contactInfo, id, userId]
    );
    return result.rows[0];
  },

  delete: async (id, userId) => {
    const result = await db.query(
      'DELETE FROM marketplace_items WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, userId]
    );
    return result.rows[0];
  }
};

module.exports = MarketplaceItem;
