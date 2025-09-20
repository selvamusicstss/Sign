import jwt from 'jsonwebtoken';
import { getPrismaClient } from '../config/database.js';
import { logger, logSecurityEvent } from '../utils/logger.js';

// Authenticate JWT token
export const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      logSecurityEvent('MISSING_AUTH_TOKEN', {
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        path: req.path
      });
      return res.status(401).json({ 
        error: 'Access token required',
        code: 'MISSING_TOKEN'
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const prisma = getPrismaClient();
    
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        isEmailVerified: true
      }
    });

    if (!user) {
      logSecurityEvent('INVALID_USER_TOKEN', {
        userId: decoded.userId,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });
      return res.status(401).json({ 
        error: 'User not found',
        code: 'USER_NOT_FOUND'
      });
    }

    if (!user.isActive) {
      logSecurityEvent('INACTIVE_USER_ACCESS', {
        userId: user.id,
        email: user.email,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });
      return res.status(401).json({ 
        error: 'Account is inactive',
        code: 'ACCOUNT_INACTIVE'
      });
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      logSecurityEvent('INVALID_JWT_TOKEN', {
        error: error.message,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });
      return res.status(401).json({ 
        error: 'Invalid token',
        code: 'INVALID_TOKEN'
      });
    }
    
    if (error.name === 'TokenExpiredError') {
      logSecurityEvent('EXPIRED_JWT_TOKEN', {
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });
      return res.status(401).json({ 
        error: 'Token expired',
        code: 'TOKEN_EXPIRED'
      });
    }

    logger.error('Authentication error:', error);
    return res.status(500).json({ 
      error: 'Authentication failed',
      code: 'AUTH_ERROR'
    });
  }
};

// Optional authentication (for public endpoints that can benefit from user context)
export const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      req.user = null;
      return next();
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const prisma = getPrismaClient();
    
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        isEmailVerified: true
      }
    });

    req.user = user && user.isActive ? user : null;
    next();
  } catch (error) {
    // For optional auth, we don't fail on token errors
    req.user = null;
    next();
  }
};

// Require specific role
export const requireRole = (roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ 
        error: 'Authentication required',
        code: 'AUTH_REQUIRED'
      });
    }

    const userRoles = Array.isArray(roles) ? roles : [roles];
    
    if (!userRoles.includes(req.user.role)) {
      logSecurityEvent('INSUFFICIENT_PERMISSIONS', {
        userId: req.user.id,
        userRole: req.user.role,
        requiredRoles: userRoles,
        ip: req.ip,
        path: req.path
      });
      return res.status(403).json({ 
        error: 'Insufficient permissions',
        code: 'INSUFFICIENT_PERMISSIONS'
      });
    }

    next();
  };
};

// Require email verification
export const requireEmailVerification = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ 
      error: 'Authentication required',
      code: 'AUTH_REQUIRED'
    });
  }

  if (!req.user.isEmailVerified) {
    return res.status(403).json({ 
      error: 'Email verification required',
      code: 'EMAIL_NOT_VERIFIED'
    });
  }

  next();
};

// Validate envelope access
export const validateEnvelopeAccess = async (req, res, next) => {
  try {
    const { envelopeId } = req.params;
    const prisma = getPrismaClient();

    const envelope = await prisma.envelope.findUnique({
      where: { id: envelopeId },
      include: {
        recipients: true,
        createdBy: {
          select: { id: true }
        }
      }
    });

    if (!envelope) {
      return res.status(404).json({ 
        error: 'Envelope not found',
        code: 'ENVELOPE_NOT_FOUND'
      });
    }

    // Check if user has access to this envelope
    const hasAccess = 
      envelope.createdById === req.user.id || // Creator
      envelope.recipients.some(r => r.email === req.user.email) || // Recipient
      req.user.role === 'ADMIN' || // Admin
      req.user.role === 'SUPER_ADMIN'; // Super admin

    if (!hasAccess) {
      logSecurityEvent('UNAUTHORIZED_ENVELOPE_ACCESS', {
        userId: req.user.id,
        envelopeId,
        ip: req.ip
      });
      return res.status(403).json({ 
        error: 'Access denied to this envelope',
        code: 'ENVELOPE_ACCESS_DENIED'
      });
    }

    req.envelope = envelope;
    next();
  } catch (error) {
    logger.error('Envelope access validation error:', error);
    return res.status(500).json({ 
      error: 'Failed to validate envelope access',
      code: 'VALIDATION_ERROR'
    });
  }
};

// Validate recipient access token (for public signing)
export const validateRecipientToken = async (req, res, next) => {
  try {
    const { token } = req.params;
    const prisma = getPrismaClient();

    const recipient = await prisma.recipient.findUnique({
      where: { accessToken: token },
      include: {
        envelope: {
          include: {
            document: true
          }
        }
      }
    });

    if (!recipient) {
      return res.status(404).json({ 
        error: 'Invalid access token',
        code: 'INVALID_ACCESS_TOKEN'
      });
    }

    // Check if envelope is still active
    if (recipient.envelope.status === 'COMPLETED' || 
        recipient.envelope.status === 'VOIDED' || 
        recipient.envelope.status === 'EXPIRED') {
      return res.status(400).json({ 
        error: 'Envelope is no longer active',
        code: 'ENVELOPE_INACTIVE'
      });
    }

    // Check if envelope has expired
    if (recipient.envelope.expiresAt && new Date() > recipient.envelope.expiresAt) {
      return res.status(400).json({ 
        error: 'Envelope has expired',
        code: 'ENVELOPE_EXPIRED'
      });
    }

    // Check if recipient has already completed
    if (recipient.status === 'COMPLETED') {
      return res.status(400).json({ 
        error: 'Already completed by this recipient',
        code: 'ALREADY_COMPLETED'
      });
    }

    req.recipient = recipient;
    req.envelope = recipient.envelope;
    next();
  } catch (error) {
    logger.error('Recipient token validation error:', error);
    return res.status(500).json({ 
      error: 'Failed to validate recipient token',
      code: 'VALIDATION_ERROR'
    });
  }
};

// Rate limiting per user
export const userRateLimit = (maxRequests = 100, windowMs = 15 * 60 * 1000) => {
  const requests = new Map();

  return (req, res, next) => {
    if (!req.user) {
      return next();
    }

    const userId = req.user.id;
    const now = Date.now();
    const windowStart = now - windowMs;

    // Clean old entries
    if (requests.has(userId)) {
      const userRequests = requests.get(userId).filter(time => time > windowStart);
      requests.set(userId, userRequests);
    } else {
      requests.set(userId, []);
    }

    const userRequests = requests.get(userId);

    if (userRequests.length >= maxRequests) {
      logSecurityEvent('USER_RATE_LIMIT_EXCEEDED', {
        userId,
        requestCount: userRequests.length,
        ip: req.ip
      });
      return res.status(429).json({
        error: 'Too many requests',
        code: 'RATE_LIMIT_EXCEEDED',
        retryAfter: Math.ceil(windowMs / 1000)
      });
    }

    userRequests.push(now);
    next();
  };
};