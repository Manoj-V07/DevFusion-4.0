import { Router } from 'express';
import { getChannelMessages } from '../controllers/chat.controller';
import { requireAuth, requireWorkspaceMember } from '../middlewares/auth.middleware';

const router = Router({ mergeParams: true });

/**
 * @openapi
 * tags:
 *   name: Chat
 *   description: Real-time chat history endpoints.
 */

router.use(requireAuth);
router.use(requireWorkspaceMember);

router.get('/channels/:channelId/messages', getChannelMessages);

export default router;
