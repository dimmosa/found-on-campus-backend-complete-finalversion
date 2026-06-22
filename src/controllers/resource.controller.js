const Resource = require('../models/resource.model');

const resourceController = {
  createResource: async (req, res) => {
    try {
      const { courseId, title, type, contentUrl, description, category } = req.body;
      const resource = await Resource.create({
        userId: req.user.id,
        courseId,
        title,
        type,
        contentUrl,
        description,
        category
      });
      res.status(201).json(resource);
    } catch (err) {
      console.error('Create resource error:', err);
      res.status(500).json({ message: 'Server error' });
    }
  },

  getResources: async (req, res) => {
    try {
      const resources = await Resource.findByUserId(req.user.id);
      res.json(resources);
    } catch (err) {
      console.error('Get resources error:', err);
      res.status(500).json({ message: 'Server error' });
    }
  },

  deleteResource: async (req, res) => {
    try {
      await Resource.delete(req.params.id, req.user.id);
      res.json({ message: 'Resource deleted successfully' });
    } catch (err) {
      console.error('Delete resource error:', err);
      res.status(500).json({ message: 'Server error' });
    }
  }
};

module.exports = resourceController;
