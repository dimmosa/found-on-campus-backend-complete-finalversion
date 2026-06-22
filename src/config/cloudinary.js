const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const path = require('path');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

/**
 * Build a Cloudinary multer storage for a given folder.
 * @param {string} folder  - Cloudinary folder name (e.g. 'dim/assignments')
 * @param {string[]} [allowedFormats] - e.g. ['jpg','png','pdf']
 *        Pass null/undefined to allow all formats.
 */
const makeCloudinaryStorage = (folder, allowedFormats) => {
  return new CloudinaryStorage({
    cloudinary,
    params: async (req, file) => {
      const isRaw = !file.mimetype.startsWith('image/') && !file.mimetype.startsWith('video/') && !file.mimetype.startsWith('audio/');
      const ext = path.extname(file.originalname || '');
      const baseName = path.basename(file.originalname || 'file', ext)
        .replace(/[^a-zA-Z0-9_-]/g, '_'); // sanitize filename
      const uniqueName = `${baseName}-${Date.now()}`;

      return {
        folder,
        resource_type: isRaw ? 'raw' : 'auto',
        allowed_formats: allowedFormats || undefined,
        public_id: isRaw ? `${uniqueName}${ext}` : uniqueName,
      };
    },
  });
};

module.exports = { cloudinary, makeCloudinaryStorage };
