const AdvisorChat = require('../models/advisorChat.model');
const User = require('../models/user.model');
const Schedule = require('../models/schedule.model');
const { sendNotification } = require('../utils/notificationHelper');

const advisorChatController = {
  // Student initiating chat request
  requestChat: async (req, res) => {
    try {
      const studentId = req.user.id;
      const user = await User.findById(studentId);
      
      if (!user || user.role !== 'student') {
        return res.status(403).json({ message: 'Only students can initiate chat requests' });
      }

      const advisor = await User.findAdvisorByDepartment(user.department);
      if (!advisor) {
        return res.status(404).json({ message: 'No advisor found for your department' });
      }

      const request = await AdvisorChat.createRequest(studentId, advisor.id);
      res.status(201).json(request);
    } catch (err) {
      console.error('Request chat error:', err);
      res.status(500).json({ message: 'Server error while requesting chat' });
    }
  },

  // Get current chat status for student
  getChatStatus: async (req, res) => {
    try {
      const studentId = req.user.id;
      const user = await User.findById(studentId);
      const advisor = await User.findAdvisorByDepartment(user.department);
      
      if (!advisor) {
        return res.status(404).json({ message: 'No advisor found' });
      }

      const messages = await AdvisorChat.getMessages(studentId, advisor.id);
      const unreadCount = messages.filter(m => m.sender_id === advisor.id && !m.is_read).length;
      const lastMessage = messages[messages.length - 1];

      const officeHourRows = await Schedule.findOfficeHoursByUserId(advisor.id);
      const officeHours = officeHourRows.map((row) => ({
        id: row.id,
        title: row.title,
        day: row.day,
        startTime: row.start_time,
        endTime: row.end_time
      }));

      // Automatically return 'accepted' status if advisor exists
      const request = { status: 'accepted' };

      res.json({ request, advisor, unreadCount, lastMessage, officeHours });
    } catch (err) {
      res.status(500).json({ message: 'Server error' });
    }
  },

  // Advisor accepting/declining request
  respondToRequest: async (req, res) => {
    try {
      const { requestId, status } = req.body; // status: 'accepted' or 'rejected'
      const advisorId = req.user.id;

      // Check if advisor has access to this request
      // (Optional: add validation in model or here)
      const updated = await AdvisorChat.updateRequestStatus(requestId, status);
      res.json(updated);
    } catch (err) {
      res.status(500).json({ message: 'Server error' });
    }
  },

  // Get pending requests for advisor
  getPendingRequests: async (req, res) => {
    try {
      const advisorId = req.user.id;
      const requests = await AdvisorChat.getPendingRequestsForAdvisor(advisorId);
      res.json(requests);
    } catch (err) {
      res.status(500).json({ message: 'Server error' });
    }
  },

  // Messaging
  sendMessage: async (req, res) => {
    try {
      const senderId = req.user.id;
      const { receiverId, messageType, content, attachmentUrl, metadata } = req.body;
      
      let studentId, advisorId;
      if (req.user.role === 'student') {
        studentId = senderId;
        advisorId = receiverId;
      } else {
        studentId = receiverId;
        advisorId = senderId;
      }

      // Direct communication allowed for approved users

      const message = await AdvisorChat.sendMessage({
        studentId, advisorId, senderId, messageType, content, attachmentUrl, metadata
      });

      // Emit socket event
      const io = req.app.get('socketio');
      if (io) {
        io.to(`user_${receiverId}`).emit('new_message', message);
        // Also emit to sender for multi-device sync
        io.to(`user_${senderId}`).emit('new_message', message);
      }

      // Notify student if sender is advisor
      if (req.user.role === 'advisor') {
        await sendNotification(req.app, {
          userId: studentId,
          type: 'advisor',
          title: 'New Advisor Message',
          message: content.length > 60 ? content.substring(0, 60) + '...' : content,
          priority: 'medium'
        });
      } else {
        let preview = typeof content === 'string' ? content : '';
        if (messageType === 'voice') preview = 'Sent a voice message';
        else if (messageType === 'image') preview = 'Sent an attachment';
        else if (messageType === 'gif' || messageType === 'sticker') preview = 'Sent a GIF';
        if (preview.length > 80) preview = `${preview.slice(0, 80)}…`;
        await sendNotification(req.app, {
          userId: advisorId,
          type: 'advisor',
          title: 'New message from student',
          message: preview || 'New advisor chat activity',
          priority: 'regular'
        });
      }

      res.status(201).json(message);
    } catch (err) {
      res.status(500).json({ message: 'Server error' });
    }
  },

  sendBroadcast: async (req, res) => {
    try {
      const advisorId = req.user.id;
      const { receiverIds, content } = req.body;
      const io = req.app.get('socketio');
      
      const sentMessages = [];
      for (const studentId of receiverIds) {
        const msg = await AdvisorChat.sendMessage({
          studentId,
          advisorId,
          senderId: advisorId,
          messageType: 'text',
          content
        });
        sentMessages.push(msg);
        
        if (io) {
          io.to(`user_${studentId}`).emit('new_message', msg);
        }
      }
      
      if (io) {
        io.to(`user_${advisorId}`).emit('broadcast_sent', sentMessages);
      }

      res.status(201).json({ count: sentMessages.length });
    } catch (err) {
      console.error('Broadcast error:', err);
      res.status(500).json({ message: 'Server error during broadcast' });
    }
  },

  getMessages: async (req, res) => {
    try {
      const userId = req.user.id;
      const { otherId } = req.params;
      
      let studentId, advisorId;
      if (req.user.role === 'student') {
        studentId = userId;
        advisorId = otherId;
      } else {
        studentId = otherId;
        advisorId = userId;
      }

      const messages = await AdvisorChat.getMessages(studentId, advisorId);
      res.json(messages);
    } catch (err) {
      res.status(500).json({ message: 'Server error' });
    }
  },

  getChatList: async (req, res) => {
    try {
      const advisorId = req.user.id;
      const user = await User.findById(advisorId);
      const chats = await AdvisorChat.getChatListForAdvisor(advisorId, user.department);
      res.json(chats);
    } catch (err) {
      console.error('Get chat list error:', err);
      res.status(500).json({ message: 'Server error' });
    }
  },

  // Meetings
  requestMeeting: async (req, res) => {
    try {
      const studentId = req.user.id;
      const { advisorId, topic, medium, scheduledAt } = req.body;

      const meeting = await AdvisorChat.createMeeting({
        studentId, advisorId, topic, medium, scheduledAt, status: 'pending'
      });

      const studentRow = await User.findById(studentId);
      await sendNotification(req.app, {
        userId: advisorId,
        type: 'exam',
        title: 'Meeting request from student',
        message: `${studentRow?.full_name || 'A student'} requested: "${topic}" — ${medium}.`,
        priority: 'high',
        relatedId: meeting.id
      });

      // Automatically send a message to chat about this request
      await AdvisorChat.sendMessage({
        studentId, advisorId, senderId: studentId, 
        messageType: 'meeting_request', 
        content: `I've requested a meeting: ${topic}`,
        metadata: { meetingId: meeting.id, topic, medium, scheduledAt }
      });

      res.status(201).json(meeting);
    } catch (err) {
      res.status(500).json({ message: 'Server error' });
    }
  },

  scheduleMeetingDirectly: async (req, res) => {
    try {
      const advisorId = req.user.id;
      const { studentId, topic, medium, scheduledAt, locationUrl } = req.body;

      const meeting = await AdvisorChat.createMeeting({
        studentId, advisorId, topic, medium, scheduledAt, status: 'accepted', locationUrl
      });

      // Automatically send a message to chat about this scheduled meeting
      await AdvisorChat.sendMessage({
        studentId, advisorId, senderId: advisorId, 
        messageType: 'meeting_scheduled', 
        content: `Meeting scheduled: ${topic}`,
        metadata: { meetingId: meeting.id, topic, medium, scheduledAt, locationUrl }
      });

      await sendNotification(req.app, {
        userId: studentId,
        type: 'deadline',
        title: 'New Meeting Scheduled',
        message: `Your advisor scheduled a meeting: ${topic} for ${new Date(scheduledAt).toLocaleString()}`,
        priority: 'high'
      });

      res.status(201).json(meeting);
    } catch (err) {
      res.status(500).json({ message: 'Server error' });
    }
  },

  respondToMeeting: async (req, res) => {
    try {
      const { meetingId, status, locationUrl } = req.body;
      const advisorId = req.user.id;

      const updated = await AdvisorChat.updateMeetingStatus(meetingId, status);
      
      // If accepted, maybe send another message
      if (status === 'accepted') {
        await AdvisorChat.sendMessage({
          studentId: updated.student_id, 
          advisorId: updated.advisor_id, 
          senderId: advisorId, 
          messageType: 'meeting_scheduled', 
          content: `Meeting confirmed: ${updated.topic}`,
          metadata: { meetingId: updated.id, topic: updated.topic, medium: updated.medium, scheduledAt: updated.scheduled_at, locationUrl }
        });
      }

      // Notify student of response
      await sendNotification(req.app, {
        userId: updated.student_id,
        type: 'advisor',
        title: `Meeting Request ${status.charAt(0).toUpperCase() + status.slice(1)}`,
        message: `Your meeting request for "${updated.topic}" has been ${status} by your advisor.`,
        priority: status === 'accepted' ? 'high' : 'regular'
      });

      res.json(updated);
    } catch (err) {
      res.status(500).json({ message: 'Server error' });
    }
  },

  getMeetings: async (req, res) => {
    try {
      const meetings = await AdvisorChat.getMeetingsForUser(req.user.id, req.user.role);
      res.json(meetings);
    } catch (err) {
      res.status(500).json({ message: 'Server error' });
    }
  },

  // Notes
  getNotes: async (req, res) => {
    try {
      const ownerId = req.user.id;
      const { targetId } = req.params;
      const numericTargetId = Number(targetId);
      if (!Number.isFinite(numericTargetId)) {
        return res.status(400).json({ message: 'Invalid targetId' });
      }

      // Enforce privacy: notes are personal (ownerId) and scoped to the correct advisor/student pair.
      if (req.user.role === 'student') {
        const student = await User.findById(ownerId);
        if (!student || student.role !== 'student') {
          return res.status(403).json({ message: 'Forbidden' });
        }
        const advisor = await User.findAdvisorByDepartment(student.department);
        if (!advisor || advisor.id !== numericTargetId) {
          return res.status(403).json({ message: 'You can only access notes for your assigned advisor' });
        }
      } else if (req.user.role === 'advisor') {
        const advisor = await User.findById(ownerId);
        const student = await User.findById(numericTargetId);
        if (!advisor || advisor.role !== 'advisor') {
          return res.status(403).json({ message: 'Forbidden' });
        }
        if (!student || student.role !== 'student' || student.department !== advisor.department) {
          return res.status(403).json({ message: 'You can only access notes for students in your department' });
        }
      }

      const notes = await AdvisorChat.getNotes(ownerId, numericTargetId);
      res.json(notes || { content: '', meeting_notes: '' });
    } catch (err) {
      res.status(500).json({ message: 'Server error' });
    }
  },

  saveNotes: async (req, res) => {
    try {
      const ownerId = req.user.id;
      const { targetId, content, meeting_notes } = req.body;
      const numericTargetId = Number(targetId);
      if (!Number.isFinite(numericTargetId)) {
        return res.status(400).json({ message: 'Invalid targetId' });
      }

      // Same scoping rules as GET.
      if (req.user.role === 'student') {
        const student = await User.findById(ownerId);
        if (!student || student.role !== 'student') {
          return res.status(403).json({ message: 'Forbidden' });
        }
        const advisor = await User.findAdvisorByDepartment(student.department);
        if (!advisor || advisor.id !== numericTargetId) {
          return res.status(403).json({ message: 'You can only save notes for your assigned advisor' });
        }
      } else if (req.user.role === 'advisor') {
        const advisor = await User.findById(ownerId);
        const student = await User.findById(numericTargetId);
        if (!advisor || advisor.role !== 'advisor') {
          return res.status(403).json({ message: 'Forbidden' });
        }
        if (!student || student.role !== 'student' || student.department !== advisor.department) {
          return res.status(403).json({ message: 'You can only save notes for students in your department' });
        }
      }

      const updated = await AdvisorChat.updateNotes(ownerId, numericTargetId, { content, meeting_notes });
      res.json(updated);
    } catch (err) {
      res.status(500).json({ message: 'Server error' });
    }
  },

  markAsRead: async (req, res) => {
    try {
      const userId = req.user.id;
      const { otherId } = req.params;
      
      let studentId, advisorId;
      if (req.user.role === 'student') {
        studentId = userId;
        advisorId = otherId;
      } else {
        studentId = otherId;
        advisorId = userId;
      }

      await AdvisorChat.markMessagesAsRead(studentId, advisorId, userId);
      
      const io = req.app.get('socketio');
      if (io) {
        io.to(`user_${userId}`).emit('messages_marked_read', { otherId });
      }

      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ message: 'Server error' });
    }
  }
};

module.exports = advisorChatController;
