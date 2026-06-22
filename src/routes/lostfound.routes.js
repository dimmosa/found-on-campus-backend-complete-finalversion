const express = require('express');
const router = express.Router();
const multer = require('multer');
const lostFoundController = require('../controllers/lostfound.controller');
const authMiddleware = require('../middleware/auth.middleware');
const { makeCloudinaryStorage } = require('../config/cloudinary');

// Cloudinary storage — lost & found item images
const storage = makeCloudinaryStorage('dim/lostfound', ['jpg', 'jpeg', 'png', 'webp']);

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB
});

router.get('/', authMiddleware, lostFoundController.getAllItems);
router.post('/', authMiddleware, upload.single('image'), lostFoundController.createItem);
router.put('/:id', authMiddleware, upload.single('image'), lostFoundController.updateItem);
router.delete('/:id', authMiddleware, lostFoundController.deleteItem);

module.exports = router;
