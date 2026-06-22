const StudentSchedule = require('../models/student_schedule.model');
const AdvisorChat = require('../models/advisorChat.model');
const { meetingRowToStudentScheduleItem } = require('../utils/meetingCalendar');
const { sendNotification } = require('../utils/notificationHelper');

const studentScheduleController = {
  getSchedule: async (req, res) => {
    try {
      let rows = await StudentSchedule.findAllByUserId(req.user.id);
      if (req.user.role === 'student') {
        const meetings = await AdvisorChat.getAcceptedMeetingsForCalendar(req.user.id, 'student');
        const extra = meetings.map(meetingRowToStudentScheduleItem);
        rows = [...rows, ...extra].sort((a, b) => {
          const da = new Date(a.date).getTime();
          const db = new Date(b.date).getTime();
          if (da !== db) return da - db;
          return String(a.start_time || '').localeCompare(String(b.start_time || ''));
        });
      }
      res.json(rows);
    } catch (err) {
      console.error('Get student schedule error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  addSchedule: async (req, res) => {
    try {
      const { title, type, date, startTime, endTime, location, course, description, priority, recurring, repeatUntil } = req.body;
      
      let items = [];
      if (recurring && repeatUntil) {
        let currentDate = new Date(date);
        const endDate = new Date(repeatUntil);
        
        while (currentDate <= endDate) {
          const itemDateStr = currentDate.toISOString().split('T')[0];
          const newItem = await StudentSchedule.create({
            userId: req.user.id,
            title,
            type,
            date: itemDateStr,
            startTime,
            endTime,
            location,
            course,
            description,
            priority
          });
          items.push(newItem);
          currentDate.setDate(currentDate.getDate() + 7);
        }
      } else {
        const newItem = await StudentSchedule.create({
          userId: req.user.id,
          title,
          type,
          date,
          startTime,
          endTime,
          location,
          course,
          description,
          priority
        });
        items.push(newItem);
      }

      await sendNotification(req.app, {
        userId: req.user.id,
        type: 'exam',
        title: 'Schedule Item Added',
        message: recurring ? `"${title}" has been added as a recurring event.` : `"${title}" has been added to your schedule for ${date}.`,
        priority: 'regular'
      });

      res.status(201).json(items[0]);
    } catch (err) {
      console.error('Add student schedule error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  updateSchedule: async (req, res) => {
    try {
      const { id } = req.params;
      const { title, type, date, startTime, endTime, location, course, description, priority } = req.body;
      const updatedItem = await StudentSchedule.update(id, req.user.id, {
        title,
        type,
        date,
        startTime,
        endTime,
        location,
        course,
        description,
        priority
      });
      if (!updatedItem) {
        return res.status(404).json({ message: 'Schedule item not found or unauthorized' });
      }
      await sendNotification(req.app, {
        userId: req.user.id,
        type: 'exam',
        title: 'Schedule Item Updated',
        message: `Your schedule item "${req.body.title}" has been modified.`,
        priority: 'regular'
      });

      res.json(updatedItem);
    } catch (err) {
      console.error('Update student schedule error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  deleteSchedule: async (req, res) => {
    try {
      const { id } = req.params;
      const deleted = await StudentSchedule.delete(id, req.user.id);
      if (!deleted) {
        return res.status(404).json({ message: 'Schedule item not found or unauthorized' });
      }
      await sendNotification(req.app, {
        userId: req.user.id,
        type: 'system',
        title: 'Schedule Item Removed',
        message: 'A task has been removed from your academic calendar.',
        priority: 'regular'
      });

      res.json({ message: 'Schedule item deleted successfully' });
    } catch (err) {
      console.error('Delete student schedule error:', err);
      res.status(400).json({ message: err.message });
    }
  }
};

module.exports = studentScheduleController;
