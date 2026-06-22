const db = require('../config/db');
const { sendNotification } = require('../utils/notificationHelper');

const checkAdvisorMeetingReminders = async (app) => {
    try {
        const now = new Date();

        const meetings = await db.query(
            `SELECT m.*, s.full_name as student_name, a.full_name as advisor_name
             FROM advisor_meetings m
             JOIN users s ON m.student_id = s.id
             JOIN users a ON m.advisor_id = a.id
             WHERE m.status = 'accepted' AND m.scheduled_at > NOW()`
        );

        // We run frequently; keep a tight tolerance window to avoid duplicates and misses.
        const windows = [
            { minutes: 60, label: '1 hour' },
            { minutes: 30, label: '30 minutes' },
            { minutes: 15, label: '15 minutes' }
        ];

        for (const meeting of meetings.rows) {
            const scheduledAt = new Date(meeting.scheduled_at);
            const diffMinutes = (scheduledAt - now) / (1000 * 60);

            for (const win of windows) {
                // fire if we are within [win, win-2) minutes remaining
                if (diffMinutes <= win.minutes && diffMinutes > (win.minutes - 2)) {
                    const title = `Meeting Reminder: ${meeting.topic}`;

                    // Student reminder
                    const studentMsg = `Your meeting with your advisor starts in ${win.label}.`;
                    const studentExists = await db.query(
                        "SELECT id FROM notifications WHERE user_id = $1 AND title = $2 AND message LIKE $3",
                        [meeting.student_id, title, `%${win.label}%`]
                    );
                    if (studentExists.rows.length === 0) {
                        await sendNotification(app, {
                            userId: meeting.student_id,
                            type: 'advisor',
                            title,
                            message: studentMsg,
                            priority: 'high'
                        });
                    }

                    // Advisor reminder
                    const studentFirst = (meeting.student_name || 'Student').split(' ')[0];
                    const advisorMsg = `Your meeting with ${studentFirst} starts in ${win.label}.`;
                    const advisorExists = await db.query(
                        "SELECT id FROM notifications WHERE user_id = $1 AND title = $2 AND message LIKE $3",
                        [meeting.advisor_id, title, `%${win.label}%`]
                    );
                    if (advisorExists.rows.length === 0) {
                        await sendNotification(app, {
                            userId: meeting.advisor_id,
                            type: 'advisor',
                            title,
                            message: advisorMsg,
                            priority: 'high'
                        });
                    }
                }
            }
        }
    } catch (err) {
        console.error("Meeting Reminder Service Error:", err);
    }
};

const checkDeadlinesAndInactivity = async (app) => {
    try {
        const now = new Date();

        // 1. Check Assignments
        const assignments = await db.query(
            "SELECT * FROM student_assignments WHERE status != 'Completed' AND due_date > NOW()"
        );

        for (const assignment of assignments.rows) {
            const dueDate = new Date(assignment.due_date);
            const diffMs = dueDate - now;
            const diffHours = diffMs / (1000 * 60 * 60);

            const windows = [
                { h: 24, label: '24 hours' },
                { h: 12, label: '12 hours' },
                { h: 6, label: '6 hours' },
                { h: 3, label: '3 hours' },
                { h: 1, label: '1 hour' }
            ];

            for (const win of windows) {
                if (diffHours <= win.h && diffHours > (win.h - 0.5)) {
                    const title = `Deadline Reminder: ${assignment.title}`;
                    const message = `Your assignment for "${assignment.course}" is due in ${win.label}!`;
                    
                    const exists = await db.query(
                        "SELECT id FROM notifications WHERE user_id = $1 AND title = $2 AND message LIKE $3",
                        [assignment.user_id, title, `%${win.label}%`]
                    );

                    if (exists.rows.length === 0) {
                        await sendNotification(app, {
                            userId: assignment.user_id,
                            type: 'deadline',
                            title,
                            message,
                            priority: 'high'
                        });
                    }
                }
            }
        }

        // 2. AI Chatbot Inactivity (2-3 days)
        const students = await db.query("SELECT id, full_name FROM users WHERE role = 'student'");
        for (const student of students.rows) {
            const lastMsgResult = await db.query(
                "SELECT m.created_at FROM chat_messages m JOIN chats c ON m.chat_id = c.id WHERE c.user_id = $1 ORDER BY m.created_at DESC LIMIT 1",
                [student.id]
            );

            if (lastMsgResult.rows.length > 0) {
                const lastMsgDate = new Date(lastMsgResult.rows[0].created_at);
                const diffDays = (now - lastMsgDate) / (1000 * 60 * 60 * 24);

                if (diffDays >= 2 && diffDays < 4) {
                    const title = "We Miss You!";
                    const message = `Hey ${student.full_name.split(' ')[0]}, your AI Study Buddy is waiting! You haven't chatted in a couple of days. Ready to crush some goals?`;
                    
                    const exists = await db.query(
                        "SELECT id FROM notifications WHERE user_id = $1 AND title = $2 AND created_at > NOW() - INTERVAL '48 hours'",
                        [student.id, title]
                    );

                    if (exists.rows.length === 0) {
                        await sendNotification(app, {
                            userId: student.id,
                            type: 'ai',
                            title,
                            message,
                            priority: 'medium'
                        });
                    }
                }
            }
        }

        // 3. Unread Advisor Messages (24h reminder)
        const unreadAdvisorMsgs = await db.query(
            `SELECT m.student_id, m.content, u.full_name as advisor_name 
             FROM advisor_messages m 
             JOIN users u ON m.advisor_id = u.id 
             WHERE m.is_read = FALSE AND m.sender_id = m.advisor_id 
             AND m.created_at < NOW() - INTERVAL '24 hours'`
        );

        for (const msg of unreadAdvisorMsgs.rows) {
            const title = "Unread Advisor Message";
            const message = `You have an unread message from Dr. ${msg.advisor_name.split(' ').pop()} for over 24 hours. Please check your chat.`;

            const exists = await db.query(
                "SELECT id FROM notifications WHERE user_id = $1 AND title = $2 AND created_at > NOW() - INTERVAL '24 hours'",
                [msg.student_id, title]
            );

            if (exists.rows.length === 0) {
                await sendNotification(app, {
                    userId: msg.student_id,
                    type: 'advisor',
                    title,
                    message,
                    priority: 'medium'
                });
            }
        }

    } catch (err) {
        console.error("Reminder Service Error:", err);
    }
};

const startReminderService = (app) => {
    console.log("Notification Reminder Service started with real-time support...");
    // High-frequency meeting reminders (60/30/15 minutes)
    setInterval(() => checkAdvisorMeetingReminders(app), 60 * 1000);
    checkAdvisorMeetingReminders(app);

    // Other reminders (assignments, inactivity, unread messages)
    setInterval(() => checkDeadlinesAndInactivity(app), 15 * 60 * 1000);
    checkDeadlinesAndInactivity(app);
};

module.exports = { startReminderService };
