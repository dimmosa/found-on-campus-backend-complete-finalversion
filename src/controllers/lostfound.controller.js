const LostFoundItem = require('../models/lostfound.model');
const User = require('../models/user.model');
const Notification = require('../models/notification.model');
const db = require('../config/db');

const lostFoundController = {
  getAllItems: async (req, res) => {
    try {
      const items = await LostFoundItem.findAll();
      res.json(items);
    } catch (err) {
      console.error('Get lost and found items error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  createItem: async (req, res) => {
    try {
      const user = await User.findById(req.user.id);
      const { title, category, status, location, date, description, contactInfo } = req.body;
      
      let imageUrl = req.body.imageUrl || "";
      if (req.file) {
        imageUrl = req.file.path; // Cloudinary URL via multer-storage-cloudinary
      }
      
      const newItem = await LostFoundItem.create({
        userId: req.user.id,
        title,
        category,
        status,
        location,
        date,
        description,
        imageUrl,
        contactInfo: contactInfo || user.phone || "",
        reporterName: user.full_name
      });

      // Batch notification every 5 items
      const countResult = await db.query('SELECT COUNT(*) FROM lost_found_items');
      const count = parseInt(countResult.rows[0].count);
      
      if (count > 0 && count % 5 === 0) {
        const students = await User.findAllStudents();
        for (const student of students) {
          await Notification.create({
            userId: student.id,
            type: 'system',
            title: 'Lost & Found Update',
            message: `5 new items have been reported in Lost & Found. Check if any belong to you!`,
            priority: 'regular'
          });
        }
      }
      
      res.status(201).json(newItem);
    } catch (err) {
      console.error('Create lost and found item error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  updateItem: async (req, res) => {
    try {
      const { id } = req.params;
      const { title, category, status, location, date, description, contactInfo } = req.body;
      
      let imageUrl = req.body.imageUrl;
      if (req.file) {
        imageUrl = req.file.path; // Cloudinary URL via multer-storage-cloudinary
      }
      
      const updatedItem = await LostFoundItem.update(id, req.user.id, {
        title, category, status, location, date, description, imageUrl, contactInfo
      });
      
      if (!updatedItem) {
        return res.status(404).json({ message: 'Item not found or unauthorized' });
      }
      res.json(updatedItem);
    } catch (err) {
      console.error('Update lost and found item error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  deleteItem: async (req, res) => {
    try {
      const { id } = req.params;
      const deleted = await LostFoundItem.delete(id, req.user.id);
      if (!deleted) {
        return res.status(404).json({ message: 'Item not found or unauthorized' });
      }
      res.json({ message: 'Item deleted successfully' });
    } catch (err) {
      console.error('Delete lost and found item error:', err);
      res.status(400).json({ message: err.message });
    }
  }
};

module.exports = lostFoundController;
