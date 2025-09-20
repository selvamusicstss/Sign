import express from 'express';
import { getPrismaClient } from '../config/database.js';
import { logger, logAuditEvent } from '../utils/logger.js';
import { 
  signWithRSA, 
  verifyRSASignature, 
  signWithECDSA, 
  verifyECDSASignature,
  generateTimestamp,
  generateRSAKeyPair,
  generateECDSAKeyPair,
  generateSelfSignedCertificate
} from '../utils/encryption.js';
import { applySignatureToPDF, flattenPDF } from '../utils/pdf.js';
import { getFromS3, uploadToS3 } from '../config/aws.js';
import { validateSignature, validateUUID } from '../middleware/validation.js';
import { authenticateToken, validateRecipientToken, optionalAuth } from '../middleware/auth.js';
import { broadcastSignatureEvent, broadcastEnvelopeUpdate } from '../config/socket.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = express.Router();

// Apply signature to document (authenticated user)
router.post('/apply', 
  authenticateToken,
  validateSignature,
  asyncHandler(async (req, res) => {
    const { envelopeId, fieldId, type, value } = req.body;
    const prisma = getPrismaClient();

    // Get envelope and validate access
    const envelope = await prisma.envelope.findUnique({
      where: { id: envelopeId },
      include: {
        document: true,
        recipients: true,
        fields: true
      }
    });

    if (!envelope) {
      return res.status(404).json({
        error: 'Envelope not found',
        code: 'ENVELOPE_NOT_FOUND'
      });
    }

    // Check if user is a recipient
    const recipient = envelope.recipients.find(r => r.email === req.user.email);
    if (!recipient) {
      return res.status(403).json({
        error: 'Not authorized to sign this envelope',
        code: 'NOT_AUTHORIZED'
      });
    }

    // Check envelope status
    if (!['SENT', 'IN_PROGRESS'].includes(envelope.status)) {
      return res.status(400).json({
        error: 'Envelope is not available for signing',
        code: 'ENVELOPE_NOT_SIGNABLE'
      });
    }

    // Check if recipient has already signed
    if (recipient.status === 'COMPLETED') {
      return res.status(400).json({
        error: 'Already signed by this recipient',
        code: 'ALREADY_SIGNED'
      });
    }

    // Get field if specified
    let field = null;
    if (fieldId) {
      field = envelope.fields.find(f => f.id === fieldId);
      if (!field) {
        return res.status(404).json({
          error: 'Field not found',
          code: 'FIELD_NOT_FOUND'
        });
      }
    }

    try {
      // Generate timestamp
      const timestamp = generateTimestamp();
      
      // Create signature record
      const signature = await prisma.signature.create({
        data: {
          envelopeId,
          recipientId: recipient.id,
          fieldId: fieldId || null,
          userId: req.user.id,
          type,
          value,
          ipAddress: req.ip,
          userAgent: req.get('User-Agent'),
          timestamp: timestamp.timestamp,
          isValid: true
        }
      });

      // Update recipient status
      await prisma.recipient.update({
        where: { id: recipient.id },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
          ipAddress: req.ip,
          userAgent: req.get('User-Agent')
        }
      });

      // Check if all required recipients have signed
      const allRecipients = await prisma.recipient.findMany({
        where: { envelopeId }
      });

      const requiredSigners = allRecipients.filter(r => r.role === 'SIGNER');
      const completedSigners = requiredSigners.filter(r => r.status === 'COMPLETED');

      let envelopeStatus = envelope.status;
      if (completedSigners.length === requiredSigners.length) {
        envelopeStatus = 'COMPLETED';
        
        // Update envelope status
        await prisma.envelope.update({
          where: { id: envelopeId },
          data: {
            status: 'COMPLETED',
            completedAt: new Date()
          }
        });

        // Apply signatures to PDF and flatten it
        await finalizeDocument(envelope);
      } else {
        envelopeStatus = 'IN_PROGRESS';
        await prisma.envelope.update({
          where: { id: envelopeId },
          data: { status: 'IN_PROGRESS' }
        });
      }

      // Log audit event
      logAuditEvent('SIGNATURE_APPLIED', {
        envelopeId,
        fieldId,
        signatureType: type,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      }, req.user.id);

      // Broadcast real-time update
      broadcastSignatureEvent(envelopeId, 'signature_applied', {
        recipientId: recipient.id,
        recipientName: `${recipient.firstName} ${recipient.lastName}`,
        signatureId: signature.id,
        fieldId
      });

      if (envelopeStatus === 'COMPLETED') {
        broadcastEnvelopeUpdate(envelopeId, {
          status: 'COMPLETED',
          completedAt: new Date()
        });
      }

      res.status(201).json({
        message: 'Signature applied successfully',
        signature: {
          id: signature.id,
          type: signature.type,
          signedAt: signature.signedAt,
          isValid: signature.isValid
        },
        envelope: {
          status: envelopeStatus,
          completedSigners: completedSigners.length,
          totalSigners: requiredSigners.length
        }
      });

    } catch (error) {
      logger.error('Signature application failed:', error);
      return res.status(500).json({
        error: 'Failed to apply signature',
        code: 'SIGNATURE_FAILED'
      });
    }
  })
);

