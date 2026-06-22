const Quiz = require('../models/quiz.model');
const db = require('../config/db');
const OpenAI = require('openai');
const { sendNotification } = require('../utils/notificationHelper');

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: process.env.GROQ_API_URL || "https://api.groq.com/openai/v1",
});

const GROQ_MODEL = "llama-3.1-8b-instant";

const quizController = {
  generateQuiz: async (req, res) => {
    try {
      const { title, courseId, contentIds, numQuestions, questionTypes } = req.body;
      const userId = req.user.id;

      // 1. Fetch content from database
      const contentResult = await db.query(
        `SELECT * FROM course_content WHERE id = ANY($1) AND course_id = $2`,
        [contentIds, courseId]
      );
      
      if (contentResult.rows.length === 0) {
        return res.status(400).json({ message: "No content found for the selected IDs" });
      }

      const combinedContent = contentResult.rows.map(c => `Title: ${c.title}\nContent: ${c.content || "Document file"}`).join("\n\n");

      // 2. Prepare AI Prompt
      const prompt = `
        You are an expert academic examiner. Generate a quiz based on the provided course content.
        Content:
        ${combinedContent}

        Requirements:
        - Number of questions: ${numQuestions}
        - Question types: mcq (Multiple Choice Questions ONLY)
        - Each question must be worth 1 mark.
        - For EVERY question, provide exactly 4 distinct options.
        - DO NOT generate short questions. All questions must be of type "mcq".

        Return ONLY a JSON object in this exact format:
        {
          "title": "${title}",
          "questions": [
            {
              "question": "The question text",
              "type": "mcq",
              "options": ["Option A", "Option B", "Option C", "Option D"],
              "correct_answer": "Option A",
              "marks": 1
            }
          ]
        }
      `;

      // 3. Call AI
      const completion = await openai.chat.completions.create({
        messages: [
          { role: "system", content: "You are an AI Quiz Generator. Always return valid JSON." },
          { role: "user", content: prompt }
        ],
        model: GROQ_MODEL,
        response_format: { type: "json_object" }
      });

      const aiResponse = JSON.parse(completion.choices[0].message.content);

      // 4. Save to Database
      const quiz = await Quiz.create({
        userId,
        courseId,
        title: aiResponse.title || title,
        contentIds,
        numQuestions: aiResponse.questions.length,
        questionTypes: 'mcq',
        totalMarks: aiResponse.questions.length
      });

      const questions = await Quiz.addQuestions(quiz.id, aiResponse.questions);

      await sendNotification(req.app, {
        userId,
        type: 'ai',
        title: 'Quiz Generated Successfully',
        message: `Your quiz "${aiResponse.title || title}" is ready for attempt.`,
        priority: 'regular'
      });

      res.status(201).json({ ...quiz, questions });

    } catch (err) {
      console.error("Quiz Generation Error:", err);
      res.status(500).json({ message: err.message });
    }
  },

  getUserQuizzes: async (req, res) => {
    try {
      const quizzes = await Quiz.findAllByUserId(req.user.id);
      res.json(quizzes);
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  },

  getQuizDetails: async (req, res) => {
    try {
      const quiz = await Quiz.findById(req.params.id, req.user.id);
      if (!quiz) return res.status(404).json({ message: "Quiz not found" });
      res.json(quiz);
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  },

  submitQuiz: async (req, res) => {
    try {
      const { id } = req.params;
      const { answers } = req.body; // Array of { questionId, student_answer }
      const userId = req.user.id;

      const quiz = await Quiz.findById(id, userId);
      if (!quiz) return res.status(404).json({ message: "Quiz not found" });
      if (quiz.status === 'completed') return res.status(400).json({ message: "Quiz already submitted" });

      let score = 0;
      const gradedAnswers = answers.map(ans => {
        const question = quiz.questions.find(q => q.id === ans.questionId);
        let isCorrect = false;

        if (question.type === 'mcq') {
          isCorrect = question.correct_answer.trim().toLowerCase() === ans.student_answer.trim().toLowerCase();
        } else {
          // For short answers, we'll do a simple includes or similarity check for now.
          // In a real app, we might use AI to grade short answers.
          // For now, let's keep it simple as requested.
          isCorrect = ans.student_answer.trim().toLowerCase().includes(question.correct_answer.trim().toLowerCase()) || 
                      question.correct_answer.trim().toLowerCase().includes(ans.student_answer.trim().toLowerCase());
        }

        if (isCorrect) score += (question.marks || 1);
        return { ...ans, is_correct: isCorrect };
      });

      const updatedQuiz = await Quiz.submitQuiz(id, userId, score, gradedAnswers);

      await sendNotification(req.app, {
        userId,
        type: 'ai',
        title: 'Quiz Result Available',
        message: `You've completed the quiz "${quiz.title}". Final Score: ${score}/${quiz.total_marks || quiz.num_questions}.`,
        priority: 'regular'
      });

      res.json(updatedQuiz);

    } catch (err) {
      console.error("Quiz Submission Error:", err);
      res.status(500).json({ message: err.message });
    }
  }
};

module.exports = quizController;
