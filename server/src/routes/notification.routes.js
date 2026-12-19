const express = require('express');
const auth = require('../middleware/auth');
const { userApiLimiter } = require('../middleware/rateLimit');
const validate = require('../middleware/validate');
const controller = require('../controllers/notification.controller');
const { idParamsSchema } = require('../schemas/common');

const router = express.Router();

router.use(auth, userApiLimiter);

router.get('/', controller.list);
router.post('/read-all', controller.markAllRead);
router.patch('/:id/read', validate({ params: idParamsSchema }), controller.markRead);

module.exports = router;
