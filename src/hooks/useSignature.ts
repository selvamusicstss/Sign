import { useState, useRef, useCallback } from 'react';
import { signatureApi } from './useApi';
import { toast } from 'sonner';

export interface SignatureData {
  type: 'ELECTRONIC' | 'DIGITAL';
  value: string;
}

export const useSignature = () => {
  const [isDrawing, setIsDrawing] = useState(false);
  const [signatureData, setSignatureData] = useState<SignatureData | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Initialize canvas for signature drawing
  const initializeCanvas = useCallback((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas size
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * window.devicePixelRatio;
    canvas.height = rect.height * window.devicePixelRatio;
    
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    
    // Set white background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, []);

  // Start drawing
  const startDrawing = useCallback((e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setIsDrawing(true);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    let clientX, clientY;

    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    ctx.beginPath();
    ctx.moveTo(x, y);
  }, []);

  // Draw signature
  const draw = useCallback((e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    let clientX, clientY;

    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
  }, [isDrawing]);

  // Stop drawing
  const stopDrawing = useCallback(() => {
    setIsDrawing(false);
  }, []);

  // Clear signature
  const clearSignature = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setSignatureData(null);
  }, []);

  // Save signature as base64
  const saveSignature = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return null;

    // Check if canvas is empty
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;
    let isEmpty = true;

    for (let i = 0; i < data.length; i += 4) {
      // Check if pixel is not white (255, 255, 255, 255)
      if (data[i] !== 255 || data[i + 1] !== 255 || data[i + 2] !== 255 || data[i + 3] !== 255) {
        isEmpty = false;
        break;
      }
    }

    if (isEmpty) {
      toast.error('Please provide a signature');
      return null;
    }

    const dataURL = canvas.toDataURL('image/png');
    const signature: SignatureData = {
      type: 'ELECTRONIC',
      value: dataURL,
    };

    setSignatureData(signature);
    return signature;
  }, []);

  // Create text signature
  const createTextSignature = useCallback((text: string, fontFamily = 'cursive') => {
    if (!text.trim()) {
      toast.error('Please enter your name');
      return null;
    }

    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 100;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Set white background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw text signature
    ctx.fillStyle = '#000000';
    ctx.font = `36px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);

    const dataURL = canvas.toDataURL('image/png');
    const signature: SignatureData = {
      type: 'ELECTRONIC',
      value: dataURL,
    };

    setSignatureData(signature);
    return signature;
  }, []);

  // Apply signature to envelope
  const applySignature = useCallback(async (
    envelopeId: string,
    fieldId?: string,
    customSignature?: SignatureData
  ) => {
    const signature = customSignature || signatureData;
    
    if (!signature) {
      toast.error('No signature data available');
      return false;
    }

    try {
      await signatureApi.apply({
        envelopeId,
        fieldId,
        type: signature.type,
        value: signature.value,
      });

      toast.success('Signature applied successfully');
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to apply signature';
      toast.error(errorMessage);
      return false;
    }
  }, [signatureData]);

  // Apply signature with token (for public signing)
  const applySignatureWithToken = useCallback(async (
    token: string,
    customSignature?: SignatureData
  ) => {
    const signature = customSignature || signatureData;
    
    if (!signature) {
      toast.error('No signature data available');
      return false;
    }

    try {
      await signatureApi.signWithToken(token, {
        type: signature.type,
        value: signature.value,
      });

      toast.success('Document signed successfully');
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to sign document';
      toast.error(errorMessage);
      return false;
    }
  }, [signatureData]);

  // Load signature from file
  const loadSignatureFromFile = useCallback((file: File) => {
    return new Promise<SignatureData | null>((resolve) => {
      if (!file.type.startsWith('image/')) {
        toast.error('Please select an image file');
        resolve(null);
        return;
      }

      const reader = new FileReader();
      reader.onload = (e) => {
        const result = e.target?.result as string;
        if (result) {
          const signature: SignatureData = {
            type: 'ELECTRONIC',
            value: result,
          };
          setSignatureData(signature);
          resolve(signature);
        } else {
          resolve(null);
        }
      };
      reader.onerror = () => {
        toast.error('Failed to load signature file');
        resolve(null);
      };
      reader.readAsDataURL(file);
    });
  }, []);

  // Generate digital signature certificate
  const generateCertificate = useCallback(async (keyType: 'RSA' | 'ECDSA' = 'RSA') => {
    try {
      const response = await signatureApi.generateCertificate(keyType);
      toast.success('Digital certificate generated successfully');
      return response;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to generate certificate';
      toast.error(errorMessage);
      return null;
    }
  }, []);

  // Verify signature
  const verifySignature = useCallback(async (signatureId: string) => {
    try {
      const response = await signatureApi.verify(signatureId);
      return response;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to verify signature';
      toast.error(errorMessage);
      return null;
    }
  }, []);

  return {
    // Canvas drawing
    canvasRef,
    isDrawing,
    initializeCanvas,
    startDrawing,
    draw,
    stopDrawing,
    clearSignature,
    saveSignature,
    
    // Signature data
    signatureData,
    setSignatureData,
    
    // Text signature
    createTextSignature,
    
    // File signature
    loadSignatureFromFile,
    
    // Apply signatures
    applySignature,
    applySignatureWithToken,
    
    // Digital signatures
    generateCertificate,
    verifySignature,
  };
};

// Hook for signature pad component
export const useSignaturePad = () => {
  const {
    canvasRef,
    isDrawing,
    initializeCanvas,
    startDrawing,
    draw,
    stopDrawing,
    clearSignature,
    saveSignature,
    signatureData,
  } = useSignature();

  return {
    canvasRef,
    isDrawing,
    signatureData,
    handlers: {
      onMouseDown: startDrawing,
      onMouseMove: draw,
      onMouseUp: stopDrawing,
      onMouseLeave: stopDrawing,
      onTouchStart: startDrawing,
      onTouchMove: draw,
      onTouchEnd: stopDrawing,
    },
    actions: {
      initialize: initializeCanvas,
      clear: clearSignature,
      save: saveSignature,
    },
  };
};