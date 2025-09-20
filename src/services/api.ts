import axios, { AxiosInstance, AxiosResponse } from 'axios';

// API Configuration
const API_BASE_URL = process.env.VITE_API_BASE_URL || 'http://localhost:3001/api';

// Create axios instance with default configuration
const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('authToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response: AxiosResponse) => {
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      // Handle unauthorized access
      localStorage.removeItem('authToken');
      localStorage.removeItem('user');
      window.location.href = '/auth/login';
    }
    return Promise.reject(error);
  }
);

// Types
export interface User {
  id: string;
  name: string;
  email: string;
  company?: string;
  role: string;
  avatar?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Document {
  id: string;
  name: string;
  originalName: string;
  size: number;
  mimeType: string;
  url: string;
  thumbnailUrl?: string;
  pages: number;
  uploadedBy: string;
  uploadedAt: string;
  status: 'processing' | 'ready' | 'error';
}

export interface Recipient {
  id: string;
  name: string;
  email: string;
  role: 'signer' | 'viewer' | 'approver';
  status: 'pending' | 'sent' | 'viewed' | 'signed' | 'declined';
  signedAt?: string;
  viewedAt?: string;
  order: number;
}

export interface SignatureField {
  id: string;
  type: 'signature' | 'text' | 'date' | 'checkbox' | 'initial';
  x: number;
  y: number;
  width: number;
  height: number;
  page: number;
  required: boolean;
  recipientId: string;
  value?: string;
  signed?: boolean;
  placeholder?: string;
}

export interface Envelope {
  id: string;
  title: string;
  message?: string;
  status: 'draft' | 'sent' | 'in_progress' | 'completed' | 'declined' | 'expired';
  documents: Document[];
  recipients: Recipient[];
  fields: SignatureField[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  expiresAt?: string;
  reminderSettings?: {
    enabled: boolean;
    frequency: number; // days
    lastSent?: string;
  };
}

export interface Template {
  id: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  documents: Document[];
  fields: SignatureField[];
  recipients: Omit<Recipient, 'id' | 'status' | 'signedAt' | 'viewedAt'>[];
  usageCount: number;
  isPublic: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  envelopeId: string;
  action: string;
  description: string;
  userId?: string;
  userEmail?: string;
  ipAddress: string;
  userAgent: string;
  timestamp: string;
  metadata?: Record<string, any>;
}

export interface DashboardStats {
  totalEnvelopes: number;
  completedEnvelopes: number;
  pendingEnvelopes: number;
  draftEnvelopes: number;
  completionRate: number;
  averageSigningTime: number; // in hours
  totalSignatures: number;
  activeUsers: number;
  monthlyStats: {
    month: string;
    envelopes: number;
    completed: number;
    pending: number;
  }[];
}

// Authentication API
export const authAPI = {
  login: async (email: string, password: string): Promise<{ user: User; token: string }> => {
    const response = await api.post('/auth/login', { email, password });
    return response.data;
  },

  register: async (userData: {
    name: string;
    email: string;
    password: string;
    company?: string;
  }): Promise<{ user: User; token: string }> => {
    const response = await api.post('/auth/register', userData);
    return response.data;
  },

  forgotPassword: async (email: string): Promise<{ message: string }> => {
    const response = await api.post('/auth/forgot-password', { email });
    return response.data;
  },

  resetPassword: async (token: string, password: string): Promise<{ message: string }> => {
    const response = await api.post('/auth/reset-password', { token, password });
    return response.data;
  },

  verifyToken: async (): Promise<{ user: User }> => {
    const response = await api.get('/auth/verify');
    return response.data;
  },

  logout: async (): Promise<void> => {
    await api.post('/auth/logout');
    localStorage.removeItem('authToken');
    localStorage.removeItem('user');
  },
};

// Documents API
export const documentsAPI = {
  upload: async (file: File, onProgress?: (progress: number) => void): Promise<Document> => {
    const formData = new FormData();
    formData.append('document', file);

    const response = await api.post('/documents/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress: (progressEvent) => {
        if (onProgress && progressEvent.total) {
          const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          onProgress(progress);
        }
      },
    });

