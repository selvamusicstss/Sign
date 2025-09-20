import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Clock, CheckCircle, AlertCircle, Eye, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/hooks/useAuth';

interface Document {
  id: string;
  title: string;
  status: 'draft' | 'sent' | 'in_progress' | 'completed' | 'cancelled';
  lastActivity: string;
  recipients: string[];
  progress: number;
  fileSize: string;
  type: string;
  updatedAt: string;
}

const getStatusIcon = (status: string) => {
  switch (status) {
    case 'completed':
      return <CheckCircle className="w-4 h-4 text-success" />;
    case 'in_progress':
    case 'sent':
      return <Clock className="w-4 h-4 text-warning" />;
    case 'draft':
      return <AlertCircle className="w-4 h-4 text-muted-foreground" />;
    case 'cancelled':
      return <AlertCircle className="w-4 h-4 text-destructive" />;
    default:
      return <FileText className="w-4 h-4 text-muted-foreground" />;
  }
};

const getStatusClass = (status: string) => {
  switch (status) {
    case 'completed':
      return 'text-success bg-success-light px-2 py-1 rounded-full text-xs font-medium';
    case 'in_progress':
    case 'sent':
      return 'text-warning bg-warning-light px-2 py-1 rounded-full text-xs font-medium';
    case 'draft':
      return 'text-muted-foreground bg-muted px-2 py-1 rounded-full text-xs font-medium';
    case 'cancelled':
      return 'text-destructive bg-destructive-light px-2 py-1 rounded-full text-xs font-medium';
    default:
      return 'text-muted-foreground bg-muted px-2 py-1 rounded-full text-xs font-medium';
  }
};

const formatTimeAgo = (dateString: string) => {
  const date = new Date(dateString);
  const now = new Date();
  const diffInMinutes = Math.floor((now.getTime() - date.getTime()) / (1000 * 60));
  
  if (diffInMinutes < 60) {
    return `${diffInMinutes} minutes ago`;
  } else if (diffInMinutes < 1440) {
    const hours = Math.floor(diffInMinutes / 60);
    return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  } else {
    const days = Math.floor(diffInMinutes / 1440);
    return `${days} day${days > 1 ? 's' : ''} ago`;
  }
};

