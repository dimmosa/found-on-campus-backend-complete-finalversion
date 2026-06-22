const express = require('express');
const router = express.Router();
const quizController = require('../controllers/quiz.controller');
const authMiddleware = require('../middleware/auth.middleware');

router.use(authMiddleware);

router.get('/', quizController.getUserQuizzes);
router.post('/generate', quizController.generateQuiz);
router.get('/:id', quizController.getQuizDetails);
router.post('/:id/submit', quizController.submitQuiz);

module.exports = router;
