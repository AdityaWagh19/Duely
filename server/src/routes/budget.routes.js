const express = require('express');
const auth = require('../middleware/auth');
const { userApiLimiter } = require('../middleware/rateLimit');
const validate = require('../middleware/validate');
const controller = require('../controllers/budget.controller');
const { categoryParamsSchema, upsertBudgetSchema } = require('../schemas/budget.schema');

const router = express.Router();

router.use(auth, userApiLimiter);

router.get('/', controller.list);
router.put(
  '/:category',
  validate({ params: categoryParamsSchema, body: upsertBudgetSchema }),
  controller.upsert,
);
router.delete('/:category', validate({ params: categoryParamsSchema }), controller.remove);

module.exports = router;
