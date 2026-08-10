import { Router } from 'express';
import {
  createWorkspace,
  getMyWorkspaces,
  getWorkspaceById,
  updateWorkspace,
  deleteWorkspace,
  inviteMember,
  joinWorkspace,
  updateMemberRole,
  removeMember,
} from '../controllers/workspace.controller';
import { requireAuth, requireEmailVerified, requireWorkspaceMember, requireWorkspaceRole } from '../middlewares/auth.middleware';

const router = Router();

/**
 * @openapi
 * tags:
 *   name: Workspaces
 *   description: Tenant workspaces management, invitations, and membership control.
 */

// Core Workspace Actions
router.post('/', requireAuth, requireEmailVerified, createWorkspace);
router.get('/', requireAuth, getMyWorkspaces);
router.post('/join', requireAuth, joinWorkspace);

// Specific Workspace Resource Actions
router.get('/:id', requireAuth, requireWorkspaceMember, getWorkspaceById);
router.put('/:id', requireAuth, requireWorkspaceMember, requireWorkspaceRole('workspace_owner'), updateWorkspace);
router.delete('/:id', requireAuth, requireWorkspaceMember, requireWorkspaceRole('workspace_owner'), deleteWorkspace);

// Membership Invitation Actions
router.post('/:id/invite', requireAuth, requireWorkspaceMember, requireWorkspaceRole('workspace_owner', 'project_manager'), inviteMember);
router.put('/:id/members/:userId/role', requireAuth, requireWorkspaceMember, requireWorkspaceRole('workspace_owner'), updateMemberRole);
router.delete('/:id/members/:userId', requireAuth, requireWorkspaceMember, requireWorkspaceRole('workspace_owner'), removeMember);

export default router;