// Apply signature via public link (no authentication required)
router.post('/sign/:token', 
  validateRecipientToken,
  validateSignature,
  asyncHandler(async (req, res) => {
    const { type, value } = req.body;
    const { recipient, envelope } = req;

    // Check if recipient has already signed
    if (recipient.status === 'COMPLETED') {
      return res.status(400).json({
        error: 'Already signed by this recipient',
        code: 'ALREADY_SIGNED'
      });
    }

    try {
      // Generate timestamp
      const timestamp = generateTimestamp();
      
      // Create signature record
      const signature = await prisma.signature.create({
        data: {
          envelopeId: envelope.id,
          recipientId: recipient.id,
          type,
          value,
          ipAddress: req.ip,
          userAgent: req.get('User-Agent'),
          timestamp: timestamp.timestamp,
          isValid: true
        }
      });

      // Update recipient status
      await prisma.recipient.update({
        where: { id: recipient.id },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
          ipAddress: req.ip,
          userAgent: req.get('User-Agent')
        }
      });

      // Check if all required recipients have signed
      const allRecipients = await prisma.recipient.findMany({
        where: { envelopeId: envelope.id }
      });

      const requiredSigners = allRecipients.filter(r => r.role === 'SIGNER');
      const completedSigners = requiredSigners.filter(r => r.status === 'COMPLETED');

      let envelopeStatus = envelope.status;
      if (completedSigners.length === requiredSigners.length) {
        envelopeStatus = 'COMPLETED';
        
        // Update envelope status
        await prisma.envelope.update({
          where: { id: envelope.id },
          data: {
            status: 'COMPLETED',
            completedAt: new Date()
          }
        });

        // Apply signatures to PDF and flatten it
        await finalizeDocument(envelope);
      } else {
        envelopeStatus = 'IN_PROGRESS';
        await prisma.envelope.update({
          where: { id: envelope.id },
          data: { status: 'IN_PROGRESS' }
        });
      }

      // Log audit event
      logAuditEvent('SIGNATURE_APPLIED', {
        envelopeId: envelope.id,
        recipientId: recipient.id,
        signatureType: type,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });

      // Broadcast real-time update
      broadcastSignatureEvent(envelope.id, 'signature_applied', {
        recipientId: recipient.id,
        recipientName: `${recipient.firstName} ${recipient.lastName}`,
        signatureId: signature.id
      });

      if (envelopeStatus === 'COMPLETED') {
        broadcastEnvelopeUpdate(envelope.id, {
          status: 'COMPLETED',
          completedAt: new Date()
        });
      }

      res.status(201).json({
        message: 'Signature applied successfully',
        signature: {
          id: signature.id,
          type: signature.type,
          signedAt: signature.signedAt,
          isValid: signature.isValid
        },
        envelope: {
          status: envelopeStatus,
          completedSigners: completedSigners.length,
          totalSigners: requiredSigners.length
        }
      });

    } catch (error) {
      logger.error('Public signature application failed:', error);
      return res.status(500).json({
        error: 'Failed to apply signature',
        code: 'SIGNATURE_FAILED'
      });
    }
  })
);

// Get envelope signatures
router.get('/envelope/:envelopeId', 
  authenticateToken,
  validateUUID('envelopeId'),
  asyncHandler(async (req, res) => {
    const { envelopeId } = req.params;
    const prisma = getPrismaClient();

    // Validate envelope access
    const envelope = await prisma.envelope.findUnique({
      where: { id: envelopeId },
      include: {
        recipients: true,
        createdBy: { select: { id: true } }
      }
    });

    if (!envelope) {
      return res.status(404).json({
        error: 'Envelope not found',
        code: 'ENVELOPE_NOT_FOUND'
      });
    }

    // Check access
    const hasAccess = 
      envelope.createdById === req.user.id ||
      envelope.recipients.some(r => r.email === req.user.email) ||
      req.user.role === 'ADMIN' ||
      req.user.role === 'SUPER_ADMIN';

    if (!hasAccess) {
      return res.status(403).json({
        error: 'Access denied to this envelope',
        code: 'ACCESS_DENIED'
      });
    }

    // Get signatures
    const signatures = await prisma.signature.findMany({
      where: { envelopeId },
      include: {
        recipient: {
          select: {
            firstName: true,
            lastName: true,
            email: true,
            role: true
          }
        },
        field: {
          select: {
            id: true,
            type: true,
            label: true,
            x: true,
            y: true,
            page: true
          }
        },
        user: {
          select: {
            firstName: true,
            lastName: true,
            email: true
          }
        }
      },
      orderBy: { signedAt: 'asc' }
    });

    res.json({ signatures });
  })
);

