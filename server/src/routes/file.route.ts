import { Router } from 'express';
import {
  createFileOrFolder,
  listFiles,
  uploadNewVersion,
  deleteFileOrFolder,
} from '../controllers/file.controller';
import { requireAuth, requireWorkspaceMember, requireProjectMember } from '../middlewares/auth.middleware';

const router = Router({ mergeParams: true });

/**
 * @openapi
 * tags:
 *   name: Files
 *   description: Project drive file management, folder hierarchies, and version history.
 */

router.use(requireAuth);
router.use(requireWorkspaceMember);
router.use(requireProjectMember);

router.post('/', createFileOrFolder);
router.get('/', listFiles);
router.put('/:id/version', uploadNewVersion);
router.delete('/:id', deleteFileOrFolder);

export default router;