    return response.data;
  },

  getAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }): Promise<{ documents: Document[]; total: number; page: number; totalPages: number }> => {
    const response = await api.get('/documents', { params });
    return response.data;
  },

  getById: async (id: string): Promise<Document> => {
    const response = await api.get(`/documents/${id}`);
    return response.data;
  },

  delete: async (id: string): Promise<void> => {
    await api.delete(`/documents/${id}`);
  },

  getPreviewUrl: async (id: string): Promise<{ url: string }> => {
    const response = await api.get(`/documents/${id}/preview`);
    return response.data;
  },
};

// Envelopes API
export const envelopesAPI = {
  create: async (envelopeData: {
    title: string;
    message?: string;
    documents: string[]; // document IDs
    recipients: Omit<Recipient, 'id' | 'status' | 'signedAt' | 'viewedAt'>[];
    fields: Omit<SignatureField, 'id' | 'signed'>[];
    expiresAt?: string;
  }): Promise<Envelope> => {
    const response = await api.post('/envelopes', envelopeData);
    return response.data;
  },

  getAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }): Promise<{ envelopes: Envelope[]; total: number; page: number; totalPages: number }> => {
    const response = await api.get('/envelopes', { params });
    return response.data;
  },

  getById: async (id: string): Promise<Envelope> => {
    const response = await api.get(`/envelopes/${id}`);
    return response.data;
  },

  update: async (id: string, updates: Partial<Envelope>): Promise<Envelope> => {
    const response = await api.put(`/envelopes/${id}`, updates);
    return response.data;
  },

  delete: async (id: string): Promise<void> => {
    await api.delete(`/envelopes/${id}`);
  },

  send: async (id: string): Promise<Envelope> => {
    const response = await api.post(`/envelopes/${id}/send`);
    return response.data;
  },

  sign: async (id: string, recipientId: string, signatures: {
    fieldId: string;
    value: string;
  }[]): Promise<Envelope> => {
    const response = await api.post(`/envelopes/${id}/sign`, {
      recipientId,
      signatures,
    });
    return response.data;
  },

  decline: async (id: string, recipientId: string, reason: string): Promise<Envelope> => {
    const response = await api.post(`/envelopes/${id}/decline`, {
      recipientId,
      reason,
    });
    return response.data;
  },

  getAuditTrail: async (id: string): Promise<AuditLog[]> => {
    const response = await api.get(`/envelopes/${id}/audit`);
    return response.data;
  },

  downloadCompleted: async (id: string): Promise<Blob> => {
    const response = await api.get(`/envelopes/${id}/download`, {
      responseType: 'blob',
    });
    return response.data;
  },
};

// Templates API
export const templatesAPI = {
  create: async (templateData: Omit<Template, 'id' | 'usageCount' | 'createdBy' | 'createdAt' | 'updatedAt'>): Promise<Template> => {
    const response = await api.post('/templates', templateData);
    return response.data;
  },

  getAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    category?: string;
    isPublic?: boolean;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }): Promise<{ templates: Template[]; total: number; page: number; totalPages: number }> => {
    const response = await api.get('/templates', { params });
    return response.data;
  },

  getById: async (id: string): Promise<Template> => {
    const response = await api.get(`/templates/${id}`);
    return response.data;
  },

  update: async (id: string, updates: Partial<Template>): Promise<Template> => {
    const response = await api.put(`/templates/${id}`, updates);
    return response.data;
  },

  delete: async (id: string): Promise<void> => {
    await api.delete(`/templates/${id}`);
  },

  use: async (id: string, envelopeData: {
    title: string;
    message?: string;
    recipients: Omit<Recipient, 'id' | 'status' | 'signedAt' | 'viewedAt'>[];
  }): Promise<Envelope> => {
    const response = await api.post(`/templates/${id}/use`, envelopeData);
    return response.data;
  },
};

