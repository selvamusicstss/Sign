import express from 'express';
import { getPrismaClient } from '../config/database.js';
import { logger, logAuditEvent } from '../utils/logger.js';
import { validateTemplateCreation, validateUUID, validatePagination } from '../middleware/validation.js';
import { requireEmailVerification } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = express.Router();

// Create template
router.post('/', 
  requireEmailVerification,
  validateTemplateCreation,
  asyncHandler(async (req, res) => {
    const { name, description, documentId, isPublic = false } = req.body;
    const prisma = getPrismaClient();

    // Validate document exists and user has access
    const document = await prisma.document.findUnique({
      where: { id: documentId },
      include: {
        envelopes: {
          select: {
            createdById: true
          }
        }
      }
    });

    if (!document) {
      return res.status(404).json({
        error: 'Document not found',
        code: 'DOCUMENT_NOT_FOUND'
      });
    }

    // Check if user has access to this document
    const hasAccess = 
      document.envelopes.some(env => env.createdById === req.user.id) ||
      req.user.role === 'ADMIN' ||
      req.user.role === 'SUPER_ADMIN';

    if (!hasAccess) {
      return res.status(403).json({
        error: 'Access denied to this document',
        code: 'DOCUMENT_ACCESS_DENIED'
      });
    }

    try {
      const template = await prisma.template.create({
        data: {
          name,
          description,
          documentId,
          createdById: req.user.id,
          isPublic
        },
        include: {
          document: {
            select: {
              id: true,
              originalName: true,
              pages: true,
              mimeType: true
            }
          }
        }
      });

      // Log audit event
      logAuditEvent('TEMPLATE_CREATED', {
        templateId: template.id,
        name,
        documentId,
        isPublic,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      }, req.user.id);

      res.status(201).json({
        message: 'Template created successfully',
        template
      });

    } catch (error) {
      logger.error('Template creation failed:', error);
      return res.status(500).json({
        error: 'Failed to create template',
        code: 'TEMPLATE_CREATION_FAILED'
      });
    }
  })
);

// Get templates
router.get('/', 
  requireEmailVerification,
  validatePagination,
  asyncHandler(async (req, res) => {
    const prisma = getPrismaClient();
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    const sortBy = req.query.sortBy || 'createdAt';
    const sortOrder = req.query.sortOrder || 'desc';

    // Build where clause - user can see their own templates and public templates
    const where = {
      OR: [
        { createdById: req.user.id },
        { isPublic: true }
      ]
    };

    const [templates, total] = await Promise.all([
      prisma.template.findMany({
        where,
        include: {
          document: {
            select: {
              id: true,
              originalName: true,
              pages: true,
              mimeType: true
            }
          },
          createdBy: {
            select: {
              firstName: true,
              lastName: true,
              email: true
            }
          },
          _count: {
            select: {
              envelopes: true,
              fields: true
            }
          }
        },
        orderBy: {
          [sortBy]: sortOrder
        },
        skip,
        take: limit
      }),
      prisma.template.count({ where })
    ]);

    res.json({
      templates,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  })
);

// Get template by ID
router.get('/:id', 
  requireEmailVerification,
  validateUUID('id'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const prisma = getPrismaClient();

    const template = await prisma.template.findUnique({
      where: { id },
      include: {
        document: true,
        createdBy: {
          select: {
            firstName: true,
            lastName: true,
            email: true
          }
        },
        fields: {
          orderBy: {
            page: 'asc'
          }
        },
        envelopes: {
          select: {
            id: true,
            title: true,
            status: true,
            createdAt: true
          },
          orderBy: {
            createdAt: 'desc'
          },
          take: 5
        }
      }
    });

    if (!template) {
      return res.status(404).json({
        error: 'Template not found',
        code: 'TEMPLATE_NOT_FOUND'
      });
    }

    // Check access - user can access their own templates and public templates
    const hasAccess = 
      template.createdById === req.user.id ||
      template.isPublic ||
      req.user.role === 'ADMIN' ||
      req.user.role === 'SUPER_ADMIN';

    if (!hasAccess) {
      return res.status(403).json({
        error: 'Access denied to this template',
        code: 'TEMPLATE_ACCESS_DENIED'
      });
    }

    res.json({ template });
  })
);

// Update template
router.put('/:id', 
  requireEmailVerification,
  validateUUID('id'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { name, description, isPublic } = req.body;
    const prisma = getPrismaClient();

    const template = await prisma.template.findUnique({
      where: { id },
      select: {
        createdById: true,
        name: true
      }
    });

    if (!template) {
      return res.status(404).json({
        error: 'Template not found',
        code: 'TEMPLATE_NOT_FOUND'
      });
    }

    // Check if user is the creator
    if (template.createdById !== req.user.id && !['ADMIN', 'SUPER_ADMIN'].includes(req.user.role)) {
      return res.status(403).json({
        error: 'Only template creator can update it',
        code: 'UPDATE_DENIED'
      });
    }

    try {
      const updatedTemplate = await prisma.template.update({
        where: { id },
        data: {
          ...(name && { name }),
          ...(description !== undefined && { description }),
          ...(isPublic !== undefined && { isPublic })
        },
        include: {
          document: {
            select: {
              id: true,
              originalName: true,
              pages: true
            }
          }
        }
      });

      // Log audit event
      logAuditEvent('TEMPLATE_UPDATED', {
        templateId: id,
        changes: Object.keys(req.body),
        ip: req.ip,
        userAgent: req.get('User-Agent')
      }, req.user.id);

      res.json({
        message: 'Template updated successfully',
        template: updatedTemplate
      });

    } catch (error) {
      logger.error('Template update failed:', error);
      return res.status(500).json({
        error: 'Failed to update template',
        code: 'TEMPLATE_UPDATE_FAILED'
      });
    }
  })
);

