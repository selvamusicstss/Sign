import express from 'express';
import { getPrismaClient } from '../config/database.js';
import { requireRole } from '../middleware/auth.js';
import { validatePagination, validateDateRange } from '../middleware/validation.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = express.Router();

// Get audit logs (Admin only)
router.get('/', 
  requireRole(['ADMIN', 'SUPER_ADMIN']),
  validatePagination,
  validateDateRange,
  asyncHandler(async (req, res) => {
    const prisma = getPrismaClient();
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const skip = (page - 1) * limit;
    const sortOrder = req.query.sortOrder || 'desc';
    const action = req.query.action;
    const userId = req.query.userId;
    const envelopeId = req.query.envelopeId;
    const startDate = req.query.startDate ? new Date(req.query.startDate) : null;
    const endDate = req.query.endDate ? new Date(req.query.endDate) : null;

    // Build where clause
    const where = {};
    
    if (action) {
      where.action = action;
    }
    
    if (userId) {
      where.userId = userId;
    }
    
    if (envelopeId) {
      where.envelopeId = envelopeId;
    }
    
    if (startDate || endDate) {
      where.timestamp = {};
      if (startDate) where.timestamp.gte = startDate;
      if (endDate) where.timestamp.lte = endDate;
    }

    const [auditLogs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: {
          user: {
            select: {
              firstName: true,
              lastName: true,
              email: true
            }
          },
          envelope: {
            select: {
              title: true,
              status: true
            }
          }
        },
        orderBy: {
          timestamp: sortOrder
        },
        skip,
        take: limit
      }),
      prisma.auditLog.count({ where })
    ]);

    res.json({
      auditLogs,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  })
);

// Get audit log by ID (Admin only)
router.get('/:id', 
  requireRole(['ADMIN', 'SUPER_ADMIN']),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const prisma = getPrismaClient();

    const auditLog = await prisma.auditLog.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            firstName: true,
            lastName: true,
            email: true
          }
        },
        envelope: {
          select: {
            title: true,
            status: true,
            createdBy: {
              select: {
                firstName: true,
                lastName: true,
                email: true
              }
            }
          }
        }
      }
    });

    if (!auditLog) {
      return res.status(404).json({
        error: 'Audit log not found',
        code: 'AUDIT_LOG_NOT_FOUND'
      });
    }

    res.json({ auditLog });
  })
);

// Get audit statistics (Admin only)
router.get('/stats/summary', 
  requireRole(['ADMIN', 'SUPER_ADMIN']),
  validateDateRange,
  asyncHandler(async (req, res) => {
    const prisma = getPrismaClient();
    const startDate = req.query.startDate ? new Date(req.query.startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // 30 days ago
    const endDate = req.query.endDate ? new Date(req.query.endDate) : new Date();

    const where = {
      timestamp: {
        gte: startDate,
        lte: endDate
      }
    };

    // Get action counts
    const actionCounts = await prisma.auditLog.groupBy({
      by: ['action'],
      where,
      _count: {
        action: true
      },
      orderBy: {
        _count: {
          action: 'desc'
        }
      }
    });

    // Get daily activity
    const dailyActivity = await prisma.$queryRaw`
      SELECT 
        DATE(timestamp) as date,
        COUNT(*) as count
      FROM audit_logs 
      WHERE timestamp >= ${startDate} AND timestamp <= ${endDate}
      GROUP BY DATE(timestamp)
      ORDER BY date DESC
      LIMIT 30
    `;

    // Get top users by activity
    const topUsers = await prisma.auditLog.groupBy({
      by: ['userId'],
      where: {
        ...where,
        userId: {
          not: null
        }
      },
      _count: {
        userId: true
      },
      orderBy: {
        _count: {
          userId: 'desc'
        }
      },
      take: 10
    });

    // Get user details for top users
    const userIds = topUsers.map(u => u.userId).filter(Boolean);
    const users = await prisma.user.findMany({
      where: {
        id: {
          in: userIds
        }
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true
      }
    });

    const topUsersWithDetails = topUsers.map(tu => ({
      ...tu,
      user: users.find(u => u.id === tu.userId)
    }));

    // Get total counts
    const totalLogs = await prisma.auditLog.count({ where });
    const uniqueUsers = await prisma.auditLog.findMany({
      where: {
        ...where,
        userId: {
          not: null
        }
      },
      select: {
        userId: true
      },
      distinct: ['userId']
    });

    res.json({
      summary: {
        totalLogs,
        uniqueUsers: uniqueUsers.length,
        dateRange: {
          start: startDate,
          end: endDate
        }
      },
      actionCounts,
      dailyActivity,
      topUsers: topUsersWithDetails
    });
  })
);

// Export audit logs (Admin only)
router.get('/export/csv', 
  requireRole(['ADMIN', 'SUPER_ADMIN']),
  validateDateRange,
  asyncHandler(async (req, res) => {
    const prisma = getPrismaClient();
    const startDate = req.query.startDate ? new Date(req.query.startDate) : null;
    const endDate = req.query.endDate ? new Date(req.query.endDate) : null;

    const where = {};
    if (startDate || endDate) {
      where.timestamp = {};
      if (startDate) where.timestamp.gte = startDate;
      if (endDate) where.timestamp.lte = endDate;
    }

    const auditLogs = await prisma.auditLog.findMany({
      where,
      include: {
        user: {
          select: {
            firstName: true,
            lastName: true,
            email: true
          }
        },
        envelope: {
          select: {
            title: true,
            status: true
          }
        }
      },
      orderBy: {
        timestamp: 'desc'
      }
    });

    // Convert to CSV
    const csvHeader = 'Timestamp,Action,Description,User,User Email,Envelope,IP Address,User Agent\n';
    const csvRows = auditLogs.map(log => {
      const user = log.user ? `${log.user.firstName} ${log.user.lastName}` : 'System';
      const userEmail = log.user?.email || '';
      const envelope = log.envelope?.title || '';
      const ipAddress = log.ipAddress || '';
      const userAgent = log.userAgent || '';
      
      return `"${log.timestamp}","${log.action}","${log.description}","${user}","${userEmail}","${envelope}","${ipAddress}","${userAgent}"`;
    }).join('\n');

    const csv = csvHeader + csvRows;

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="audit-logs-${new Date().toISOString().split('T')[0]}.csv"`);
    res.send(csv);
  })
);

export default router;