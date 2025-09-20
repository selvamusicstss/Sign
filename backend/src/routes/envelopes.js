import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { getPrismaClient } from '../config/database.js';
import { sendEmail } from '../config/aws.js';
import { logger, logAuditEvent } from '../utils/logger.js';
import { 
  validateEnvelopeCreation, 
  validateEnvelopeUpdate, 
  validateUUID, 
  validatePagination,
  validateFieldCreation
} from '../middleware/validation.js';
import { requireEmailVerification, validateEnvelopeAccess } from '../middleware/auth.js';
import { broadcastEnvelopeUpdate, broadcastRecipientUpdate } from '../config/socket.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = express.Router();

// Create new envelope
router.post('/', 
  requireEmailVerification,
  validateEnvelopeCreation,
  asyncHandler(async (req, res) => {
    const { 
      title, 
      description, 
      documentId, 
      templateId,
      recipients, 
      signingOrder = 'PARALLEL',
      expiresAt,
      emailSubject,
      emailMessage,
      reminderEnabled = true,
      reminderDays = 3
    } = req.body;

    const prisma = getPrismaClient();

    // Validate document exists and user has access
    if (documentId) {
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
    }

    // Validate template if provided
    if (templateId) {
      const template = await prisma.template.findUnique({
        where: { id: templateId },
        include: {
          createdBy: { select: { id: true } }
        }
      });

      if (!template) {
        return res.status(404).json({
          error: 'Template not found',
          code: 'TEMPLATE_NOT_FOUND'
        });
      }

      if (!template.isPublic && template.createdBy.id !== req.user.id) {
        return res.status(403).json({
          error: 'Access denied to this template',
          code: 'TEMPLATE_ACCESS_DENIED'
        });
      }
    }

    try {
      // Create envelope
      const envelope = await prisma.envelope.create({
        data: {
          title,
          description,
          documentId,
          templateId,
          createdById: req.user.id,
          signingOrder,
          expiresAt: expiresAt ? new Date(expiresAt) : null,
          emailSubject: emailSubject || `Please sign: ${title}`,
          emailMessage,
          reminderEnabled,
          reminderDays,
          status: 'DRAFT'
        }
      });

      // Create recipients
      const recipientData = recipients.map((recipient, index) => ({
        ...recipient,
        envelopeId: envelope.id,
        signingOrder: signingOrder === 'SEQUENTIAL' ? index + 1 : 1,
        accessToken: uuidv4(),
        status: 'PENDING'
      }));

      const createdRecipients = await prisma.recipient.createMany({
        data: recipientData
      });

      // Copy fields from template if provided
      if (templateId) {
        const templateFields = await prisma.field.findMany({
          where: { templateId }
        });

        if (templateFields.length > 0) {
          const envelopeFields = templateFields.map(field => ({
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
      }

      // Log audit event
      logAuditEvent('ENVELOPE_CREATED', {
        envelopeId: envelope.id,
        title,
        recipientCount: recipients.length,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      }, req.user.id);

      // Get created envelope with recipients
      const createdEnvelope = await prisma.envelope.findUnique({
        where: { id: envelope.id },
        include: {
          document: {
            select: {
              id: true,
              originalName: true,
              pages: true,
              mimeType: true
            }
          },
          recipients: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              role: true,
              signingOrder: true,
              status: true,
              accessToken: true
            }
          },
          fields: true
        }
      });

      res.status(201).json({
        message: 'Envelope created successfully',
        envelope: createdEnvelope
      });

    } catch (error) {
      logger.error('Envelope creation failed:', error);
      return res.status(500).json({
        error: 'Failed to create envelope',
        code: 'ENVELOPE_CREATION_FAILED'
      });
    }
  })
);

// Get user's envelopes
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
    const status = req.query.status;

    // Build where clause
    const where = {
      OR: [
        { createdById: req.user.id },
        {
          recipients: {
            some: {
              email: req.user.email
            }
          }
        }
      ]
    };

    if (status) {
      where.status = status;
    }

    const [envelopes, total] = await Promise.all([
      prisma.envelope.findMany({
        where,
        include: {
          document: {
            select: {
              id: true,
              originalName: true,
              pages: true
            }
          },
          createdBy: {
            select: {
              firstName: true,
              lastName: true,
              email: true
            }
          },
          recipients: {
            select: {
              email: true,
              firstName: true,
              lastName: true,
              role: true,
              status: true
            }
          },
          _count: {
            select: {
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
      prisma.envelope.count({ where })
    ]);

    res.json({
      envelopes,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  })
);

// Get envelope by ID
router.get('/:id', 
  requireEmailVerification,
  validateUUID('id'),
  validateEnvelopeAccess,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const prisma = getPrismaClient();

    const envelope = await prisma.envelope.findUnique({
      where: { id },
      include: {
        document: true,
        template: {
          select: {
            id: true,
            name: true
          }
        },
        createdBy: {
          select: {
            firstName: true,
            lastName: true,
            email: true
          }
        },
        recipients: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            role: true,
            signingOrder: true,
            status: true,
            accessToken: true,
            accessedAt: true,
            completedAt: true,
            declinedAt: true,
            declineReason: true
          },
          orderBy: {
            signingOrder: 'asc'
          }
        },
        fields: {
          orderBy: {
            page: 'asc'
          }
        },
        signatures: {
          include: {
            recipient: {
              select: {
                firstName: true,
                lastName: true,
                email: true
              }
            }
          },
          orderBy: {
            signedAt: 'asc'
          }
        }
      }
    });

    res.json({ envelope });
  })
);

// Update envelope
router.put('/:id', 
  requireEmailVerification,
  validateUUID('id'),
  validateEnvelopeUpdate,
  validateEnvelopeAccess,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { title, description, status, voidReason } = req.body;
    const prisma = getPrismaClient();

    // Check if user is the creator
    if (req.envelope.createdById !== req.user.id && !['ADMIN', 'SUPER_ADMIN'].includes(req.user.role)) {
      return res.status(403).json({
        error: 'Only envelope creator can update it',
        code: 'UPDATE_DENIED'
      });
    }

    // Validate status transitions
    const currentStatus = req.envelope.status;
    const validTransitions = {
      'DRAFT': ['SENT', 'VOIDED'],
      'SENT': ['IN_PROGRESS', 'VOIDED', 'EXPIRED'],
      'IN_PROGRESS': ['COMPLETED', 'VOIDED', 'EXPIRED'],
      'COMPLETED': [], // Cannot change from completed
      'VOIDED': [], // Cannot change from voided
      'EXPIRED': ['SENT'] // Can resend expired envelope
    };

    if (status && status !== currentStatus) {
      if (!validTransitions[currentStatus].includes(status)) {
        return res.status(400).json({
          error: `Cannot change status from ${currentStatus} to ${status}`,
          code: 'INVALID_STATUS_TRANSITION'
        });
      }

      if (status === 'VOIDED' && !voidReason) {
        return res.status(400).json({
          error: 'Void reason is required when voiding envelope',
          code: 'VOID_REASON_REQUIRED'
        });
      }
    }

    try {
      const updateData = {};
      
      if (title !== undefined) updateData.title = title;
      if (description !== undefined) updateData.description = description;
      
      if (status && status !== currentStatus) {
        updateData.status = status;
        
        if (status === 'VOIDED') {
          updateData.voidedAt = new Date();
          updateData.voidReason = voidReason;
        } else if (status === 'COMPLETED') {
          updateData.completedAt = new Date();
        }
      }

      const updatedEnvelope = await prisma.envelope.update({
        where: { id },
        data: updateData,
        include: {
          recipients: true
        }
      });

      // Log audit event
      logAuditEvent('ENVELOPE_UPDATED', {
        envelopeId: id,
        changes: Object.keys(updateData),
        ip: req.ip,
        userAgent: req.get('User-Agent')
      }, req.user.id);

      // Broadcast real-time update
      broadcastEnvelopeUpdate(id, updateData);

      res.json({
        message: 'Envelope updated successfully',
        envelope: updatedEnvelope
      });

    } catch (error) {
      logger.error('Envelope update failed:', error);
      return res.status(500).json({
        error: 'Failed to update envelope',
        code: 'ENVELOPE_UPDATE_FAILED'
      });
    }
  })
);

