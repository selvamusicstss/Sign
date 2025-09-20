import express from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { getPrismaClient } from '../config/database.js';
import { uploadToS3, deleteFromS3, generatePresignedUrl } from '../config/aws.js';
import { logger, logAuditEvent } from '../utils/logger.js';
import { encrypt, hash } from '../utils/encryption.js';
import { extractPDFInfo, imageToPDF, validatePDF } from '../utils/pdf.js';
import { validateDocumentUpload, validateUUID, validatePagination } from '../middleware/validation.js';
import { requireEmailVerification } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = express.Router();

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024, // 10MB
    files: 1
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only PDF, PNG, and JPEG files are allowed.'), false);
    }
  }
});

// Upload document
router.post('/upload', 
  requireEmailVerification,
  upload.single('document'),
  validateDocumentUpload,
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({
        error: 'No file uploaded',
        code: 'NO_FILE'
      });
    }

    const prisma = getPrismaClient();
    let fileBuffer = req.file.buffer;
    let mimeType = req.file.mimetype;
    let originalName = req.file.originalname;

    // Convert images to PDF
    if (mimeType.startsWith('image/')) {
      try {
        fileBuffer = await imageToPDF(fileBuffer, mimeType);
        mimeType = 'application/pdf';
        originalName = originalName.replace(/\.(png|jpg|jpeg)$/i, '.pdf');
      } catch (error) {
        logger.error('Image to PDF conversion failed:', error);
        return res.status(400).json({
          error: 'Failed to convert image to PDF',
          code: 'CONVERSION_FAILED'
        });
      }
    }

    // Validate PDF
    if (mimeType === 'application/pdf') {
      const validation = await validatePDF(fileBuffer);
      if (!validation.isValid) {
        return res.status(400).json({
          error: 'Invalid PDF file',
          code: 'INVALID_PDF',
          details: validation.error
        });
      }
    }

    // Generate unique filename and S3 key
    const fileId = uuidv4();
    const fileExtension = mimeType === 'application/pdf' ? 'pdf' : 'bin';
    const s3Key = `documents/${req.user.id}/${fileId}.${fileExtension}`;

    // Encrypt file content
    const encryptedBuffer = Buffer.from(encrypt(fileBuffer.toString('base64')), 'utf8');
    
    // Calculate checksum
    const checksum = hash(fileBuffer);

    try {
      // Upload to S3
      const uploadResult = await uploadToS3(
        s3Key,
        encryptedBuffer,
        'application/octet-stream', // Store as binary to hide content type
        {
          'original-name': originalName,
          'mime-type': mimeType,
          'uploaded-by': req.user.id,
          'checksum': checksum
        }
      );

      // Extract PDF information
      let pdfInfo = { pageCount: 1, pages: [] };
      if (mimeType === 'application/pdf') {
        try {
          pdfInfo = await extractPDFInfo(fileBuffer);
        } catch (error) {
          logger.warn('Failed to extract PDF info:', error);
        }
      }

      // Save document metadata to database
      const document = await prisma.document.create({
        data: {
          filename: `${fileId}.${fileExtension}`,
          originalName,
          mimeType,
          size: fileBuffer.length,
          s3Key,
          s3Bucket: process.env.AWS_S3_BUCKET,
          encryptionKey: process.env.ENCRYPTION_KEY, // In production, use per-document keys
          checksum,
          pages: pdfInfo.pageCount,
          isProcessed: true
        }
      });

      // Log audit event
      logAuditEvent('DOCUMENT_UPLOADED', {
        documentId: document.id,
        filename: originalName,
        size: fileBuffer.length,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      }, req.user.id);

      res.status(201).json({
        message: 'Document uploaded successfully',
        document: {
          id: document.id,
          filename: document.originalName,
          size: document.size,
          pages: document.pages,
          mimeType: document.mimeType,
          createdAt: document.createdAt
        }
      });

    } catch (error) {
      logger.error('Document upload failed:', error);
      return res.status(500).json({
        error: 'Failed to upload document',
        code: 'UPLOAD_FAILED'
      });
    }
  })
);

// Get user's documents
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

    // Get documents created by user or used in their envelopes
    const [documents, total] = await Promise.all([
      prisma.document.findMany({
        where: {
          OR: [
            {
              envelopes: {
                some: {
                  createdById: req.user.id
                }
              }
            },
            {
              envelopes: {
                some: {
                  recipients: {
                    some: {
                      email: req.user.email
                    }
                  }
                }
              }
            }
          ]
        },
        select: {
          id: true,
          filename: true,
          originalName: true,
          mimeType: true,
          size: true,
          pages: true,
          isProcessed: true,
          createdAt: true,
          updatedAt: true,
          envelopes: {
            select: {
              id: true,
              title: true,
              status: true,
              createdBy: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true
                }
              }
            }
          }
        },
        orderBy: {
          [sortBy]: sortOrder
        },
        skip,
        take: limit
      }),
      prisma.document.count({
        where: {
          OR: [
            {
              envelopes: {
                some: {
                  createdById: req.user.id
                }
              }
            },
            {
              envelopes: {
                some: {
                  recipients: {
                    some: {
                      email: req.user.email
                    }
                  }
                }
              }
            }
          ]
        }
      })
    ]);

    res.json({
      documents,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  })
);

