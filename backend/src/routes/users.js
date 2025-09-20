import express from 'express';
import bcrypt from 'bcryptjs';
import { getPrismaClient } from '../config/database.js';
import { logger, logAuditEvent } from '../utils/logger.js';
import { requireRole } from '../middleware/auth.js';
import { validatePagination } from '../middleware/validation.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = express.Router();

// Get current user profile
router.get('/profile', asyncHandler(async (req, res) => {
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
      updatedAt: true,
      _count: {
        select: {
          createdEnvelopes: true,
          signatures: true
        }
      }
    }
  });

  res.json({ user });
}));

// Update user profile
router.put('/profile', asyncHandler(async (req, res) => {
  const { firstName, lastName, phone } = req.body;
  const prisma = getPrismaClient();

  const updatedUser = await prisma.user.update({
    where: { id: req.user.id },
    data: {
      ...(firstName && { firstName }),
      ...(lastName && { lastName }),
      ...(phone && { phone })
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      avatar: true,
      isEmailVerified: true,
      role: true,
      updatedAt: true
    }
  });

  // Log audit event
  logAuditEvent('PROFILE_UPDATED', {
    changes: Object.keys(req.body),
    ip: req.ip,
    userAgent: req.get('User-Agent')
  }, req.user.id);

  res.json({
    message: 'Profile updated successfully',
    user: updatedUser
  });
}));

// Change password
router.put('/password', asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const prisma = getPrismaClient();

  if (!currentPassword || !newPassword) {
    return res.status(400).json({
      error: 'Current password and new password are required',
      code: 'MISSING_PASSWORDS'
    });
  }

  // Get user with password
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { password: true }
  });

  // Verify current password
  const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password);
  if (!isCurrentPasswordValid) {
    return res.status(400).json({
      error: 'Current password is incorrect',
      code: 'INVALID_CURRENT_PASSWORD'
    });
  }

  // Hash new password
  const hashedNewPassword = await bcrypt.hash(newPassword, parseInt(process.env.BCRYPT_ROUNDS) || 12);

  // Update password
  await prisma.user.update({
    where: { id: req.user.id },
    data: { password: hashedNewPassword }
  });

  // Invalidate all refresh tokens
  await prisma.refreshToken.deleteMany({
    where: { userId: req.user.id }
  });

  // Log audit event
  logAuditEvent('PASSWORD_CHANGED', {
    ip: req.ip,
    userAgent: req.get('User-Agent')
  }, req.user.id);

  res.json({
    message: 'Password changed successfully'
  });
}));

// Get all users (Admin only)
router.get('/', 
  requireRole(['ADMIN', 'SUPER_ADMIN']),
  validatePagination,
  asyncHandler(async (req, res) => {
    const prisma = getPrismaClient();
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    const sortBy = req.query.sortBy || 'createdAt';
    const sortOrder = req.query.sortOrder || 'desc';

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          isEmailVerified: true,
          isActive: true,
          role: true,
          lastLogin: true,
          createdAt: true,
          _count: {
            select: {
              createdEnvelopes: true,
              signatures: true
            }
          }
        },
        orderBy: {
          [sortBy]: sortOrder
        },
        skip,
        take: limit
      }),
      prisma.user.count()
    ]);

    res.json({
      users,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  })
);

// Update user (Admin only)
router.put('/:userId', 
  requireRole(['ADMIN', 'SUPER_ADMIN']),
  asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { isActive, role } = req.body;
    const prisma = getPrismaClient();

    // Prevent self-deactivation
    if (userId === req.user.id && isActive === false) {
      return res.status(400).json({
        error: 'Cannot deactivate your own account',
        code: 'SELF_DEACTIVATION_DENIED'
      });
    }

    // Prevent role changes for super admin by non-super admin
    if (role && req.user.role !== 'SUPER_ADMIN') {
      const targetUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { role: true }
      });

      if (targetUser?.role === 'SUPER_ADMIN' || role === 'SUPER_ADMIN') {
        return res.status(403).json({
          error: 'Only super admin can modify super admin roles',
          code: 'INSUFFICIENT_PERMISSIONS'
        });
      }
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(isActive !== undefined && { isActive }),
        ...(role && { role })
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        isActive: true,
        role: true,
        updatedAt: true
      }
    });

    // Log audit event
    logAuditEvent('USER_UPDATED', {
      targetUserId: userId,
      changes: Object.keys(req.body),
      ip: req.ip,
      userAgent: req.get('User-Agent')
    }, req.user.id);

    res.json({
      message: 'User updated successfully',
      user: updatedUser
    });
  })
);

export default router;