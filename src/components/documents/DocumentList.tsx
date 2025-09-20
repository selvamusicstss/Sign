import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  FileText, 
  Clock, 
  CheckCircle, 
  AlertCircle, 
  Eye, 
  Download, 
  MoreHorizontal,
  Loader2,
  Grid,
  List
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/hooks/useAuth';

interface Document {
  id: string;
  title: string;
  status: 'draft' | 'sent' | 'in_progress' | 'completed' | 'cancelled';
  lastActivity: string;
  recipients: Array<{
    email: string;
    status: string;
  }>;
  progress: number;
  fileSize: string;
  type: string;
  updatedAt: string;
  createdAt: string;
}

interface DocumentListProps {
  searchQuery?: string;
  statusFilter?: string;
  viewMode?: 'grid' | 'list';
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

const getStatusBadge = (status: string) => {
  const variants = {
    completed: 'default',
    in_progress: 'secondary',
    sent: 'secondary',
    draft: 'outline',
    cancelled: 'destructive',
  } as const;

  return (
    <Badge variant={variants[status as keyof typeof variants] || 'outline'}>
      {status.replace('_', ' ').charAt(0).toUpperCase() + status.replace('_', ' ').slice(1)}
    </Badge>
  );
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

export default function DocumentList({ 
  searchQuery = '', 
  statusFilter = '', 
  viewMode = 'list' 
}: DocumentListProps) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const { api } = useApi();
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    fetchDocuments();
  }, [searchQuery, statusFilter, page]);

  const fetchDocuments = async () => {
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '20',
        ...(searchQuery && { search: searchQuery }),
        ...(statusFilter && { status: statusFilter }),
        sort: 'updatedAt:desc',
      });

      const response = await api.get(`/envelopes?${params}`);
      const envelopes = response.data.envelopes || [];
      
      const formattedDocs: Document[] = envelopes.map((envelope: any) => ({
        id: envelope.id,
        title: envelope.title || 'Untitled Document',
        status: envelope.status,
        lastActivity: formatTimeAgo(envelope.updatedAt),
        recipients: envelope.recipients || [],
        progress: calculateProgress(envelope.status, envelope.recipients),
        fileSize: envelope.documents?.[0]?.size || 'Unknown',
        type: envelope.type || 'document',
        updatedAt: envelope.updatedAt,
        createdAt: envelope.createdAt,
      }));
      
      if (page === 1) {
        setDocuments(formattedDocs);
      } else {
        setDocuments(prev => [...prev, ...formattedDocs]);
      }
      
      setHasMore(envelopes.length === 20);
    } catch (error) {
      console.error('Failed to fetch documents:', error);
      // Fallback to mock data for first page
      if (page === 1) {
        setDocuments([
          {
            id: '1',
            title: 'Employment Agreement - Sarah Chen.pdf',
            status: 'completed',
            lastActivity: '45 minutes ago',
            recipients: [
              { email: 'sarah.chen@techcorp.com', status: 'signed' },
              { email: 'hr@company.com', status: 'signed' }
            ],
            progress: 100,
            fileSize: '2.4 MB',
            type: 'employment',
            updatedAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
          },
          {
            id: '2',
            title: 'Vendor Contract - Microsoft Corp.pdf',
            status: 'in_progress',
            lastActivity: '3 hours ago',
            recipients: [
              { email: 'contracts@microsoft.com', status: 'signed' },
              { email: 'legal@microsoft.com', status: 'pending' }
            ],
            progress: 50,
            fileSize: '3.1 MB',
            type: 'vendor',
            updatedAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
          },
          {
            id: '3',
            title: 'NDA - Startup Acquisition.pdf',
            status: 'sent',
            lastActivity: '1 day ago',
            recipients: [
              { email: 'ceo@startup.com', status: 'pending' },
              { email: 'investors@vc.com', status: 'pending' }
            ],
            progress: 0,
            fileSize: '1.8 MB',
            type: 'nda',
            updatedAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
          },
        ]);
      }
    } finally {
      setLoading(false);
    }
  };

  const calculateProgress = (status: string, recipients: any[] = []) => {
    switch (status) {
      case 'completed':
        return 100;
      case 'in_progress':
        if (recipients.length === 0) return 50;
        return Math.round((recipients.filter(r => r.status === 'signed').length / recipients.length) * 100);
      case 'sent':
        return 10;
      case 'draft':
        return 0;
      default:
        return 0;
    }
  };

  const handleViewDocument = (docId: string) => {
    navigate(`/app/envelopes/${docId}`);
  };

  const handleDownloadDocument = async (docId: string) => {
    try {
      const response = await api.get(`/envelopes/${docId}/download`, {
        responseType: 'blob',
      });
      
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `document-${docId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to download document:', error);
    }
  };

  const loadMore = () => {
    setPage(prev => prev + 1);
  };

  if (loading && page === 1) {
    return (
      <div className="space-y-4">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="card-elevated p-4 animate-pulse">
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
    );
  }

  if (documents.length === 0 && !loading) {
    return (
      <div className="text-center py-12">
        <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
        <h3 className="text-lg font-medium text-foreground mb-2">
          {searchQuery || statusFilter ? 'No documents found' : 'No documents yet'}
        </h3>
        <p className="text-muted-foreground mb-4">
          {searchQuery || statusFilter 
            ? 'Try adjusting your search or filters'
            : 'Upload your first document to get started with electronic signatures'
          }
        </p>
        {!searchQuery && !statusFilter && (
          <Button 
            className="btn-primary"
            onClick={() => navigate('/app/documents')}
          >
            Upload Document
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {viewMode === 'list' ? (
        // List View
        <div className="space-y-2">
          {documents.map((doc) => (
            <div key={doc.id} className="card-elevated p-4 hover:shadow-card-hover transition-shadow">
              <div className="flex items-center justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center space-x-3 mb-2">
                    <FileText className="w-5 h-5 text-primary flex-shrink-0" />
                    <h3 className="text-sm font-medium text-foreground truncate">
                      {doc.title}
                    </h3>
                    <div className="flex items-center space-x-2">
                      {getStatusIcon(doc.status)}
                      {getStatusBadge(doc.status)}
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <div className="flex items-center space-x-4">
                      <span>Last activity: {doc.lastActivity}</span>
                      {doc.recipients.length > 0 && (
                        <span>
                          {doc.recipients.length} recipient{doc.recipients.length > 1 ? 's' : ''}
                        </span>
                      )}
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
                
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="ml-4">
                      <MoreHorizontal className="w-4 h-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => handleViewDocument(doc.id)}>
                      <Eye className="w-4 h-4 mr-2" />
                      View
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleDownloadDocument(doc.id)}>
                      <Download className="w-4 h-4 mr-2" />
                      Download
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          ))}
        </div>
      ) : (
        // Grid View
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {documents.map((doc) => (
            <div key={doc.id} className="card-elevated p-4 hover:shadow-card-hover transition-shadow">
              <div className="flex items-start justify-between mb-3">
                <FileText className="w-8 h-8 text-primary flex-shrink-0" />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm">
                      <MoreHorizontal className="w-4 h-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => handleViewDocument(doc.id)}>
                      <Eye className="w-4 h-4 mr-2" />
                      View
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleDownloadDocument(doc.id)}>
                      <Download className="w-4 h-4 mr-2" />
                      Download
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              
              <h3 className="text-sm font-medium text-foreground mb-2 line-clamp-2">
                {doc.title}
              </h3>
              
              <div className="flex items-center justify-between mb-3">
                {getStatusBadge(doc.status)}
                <span className="text-xs text-muted-foreground">{doc.fileSize}</span>
              </div>
              
              <div className="space-y-2">
                <div className="text-xs text-muted-foreground">
                  Last activity: {doc.lastActivity}
                </div>
                
                {doc.recipients.length > 0 && (
                  <div className="text-xs text-muted-foreground">
                    {doc.recipients.length} recipient{doc.recipients.length > 1 ? 's' : ''}
                  </div>
                )}
                
                {doc.status !== 'draft' && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Progress</span>
                      <span className="text-muted-foreground">{doc.progress}%</span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2">
                      <div
                        className="h-2 bg-primary rounded-full transition-all duration-300"
                        style={{ width: `${doc.progress}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      
      {/* Load More Button */}
      {hasMore && (
        <div className="text-center pt-4">
          <Button 
            variant="outline" 
            onClick={loadMore}
            disabled={loading}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Loading...
              </>
            ) : (
              'Load More'
            )}
          </Button>
        </div>
      )}
    </div>
  );
}