// Get document by ID
router.get('/:id', 
  requireEmailVerification,
  validateUUID('id'),
  asyncHandler(async (req, res) => {
    const prisma = getPrismaClient();
    const { id } = req.params;

    const document = await prisma.document.findUnique({
      where: { id },
      include: {
        envelopes: {
          select: {
            id: true,
            title: true,
            status: true,
            createdBy: {
              select: {
                id: true,
                firstName: true,
                lastName: true
              }
            },
            recipients: {
              select: {
                email: true,
                role: true,
                status: true
              }
            }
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
      document.envelopes.some(env => 
        env.createdBy.id === req.user.id || 
        env.recipients.some(r => r.email === req.user.email)
      ) ||
      req.user.role === 'ADMIN' ||
      req.user.role === 'SUPER_ADMIN';

    if (!hasAccess) {
      return res.status(403).json({
        error: 'Access denied to this document',
        code: 'ACCESS_DENIED'
      });
    }

    // Log audit event
    logAuditEvent('DOCUMENT_ACCESSED', {
      documentId: document.id,
      ip: req.ip,
      userAgent: req.get('User-Agent')
    }, req.user.id);

    res.json({ document });
  })
);

// Download document
router.get('/:id/download', 
  requireEmailVerification,
  validateUUID('id'),
  asyncHandler(async (req, res) => {
    const prisma = getPrismaClient();
    const { id } = req.params;

    const document = await prisma.document.findUnique({
      where: { id },
      include: {
        envelopes: {
          select: {
            id: true,
            createdBy: {
              select: { id: true }
            },
            recipients: {
              select: { email: true }
            }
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
      document.envelopes.some(env => 
        env.createdBy.id === req.user.id || 
        env.recipients.some(r => r.email === req.user.email)
      ) ||
      req.user.role === 'ADMIN' ||
      req.user.role === 'SUPER_ADMIN';

    if (!hasAccess) {
      return res.status(403).json({
        error: 'Access denied to this document',
        code: 'ACCESS_DENIED'
      });
    }

    try {
      // Generate presigned URL for download
      const downloadUrl = generatePresignedUrl(document.s3Key, 'getObject', 3600); // 1 hour

      // Log audit event
      logAuditEvent('DOCUMENT_DOWNLOADED', {
        documentId: document.id,
        filename: document.originalName,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      }, req.user.id);

      res.json({
        downloadUrl,
        filename: document.originalName,
        size: document.size,
        mimeType: document.mimeType,
        expiresIn: 3600
      });

    } catch (error) {
      logger.error('Failed to generate download URL:', error);
      return res.status(500).json({
        error: 'Failed to generate download URL',
        code: 'DOWNLOAD_FAILED'
      });
    }
  })
);

// Delete document
router.delete('/:id', 
  requireEmailVerification,
  validateUUID('id'),
  asyncHandler(async (req, res) => {
    const prisma = getPrismaClient();
    const { id } = req.params;

    const document = await prisma.document.findUnique({
      where: { id },
      include: {
        envelopes: {
          select: {
            id: true,
            status: true,
            createdBy: {
              select: { id: true }
            }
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

    // Check if user is the creator of all envelopes using this document
    const isOwner = document.envelopes.every(env => env.createdBy.id === req.user.id);
    const isAdmin = req.user.role === 'ADMIN' || req.user.role === 'SUPER_ADMIN';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        error: 'Only document owner can delete it',
        code: 'DELETE_DENIED'
      });
    }

    // Check if document is used in active envelopes
    const hasActiveEnvelopes = document.envelopes.some(env => 
      ['SENT', 'IN_PROGRESS'].includes(env.status)
    );

    if (hasActiveEnvelopes) {
      return res.status(400).json({
        error: 'Cannot delete document used in active envelopes',
        code: 'DOCUMENT_IN_USE'
      });
    }

    try {
      // Delete from S3
      await deleteFromS3(document.s3Key);

      // Delete from database
      await prisma.document.delete({
        where: { id }
      });

      // Log audit event
      logAuditEvent('DOCUMENT_DELETED', {
        documentId: document.id,
        filename: document.originalName,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      }, req.user.id);

      res.json({
        message: 'Document deleted successfully'
      });

    } catch (error) {
      logger.error('Failed to delete document:', error);
      return res.status(500).json({
        error: 'Failed to delete document',
        code: 'DELETE_FAILED'
      });
    }
  })
);

// Get document preview/thumbnail
router.get('/:id/preview', 
  requireEmailVerification,
  validateUUID('id'),
  asyncHandler(async (req, res) => {
    const prisma = getPrismaClient();
    const { id } = req.params;

    const document = await prisma.document.findUnique({
      where: { id },
      include: {
        envelopes: {
          select: {
            createdBy: { select: { id: true } },
            recipients: { select: { email: true } }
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

    // Check access
    const hasAccess = 
      document.envelopes.some(env => 
        env.createdBy.id === req.user.id || 
        env.recipients.some(r => r.email === req.user.email)
      ) ||
      req.user.role === 'ADMIN' ||
      req.user.role === 'SUPER_ADMIN';

    if (!hasAccess) {
      return res.status(403).json({
        error: 'Access denied',
        code: 'ACCESS_DENIED'
      });
    }

    // Generate presigned URL for preview (shorter expiry)
    const previewUrl = generatePresignedUrl(document.s3Key, 'getObject', 900); // 15 minutes

    res.json({
      previewUrl,
      filename: document.originalName,
      pages: document.pages,
      mimeType: document.mimeType,
      expiresIn: 900
    });
  })
);

export default router;