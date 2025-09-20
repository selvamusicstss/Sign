import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './useAuth';
import { toast } from 'sonner';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3001';

interface SocketContextType {
  socket: Socket | null;
  connected: boolean;
  joinEnvelope: (envelopeId: string) => void;
  leaveEnvelope: (envelopeId: string) => void;
  emitTypingStart: (envelopeId: string, fieldId: string) => void;
  emitTypingStop: (envelopeId: string, fieldId: string) => void;
  emitFieldUpdate: (envelopeId: string, fieldId: string, value: string) => void;
}

export const useSocket = (): SocketContextType => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const { user, isAuthenticated } = useAuth();
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (isAuthenticated && user) {
      const token = localStorage.getItem('accessToken');
      
      if (token) {
        // Create socket connection
        const newSocket = io(SOCKET_URL, {
          auth: {
            token,
          },
          transports: ['websocket', 'polling'],
        });

        // Connection event handlers
        newSocket.on('connect', () => {
          console.log('Socket connected');
          setConnected(true);
          toast.success('Real-time connection established');
        });

        newSocket.on('disconnect', (reason) => {
          console.log('Socket disconnected:', reason);
          setConnected(false);
          if (reason === 'io server disconnect') {
            // Server disconnected, try to reconnect
            newSocket.connect();
          }
        });

        newSocket.on('connect_error', (error) => {
          console.error('Socket connection error:', error);
          setConnected(false);
          toast.error('Failed to establish real-time connection');
        });

        // Envelope event handlers
        newSocket.on('envelope-updated', (data) => {
          console.log('Envelope updated:', data);
          toast.info(`Envelope "${data.envelopeId}" has been updated`);
          // You can dispatch custom events here for components to listen to
          window.dispatchEvent(new CustomEvent('envelope-updated', { detail: data }));
        });

        newSocket.on('signature-event', (data) => {
          console.log('Signature event:', data);
          const message = data.event === 'signature_applied' 
            ? `${data.recipientName} has signed the document`
            : `Signature event: ${data.event}`;
          toast.success(message);
          window.dispatchEvent(new CustomEvent('signature-event', { detail: data }));
        });

        newSocket.on('recipient-updated', (data) => {
          console.log('Recipient updated:', data);
          window.dispatchEvent(new CustomEvent('recipient-updated', { detail: data }));
        });

        // Typing indicators
        newSocket.on('user-typing', (data) => {
          console.log('User typing:', data);
          window.dispatchEvent(new CustomEvent('user-typing', { detail: data }));
        });

        newSocket.on('user-stopped-typing', (data) => {
          console.log('User stopped typing:', data);
          window.dispatchEvent(new CustomEvent('user-stopped-typing', { detail: data }));
        });

        // Field updates
        newSocket.on('field-updated', (data) => {
          console.log('Field updated:', data);
          window.dispatchEvent(new CustomEvent('field-updated', { detail: data }));
        });

        socketRef.current = newSocket;
        setSocket(newSocket);
      }
    }

    // Cleanup on unmount or when user changes
    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        setSocket(null);
        setConnected(false);
      }
    };
  }, [isAuthenticated, user]);

  // Join envelope room
  const joinEnvelope = (envelopeId: string) => {
    if (socket && connected) {
      socket.emit('join-envelope', envelopeId);
      console.log(`Joined envelope room: ${envelopeId}`);
    }
  };

  // Leave envelope room
  const leaveEnvelope = (envelopeId: string) => {
    if (socket && connected) {
      socket.emit('leave-envelope', envelopeId);
      console.log(`Left envelope room: ${envelopeId}`);
    }
  };

  // Emit typing start
  const emitTypingStart = (envelopeId: string, fieldId: string) => {
    if (socket && connected) {
      socket.emit('typing-start', { envelopeId, fieldId });
    }
  };

  // Emit typing stop
  const emitTypingStop = (envelopeId: string, fieldId: string) => {
    if (socket && connected) {
      socket.emit('typing-stop', { envelopeId, fieldId });
    }
  };

  // Emit field update
  const emitFieldUpdate = (envelopeId: string, fieldId: string, value: string) => {
    if (socket && connected) {
      socket.emit('field-update', { envelopeId, fieldId, value });
    }
  };

  return {
    socket,
    connected,
    joinEnvelope,
    leaveEnvelope,
    emitTypingStart,
    emitTypingStop,
    emitFieldUpdate,
  };
};

