const asyncHandler = require('../utils/asyncHandler');
const authService = require('../services/auth.service');
const renewalService = require('../services/renewal.service');
const { serializeUser } = require('../utils/serialize');

const register = asyncHandler(async (req, res) => {
  const result = await authService.register(req.body);
  res.status(201).json({ success: true, data: result });
});

const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body);
  res.status(200).json({ success: true, data: result });
});

const me = asyncHandler(async (req, res) => {
  res.status(200).json({ success: true, data: { user: serializeUser(req.user) } });
});

const updateMe = asyncHandler(async (req, res) => {
  const previousAlertDays = req.user.alertDays;
  const user = await authService.updateProfile(req.user, req.body);

  // A changed alert window takes effect immediately for this user.
  if (req.body.alertDays !== undefined && req.body.alertDays !== previousAlertDays) {
    await renewalService.ensureFreshForUser(req.user._id, { force: true });
  }

  res.status(200).json({ success: true, data: { user } });
});

module.exports = { register, login, me, updateMe };
