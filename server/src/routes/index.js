const express = require('express');
const authRoutes = require('./auth.routes');
const subscriptionRoutes = require('./subscription.routes');
const analyticsRoutes = require('./analytics.routes');
const budgetRoutes = require('./budget.routes');
const notificationRoutes = require('./notification.routes');
const internalRoutes = require('./internal.routes');
const csvRoutes = require('./csv.routes');
const connectionRoutes = require('./connection.routes');
const discoverRoutes = require('./discover.routes');

const router = express.Router();

router.get('/health', (req, res) => {
  res.status(200).json({ success: true, data: { status: 'ok' } });
});

router.use('/auth', authRoutes);
router.use('/subscriptions', subscriptionRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/budgets', budgetRoutes);
router.use('/notifications', notificationRoutes);
router.use('/internal', internalRoutes);
router.use('/connections', connectionRoutes);
router.use(csvRoutes);
router.use(discoverRoutes);

module.exports = router;