// Delete template
router.delete('/:id', 
  requireEmailVerification,
  validateUUID('id'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const prisma = getPrismaClient();

    const template = await prisma.template.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            envelopes: true
          }
        }
      }
    });

    if (!template) {
      return res.status(404).json({
        error: 'Template not found',
        code: 'TEMPLATE_NOT_FOUND'
      });
    }

    // Check if user is the creator
    if (template.createdById !== req.user.id && !['ADMIN', 'SUPER_ADMIN'].includes(req.user.role)) {
      return res.status(403).json({
        error: 'Only template creator can delete it',
        code: 'DELETE_DENIED'
      });
    }

    // Check if template is being used
    if (template._count.envelopes > 0) {
      return res.status(400).json({
        error: 'Cannot delete template that is being used by envelopes',
        code: 'TEMPLATE_IN_USE'
      });
    }

    try {
      await prisma.template.delete({
        where: { id }
      });

      // Log audit event
      logAuditEvent('TEMPLATE_DELETED', {
        templateId: id,
        name: template.name,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      }, req.user.id);

      res.json({
        message: 'Template deleted successfully'
      });

    } catch (error) {
      logger.error('Template deletion failed:', error);
      return res.status(500).json({
        error: 'Failed to delete template',
        code: 'TEMPLATE_DELETE_FAILED'
      });
    }
  })
);

// Use template (create envelope from template)
router.post('/:id/use', 
  requireEmailVerification,
  validateUUID('id'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { title, recipients } = req.body;
    const prisma = getPrismaClient();

    if (!title || !recipients || !Array.isArray(recipients) || recipients.length === 0) {
      return res.status(400).json({
        error: 'Title and recipients are required',
        code: 'MISSING_REQUIRED_FIELDS'
      });
    }

    const template = await prisma.template.findUnique({
      where: { id },
      include: {
        document: true,
        fields: true
      }
    });

    if (!template) {
      return res.status(404).json({
        error: 'Template not found',
        code: 'TEMPLATE_NOT_FOUND'
      });
    }

    // Check access
    const hasAccess = 
      template.createdById === req.user.id ||
      template.isPublic ||
      req.user.role === 'ADMIN' ||
      req.user.role === 'SUPER_ADMIN';

    if (!hasAccess) {
      return res.status(403).json({
        error: 'Access denied to this template',
        code: 'TEMPLATE_ACCESS_DENIED'
      });
    }

    try {
      // Create envelope from template
      const envelope = await prisma.envelope.create({
        data: {
          title,
          templateId: id,
          documentId: template.documentId,
          createdById: req.user.id,
          status: 'DRAFT'
        }
      });

      // Create recipients
      const recipientData = recipients.map((recipient, index) => ({
        ...recipient,
        envelopeId: envelope.id,
        signingOrder: index + 1,
        accessToken: crypto.randomUUID(),
        status: 'PENDING'
      }));

      await prisma.recipient.createMany({
        data: recipientData
      });

      // Copy fields from template
      if (template.fields.length > 0) {
        const envelopeFields = template.fields.map(field => ({
          envelopeId: envelope.id,
          type: field.type,
          label: field.label,
          x: field.x,
          y: field.y,
          width: field.width,
          height: field.height,
          page: field.page,
          required: field.required,
          fontSize: field.fontSize,
          fontFamily: field.fontFamily,
          fontColor: field.fontColor
        }));

        await prisma.field.createMany({
          data: envelopeFields
        });
      }

      // Log audit event
      logAuditEvent('TEMPLATE_USED', {
        templateId: id,
        envelopeId: envelope.id,
        templateName: template.name,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      }, req.user.id);

      // Get created envelope with all details
      const createdEnvelope = await prisma.envelope.findUnique({
        where: { id: envelope.id },
        include: {
          document: {
            select: {
              id: true,
              originalName: true,
              pages: true
            }
          },
          recipients: true,
          fields: true
        }
      });

      res.status(201).json({
        message: 'Envelope created from template successfully',
        envelope: createdEnvelope
      });

    } catch (error) {
      logger.error('Template usage failed:', error);
      return res.status(500).json({
        error: 'Failed to create envelope from template',
        code: 'TEMPLATE_USE_FAILED'
      });
    }
  })
);

export default router;