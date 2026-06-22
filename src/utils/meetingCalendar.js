const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** All advisor–student chat meetings use a fixed length (no end column in DB). Keep in sync with UI copy in meeting modals. */
const MEETING_DURATION_MS = 30 * 60 * 1000;

function pad2(n) {
  return String(n).padStart(2, '0');
}

/** Virtual row for advisor weekly schedule API (not stored in `schedules` table) */
function meetingRowToAdvisorScheduleItem(row) {
  const d = new Date(row.scheduled_at);
  const day = DAY_NAMES[d.getDay()];
  const startTime = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const end = new Date(d.getTime() + MEETING_DURATION_MS);
  const endTime = `${pad2(end.getHours())}:${pad2(end.getMinutes())}`;
  return {
    id: `m-${row.id}`,
    title: row.topic?.trim() ? `Meeting: ${row.topic}` : 'Advisor meeting',
    day,
    start_time: startTime,
    end_time: endTime,
    startTime,
    endTime,
    type: 'advisor-meeting',
    studentName: row.other_party_name || null,
    scheduled_at: row.scheduled_at,
    meeting_id: row.id,
    readOnly: true,
  };
}

/** Synthetic row shape matching `student_schedules` API (not in DB) */
function meetingRowToStudentScheduleItem(row) {
  const d = new Date(row.scheduled_at);
  const end = new Date(d.getTime() + MEETING_DURATION_MS);
  const dateStr = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  return {
    id: `meeting-${row.id}`,
    user_id: row.student_id,
    title: row.topic?.trim() ? `Meeting: ${row.topic}` : 'Meeting with advisor',
    type: 'meeting',
    date: dateStr,
    start_time: `${pad2(d.getHours())}:${pad2(d.getMinutes())}:00`,
    end_time: `${pad2(end.getHours())}:${pad2(end.getMinutes())}:00`,
    location: row.medium || '',
    course: 'Advisor meeting',
    description: row.location_url
      ? `Medium: ${row.medium || '—'}\nJoin: ${row.location_url}`
      : `Medium: ${row.medium || '—'}`,
    priority: 'high',
    source: 'advisor_meeting',
    meeting_id: row.id,
  };
}

module.exports = {
  MEETING_DURATION_MS,
  meetingRowToAdvisorScheduleItem,
  meetingRowToStudentScheduleItem,
};
