const express = require('express');
const router = express.Router();
const studentScheduleController = require('../controllers/student_schedule.controller');
const authMiddleware = require('../middleware/auth.middleware');

router.get('/', authMiddleware, studentScheduleController.getSchedule);
router.post('/', authMiddleware, studentScheduleController.addSchedule);
router.put('/:id', authMiddleware, studentScheduleController.updateSchedule);
router.delete('/:id', authMiddleware, studentScheduleController.deleteSchedule);

module.exports = router;
