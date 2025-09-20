import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { 
  ArrowLeft, 
  Plus, 
  X, 
  Mail, 
  User, 
  FileText, 
  Send,
  Save,
  Eye
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useApi } from '@/hooks/useApi';
import { useToast } from '@/hooks/use-toast';

interface Recipient {
  id: string;
  email: string;
  name: string;
  role: 'signer' | 'cc' | 'approver';
  order: number;
}

interface Document {
  id: string;
  title: string;
  size: string;
  type: string;
}

export default function CreateEnvelope() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { api } = useApi();
  const { toast } = useToast();

  const [envelopeTitle, setEnvelopeTitle] = useState('');
  const [envelopeMessage, setEnvelopeMessage] = useState('');
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state for adding recipients
  const [newRecipient, setNewRecipient] = useState({
    email: '',
    name: '',
    role: 'signer' as const,
  });

  useEffect(() => {
    // Load documents from URL params if provided
    const documentIds = searchParams.get('documents');
    if (documentIds) {
      loadDocuments(documentIds.split(','));
    }
  }, [searchParams]);

  const loadDocuments = async (documentIds: string[]) => {
    try {
      setLoading(true);
      const promises = documentIds.map(id => api.get(`/documents/${id}`));
      const responses = await Promise.all(promises);
      
      const loadedDocs: Document[] = responses.map(response => ({
        id: response.data.id,
        title: response.data.title,
        size: response.data.size,
        type: response.data.type,
      }));
      
      setDocuments(loadedDocs);
      
      // Set default envelope title from first document
      if (loadedDocs.length > 0) {
        setEnvelopeTitle(loadedDocs[0].title.replace(/\.[^/.]+$/, ''));
      }
    } catch (error) {
      console.error('Failed to load documents:', error);
      toast({
        title: 'Error',
        description: 'Failed to load documents. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const addRecipient = () => {
    if (!newRecipient.email || !newRecipient.name) {
      toast({
        title: 'Validation Error',
        description: 'Please enter both email and name for the recipient.',
        variant: 'destructive',
      });
      return;
    }

    // Check for duplicate emails
    if (recipients.some(r => r.email === newRecipient.email)) {
      toast({
        title: 'Duplicate Email',
        description: 'This email address has already been added.',
        variant: 'destructive',
      });
      return;
    }

    const recipient: Recipient = {
      id: Math.random().toString(36).substr(2, 9),
      email: newRecipient.email,
      name: newRecipient.name,
      role: newRecipient.role,
      order: recipients.length + 1,
    };

    setRecipients([...recipients, recipient]);
    setNewRecipient({ email: '', name: '', role: 'signer' });
  };

  const removeRecipient = (id: string) => {
    setRecipients(recipients.filter(r => r.id !== id));
  };

  const moveRecipient = (id: string, direction: 'up' | 'down') => {
    const index = recipients.findIndex(r => r.id === id);
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === recipients.length - 1)
    ) {
      return;
    }

    const newRecipients = [...recipients];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    
    [newRecipients[index], newRecipients[targetIndex]] = 
    [newRecipients[targetIndex], newRecipients[index]];
    
    // Update order numbers
    newRecipients.forEach((recipient, idx) => {
      recipient.order = idx + 1;
    });

    setRecipients(newRecipients);
  };

  const saveAsDraft = async () => {
    if (!envelopeTitle.trim()) {
      toast({
        title: 'Validation Error',
        description: 'Please enter an envelope title.',
        variant: 'destructive',
      });
      return;
    }

    if (documents.length === 0) {
      toast({
        title: 'Validation Error',
        description: 'Please add at least one document.',
        variant: 'destructive',
      });
      return;
    }

    try {
      setSaving(true);
      
      const envelopeData = {
        title: envelopeTitle,
        message: envelopeMessage,
        documents: documents.map(d => d.id),
        recipients: recipients.map(r => ({
          email: r.email,
          name: r.name,
          role: r.role,
          order: r.order,
        })),
        status: 'draft',
      };

      const response = await api.post('/envelopes', envelopeData);
      
      toast({
        title: 'Draft Saved',
        description: 'Your envelope has been saved as a draft.',
      });

      navigate(`/app/envelopes/${response.data.id}`);
    } catch (error: any) {
      console.error('Failed to save draft:', error);
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Failed to save draft. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const sendForSignature = async () => {
    if (!envelopeTitle.trim()) {
      toast({
        title: 'Validation Error',
        description: 'Please enter an envelope title.',
        variant: 'destructive',
      });
      return;
    }

    if (documents.length === 0) {
      toast({
        title: 'Validation Error',
        description: 'Please add at least one document.',
        variant: 'destructive',
      });
      return;
    }

    if (recipients.length === 0) {
      toast({
        title: 'Validation Error',
        description: 'Please add at least one recipient.',
        variant: 'destructive',
      });
      return;
    }

    try {
      setSaving(true);
      
      const envelopeData = {
        title: envelopeTitle,
        message: envelopeMessage,
        documents: documents.map(d => d.id),
        recipients: recipients.map(r => ({
          email: r.email,
          name: r.name,
          role: r.role,
          order: r.order,
        })),
        status: 'sent',
      };

      const response = await api.post('/envelopes', envelopeData);
      
      toast({
        title: 'Envelope Sent',
        description: 'Your envelope has been sent for signature.',
      });

      navigate(`/app/envelopes/${response.data.id}`);
    } catch (error: any) {
      console.error('Failed to send envelope:', error);
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Failed to send envelope. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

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
            <h1 className="text-3xl font-bold text-foreground">Create Envelope</h1>
            <p className="text-muted-foreground">
              Add recipients and send documents for signature
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <Button
            variant="outline"
            onClick={saveAsDraft}
            disabled={saving || loading}
          >
            <Save className="w-4 h-4 mr-2" />
            Save Draft
          </Button>
          <Button
            className="btn-primary"
            onClick={sendForSignature}
            disabled={saving || loading || recipients.length === 0}
          >
            <Send className="w-4 h-4 mr-2" />
            Send for Signature
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Envelope Details */}
          <Card>
            <CardHeader>
              <CardTitle>Envelope Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="title">Envelope Title *</Label>
                <Input
                  id="title"
                  value={envelopeTitle}
                  onChange={(e) => setEnvelopeTitle(e.target.value)}
                  placeholder="Enter envelope title"
                  className="mt-1"
                />
              </div>
              
              <div>
                <Label htmlFor="message">Message to Recipients</Label>
                <Textarea
                  id="message"
                  value={envelopeMessage}
                  onChange={(e) => setEnvelopeMessage(e.target.value)}
                  placeholder="Enter a message for your recipients (optional)"
                  className="mt-1"
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>

          {/* Documents */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                Documents ({documents.length})
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate('/app/documents')}
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Documents
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {documents.length === 0 ? (
                <div className="text-center py-8">
                  <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground mb-4">No documents added yet</p>
                  <Button
                    variant="outline"
                    onClick={() => navigate('/app/documents')}
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Add Documents
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  {documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between p-3 border border-border rounded-lg"
                    >
                      <div className="flex items-center space-x-3">
                        <FileText className="w-5 h-5 text-primary" />
                        <div>
                          <p className="text-sm font-medium text-foreground">
                            {doc.title}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {doc.size} • {doc.type}
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          // Remove document logic would go here
                        }}
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recipients */}
          <Card>
            <CardHeader>
              <CardTitle>Recipients ({recipients.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Add Recipient Form */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 p-4 border border-dashed border-border rounded-lg">
                <div>
                  <Label htmlFor="recipient-name" className="text-xs">Name</Label>
                  <Input
                    id="recipient-name"
                    value={newRecipient.name}
                    onChange={(e) => setNewRecipient({ ...newRecipient, name: e.target.value })}
                    placeholder="Full name"
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="recipient-email" className="text-xs">Email</Label>
                  <Input
                    id="recipient-email"
                    type="email"
                    value={newRecipient.email}
                    onChange={(e) => setNewRecipient({ ...newRecipient, email: e.target.value })}
                    placeholder="email@example.com"
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="recipient-role" className="text-xs">Role</Label>
                  <select
                    id="recipient-role"
                    value={newRecipient.role}
                    onChange={(e) => setNewRecipient({ ...newRecipient, role: e.target.value as any })}
                    className="mt-1 w-full px-3 py-2 border border-border rounded-md text-sm"
                  >
                    <option value="signer">Signer</option>
                    <option value="cc">CC</option>
                    <option value="approver">Approver</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <Button
                    onClick={addRecipient}
                    className="w-full"
                    disabled={!newRecipient.email || !newRecipient.name}
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Add
                  </Button>
                </div>
              </div>

              {/* Recipients List */}
              {recipients.length === 0 ? (
                <div className="text-center py-8">
                  <User className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">No recipients added yet</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {recipients.map((recipient, index) => (
                    <div
                      key={recipient.id}
                      className="flex items-center justify-between p-3 border border-border rounded-lg"
                    >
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
                      
                      <div className="flex items-center space-x-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => moveRecipient(recipient.id, 'up')}
                          disabled={index === 0}
                        >
                          ↑
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => moveRecipient(recipient.id, 'down')}
                          disabled={index === recipients.length - 1}
                        >
                          ↓
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeRecipient(recipient.id)}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Preview */}
          <Card>
            <CardHeader>
              <CardTitle>Preview</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label className="text-xs text-muted-foreground">Title</Label>
                <p className="text-sm font-medium">
                  {envelopeTitle || 'Untitled Envelope'}
                </p>
              </div>
              
              <div>
                <Label className="text-xs text-muted-foreground">Documents</Label>
                <p className="text-sm">
                  {documents.length} document{documents.length !== 1 ? 's' : ''}
                </p>
              </div>
              
              <div>
                <Label className="text-xs text-muted-foreground">Recipients</Label>
                <p className="text-sm">
                  {recipients.length} recipient{recipients.length !== 1 ? 's' : ''}
                </p>
              </div>
              
              {envelopeMessage && (
                <div>
                  <Label className="text-xs text-muted-foreground">Message</Label>
                  <p className="text-sm text-muted-foreground">
                    {envelopeMessage.substring(0, 100)}
                    {envelopeMessage.length > 100 ? '...' : ''}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Tips */}
          <Card>
            <CardHeader>
              <CardTitle>Tips</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <div className="flex items-start space-x-2">
                <Mail className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <p>Recipients will receive an email invitation to sign</p>
              </div>
              <div className="flex items-start space-x-2">
                <User className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <p>Set the signing order by arranging recipients</p>
              </div>
              <div className="flex items-start space-x-2">
                <FileText className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <p>You can add signature fields after creating the envelope</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}