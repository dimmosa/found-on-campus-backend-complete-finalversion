const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const authMiddleware = require('../middleware/auth.middleware');

// @route   POST /api/auth/signup
// @desc    Register a user
router.post('/signup', authController.signup);

// @route   POST /api/auth/login
// @desc    Login a user
router.post('/login', authController.login);

// @route   GET /api/auth/profile
// @desc    Get user profile
router.get('/profile', authMiddleware, authController.getProfile);

// @route   PUT /api/auth/profile
// @desc    Update user profile
router.put('/profile', authMiddleware, authController.updateProfile);

// @route   GET /api/auth/advisor-counts
// @desc    Pending approvals, open reports, unread chats, unread notifications
router.get('/advisor-counts', authMiddleware, authController.getAdvisorCounts);

// @route   GET /api/auth/students
// @desc    Get all students for advisor's department
router.get('/students', authMiddleware, authController.getStudents);

// @route   PUT /api/auth/students/:id/status
// @desc    Update student approval status
router.put('/students/:id/status', authMiddleware, authController.updateStudentStatus);

// @route   DELETE /api/auth/students/:id
// @desc    Delete student account
router.delete('/students/:id', authMiddleware, authController.deleteStudent);

module.exports = router;
