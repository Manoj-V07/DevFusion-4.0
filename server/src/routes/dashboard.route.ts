import { Router } from 'express';
import { getDashboardSummary, getDashboardAnalytics } from '../controllers/dashboard.controller';
import { requireAuth, requireWorkspaceMember } from '../middlewares/auth.middleware';

const router = Router({ mergeParams: true });

/**
 * @openapi
 * tags:
 *   name: Dashboard
 *   description: Executive workspace dashboards and metrics.
 */

router.use(requireAuth);
router.use(requireWorkspaceMember);

router.get('/summary', getDashboardSummary);
router.get('/analytics', getDashboardAnalytics);

export default router;
