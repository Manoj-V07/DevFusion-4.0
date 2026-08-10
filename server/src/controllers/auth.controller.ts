import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import { generateSecret, generateURI, verify } from 'otplib';
import QRCode from 'qrcode';
import { User, IUser } from '../models/user.model';
import { AppError } from '../utils/appError';
import { ApiResponse } from '../utils/apiResponse';
import { mailService } from '../config/mail.service';
import { logger } from '../config/logger';

// Helpers
const JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'default_access_secret';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'default_refresh_secret';
const JWT_TEMP_SECRET = process.env.JWT_TEMP_SECRET || 'default_temp_secret';

const hashToken = (token: string): string => {
  return crypto.createHash('sha256').update(token).digest('hex');
};

const generateTokens = (user: IUser) => {
  const accessToken = jwt.sign({ id: user._id, role: user.role }, JWT_ACCESS_SECRET, {
    expiresIn: '15m',
  });
  const refreshToken = jwt.sign({ id: user._id }, JWT_REFRESH_SECRET, {
    expiresIn: '7d',
  });
  return { accessToken, refreshToken };
};

const sendRefreshTokenCookie = (res: Response, token: string) => {
  res.cookie('refreshToken', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });
};

export const register = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return next(new AppError('Please provide name, email and password', 400));
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return next(new AppError('Email address is already in use', 400));
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const verificationTokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    const newUser = await User.create({
      name,
      email,
      password: hashedPassword,
      verificationToken,
      verificationTokenExpires,
    });

    await mailService.sendVerificationEmail(email, name, verificationToken);

    return ApiResponse.success(
      res,
      { id: newUser._id, email: newUser.email, name: newUser.name },
      'Registration successful. Please verify your email.',
      211
    );
  } catch (error) {
    next(error);
  }
};

export const verifyEmail = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { token } = req.query;

    if (!token) {
      return next(new AppError('Verification token is missing', 400));
    }

    const user = await User.findOne({
      verificationToken: token,
      verificationTokenExpires: { $gt: new Date() },
    });

    if (!user) {
      return next(new AppError('Verification token is invalid or has expired', 400));
    }

    user.emailVerified = true;
    user.verificationToken = undefined;
    user.verificationTokenExpires = undefined;
    await user.save();

    return ApiResponse.success(res, null, 'Email successfully verified. You can now log in.');
  } catch (error) {
    next(error);
  }
};

export const login = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return next(new AppError('Please provide email and password', 400));
    }

    const user = await User.findOne({ email });
    if (!user || !user.password) {
      return next(new AppError('Invalid email or password', 401));
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return next(new AppError('Invalid email or password', 401));
    }

    if (user.status === 'suspended') {
      return next(new AppError('Your account has been suspended', 403));
    }

    // Check if 2FA is enabled
    if (user.twoFactorEnabled) {
      const tempToken = jwt.sign({ id: user._id, type: '2fa' }, JWT_TEMP_SECRET, {
        expiresIn: '5m',
      });
      return ApiResponse.success(
        res,
        { twoFactorRequired: true, tempToken },
        'Two-factor authentication code required.'
      );
    }

    const { accessToken, refreshToken } = generateTokens(user);
    const tokenHash = hashToken(refreshToken);

    // Save session
    user.sessions.push({
      tokenHash,
      device: req.headers['user-agent'],
      lastUsed: new Date(),
    });
    await user.save();

    sendRefreshTokenCookie(res, refreshToken);

    return ApiResponse.success(
      res,
      {
        accessToken,
        user: { id: user._id, email: user.email, name: user.name, role: user.role, emailVerified: user.emailVerified },
      },
      'Logged in successfully'
    );
  } catch (error) {
    next(error);
  }
};

