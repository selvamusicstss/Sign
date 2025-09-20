import { useState, useCallback } from 'react';
import { toast } from 'sonner';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

interface ApiResponse<T = any> {
  data?: T;
  error?: string;
  code?: string;
}

interface ApiHookReturn<T = any> {
  data: T | null;
  loading: boolean;
  error: string | null;
  execute: (...args: any[]) => Promise<T | null>;
  reset: () => void;
}

// Get auth token from localStorage
const getAuthToken = (): string | null => {
  return localStorage.getItem('accessToken');
};

// Set auth token in localStorage
export const setAuthToken = (token: string): void => {
  localStorage.setItem('accessToken', token);
};

// Remove auth token from localStorage
export const removeAuthToken = (): void => {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
};

// API request helper
const apiRequest = async <T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> => {
  const token = getAuthToken();
  const url = `${API_BASE_URL}${endpoint}`;

  const config: RequestInit = {
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options.headers,
    },
    ...options,
  };

  try {
    const response = await fetch(url, config);
    const data = await response.json();

    if (!response.ok) {
      // Handle token expiration
      if (response.status === 401 && data.code === 'TOKEN_EXPIRED') {
        await refreshToken();
        // Retry the request with new token
        const newToken = getAuthToken();
        if (newToken) {
          config.headers = {
            ...config.headers,
            Authorization: `Bearer ${newToken}`,
          };
          const retryResponse = await fetch(url, config);
          const retryData = await retryResponse.json();
          
          if (!retryResponse.ok) {
            throw new Error(retryData.error || 'Request failed');
          }
          
          return retryData;
        }
      }
      
      throw new Error(data.error || `HTTP ${response.status}`);
    }

    return data;
  } catch (error) {
    console.error('API request failed:', error);
    throw error;
  }
};

// Refresh token helper
const refreshToken = async (): Promise<void> => {
  const refreshTokenValue = localStorage.getItem('refreshToken');
  
  if (!refreshTokenValue) {
    removeAuthToken();
    window.location.href = '/login';
    return;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refreshToken: refreshTokenValue }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error);
    }

    setAuthToken(data.tokens.accessToken);
    localStorage.setItem('refreshToken', data.tokens.refreshToken);
  } catch (error) {
    console.error('Token refresh failed:', error);
    removeAuthToken();
    window.location.href = '/login';
  }
};

// Generic API hook
export const useApi = <T = any>(
  apiCall: (...args: any[]) => Promise<T>,
  showErrorToast = true
): ApiHookReturn<T> => {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const execute = useCallback(
    async (...args: any[]): Promise<T | null> => {
      try {
        setLoading(true);
        setError(null);
        const result = await apiCall(...args);
        setData(result);
        return result;
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'An error occurred';
        setError(errorMessage);
        if (showErrorToast) {
          toast.error(errorMessage);
        }
        return null;
      } finally {
        setLoading(false);
      }
    },
    [apiCall, showErrorToast]
  );

  const reset = useCallback(() => {
    setData(null);
    setError(null);
    setLoading(false);
  }, []);

  return { data, loading, error, execute, reset };
};

