const authService = require('../services/auth.service');
const User = require('../models/user.model');
const Ticket = require('../models/help.model');
const AdvisorChat = require('../models/advisorChat.model');
const db = require('../config/db');
const { sendNotification } = require('../utils/notificationHelper');

const authController = {
  signup: async (req, res) => {
    try {
      const result = await authService.registerUser(req.body);
      if (req.body.role === 'student' && result.user) {
        const advisor = await User.findAdvisorByDepartment(req.body.department);
        if (advisor) {
          await sendNotification(req.app, {
            userId: advisor.id,
            type: 'system',
            title: 'New student awaiting approval',
            message: `${req.body.fullName || result.user.full_name} (${req.body.email}) registered in ${req.body.department}. Review pending approvals.`,
            priority: 'high',
            relatedId: result.user.id
          });
        }
      }
      res.status(201).json(result);
    } catch (err) {
      console.error('Signup error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  login: async (req, res) => {
    try {
      const { email, password } = req.body;
      const result = await authService.loginUser(email, password);
      res.json(result);
    } catch (err) {
      console.error('Login error:', err);
      if (err.status === 403) {
        return res.status(403).json({ message: err.message, status: err.customCode });
      }
      res.status(400).json({ message: err.message });
    }
  },

  getProfile: async (req, res) => {
    try {
      const user = await authService.getProfile(req.user.id);
      res.json(user);
    } catch (err) {
      console.error('Get profile error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  getStudents: async (req, res) => {
    try {
      if (req.user.role !== 'advisor') {
        return res.status(403).json({ message: 'Unauthorized' });
      }
      const students = await User.findStudentsByDepartment(req.user.department);
      res.json(students);
    } catch (err) {
      console.error('Get students error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  /** Sidebar + navbar badges for advisor portal */
  getAdvisorCounts: async (req, res) => {
    try {
      if (req.user.role !== 'advisor') {
        return res.status(403).json({ message: 'Unauthorized' });
      }
      const department = req.user.department;
      const advisorId = req.user.id;

      const students = await User.findStudentsByDepartment(department);
      const pendingApprovals = students.filter((s) => s.status === 'pending').length;

      const tickets = await Ticket.findAllByDepartment(department);
      const openReports = tickets.filter(
        (t) => t.status === 'pending' || t.status === 'in_progress' || !t.status
      ).length;

      const chats = await AdvisorChat.getChatListForAdvisor(advisorId, department);
      const unreadChats = chats.reduce((acc, c) => acc + (Number(c.unread_count) || 0), 0);

      const unr = await db.query(
        'SELECT COUNT(*)::int AS c FROM notifications WHERE user_id = $1 AND is_read = false',
        [advisorId]
      );
      const unreadNotifications = unr.rows[0]?.c ?? 0;

      res.json({ pendingApprovals, openReports, unreadChats, unreadNotifications });
    } catch (err) {
      console.error('Get advisor counts error:', err);
      res.status(500).json({ message: 'Server error' });
    }
  },

  updateStudentStatus: async (req, res) => {
    try {
      if (req.user.role !== 'advisor') {
        return res.status(403).json({ message: 'Unauthorized' });
      }
      const { id } = req.params;
      const { status } = req.body;
      const updated = await User.updateStatus(id, status);
      res.json(updated);
    } catch (err) {
      console.error('Update student status error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  deleteStudent: async (req, res) => {
    try {
      if (req.user.role !== 'advisor') {
        return res.status(403).json({ message: 'Unauthorized' });
      }
      const { id } = req.params;
      await User.delete(id);
      res.json({ message: 'Student deleted successfully' });
    } catch (err) {
      console.error('Delete student error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  updateProfile: async (req, res) => {
    try {
      const oldUser = await User.findById(req.user.id);
      const updatedUser = await authService.updateProfile(req.user.id, req.body);

      // Detect changes
      const changes = [];
      if (oldUser.full_name !== updatedUser.full_name) changes.push("Name");
      if (oldUser.phone !== updatedUser.phone) changes.push("Phone");
      if (oldUser.office !== updatedUser.office) changes.push("Office");
      if (oldUser.bio !== updatedUser.bio) changes.push("Bio");
      if (oldUser.university !== updatedUser.university) changes.push("University");
      if (oldUser.specialization !== updatedUser.specialization) changes.push("Specialization");
      
      const changeMsg =
        changes.length > 0
          ? req.user.role === 'advisor'
            ? `You have updated: ${changes.join(', ')}.`
            : `Modified information: ${changes.join(', ')}`
          : req.user.role === 'advisor'
            ? 'Your advisor profile settings were saved.'
            : 'Your account settings have been successfully updated.';

      await sendNotification(req.app, {
        userId: req.user.id,
        type: 'system',
        title: 'Profile Updated',
        message: changeMsg,
        priority: 'regular'
      });

      res.json({ message: 'Profile updated successfully', user: updatedUser });
    } catch (err) {
      console.error('Update profile error:', err);
      res.status(400).json({ message: err.message });
    }
  }
};

module.exports = authController;
