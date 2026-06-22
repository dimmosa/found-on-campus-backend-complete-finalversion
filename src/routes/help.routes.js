const express = require('express');
const router = express.Router();
const helpController = require('../controllers/help.controller');
const authMiddleware = require('../middleware/auth.middleware');

router.get('/', authMiddleware, helpController.getTickets);
router.get('/department', authMiddleware, helpController.getDepartmentTickets);
router.put('/:id/status', authMiddleware, helpController.updateTicketStatus);
router.post('/', authMiddleware, helpController.createTicket);

module.exports = router;
