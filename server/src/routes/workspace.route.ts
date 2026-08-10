import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth, requireEmailVerified } from '../middlewares/auth.middleware';
import { ApiResponse } from '../utils/apiResponse';

const router = Router();

/**
 * @openapi
 * /api/v1/workspaces:
 *   post:
 *     summary: Create workspace (Test email verification block)
 *     description: Attempt to create a workspace. Allowed only if the user's email has been verified.
 *     tags:
 *       - Workspaces
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Workspace created successfully
 *       403:
 *         description: Forbidden (email not verified)
 */
router.post(
  '/workspaces',
  requireAuth,
  requireEmailVerified,
  (req: Request, res: Response, next: NextFunction) => {
    // If middleware passes, return success response
    return ApiResponse.success(
      res,
      { name: req.body.name || 'Test Workspace', ownerId: req.user?._id },
      'Workspace created successfully'
    );
  }
);

export default router;
