const AppError = require('../utils/AppError');
const Subscription = require('../models/Subscription');
const receiptService = require('./receipt.service');
const statementService = require('./statement.service');

const MAX_RECEIPT_TEXT = 20000;

/**
 * Flags candidates that look like subscriptions the user already tracks.
 * Matching is intentionally loose: "ChatGPT Plus" matches an existing
 * "ChatGPT", and "Netflix Standard" matches "Netflix".
 */
async function annotateDuplicates(userId, candidates) {
  if (!Array.isArray(candidates) || candidates.length === 0) return [];
  const existing = await Subscription.find({ userId }).select('name').lean();
  const names = existing
    .map((item) => ({ original: String(item.name || '').trim(), lower: String(item.name || '').trim().toLowerCase() }))
    .filter((item) => item.lower);

  return candidates.map((candidate) => {
    const name = String(candidate.name || '').trim().toLowerCase();
    const match = names.find(({ lower }) => {
      if (!name || !lower) return false;
      if (lower === name) return true;
      const shorter = Math.min(lower.length, name.length);
      if (shorter < 4) return false;
      return lower.startsWith(name) || name.startsWith(lower);
    });
    return { ...candidate, duplicateOf: match ? match.original : null };
  });
}

async function discoverReceiptText(userId, text, { now } = {}) {
  const normalized = String(text ?? '').trim();
  if (normalized.length < 12) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Paste a receipt or email with a few lines of text.');
  }
  if (normalized.length > MAX_RECEIPT_TEXT) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Pasted text must be 20,000 characters or fewer.');
  }
  const candidate = receiptService.parseReceiptText(normalized, { now });
  const candidates = candidate ? [receiptService.toPublicCandidate(candidate)] : [];
  return { candidates: await annotateDuplicates(userId, candidates) };
}

async function discoverReceiptFile(userId, buffer, filename, { now } = {}) {
  if (!buffer || buffer.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'The uploaded receipt file is empty.');
  }
  const lower = String(filename || '').toLowerCase();
  let candidate = null;
  if (lower.endsWith('.eml')) {
    try {
      candidate = await receiptService.parseEmlReceipt(buffer, { now, source: 'receipt' });
    } catch {
      throw new AppError(400, 'VALIDATION_ERROR', 'Could not read this .eml file. Export the email again and retry.');
    }
  } else if (lower.endsWith('.txt')) {
    candidate = receiptService.parseReceiptText(buffer.toString('utf8'), { now });
  } else {
    throw new AppError(400, 'VALIDATION_ERROR', 'Upload an .eml or .txt receipt file.');
  }
  const candidates = candidate ? [receiptService.toPublicCandidate(candidate)] : [];
  return { candidates: await annotateDuplicates(userId, candidates) };
}

async function discoverFromStatement(userId, buffer, { dateFormat = 'auto', now } = {}) {
  const { candidates, transactionsScanned } = statementService.analyzeStatement(buffer, {
    dateFormat,
    now,
  });
  return {
    candidates: await annotateDuplicates(userId, candidates),
    transactionsScanned,
  };
}

module.exports = {
  annotateDuplicates,
  discoverReceiptText,
  discoverReceiptFile,
  discoverFromStatement,
};
