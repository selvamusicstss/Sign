import { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, FileText, X, CheckCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';

interface UploadedFile {
  file: File;
  progress: number;
  status: 'uploading' | 'success' | 'error';
  id: string;
}

export default function DocumentUpload() {
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const newFiles: UploadedFile[] = acceptedFiles.map(file => ({
      file,
      progress: 0,
      status: 'uploading' as const,
      id: Math.random().toString(36).substr(2, 9),
    }));

    setUploadedFiles(prev => [...prev, ...newFiles]);

    // Simulate upload progress
    newFiles.forEach(uploadedFile => {
      const interval = setInterval(() => {
        setUploadedFiles(prev => 
          prev.map(f => {
            if (f.id === uploadedFile.id) {
              const newProgress = Math.min(f.progress + Math.random() * 30, 100);
              const newStatus = newProgress === 100 ? 'success' : 'uploading';
              
              if (newProgress === 100) {
                clearInterval(interval);
              }
              
              return { ...f, progress: newProgress, status: newStatus };
            }
            return f;
          })
        );
      }, 500);
    });
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/msword': ['.doc'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
    },
    maxSize: 10 * 1024 * 1024, // 10MB
  });

  const removeFile = (id: string) => {
    setUploadedFiles(prev => prev.filter(f => f.id !== id));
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
          Upload PDF, DOC, or DOCX files up to 10MB each
        </p>
      </div>

      {/* Drop Zone */}
      <div
        {...getRootProps()}
        className={`
          border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors
          ${isDragActive 
            ? 'border-primary bg-primary-light' 
            : 'border-border hover:border-primary/50 hover:bg-muted/50'
          }
        `}
      >
        <input {...getInputProps()} />
        <Upload className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
        
        {isDragActive ? (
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
              Supports PDF, DOC, DOCX up to 10MB
            </p>
            <Button className="btn-primary">
              Choose Files
            </Button>
          </div>
        )}
      </div>

      {/* File List */}
      {uploadedFiles.length > 0 && (
        <div className="mt-6">
          <h3 className="text-sm font-medium text-foreground mb-4">Uploaded Files</h3>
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
                    <Progress value={uploadedFile.progress} className="w-full h-2" />
                  )}
                  
                  {uploadedFile.status === 'success' && (
                    <div className="flex items-center text-success">
                      <CheckCircle className="w-4 h-4 mr-1" />
                      <span className="text-xs">Upload complete</span>
                    </div>
                  )}
                </div>
                
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removeFile(uploadedFile.id)}
                  className="flex-shrink-0"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            ))}
          </div>
          
          {uploadedFiles.some(f => f.status === 'success') && (
            <div className="mt-4 pt-4 border-t border-border">
              <Button className="btn-primary">
                Continue to Add Recipients
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}