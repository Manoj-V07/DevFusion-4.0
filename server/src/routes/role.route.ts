import { Router } from 'express';
import { getPermissions, getRoles, createCustomRole } from '../controllers/role.controller';
import { requireAuth, requireWorkspaceMember, requireWorkspaceRole } from '../middlewares/auth.middleware';

const router = Router();

/**
 * @openapi
 * tags:
 *   name: Roles & Permissions
 *   description: System permissions query and custom roles customization.
 */

router.get('/permissions', requireAuth, getPermissions);
router.get('/roles', requireAuth, getRoles);

// Creating a custom role for a workspace requires being a workspace member and the workspace owner
router.post('/roles', requireAuth, requireWorkspaceMember, requireWorkspaceRole('workspace_owner'), createCustomRole);

export default router;
