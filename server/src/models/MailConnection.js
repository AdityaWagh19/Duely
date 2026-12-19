const mongoose = require('mongoose');

const MAIL_PROVIDERS = Object.freeze(['gmail']);

const mailConnectionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User is required'],
      index: true,
    },
    provider: {
      type: String,
      required: true,
      enum: { values: MAIL_PROVIDERS, message: 'Unsupported mail provider' },
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    /** AES-256-GCM encrypted refresh token (see utils/secretBox.js). */
    refreshToken: {
      type: String,
      required: true,
      select: false,
    },
    scope: {
      type: String,
      default: '',
      maxlength: 500,
    },
    lastSyncedAt: {
      type: Date,
      default: null,
    },
    needsReconnect: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

mailConnectionSchema.index({ userId: 1, provider: 1 }, { unique: true });

const MailConnection = mongoose.model('MailConnection', mailConnectionSchema);
MailConnection.PROVIDERS = MAIL_PROVIDERS;

module.exports = MailConnection;
