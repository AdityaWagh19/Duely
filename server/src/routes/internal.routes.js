const express = require('express');
const cronAuth = require('../middleware/cronAuth');
const controller = require('../controllers/cron.controller');

const router = express.Router();

router.get('/cron/renewals', cronAuth, controller.renewals);
router.post('/cron/renewals', cronAuth, controller.renewals);

module.exports = router;
