import { beforeAll, afterAll, beforeEach, afterEach } from '@jest/globals';
import { PrismaClient } from '@prisma/client';
import { execSync } from 'child_process';
import { randomBytes } from 'crypto';

// Test database setup
const generateDatabaseURL = () => {
  const dbName = `test_esign_${randomBytes(8).toString('hex')}`;
  return process.env.DATABASE_URL?.replace(/\/[^/]+$/, `/${dbName}`) || 
         `postgresql://postgres:password@localhost:5432/${dbName}`;
};

const testDatabaseURL = generateDatabaseURL();
process.env.DATABASE_URL = testDatabaseURL;

// Create Prisma client for tests
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: testDatabaseURL,
    },
  },
});

// Global test setup
beforeAll(async () => {
  // Create test database
  const dbName = testDatabaseURL.split('/').pop();
  try {
    execSync(`createdb ${dbName}`, { stdio: 'ignore' });
  } catch (error) {
    // Database might already exist
  }

  // Run migrations
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: testDatabaseURL },
    stdio: 'ignore'
  });

  // Connect to database
  await prisma.$connect();
});

// Global test teardown
afterAll(async () => {
  // Disconnect from database
  await prisma.$disconnect();

  // Drop test database
  const dbName = testDatabaseURL.split('/').pop();
  try {
    execSync(`dropdb ${dbName}`, { stdio: 'ignore' });
  } catch (error) {
    // Database might not exist
  }
});

// Clean database between tests
beforeEach(async () => {
  // Clean all tables in reverse order of dependencies
  const tableNames = [
    'audit_logs',
    'signatures',
    'fields',
    'recipients',
    'envelopes',
    'templates',
    'documents',
    'refresh_tokens',
    'users'
  ];

  for (const tableName of tableNames) {
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE "${tableName}" CASCADE;`);
  }
});

// Export test utilities
export { prisma };

// Test data factories
export const createTestUser = async (overrides = {}) => {
  const defaultUser = {
    email: `test${Date.now()}@example.com`,
    password: '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/VcSAg/9S2', // 'password'
    firstName: 'Test',
    lastName: 'User',
    isEmailVerified: true,
    isActive: true,
    role: 'USER',
    ...overrides
  };

  return await prisma.user.create({
    data: defaultUser
  });
};

export const createTestDocument = async (overrides = {}) => {
  const defaultDocument = {
    filename: `test-doc-${Date.now()}.pdf`,
    originalName: 'test-document.pdf',
    mimeType: 'application/pdf',
    size: 1024,
    s3Key: `test/documents/${Date.now()}.pdf`,
    s3Bucket: 'test-bucket',
    checksum: 'test-checksum',
    pages: 1,
    isProcessed: true,
    ...overrides
  };

  return await prisma.document.create({
    data: defaultDocument
  });
};

export const createTestEnvelope = async (createdById, documentId, overrides = {}) => {
  const defaultEnvelope = {
    title: `Test Envelope ${Date.now()}`,
    description: 'Test envelope description',
    createdById,
    documentId,
    status: 'DRAFT',
    signingOrder: 'PARALLEL',
    ...overrides
  };

  return await prisma.envelope.create({
    data: defaultEnvelope
  });
};

export const createTestRecipient = async (envelopeId, overrides = {}) => {
  const defaultRecipient = {
    envelopeId,
    email: `recipient${Date.now()}@example.com`,
    firstName: 'Test',
    lastName: 'Recipient',
    role: 'SIGNER',
    signingOrder: 1,
    status: 'PENDING',
    accessToken: randomBytes(32).toString('hex'),
    ...overrides
  };

  return await prisma.recipient.create({
    data: defaultRecipient
  });
};

export const createTestField = async (envelopeId, overrides = {}) => {
  const defaultField = {
    envelopeId,
    type: 'SIGNATURE',
    label: 'Signature',
    x: 50,
    y: 50,
    width: 200,
    height: 50,
    page: 1,
    required: true,
    ...overrides
  };

  return await prisma.field.create({
    data: defaultField
  });
};

export const createTestSignature = async (envelopeId, recipientId, overrides = {}) => {
  const defaultSignature = {
    envelopeId,
    recipientId,
    type: 'ELECTRONIC',
    value: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    ipAddress: '127.0.0.1',
    userAgent: 'Test User Agent',
    timestamp: new Date().toISOString(),
    isValid: true,
    ...overrides
  };

  return await prisma.signature.create({
    data: defaultSignature
  });
};

// Mock AWS services for testing
export const mockAWS = {
  S3: {
    upload: jest.fn().mockResolvedValue({
      Location: 'https://test-bucket.s3.amazonaws.com/test-key',
      ETag: '"test-etag"',
      Bucket: 'test-bucket',
      Key: 'test-key'
    }),
    getObject: jest.fn().mockResolvedValue({
      Body: Buffer.from('test file content')
    }),
    deleteObject: jest.fn().mockResolvedValue({}),
    getSignedUrl: jest.fn().mockReturnValue('https://test-presigned-url.com')
  },
  SES: {
    sendEmail: jest.fn().mockResolvedValue({
      MessageId: 'test-message-id'
    }),
    sendTemplatedEmail: jest.fn().mockResolvedValue({
      MessageId: 'test-message-id'
    })
  }
};

// JWT test utilities
export const generateTestJWT = (userId, secret = 'test-secret') => {
  const jwt = require('jsonwebtoken');
  return jwt.sign({ userId }, secret, { expiresIn: '1h' });
};

// HTTP test utilities
export const createAuthHeaders = (token) => ({
  Authorization: `Bearer ${token}`
});

// Test environment setup
export const setupTestEnv = () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test-jwt-secret';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
  process.env.ENCRYPTION_KEY = 'test-encryption-key-32-characters';
  process.env.AWS_S3_BUCKET = 'test-bucket';
  process.env.SES_FROM_EMAIL = 'test@example.com';
  process.env.BCRYPT_ROUNDS = '4'; // Faster for tests
};

// Initialize test environment
setupTestEnv();