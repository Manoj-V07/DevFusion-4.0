import { Router } from 'express';
import {
  handleGithubWebhook,
  getWorkspaceIntegrations,
  toggleIntegration,
} from '../controllers/integration.controller';
import { requireAuth, requireWorkspaceMember } from '../middlewares/auth.middleware';

const router = Router({ mergeParams: true });

/**
 * @openapi
 * tags:
 *   name: Integrations
 *   description: Integrations configurations and external systems webhook processors.
 */

// Public webhook endpoint (No Auth / Workspace middleware so GitHub can trigger it)
router.post('/github/webhook', handleGithubWebhook);

// Protected endpoints for listing/configuring workspace integrations
router.get('/workspaces/:workspaceId', requireAuth, requireWorkspaceMember, getWorkspaceIntegrations);
router.put('/workspaces/:workspaceId/:id/toggle', requireAuth, requireWorkspaceMember, toggleIntegration);

export default router;