// Send envelope
router.post('/:id/send', 
  requireEmailVerification,
  validateUUID('id'),
  validateEnvelopeAccess,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const prisma = getPrismaClient();

    // Check if user is the creator
    if (req.envelope.createdById !== req.user.id && !['ADMIN', 'SUPER_ADMIN'].includes(req.user.role)) {
      return res.status(403).json({
        error: 'Only envelope creator can send it',
        code: 'SEND_DENIED'
      });
    }

    // Check envelope status
    if (req.envelope.status !== 'DRAFT') {
      return res.status(400).json({
        error: 'Only draft envelopes can be sent',
        code: 'ENVELOPE_NOT_DRAFT'
      });
    }

    // Check if envelope has recipients
    if (!req.envelope.recipients || req.envelope.recipients.length === 0) {
      return res.status(400).json({
        error: 'Envelope must have at least one recipient',
        code: 'NO_RECIPIENTS'
      });
    }

    try {
      // Update envelope status
      await prisma.envelope.update({
        where: { id },
        data: { status: 'SENT' }
      });

      // Send emails to recipients
      const emailPromises = req.envelope.recipients.map(async (recipient) => {
        const signingUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/sign/${recipient.accessToken}`;
        
        const emailSubject = req.envelope.emailSubject || `Please sign: ${req.envelope.title}`;
        const emailBody = `
          <h2>Document Signature Request</h2>
          <p>Hi ${recipient.firstName},</p>
          <p>You have been requested to sign a document: <strong>${req.envelope.title}</strong></p>
          ${req.envelope.description ? `<p>Description: ${req.envelope.description}</p>` : ''}
          ${req.envelope.emailMessage ? `<p>${req.envelope.emailMessage}</p>` : ''}
          <p><a href="${signingUrl}" style="background-color: #007bff; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Sign Document</a></p>
          <p>If the button doesn't work, copy and paste this link into your browser:</p>
          <p>${signingUrl}</p>
          ${req.envelope.expiresAt ? `<p><strong>This request expires on:</strong> ${new Date(req.envelope.expiresAt).toLocaleDateString()}</p>` : ''}
          <p>Best regards,<br>${req.user.firstName} ${req.user.lastName}</p>
        `;

        try {
          await sendEmail(recipient.email, emailSubject, emailBody);
          
          // Update recipient status
          await prisma.recipient.update({
            where: { id: recipient.id },
            data: { status: 'SENT' }
          });

          return { success: true, email: recipient.email };
        } catch (error) {
          logger.error(`Failed to send email to ${recipient.email}:`, error);
          return { success: false, email: recipient.email, error: error.message };
        }
      });

      const emailResults = await Promise.all(emailPromises);
      const successCount = emailResults.filter(r => r.success).length;
      const failedEmails = emailResults.filter(r => !r.success);

      // Log audit event
      logAuditEvent('ENVELOPE_SENT', {
        envelopeId: id,
        recipientCount: req.envelope.recipients.length,
        successfulEmails: successCount,
        failedEmails: failedEmails.length,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      }, req.user.id);

      // Broadcast real-time update
      broadcastEnvelopeUpdate(id, { status: 'SENT' });

      res.json({
        message: 'Envelope sent successfully',
        emailResults: {
          total: req.envelope.recipients.length,
          successful: successCount,
          failed: failedEmails.length,
          failures: failedEmails
        }
      });

    } catch (error) {
      logger.error('Envelope send failed:', error);
      return res.status(500).json({
        error: 'Failed to send envelope',
        code: 'ENVELOPE_SEND_FAILED'
      });
    }
  })
);

// Add field to envelope
router.post('/:id/fields', 
  requireEmailVerification,
  validateUUID('id'),
  validateFieldCreation,
  validateEnvelopeAccess,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { type, label, x, y, width, height, page, required, recipientId, fontSize, fontFamily, fontColor } = req.body;
    const prisma = getPrismaClient();

    // Check if user is the creator
    if (req.envelope.createdById !== req.user.id && !['ADMIN', 'SUPER_ADMIN'].includes(req.user.role)) {
      return res.status(403).json({
        error: 'Only envelope creator can add fields',
        code: 'ADD_FIELD_DENIED'
      });
    }

    // Check envelope status
    if (!['DRAFT', 'SENT'].includes(req.envelope.status)) {
      return res.status(400).json({
        error: 'Cannot add fields to envelope in current status',
        code: 'ENVELOPE_NOT_EDITABLE'
      });
    }

    // Validate recipient if provided
    if (recipientId) {
      const recipient = req.envelope.recipients.find(r => r.id === recipientId);
      if (!recipient) {
        return res.status(404).json({
          error: 'Recipient not found',
          code: 'RECIPIENT_NOT_FOUND'
        });
      }
    }

    try {
      const field = await prisma.field.create({
        data: {
          envelopeId: id,
          type,
          label,
          x,
          y,
          width,
          height,
          page,
          required: required !== undefined ? required : true,
          recipientId,
          fontSize: fontSize || 12,
          fontFamily: fontFamily || 'Arial',
          fontColor: fontColor || '#000000'
        }
      });

      // Log audit event
      logAuditEvent('FIELD_ADDED', {
        envelopeId: id,
        fieldId: field.id,
        fieldType: type,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      }, req.user.id);

      res.status(201).json({
        message: 'Field added successfully',
        field
      });

    } catch (error) {
      logger.error('Field creation failed:', error);
      return res.status(500).json({
        error: 'Failed to add field',
        code: 'FIELD_CREATION_FAILED'
      });
    }
  })
);

// Delete envelope
router.delete('/:id', 
  requireEmailVerification,
  validateUUID('id'),
  validateEnvelopeAccess,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const prisma = getPrismaClient();

    // Check if user is the creator
    if (req.envelope.createdById !== req.user.id && !['ADMIN', 'SUPER_ADMIN'].includes(req.user.role)) {
      return res.status(403).json({
        error: 'Only envelope creator can delete it',
        code: 'DELETE_DENIED'
      });
    }

    // Check envelope status
    if (['COMPLETED', 'IN_PROGRESS'].includes(req.envelope.status)) {
      return res.status(400).json({
        error: 'Cannot delete completed or in-progress envelopes',
        code: 'ENVELOPE_NOT_DELETABLE'
      });
    }

    try {
      // Delete envelope (cascade will handle related records)
      await prisma.envelope.delete({
        where: { id }
      });

      // Log audit event
      logAuditEvent('ENVELOPE_DELETED', {
        envelopeId: id,
        title: req.envelope.title,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      }, req.user.id);

      res.json({
        message: 'Envelope deleted successfully'
      });

    } catch (error) {
      logger.error('Envelope deletion failed:', error);
      return res.status(500).json({
        error: 'Failed to delete envelope',
        code: 'ENVELOPE_DELETE_FAILED'
      });
    }
  })
);

export default router;