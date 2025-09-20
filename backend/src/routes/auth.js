import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { getPrismaClient } from '../config/database.js';
import { sendEmail } from '../config/aws.js';
import { logger, logAuditEvent, logSecurityEvent } from '../utils/logger.js';
import { 
  validateUserRegistration, 
  validateUserLogin, 
  validatePasswordReset, 
  validatePasswordUpdate 
} from '../middleware/validation.js';
import { authenticateToken } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = express.Router();

// Generate JWT tokens
const generateTokens = (userId) => {
  const accessToken = jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '15m' }
  );

  const refreshToken = jwt.sign(
    { userId },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' }
  );

  return { accessToken, refreshToken };
};

// Register new user
router.post('/register', validateUserRegistration, asyncHandler(async (req, res) => {
  const { email, password, firstName, lastName, phone } = req.body;
  const prisma = getPrismaClient();

  // Check if user already exists
  const existingUser = await prisma.user.findUnique({
    where: { email }
  });

  if (existingUser) {
    logSecurityEvent('DUPLICATE_REGISTRATION_ATTEMPT', {
      email,
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });
    return res.status(400).json({
      error: 'User already exists with this email',
      code: 'USER_EXISTS'
    });
  }

  // Hash password
  const hashedPassword = await bcrypt.hash(password, parseInt(process.env.BCRYPT_ROUNDS) || 12);

  // Generate email verification token
  const emailVerifyToken = crypto.randomBytes(32).toString('hex');

  // Create user
  const user = await prisma.user.create({
    data: {
      email,
      password: hashedPassword,
      firstName,
      lastName,
      phone,
      emailVerifyToken,
      isEmailVerified: false,
      isActive: true
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      isEmailVerified: true,
      role: true,
      createdAt: true
    }
  });

  // Generate tokens
  const { accessToken, refreshToken } = generateTokens(user.id);

  // Store refresh token
  await prisma.refreshToken.create({
    data: {
      token: refreshToken,
      userId: user.id,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
    }
  });

  // Send verification email
  try {
    const verificationUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/verify-email?token=${emailVerifyToken}`;
    
    await sendEmail(
      email,
      'Verify Your Email - E-Signature App',
      `
        <h2>Welcome to E-Signature App!</h2>
        <p>Hi ${firstName},</p>
        <p>Thank you for registering with our e-signature platform. Please verify your email address by clicking the link below:</p>
        <p><a href="${verificationUrl}" style="background-color: #007bff; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Verify Email</a></p>
        <p>If the button doesn't work, copy and paste this link into your browser:</p>
        <p>${verificationUrl}</p>
        <p>This link will expire in 24 hours.</p>
        <p>Best regards,<br>E-Signature Team</p>
      `
    );
  } catch (error) {
    logger.error('Failed to send verification email:', error);
    // Don't fail registration if email fails
  }

  // Log audit event
  logAuditEvent('USER_CREATED', {
    ip: req.ip,
    userAgent: req.get('User-Agent')
  }, user.id);

  res.status(201).json({
    message: 'User registered successfully',
    user,
    tokens: {
      accessToken,
      refreshToken
    }
  });
}));

// Login user
router.post('/login', validateUserLogin, asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const prisma = getPrismaClient();

  // Find user
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      password: true,
      firstName: true,
      lastName: true,
      phone: true,
      isEmailVerified: true,
      isActive: true,
      role: true,
      lastLogin: true
    }
  });

  if (!user) {
    logSecurityEvent('LOGIN_ATTEMPT_INVALID_EMAIL', {
      email,
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });
    return res.status(401).json({
      error: 'Invalid credentials',
      code: 'INVALID_CREDENTIALS'
    });
  }

  if (!user.isActive) {
    logSecurityEvent('LOGIN_ATTEMPT_INACTIVE_USER', {
      userId: user.id,
      email,
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });
    return res.status(401).json({
      error: 'Account is inactive',
      code: 'ACCOUNT_INACTIVE'
    });
  }

  // Verify password
  const isPasswordValid = await bcrypt.compare(password, user.password);
  if (!isPasswordValid) {
    logSecurityEvent('LOGIN_ATTEMPT_INVALID_PASSWORD', {
      userId: user.id,
      email,
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });
    return res.status(401).json({
      error: 'Invalid credentials',
      code: 'INVALID_CREDENTIALS'
    });
  }

  // Generate tokens
  const { accessToken, refreshToken } = generateTokens(user.id);

  // Store refresh token
  await prisma.refreshToken.create({
    data: {
      token: refreshToken,
      userId: user.id,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
    }
  });

  // Update last login
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLogin: new Date() }
  });

  // Remove password from response
  const { password: _, ...userWithoutPassword } = user;

  // Log audit event
  logAuditEvent('USER_LOGIN', {
    ip: req.ip,
    userAgent: req.get('User-Agent')
  }, user.id);

  res.json({
    message: 'Login successful',
    user: userWithoutPassword,
    tokens: {
      accessToken,
      refreshToken
    }
  });
}));

// Refresh token
router.post('/refresh', asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    return res.status(401).json({
      error: 'Refresh token required',
      code: 'REFRESH_TOKEN_REQUIRED'
    });
  }

  const prisma = getPrismaClient();

  // Find refresh token
  const storedToken = await prisma.refreshToken.findUnique({
    where: { token: refreshToken },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          isActive: true,
          role: true
        }
      }
    }
  });

  if (!storedToken || storedToken.expiresAt < new Date()) {
    logSecurityEvent('INVALID_REFRESH_TOKEN', {
      token: refreshToken.substring(0, 10) + '...',
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });
    return res.status(401).json({
      error: 'Invalid or expired refresh token',
      code: 'INVALID_REFRESH_TOKEN'
    });
  }

  if (!storedToken.user.isActive) {
    return res.status(401).json({
      error: 'Account is inactive',
      code: 'ACCOUNT_INACTIVE'
    });
  }

  // Verify refresh token
  try {
    jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
  } catch (error) {
    logSecurityEvent('INVALID_REFRESH_TOKEN_SIGNATURE', {
      userId: storedToken.userId,
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });
    return res.status(401).json({
      error: 'Invalid refresh token',
      code: 'INVALID_REFRESH_TOKEN'
    });
  }

  // Generate new tokens
  const { accessToken, refreshToken: newRefreshToken } = generateTokens(storedToken.userId);

  // Delete old refresh token and create new one
  await prisma.refreshToken.delete({
    where: { id: storedToken.id }
  });

  await prisma.refreshToken.create({
    data: {
      token: newRefreshToken,
      userId: storedToken.userId,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
    }
  });

  res.json({
    message: 'Token refreshed successfully',
    tokens: {
      accessToken,
      refreshToken: newRefreshToken
    }
  });
}));

// Logout
router.post('/logout', authenticateToken, asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  const prisma = getPrismaClient();

  if (refreshToken) {
    // Delete refresh token
    await prisma.refreshToken.deleteMany({
      where: {
        token: refreshToken,
        userId: req.user.id
      }
    });
  }

  // Log audit event
  logAuditEvent('USER_LOGOUT', {
    ip: req.ip,
    userAgent: req.get('User-Agent')
  }, req.user.id);

  res.json({
    message: 'Logout successful'
  });
}));

// Verify email
router.post('/verify-email', asyncHandler(async (req, res) => {
  const { token } = req.body;

  if (!token) {
    return res.status(400).json({
      error: 'Verification token required',
      code: 'TOKEN_REQUIRED'
    });
  }

  const prisma = getPrismaClient();

  const user = await prisma.user.findFirst({
    where: { emailVerifyToken: token }
  });

  if (!user) {
    return res.status(400).json({
      error: 'Invalid verification token',
      code: 'INVALID_TOKEN'
    });
  }

  // Update user
  await prisma.user.update({
    where: { id: user.id },
    data: {
      isEmailVerified: true,
      emailVerifyToken: null
    }
  });

  // Log audit event
  logAuditEvent('EMAIL_VERIFIED', {
    ip: req.ip,
    userAgent: req.get('User-Agent')
  }, user.id);

  res.json({
    message: 'Email verified successfully'
  });
}));

// Request password reset
router.post('/forgot-password', validatePasswordReset, asyncHandler(async (req, res) => {
  const { email } = req.body;
  const prisma = getPrismaClient();

  const user = await prisma.user.findUnique({
    where: { email }
  });

  if (!user) {
    // Don't reveal if email exists
    return res.json({
      message: 'If an account with that email exists, a password reset link has been sent'
    });
  }

  // Generate reset token
  const resetToken = crypto.randomBytes(32).toString('hex');
  const resetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  // Update user with reset token
  await prisma.user.update({
    where: { id: user.id },
    data: {
      resetPasswordToken: resetToken,
      resetPasswordExpires: resetExpires
    }
  });

  // Send reset email
  try {
    const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password?token=${resetToken}`;
    
    await sendEmail(
      email,
      'Password Reset - E-Signature App',
      `
        <h2>Password Reset Request</h2>
        <p>Hi ${user.firstName},</p>
        <p>You requested a password reset for your E-Signature App account. Click the link below to reset your password:</p>
        <p><a href="${resetUrl}" style="background-color: #007bff; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Reset Password</a></p>
        <p>If the button doesn't work, copy and paste this link into your browser:</p>
        <p>${resetUrl}</p>
        <p>This link will expire in 1 hour.</p>
        <p>If you didn't request this reset, please ignore this email.</p>
        <p>Best regards,<br>E-Signature Team</p>
      `
    );
  } catch (error) {
    logger.error('Failed to send password reset email:', error);
    return res.status(500).json({
      error: 'Failed to send reset email',
      code: 'EMAIL_SEND_FAILED'
    });
  }

  // Log audit event
  logAuditEvent('PASSWORD_RESET_REQUESTED', {
    ip: req.ip,
    userAgent: req.get('User-Agent')
  }, user.id);

  res.json({
    message: 'If an account with that email exists, a password reset link has been sent'
  });
}));

