const Chat = require('../models/chat.model');
const StudentCourse = require('../models/student_course.model');
const StudentAssignment = require('../models/student_assignment.model');
const db = require('../config/db');
const OpenAI = require('openai');
const { sendNotification } = require('../utils/notificationHelper');

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: process.env.GROQ_API_URL || "https://api.groq.com/openai/v1",
});

const GROQ_MODEL = "llama-3.1-8b-instant";

const chatController = {
  createChat: async (req, res) => {
    try {
      const { title, contextType, contextId } = req.body;
      const userId = req.user.id;

      let contextContent = "";
      let finalTitle = title || "New Chat";

      if (contextType === 'course' && contextId) {
        const course = await StudentCourse.findById(contextId, userId);
        if (course) {
          finalTitle = `Course: ${course.name}`;
          const contentResult = await db.query(`SELECT * FROM course_content WHERE course_id = $1`, [contextId]);
          contextContent = `Course: ${course.name}\nDescription: ${course.description}\n\nMaterials:\n` + 
            contentResult.rows.map(c => `- ${c.title}: ${c.content || "File attached"}`).join("\n");
        }
      } else if (contextType === 'assignment' && contextId) {
        const assignment = await StudentAssignment.findById(contextId, userId);
        if (assignment) {
          finalTitle = `Assignment: ${assignment.title}`;
          contextContent = `Assignment: ${assignment.title}\nCourse: ${assignment.course}\nBrief: ${assignment.ai_brief}\nRequirements: ${JSON.stringify(assignment.requirements)}`;
        }
      }

      const chat = await Chat.create({ userId, title: finalTitle, contextType, contextId });

      // If context provided, generate initial summary
      if (contextContent) {
        const prompt = `
          You are a helpful and friendly AI Study Assistant. The user has selected a context for this chat.
          Context Content:
          ${contextContent}

          Please provide a very brief (2-3 sentences) summary of what this is and how you can help the student with it.
          Then, ask them if they have any specific questions.
        `;

        const completion = await openai.chat.completions.create({
          messages: [{ role: "system", content: "You are a friendly AI Study Assistant." }, { role: "user", content: prompt }],
          model: GROQ_MODEL,
        });

        const summary = completion.choices[0].message.content;
        await Chat.addMessage({ chatId: chat.id, role: 'assistant', content: summary });
      }

      const updatedChat = await Chat.findById(chat.id, userId);
      res.status(201).json(updatedChat);

    } catch (err) {
      console.error("Create Chat Error:", err);
      res.status(500).json({ message: err.message });
    }
  },

  sendMessage: async (req, res) => {
    try {
      const { id } = req.params;
      const { content, attachmentUrl } = req.body;
      const userId = req.user.id;

      const chat = await Chat.findById(id, userId);
      if (!chat) return res.status(404).json({ message: "Chat not found" });

      // Save user message
      await Chat.addMessage({ chatId: id, role: 'user', content, attachmentUrl });

      // Prepare context for AI
      let contextInfo = "";
      if (chat.context_type === 'course' && chat.context_id) {
        const course = await StudentCourse.findById(chat.context_id, userId);
        const contentResult = await db.query(`SELECT * FROM course_content WHERE course_id = $1`, [chat.context_id]);
        const courseMaterials = contentResult.rows
          .map(c => `Material Title: ${c.title}\nMaterial Content: ${c.content || 'No text content'}`)
          .join('\n\n');
        contextInfo = `Context (Course): ${course?.name}.\nDescription: ${course?.description || ''}\n\nCourse Materials:\n${courseMaterials}`;
      } else if (chat.context_type === 'assignment' && chat.context_id) {
        const assignment = await StudentAssignment.findById(chat.context_id, userId);
        contextInfo = `Context (Assignment): ${assignment?.title}.\nCourse: ${assignment?.course}\nBrief: ${assignment?.ai_brief}\nRequirements: ${JSON.stringify(assignment?.requirements)}`;
      }

      const messages = [
        { 
          role: "system", 
          content: `You are a professional, friendly, and helpful AI Study Assistant for Found On Campus.
Your goal is to help the student succeed academically by answering questions clearly and concisely.
                    ${contextInfo ? `Current context: ${contextInfo}` : ''}
                    Guidelines:
                    - If the user asks something completely irrelevant to studies, academia, or the current context, gracefully guide them back to the topic.
                    - Be supportive and encouraging.
                    - Use the provided context to give specific answers.
                    - If you don't know something, be honest.`
        },
        ...chat.messages.map(m => ({ role: m.role, content: m.content })),
        { role: "user", content }
      ];

      const completion = await openai.chat.completions.create({
        messages,
        model: GROQ_MODEL,
      });

      const aiResponse = completion.choices[0].message.content;
      const assistantMessage = await Chat.addMessage({ chatId: id, role: 'assistant', content: aiResponse });

      res.json(assistantMessage);

    } catch (err) {
      console.error("Send Message Error:", err);
      res.status(500).json({ message: err.message });
    }
  },

  getChats: async (req, res) => {
    try {
      const chats = await Chat.findAllByUserId(req.user.id);
      res.json(chats);
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  },

  getChatDetails: async (req, res) => {
    try {
      const chat = await Chat.findById(req.params.id, req.user.id);
      if (!chat) return res.status(404).json({ message: "Chat not found" });
      res.json(chat);
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  },

  deleteChat: async (req, res) => {
    try {
      await Chat.delete(req.params.id, req.user.id);

      await sendNotification(req.app, {
        userId: req.user.id,
        type: 'ai',
        title: 'Chat Session Deleted',
        message: 'Your AI Chat session has been successfully removed from history.',
        priority: 'regular'
      });

      res.json({ message: "Chat deleted" });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  },

  generateFlashcards: async (req, res) => {
    try {
      const { id } = req.params;
      const { count } = req.body;
      const userId = req.user.id;

      const chat = await Chat.findById(id, userId);
      if (!chat) return res.status(404).json({ message: "Chat not found" });

      let contextInfo = "";
      if (chat.context_type === 'course' && chat.context_id) {
        const course = await StudentCourse.findById(chat.context_id, userId);
        const contentResult = await db.query(`SELECT * FROM course_content WHERE course_id = $1`, [chat.context_id]);
        contextInfo = `Course: ${course?.name}. Materials: ${contentResult.rows.map(c => c.title + ": " + c.content).join("\n")}`;
      } else if (chat.context_type === 'assignment' && chat.context_id) {
        const assignment = await StudentAssignment.findById(chat.context_id, userId);
        contextInfo = `Assignment: ${assignment?.title}. Brief: ${assignment?.ai_brief}. Requirements: ${JSON.stringify(assignment?.requirements)}`;
      }

      const prompt = `
        Based on the following context, generate ${count || 5} high-quality study flashcards.
        Context: ${contextInfo || "General discussion"}
        
        Return ONLY a JSON array of objects with "front" and "back" keys. 
        Example: [{"front": "What is React?", "back": "A JS library for building UIs"}]
      `;

      const completion = await openai.chat.completions.create({
        messages: [{ role: "system", content: "You are a professional study aid generator." }, { role: "user", content: prompt }],
        model: GROQ_MODEL,
        response_format: { type: "json_object" }
      });

      let flashcards;
      try {
        const content = completion.choices[0].message.content;
        const parsed = JSON.parse(content);
        flashcards = Array.isArray(parsed) ? parsed : (parsed.flashcards || parsed.cards || []);
      } catch (e) {
        console.error("Flashcard Parse Error:", e);
        return res.status(500).json({ message: "AI failed to generate valid flashcards" });
      }

      const messageContent = `📚 **I've generated ${flashcards.length} flashcards for you:**\n\n${JSON.stringify(flashcards)}`;
      const assistantMessage = await Chat.addMessage({ chatId: id, role: 'assistant', content: messageContent });

      res.json(assistantMessage);

    } catch (err) {
      console.error("Flashcards Error:", err);
      res.status(500).json({ message: err.message });
    }
  },

  generateMindmap: async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.id;

      const chat = await Chat.findById(id, userId);
      if (!chat) return res.status(404).json({ message: "Chat not found" });

      let contextInfo = "";
      if (chat.context_type === 'course' && chat.context_id) {
        const course = await StudentCourse.findById(chat.context_id, userId);
        const contentResult = await db.query(`SELECT * FROM course_content WHERE course_id = $1`, [chat.context_id]);
        contextInfo = `Course: ${course?.name}.\nMaterials:\n${contentResult.rows.map(c => `- ${c.title}: ${c.content || ''}`).join('\n')}`;
      } else if (chat.context_type === 'assignment' && chat.context_id) {
        const assignment = await StudentAssignment.findById(chat.context_id, userId);
        contextInfo = `Assignment: ${assignment?.title}.\nBrief: ${assignment?.ai_brief}\nRequirements: ${JSON.stringify(assignment?.requirements)}`;
      }

      const prompt = `
You output ONE study tree diagram as Mermaid only. Context:
${contextInfo || "General academic discussion"}

STRICT OUTPUT RULES:
1) First character of your reply must be backtick — output exactly ONE fenced block: \`\`\`mermaid ... \`\`\`
2) No text before or after the fence. No markdown headings. No apologies.
3) First line INSIDE the fence MUST be: flowchart TB
   (top-to-bottom tree so the root is on top and branches flow downward like a mind map.)
4) Use 8–18 nodes. Every node needs an ID (A, B, C1, …) and a short label in brackets, e.g. A[Central topic].
5) Connect ONLY with arrows: -->  Build a tree: one root node at top, main branches from root, then sub-branches.
6) Labels: plain English, max 6 words, no quotes inside labels, no HTML, no emoji, no parentheses except node shapes.
7) Do NOT use "mindmap" syntax. Do NOT use "graph TD" — use "flowchart TB" only.

Example shape:
\`\`\`mermaid
flowchart TB
  R[Main topic]
  R --> M1[Big idea one]
  R --> M2[Big idea two]
  M1 --> D1[Supporting detail]
  M2 --> D2[Supporting detail]
\`\`\`
      `.trim();

      const completion = await openai.chat.completions.create({
        messages: [
          {
            role: 'system',
            content:
              'You only output valid Mermaid inside a single ```mermaid code fence. Never add commentary outside the fence.',
          },
          { role: 'user', content: prompt },
        ],
        model: GROQ_MODEL,
        temperature: 0.35,
      });

      let mindmap = (completion.choices[0].message.content || '').trim();

      /** If model returned raw diagram without a fence, wrap it so the client can parse reliably. */
      if (!mindmap.includes('```')) {
        const first = mindmap.split('\n')[0]?.trim() || '';
        if (/^(flowchart|graph)\b/i.test(first)) {
          mindmap = `\`\`\`mermaid\n${mindmap.replace(/^```mermaid\s*/i, '').trim()}\n\`\`\``;
        }
      }

      /** Prefer flowchart TB for consistent tree layout in the UI. */
      mindmap = mindmap.replace(
        /(```mermaid\s*\n)\s*graph\s+(TD|TB)\b/gi,
        '$1flowchart TB'
      );

      const assistantMessage = await Chat.addMessage({ chatId: id, role: 'assistant', content: mindmap });

      res.json(assistantMessage);

    } catch (err) {
      console.error("Mindmap Error:", err);
      res.status(500).json({ message: err.message });
    }
  }
};

module.exports = chatController;
