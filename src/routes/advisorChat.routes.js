const express = require('express');
const router = express.Router();
const advisorChatController = require('../controllers/advisorChat.controller');
const authMiddleware = require('../middleware/auth.middleware');

router.use(authMiddleware);

// Chat Requests
router.post('/request', advisorChatController.requestChat);
router.get('/status', advisorChatController.getChatStatus);
router.post('/respond', advisorChatController.respondToRequest);
router.get('/pending-requests', advisorChatController.getPendingRequests);

// Messaging
router.post('/send', advisorChatController.sendMessage);
router.post('/broadcast', advisorChatController.sendBroadcast);
router.get('/messages/:otherId', advisorChatController.getMessages);
router.post('/mark-as-read/:otherId', advisorChatController.markAsRead);
router.get('/chat-list', advisorChatController.getChatList);

// Meetings
router.post('/meetings/request', advisorChatController.requestMeeting);
router.post('/meetings/schedule-direct', advisorChatController.scheduleMeetingDirectly);
router.post('/meetings/respond', advisorChatController.respondToMeeting);
router.get('/meetings', advisorChatController.getMeetings);

// Notes
router.get('/notes/:targetId', advisorChatController.getNotes);
router.post('/notes', advisorChatController.saveNotes);

module.exports = router;
