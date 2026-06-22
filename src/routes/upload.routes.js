const express = require('express');
const router = express.Router();
const multer = require('multer');
const authMiddleware = require('../middleware/auth.middleware');
const { cloudinary, makeCloudinaryStorage } = require('../config/cloudinary');

// Cloudinary storage — chat attachments + voice notes
const storage = makeCloudinaryStorage('dim/chat', null);

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB
});

router.post('/', authMiddleware, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'No file uploaded' });
  }
  // Cloudinary returns the secure URL directly on req.file.path
  const fileUrl = req.file.path;
  res.json({ url: fileUrl });
});

module.exports = router;
