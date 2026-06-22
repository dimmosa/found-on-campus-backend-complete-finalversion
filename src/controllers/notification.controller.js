const Notification = require('../models/notification.model');

const notificationController = {
  getNotifications: async (req, res) => {
    try {
      const notifications = await Notification.findByUserId(req.user.id);
      res.json(notifications);
    } catch (err) {
      res.status(500).json({ message: 'Server error' });
    }
  },

  markAsRead: async (req, res) => {
    try {
      const { id } = req.params;
      const notification = await Notification.markAsRead(id, req.user.id);
      
      // Emit sync event
      const io = req.app.get('socketio');
      if (io) {
        io.to(`user_${req.user.id}`).emit('notification_updated', { id, is_read: true });
      }

      res.json(notification);
    } catch (err) {
      res.status(500).json({ message: 'Server error' });
    }
  },

  markAllAsRead: async (req, res) => {
    try {
      await Notification.markAllAsRead(req.user.id);

      // Emit sync event
      const io = req.app.get('socketio');
      if (io) {
        io.to(`user_${req.user.id}`).emit('notifications_marked_all_read');
      }

      res.json({ message: 'All notifications marked as read' });
    } catch (err) {
      res.status(500).json({ message: 'Server error' });
    }
  },

  deleteNotification: async (req, res) => {
    try {
      const { id } = req.params;
      await Notification.delete(id, req.user.id);

      // Emit sync event
      const io = req.app.get('socketio');
      if (io) {
        io.to(`user_${req.user.id}`).emit('notification_deleted', { id });
      }

      res.json({ message: 'Notification deleted' });
    } catch (err) {
      res.status(500).json({ message: 'Server error' });
    }
  }
};

module.exports = notificationController;
