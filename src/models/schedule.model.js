const db = require('../config/db');

const Schedule = {
  findByUserId: async (userId) => {
    const result = await db.query(
      'SELECT id, title, day, TO_CHAR(start_time, \'HH24:MI\') as start_time, TO_CHAR(end_time, \'HH24:MI\') as end_time, type FROM schedules WHERE user_id = $1 ORDER BY start_time ASC',
      [userId]
    );
    return result.rows;
  },

  /** Weekly office-hour slots (advisor schedule type `office-hours`) for student-facing advisor info */
  findOfficeHoursByUserId: async (userId) => {
    const result = await db.query(
      `SELECT id, title, day,
        TO_CHAR(start_time, 'HH24:MI') AS start_time,
        TO_CHAR(end_time, 'HH24:MI') AS end_time
       FROM schedules
       WHERE user_id = $1 AND type = 'office-hours'
       ORDER BY
         CASE day
           WHEN 'Monday' THEN 1
           WHEN 'Tuesday' THEN 2
           WHEN 'Wednesday' THEN 3
           WHEN 'Thursday' THEN 4
           WHEN 'Friday' THEN 5
           WHEN 'Saturday' THEN 6
           WHEN 'Sunday' THEN 7
           ELSE 8
         END,
         start_time`,
      [userId]
    );
    return result.rows;
  },

  create: async (scheduleData) => {
    const { userId, title, day, startTime, endTime, type } = scheduleData;
    const result = await db.query(
      'INSERT INTO schedules (user_id, title, day, start_time, end_time, type) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, title, day, TO_CHAR(start_time, \'HH24:MI\') as start_time, TO_CHAR(end_time, \'HH24:MI\') as end_time, type',
      [userId, title, day, startTime, endTime, type]
    );
    return result.rows[0];
  },

  delete: async (id, userId) => {
    const result = await db.query('DELETE FROM schedules WHERE id = $1 AND user_id = $2 RETURNING *', [id, userId]);
    return result.rows[0];
  },

  update: async (id, userId, scheduleData) => {
    const { title, day, startTime, endTime, type } = scheduleData;
    const result = await db.query(
      `UPDATE schedules
       SET title = $1, day = $2, start_time = $3::time, end_time = $4::time, type = $5
       WHERE id = $6 AND user_id = $7
       RETURNING id, title, day, TO_CHAR(start_time, 'HH24:MI') as start_time, TO_CHAR(end_time, 'HH24:MI') as end_time, type`,
      [title, day, startTime, endTime, type, id, userId]
    );
    return result.rows[0];
  },

  /** excludeId: when updating, ignore this row for overlap checks */
  checkConflict: async (userId, day, startTime, endTime, excludeId = null) => {
    const params = [userId, day, startTime, endTime];
    let excludeClause = '';
    if (excludeId != null && excludeId !== '') {
      params.push(excludeId);
      excludeClause = ` AND id <> $${params.length}`;
    }
    const result = await db.query(
      `SELECT id FROM schedules
       WHERE user_id = $1 AND day = $2
       AND (start_time < $4::time AND end_time > $3::time)${excludeClause}`,
      params
    );
    return result.rows.length > 0;
  }
};

module.exports = Schedule;
