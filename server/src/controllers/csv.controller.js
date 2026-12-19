const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const csvService = require('../services/csv.service');

const importCsv = asyncHandler(async (req, res) => {
  if (!req.file || !req.file.buffer) {
    throw new AppError(400, 'VALIDATION_ERROR', 'CSV file is required');
  }
  const report = await csvService.importSubscriptions(req.user._id, req.file.buffer);
  res.status(200).json({ success: true, data: report });
});

const exportCsv = asyncHandler(async (req, res) => {
  const { filename, csv } = await csvService.exportSubscriptions(req.user._id);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csv);
});

module.exports = { importCsv, exportCsv };
