import { logger, logSecurityEvent } from '../utils/logger.js';

// Not found middleware
export const notFound = (req, res, next) => {
  const error = new Error(`Not Found - ${req.originalUrl}`);
  res.status(404);
  next(error);
};

// Error handler middleware
export const errorHandler = (err, req, res, next) => {
  let statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  let message = err.message;
  let code = err.code || 'INTERNAL_ERROR';

  // Log error details
  logger.error('Error occurred:', {
    message: err.message,
    stack: err.stack,
    url: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    userId: req.user?.id || null
  });

  // Handle specific error types
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation Error';
    code = 'VALIDATION_ERROR';
  }

  if (err.name === 'CastError') {
    statusCode = 400;
    message = 'Invalid ID format';
    code = 'INVALID_ID';
  }

  if (err.code === 11000) {
    statusCode = 400;
    message = 'Duplicate field value';
    code = 'DUPLICATE_VALUE';
  }

  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid token';
    code = 'INVALID_TOKEN';
  }

  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token expired';
    code = 'TOKEN_EXPIRED';
  }

  // Prisma errors
  if (err.code === 'P2002') {
    statusCode = 400;
    message = 'Unique constraint violation';
    code = 'UNIQUE_CONSTRAINT';
  }

  if (err.code === 'P2025') {
    statusCode = 404;
    message = 'Record not found';
    code = 'RECORD_NOT_FOUND';
  }

  // AWS errors
  if (err.code === 'NoSuchBucket') {
    statusCode = 500;
    message = 'Storage bucket not found';
    code = 'STORAGE_ERROR';
  }

  if (err.code === 'AccessDenied') {
    statusCode = 500;
    message = 'Storage access denied';
    code = 'STORAGE_ACCESS_DENIED';
  }

  // File upload errors
  if (err.code === 'LIMIT_FILE_SIZE') {
    statusCode = 400;
    message = 'File too large';
    code = 'FILE_TOO_LARGE';
  }

  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    statusCode = 400;
    message = 'Unexpected file field';
    code = 'UNEXPECTED_FILE';
  }

  // Security-related errors
  if (statusCode === 401 || statusCode === 403) {
    logSecurityEvent('SECURITY_ERROR', {
      error: message,
      statusCode,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      userId: req.user?.id || null,
      path: req.originalUrl
    }, 'high');
  }

  // Don't expose sensitive error details in production
  if (process.env.NODE_ENV === 'production') {
    if (statusCode === 500) {
      message = 'Internal server error';
    }
  }

  const errorResponse = {
    error: message,
    code,
    timestamp: new Date().toISOString(),
    path: req.originalUrl,
    method: req.method
  };

  // Include stack trace in development
  if (process.env.NODE_ENV === 'development') {
    errorResponse.stack = err.stack;
  }

  // Include request ID if available
  if (req.id) {
    errorResponse.requestId = req.id;
  }

  res.status(statusCode).json(errorResponse);
};

// Async error wrapper
export const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

// Custom error class
export class AppError extends Error {
  constructor(message, statusCode, code = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

// Validation error handler
export const handleValidationError = (errors) => {
  const formattedErrors = errors.map(error => ({
    field: error.path || error.param,
    message: error.msg || error.message,
    value: error.value
  }));

  throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
};

// Database error handler
export const handleDatabaseError = (error) => {
  logger.error('Database error:', error);
  
  if (error.code === 'P2002') {
    throw new AppError('Duplicate entry', 400, 'DUPLICATE_ENTRY');
  }
  
  if (error.code === 'P2025') {
    throw new AppError('Record not found', 404, 'NOT_FOUND');
  }
  
  throw new AppError('Database operation failed', 500, 'DATABASE_ERROR');
};

// File processing error handler
export const handleFileError = (error) => {
  logger.error('File processing error:', error);
  
  if (error.message.includes('Invalid PDF')) {
    throw new AppError('Invalid PDF file', 400, 'INVALID_PDF');
  }
  
  if (error.message.includes('File too large')) {
    throw new AppError('File size exceeds limit', 400, 'FILE_TOO_LARGE');
  }
  
  throw new AppError('File processing failed', 500, 'FILE_PROCESSING_ERROR');
};

// AWS error handler
export const handleAWSError = (error) => {
  logger.error('AWS error:', error);
  
  if (error.code === 'NoSuchBucket') {
    throw new AppError('Storage configuration error', 500, 'STORAGE_CONFIG_ERROR');
  }
  
  if (error.code === 'AccessDenied') {
    throw new AppError('Storage access denied', 500, 'STORAGE_ACCESS_ERROR');
  }
  
  if (error.code === 'InvalidParameterValue') {
    throw new AppError('Invalid request parameters', 400, 'INVALID_PARAMETERS');
  }
  
  throw new AppError('External service error', 500, 'EXTERNAL_SERVICE_ERROR');
};