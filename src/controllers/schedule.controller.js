const scheduleService = require('../services/schedule.service');

const scheduleController = {
  getSchedule: async (req, res) => {
    try {
      const schedule = await scheduleService.getSchedule(req.user.id, req.user.role);
      res.json(schedule);
    } catch (err) {
      console.error('Get schedule error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  addSchedule: async (req, res) => {
    try {
      const { title, day, startTime, endTime, type } = req.body;
      const newItem = await scheduleService.addScheduleItem(req.user.id, {
        title, day, startTime, endTime, type
      });
      res.status(201).json(newItem);
    } catch (err) {
      console.error('Add schedule error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  updateSchedule: async (req, res) => {
    try {
      const { title, day, startTime, endTime, type } = req.body;
      const updated = await scheduleService.updateScheduleItem(req.params.id, req.user.id, {
        title, day, startTime, endTime, type
      });
      if (!updated) {
        return res.status(404).json({ message: 'Schedule item not found or unauthorized' });
      }
      res.json(updated);
    } catch (err) {
      console.error('Update schedule error:', err);
      res.status(400).json({ message: err.message });
    }
  },

  deleteSchedule: async (req, res) => {
    try {
      const result = await scheduleService.deleteScheduleItem(req.params.id, req.user.id);
      if (!result) {
        return res.status(404).json({ message: 'Schedule item not found or unauthorized' });
      }
      res.json({ message: 'Schedule item removed' });
    } catch (err) {
      console.error('Delete schedule error:', err);
      res.status(400).json({ message: err.message });
    }
  }
};

module.exports = scheduleController;