// Hook for listening to specific socket events
export const useSocketEvent = (
  eventName: string,
  handler: (data: any) => void,
  dependencies: any[] = []
) => {
  const { socket } = useSocket();

  useEffect(() => {
    if (socket) {
      socket.on(eventName, handler);
      return () => {
        socket.off(eventName, handler);
      };
    }
  }, [socket, eventName, handler, ...dependencies]);
};

// Hook for envelope real-time updates
export const useEnvelopeUpdates = (envelopeId: string | null) => {
  const { joinEnvelope, leaveEnvelope } = useSocket();
  const [envelopeData, setEnvelopeData] = useState<any>(null);
  const [signatures, setSignatures] = useState<any[]>([]);
  const [recipients, setRecipients] = useState<any[]>([]);

  useEffect(() => {
    if (envelopeId) {
      joinEnvelope(envelopeId);

      // Listen for envelope updates
      const handleEnvelopeUpdate = (event: CustomEvent) => {
        if (event.detail.envelopeId === envelopeId) {
          setEnvelopeData((prev: any) => ({
            ...prev,
            ...event.detail,
          }));
        }
      };

      const handleSignatureEvent = (event: CustomEvent) => {
        if (event.detail.envelopeId === envelopeId) {
          setSignatures((prev) => [...prev, event.detail]);
        }
      };

      const handleRecipientUpdate = (event: CustomEvent) => {
        if (event.detail.envelopeId === envelopeId) {
          setRecipients((prev) =>
            prev.map((recipient) =>
              recipient.id === event.detail.recipientId
                ? { ...recipient, status: event.detail.status }
                : recipient
            )
          );
        }
      };

      window.addEventListener('envelope-updated', handleEnvelopeUpdate as EventListener);
      window.addEventListener('signature-event', handleSignatureEvent as EventListener);
      window.addEventListener('recipient-updated', handleRecipientUpdate as EventListener);

      return () => {
        leaveEnvelope(envelopeId);
        window.removeEventListener('envelope-updated', handleEnvelopeUpdate as EventListener);
        window.removeEventListener('signature-event', handleSignatureEvent as EventListener);
        window.removeEventListener('recipient-updated', handleRecipientUpdate as EventListener);
      };
    }
  }, [envelopeId, joinEnvelope, leaveEnvelope]);

  return {
    envelopeData,
    signatures,
    recipients,
    setEnvelopeData,
    setSignatures,
    setRecipients,
  };
};

// Hook for typing indicators
export const useTypingIndicators = (envelopeId: string | null) => {
  const [typingUsers, setTypingUsers] = useState<Record<string, any>>({});
  const { emitTypingStart, emitTypingStop } = useSocket();

  useEffect(() => {
    if (envelopeId) {
      const handleUserTyping = (event: CustomEvent) => {
        const { userId, userName, fieldId } = event.detail;
        setTypingUsers((prev) => ({
          ...prev,
          [fieldId]: { userId, userName },
        }));
      };

      const handleUserStoppedTyping = (event: CustomEvent) => {
        const { fieldId } = event.detail;
        setTypingUsers((prev) => {
          const updated = { ...prev };
          delete updated[fieldId];
          return updated;
        });
      };

      window.addEventListener('user-typing', handleUserTyping as EventListener);
      window.addEventListener('user-stopped-typing', handleUserStoppedTyping as EventListener);

      return () => {
        window.removeEventListener('user-typing', handleUserTyping as EventListener);
        window.removeEventListener('user-stopped-typing', handleUserStoppedTyping as EventListener);
      };
    }
  }, [envelopeId]);

  const startTyping = (fieldId: string) => {
    if (envelopeId) {
      emitTypingStart(envelopeId, fieldId);
    }
  };

  const stopTyping = (fieldId: string) => {
    if (envelopeId) {
      emitTypingStop(envelopeId, fieldId);
    }
  };

  return {
    typingUsers,
    startTyping,
    stopTyping,
  };
};