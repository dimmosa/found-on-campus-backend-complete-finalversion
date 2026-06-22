const db = require('../config/db');
const User = require('../models/user.model');
const AdvisorChat = require('../models/advisorChat.model');

const DAY_ORDER = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday'
];

/** Open assignment: not marked complete (case-insensitive). */
const ASSIGNMENT_OPEN_SQL = `(
  status IS NULL OR LOWER(TRIM(status)) NOT IN ('completed', 'complete')
)`;

const ASSIGNMENT_DONE_SQL = `LOWER(TRIM(status)) IN ('completed', 'complete')`;

/**
 * Active-board slice relative to anchor calendar day (student's local date from ?date=).
 * $n must be the query parameter index for the YYYY-MM-DD date.
 */
function assignmentActiveBoardFromDateParam(n) {
  return `(
  ${ASSIGNMENT_OPEN_SQL}
  AND due_date IS NOT NULL
  AND (due_date::date >= $${n}::date)
)`;
}

function parseLocalDateQuery(q) {
  if (!q || typeof q !== 'string') return null;
  const s = q.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return s;
}

function serverLocalYmd() {
  const n = new Date();
  const y = n.getFullYear();
  const mo = String(n.getMonth() + 1).padStart(2, '0');
  const da = String(n.getDate()).padStart(2, '0');
  return `${y}-${mo}-${da}`;
}

function ymdAddDays(ymd, delta) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + delta);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function mergeDayCounts(calendarRows, legacyRows) {
  const map = new Map();
  for (const d of DAY_ORDER) map.set(d, 0);
  for (const r of calendarRows || []) {
    const day = (r.day || '').trim();
    if (map.has(day)) map.set(day, (map.get(day) || 0) + (r.blocks || 0));
  }
  for (const r of legacyRows || []) {
    const day = (r.day || '').trim();
    if (map.has(day)) map.set(day, (map.get(day) || 0) + (r.blocks || 0));
  }
  return DAY_ORDER.map((day) => ({ day, blocks: map.get(day) || 0 }));
}

function padTime(t) {
  if (t == null) return '00:00';
  if (typeof t === 'string' && t.length >= 5) return t.slice(0, 5);
  return String(t);
}

function buildTimeline(days, maps) {
  const { schedule = {}, quizzes = {} } = maps;
  return days.map((iso) => ({
    date: iso,
    events: schedule[iso] || 0,
    quizzes: quizzes[iso] || 0
  }));
}

