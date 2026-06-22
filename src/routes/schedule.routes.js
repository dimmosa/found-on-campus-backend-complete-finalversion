const express = require('express');
const router = express.Router();
const scheduleController = require('../controllers/schedule.controller');
const authMiddleware = require('../middleware/auth.middleware');

// @route   GET /api/schedule
// @desc    Get user schedule including office hours
router.get('/', authMiddleware, scheduleController.getSchedule);

// @route   POST /api/schedule
// @desc    Add new schedule item
router.post('/', authMiddleware, scheduleController.addSchedule);

// @route   PUT /api/schedule/:id
// @desc    Update a schedule item
router.put('/:id', authMiddleware, scheduleController.updateSchedule);

// @route   DELETE /api/schedule/:id
// @desc    Delete a schedule item
router.delete('/:id', authMiddleware, scheduleController.deleteSchedule);

module.exports = router;
