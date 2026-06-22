const Schedule = require('../models/schedule.model');
const AdvisorChat = require('../models/advisorChat.model');
const { meetingRowToAdvisorScheduleItem } = require('../utils/meetingCalendar');

const scheduleService = {
  getSchedule: async (userId, role) => {
    const rows = await Schedule.findByUserId(userId);
    if (role !== 'advisor') {
      return rows;
    }
    const meetings = await AdvisorChat.getAcceptedMeetingsForCalendar(userId, 'advisor');
    const extra = meetings.map(meetingRowToAdvisorScheduleItem);
    return [...rows, ...extra];
  },

  addScheduleItem: async (userId, itemData) => {
    const { day, startTime, endTime } = itemData;

    // Check for conflicts
    const hasConflict = await Schedule.checkConflict(userId, day, startTime, endTime);
    if (hasConflict) {
      throw new Error(`Time clash detected! Another activity is already scheduled on ${day} during this time.`);
    }

    return await Schedule.create({ userId, ...itemData });
  },

  updateScheduleItem: async (id, userId, itemData) => {
    const { day, startTime, endTime } = itemData;
    const hasConflict = await Schedule.checkConflict(userId, day, startTime, endTime, id);
    if (hasConflict) {
      throw new Error(`Time clash detected! Another activity is already scheduled on ${day} during this time.`);
    }
    return await Schedule.update(id, userId, itemData);
  },

  deleteScheduleItem: async (id, userId) => {
    return await Schedule.delete(id, userId);
  }
};

module.exports = scheduleService;
