import { Router } from 'express';
import { getProjectRiskPrediction, askWorkspaceChatbot } from '../controllers/ai.controller';
import { requireAuth, requireWorkspaceMember, requireProjectMember } from '../middlewares/auth.middleware';

const router = Router({ mergeParams: true });

/**
 * @openapi
 * tags:
 *   name: AI Features
 *   description: AI risk prediction models and semantic workspace chatbot.
 */

router.use(requireAuth);
router.use(requireWorkspaceMember);

router.get('/projects/:projectId/risk', requireProjectMember, getProjectRiskPrediction);
router.post('/chatbot', askWorkspaceChatbot);

export default router;
