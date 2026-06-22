const Notification = require('../models/notification.model');

const sendNotification = async (app, { userId, type, title, message, priority, relatedId }) => {
  try {
    const notification = await Notification.create({
      userId,
      type,
      title,
      message,
      priority,
      relatedId
    });

    // Real-time emission
    const io = app.get('socketio');
    if (io) {
      io.to(`user_${userId}`).emit('new_notification', notification);
    }

    return notification;
  } catch (err) {
    console.error('Notification helper error:', err);
  }
};

module.exports = { sendNotification };
