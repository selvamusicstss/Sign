import request from 'supertest';
import app from '../server.js';
import { 
  prisma, 
  createTestUser, 
  createTestDocument, 
  createTestEnvelope, 
  createTestRecipient,
  generateTestJWT, 
  createAuthHeaders 
} from './setup.js';

describe('Envelopes API', () => {
  let testUser, testDocument, authToken;

  beforeEach(async () => {
    testUser = await createTestUser();
    testDocument = await createTestDocument();
    authToken = generateTestJWT(testUser.id, process.env.JWT_SECRET);
  });

  describe('POST /api/envelopes', () => {
    it('should create envelope successfully', async () => {
      const envelopeData = {
        title: 'Test Contract',
        description: 'Test contract description',
        documentId: testDocument.id,
        recipients: [
          {
            email: 'signer@example.com',
            firstName: 'John',
            lastName: 'Doe',
            role: 'SIGNER'
          }
        ],
        signingOrder: 'PARALLEL'
      };

      const response = await request(app)
        .post('/api/envelopes')
        .set(createAuthHeaders(authToken))
        .send(envelopeData)
        .expect(201);

      expect(response.body).toHaveProperty('message', 'Envelope created successfully');
      expect(response.body).toHaveProperty('envelope');
      expect(response.body.envelope.title).toBe(envelopeData.title);
      expect(response.body.envelope.status).toBe('DRAFT');
      expect(response.body.envelope.recipients).toHaveLength(1);
    });

    it('should require authentication', async () => {
      const envelopeData = {
        title: 'Test Contract',
        documentId: testDocument.id,
        recipients: [
          {
            email: 'signer@example.com',
            firstName: 'John',
            lastName: 'Doe',
            role: 'SIGNER'
          }
        ]
      };

      const response = await request(app)
        .post('/api/envelopes')
        .send(envelopeData)
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Access token required');
    });

    it('should validate required fields', async () => {
      const envelopeData = {
        // Missing title and recipients
        documentId: testDocument.id
      };

      const response = await request(app)
        .post('/api/envelopes')
        .set(createAuthHeaders(authToken))
        .send(envelopeData)
        .expect(400);

      expect(response.body).toHaveProperty('error', 'Validation failed');
    });

    it('should validate document exists', async () => {
      const envelopeData = {
        title: 'Test Contract',
        documentId: 'non-existent-id',
        recipients: [
          {
            email: 'signer@example.com',
            firstName: 'John',
            lastName: 'Doe',
            role: 'SIGNER'
          }
        ]
      };

      const response = await request(app)
        .post('/api/envelopes')
        .set(createAuthHeaders(authToken))
        .send(envelopeData)
        .expect(404);

      expect(response.body).toHaveProperty('error', 'Document not found');
    });
  });

  describe('GET /api/envelopes', () => {
    let testEnvelope;

    beforeEach(async () => {
      testEnvelope = await createTestEnvelope(testUser.id, testDocument.id);
    });

    it('should get user envelopes', async () => {
      const response = await request(app)
        .get('/api/envelopes')
        .set(createAuthHeaders(authToken))
        .expect(200);

      expect(response.body).toHaveProperty('envelopes');
      expect(response.body).toHaveProperty('pagination');
      expect(response.body.envelopes).toHaveLength(1);
      expect(response.body.envelopes[0].id).toBe(testEnvelope.id);
    });

    it('should support pagination', async () => {
      // Create additional envelopes
      await createTestEnvelope(testUser.id, testDocument.id);
      await createTestEnvelope(testUser.id, testDocument.id);

      const response = await request(app)
        .get('/api/envelopes?page=1&limit=2')
        .set(createAuthHeaders(authToken))
        .expect(200);

      expect(response.body.envelopes).toHaveLength(2);
      expect(response.body.pagination.page).toBe(1);
      expect(response.body.pagination.limit).toBe(2);
      expect(response.body.pagination.total).toBe(3);
    });

    it('should filter by status', async () => {
      await prisma.envelope.update({
        where: { id: testEnvelope.id },
        data: { status: 'SENT' }
      });

      const response = await request(app)
        .get('/api/envelopes?status=SENT')
        .set(createAuthHeaders(authToken))
        .expect(200);

      expect(response.body.envelopes).toHaveLength(1);
      expect(response.body.envelopes[0].status).toBe('SENT');
    });

    it('should require authentication', async () => {
      const response = await request(app)
        .get('/api/envelopes')
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Access token required');
    });
  });

  describe('GET /api/envelopes/:id', () => {
    let testEnvelope, testRecipient;

    beforeEach(async () => {
      testEnvelope = await createTestEnvelope(testUser.id, testDocument.id);
      testRecipient = await createTestRecipient(testEnvelope.id);
    });

    it('should get envelope by id', async () => {
      const response = await request(app)
        .get(`/api/envelopes/${testEnvelope.id}`)
        .set(createAuthHeaders(authToken))
        .expect(200);

      expect(response.body).toHaveProperty('envelope');
      expect(response.body.envelope.id).toBe(testEnvelope.id);
      expect(response.body.envelope.title).toBe(testEnvelope.title);
      expect(response.body.envelope.recipients).toHaveLength(1);
    });

    it('should return 404 for non-existent envelope', async () => {
      const response = await request(app)
        .get('/api/envelopes/non-existent-id')
        .set(createAuthHeaders(authToken))
        .expect(404);

      expect(response.body).toHaveProperty('error', 'Envelope not found');
    });

    it('should deny access to unauthorized envelope', async () => {
      const otherUser = await createTestUser();
      const otherEnvelope = await createTestEnvelope(otherUser.id, testDocument.id);

      const response = await request(app)
        .get(`/api/envelopes/${otherEnvelope.id}`)
        .set(createAuthHeaders(authToken))
        .expect(403);

      expect(response.body).toHaveProperty('error', 'Access denied to this envelope');
    });

    it('should allow recipient access', async () => {
      const recipientUser = await createTestUser({ email: testRecipient.email });
      const recipientToken = generateTestJWT(recipientUser.id, process.env.JWT_SECRET);

      const response = await request(app)
        .get(`/api/envelopes/${testEnvelope.id}`)
        .set(createAuthHeaders(recipientToken))
        .expect(200);

      expect(response.body.envelope.id).toBe(testEnvelope.id);
    });
  });

  describe('PUT /api/envelopes/:id', () => {
    let testEnvelope;

    beforeEach(async () => {
      testEnvelope = await createTestEnvelope(testUser.id, testDocument.id);
    });

    it('should update envelope successfully', async () => {
      const updateData = {
        title: 'Updated Contract Title',
        description: 'Updated description'
      };

      const response = await request(app)
        .put(`/api/envelopes/${testEnvelope.id}`)
        .set(createAuthHeaders(authToken))
        .send(updateData)
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Envelope updated successfully');
      expect(response.body.envelope.title).toBe(updateData.title);
      expect(response.body.envelope.description).toBe(updateData.description);
    });

    it('should allow status transitions', async () => {
      const updateData = {
        status: 'SENT'
      };

      const response = await request(app)
        .put(`/api/envelopes/${testEnvelope.id}`)
        .set(createAuthHeaders(authToken))
        .send(updateData)
        .expect(200);

      expect(response.body.envelope.status).toBe('SENT');
    });

    it('should validate status transitions', async () => {
      // Update to completed first
      await prisma.envelope.update({
        where: { id: testEnvelope.id },
        data: { status: 'COMPLETED' }
      });

      const updateData = {
        status: 'DRAFT'
      };

      const response = await request(app)
        .put(`/api/envelopes/${testEnvelope.id}`)
        .set(createAuthHeaders(authToken))
        .send(updateData)
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Cannot change status');
    });

    it('should require void reason when voiding', async () => {
      const updateData = {
        status: 'VOIDED'
      };

      const response = await request(app)
        .put(`/api/envelopes/${testEnvelope.id}`)
        .set(createAuthHeaders(authToken))
        .send(updateData)
        .expect(400);

      expect(response.body).toHaveProperty('error', 'Void reason is required when voiding envelope');
    });

    it('should deny access to non-creator', async () => {
      const otherUser = await createTestUser();
      const otherToken = generateTestJWT(otherUser.id, process.env.JWT_SECRET);

      const updateData = {
        title: 'Unauthorized Update'
      };

      const response = await request(app)
        .put(`/api/envelopes/${testEnvelope.id}`)
        .set(createAuthHeaders(otherToken))
        .send(updateData)
        .expect(403);

      expect(response.body).toHaveProperty('error', 'Only envelope creator can update it');
    });
  });

  describe('POST /api/envelopes/:id/send', () => {
    let testEnvelope, testRecipient;

    beforeEach(async () => {
      testEnvelope = await createTestEnvelope(testUser.id, testDocument.id);
      testRecipient = await createTestRecipient(testEnvelope.id);
    });

    it('should send envelope successfully', async () => {
      const response = await request(app)
        .post(`/api/envelopes/${testEnvelope.id}/send`)
        .set(createAuthHeaders(authToken))
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Envelope sent successfully');
      expect(response.body).toHaveProperty('emailResults');

      // Verify envelope status is updated
      const updatedEnvelope = await prisma.envelope.findUnique({
        where: { id: testEnvelope.id }
      });
      expect(updatedEnvelope.status).toBe('SENT');
    });

    it('should not send non-draft envelope', async () => {
      await prisma.envelope.update({
        where: { id: testEnvelope.id },
        data: { status: 'SENT' }
      });

      const response = await request(app)
        .post(`/api/envelopes/${testEnvelope.id}/send`)
        .set(createAuthHeaders(authToken))
        .expect(400);

      expect(response.body).toHaveProperty('error', 'Only draft envelopes can be sent');
    });

    it('should require recipients', async () => {
      // Remove recipients
      await prisma.recipient.deleteMany({
        where: { envelopeId: testEnvelope.id }
      });

      const response = await request(app)
        .post(`/api/envelopes/${testEnvelope.id}/send`)
        .set(createAuthHeaders(authToken))
        .expect(400);

      expect(response.body).toHaveProperty('error', 'Envelope must have at least one recipient');
    });

    it('should deny access to non-creator', async () => {
      const otherUser = await createTestUser();
      const otherToken = generateTestJWT(otherUser.id, process.env.JWT_SECRET);

      const response = await request(app)
        .post(`/api/envelopes/${testEnvelope.id}/send`)
        .set(createAuthHeaders(otherToken))
        .expect(403);

      expect(response.body).toHaveProperty('error', 'Only envelope creator can send it');
    });
  });

  describe('POST /api/envelopes/:id/fields', () => {
    let testEnvelope, testRecipient;

    beforeEach(async () => {
      testEnvelope = await createTestEnvelope(testUser.id, testDocument.id);
      testRecipient = await createTestRecipient(testEnvelope.id);
    });

    it('should add field successfully', async () => {
      const fieldData = {
        type: 'SIGNATURE',
        label: 'Signature Field',
        x: 100,
        y: 200,
        width: 200,
        height: 50,
        page: 1,
        required: true,
        recipientId: testRecipient.id
      };

      const response = await request(app)
        .post(`/api/envelopes/${testEnvelope.id}/fields`)
        .set(createAuthHeaders(authToken))
        .send(fieldData)
        .expect(201);

      expect(response.body).toHaveProperty('message', 'Field added successfully');
      expect(response.body).toHaveProperty('field');
      expect(response.body.field.type).toBe(fieldData.type);
      expect(response.body.field.x).toBe(fieldData.x);
    });

    it('should validate field coordinates', async () => {
      const fieldData = {
        type: 'SIGNATURE',
        x: -10, // Invalid coordinate
        y: 200,
        width: 200,
        height: 50,
        page: 1
      };

      const response = await request(app)
        .post(`/api/envelopes/${testEnvelope.id}/fields`)
        .set(createAuthHeaders(authToken))
        .send(fieldData)
        .expect(400);

      expect(response.body).toHaveProperty('error', 'Validation failed');
    });

    it('should validate recipient exists', async () => {
      const fieldData = {
        type: 'SIGNATURE',
        x: 100,
        y: 200,
        width: 200,
        height: 50,
        page: 1,
        recipientId: 'non-existent-id'
      };

      const response = await request(app)
        .post(`/api/envelopes/${testEnvelope.id}/fields`)
        .set(createAuthHeaders(authToken))
        .send(fieldData)
        .expect(404);

      expect(response.body).toHaveProperty('error', 'Recipient not found');
    });

    it('should not add fields to non-editable envelope', async () => {
      await prisma.envelope.update({
        where: { id: testEnvelope.id },
        data: { status: 'COMPLETED' }
      });

      const fieldData = {
        type: 'SIGNATURE',
        x: 100,
        y: 200,
        width: 200,
        height: 50,
        page: 1
      };

      const response = await request(app)
        .post(`/api/envelopes/${testEnvelope.id}/fields`)
        .set(createAuthHeaders(authToken))
        .send(fieldData)
        .expect(400);

      expect(response.body).toHaveProperty('error', 'Cannot add fields to envelope in current status');
    });
  });

  describe('DELETE /api/envelopes/:id', () => {
    let testEnvelope;

    beforeEach(async () => {
      testEnvelope = await createTestEnvelope(testUser.id, testDocument.id);
    });

    it('should delete draft envelope successfully', async () => {
      const response = await request(app)
        .delete(`/api/envelopes/${testEnvelope.id}`)
        .set(createAuthHeaders(authToken))
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Envelope deleted successfully');

      // Verify envelope is deleted
      const deletedEnvelope = await prisma.envelope.findUnique({
        where: { id: testEnvelope.id }
      });
      expect(deletedEnvelope).toBeNull();
    });

    it('should not delete completed envelope', async () => {
      await prisma.envelope.update({
        where: { id: testEnvelope.id },
        data: { status: 'COMPLETED' }
      });

      const response = await request(app)
        .delete(`/api/envelopes/${testEnvelope.id}`)
        .set(createAuthHeaders(authToken))
        .expect(400);

      expect(response.body).toHaveProperty('error', 'Cannot delete completed or in-progress envelopes');
    });

    it('should deny access to non-creator', async () => {
      const otherUser = await createTestUser();
      const otherToken = generateTestJWT(otherUser.id, process.env.JWT_SECRET);

      const response = await request(app)
        .delete(`/api/envelopes/${testEnvelope.id}`)
        .set(createAuthHeaders(otherToken))
        .expect(403);

      expect(response.body).toHaveProperty('error', 'Only envelope creator can delete it');
    });
  });
});