const multer = require('multer');
const AppError = require('../utils/AppError');
const { MAX_CSV_BYTES } = require('../utils/constants');

const RECEIPT_EXTENSIONS = ['.eml', '.txt'];
const RECEIPT_MIME_TYPES = new Set([
  'message/rfc822',
  'text/plain',
  'application/octet-stream',
  'application/eml',
]);

const STATEMENT_MIME_TYPES = new Set([
  'text/csv',
  'application/csv',
  'text/x-csv',
  'application/vnd.ms-excel',
  'application/octet-stream',
]);

function normalizedMime(file) {
  return String(file.mimetype || '').split(';')[0].trim().toLowerCase();
}

const receiptUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_CSV_BYTES, files: 1, fields: 5, fieldSize: 512 * 1024 },
  fileFilter(req, file, cb) {
    const filename = String(file.originalname || '').toLowerCase();
    const mime = normalizedMime(file);
    if (!RECEIPT_EXTENSIONS.some((extension) => filename.endsWith(extension))) {
      return cb(new AppError(400, 'VALIDATION_ERROR', 'Upload an .eml or .txt receipt file.'));
    }
    if (mime && !RECEIPT_MIME_TYPES.has(mime)) {
      return cb(new AppError(400, 'VALIDATION_ERROR', 'Upload an .eml or .txt receipt file.'));
    }
    return cb(null, true);
  },
});

const statementUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_CSV_BYTES, files: 1, fields: 5, fieldSize: 64 * 1024 },
  fileFilter(req, file, cb) {
    const filename = String(file.originalname || '').toLowerCase();
    const mime = normalizedMime(file);
    if (!filename.endsWith('.csv')) {
      return cb(new AppError(400, 'VALIDATION_ERROR', 'Only .csv statement files are accepted.'));
    }
    if (mime && !STATEMENT_MIME_TYPES.has(mime)) {
      return cb(new AppError(400, 'VALIDATION_ERROR', 'Only .csv statement files are accepted.'));
    }
    return cb(null, true);
  },
});

module.exports = { receiptUpload, statementUpload };
