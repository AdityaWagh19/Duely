const express = require('express');
const auth = require('../middleware/auth');
const { userApiLimiter } = require('../middleware/rateLimit');
const validate = require('../middleware/validate');
const controller = require('../controllers/subscription.controller');
const {
  createSubscriptionSchema,
  updateSubscriptionSchema,
  listQuerySchema,
  idParamsSchema,
} = require('../schemas/subscription.schema');

const router = express.Router();

router.use(auth, userApiLimiter);

router
  .route('/')
  .get(validate({ query: listQuerySchema }), controller.list)
  .post(validate({ body: createSubscriptionSchema }), controller.create);

router
  .route('/:id')
  .get(validate({ params: idParamsSchema }), controller.getOne)
  .patch(
    validate({ params: idParamsSchema, body: updateSubscriptionSchema }),
    controller.update,
  )
  .delete(validate({ params: idParamsSchema }), controller.remove);

module.exports = router;
