import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, 
  Download, 
  Send, 
  Edit, 
  Trash2, 
  Eye,
  Clock,
  CheckCircle,
  AlertCircle,
  Mail,
  FileText,
  User,
  Calendar,
  MoreHorizontal
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useApi } from '@/hooks/useApi';
import { useToast } from '@/hooks/use-toast';

interface Envelope {
  id: string;
  title: string;
  status: 'draft' | 'sent' | 'in_progress' | 'completed' | 'cancelled';
  message: string;
  createdAt: string;
  updatedAt: string;
  documents: Array<{
    id: string;
    title: string;
    size: string;
    type: string;
    url: string;
  }>;
  recipients: Array<{
    id: string;
    email: string;
    name: string;
    role: 'signer' | 'cc' | 'approver';
    status: 'pending' | 'sent' | 'viewed' | 'signed' | 'declined';
    order: number;
    signedAt?: string;
    viewedAt?: string;
  }>;
  auditTrail: Array<{
    id: string;
    action: string;
    actor: string;
    timestamp: string;
    details: string;
  }>;
}

const getStatusIcon = (status: string) => {
  switch (status) {
    case 'completed':
      return <CheckCircle className="w-5 h-5 text-success" />;
    case 'in_progress':
    case 'sent':
      return <Clock className="w-5 h-5 text-warning" />;
    case 'draft':
      return <AlertCircle className="w-5 h-5 text-muted-foreground" />;
    case 'cancelled':
      return <AlertCircle className="w-5 h-5 text-destructive" />;
    default:
      return <FileText className="w-5 h-5 text-muted-foreground" />;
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

const getRecipientStatusIcon = (status: string) => {
  switch (status) {
    case 'signed':
      return <CheckCircle className="w-4 h-4 text-success" />;
    case 'viewed':
      return <Eye className="w-4 h-4 text-info" />;
    case 'sent':
      return <Mail className="w-4 h-4 text-warning" />;
    case 'declined':
      return <AlertCircle className="w-4 h-4 text-destructive" />;
    default:
      return <Clock className="w-4 h-4 text-muted-foreground" />;
  }
};

export default function EnvelopeDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { api } = useApi();
  const { toast } = useToast();

  const [envelope, setEnvelope] = useState<Envelope | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (id) {
      fetchEnvelope();
    }
  }, [id]);

  const fetchEnvelope = async () => {
    try {
      setLoading(true);
      const response = await api.get(`/envelopes/${id}`);
      setEnvelope(response.data);
    } catch (error) {
      console.error('Failed to fetch envelope:', error);
      toast({
        title: 'Error',
        description: 'Failed to load envelope details.',
        variant: 'destructive',
      });
      
      // Fallback to mock data
      setEnvelope({
        id: id!,
        title: 'Employment Agreement - Sarah Chen.pdf',
        status: 'in_progress',
        message: 'Please review and sign this employment agreement.',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        documents: [
          {
            id: '1',
            title: 'Employment Agreement - Sarah Chen.pdf',
            size: '2.4 MB',
            type: 'PDF',
            url: '/documents/1',
          }
        ],
        recipients: [
          {
            id: '1',
            email: 'sarah.chen@techcorp.com',
            name: 'Sarah Chen',
            role: 'signer',
            status: 'signed',
            order: 1,
            signedAt: new Date(Date.now() - 3600000).toISOString(),
            viewedAt: new Date(Date.now() - 7200000).toISOString(),
          },
          {
            id: '2',
            email: 'hr@company.com',
            name: 'HR Department',
            role: 'signer',
            status: 'sent',
            order: 2,
          }
        ],
        auditTrail: [
          {
            id: '1',
            action: 'Envelope Created',
            actor: 'John Doe',
            timestamp: new Date(Date.now() - 86400000).toISOString(),
            details: 'Envelope created with 1 document and 2 recipients',
          },
          {
            id: '2',
            action: 'Envelope Sent',
            actor: 'John Doe',
            timestamp: new Date(Date.now() - 82800000).toISOString(),
            details: 'Envelope sent to all recipients',
          },
          {
            id: '3',
            action: 'Document Viewed',
            actor: 'Sarah Chen',
            timestamp: new Date(Date.now() - 7200000).toISOString(),
            details: 'Document viewed by sarah.chen@techcorp.com',
          },
          {
            id: '4',
            action: 'Document Signed',
            actor: 'Sarah Chen',
            timestamp: new Date(Date.now() - 3600000).toISOString(),
            details: 'Document signed by sarah.chen@techcorp.com',
          },
        ],
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSendReminder = async (recipientId: string) => {
    try {
      setActionLoading(true);
      await api.post(`/envelopes/${id}/remind`, { recipientId });
      toast({
        title: 'Reminder Sent',
        description: 'A reminder email has been sent to the recipient.',
      });
    } catch (error) {
      console.error('Failed to send reminder:', error);
      toast({
        title: 'Error',
        description: 'Failed to send reminder. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleDownloadDocument = async (documentId: string) => {
    try {
      const response = await api.get(`/documents/${documentId}/download`, {
        responseType: 'blob',
      });
      
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `document-${documentId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to download document:', error);
      toast({
        title: 'Error',
        description: 'Failed to download document. Please try again.',
        variant: 'destructive',
      });
    }
  };

  const handleCancelEnvelope = async () => {
    if (!confirm('Are you sure you want to cancel this envelope? This action cannot be undone.')) {
      return;
    }

    try {
      setActionLoading(true);
      await api.patch(`/envelopes/${id}`, { status: 'cancelled' });
      toast({
        title: 'Envelope Cancelled',
        description: 'The envelope has been cancelled successfully.',
      });
      fetchEnvelope(); // Refresh data
    } catch (error) {
      console.error('Failed to cancel envelope:', error);
      toast({
        title: 'Error',
        description: 'Failed to cancel envelope. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString();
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

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="animate-pulse">
          <div className="h-8 bg-muted rounded w-64 mb-4"></div>
          <div className="h-4 bg-muted rounded w-96"></div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="card-elevated p-6 animate-pulse">
                <div className="h-6 bg-muted rounded w-48 mb-4"></div>
                <div className="space-y-2">
                  <div className="h-4 bg-muted rounded"></div>
                  <div className="h-4 bg-muted rounded w-3/4"></div>
                </div>
              </div>
            ))}
          </div>
          <div className="space-y-6">
            <div className="card-elevated p-6 animate-pulse">
              <div className="h-6 bg-muted rounded w-32 mb-4"></div>
              <div className="space-y-2">
                <div className="h-4 bg-muted rounded"></div>
                <div className="h-4 bg-muted rounded w-2/3"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!envelope) {
    return (
      <div className="text-center py-12">
        <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
        <h3 className="text-lg font-medium text-foreground mb-2">Envelope not found</h3>
        <p className="text-muted-foreground mb-4">
          The envelope you're looking for doesn't exist or has been deleted.
        </p>
        <Button onClick={() => navigate('/app/documents')}>
          Back to Documents
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/app/documents')}
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Documents
          </Button>
          <div>
            <div className="flex items-center space-x-3 mb-2">
              <h1 className="text-3xl font-bold text-foreground">{envelope.title}</h1>
              <div className="flex items-center space-x-2">
                {getStatusIcon(envelope.status)}
                {getStatusBadge(envelope.status)}
              </div>
            </div>
            <p className="text-muted-foreground">
              Created {formatTimeAgo(envelope.createdAt)} • Last updated {formatTimeAgo(envelope.updatedAt)}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          {envelope.status === 'draft' && (
            <Button
              variant="outline"
              onClick={() => navigate(`/app/envelopes/${envelope.id}/edit`)}
            >
              <Edit className="w-4 h-4 mr-2" />
              Edit
            </Button>
          )}
          
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <MoreHorizontal className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => handleDownloadDocument(envelope.documents[0]?.id)}>
                <Download className="w-4 h-4 mr-2" />
                Download
              </DropdownMenuItem>
              {envelope.status !== 'completed' && envelope.status !== 'cancelled' && (
                <DropdownMenuItem 
                  onClick={handleCancelEnvelope}
                  className="text-destructive"
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Cancel Envelope
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="recipients">Recipients</TabsTrigger>
          <TabsTrigger value="audit">Audit Trail</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Main Content */}
            <div className="lg:col-span-2 space-y-6">
              {/* Message */}
              {envelope.message && (
                <Card>
                  <CardHeader>
                    <CardTitle>Message</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-muted-foreground">{envelope.message}</p>
                  </CardContent>
                </Card>
              )}

              {/* Progress */}
              <Card>
                <CardHeader>
                  <CardTitle>Signing Progress</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {envelope.recipients.map((recipient) => (
                      <div key={recipient.id} className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <div className="flex items-center justify-center w-8 h-8 bg-primary text-primary-foreground rounded-full text-sm font-medium">
                            {recipient.order}
                          </div>
                          <div>
                            <div className="flex items-center space-x-2">
                              <p className="text-sm font-medium text-foreground">
                                {recipient.name}
                              </p>
                              <Badge variant="outline">
                                {recipient.role}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {recipient.email}
                            </p>
                          </div>
                        </div>
                        
                        <div className="flex items-center space-x-2">
                          {getRecipientStatusIcon(recipient.status)}
                          <span className="text-sm text-muted-foreground">
                            {recipient.status === 'signed' && recipient.signedAt
                              ? `Signed ${formatTimeAgo(recipient.signedAt)}`
                              : recipient.status === 'viewed' && recipient.viewedAt
                              ? `Viewed ${formatTimeAgo(recipient.viewedAt)}`
                              : recipient.status.charAt(0).toUpperCase() + recipient.status.slice(1)
                            }
                          </span>
                          {(recipient.status === 'sent' || recipient.status === 'viewed') && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleSendReminder(recipient.id)}
                              disabled={actionLoading}
                            >
                              Send Reminder
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Sidebar */}
            <div className="space-y-6">
              {/* Quick Stats */}
              <Card>
                <CardHeader>
                  <CardTitle>Quick Stats</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Status</span>
                    <div className="flex items-center space-x-2">
                      {getStatusIcon(envelope.status)}
                      <span className="text-sm font-medium">
                        {envelope.status.replace('_', ' ').charAt(0).toUpperCase() + envelope.status.replace('_', ' ').slice(1)}
                      </span>
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Documents</span>
                    <span className="text-sm font-medium">{envelope.documents.length}</span>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Recipients</span>
                    <span className="text-sm font-medium">{envelope.recipients.length}</span>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Signed</span>
                    <span className="text-sm font-medium">
                      {envelope.recipients.filter(r => r.status === 'signed').length} / {envelope.recipients.length}
                    </span>
                  </div>
                </CardContent>
              </Card>

              {/* Recent Activity */}
              <Card>
                <CardHeader>
                  <CardTitle>Recent Activity</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {envelope.auditTrail.slice(0, 5).map((activity) => (
                      <div key={activity.id} className="flex items-start space-x-3">
                        <div className="w-2 h-2 bg-primary rounded-full mt-2 flex-shrink-0"></div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground">
                            {activity.action}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {activity.actor} • {formatTimeAgo(activity.timestamp)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="documents" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Documents ({envelope.documents.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {envelope.documents.map((document) => (
                  <div
                    key={document.id}
                    className="flex items-center justify-between p-4 border border-border rounded-lg"
                  >
                    <div className="flex items-center space-x-3">
                      <FileText className="w-8 h-8 text-primary" />
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          {document.title}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {document.size} • {document.type}
                        </p>
                      </div>
                    </div>
                    
                    <div className="flex items-center space-x-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          // View document logic
                        }}
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDownloadDocument(document.id)}
                      >
                        <Download className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="recipients" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Recipients ({envelope.recipients.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {envelope.recipients.map((recipient) => (
                  <div
                    key={recipient.id}
                    className="flex items-center justify-between p-4 border border-border rounded-lg"
                  >
                    <div className="flex items-center space-x-3">
                      <div className="flex items-center justify-center w-10 h-10 bg-primary text-primary-foreground rounded-full text-sm font-medium">
                        {recipient.order}
                      </div>
                      <div>
                        <div className="flex items-center space-x-2 mb-1">
                          <p className="text-sm font-medium text-foreground">
                            {recipient.name}
                          </p>
                          <Badge variant="outline">
                            {recipient.role}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mb-1">
                          {recipient.email}
                        </p>
                        <div className="flex items-center space-x-2">
                          {getRecipientStatusIcon(recipient.status)}
                          <span className="text-xs text-muted-foreground">
                            {recipient.status === 'signed' && recipient.signedAt
                              ? `Signed on ${formatDate(recipient.signedAt)}`
                              : recipient.status === 'viewed' && recipient.viewedAt
                              ? `Viewed on ${formatDate(recipient.viewedAt)}`
                              : recipient.status.charAt(0).toUpperCase() + recipient.status.slice(1)
                            }
                          </span>
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex items-center space-x-2">
                      {(recipient.status === 'sent' || recipient.status === 'viewed') && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleSendReminder(recipient.id)}
                          disabled={actionLoading}
                        >
                          <Mail className="w-4 h-4 mr-2" />
                          Send Reminder
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Audit Trail</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {envelope.auditTrail.map((activity) => (
                  <div
                    key={activity.id}
                    className="flex items-start space-x-4 p-4 border border-border rounded-lg"
                  >
                    <div className="flex items-center justify-center w-8 h-8 bg-muted rounded-full">
                      <Calendar className="w-4 h-4 text-muted-foreground" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-sm font-medium text-foreground">
                          {activity.action}
                        </p>
                        <span className="text-xs text-muted-foreground">
                          {formatDate(activity.timestamp)}
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground mb-1">
                        {activity.details}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        by {activity.actor}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}