// Reset password
router.post('/reset-password', validatePasswordUpdate, asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const prisma = getPrismaClient();

  const user = await prisma.user.findFirst({
    where: {
      resetPasswordToken: token,
      resetPasswordExpires: {
        gt: new Date()
      }
    }
  });

  if (!user) {
    return res.status(400).json({
      error: 'Invalid or expired reset token',
      code: 'INVALID_RESET_TOKEN'
    });
  }

  // Hash new password
  const hashedPassword = await bcrypt.hash(password, parseInt(process.env.BCRYPT_ROUNDS) || 12);

  // Update user
  await prisma.user.update({
    where: { id: user.id },
    data: {
      password: hashedPassword,
      resetPasswordToken: null,
      resetPasswordExpires: null
    }
  });

  // Invalidate all refresh tokens
  await prisma.refreshToken.deleteMany({
    where: { userId: user.id }
  });

  // Log audit event
  logAuditEvent('PASSWORD_RESET_COMPLETED', {
    ip: req.ip,
    userAgent: req.get('User-Agent')
  }, user.id);

  res.json({
    message: 'Password reset successful'
  });
}));

// Get current user
router.get('/me', authenticateToken, asyncHandler(async (req, res) => {
  const prisma = getPrismaClient();

  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      avatar: true,
      isEmailVerified: true,
      role: true,
      lastLogin: true,
      createdAt: true,
      updatedAt: true
    }
  });

  res.json({ user });
}));

export default router;