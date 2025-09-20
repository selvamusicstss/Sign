import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDropzone } from 'react-dropzone';
import { Upload, FileText, X, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useApi } from '@/hooks/useApi';
import { useToast } from '@/hooks/use-toast';

interface UploadedFile {
  file: File;
  progress: number;
  status: 'uploading' | 'success' | 'error';
  id: string;
  documentId?: string;
  error?: string;
}

export default function DocumentUpload() {
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const { api } = useApi();
  const { toast } = useToast();
  const navigate = useNavigate();

  const uploadFile = async (uploadedFile: UploadedFile) => {
    try {
      const formData = new FormData();
      formData.append('file', uploadedFile.file);
      formData.append('title', uploadedFile.file.name);

      // Create progress tracking
      const config = {
        onUploadProgress: (progressEvent: any) => {
          const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setUploadedFiles(prev => 
            prev.map(f => 
              f.id === uploadedFile.id 
                ? { ...f, progress }
                : f
            )
          );
        },
      };

      const response = await api.post('/documents/upload', formData, config);
      
      setUploadedFiles(prev => 
        prev.map(f => 
          f.id === uploadedFile.id 
            ? { ...f, status: 'success', documentId: response.data.id, progress: 100 }
            : f
        )
      );

      toast({
        title: 'Upload successful',
        description: `${uploadedFile.file.name} has been uploaded successfully.`,
      });

    } catch (error: any) {
      console.error('Upload failed:', error);
      
      setUploadedFiles(prev => 
        prev.map(f => 
          f.id === uploadedFile.id 
            ? { 
                ...f, 
                status: 'error', 
                error: error.response?.data?.message || 'Upload failed'
              }
            : f
        )
      );

      toast({
        title: 'Upload failed',
        description: error.response?.data?.message || 'Failed to upload file. Please try again.',
        variant: 'destructive',
      });
    }
  };

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const newFiles: UploadedFile[] = acceptedFiles.map(file => ({
      file,
      progress: 0,
      status: 'uploading' as const,
      id: Math.random().toString(36).substr(2, 9),
    }));

    setUploadedFiles(prev => [...prev, ...newFiles]);
    setIsUploading(true);

    // Upload files sequentially to avoid overwhelming the server
    for (const uploadedFile of newFiles) {
      await uploadFile(uploadedFile);
    }

    setIsUploading(false);
  }, [api, toast]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/msword': ['.doc'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/png': ['.png'],
    },
    maxSize: 10 * 1024 * 1024, // 10MB
    disabled: isUploading,
  });

  const removeFile = (id: string) => {
    setUploadedFiles(prev => prev.filter(f => f.id !== id));
  };

  const retryUpload = async (id: string) => {
    const fileToRetry = uploadedFiles.find(f => f.id === id);
    if (fileToRetry) {
      setUploadedFiles(prev => 
        prev.map(f => 
          f.id === id 
            ? { ...f, status: 'uploading', progress: 0, error: undefined }
            : f
        )
      );
      await uploadFile(fileToRetry);
    }
  };

  const createEnvelope = () => {
    const successfulUploads = uploadedFiles.filter(f => f.status === 'success' && f.documentId);
    if (successfulUploads.length > 0) {
      // Navigate to envelope creation with document IDs
      const documentIds = successfulUploads.map(f => f.documentId).join(',');
      navigate(`/app/envelopes/create?documents=${documentIds}`);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="card-elevated p-6">
      <div className="mb-6">
        <h2 className="text-xl font-semibold text-foreground mb-2">Upload Documents</h2>
        <p className="text-muted-foreground">
          Upload PDF, DOC, DOCX, JPG, or PNG files up to 10MB each
        </p>
      </div>

      {/* Drop Zone */}
      <div
        {...getRootProps()}
        className={`
          border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors
          ${isUploading 
            ? 'border-muted bg-muted/20 cursor-not-allowed' 
            : isDragActive 
              ? 'border-primary bg-primary-light' 
              : 'border-border hover:border-primary/50 hover:bg-muted/50'
          }
        `}
      >
        <input {...getInputProps()} />
        {isUploading ? (
          <Loader2 className="w-12 h-12 text-muted-foreground mx-auto mb-4 animate-spin" />
        ) : (
          <Upload className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
        )}
        
        {isUploading ? (
          <div>
            <p className="text-lg font-medium text-muted-foreground mb-2">Uploading files...</p>
            <p className="text-sm text-muted-foreground">Please wait while we process your documents</p>
          </div>
        ) : isDragActive ? (
          <div>
            <p className="text-lg font-medium text-primary mb-2">Drop files here</p>
            <p className="text-sm text-muted-foreground">Release to upload your documents</p>
          </div>
        ) : (
          <div>
            <p className="text-lg font-medium text-foreground mb-2">
              Drag & drop files here, or click to browse
            </p>
            <p className="text-sm text-muted-foreground mb-4">
              Supports PDF, DOC, DOCX, JPG, PNG up to 10MB
            </p>
            <Button className="btn-primary" disabled={isUploading}>
              Choose Files
            </Button>
          </div>
        )}
      </div>

      {/* File List */}
      {uploadedFiles.length > 0 && (
        <div className="mt-6">
          <h3 className="text-sm font-medium text-foreground mb-4">
            Files ({uploadedFiles.length})
          </h3>
          <div className="space-y-3">
            {uploadedFiles.map((uploadedFile) => (
              <div key={uploadedFile.id} className="flex items-center space-x-3 p-3 border border-border rounded-lg">
                <FileText className="w-5 h-5 text-primary flex-shrink-0" />
                
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-sm font-medium text-foreground truncate">
                      {uploadedFile.file.name}
                    </p>
                    <span className="text-xs text-muted-foreground ml-2">
                      {formatFileSize(uploadedFile.file.size)}
                    </span>
                  </div>
                  
                  {uploadedFile.status === 'uploading' && (
                    <div className="space-y-1">
                      <Progress value={uploadedFile.progress} className="w-full h-2" />
                      <p className="text-xs text-muted-foreground">
                        Uploading... {uploadedFile.progress}%
                      </p>
                    </div>
                  )}
                  
                  {uploadedFile.status === 'success' && (
                    <div className="flex items-center text-success">
                      <CheckCircle className="w-4 h-4 mr-1" />
                      <span className="text-xs">Upload complete</span>
                    </div>
                  )}

                  {uploadedFile.status === 'error' && (
                    <div className="space-y-1">
                      <div className="flex items-center text-destructive">
                        <AlertCircle className="w-4 h-4 mr-1" />
                        <span className="text-xs">Upload failed</span>
                      </div>
                      {uploadedFile.error && (
                        <p className="text-xs text-destructive">{uploadedFile.error}</p>
                      )}
                    </div>
                  )}
                </div>
                
                <div className="flex items-center space-x-1">
                  {uploadedFile.status === 'error' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => retryUpload(uploadedFile.id)}
                      className="text-primary hover:text-primary"
                    >
                      Retry
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => removeFile(uploadedFile.id)}
                    className="flex-shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
          
          {uploadedFiles.some(f => f.status === 'success') && (
            <div className="mt-4 pt-4 border-t border-border">
              <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">
                  {uploadedFiles.filter(f => f.status === 'success').length} file(s) ready for signing
                </p>
                <Button 
                  className="btn-primary"
                  onClick={createEnvelope}
                  disabled={isUploading || !uploadedFiles.some(f => f.status === 'success')}
                >
                  Create Envelope
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}