export const googleLogin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { idToken } = req.body;

    if (!idToken) {
      return next(new AppError('Google ID token is required', 400));
    }

    let email = '';
    let name = '';
    let googleId = '';
    let avatarUrl = '';

    // Verify Google ID Token
    if (process.env.GOOGLE_CLIENT_ID) {
      const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
      const ticket = await client.verifyIdToken({
        idToken,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      const payload = ticket.getPayload();
      if (!payload || !payload.email || !payload.sub) {
        return next(new AppError('Invalid Google token payload', 400));
      }
      email = payload.email;
      name = payload.name || '';
      googleId = payload.sub;
      avatarUrl = payload.picture || '';
    } else {
      // Local Mock Decoded payload for testing if CLIENT_ID is missing
      logger.warn('⚠️ Google Client ID not set. Parsing token as mock for testing.');
      try {
        const decodedMock = jwt.decode(idToken) as any;
        if (decodedMock) {
          email = decodedMock.email;
          name = decodedMock.name || decodedMock.email.split('@')[0];
          googleId = decodedMock.sub || decodedMock.googleId || 'mock_google_id_123';
          avatarUrl = decodedMock.picture || '';
        } else {
          // Parse string as JSON/text fallback
          const data = JSON.parse(idToken);
          email = data.email;
          name = data.name || email.split('@')[0];
          googleId = data.googleId || 'mock_google_id_123';
          avatarUrl = data.avatarUrl || '';
        }
      } catch (err) {
        return next(new AppError('Invalid Mock Google ID Token payload structure', 400));
      }
    }

    let user = await User.findOne({ email });

    if (!user) {
      user = await User.create({
        name,
        email,
        googleId,
        avatarUrl,
        emailVerified: true, // Google verified
      });
    } else {
      if (!user.googleId) {
        user.googleId = googleId;
      }
      if (avatarUrl && !user.avatarUrl) {
        user.avatarUrl = avatarUrl;
      }
      // Auto verify email since Google verified it
      user.emailVerified = true;
      await user.save();
    }

    if (user.status === 'suspended') {
      return next(new AppError('Your account has been suspended', 403));
    }

    if (user.twoFactorEnabled) {
      const tempToken = jwt.sign({ id: user._id, type: '2fa' }, JWT_TEMP_SECRET, {
        expiresIn: '5m',
      });
      return ApiResponse.success(
        res,
        { twoFactorRequired: true, tempToken },
        'Two-factor authentication code required.'
      );
    }

    const { accessToken, refreshToken } = generateTokens(user);
    const tokenHash = hashToken(refreshToken);

    user.sessions.push({
      tokenHash,
      device: req.headers['user-agent'],
      lastUsed: new Date(),
    });
    await user.save();

    sendRefreshTokenCookie(res, refreshToken);

    return ApiResponse.success(
      res,
      {
        accessToken,
        user: { id: user._id, email: user.email, name: user.name, role: user.role, emailVerified: user.emailVerified },
      },
      'Google Login successful'
    );
  } catch (error) {
    next(error);
  }
};

export const refreshToken = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = req.cookies.refreshToken;

    if (!token) {
      return next(new AppError('Refresh token is missing', 401));
    }

    let decoded: any;
    try {
      decoded = jwt.verify(token, JWT_REFRESH_SECRET);
    } catch (err) {
      return next(new AppError('Invalid or expired refresh token', 401));
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      return next(new AppError('User not found', 401));
    }

    const currentHash = hashToken(token);
    const sessionIndex = user.sessions.findIndex((s) => s.tokenHash === currentHash);

    if (sessionIndex === -1) {
      // Token Reuse Attack detected! Clear all sessions for security
      user.sessions = [];
      await user.save();
      res.clearCookie('refreshToken');
      return next(new AppError('Token theft detected. Logging out from all devices.', 401));
    }

    // Refresh Token Rotation
    const { accessToken, refreshToken: newRefreshToken } = generateTokens(user);
    const newHash = hashToken(newRefreshToken);

    // Replace old session with new session details
    user.sessions[sessionIndex] = {
      tokenHash: newHash,
      device: req.headers['user-agent'],
      lastUsed: new Date(),
    };
    await user.save();

    sendRefreshTokenCookie(res, newRefreshToken);

    return ApiResponse.success(res, { accessToken }, 'Token refreshed successfully');
  } catch (error) {
    next(error);
  }
};

export const forgotPassword = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email } = req.body;

    if (!email) {
      return next(new AppError('Please provide an email address', 400));
    }

    const user = await User.findOne({ email });
    if (!user) {
      // Don't leak user existence; return success as standard security practice
      return ApiResponse.success(res, null, 'If the email exists, an OTP has been sent.');
    }

    // Generate 6 digit numeric OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpHash = hashToken(otp);

    user.resetPasswordOtp = otpHash;
    user.resetPasswordOtpExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes
    await user.save();

    await mailService.sendPasswordResetOtp(email, user.name, otp);

    // Return the OTP in response in development mode for easy API testing/verification!
    const devData = process.env.NODE_ENV === 'development' ? { otp } : null;

    return ApiResponse.success(res, devData, 'Password reset OTP has been sent to your email.');
  } catch (error) {
    next(error);
  }
};

