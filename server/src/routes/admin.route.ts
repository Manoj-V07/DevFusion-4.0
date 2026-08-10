import { Router } from 'express';
import {
  getUsers,
  toggleUserStatus,
  getOrganizations,
  getWorkspaces,
  getSystemAuditLogs,
  getGlobalSettings,
  updateGlobalSettings,
} from '../controllers/admin.controller';
import { requireAuth, requireRoles } from '../middlewares/auth.middleware';

const router = Router();

/**
 * @openapi
 * tags:
 *   name: Admin Panel
 *   description: System-wide admin dashboard APIs (locked behind admin role).
 */

router.use(requireAuth);
router.use(requireRoles('admin'));

router.get('/users', getUsers);
router.put('/users/:id/status', toggleUserStatus);
router.get('/organizations', getOrganizations);
router.get('/workspaces', getWorkspaces);
router.get('/audit-logs', getSystemAuditLogs);
router.get('/settings', getGlobalSettings);
router.put('/settings', updateGlobalSettings);

export default router;