// Users API
export const usersAPI = {
  getProfile: async (): Promise<User> => {
    const response = await api.get('/users/profile');
    return response.data;
  },

  updateProfile: async (updates: Partial<User>): Promise<User> => {
    const response = await api.put('/users/profile', updates);
    return response.data;
  },

  uploadAvatar: async (file: File): Promise<{ avatarUrl: string }> => {
    const formData = new FormData();
    formData.append('avatar', file);

    const response = await api.post('/users/avatar', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    return response.data;
  },

  getAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    role?: string;
  }): Promise<{ users: User[]; total: number; page: number; totalPages: number }> => {
    const response = await api.get('/users', { params });
    return response.data;
  },
};

// Analytics API
export const analyticsAPI = {
  getDashboardStats: async (dateRange?: {
    startDate: string;
    endDate: string;
  }): Promise<DashboardStats> => {
    const response = await api.get('/analytics/dashboard', {
      params: dateRange,
    });
    return response.data;
  },

  getEnvelopeStats: async (params?: {
    startDate?: string;
    endDate?: string;
    groupBy?: 'day' | 'week' | 'month';
  }): Promise<{
    stats: {
      date: string;
      total: number;
      completed: number;
      pending: number;
      declined: number;
    }[];
  }> => {
    const response = await api.get('/analytics/envelopes', { params });
    return response.data;
  },

  getUserActivity: async (params?: {
    startDate?: string;
    endDate?: string;
    limit?: number;
  }): Promise<{
    activities: {
      userId: string;
      userName: string;
      userEmail: string;
      envelopesCreated: number;
      envelopesSigned: number;
      templatesCreated: number;
      lastActivity: string;
    }[];
  }> => {
    const response = await api.get('/analytics/users', { params });
    return response.data;
  },

  exportReport: async (params: {
    type: 'envelopes' | 'users' | 'audit';
    format: 'csv' | 'pdf';
    startDate?: string;
    endDate?: string;
    filters?: Record<string, any>;
  }): Promise<Blob> => {
    const response = await api.post('/analytics/export', params, {
      responseType: 'blob',
    });
    return response.data;
  },
};

// Signing API (for public signing links)
export const signingAPI = {
  getEnvelopeByToken: async (token: string): Promise<{
    envelope: Envelope;
    recipient: Recipient;
  }> => {
    const response = await api.get(`/signing/${token}`);
    return response.data;
  },

  signWithToken: async (token: string, signatures: {
    fieldId: string;
    value: string;
  }[]): Promise<{ success: boolean; message: string }> => {
    const response = await api.post(`/signing/${token}/sign`, { signatures });
    return response.data;
  },

  declineWithToken: async (token: string, reason: string): Promise<{ success: boolean; message: string }> => {
    const response = await api.post(`/signing/${token}/decline`, { reason });
    return response.data;
  },
};

// Notifications API
export const notificationsAPI = {
  getAll: async (params?: {
    page?: number;
    limit?: number;
    unreadOnly?: boolean;
  }): Promise<{
    notifications: {
      id: string;
      type: string;
      title: string;
      message: string;
      read: boolean;
      createdAt: string;
      data?: Record<string, any>;
    }[];
    total: number;
    unreadCount: number;
  }> => {
    const response = await api.get('/notifications', { params });
    return response.data;
  },

  markAsRead: async (id: string): Promise<void> => {
    await api.put(`/notifications/${id}/read`);
  },

  markAllAsRead: async (): Promise<void> => {
    await api.put('/notifications/read-all');
  },

  delete: async (id: string): Promise<void> => {
    await api.delete(`/notifications/${id}`);
  },
};

// WebSocket connection for real-time updates
export const createWebSocketConnection = (token: string) => {
  const wsUrl = process.env.VITE_WS_URL || 'ws://localhost:3001';
  const ws = new WebSocket(`${wsUrl}?token=${token}`);

  return {
    ws,
    subscribe: (eventType: string, callback: (data: any) => void) => {
      ws.addEventListener('message', (event) => {
        const data = JSON.parse(event.data);
        if (data.type === eventType) {
          callback(data.payload);
        }
      });
    },
    unsubscribe: () => {
      ws.close();
    },
  };
};

export default api;