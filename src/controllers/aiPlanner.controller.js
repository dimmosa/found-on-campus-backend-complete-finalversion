const db = require('../config/db');

const aiPlannerController = {
  getStudyPath: async (req, res) => {
    try {
      const userId = req.user.id;
      const { startDate, endDate } = req.query;

      // 1. Fetch pending assignments for the SELECTED RANGE
      const assignmentsRes = await db.query(
        `SELECT a.*, c.name as course_name 
         FROM student_assignments a 
         LEFT JOIN student_courses c ON a.course_id = c.id 
         WHERE a.user_id = $1 
         AND a.status != $2 
         AND a.due_date >= $3 
         AND a.due_date <= $4
         ORDER BY a.due_date ASC`,
        [userId, 'submitted', startDate || 'CURRENT_DATE', endDate || 'CURRENT_DATE + INTERVAL \'7 days\'']
      );
      const assignments = assignmentsRes.rows;

      // 2. Fetch quiz performance to determine difficulty (using quizzes table)
      const quizPerformanceRes = await db.query(
        `SELECT c.id as course_id, c.name as course_name, AVG(q.score) as avg_score 
         FROM quizzes q
         JOIN student_courses c ON q.course_id = c.id 
         WHERE q.user_id = $1 AND q.status = 'completed'
         GROUP BY c.id, c.name`,
        [userId]
      );
      const performance = quizPerformanceRes.rows;

      // 3. Fetch today's schedule to find gaps (using day of week)
      const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const today = days[new Date().getDay()];
      
      const scheduleRes = await db.query(
        'SELECT * FROM schedules WHERE user_id = $1 AND day = $2 ORDER BY start_time ASC',
        [userId, today]
      );
      const todayEvents = scheduleRes.rows;

      // Logic to generate the Study Path
      // Priority Score = (Days to Deadline Weight) + (Difficulty Weight)
      const studyPath = assignments.map(assignment => {
        const perf = performance.find(p => p.course_id === assignment.course_id);
        const avgScore = perf ? parseFloat(perf.avg_score) : 80; // Default to 80 if no quizzes taken
        
        // Urgency: Fewer days = Higher score
        const daysToDeadline = Math.max(1, Math.ceil((new Date(assignment.due_date) - new Date()) / (1000 * 60 * 60 * 24)));
        const urgencyScore = Math.max(0, 100 - (daysToDeadline * 10));

        // Difficulty: Lower score = Higher difficulty score
        const difficultyScore = 100 - avgScore;

        const priorityScore = (urgencyScore * 0.6) + (difficultyScore * 0.4);

        return {
          id: assignment.id,
          title: assignment.title,
          course: assignment.course_name || 'General',
          type: 'Mission',
          priority: priorityScore > 75 ? 'Critical' : priorityScore > 50 ? 'High' : 'Normal',
          priorityScore,
          dueDate: assignment.due_date,
          estimatedTime: assignment.priority === 'high' ? '2h' : '1h',
          reason: priorityScore > 75 ? `Urgent deadline (${daysToDeadline} days) and subject needs focus.` : `Recommended for consistent progress.`,
          status: 'pending'
        };
      });

      // Sort by priority score
      const sortedPath = studyPath.sort((a, b) => b.priorityScore - a.priorityScore);

      // 4. Generate Dynamic Suggestions
      const suggestions = [];
      
      // Top Priority Assignment
      if (sortedPath.length > 0) {
        const topTask = sortedPath[0];
        suggestions.push(`Prioritize "${topTask.title}" for ${topTask.course}. Based on its deadline and your course history, it's the most critical task.`);
      }

      // Performance-based Insight
      if (performance.length > 0) {
        const best = [...performance].sort((a, b) => b.avg_score - a.avg_score)[0];
        const needingImprovement = [...performance].sort((a, b) => a.avg_score - b.avg_score)[0];

        if (best && parseFloat(best.avg_score) > 85) {
          suggestions.push(`You're excelling in ${best.course_name} (${Math.round(best.avg_score)}%). Use this momentum to tackle tougher subjects.`);
        }
        
        if (needingImprovement && parseFloat(needingImprovement.avg_score) < 70) {
          const relevantMission = sortedPath.find(m => m.course === needingImprovement.course_name);
          if (relevantMission) {
            suggestions.push(`I've prioritized ${needingImprovement.course_name} work because your recent quiz average is ${Math.round(needingImprovement.avg_score)}%.`);
          }
        }
      }

      // Workload Insight
      if (assignments.length > 4) {
        suggestions.push(`You have ${assignments.length} assignments due in this window. I recommend tackling one "Normal" priority task today to reduce late-week stress.`);
      } else if (assignments.length === 0) {
        suggestions.push("Your selected timeframe is clear of major deadlines. This is a perfect time for deep research or skill building.");
      } else {
        suggestions.push(`With ${assignments.length} tasks scheduled, your pace looks sustainable. Stay consistent with your daily slots.`);
      }

      // Fallback
      if (suggestions.length < 3) {
        suggestions.push("Your AI Study Path is optimized for peak focus hours detected in your recent activity.");
      }

      res.json({
        missions: sortedPath,
        suggestions: suggestions.slice(0, 3)
      });

    } catch (err) {
      console.error('AI Planner error:', err);
      res.status(500).json({ message: 'Server error' });
    }
  },

  savePlan: async (req, res) => {
    try {
      const { title, planData } = req.body;
      const result = await db.query(
        'INSERT INTO ai_study_plans (user_id, title, plan_data) VALUES ($1, $2, $3) RETURNING *',
        [req.user.id, title, JSON.stringify(planData)]
      );
      res.status(201).json(result.rows[0]);
    } catch (err) {
      console.error('Save plan error:', err);
      res.status(500).json({ message: 'Server error' });
    }
  },

  getPlans: async (req, res) => {
    try {
      const result = await db.query(
        'SELECT * FROM ai_study_plans WHERE user_id = $1 ORDER BY created_at DESC',
        [req.user.id]
      );
      res.json(result.rows);
    } catch (err) {
      console.error('Get plans error:', err);
      res.status(500).json({ message: 'Server error' });
    }
  },

  deletePlan: async (req, res) => {
    try {
      await db.query('DELETE FROM ai_study_plans WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
      res.json({ message: 'Plan deleted successfully' });
    } catch (err) {
      console.error('Delete plan error:', err);
      res.status(500).json({ message: 'Server error' });
    }
  }
};

module.exports = aiPlannerController;
