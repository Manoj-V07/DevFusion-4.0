import { Router } from 'express';
import {
  createWikiPage,
  getProjectWikiPages,
  getWikiPageById,
  updateWikiPage,
  deleteWikiPage,
  restoreWikiVersion,
} from '../controllers/wiki.controller';
import { requireAuth, requireWorkspaceMember, requireProjectMember } from '../middlewares/auth.middleware';

const router = Router({ mergeParams: true });

/**
 * @openapi
 * tags:
 *   name: Wiki
 *   description: Collaborative documentation system (nested pages, versions, and search).
 */

router.use(requireAuth);
router.use(requireWorkspaceMember);
router.use(requireProjectMember);

router.post('/', createWikiPage);
router.get('/', getProjectWikiPages);
router.get('/:id', getWikiPageById);
router.put('/:id', updateWikiPage);
router.delete('/:id', deleteWikiPage);
router.post('/:id/restore', restoreWikiVersion);

export default router;
