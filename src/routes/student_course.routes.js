const express = require('express');
const router = express.Router();
const multer = require('multer');
const studentCourseController = require('../controllers/student_course.controller');
const authMiddleware = require('../middleware/auth.middleware');
// Use memoryStorage so we can read file buffers for text extraction
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'text/plain',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Format not supported'), false);
    }
  }
});

// Course Routes
router.get('/', authMiddleware, studentCourseController.getCourses);
router.post('/', authMiddleware, studentCourseController.createCourse);
router.put('/:id', authMiddleware, studentCourseController.updateCourse);
router.delete('/:id', authMiddleware, studentCourseController.deleteCourse);

// Content Routes
router.get('/:courseId/content', authMiddleware, studentCourseController.getCourseContent);
router.post('/:courseId/content', authMiddleware, upload.single('file'), studentCourseController.addContent);
router.put('/content/:id', authMiddleware, upload.single('file'), studentCourseController.updateContent);
router.delete('/content/:id', authMiddleware, studentCourseController.deleteContent);

module.exports = router;
