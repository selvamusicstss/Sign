# Testing Guide for E-Signature Application

This guide covers testing strategies, setup, and execution for the e-signature application.

## Table of Contents
1. [Testing Strategy](#testing-strategy)
2. [Test Environment Setup](#test-environment-setup)
3. [Running Tests](#running-tests)
4. [Writing Tests](#writing-tests)
5. [Test Coverage](#test-coverage)
6. [Integration Testing](#integration-testing)
7. [End-to-End Testing](#end-to-end-testing)
8. [Performance Testing](#performance-testing)
9. [Security Testing](#security-testing)

## Testing Strategy {#testing-strategy}

### Test Pyramid

```
    /\
   /  \     E2E Tests (Few)
  /____\    
 /      \   Integration Tests (Some)
/__________\ Unit Tests (Many)
```

1. **Unit Tests (70%)**: Test individual functions and components
2. **Integration Tests (20%)**: Test API endpoints and database interactions
3. **End-to-End Tests (10%)**: Test complete user workflows

### Test Types

- **Unit Tests**: Individual functions, utilities, and components
- **Integration Tests**: API endpoints, database operations, external services
- **Contract Tests**: API contracts between frontend and backend
- **Security Tests**: Authentication, authorization, input validation
- **Performance Tests**: Load testing, stress testing, benchmark tests

## Test Environment Setup {#test-environment-setup}

### Prerequisites

```bash
# Install test dependencies
npm install --save-dev jest supertest @jest/globals

# For frontend testing
npm install --save-dev @testing-library/react @testing-library/jest-dom vitest
```

### Backend Test Setup

The test setup is configured in `backend/tests/setup.js`:

```javascript
// Automatic test database creation and cleanup
// Test data factories for consistent test data
// Mock AWS services
// JWT utilities for authentication testing
```

### Frontend Test Setup

Create `src/test-utils.tsx`:

```typescript
import React, { ReactElement } from 'react';
import { render, RenderOptions } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './hooks/useAuth';

const AllTheProviders = ({ children }: { children: React.ReactNode }) => {
  return (
    <BrowserRouter>
      <AuthProvider>
        {children}
      </AuthProvider>
    </BrowserRouter>
  );
};

const customRender = (
  ui: ReactElement,
  options?: Omit<RenderOptions, 'wrapper'>
) => render(ui, { wrapper: AllTheProviders, ...options });

export * from '@testing-library/react';
export { customRender as render };
```

### Environment Variables

Create `backend/.env.test`:

```bash
NODE_ENV=test
DATABASE_URL=postgresql://postgres:password@localhost:5432/test_esign
JWT_SECRET=test-jwt-secret
JWT_REFRESH_SECRET=test-refresh-secret
ENCRYPTION_KEY=test-encryption-key-32-characters
AWS_S3_BUCKET=test-bucket
SES_FROM_EMAIL=test@example.com
BCRYPT_ROUNDS=4
```

## Running Tests {#running-tests}

### Backend Tests

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage

# Run specific test file
npm test -- auth.test.js

# Run tests matching pattern
npm test -- --testNamePattern="should login"

# Run tests in CI mode
npm run test:ci
```

### Frontend Tests

```bash
# Run all tests
npm run test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage

# Run specific test file
npm test -- src/components/Button.test.tsx
```

### Test Scripts

Add to `package.json`:

```json
{
  "scripts": {
    "test": "jest",
    "test:watch": "jest --watch",
    "test:coverage": "jest --coverage",
    "test:ci": "jest --ci --coverage --watchAll=false",
    "test:integration": "jest --testPathPattern=integration",
    "test:unit": "jest --testPathPattern=unit",
    "test:e2e": "playwright test"
  }
}
```

## Writing Tests {#writing-tests}

### Unit Test Example

```javascript
// src/utils/validation.test.js
import { validateEmail, validatePassword } from './validation.js';

describe('Validation Utils', () => {
  describe('validateEmail', () => {
    it('should validate correct email format', () => {
      expect(validateEmail('user@example.com')).toBe(true);
      expect(validateEmail('test.email+tag@domain.co.uk')).toBe(true);
    });

    it('should reject invalid email format', () => {
      expect(validateEmail('invalid-email')).toBe(false);
      expect(validateEmail('user@')).toBe(false);
      expect(validateEmail('@domain.com')).toBe(false);
    });

    it('should handle edge cases', () => {
      expect(validateEmail('')).toBe(false);
      expect(validateEmail(null)).toBe(false);
      expect(validateEmail(undefined)).toBe(false);
    });
  });

  describe('validatePassword', () => {
    it('should validate strong password', () => {
      const result = validatePassword('StrongPass123!');
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject weak password', () => {
      const result = validatePassword('weak');
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Password must be at least 8 characters');
    });
  });
});
```

### Integration Test Example

```javascript
// tests/integration/envelope-workflow.test.js
import request from 'supertest';
import app from '../../server.js';
import { 
  createTestUser, 
  createTestDocument, 
  generateTestJWT, 
  createAuthHeaders 
} from '../setup.js';

describe('Envelope Workflow Integration', () => {
  let user, document, authToken;

  beforeEach(async () => {
    user = await createTestUser();
    document = await createTestDocument();
    authToken = generateTestJWT(user.id, process.env.JWT_SECRET);
  });

  it('should complete full envelope workflow', async () => {
    // 1. Create envelope
    const envelopeResponse = await request(app)
      .post('/api/envelopes')
      .set(createAuthHeaders(authToken))
      .send({
        title: 'Integration Test Contract',
        documentId: document.id,
        recipients: [{
          email: 'signer@example.com',
          firstName: 'John',
          lastName: 'Doe',
          role: 'SIGNER'
        }]
      })
      .expect(201);

    const envelope = envelopeResponse.body.envelope;

    // 2. Add signature field
    await request(app)
      .post(`/api/envelopes/${envelope.id}/fields`)
      .set(createAuthHeaders(authToken))
      .send({
        type: 'SIGNATURE',
        x: 100,
        y: 200,
        width: 200,
        height: 50,
        page: 1,
        required: true
      })
      .expect(201);

    // 3. Send envelope
    await request(app)
      .post(`/api/envelopes/${envelope.id}/send`)
      .set(createAuthHeaders(authToken))
      .expect(200);

    // 4. Verify envelope status
    const statusResponse = await request(app)
      .get(`/api/envelopes/${envelope.id}`)
      .set(createAuthHeaders(authToken))
      .expect(200);

    expect(statusResponse.body.envelope.status).toBe('SENT');
  });
});
```

### Frontend Component Test Example

```typescript
// src/components/SignatureField.test.tsx
import { render, screen, fireEvent } from '../test-utils';
import { SignatureField } from './SignatureField';

describe('SignatureField', () => {
  const mockProps = {
    field: {
      id: 'field-1',
      type: 'SIGNATURE',
      x: 100,
      y: 200,
      width: 200,
      height: 50,
      required: true
    },
    onSign: jest.fn(),
    disabled: false
  };

  it('should render signature field', () => {
    render(<SignatureField {...mockProps} />);
    
    expect(screen.getByRole('button', { name: /sign here/i })).toBeInTheDocument();
  });

  it('should call onSign when clicked', () => {
    render(<SignatureField {...mockProps} />);
    
    fireEvent.click(screen.getByRole('button', { name: /sign here/i }));
    
    expect(mockProps.onSign).toHaveBeenCalledWith(mockProps.field);
  });

  it('should be disabled when disabled prop is true', () => {
    render(<SignatureField {...mockProps} disabled={true} />);
    
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('should show required indicator', () => {
    render(<SignatureField {...mockProps} />);
    
    expect(screen.getByText('*')).toBeInTheDocument();
  });
});
```

### Mock Examples

```javascript
// Mock AWS S3
jest.mock('../config/aws.js', () => ({
  uploadToS3: jest.fn().mockResolvedValue({
    Location: 'https://test-bucket.s3.amazonaws.com/test-key'
  }),
  deleteFromS3: jest.fn().mockResolvedValue({}),
  generatePresignedUrl: jest.fn().mockReturnValue('https://presigned-url.com')
}));

// Mock Prisma
jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn().mockImplementation(() => ({
    user: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn()
    },
    $connect: jest.fn(),
    $disconnect: jest.fn()
  }))
}));

// Mock Socket.IO
jest.mock('socket.io-client', () => ({
  io: jest.fn(() => ({
    on: jest.fn(),
    emit: jest.fn(),
    disconnect: jest.fn()
  }))
}));
```

## Test Coverage {#test-coverage}

### Coverage Goals

- **Overall Coverage**: > 80%
- **Critical Paths**: > 95% (authentication, signatures, payments)
- **Business Logic**: > 90%
- **Utilities**: > 85%

### Coverage Reports

```bash
# Generate coverage report
npm run test:coverage

# View HTML coverage report
open coverage/lcov-report/index.html

# Coverage thresholds in jest.config.js
coverageThreshold: {
  global: {
    branches: 80,
    functions: 80,
    lines: 80,
    statements: 80
  },
  './src/utils/': {
    branches: 90,
    functions: 90,
    lines: 90,
    statements: 90
  }
}
```

### Excluding Files from Coverage

```javascript
// jest.config.js
collectCoverageFrom: [
  'src/**/*.js',
  '!src/**/*.test.js',
  '!src/config/**',
  '!src/migrations/**',
  '!**/node_modules/**'
]
```

## Integration Testing {#integration-testing}

### Database Integration Tests

```javascript
// tests/integration/database.test.js
import { prisma } from '../setup.js';

describe('Database Integration', () => {
  it('should create user with relationships', async () => {
    const user = await prisma.user.create({
      data: {
        email: 'test@example.com',
        password: 'hashedpassword',
        firstName: 'Test',
        lastName: 'User'
      }
    });

    const envelope = await prisma.envelope.create({
      data: {
        title: 'Test Envelope',
        createdById: user.id,
        status: 'DRAFT'
      }
    });

    expect(envelope.createdById).toBe(user.id);
  });

  it('should enforce foreign key constraints', async () => {
    await expect(
      prisma.envelope.create({
        data: {
          title: 'Test Envelope',
          createdById: 'non-existent-id',
          status: 'DRAFT'
        }
      })
    ).rejects.toThrow();
  });
});
```

### API Integration Tests

```javascript
// tests/integration/api.test.js
describe('API Integration', () => {
  it('should handle concurrent requests', async () => {
    const requests = Array(10).fill().map((_, i) => 
      request(app)
        .post('/api/auth/register')
        .send({
          email: `user${i}@example.com`,
          password: 'Password123!',
          firstName: 'User',
          lastName: `${i}`
        })
    );

    const responses = await Promise.all(requests);
    
    responses.forEach(response => {
      expect(response.status).toBe(201);
    });
  });

  it('should handle rate limiting', async () => {
    const requests = Array(101).fill().map(() => 
      request(app).get('/api/envelopes')
    );

    const responses = await Promise.all(requests);
    const rateLimited = responses.filter(r => r.status === 429);
    
    expect(rateLimited.length).toBeGreaterThan(0);
  });
});
```

## End-to-End Testing {#end-to-end-testing}

### Playwright Setup

```bash
# Install Playwright
npm install --save-dev @playwright/test

# Install browsers
npx playwright install
```

### E2E Test Example

```javascript
// e2e/envelope-signing.spec.js
import { test, expect } from '@playwright/test';

test.describe('Envelope Signing Flow', () => {
  test('should complete document signing', async ({ page }) => {
    // Login
    await page.goto('/login');
    await page.fill('[data-testid=email]', 'user@example.com');
    await page.fill('[data-testid=password]', 'password');
    await page.click('[data-testid=login-button]');

    // Create envelope
    await page.goto('/envelopes/new');
    await page.fill('[data-testid=title]', 'Test Contract');
    await page.setInputFiles('[data-testid=document-upload]', 'test-document.pdf');
    
    // Add recipient
    await page.click('[data-testid=add-recipient]');
    await page.fill('[data-testid=recipient-email]', 'signer@example.com');
    await page.fill('[data-testid=recipient-name]', 'John Doe');
    
    // Send envelope
    await page.click('[data-testid=send-envelope]');
    
    // Verify success
    await expect(page.locator('[data-testid=success-message]')).toBeVisible();
  });

  test('should sign document via public link', async ({ page }) => {
    // Navigate to signing URL
    await page.goto('/sign/test-access-token');
    
    // Add signature
    await page.click('[data-testid=signature-field]');
    await page.fill('[data-testid=signature-input]', 'John Doe');
    await page.click('[data-testid=apply-signature]');
    
    // Complete signing
    await page.click('[data-testid=complete-signing]');
    
    // Verify completion
    await expect(page.locator('[data-testid=signing-complete]')).toBeVisible();
  });
});
```

### Visual Regression Testing

```javascript
// e2e/visual.spec.js
import { test, expect } from '@playwright/test';

test('should match visual snapshots', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page).toHaveScreenshot('dashboard.png');
  
  await page.goto('/envelopes/new');
  await expect(page).toHaveScreenshot('envelope-creation.png');
});
```

## Performance Testing {#performance-testing}

### Load Testing with Artillery

```bash
# Install Artillery
npm install --save-dev artillery
```

Create `load-test.yml`:

```yaml
config:
  target: 'http://localhost:3001'
  phases:
    - duration: 60
      arrivalRate: 10
  defaults:
    headers:
      Content-Type: 'application/json'

scenarios:
  - name: 'Authentication Flow'
    weight: 50
    flow:
      - post:
          url: '/api/auth/login'
          json:
            email: 'test@example.com'
            password: 'password'
      - get:
          url: '/api/auth/me'
          headers:
            Authorization: 'Bearer {{ token }}'

  - name: 'Envelope Operations'
    weight: 30
    flow:
      - get:
          url: '/api/envelopes'
          headers:
            Authorization: 'Bearer {{ token }}'
      - post:
          url: '/api/envelopes'
          headers:
            Authorization: 'Bearer {{ token }}'
          json:
            title: 'Load Test Envelope'
            recipients: [{ email: 'test@example.com', firstName: 'Test', lastName: 'User', role: 'SIGNER' }]

  - name: 'Document Upload'
    weight: 20
    flow:
      - post:
          url: '/api/documents/upload'
          headers:
            Authorization: 'Bearer {{ token }}'
          formData:
            document: '@test-document.pdf'
```

Run load tests:

```bash
npx artillery run load-test.yml
```

### Database Performance Testing

```javascript
// tests/performance/database.test.js
describe('Database Performance', () => {
  it('should handle bulk user creation', async () => {
    const startTime = Date.now();
    
    const users = Array(1000).fill().map((_, i) => ({
      email: `user${i}@example.com`,
      password: 'hashedpassword',
      firstName: 'User',
      lastName: `${i}`
    }));

    await prisma.user.createMany({ data: users });
    
    const endTime = Date.now();
    const duration = endTime - startTime;
    
    expect(duration).toBeLessThan(5000); // Should complete in under 5 seconds
  });

  it('should efficiently query envelopes with pagination', async () => {
    const startTime = Date.now();
    
    const envelopes = await prisma.envelope.findMany({
      take: 50,
      skip: 0,
      include: {
        recipients: true,
        document: true
      }
    });
    
    const endTime = Date.now();
    const duration = endTime - startTime;
    
    expect(duration).toBeLessThan(1000); // Should complete in under 1 second
    expect(envelopes.length).toBeLessThanOrEqual(50);
  });
});
```

## Security Testing {#security-testing}

### Authentication Security Tests

```javascript
// tests/security/auth.test.js
describe('Authentication Security', () => {
  it('should prevent SQL injection in login', async () => {
    const maliciousInput = "'; DROP TABLE users; --";
    
    const response = await request(app)
      .post('/api/auth/login')
      .send({
        email: maliciousInput,
        password: 'password'
      });
    
    expect(response.status).toBe(401);
    
    // Verify users table still exists
    const users = await prisma.user.findMany();
    expect(Array.isArray(users)).toBe(true);
  });

  it('should prevent brute force attacks', async () => {
    const attempts = Array(10).fill().map(() =>
      request(app)
        .post('/api/auth/login')
        .send({
          email: 'test@example.com',
          password: 'wrongpassword'
        })
    );

    const responses = await Promise.all(attempts);
    const rateLimited = responses.filter(r => r.status === 429);
    
    expect(rateLimited.length).toBeGreaterThan(0);
  });

  it('should validate JWT tokens properly', async () => {
    const maliciousToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiJhZG1pbiIsImlhdCI6MTUxNjIzOTAyMn0.invalid';
    
    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${maliciousToken}`)
      .expect(401);
    
    expect(response.body.code).toBe('INVALID_TOKEN');
  });
});
```

### Input Validation Tests

```javascript
// tests/security/validation.test.js
describe('Input Validation Security', () => {
  it('should sanitize XSS attempts', async () => {
    const xssPayload = '<script>alert("xss")</script>';
    
    const user = await createTestUser();
    const token = generateTestJWT(user.id, process.env.JWT_SECRET);
    
    const response = await request(app)
      .post('/api/envelopes')
      .set(createAuthHeaders(token))
      .send({
        title: xssPayload,
        recipients: [{
          email: 'test@example.com',
          firstName: 'Test',
          lastName: 'User',
          role: 'SIGNER'
        }]
      });
    
    expect(response.body.envelope.title).not.toContain('<script>');
  });

  it('should validate file uploads', async () => {
    const user = await createTestUser();
    const token = generateTestJWT(user.id, process.env.JWT_SECRET);
    
    // Try to upload executable file
    const response = await request(app)
      .post('/api/documents/upload')
      .set(createAuthHeaders(token))
      .attach('document', Buffer.from('malicious content'), 'malware.exe')
      .expect(400);
    
    expect(response.body.error).toContain('Invalid file type');
  });
});
```

### Authorization Tests

```javascript
// tests/security/authorization.test.js
describe('Authorization Security', () => {
  it('should prevent unauthorized envelope access', async () => {
    const user1 = await createTestUser();
    const user2 = await createTestUser();
    const document = await createTestDocument();
    
    const envelope = await createTestEnvelope(user1.id, document.id);
    const user2Token = generateTestJWT(user2.id, process.env.JWT_SECRET);
    
    const response = await request(app)
      .get(`/api/envelopes/${envelope.id}`)
      .set(createAuthHeaders(user2Token))
      .expect(403);
    
    expect(response.body.code).toBe('ACCESS_DENIED');
  });

  it('should enforce role-based access control', async () => {
    const regularUser = await createTestUser({ role: 'USER' });
    const token = generateTestJWT(regularUser.id, process.env.JWT_SECRET);
    
    const response = await request(app)
      .get('/api/users')
      .set(createAuthHeaders(token))
      .expect(403);
    
    expect(response.body.code).toBe('INSUFFICIENT_PERMISSIONS');
  });
});
```

### Test Automation

Create `scripts/run-all-tests.sh`:

```bash
#!/bin/bash

echo "🧪 Running comprehensive test suite..."

# Unit tests
echo "📋 Running unit tests..."
npm run test:unit

# Integration tests
echo "🔗 Running integration tests..."
npm run test:integration

# Security tests
echo "🔒 Running security tests..."
npm run test:security

# Performance tests
echo "⚡ Running performance tests..."
npm run test:performance

# E2E tests
echo "🎭 Running E2E tests..."
npm run test:e2e

# Load tests
echo "📈 Running load tests..."
npx artillery run load-test.yml

echo "✅ All tests completed!"
```

### Continuous Integration

Create `.github/workflows/test.yml`:

```yaml
name: Test Suite

on:
  push:
    branches: [ main, develop ]
  pull_request:
    branches: [ main ]

jobs:
  test:
    runs-on: ubuntu-latest
    
    services:
      postgres:
        image: postgres:14
        env:
          POSTGRES_PASSWORD: password
          POSTGRES_DB: test_esign
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    steps:
    - uses: actions/checkout@v3
    
    - name: Setup Node.js
      uses: actions/setup-node@v3
      with:
        node-version: '18'
        cache: 'npm'
    
    - name: Install dependencies
      run: |
        cd backend && npm ci
        cd .. && npm ci
    
    - name: Run backend tests
      run: cd backend && npm run test:ci
      env:
        DATABASE_URL: postgresql://postgres:password@localhost:5432/test_esign
    
    - name: Run frontend tests
      run: npm run test:ci
    
    - name: Upload coverage
      uses: codecov/codecov-action@v3
      with:
        files: ./backend/coverage/lcov.info,./coverage/lcov.info
```

This comprehensive testing guide ensures your e-signature application is thoroughly tested across all layers and scenarios.