// Authentication API calls
export const authApi = {
  login: (email: string, password: string) =>
    apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (userData: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    phone?: string;
  }) =>
    apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify(userData),
    }),

  logout: (refreshToken: string) =>
    apiRequest('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    }),

  forgotPassword: (email: string) =>
    apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  resetPassword: (token: string, password: string) =>
    apiRequest('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    }),

  verifyEmail: (token: string) =>
    apiRequest('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),

  getCurrentUser: () => apiRequest('/auth/me'),
};

// Document API calls
export const documentApi = {
  upload: (file: File) => {
    const formData = new FormData();
    formData.append('document', file);
    
    return apiRequest('/documents/upload', {
      method: 'POST',
      headers: {}, // Remove Content-Type to let browser set it for FormData
      body: formData,
    });
  },

  getAll: (params?: {
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) => {
    const searchParams = new URLSearchParams();
    if (params?.page) searchParams.append('page', params.page.toString());
    if (params?.limit) searchParams.append('limit', params.limit.toString());
    if (params?.sortBy) searchParams.append('sortBy', params.sortBy);
    if (params?.sortOrder) searchParams.append('sortOrder', params.sortOrder);
    
    return apiRequest(`/documents?${searchParams.toString()}`);
  },

  getById: (id: string) => apiRequest(`/documents/${id}`),

  download: (id: string) => apiRequest(`/documents/${id}/download`),

  preview: (id: string) => apiRequest(`/documents/${id}/preview`),

  delete: (id: string) =>
    apiRequest(`/documents/${id}`, {
      method: 'DELETE',
    }),
};

// Envelope API calls
export const envelopeApi = {
  create: (envelopeData: {
    title: string;
    description?: string;
    documentId?: string;
    templateId?: string;
    recipients: Array<{
      email: string;
      firstName: string;
      lastName: string;
      role: 'SIGNER' | 'APPROVER' | 'CC' | 'VIEWER';
    }>;
    signingOrder?: 'PARALLEL' | 'SEQUENTIAL';
    expiresAt?: string;
    emailSubject?: string;
    emailMessage?: string;
  }) =>
    apiRequest('/envelopes', {
      method: 'POST',
      body: JSON.stringify(envelopeData),
    }),

  getAll: (params?: {
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    status?: string;
  }) => {
    const searchParams = new URLSearchParams();
    if (params?.page) searchParams.append('page', params.page.toString());
    if (params?.limit) searchParams.append('limit', params.limit.toString());
    if (params?.sortBy) searchParams.append('sortBy', params.sortBy);
    if (params?.sortOrder) searchParams.append('sortOrder', params.sortOrder);
    if (params?.status) searchParams.append('status', params.status);
    
    return apiRequest(`/envelopes?${searchParams.toString()}`);
  },

  getById: (id: string) => apiRequest(`/envelopes/${id}`),

  update: (id: string, updates: {
    title?: string;
    description?: string;
    status?: string;
    voidReason?: string;
  }) =>
    apiRequest(`/envelopes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    }),

  send: (id: string) =>
    apiRequest(`/envelopes/${id}/send`, {
      method: 'POST',
    }),

  addField: (id: string, fieldData: {
    type: string;
    label?: string;
    x: number;
    y: number;
    width: number;
    height: number;
    page: number;
    required?: boolean;
    recipientId?: string;
  }) =>
    apiRequest(`/envelopes/${id}/fields`, {
      method: 'POST',
      body: JSON.stringify(fieldData),
    }),

  delete: (id: string) =>
    apiRequest(`/envelopes/${id}`, {
      method: 'DELETE',
    }),
};

// Signature API calls
export const signatureApi = {
  apply: (signatureData: {
    envelopeId: string;
    fieldId?: string;
    type: 'ELECTRONIC' | 'DIGITAL';
    value: string;
  }) =>
    apiRequest('/signatures/apply', {
      method: 'POST',
      body: JSON.stringify(signatureData),
    }),

  signWithToken: (token: string, signatureData: {
    type: 'ELECTRONIC' | 'DIGITAL';
    value: string;
  }) =>
    apiRequest(`/signatures/sign/${token}`, {
      method: 'POST',
      body: JSON.stringify(signatureData),
    }),

  getEnvelopeSignatures: (envelopeId: string) =>
    apiRequest(`/signatures/envelope/${envelopeId}`),

  verify: (signatureId: string) =>
    apiRequest(`/signatures/verify/${signatureId}`, {
      method: 'POST',
    }),

  generateCertificate: (keyType: 'RSA' | 'ECDSA' = 'RSA') =>
    apiRequest('/signatures/certificate/generate', {
      method: 'POST',
      body: JSON.stringify({ keyType }),
    }),
};

// Template API calls
export const templateApi = {
  create: (templateData: {
    name: string;
    description?: string;
    documentId: string;
    isPublic?: boolean;
  }) =>
    apiRequest('/templates', {
      method: 'POST',
      body: JSON.stringify(templateData),
    }),

  getAll: (params?: {
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) => {
    const searchParams = new URLSearchParams();
    if (params?.page) searchParams.append('page', params.page.toString());
    if (params?.limit) searchParams.append('limit', params.limit.toString());
    if (params?.sortBy) searchParams.append('sortBy', params.sortBy);
    if (params?.sortOrder) searchParams.append('sortOrder', params.sortOrder);
    
    return apiRequest(`/templates?${searchParams.toString()}`);
  },

  getById: (id: string) => apiRequest(`/templates/${id}`),

  update: (id: string, updates: {
    name?: string;
    description?: string;
    isPublic?: boolean;
  }) =>
    apiRequest(`/templates/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    }),

  delete: (id: string) =>
    apiRequest(`/templates/${id}`, {
      method: 'DELETE',
    }),

  use: (id: string, data: {
    title: string;
    recipients: Array<{
      email: string;
      firstName: string;
      lastName: string;
      role: 'SIGNER' | 'APPROVER' | 'CC' | 'VIEWER';
    }>;
  }) =>
    apiRequest(`/templates/${id}/use`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

// User API calls
export const userApi = {
  getProfile: () => apiRequest('/users/profile'),

  updateProfile: (userData: {
    firstName?: string;
    lastName?: string;
    phone?: string;
  }) =>
    apiRequest('/users/profile', {
      method: 'PUT',
      body: JSON.stringify(userData),
    }),

  changePassword: (passwordData: {
    currentPassword: string;
    newPassword: string;
  }) =>
    apiRequest('/users/password', {
      method: 'PUT',
      body: JSON.stringify(passwordData),
    }),

  getAll: (params?: {
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) => {
    const searchParams = new URLSearchParams();
    if (params?.page) searchParams.append('page', params.page.toString());
    if (params?.limit) searchParams.append('limit', params.limit.toString());
    if (params?.sortBy) searchParams.append('sortBy', params.sortBy);
    if (params?.sortOrder) searchParams.append('sortOrder', params.sortOrder);
    
    return apiRequest(`/users?${searchParams.toString()}`);
  },

  updateUser: (userId: string, updates: {
    isActive?: boolean;
    role?: string;
  }) =>
    apiRequest(`/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    }),
};

// Audit API calls
export const auditApi = {
  getLogs: (params?: {
    page?: number;
    limit?: number;
    sortOrder?: 'asc' | 'desc';
    action?: string;
    userId?: string;
    envelopeId?: string;
    startDate?: string;
    endDate?: string;
  }) => {
    const searchParams = new URLSearchParams();
    if (params?.page) searchParams.append('page', params.page.toString());
    if (params?.limit) searchParams.append('limit', params.limit.toString());
    if (params?.sortOrder) searchParams.append('sortOrder', params.sortOrder);
    if (params?.action) searchParams.append('action', params.action);
    if (params?.userId) searchParams.append('userId', params.userId);
    if (params?.envelopeId) searchParams.append('envelopeId', params.envelopeId);
    if (params?.startDate) searchParams.append('startDate', params.startDate);
    if (params?.endDate) searchParams.append('endDate', params.endDate);
    
    return apiRequest(`/audit?${searchParams.toString()}`);
  },

  getLogById: (id: string) => apiRequest(`/audit/${id}`),

  getStats: (params?: {
    startDate?: string;
    endDate?: string;
  }) => {
    const searchParams = new URLSearchParams();
    if (params?.startDate) searchParams.append('startDate', params.startDate);
    if (params?.endDate) searchParams.append('endDate', params.endDate);
    
    return apiRequest(`/audit/stats/summary?${searchParams.toString()}`);
  },

  exportCsv: (params?: {
    startDate?: string;
    endDate?: string;
  }) => {
    const searchParams = new URLSearchParams();
    if (params?.startDate) searchParams.append('startDate', params.startDate);
    if (params?.endDate) searchParams.append('endDate', params.endDate);
    
    return apiRequest(`/audit/export/csv?${searchParams.toString()}`);
  },
};

export default apiRequest;