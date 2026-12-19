const express = require('express');
const multer = require('multer');
const auth = require('../middleware/auth');
const { userApiLimiter } = require('../middleware/rateLimit');
const controller = require('../controllers/csv.controller');
const AppError = require('../utils/AppError');
const { MAX_CSV_BYTES } = require('../utils/constants');

const CSV_MIME_TYPES = new Set([
  'text/csv',
  'application/csv',
  'text/x-csv',
  'application/vnd.ms-excel',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_CSV_BYTES, files: 1, fields: 5 },
  fileFilter(req, file, cb) {
    const filename = String(file.originalname || '').toLowerCase();
    const mimetype = String(file.mimetype || '').split(';')[0].trim().toLowerCase();
    if (!filename.endsWith('.csv')) {
      return cb(new AppError(400, 'VALIDATION_ERROR', 'Only .csv files are accepted'));
    }
    if (!CSV_MIME_TYPES.has(mimetype)) {
      return cb(
        new AppError(400, 'VALIDATION_ERROR', 'File must have a CSV-compatible content type'),
      );
    }
    return cb(null, true);
  },
});

const router = express.Router();

router.post('/import/csv', auth, userApiLimiter, upload.single('file'), controller.importCsv);
router.get('/export/csv', auth, userApiLimiter, controller.exportCsv);

module.exports = router;