const dashboardController = {
  getStudentSummary: async (req, res) => {
    try {
      const userId = req.user.id;
      const anchorDate = parseLocalDateQuery(req.query?.date) || serverLocalYmd();
      const AB = assignmentActiveBoardFromDateParam(2);

      const user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      const metaRes = await db.query(
        `SELECT created_at FROM users WHERE id = $1`,
        [userId]
      );

      // Assignments — all incomplete (for completion %) vs active-board (matches Assignments UI tab)
      const allOpenCountRes = await db.query(
        `SELECT COUNT(*)::int AS c FROM student_assignments WHERE user_id = $1 AND ${ASSIGNMENT_OPEN_SQL}`,
        [userId]
      );
      const activeBoardCountRes = await db.query(
        `SELECT COUNT(*)::int AS c FROM student_assignments WHERE user_id = $1 AND ${AB}`,
        [userId, anchorDate]
      );
      const completedCountRes = await db.query(
        `SELECT COUNT(*)::int AS c FROM student_assignments WHERE user_id = $1 AND ${ASSIGNMENT_DONE_SQL}`,
        [userId]
      );

      const nextAssignmentRes = await db.query(
        `SELECT title, due_date FROM student_assignments 
         WHERE user_id = $1 AND ${AB}
         ORDER BY due_date ASC NULLS LAST LIMIT 1`,
        [userId, anchorDate]
      );

      const upcomingAssignmentsRes = await db.query(
        `SELECT title, course, due_date, status, priority 
         FROM student_assignments 
         WHERE user_id = $1 AND ${AB}
         ORDER BY due_date ASC NULLS LAST LIMIT 12`,
        [userId, anchorDate]
      );

      const priorityBreakdownRes = await db.query(
        `SELECT COALESCE(NULLIF(TRIM(priority), ''), 'unset') AS priority, COUNT(*)::int AS c
         FROM student_assignments
         WHERE user_id = $1 AND ${AB}
         GROUP BY COALESCE(NULLIF(TRIM(priority), ''), 'unset')`,
        [userId, anchorDate]
      );

      // Today's schedule: same source as /dashboard/schedule (student_schedules only)
      const scheduleCalendarTodayRes = await db.query(
        `SELECT id, title, type, date::text AS event_date,
                TO_CHAR(start_time, 'HH24:MI') AS start_time,
                TO_CHAR(end_time, 'HH24:MI') AS end_time,
                location, course, priority
         FROM student_schedules
         WHERE user_id = $1 AND date::date = $2::date
         ORDER BY start_time NULLS LAST`,
        [userId, anchorDate]
      );

      const scheduleByDayCalendarRes = await db.query(
        `SELECT 
           CASE EXTRACT(ISODOW FROM date::date)::int
             WHEN 1 THEN 'Monday'
             WHEN 2 THEN 'Tuesday'
             WHEN 3 THEN 'Wednesday'
             WHEN 4 THEN 'Thursday'
             WHEN 5 THEN 'Friday'
             WHEN 6 THEN 'Saturday'
             WHEN 7 THEN 'Sunday'
           END AS day,
           COUNT(*)::int AS blocks
         FROM student_schedules
         WHERE user_id = $1
         GROUP BY EXTRACT(ISODOW FROM date::date)
         ORDER BY EXTRACT(ISODOW FROM date::date)`,
        [userId]
      );

      const scheduleMergedByDay = mergeDayCounts(scheduleByDayCalendarRes.rows, []);

      const scheduleTodayMerged = scheduleCalendarTodayRes.rows
        .map((r) => ({
          id: `cal-${r.id}`,
          title: r.title,
          type: r.type,
          start_time: r.start_time,
          end_time: r.end_time,
          event_date: r.event_date,
          location: r.location,
          course: r.course,
          priority: r.priority,
          source: 'calendar'
        }))
        .sort((a, b) => padTime(a.start_time).localeCompare(padTime(b.start_time)));

      // Quizzes
      const quizRes = await db.query(
        `SELECT COUNT(*)::int AS total, COALESCE(AVG(score), 0)::float AS avg_score 
         FROM quizzes WHERE user_id = $1 AND status = 'completed'`,
        [userId]
      );

      const quizByStatusRes = await db.query(
        `SELECT status, COUNT(*)::int AS c FROM quizzes WHERE user_id = $1 GROUP BY status`,
        [userId]
      );

      const recentQuizLast12 = await db.query(
        `SELECT id, title, score, total_marks, COALESCE(updated_at, created_at) AS at 
         FROM quizzes 
         WHERE user_id = $1 AND status = 'completed' 
         ORDER BY COALESCE(updated_at, created_at) DESC LIMIT 12`,
        [userId]
      );

      // Resources & courses
      const resourceRes = await db.query(
        'SELECT COUNT(*)::int AS total FROM resources WHERE user_id = $1',
        [userId]
      );

      const coursesRes = await db.query(
        'SELECT COUNT(*)::int AS total FROM student_courses WHERE user_id = $1',
        [userId]
      );

      // Notifications
      const notifUnreadRes = await db.query(
        'SELECT COUNT(*)::int AS c FROM notifications WHERE user_id = $1 AND is_read = false',
        [userId]
      );
      const recentNotifRes = await db.query(
        `SELECT id, title, message, type, is_read, created_at
         FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 8`,
        [userId]
      );
      const notifByTypeRes = await db.query(
        `SELECT COALESCE(type, 'general') AS type, COUNT(*)::int AS c 
         FROM notifications WHERE user_id = $1 GROUP BY type`,
        [userId]
      );

      // Activity timeline (last 14 days)
      const timelineDays = 14;
      const schedPerDayRes = await db.query(
        `SELECT date::date::text AS d, COUNT(*)::int AS n
         FROM student_schedules
         WHERE user_id = $1 
           AND date::date >= $2::date - ($3::int - 1)
           AND date::date <= $2::date
         GROUP BY date::date`,
        [userId, anchorDate, timelineDays]
      );
      const quizPerDayRes = await db.query(
        `SELECT TO_CHAR(COALESCE(updated_at, created_at)::date, 'YYYY-MM-DD') AS d, COUNT(*)::int AS n
         FROM quizzes
         WHERE user_id = $1 AND status = 'completed'
           AND COALESCE(updated_at, created_at)::date >= $2::date - ($3::int - 1)
           AND COALESCE(updated_at, created_at)::date <= $2::date
         GROUP BY COALESCE(updated_at, created_at)::date`,
        [userId, anchorDate, timelineDays]
      );

      const dueForecastRaw = await db.query(
        `SELECT due_date::date::text AS d, COUNT(*)::int AS n
         FROM student_assignments
         WHERE user_id = $1 AND ${ASSIGNMENT_OPEN_SQL}
           AND due_date IS NOT NULL
           AND due_date::date >= $2::date
           AND due_date::date < $2::date + INTERVAL '15 days'
         GROUP BY due_date::date`,
        [userId, anchorDate]
      );
      const dueMap = Object.fromEntries(dueForecastRaw.rows.map((r) => [r.d, r.n]));
      const dueForecast = [];
      for (let i = 0; i < 14; i++) {
        const iso = ymdAddDays(anchorDate, i);
        dueForecast.push({
          date: iso,
          label: iso.slice(5),
          count: dueMap[iso] || 0
        });
      }

      const toMap = (rows) =>
        Object.fromEntries((rows || []).map((r) => [r.d, r.n]));

      const dayLabels = [];
      for (let i = timelineDays - 1; i >= 0; i--) {
        dayLabels.push(ymdAddDays(anchorDate, -i));
      }

      const activityTimeline = buildTimeline(dayLabels, {
        schedule: toMap(schedPerDayRes.rows),
        quizzes: toMap(quizPerDayRes.rows)
      }).map((row) => ({
        ...row,
        label: row.date.slice(5)
      }));

      // Engagement
      const aiChatsRes = await db.query(
        `SELECT COUNT(*)::int AS c FROM chats WHERE user_id = $1`,
        [userId]
      );
      const aiMsgRes = await db.query(
        `SELECT COUNT(*)::int AS c
         FROM chat_messages m
         INNER JOIN chats c ON c.id = m.chat_id
         WHERE c.user_id = $1`,
        [userId]
      );
      const advisorMsgRes = await db.query(
        `SELECT COUNT(*)::int AS c FROM advisor_messages WHERE student_id = $1`,
        [userId]
      );

      // Advisor chat unread
      let unreadAdvisorMessages = 0;
      try {
        const advisor = await User.findAdvisorByDepartment(user.department);
        if (advisor) {
          const messages = await AdvisorChat.getMessages(userId, advisor.id);
          unreadAdvisorMessages = messages.filter(
            (m) => m.sender_id === advisor.id && !m.is_read
          ).length;
        }
      } catch (e) {
        console.warn('Advisor unread count skipped:', e.message);
      }

      const lostFoundRes = await db.query(
        'SELECT COUNT(*)::int AS c FROM lost_found_items WHERE user_id = $1',
        [userId]
      );
      const marketplaceRes = await db.query(
        'SELECT COUNT(*)::int AS c FROM marketplace_items WHERE user_id = $1',
        [userId]
      );

      const allOpenCount = allOpenCountRes.rows[0]?.c ?? 0;
      const activeBoardCount = activeBoardCountRes.rows[0]?.c ?? 0;
      const completedCount = completedCountRes.rows[0]?.c ?? 0;
      const totalAssignTracked = allOpenCount + completedCount;
      const completionRate =
        totalAssignTracked > 0
          ? Math.round((completedCount / totalAssignTracked) * 1000) / 10
          : 0;

      const recentScoresRows = recentQuizLast12.rows
        .map((r) => ({
          id: r.id,
          title: r.title,
          score: r.score != null ? parseFloat(r.score) : null,
          totalMarks: r.total_marks != null ? parseFloat(r.total_marks) : null,
          at: r.at
        }))
        .reverse();

      res.json({
        assignments: {
          /** Same set as Assignments → Active Board (not past due). */
          pending: activeBoardCount,
          /** All incomplete rows including overdue (for support / future UI). */
          pendingAllIncomplete: allOpenCount,
          completed: completedCount,
          next: nextAssignmentRes.rows[0] || null
        },
        schedule: scheduleTodayMerged,
        quizzes: {
          total: quizRes.rows[0]?.total ?? 0,
          avgScore: parseFloat(quizRes.rows[0]?.avg_score) || 0
        },
        resources: resourceRes.rows[0]?.total ?? 0,
        courses: {
          enrolled: coursesRes.rows[0]?.total ?? 0
        },
        notifications: {
          unread: notifUnreadRes.rows[0]?.c ?? 0,
          recent: recentNotifRes.rows
        },
        advisorChat: {
          unread: unreadAdvisorMessages
        },
        lostFound: {
          myListings: lostFoundRes.rows[0]?.c ?? 0
        },
        marketplace: {
          myListings: marketplaceRes.rows[0]?.c ?? 0
        },
        user: {
          name: user.full_name,
          email: user.email,
          department: user.department || user.major || ''
        },
        analytics: {
          meta: {
            memberSince: metaRes.rows[0]?.created_at || null,
            completionRate,
            totalAssignmentsTracked: totalAssignTracked
          },
          assignments: {
            open: activeBoardCount,
            openAllIncomplete: allOpenCount,
            completed: completedCount,
            upcoming: upcomingAssignmentsRes.rows,
            byPriority: priorityBreakdownRes.rows.map((r) => ({
              priority: r.priority,
              count: r.c
            }))
          },
          quizzes: {
            byStatus: quizByStatusRes.rows.map((r) => ({
              status: r.status || 'unknown',
              count: r.c
            })),
            recentScores: recentScoresRows,
            totalCompleted: quizRes.rows[0]?.total ?? 0
          },
          scheduleByDay: scheduleMergedByDay,
          notificationsByType: notifByTypeRes.rows.map((r) => ({
            type: r.type,
            count: r.c
          })),
          activityTimeline,
          dueForecast,
          engagement: {
            aiChatSessions: aiChatsRes.rows[0]?.c ?? 0,
            aiChatMessages: aiMsgRes.rows[0]?.c ?? 0,
            advisorMessagesTotal: advisorMsgRes.rows[0]?.c ?? 0
          }
        }
      });
    } catch (err) {
      console.error('Dashboard summary error:', err);
      res.status(500).json({ message: 'Server error' });
    }
  }
};

module.exports = dashboardController;