export const resetPassword = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, otp, newPassword } = req.body;

    if (!email || !otp || !newPassword) {
      return next(new AppError('Please provide email, OTP code and newPassword', 400));
    }

    const user = await User.findOne({ email });
    if (!user || !user.resetPasswordOtp || !user.resetPasswordOtpExpires) {
      return next(new AppError('Invalid request or expired OTP', 400));
    }

    if (new Date() > user.resetPasswordOtpExpires) {
      return next(new AppError('OTP has expired', 400));
    }

    const inputHash = hashToken(otp);
    if (inputHash !== user.resetPasswordOtp) {
      return next(new AppError('Invalid OTP code', 400));
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);
    user.password = hashedPassword;
    user.resetPasswordOtp = undefined;
    user.resetPasswordOtpExpires = undefined;

    // Reset password invalidates all other active login sessions for security!
    user.sessions = [];
    await user.save();

    res.clearCookie('refreshToken');

    return ApiResponse.success(res, null, 'Password reset successful. Please log in with your new password.');
  } catch (error) {
    next(error);
  }
};

export const logout = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = req.cookies.refreshToken;
    if (token) {
      const currentHash = hashToken(token);
      const user = await User.findOne({ 'sessions.tokenHash': currentHash });
      if (user) {
        user.sessions = user.sessions.filter((s) => s.tokenHash !== currentHash);
        await user.save();
      }
    }
    res.clearCookie('refreshToken');
    return ApiResponse.success(res, null, 'Logged out successfully');
  } catch (error) {
    next(error);
  }
};

export const logoutAll = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = req.cookies.refreshToken;
    let userId = req.user?._id;

    if (!userId && token) {
      try {
        const decoded = jwt.verify(token, JWT_REFRESH_SECRET) as any;
        userId = decoded.id;
      } catch (err) {}
    }

    if (userId) {
      const user = await User.findById(userId);
      if (user) {
        user.sessions = [];
        await user.save();
      }
    }

    res.clearCookie('refreshToken');
    return ApiResponse.success(res, null, 'Logged out from all devices successfully');
  } catch (error) {
    next(error);
  }
};

// 2FA Bonus Flow
export const setup2FA = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = req.user!;

    if (user.twoFactorEnabled) {
      return next(new AppError('2FA is already enabled', 400));
    }

    const secret = generateSecret();
    const otpauth = generateURI({
      secret,
      label: user.email,
      issuer: 'DevFusion',
    });
    const qrCodeUrl = await QRCode.toDataURL(otpauth);

    user.twoFactorTempSecret = secret;
    await user.save();

    return ApiResponse.success(
      res,
      { secret, qrCodeUrl },
      'Scan the QR code and verify to complete 2FA activation'
    );
  } catch (error) {
    next(error);
  }
};

export const verify2FA = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { code } = req.body;
    const user = req.user!;

    if (!code) {
      return next(new AppError('TOTP verification code is required', 400));
    }

    if (!user.twoFactorTempSecret) {
      return next(new AppError('Initiate 2FA setup first before verifying', 400));
    }

    const verification = await verify({
      token: code,
      secret: user.twoFactorTempSecret,
    });
    const isValid = verification.valid;

    if (!isValid) {
      return next(new AppError('Invalid 2FA code. Please try again.', 400));
    }

    user.twoFactorEnabled = true;
    user.twoFactorSecret = user.twoFactorTempSecret;
    user.twoFactorTempSecret = undefined;
    await user.save();

    return ApiResponse.success(res, null, '2FA successfully activated');
  } catch (error) {
    next(error);
  }
};

export const verify2FALogin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { tempToken, code } = req.body;

    if (!tempToken || !code) {
      return next(new AppError('tempToken and 2FA code are required', 400));
    }

    let decoded: any;
    try {
      decoded = jwt.verify(tempToken, JWT_TEMP_SECRET);
    } catch (err) {
      return next(new AppError('Temp token is invalid or has expired', 401));
    }

    if (decoded.type !== '2fa') {
      return next(new AppError('Invalid token type', 401));
    }

    const user = await User.findById(decoded.id);
    if (!user || !user.twoFactorSecret) {
      return next(new AppError('User session invalid', 401));
    }

    const verification = await verify({
      token: code,
      secret: user.twoFactorSecret,
    });
    const isValid = verification.valid;

    if (!isValid) {
      return next(new AppError('Invalid 2FA verification code', 400));
    }

    const { accessToken, refreshToken } = generateTokens(user);
    const tokenHash = hashToken(refreshToken);

    user.sessions.push({
      tokenHash,
      device: req.headers['user-agent'],
      lastUsed: new Date(),
    });
    await user.save();

    sendRefreshTokenCookie(res, refreshToken);

    return ApiResponse.success(
      res,
      {
        accessToken,
        user: { id: user._id, email: user.email, name: user.name, role: user.role, emailVerified: user.emailVerified },
      },
      'TOTP 2FA Login successful'
    );
  } catch (error) {
    next(error);
  }
};