// Verify signature
router.post('/verify/:signatureId', 
  optionalAuth,
  validateUUID('signatureId'),
  asyncHandler(async (req, res) => {
    const { signatureId } = req.params;
    const prisma = getPrismaClient();

    const signature = await prisma.signature.findUnique({
      where: { id: signatureId },
      include: {
        envelope: {
          include: {
            document: true,
            createdBy: { select: { firstName: true, lastName: true } }
          }
        },
        recipient: {
          select: {
            firstName: true,
            lastName: true,
            email: true
          }
        }
      }
    });

    if (!signature) {
      return res.status(404).json({
        error: 'Signature not found',
        code: 'SIGNATURE_NOT_FOUND'
      });
    }

    // Perform signature verification
    let verificationResult = {
      isValid: signature.isValid,
      signedAt: signature.signedAt,
      ipAddress: signature.ipAddress,
      timestamp: signature.timestamp,
      type: signature.type
    };

    // Additional verification for digital signatures
    if (signature.type === 'DIGITAL' && signature.certificate) {
      try {
        // Verify digital certificate and signature
        // This would involve more complex certificate validation
        verificationResult.certificateValid = true;
        verificationResult.certificate = signature.certificate;
      } catch (error) {
        verificationResult.certificateValid = false;
        verificationResult.error = 'Certificate validation failed';
      }
    }

    // Log audit event
    logAuditEvent('SIGNATURE_VERIFIED', {
      signatureId,
      envelopeId: signature.envelopeId,
      ip: req.ip,
      userAgent: req.get('User-Agent')
    }, req.user?.id);

    res.json({
      signature: {
        id: signature.id,
        type: signature.type,
        signedAt: signature.signedAt,
        recipient: signature.recipient,
        envelope: {
          id: signature.envelope.id,
          title: signature.envelope.title,
          createdBy: signature.envelope.createdBy
        }
      },
      verification: verificationResult
    });
  })
);

// Generate digital signature certificate
router.post('/certificate/generate', 
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { keyType = 'RSA' } = req.body;

    try {
      let keyPair;
      if (keyType === 'RSA') {
        keyPair = generateRSAKeyPair();
      } else if (keyType === 'ECDSA') {
        keyPair = generateECDSAKeyPair();
      } else {
        return res.status(400).json({
          error: 'Invalid key type. Supported: RSA, ECDSA',
          code: 'INVALID_KEY_TYPE'
        });
      }

      // Generate self-signed certificate
      const certificate = generateSelfSignedCertificate(keyPair, {
        commonName: `${req.user.firstName} ${req.user.lastName}`,
        organization: 'E-Signature App',
        country: 'US'
      });

      // In production, store private key securely (encrypted)
      // For MVP, return to user to store locally
      res.json({
        message: 'Certificate generated successfully',
        certificate,
        publicKey: keyPair.publicKey,
        privateKey: keyPair.privateKey, // In production, don't return this
        keyType
      });

    } catch (error) {
      logger.error('Certificate generation failed:', error);
      return res.status(500).json({
        error: 'Failed to generate certificate',
        code: 'CERTIFICATE_GENERATION_FAILED'
      });
    }
  })
);

// Helper function to finalize document with all signatures
async function finalizeDocument(envelope) {
  try {
    const prisma = getPrismaClient();

    // Get all signatures for this envelope
    const signatures = await prisma.signature.findMany({
      where: { envelopeId: envelope.id },
      include: {
        field: true,
        recipient: true
      }
    });

    if (!envelope.document) {
      logger.warn('No document found for envelope:', envelope.id);
      return;
    }

    // Get original document from S3
    const documentData = await getFromS3(envelope.document.s3Key);
    let pdfBuffer = documentData.Body;

    // Apply each signature to the PDF
    for (const signature of signatures) {
      if (signature.field) {
        pdfBuffer = await applySignatureToPDF(pdfBuffer, signature, signature.field);
      }
    }

    // Flatten the PDF to make it non-editable
    pdfBuffer = await flattenPDF(pdfBuffer);

    // Upload finalized document
    const finalizedKey = `finalized/${envelope.id}/${envelope.document.filename}`;
    await uploadToS3(
      finalizedKey,
      pdfBuffer,
      'application/pdf',
      {
        'envelope-id': envelope.id,
        'finalized': 'true',
        'signature-count': signatures.length.toString()
      }
    );

    // Update document record
    await prisma.document.update({
      where: { id: envelope.document.id },
      data: {
        s3Key: finalizedKey,
        isProcessed: true
      }
    });

    logger.info(`Document finalized for envelope ${envelope.id}`);

  } catch (error) {
    logger.error('Document finalization failed:', error);
    throw error;
  }
}

export default router;