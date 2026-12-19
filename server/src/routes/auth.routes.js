const express = require('express');
const authLimiter = require('../middleware/rateLimit').authLimiter;
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const controller = require('../controllers/auth.controller');
const {
  registerSchema,
  loginSchema,
  updateProfileSchema,
} = require('../schemas/auth.schema');

const router = express.Router();

router.post('/register', authLimiter, validate({ body: registerSchema }), controller.register);
router.post('/login', authLimiter, validate({ body: loginSchema }), controller.login);
router.get('/me', auth, controller.me);
router.patch('/me', auth, validate({ body: updateProfileSchema }), controller.updateMe);

module.exports = router;
