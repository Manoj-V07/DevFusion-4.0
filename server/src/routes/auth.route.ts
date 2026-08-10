import { Router } from 'express';
import {
  register,
  verifyEmail,
  login,
  googleLogin,
  refreshToken,
  forgotPassword,
  resetPassword,
  logout,
  logoutAll,
  setup2FA,
  verify2FA,
  verify2FALogin,
} from '../controllers/auth.controller';
import { requireAuth } from '../middlewares/auth.middleware';

const router = Router();

/**
 * @openapi
 * tags:
 *   name: Authentication
 *   description: User registration, login, JWT token rotation, OTP reset, and TOTP 2FA.
 */

router.post('/register', register);
router.get('/verify-email', verifyEmail);
router.post('/login', login);
router.post('/google', googleLogin);
router.post('/refresh', refreshToken);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.post('/logout', logout);
router.post('/logout-all', logoutAll);

// 2FA TOTP Actions (Require Auth)
router.post('/2fa/setup', requireAuth, setup2FA);
router.post('/2fa/verify', requireAuth, verify2FA);
router.post('/2fa/login', verify2FALogin);

export default router;