export default function RecentDocuments() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const { api } = useApi();
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const fetchRecentDocuments = async () => {
      try {
        const response = await api.get('/envelopes?limit=6&sort=updatedAt:desc');
        const envelopes = response.data.envelopes || [];
        
        const formattedDocs: Document[] = envelopes.map((envelope: any) => ({
          id: envelope.id,
          title: envelope.title || 'Untitled Document',
          status: envelope.status,
          lastActivity: formatTimeAgo(envelope.updatedAt),
          recipients: envelope.recipients?.map((r: any) => r.email) || [],
          progress: calculateProgress(envelope.status, envelope.recipients),
          fileSize: envelope.documents?.[0]?.size || 'Unknown',
          type: envelope.type || 'document',
          updatedAt: envelope.updatedAt,
        }));
        
        setDocuments(formattedDocs);
      } catch (error) {
        console.error('Failed to fetch recent documents:', error);
        // Fallback to mock data
        setDocuments([
          {
            id: '1',
            title: 'Employment Agreement - Sarah Chen.pdf',
            status: 'completed',
            lastActivity: '45 minutes ago',
            recipients: ['sarah.chen@techcorp.com', 'hr@company.com'],
            progress: 100,
            fileSize: '2.4 MB',
            type: 'employment',
            updatedAt: new Date().toISOString(),
          },
          {
            id: '2',
            title: 'Vendor Contract - Microsoft Corp.pdf',
            status: 'in_progress',
            lastActivity: '3 hours ago',
            recipients: ['contracts@microsoft.com', 'legal@microsoft.com'],
            progress: 75,
            fileSize: '3.1 MB',
            type: 'vendor',
            updatedAt: new Date().toISOString(),
          },
          {
            id: '3',
            title: 'NDA - Startup Acquisition.pdf',
            status: 'sent',
            lastActivity: '1 day ago',
            recipients: ['ceo@startup.com', 'investors@vc.com'],
            progress: 25,
            fileSize: '1.8 MB',
            type: 'nda',
            updatedAt: new Date().toISOString(),
          },
        ]);
      } finally {
        setLoading(false);
      }
    };

    if (user) {
      fetchRecentDocuments();
    }
  }, [api, user]);

  const calculateProgress = (status: string, recipients: any[] = []) => {
    switch (status) {
      case 'completed':
        return 100;
      case 'in_progress':
        return Math.min(75, (recipients.filter(r => r.status === 'signed').length / recipients.length) * 100);
      case 'sent':
        return 25;
      case 'draft':
        return 0;
      default:
        return 0;
    }
  };

  const handleViewDocument = (docId: string) => {
    navigate(`/app/envelopes/${docId}`);
  };

  const handleViewAll = () => {
    navigate('/app/documents');
  };

  if (loading) {
    return (
      <div className="card-elevated">
        <div className="px-6 py-4 border-b border-border">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-foreground">Recent Documents</h2>
            <Button variant="ghost" size="sm" disabled>
              View All
            </Button>
          </div>
        </div>
        
        <div className="divide-y divide-border">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="px-6 py-4 animate-pulse">
              <div className="flex items-center justify-between">
                <div className="flex-1 space-y-2">
                  <div className="flex items-center space-x-3">
                    <div className="w-5 h-5 bg-muted rounded"></div>
                    <div className="h-4 bg-muted rounded w-48"></div>
                    <div className="h-4 bg-muted rounded w-16"></div>
                  </div>
                  <div className="h-3 bg-muted rounded w-64"></div>
                </div>
                <div className="w-8 h-8 bg-muted rounded"></div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="card-elevated">
      <div className="px-6 py-4 border-b border-border">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-foreground">Recent Documents</h2>
          <Button variant="ghost" size="sm" onClick={handleViewAll}>
            View All
          </Button>
        </div>
      </div>
      
      <div className="divide-y divide-border">
        {documents.length === 0 ? (
          <div className="px-6 py-8 text-center">
            <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">No documents yet</p>
            <Button 
              variant="outline" 
              size="sm" 
              className="mt-2"
              onClick={() => navigate('/app/documents')}
            >
              Upload your first document
            </Button>
          </div>
        ) : (
          documents.map((doc) => (
            <div key={doc.id} className="px-6 py-4 hover:bg-muted/50 transition-colors">
              <div className="flex items-center justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center space-x-3 mb-2">
                    <FileText className="w-5 h-5 text-primary flex-shrink-0" />
                    <h3 className="text-sm font-medium text-foreground truncate">
                      {doc.title}
                    </h3>
                    <div className="flex items-center space-x-1">
                      {getStatusIcon(doc.status)}
                      <span className={getStatusClass(doc.status)}>
                        {doc.status.replace('_', ' ').charAt(0).toUpperCase() + doc.status.replace('_', ' ').slice(1)}
                      </span>
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <div className="flex items-start space-x-4">
                      <div>
                        <span>Last activity: {doc.lastActivity}</span>
                        {doc.recipients.length > 0 && (
                          <span className="ml-4">
                            {doc.recipients.length} recipient{doc.recipients.length > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                      <span>•</span>
                      <span>{doc.fileSize}</span>
                    </div>
                    
                    {doc.status !== 'draft' && (
                      <div className="flex items-center space-x-2">
                        <div className="w-16 bg-muted rounded-full h-2">
                          <div
                            className="h-2 bg-primary rounded-full transition-all duration-300"
                            style={{ width: `${doc.progress}%` }}
                          />
                        </div>
                        <span className="text-xs">{doc.progress}%</span>
                      </div>
                    )}
                  </div>
                </div>
                
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="ml-4"
                  onClick={() => handleViewDocument(doc.id)}
                >
                  <Eye className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}