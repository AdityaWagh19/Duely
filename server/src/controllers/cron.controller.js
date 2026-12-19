const asyncHandler = require('../utils/asyncHandler');
const renewalService = require('../services/renewal.service');

/** Runs the idempotent all-users renewal sweep for an external scheduler. */
const renewals = asyncHandler(async (req, res) => {
  const data = await renewalService.sweepAll();
  res.status(200).json({ success: true, data });
});

module.exports = { renewals };
