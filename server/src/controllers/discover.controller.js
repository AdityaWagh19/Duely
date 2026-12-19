const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const discoveryService = require('../services/discovery.service');

const DATE_FORMATS = ['auto', 'dmy', 'mdy'];

const receipts = asyncHandler(async (req, res) => {
  let result;
  if (req.file) {
    result = await discoveryService.discoverReceiptFile(
      req.user._id,
      req.file.buffer,
      req.file.originalname,
    );
  } else {
    const text = req.body?.text;
    if (typeof text !== 'string' || !text.trim()) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Upload a receipt file or paste receipt text.');
    }
    result = await discoveryService.discoverReceiptText(req.user._id, text);
  }
  res.status(200).json({ success: true, data: { ...result, source: 'receipt' } });
});

const statement = asyncHandler(async (req, res) => {
  if (!req.file || !req.file.buffer) {
    throw new AppError(400, 'VALIDATION_ERROR', 'A statement CSV file is required.');
  }
  const dateFormat = String(req.body?.dateFormat || 'auto').toLowerCase();
  if (!DATE_FORMATS.includes(dateFormat)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Date format must be auto, dmy or mdy.');
  }
  const result = await discoveryService.discoverFromStatement(req.user._id, req.file.buffer, {
    dateFormat,
  });
  res.status(200).json({ success: true, data: { ...result, source: 'statement' } });
});

module.exports = { receipts, statement };
