const MarketplaceItem = require('../models/marketplace.model');
const User = require('../models/user.model');
const Notification = require('../models/notification.model');
const db = require('../config/db');

const marketplaceController = {
  getAllItems: async (req, res) => {
    try {
      const items = await MarketplaceItem.findAll();
      res.json(items);
    } catch (err) {
      console.error('Get marketplace items error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  createItem: async (req, res) => {
    try {
      const user = await User.findById(req.user.id);
      const { title, price, category, condition, description, location, contactInfo } = req.body;
      
      let imageUrl = req.body.imageUrl || "";
      if (req.file) {
        imageUrl = req.file.path; // Cloudinary URL via multer-storage-cloudinary
      }
      
      const newItem = await MarketplaceItem.create({
        userId: req.user.id,
        title,
        price,
        category,
        condition,
        description,
        imageUrl,
        sellerName: user.full_name,
        sellerDept: user.department || user.major,
        location,
        contactInfo
      });

      // Batch notification every 5 products
      const countResult = await db.query('SELECT COUNT(*) FROM marketplace_items');
      const count = parseInt(countResult.rows[0].count);
      
      if (count > 0 && count % 5 === 0) {
        const students = await User.findAllStudents();
        for (const student of students) {
          await Notification.create({
            userId: student.id,
            type: 'system',
            title: 'Marketplace Update',
            message: `5 new products have been listed in the Marketplace. Check out what's new!`,
            priority: 'regular'
          });
        }
      }
      
      res.status(201).json(newItem);
    } catch (err) {
      console.error('Create marketplace item error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  updateItem: async (req, res) => {
    try {
      const { id } = req.params;
      const { title, price, category, condition, description, location, contactInfo } = req.body;
      
      let imageUrl = req.body.imageUrl;
      if (req.file) {
        imageUrl = req.file.path; // Cloudinary URL via multer-storage-cloudinary
      }
      
      const updatedItem = await MarketplaceItem.update(id, req.user.id, {
        title, price, category, condition, description, imageUrl, location, contactInfo
      });
      
      if (!updatedItem) {
        return res.status(404).json({ message: 'Item not found or unauthorized' });
      }
      res.json(updatedItem);
    } catch (err) {
      console.error('Update marketplace item error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  deleteItem: async (req, res) => {
    try {
      const { id } = req.params;
      const deleted = await MarketplaceItem.delete(id, req.user.id);
      if (!deleted) {
        return res.status(404).json({ message: 'Item not found or unauthorized' });
      }
      res.json({ message: 'Item deleted successfully' });
    } catch (err) {
      console.error('Delete marketplace item error:', err);
      res.status(400).json({ message: err.message });
    }
  }
};

module.exports = marketplaceController;
