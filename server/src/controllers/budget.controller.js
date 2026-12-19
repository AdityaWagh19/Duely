const asyncHandler = require('../utils/asyncHandler');
const budgetService = require('../services/budget.service');
const renewalService = require('../services/renewal.service');

const list = asyncHandler(async (req, res) => {
  await renewalService.ensureFreshForUser(req.user._id);
  const data = await budgetService.listWithStatus(req.user._id);
  res.status(200).json({ success: true, data });
});

const upsert = asyncHandler(async (req, res) => {
  const data = await budgetService.upsert(
    req.user._id,
    req.params.category,
    req.body.monthlyLimit,
  );
  res.status(200).json({ success: true, data });
});

const remove = asyncHandler(async (req, res) => {
  await budgetService.remove(req.user._id, req.params.category);
  res.status(204).end();
});

module.exports = { list, upsert, remove };
