import { Router } from 'express';
import { createOrg, getOrgBilling, updateOrgBilling } from '../controllers/org.controller';
import { requireAuth } from '../middlewares/auth.middleware';

const router = Router();

/**
 * @openapi
 * tags:
 *   name: Organizations
 *   description: Tenant organizations management and billing configurations.
 */

router.post('/', requireAuth, createOrg);
router.get('/:id/billing', requireAuth, getOrgBilling);
router.put('/:id/billing', requireAuth, updateOrgBilling);

export default router;
