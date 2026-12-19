const asyncHandler = require('../utils/asyncHandler');
const notificationService = require('../services/notification.service');
const renewalService = require('../services/renewal.service');

const list = asyncHandler(async (req, res) => {
  await renewalService.ensureFreshForUser(req.user._id);
  const { items, unreadCount } = await notificationService.list(req.user._id);
  res.status(200).json({ success: true, data: items, meta: { unreadCount } });
});

const markRead = asyncHandler(async (req, res) => {
  const data = await notificationService.markRead(req.user._id, req.params.id);
  res.status(200).json({ success: true, data });
});

const markAllRead = asyncHandler(async (req, res) => {
  const data = await notificationService.markAllRead(req.user._id);
  res.status(200).json({ success: true, data });
});

module.exports = { list, markRead, markAllRead };
