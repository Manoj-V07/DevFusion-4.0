import { Router } from 'express';
import { globalSearch } from '../controllers/search.controller';
import { requireAuth, requireWorkspaceMember } from '../middlewares/auth.middleware';

const router = Router({ mergeParams: true });

/**
 * @openapi
 * tags:
 *   name: Search
 *   description: Universal workspace search.
 */

router.use(requireAuth);
router.use(requireWorkspaceMember);

router.get('/', globalSearch);

export default router;
