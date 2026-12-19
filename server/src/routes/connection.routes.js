const express = require('express');
const auth = require('../middleware/auth');
const { userApiLimiter } = require('../middleware/rateLimit');
const controller = require('../controllers/connection.controller');

const router = express.Router();

router.get('/', auth, userApiLimiter, controller.status);
router.get('/catalog', auth, userApiLimiter, controller.catalog);
router.get('/:provider/callback', controller.callback);
router.get('/:provider/connect', auth, userApiLimiter, controller.connect);
router.post('/:provider/scan', auth, userApiLimiter, controller.scan);
router.delete('/:provider', auth, userApiLimiter, controller.disconnect);

module.exports = router;
