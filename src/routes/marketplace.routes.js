const express = require('express');
const router = express.Router();
const multer = require('multer');
const marketplaceController = require('../controllers/marketplace.controller');
const authMiddleware = require('../middleware/auth.middleware');
const { makeCloudinaryStorage } = require('../config/cloudinary');

// Cloudinary storage — marketplace listing images
const storage = makeCloudinaryStorage('dim/marketplace', ['jpg', 'jpeg', 'png', 'webp']);

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB
});

router.get('/', authMiddleware, marketplaceController.getAllItems);
router.post('/', authMiddleware, upload.single('image'), marketplaceController.createItem);
router.put('/:id', authMiddleware, upload.single('image'), marketplaceController.updateItem);
router.delete('/:id', authMiddleware, marketplaceController.deleteItem);

module.exports = router;
