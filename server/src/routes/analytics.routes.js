const express = require('express');
const auth = require('../middleware/auth');
const { userApiLimiter } = require('../middleware/rateLimit');
const validate = require('../middleware/validate');
const controller = require('../controllers/analytics.controller');
const { upcomingQuerySchema } = require('../schemas/analytics.schema');

const router = express.Router();

router.use(auth, userApiLimiter);

router.get('/summary', controller.summary);
router.get('/by-category', controller.byCategory);
router.get('/upcoming', validate({ query: upcomingQuerySchema }), controller.upcoming);

module.exports = router;
