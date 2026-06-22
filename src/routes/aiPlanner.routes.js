const express = require('express');
const router = express.Router();
const aiPlannerController = require('../controllers/aiPlanner.controller');
const authMiddleware = require('../middleware/auth.middleware');

router.use(authMiddleware);

router.get('/study-path', aiPlannerController.getStudyPath);
router.post('/plans', aiPlannerController.savePlan);
router.get('/plans', aiPlannerController.getPlans);
router.delete('/plans/:id', aiPlannerController.deletePlan);

module.exports = router;
