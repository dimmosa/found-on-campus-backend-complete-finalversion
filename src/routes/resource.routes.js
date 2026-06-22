const express = require('express');
const router = express.Router();
const resourceController = require('../controllers/resource.controller');
const authMiddleware = require('../middleware/auth.middleware');

router.use(authMiddleware);

router.post('/', resourceController.createResource);
router.get('/', resourceController.getResources);
router.delete('/:id', resourceController.deleteResource);

module.exports = router;
