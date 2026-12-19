const asyncHandler = require('../utils/asyncHandler');
const subscriptionService = require('../services/subscription.service');

const list = asyncHandler(async (req, res) => {
  const { items, meta } = await subscriptionService.list(req.user._id, req.query);
  res.status(200).json({ success: true, data: items, meta });
});

const create = asyncHandler(async (req, res) => {
  const subscription = await subscriptionService.create(req.user._id, req.body);
  res.status(201).json({ success: true, data: subscription });
});

const getOne = asyncHandler(async (req, res) => {
  const subscription = await subscriptionService.getById(req.user._id, req.params.id);
  res.status(200).json({ success: true, data: subscription });
});

const update = asyncHandler(async (req, res) => {
  const subscription = await subscriptionService.update(req.user._id, req.params.id, req.body);
  res.status(200).json({ success: true, data: subscription });
});

const remove = asyncHandler(async (req, res) => {
  await subscriptionService.remove(req.user._id, req.params.id);
  res.status(204).end();
});

module.exports = { list, create, getOne, update, remove };
