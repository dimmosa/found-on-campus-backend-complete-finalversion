const Ticket = require('../models/help.model');
const User = require('../models/user.model');
const { sendNotification } = require('../utils/notificationHelper');

const helpController = {
  getTickets: async (req, res) => {
    try {
      const tickets = await Ticket.findAllByUserId(req.user.id);
      res.json(tickets);
    } catch (err) {
      console.error('Get help tickets error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  getDepartmentTickets: async (req, res) => {
    try {
      // Ensure user is an advisor
      if (req.user.role !== 'advisor') {
        return res.status(403).json({ message: 'Only advisors can view department reports' });
      }
      
      const user = await User.findById(req.user.id);
      const tickets = await Ticket.findAllByDepartment(user.department);
      res.json(tickets);
    } catch (err) {
      console.error('Get department tickets error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  updateTicketStatus: async (req, res) => {
    try {
      if (req.user.role !== 'advisor') {
        return res.status(403).json({ message: 'Only advisors can update report status' });
      }

      const { id } = req.params;
      const { status } = req.body;
      const updatedTicket = await Ticket.updateStatus(id, status);
      
      if (!updatedTicket) {
        return res.status(404).json({ message: 'Ticket not found' });
      }
      
      res.json(updatedTicket);
    } catch (err) {
      console.error('Update ticket status error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  createTicket: async (req, res) => {
    try {
      const { title, priority, description } = req.body;
      const newTicket = await Ticket.create({
        userId: req.user.id,
        title,
        priority,
        description
      });

      await sendNotification(req.app, {
        userId: req.user.id,
        type: 'help',
        title: 'Request Submitted Successfully',
        message: `Your help request "${title}" has been submitted. Our team will review it shortly.`,
        priority: 'regular'
      });

      const student = await User.findById(req.user.id);
      if (student && student.role === 'student') {
        const advisor = await User.findAdvisorByDepartment(student.department);
        if (advisor) {
          await sendNotification(req.app, {
            userId: advisor.id,
            type: 'help',
            title: 'New student report',
            message: `${student.full_name} submitted "${title}" (${priority || 'normal'} priority).`,
            priority: priority === 'high' ? 'high' : 'regular',
            relatedId: newTicket.id
          });
        }
      }

      res.status(201).json(newTicket);
    } catch (err) {
      console.error('Create help ticket error:', err);
      res.status(400).json({ message: err.message });
    }
  }
};

module.exports = helpController;
