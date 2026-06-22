const express = require('express');
const router = express.Router();
const chatController = require('../controllers/chat.controller');
const authMiddleware = require('../middleware/auth.middleware');

router.use(authMiddleware);

router.get('/', chatController.getChats);
router.post('/', chatController.createChat);
router.get('/:id', chatController.getChatDetails);
router.post('/:id/messages', chatController.sendMessage);
router.post('/:id/tools/flashcards', chatController.generateFlashcards);
router.post('/:id/tools/mindmap', chatController.generateMindmap);
router.delete('/:id', chatController.deleteChat);

module.exports = router;
