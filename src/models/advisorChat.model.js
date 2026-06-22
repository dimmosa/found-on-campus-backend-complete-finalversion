const db = require('../config/db');

const AdvisorChat = {
  // Request handling
  createRequest: async (studentId, advisorId) => {
    const result = await db.query(
      `INSERT INTO advisor_chat_requests (student_id, advisor_id, status) 
       VALUES ($1, $2, 'pending') 
       ON CONFLICT (student_id, advisor_id) 
       DO UPDATE SET status = 'pending', updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [studentId, advisorId]
    );
    return result.rows[0];
  },

  updateRequestStatus: async (requestId, status) => {
    const result = await db.query(
      `UPDATE advisor_chat_requests SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *`,
      [status, requestId]
    );
    return result.rows[0];
  },

  getRequestByStudentAndAdvisor: async (studentId, advisorId) => {
    const result = await db.query(
      `SELECT * FROM advisor_chat_requests WHERE student_id = $1 AND advisor_id = $2`,
      [studentId, advisorId]
    );
    return result.rows[0];
  },

  getPendingRequestsForAdvisor: async (advisorId) => {
    const result = await db.query(
      `SELECT r.*, u.full_name as student_name, u.email as student_email 
       FROM advisor_chat_requests r
       JOIN users u ON r.student_id = u.id
       WHERE r.advisor_id = $1 AND r.status = 'pending'`,
      [advisorId]
    );
    return result.rows;
  },

  // Messaging
  sendMessage: async ({ studentId, advisorId, senderId, messageType, content, attachmentUrl, metadata }) => {
    const result = await db.query(
      `INSERT INTO advisor_messages (student_id, advisor_id, sender_id, message_type, content, attachment_url, metadata) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) 
       RETURNING *`,
      [studentId, advisorId, senderId, messageType || 'text', content, attachmentUrl, metadata]
    );
    return result.rows[0];
  },

  getMessages: async (studentId, advisorId) => {
    const result = await db.query(
      `SELECT * FROM advisor_messages 
       WHERE student_id = $1 AND advisor_id = $2 
       ORDER BY created_at ASC`,
      [studentId, advisorId]
    );
    return result.rows;
  },

  getChatListForAdvisor: async (advisorId, department) => {
    // This returns all approved students in the advisor's department
    const result = await db.query(
      `SELECT u.id as student_id, u.full_name as student_name, u.email as student_email, 
              (SELECT content FROM advisor_messages m 
               WHERE (m.student_id = u.id AND m.advisor_id = $1) 
               ORDER BY created_at DESC LIMIT 1) as last_message,
              (SELECT message_type FROM advisor_messages m 
               WHERE (m.student_id = u.id AND m.advisor_id = $1) 
               ORDER BY created_at DESC LIMIT 1) as last_message_type,
              (SELECT created_at FROM advisor_messages m 
               WHERE (m.student_id = u.id AND m.advisor_id = $1) 
               ORDER BY created_at DESC LIMIT 1) as last_message_time,
              (SELECT COUNT(*)::int FROM advisor_messages m 
               WHERE m.student_id = u.id AND m.advisor_id = $1 AND m.sender_id = u.id AND m.is_read = FALSE) as unread_count
       FROM users u
       WHERE u.role = 'student' AND u.department = $2 AND u.status = 'approved'
       ORDER BY last_message_time DESC NULLS LAST`,
      [advisorId, department]
    );
    return result.rows;
  },

  markMessagesAsRead: async (studentId, advisorId, readerId) => {
    // readerId marks messages NOT sent by them as read
    await db.query(
      `UPDATE advisor_messages 
       SET is_read = TRUE 
       WHERE student_id = $1 AND advisor_id = $2 AND sender_id != $3 AND is_read = FALSE`,
      [studentId, advisorId, readerId]
    );
  },

  // Meetings
  createMeeting: async ({ studentId, advisorId, topic, medium, scheduledAt, status, locationUrl }) => {
    const result = await db.query(
      `INSERT INTO advisor_meetings (student_id, advisor_id, topic, medium, scheduled_at, status, location_url) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) 
       RETURNING *`,
      [studentId, advisorId, topic, medium, scheduledAt, status || 'pending', locationUrl]
    );
    return result.rows[0];
  },

  updateMeetingStatus: async (meetingId, status) => {
    const result = await db.query(
      `UPDATE advisor_meetings SET status = $1 WHERE id = $2 RETURNING *`,
      [status, meetingId]
    );
    return result.rows[0];
  },

  getMeetingsForUser: async (userId, role) => {
    const idColumn = role === 'advisor' ? 'advisor_id' : 'student_id';
    const otherRoleColumn = role === 'advisor' ? 'student_id' : 'advisor_id';
    
    const result = await db.query(
      `SELECT m.*, u.full_name as other_party_name 
       FROM advisor_meetings m
       JOIN users u ON m.${otherRoleColumn} = u.id
       WHERE m.${idColumn} = $1 
       ORDER BY scheduled_at ASC`,
      [userId]
    );
    return result.rows;
  },

  /** Only accepted meetings — for student/advisor calendars (pending/declined hidden) */
  getAcceptedMeetingsForCalendar: async (userId, role) => {
    const idColumn = role === 'advisor' ? 'advisor_id' : 'student_id';
    const otherRoleColumn = role === 'advisor' ? 'student_id' : 'advisor_id';

    const result = await db.query(
      `SELECT m.*, u.full_name AS other_party_name
       FROM advisor_meetings m
       JOIN users u ON m.${otherRoleColumn} = u.id
       WHERE m.${idColumn} = $1 AND m.status = 'accepted'
       ORDER BY m.scheduled_at ASC`,
      [userId]
    );
    return result.rows;
  },

  // Notes
  getNotes: async (ownerId, targetId) => {
    const result = await db.query(
      `SELECT * FROM advisor_student_notes WHERE owner_id = $1 AND target_id = $2`,
      [ownerId, targetId]
    );
    return result.rows[0];
  },

  updateNotes: async (ownerId, targetId, { content, meeting_notes }) => {
    const result = await db.query(
      `INSERT INTO advisor_student_notes (owner_id, target_id, content, meeting_notes) 
       VALUES ($1, $2, $3, $4) 
       ON CONFLICT (owner_id, target_id) 
       DO UPDATE SET content = EXCLUDED.content, meeting_notes = EXCLUDED.meeting_notes, updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [ownerId, targetId, content || '', meeting_notes || '']
    );
    return result.rows[0];
  }
};

module.exports = AdvisorChat;
