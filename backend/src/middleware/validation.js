import { body, param, query, validationResult } from 'express-validator';
import { AppError } from './errorHandler.js';

// Handle validation results
export const handleValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const formattedErrors = errors.array().map(error => ({
      field: error.path || error.param,
      message: error.msg,
      value: error.value
    }));
    
    return res.status(400).json({
      error: 'Validation failed',
      code: 'VALIDATION_ERROR',
      details: formattedErrors
    });
  }
  next();
};

// User validation rules
export const validateUserRegistration = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Valid email is required'),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
    .withMessage('Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'),
  body('firstName')
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('First name is required and must be less than 50 characters'),
  body('lastName')
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('Last name is required and must be less than 50 characters'),
  body('phone')
    .optional()
    .isMobilePhone()
    .withMessage('Valid phone number is required'),
  handleValidation
];

export const validateUserLogin = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Valid email is required'),
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  handleValidation
];

export const validatePasswordReset = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Valid email is required'),
  handleValidation
];

export const validatePasswordUpdate = [
  body('token')
    .notEmpty()
    .withMessage('Reset token is required'),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
    .withMessage('Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'),
  handleValidation
];

// Envelope validation rules
export const validateEnvelopeCreation = [
  body('title')
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Title is required and must be less than 200 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Description must be less than 1000 characters'),
  body('recipients')
    .isArray({ min: 1 })
    .withMessage('At least one recipient is required'),
  body('recipients.*.email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Valid email is required for each recipient'),
  body('recipients.*.firstName')
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('First name is required for each recipient'),
  body('recipients.*.lastName')
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('Last name is required for each recipient'),
  body('recipients.*.role')
    .isIn(['SIGNER', 'APPROVER', 'CC', 'VIEWER'])
    .withMessage('Valid recipient role is required'),
  body('signingOrder')
    .optional()
    .isIn(['PARALLEL', 'SEQUENTIAL'])
    .withMessage('Valid signing order is required'),
  body('expiresAt')
    .optional()
    .isISO8601()
    .toDate()
    .custom((value) => {
      if (value <= new Date()) {
        throw new Error('Expiration date must be in the future');
      }
      return true;
    }),
  handleValidation
];

export const validateEnvelopeUpdate = [
  body('title')
    .optional()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Title must be less than 200 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Description must be less than 1000 characters'),
  body('status')
    .optional()
    .isIn(['DRAFT', 'SENT', 'IN_PROGRESS', 'COMPLETED', 'VOIDED', 'EXPIRED'])
    .withMessage('Valid status is required'),
  handleValidation
];

// Field validation rules
export const validateFieldCreation = [
  body('type')
    .isIn(['SIGNATURE', 'INITIAL', 'TEXT', 'DATE', 'CHECKBOX', 'RADIO', 'DROPDOWN', 'EMAIL', 'NUMBER'])
    .withMessage('Valid field type is required'),
  body('x')
    .isFloat({ min: 0, max: 100 })
    .withMessage('X coordinate must be between 0 and 100'),
  body('y')
    .isFloat({ min: 0, max: 100 })
    .withMessage('Y coordinate must be between 0 and 100'),
  body('width')
    .isFloat({ min: 1, max: 100 })
    .withMessage('Width must be between 1 and 100'),
  body('height')
    .isFloat({ min: 1, max: 100 })
    .withMessage('Height must be between 1 and 100'),
  body('page')
    .isInt({ min: 1 })
    .withMessage('Page number must be a positive integer'),
  body('required')
    .optional()
    .isBoolean()
    .withMessage('Required must be a boolean'),
  body('recipientId')
    .optional()
    .isUUID()
    .withMessage('Valid recipient ID is required'),
  handleValidation
];

// Signature validation rules
export const validateSignature = [
  body('type')
    .isIn(['ELECTRONIC', 'DIGITAL', 'BIOMETRIC'])
    .withMessage('Valid signature type is required'),
  body('value')
    .notEmpty()
    .withMessage('Signature value is required'),
  body('fieldId')
    .optional()
    .isUUID()
    .withMessage('Valid field ID is required'),
  handleValidation
];

// Document validation rules
export const validateDocumentUpload = [
  body('filename')
    .optional()
    .trim()
    .isLength({ min: 1, max: 255 })
    .withMessage('Filename must be less than 255 characters'),
  handleValidation
];

// Template validation rules
export const validateTemplateCreation = [
  body('name')
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Template name is required and must be less than 200 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Description must be less than 1000 characters'),
  body('documentId')
    .isUUID()
    .withMessage('Valid document ID is required'),
  body('isPublic')
    .optional()
    .isBoolean()
    .withMessage('isPublic must be a boolean'),
  handleValidation
];

// Parameter validation rules
export const validateUUID = (paramName) => [
  param(paramName)
    .isUUID()
    .withMessage(`Valid ${paramName} is required`),
  handleValidation
];

export const validatePagination = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  query('sortBy')
    .optional()
    .isIn(['createdAt', 'updatedAt', 'title', 'status'])
    .withMessage('Invalid sort field'),
  query('sortOrder')
    .optional()
    .isIn(['asc', 'desc'])
    .withMessage('Sort order must be asc or desc'),
  handleValidation
];

// File validation
export const validateFileType = (allowedTypes) => {
  return (req, res, next) => {
    if (!req.file) {
      return res.status(400).json({
        error: 'File is required',
        code: 'FILE_REQUIRED'
      });
    }

    const fileType = req.file.mimetype;
    if (!allowedTypes.includes(fileType)) {
      return res.status(400).json({
        error: `Invalid file type. Allowed types: ${allowedTypes.join(', ')}`,
        code: 'INVALID_FILE_TYPE'
      });
    }

    next();
  };
};

// File size validation
export const validateFileSize = (maxSize) => {
  return (req, res, next) => {
    if (!req.file) {
      return res.status(400).json({
        error: 'File is required',
        code: 'FILE_REQUIRED'
      });
    }

    if (req.file.size > maxSize) {
      return res.status(400).json({
        error: `File size exceeds limit of ${maxSize} bytes`,
        code: 'FILE_TOO_LARGE'
      });
    }

    next();
  };
};

// Email validation
export const validateEmail = [
  body('to')
    .isEmail()
    .normalizeEmail()
    .withMessage('Valid recipient email is required'),
  body('subject')
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Subject is required and must be less than 200 characters'),
  body('message')
    .optional()
    .trim()
    .isLength({ max: 5000 })
    .withMessage('Message must be less than 5000 characters'),
  handleValidation
];

// Search validation
export const validateSearch = [
  query('q')
    .optional()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Search query must be between 1 and 100 characters'),
  query('type')
    .optional()
    .isIn(['envelopes', 'documents', 'templates', 'users'])
    .withMessage('Invalid search type'),
  handleValidation
];

// Date range validation
export const validateDateRange = [
  query('startDate')
    .optional()
    .isISO8601()
    .toDate()
    .withMessage('Valid start date is required'),
  query('endDate')
    .optional()
    .isISO8601()
    .toDate()
    .custom((value, { req }) => {
      if (req.query.startDate && value <= new Date(req.query.startDate)) {
        throw new Error('End date must be after start date');
      }
      return true;
    }),
  handleValidation
];