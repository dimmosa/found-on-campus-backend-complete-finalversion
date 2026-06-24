const StudentAssignment = require('../models/student_assignment.model');
const StudentSchedule = require('../models/student_schedule.model');
const { sendNotification } = require('../utils/notificationHelper');
const { cloudinary } = require('../config/cloudinary');
const OpenAI = require('openai');
const { extractTextFromFile } = require('../utils/textExtractor');
const { Readable } = require('stream');

// Initialize Groq client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: process.env.GROQ_API_URL || "https://api.groq.com/openai/v1",
});

const GROQ_MODEL = "llama-3.1-8b-instant";
const VISION_MODEL = "llama-3.2-11b-vision-preview";

/** Convert "HH:MM" to total minutes since midnight for easy comparison. */
const timeToMinutes = (t) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

/** Convert potential Date object or string to YYYY-MM-DD */
const formatDate = (dateVal) => {
  if (!dateVal) return '';
  if (dateVal instanceof Date) {
    const year = dateVal.getFullYear();
    const month = String(dateVal.getMonth() + 1).padStart(2, '0');
    const day = String(dateVal.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return String(dateVal).split('T')[0];
};

/**
 * Returns true if the candidate slot overlaps ANY existing schedule item on the same date.
 * Overlap condition: slotStart < existingEnd AND slotEnd > existingStart
 */
const hasConflict = (slot, existingSchedule) => {
  const slotStart = timeToMinutes(slot.startTime);
  const slotEnd = timeToMinutes(slot.endTime);
  return existingSchedule.some((s) => {
    if (!s.date || !s.start_time || !s.end_time) return false;
    const existingDate = formatDate(s.date);
    if (existingDate !== slot.date) return false;
    const existStart = timeToMinutes(s.start_time);
    const existEnd = timeToMinutes(s.end_time);
    return slotStart < existEnd && slotEnd > existStart;
  });
};

const studentAssignmentController = {
  getAssignments: async (req, res) => {
    try {
      const assignments = await StudentAssignment.findAllByUserId(req.user.id);
      res.json(assignments);
    } catch (err) {
      res.status(400).json({ message: err.message });
    }
  },

  analyzeAssignment: async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded' });
      }

      const { deadline, preferences } = req.body;
      // req.file.buffer is available because we use multer memoryStorage
      const buffer = req.file.buffer;
      const extracted = await extractTextFromFile(buffer, req.file.mimetype, req.file.originalname);
      const existingSchedule = await StudentSchedule.findAllByUserId(req.user.id);

      // Upload to Cloudinary now (stream from buffer)
      const cloudinaryUrl = await new Promise((resolve, reject) => {
        const isRaw = !req.file.mimetype.startsWith('image/') && !req.file.mimetype.startsWith('video/');
        const uploadStream = cloudinary.uploader.upload_stream(
          { folder: 'dim/assignments', resource_type: isRaw ? 'raw' : 'auto', use_filename: true, unique_filename: true },
          (error, result) => {
            if (error) reject(error);
            else resolve(result.secure_url);
          }
        );
        const readable = new Readable();
        readable.push(buffer);
        readable.push(null);
        readable.pipe(uploadStream);
      });

      const today = new Date();
      const todayStr = today.toISOString().split('T')[0]; // YYYY-MM-DD
      const tomorrowDate = new Date(today);
      tomorrowDate.setDate(today.getDate() + 1);
      const tomorrowStr = tomorrowDate.toISOString().split('T')[0];

      const preferenceInstruction = preferences
        ? `CRITICAL SCHEDULING CONSTRAINT (you MUST obey this exactly, no exceptions):
"${preferences}"
Today is ${todayStr}. Tomorrow is ${tomorrowStr}.
If the student says "tomorrow only", ALL slots MUST be on ${tomorrowStr} and ONLY on ${tomorrowStr}.
If they say "one day", schedule everything on a single date.
If they mention "X days before deadline", all slots must be before that cutoff.
If they mention weekends/evenings/mornings, ALL slots must match that filter.
DO NOT schedule any slot outside the constraint above.`
        : `Today is ${todayStr}. Spread slots over multiple days leading to the deadline normally.`;

      const messages = [
        {
          role: "system",
          content: `You are an AI study assistant. You MUST follow the student's scheduling constraint exactly as a non-negotiable hard rule before doing anything else. Always return ONLY valid JSON.

${preferenceInstruction}`
        },
        { role: "user", content: [] }
      ];

      // Build a human-readable list of occupied time blocks for the prompt
      const busyBlocks = existingSchedule
        .filter(s => s.date && s.start_time && s.end_time)
        .map(s => `${formatDate(s.date)} ${s.start_time}-${s.end_time}`)
        .join(', ');

      const prompt = `
        Analyze this assignment and return a study plan.
        Today: ${todayStr}
        Deadline: ${deadline}
        ALREADY OCCUPIED TIME BLOCKS (you MUST NOT schedule inside any of these):
        ${busyBlocks || 'None'}.

        SCHEDULING RULE (repeat from system): ${preferenceInstruction}

        Return ONLY this exact JSON format, nothing else:
        {
          "title": "Short title of assignment",
          "course": "Course name/code",
          "aiBrief": "5-10 sentences overview of what needs to be done",
          "effort": "Estimated hours (e.g. '5-7 Hours')",
          "requirements": ["List of 3-5 core tasks"],
          "suggestedSlots": [
            {
              "date": "YYYY-MM-DD",
              "startTime": "HH:MM",
              "endTime": "HH:MM",
              "reason": "Why this slot was chosen"
            }
          ],
          "priority": "high/medium/low"
        }

        Rules for suggestedSlots:
        - Each slot is 1-3 hours long.
        - ALL slots MUST strictly follow the scheduling constraint above.
        - All slots MUST be before the deadline: ${deadline}.
        - Do NOT conflict with existing schedule.
        - If constrained to one day (e.g. "tomorrow only"), put ALL slots on that one date only.
      `;

      if (typeof extracted === 'object' && extracted.type === 'image') {
        messages[1].content = [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: `data:${extracted.mime};base64,${extracted.base64}` } }
        ];
      } else {
        messages[1].content = `${prompt}\n\nContent: ${extracted}`;
      }

      const completion = await openai.chat.completions.create({
        messages,
        model: (typeof extracted === 'object' && extracted.type === 'image') ? VISION_MODEL : GROQ_MODEL,
        response_format: { type: "json_object" }
      });

      const analysis = JSON.parse(completion.choices[0].message.content);

      // ── Server-side conflict guard ──────────────────────────────────────────
      // Strip any AI-suggested slot that overlaps an existing schedule item 
      // OR another already accepted AI-suggested slot.
      // This is deterministic and cannot be hallucinated away by the model.
      const safeSlots = [];
      const currentSchedule = [...existingSchedule];

      for (const slot of (analysis.suggestedSlots || [])) {
        if (!slot.date || !slot.startTime || !slot.endTime) {
          console.warn(`[Invalid Slot Removed] Missing date/time in AI slot: ${JSON.stringify(slot)}`);
          continue;
        }
        if (hasConflict(slot, currentSchedule)) {
          console.warn(`[Conflict Removed] ${slot.date} ${slot.startTime}-${slot.endTime} overlaps existing schedule.`);
          continue;
        }
        
        safeSlots.push(slot);
        currentSchedule.push({
          date: slot.date,
          start_time: slot.startTime,
          end_time: slot.endTime
        });
      }

      res.json({
        ...analysis,
        suggestedSlots: safeSlots,
        pdfUrl: cloudinaryUrl
      });

    } catch (err) {
      console.error("Analysis error:", err);
      res.status(500).json({ message: err.message });
    }
  },

  saveAndSchedule: async (req, res) => {
    try {
      const { title, course, courseId, dueDate, status, priority, aiBrief, effort, requirements, pdfUrl, suggestedSlots } = req.body;
      const assignment = await StudentAssignment.create({
        userId: req.user.id,
        title, course, courseId, dueDate, status, priority, aiBrief, effort, requirements,
        scheduledSlot: suggestedSlots.map(s => `${s.date}, ${s.startTime} - ${s.endTime}`).join('; '),
        pdfUrl
      });

      for (const slot of suggestedSlots) {
        await StudentSchedule.create({
          userId: req.user.id,
          title: `Assignment: ${title}`,
          type: 'assignment',
          date: slot.date,
          startTime: slot.startTime,
          endTime: slot.endTime,
          location: 'Personal Study',
          course,
          description: aiBrief,
          priority
        });
      }

      await sendNotification(req.app, {
        userId: req.user.id,
        type: 'deadline',
        title: 'Assignment Saved & Scheduled',
        message: `Your assignment "${title}" has been added and AI has scheduled ${suggestedSlots.length} study slots for you.`,
        priority: 'medium'
      });

      res.status(201).json(assignment);
    } catch (err) {
      res.status(400).json({ message: err.message });
    }
  },

  updateStatus: async (req, res) => {
    try {
      const updated = await StudentAssignment.updateStatus(req.params.id, req.user.id, req.body.status);
      res.json(updated);
    } catch (err) {
      res.status(400).json({ message: err.message });
    }
  },

  deleteAssignment: async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.id;

      // Fetch the assignment first so we know its title for cascade delete
      const assignment = await StudentAssignment.findById(id, userId);
      if (!assignment) {
        return res.status(404).json({ message: 'Assignment not found' });
      }

      // 1. Remove all schedule slots that were created for this assignment
      const removed = await StudentSchedule.deleteByAssignmentTitle(userId, assignment.title);
      console.log(`[Delete] Removed ${removed.length} schedule slot(s) for assignment "${assignment.title}"`);

      // 2. Delete the assignment itself
      await StudentAssignment.delete(id, userId);

      res.json({ message: 'Assignment and its schedule slots deleted successfully', slotsRemoved: removed.length });
    } catch (err) {
      console.error('Delete assignment error:', err);
      res.status(400).json({ message: err.message });
    }
  }
};

module.exports = studentAssignmentController;
