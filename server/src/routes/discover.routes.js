const express = require('express');
const auth = require('../middleware/auth');
const { userApiLimiter } = require('../middleware/rateLimit');
const { receiptUpload, statementUpload } = require('../middleware/uploads');
const controller = require('../controllers/discover.controller');

const router = express.Router();

router.post(
  '/discover/receipts',
  auth,
  userApiLimiter,
  receiptUpload.single('file'),
  controller.receipts,
);
router.post(
  '/discover/statement',
  auth,
  userApiLimiter,
  statementUpload.single('file'),
  controller.statement,
);

module.exports = router;
