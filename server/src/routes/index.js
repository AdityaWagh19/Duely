const express = require('express');
const authRoutes = require('./auth.routes');
const subscriptionRoutes = require('./subscription.routes');

const router = express.Router();

router.get('/health', (req, res) => {
  res.status(200).json({ success: true, data: { status: 'ok' } });
});

router.use('/auth', authRoutes);
router.use('/subscriptions', subscriptionRoutes);

module.exports = router;
