const asyncHandler = require('../utils/asyncHandler');
const analyticsService = require('../services/analytics.service');
const renewalService = require('../services/renewal.service');

const summary = asyncHandler(async (req, res) => {
  await renewalService.ensureFreshForUser(req.user._id);
  const data = await analyticsService.getSummary(req.user._id);
  res.status(200).json({ success: true, data });
});

const byCategory = asyncHandler(async (req, res) => {
  await renewalService.ensureFreshForUser(req.user._id);
  const data = await analyticsService.getByCategory(req.user._id);
  res.status(200).json({ success: true, data });
});

const upcoming = asyncHandler(async (req, res) => {
  await renewalService.ensureFreshForUser(req.user._id);
  const data = await analyticsService.getUpcoming(req.user._id, req.query.days);
  res.status(200).json({ success: true, data });
});

module.exports = { summary, byCategory, upcoming };
