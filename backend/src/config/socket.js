import jwt from 'jsonwebtoken';
import { logger } from '../utils/logger.js';
import { getPrismaClient } from './database.js';

let io;

export const initializeSocketIO = (socketIO) => {
  io = socketIO;

  // Authentication middleware for Socket.IO
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.replace('Bearer ', '');
      
      if (!token) {
        return next(new Error('Authentication token required'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const prisma = getPrismaClient();
      
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: { id: true, email: true, firstName: true, lastName: true, role: true }
      });

      if (!user || !user.isActive) {
        return next(new Error('User not found or inactive'));
      }

      socket.userId = user.id;
      socket.user = user;
      next();
    } catch (error) {
      logger.error('Socket authentication error:', error);
      next(new Error('Authentication failed'));
    }
  });

  // Connection handling
  io.on('connection', (socket) => {
    logger.info(`User ${socket.user.email} connected via Socket.IO`);

    // Join user to their personal room
    socket.join(`user:${socket.userId}`);

    // Handle envelope room joining
    socket.on('join-envelope', (envelopeId) => {
      socket.join(`envelope:${envelopeId}`);
      logger.debug(`User ${socket.user.email} joined envelope room: ${envelopeId}`);
    });

    // Handle envelope room leaving
    socket.on('leave-envelope', (envelopeId) => {
      socket.leave(`envelope:${envelopeId}`);
      logger.debug(`User ${socket.user.email} left envelope room: ${envelopeId}`);
    });

    // Handle typing indicators for collaborative editing
    socket.on('typing-start', (data) => {
      socket.to(`envelope:${data.envelopeId}`).emit('user-typing', {
        userId: socket.userId,
        userName: `${socket.user.firstName} ${socket.user.lastName}`,
        fieldId: data.fieldId
      });
    });

    socket.on('typing-stop', (data) => {
      socket.to(`envelope:${data.envelopeId}`).emit('user-stopped-typing', {
        userId: socket.userId,
        fieldId: data.fieldId
      });
    });

    // Handle field updates in real-time
    socket.on('field-update', (data) => {
      socket.to(`envelope:${data.envelopeId}`).emit('field-updated', {
        fieldId: data.fieldId,
        value: data.value,
        updatedBy: socket.userId,
        timestamp: new Date().toISOString()
      });
    });

    // Handle disconnection
    socket.on('disconnect', (reason) => {
      logger.info(`User ${socket.user.email} disconnected: ${reason}`);
    });

    // Handle errors
    socket.on('error', (error) => {
      logger.error(`Socket error for user ${socket.user.email}:`, error);
    });
  });

  logger.info('Socket.IO initialized with authentication');
};

export const getSocketIO = () => {
  if (!io) {
    throw new Error('Socket.IO not initialized. Call initializeSocketIO() first.');
  }
  return io;
};

// Utility functions for emitting events
export const emitToUser = (userId, event, data) => {
  if (io) {
    io.to(`user:${userId}`).emit(event, data);
  }
};

export const emitToEnvelope = (envelopeId, event, data) => {
  if (io) {
    io.to(`envelope:${envelopeId}`).emit(event, data);
  }
};

export const emitToAll = (event, data) => {
  if (io) {
    io.emit(event, data);
  }
};

// Broadcast envelope status updates
export const broadcastEnvelopeUpdate = (envelopeId, update) => {
  emitToEnvelope(envelopeId, 'envelope-updated', {
    envelopeId,
    ...update,
    timestamp: new Date().toISOString()
  });
};

// Broadcast signature events
export const broadcastSignatureEvent = (envelopeId, event, data) => {
  emitToEnvelope(envelopeId, 'signature-event', {
    event,
    envelopeId,
    ...data,
    timestamp: new Date().toISOString()
  });
};

// Broadcast recipient status updates
export const broadcastRecipientUpdate = (envelopeId, recipientId, status) => {
  emitToEnvelope(envelopeId, 'recipient-updated', {
    envelopeId,
    recipientId,
    status,
    timestamp: new Date().toISOString()
  });
};

export { io };