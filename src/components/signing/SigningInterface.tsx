import React, { useState, useRef, useEffect } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { 
  FileText, 
  Signature, 
  Calendar, 
  Type, 
  CheckSquare, 
  User, 
  Mail, 
  Phone, 
  MapPin,
  Save,
  Send,
  Download,
  Eye,
  EyeOff,
  Trash2,
  RotateCcw,
  Check,
  X,
  Clock,
  AlertCircle,
  Info,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface SignatureField {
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
}

interface Recipient {
  id: string;
  name: string;
  email: string;
  role: 'signer' | 'viewer' | 'approver';
  status: 'pending' | 'signed' | 'declined';
  signedAt?: string;
}

interface Document {
  id: string;
  name: string;
  url: string;
  pages: number;
}

interface Envelope {
  id: string;
  title: string;
  status: 'draft' | 'sent' | 'in_progress' | 'completed' | 'declined' | 'expired';
  documents: Document[];
  recipients: Recipient[];
  fields: SignatureField[];
  currentRecipientId?: string;
  message?: string;
  createdAt: string;
  completedAt?: string;
}

const SigningInterface: React.FC = () => {
  const { id, token } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [envelope, setEnvelope] = useState<Envelope | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isSigning, setIsSigning] = useState(false);
  const [selectedField, setSelectedField] = useState<SignatureField | null>(null);
  const [signatureData, setSignatureData] = useState<string>('');
  const [showSignatureDialog, setShowSignatureDialog] = useState(false);
  const [currentRecipient, setCurrentRecipient] = useState<Recipient | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const documentRef = useRef<HTMLDivElement>(null);
  const isDrawing = useRef(false);

  // Mock data for development
  useEffect(() => {
    const mockEnvelope: Envelope = {
      id: id || 'mock-envelope-1',
      title: 'Employment Contract - John Doe',
      status: 'in_progress',
      documents: [
        {
          id: 'doc-1',
          name: 'Employment_Contract.pdf',
          url: '/api/documents/doc-1/preview',
          pages: 3
        }
      ],
      recipients: [
        {
          id: 'recipient-1',
          name: 'John Doe',
          email: 'john.doe@example.com',
          role: 'signer',
          status: 'pending'
        },
        {
          id: 'recipient-2',
          name: 'HR Manager',
          email: 'hr@company.com',
          role: 'signer',
          status: 'pending'
        }
      ],
      fields: [
        {
          id: 'field-1',
          type: 'signature',
          x: 100,
          y: 200,
          width: 200,
          height: 60,
          page: 1,
          required: true,
          recipientId: 'recipient-1'
        },
        {
          id: 'field-2',
          type: 'date',
          x: 350,
          y: 200,
          width: 120,
          height: 30,
          page: 1,
          required: true,
          recipientId: 'recipient-1'
        },
        {
          id: 'field-3',
          type: 'text',
          x: 100,
          y: 300,
          width: 200,
          height: 30,
          page: 1,
          required: true,
          recipientId: 'recipient-1'
        }
      ],
      currentRecipientId: 'recipient-1',
      message: 'Please review and sign the employment contract.',
      createdAt: new Date().toISOString()
    };

    setEnvelope(mockEnvelope);
    setCurrentRecipient(mockEnvelope.recipients[0]);
    setIsLoading(false);
  }, [id]);

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    
    isDrawing.current = true;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing.current || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#000';
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (!isDrawing.current) return;
    isDrawing.current = false;
    
    if (canvasRef.current) {
      setSignatureData(canvasRef.current.toDataURL());
    }
  };

  const clearSignature = () => {
    if (!canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setSignatureData('');
  };

  const applySignature = () => {
    if (!selectedField || !signatureData) return;

    setEnvelope(prev => {
      if (!prev) return prev;
      
      return {
        ...prev,
        fields: prev.fields.map(field => 
          field.id === selectedField.id 
            ? { ...field, value: signatureData, signed: true }
            : field
        )
      };
    });

    setShowSignatureDialog(false);
    setSelectedField(null);
    setSignatureData('');
    clearSignature();

    toast({
      title: "Signature Applied",
      description: "Your signature has been applied to the document.",
    });
  };

  const handleFieldClick = (field: SignatureField) => {
    if (field.recipientId !== currentRecipient?.id) {
      toast({
        title: "Access Denied",
        description: "You can only sign fields assigned to you.",
        variant: "destructive"
      });
      return;
    }

    setSelectedField(field);
    
    if (field.type === 'signature') {
      setShowSignatureDialog(true);
    } else if (field.type === 'date') {
      const today = new Date().toLocaleDateString();
      setEnvelope(prev => {
        if (!prev) return prev;
        
        return {
          ...prev,
          fields: prev.fields.map(f => 
            f.id === field.id 
              ? { ...f, value: today, signed: true }
              : f
          )
        };
      });
    }
  };

  const completeSignature = async () => {
    if (!envelope || !currentRecipient) return;

    const requiredFields = envelope.fields.filter(
      field => field.required && field.recipientId === currentRecipient.id
    );
    
    const unSignedFields = requiredFields.filter(field => !field.signed);
    
    if (unSignedFields.length > 0) {
      toast({
        title: "Incomplete Signature",
        description: `Please complete all required fields (${unSignedFields.length} remaining).`,
        variant: "destructive"
      });
      return;
    }

    setIsSigning(true);

    try {
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 2000));

      toast({
        title: "Document Signed Successfully",
        description: "Your signature has been recorded and the document is now complete.",
      });

      // Navigate back or to success page
      navigate('/app/dashboard');
    } catch (error) {
      toast({
        title: "Signing Failed",
        description: "There was an error completing your signature. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsSigning(false);
    }
  };

  const getFieldIcon = (type: SignatureField['type']) => {
    switch (type) {
      case 'signature': return <Signature className="w-4 h-4" />;
      case 'text': return <Type className="w-4 h-4" />;
      case 'date': return <Calendar className="w-4 h-4" />;
      case 'checkbox': return <CheckSquare className="w-4 h-4" />;
      case 'initial': return <User className="w-4 h-4" />;
      default: return <FileText className="w-4 h-4" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-green-100 text-green-800';
      case 'in_progress': return 'bg-blue-100 text-blue-800';
      case 'pending': return 'bg-yellow-100 text-yellow-800';
      case 'declined': return 'bg-red-100 text-red-800';
      case 'expired': return 'bg-gray-100 text-gray-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading document...</p>
        </div>
      </div>
    );
  }

  if (!envelope) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Alert className="max-w-md">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Document not found or access denied.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const currentPageFields = envelope.fields.filter(field => field.page === currentPage);
  const completedFields = envelope.fields.filter(field => field.signed && field.recipientId === currentRecipient?.id).length;
  const totalFields = envelope.fields.filter(field => field.recipientId === currentRecipient?.id).length;
  const progress = totalFields > 0 ? (completedFields / totalFields) * 100 : 0;

  return (
    <div className="h-screen flex flex-col bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <div>
              <h1 className="text-xl font-semibold text-gray-900">{envelope.title}</h1>
              <div className="flex items-center space-x-2 mt-1">
                <Badge className={getStatusColor(envelope.status)}>
                  {envelope.status.replace('_', ' ').toUpperCase()}
                </Badge>
                {currentRecipient && (
                  <span className="text-sm text-gray-600">
                    Signing as: {currentRecipient.name}
                  </span>
                )}
              </div>
            </div>
          </div>
          
          <div className="flex items-center space-x-3">
            <div className="text-right">
              <div className="text-sm font-medium text-gray-900">
                Progress: {completedFields}/{totalFields} fields
              </div>
              <Progress value={progress} className="w-32 mt-1" />
            </div>
            
            <Button
              onClick={completeSignature}
              disabled={isSigning || progress < 100}
              className="bg-green-600 hover:bg-green-700"
            >
              {isSigning ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                  Signing...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 mr-2" />
                  Complete Signature
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      <div className="flex-1 flex">
        {/* Sidebar */}
        <div className="w-80 bg-white border-r flex flex-col">
          <div className="p-4 border-b">
            <h3 className="font-medium text-gray-900 mb-3">Document Fields</h3>
            <div className="space-y-2">
              {envelope.fields
                .filter(field => field.recipientId === currentRecipient?.id)
                .map((field) => (
                <div
                  key={field.id}
                  className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                    field.signed 
                      ? 'bg-green-50 border-green-200' 
                      : selectedField?.id === field.id
                      ? 'bg-blue-50 border-blue-200'
                      : 'bg-gray-50 border-gray-200 hover:bg-gray-100'
                  }`}
                  onClick={() => handleFieldClick(field)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      {getFieldIcon(field.type)}
                      <span className="text-sm font-medium capitalize">
                        {field.type}
                      </span>
                      {field.required && (
                        <span className="text-red-500 text-xs">*</span>
                      )}
                    </div>
                    {field.signed && (
                      <Check className="w-4 h-4 text-green-600" />
                    )}
                  </div>
                  {field.value && field.type === 'text' && (
                    <div className="mt-2 text-xs text-gray-600 truncate">
                      {field.value}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 border-b">
            <h3 className="font-medium text-gray-900 mb-3">Recipients</h3>
            <div className="space-y-2">
              {envelope.recipients.map((recipient) => (
                <div key={recipient.id} className="flex items-center space-x-3 p-2 rounded-lg bg-gray-50">
                  <div className="flex-shrink-0">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium ${
                      recipient.status === 'signed' 
                        ? 'bg-green-100 text-green-800'
                        : recipient.id === currentRecipient?.id
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-gray-100 text-gray-800'
                    }`}>
                      {recipient.name.charAt(0)}
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-gray-900 truncate">
                      {recipient.name}
                    </div>
                    <div className="text-xs text-gray-500 truncate">
                      {recipient.email}
                    </div>
                  </div>
                  <Badge variant="outline" className="text-xs">
                    {recipient.status}
                  </Badge>
                </div>
              ))}
            </div>
          </div>

          {envelope.message && (
            <div className="p-4">
              <h3 className="font-medium text-gray-900 mb-2">Message</h3>
              <p className="text-sm text-gray-600">{envelope.message}</p>
            </div>
          )}
        </div>

        {/* Document Viewer */}
        <div className="flex-1 flex flex-col">
          {/* Document Controls */}
          <div className="bg-white border-b px-4 py-3 flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                  disabled={currentPage === 1}
                >
                  Previous
                </Button>
                <span className="text-sm text-gray-600">
                  Page {currentPage} of {envelope.documents[0]?.pages || 1}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(Math.min(envelope.documents[0]?.pages || 1, currentPage + 1))}
                  disabled={currentPage === (envelope.documents[0]?.pages || 1)}
                >
                  Next
                </Button>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setZoom(Math.max(0.5, zoom - 0.1))}
              >
                <ZoomOut className="w-4 h-4" />
              </Button>
              <span className="text-sm text-gray-600 min-w-[60px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setZoom(Math.min(2, zoom + 0.1))}
              >
                <ZoomIn className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {/* Document Content */}
          <div className="flex-1 overflow-auto bg-gray-100 p-4">
            <div className="max-w-4xl mx-auto">
              <div 
                ref={documentRef}
                className="relative bg-white shadow-lg"
                style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
              >
                {/* Document placeholder - in real app, this would be PDF viewer */}
                <div className="w-full h-[1000px] bg-white border relative">
                  <div className="absolute inset-0 flex items-center justify-center text-gray-400">
                    <div className="text-center">
                      <FileText className="w-16 h-16 mx-auto mb-4" />
                      <p>Document Preview</p>
                      <p className="text-sm">Page {currentPage}</p>
                    </div>
                  </div>

                  {/* Render signature fields for current page */}
                  {currentPageFields.map((field) => (
                    <div
                      key={field.id}
                      className={`absolute border-2 cursor-pointer transition-all ${
                        field.signed
                          ? 'border-green-500 bg-green-50'
                          : field.recipientId === currentRecipient?.id
                          ? 'border-blue-500 bg-blue-50 hover:bg-blue-100'
                          : 'border-gray-300 bg-gray-50'
                      }`}
                      style={{
                        left: field.x,
                        top: field.y,
                        width: field.width,
                        height: field.height,
                      }}
                      onClick={() => handleFieldClick(field)}
                    >
                      <div className="flex items-center justify-center h-full text-xs font-medium">
                        {field.signed ? (
                          field.type === 'signature' ? (
                            <img src={field.value} alt="Signature" className="max-w-full max-h-full" />
                          ) : (
                            <span className="text-green-700">{field.value}</span>
                          )
                        ) : (
                          <div className="flex items-center space-x-1 text-gray-600">
                            {getFieldIcon(field.type)}
                            <span className="capitalize">{field.type}</span>
                            {field.required && <span className="text-red-500">*</span>}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Signature Dialog */}
      <Dialog open={showSignatureDialog} onOpenChange={setShowSignatureDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add Your Signature</DialogTitle>
          </DialogHeader>
          
          <Tabs defaultValue="draw" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="draw">Draw</TabsTrigger>
              <TabsTrigger value="type">Type</TabsTrigger>
            </TabsList>
            
            <TabsContent value="draw" className="space-y-4">
              <div className="border rounded-lg p-4 bg-gray-50">
                <canvas
                  ref={canvasRef}
                  width={600}
                  height={200}
                  className="border bg-white cursor-crosshair w-full"
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                />
              </div>
              
              <div className="flex justify-between">
                <Button variant="outline" onClick={clearSignature}>
                  <RotateCcw className="w-4 h-4 mr-2" />
                  Clear
                </Button>
                
                <div className="space-x-2">
                  <Button variant="outline" onClick={() => setShowSignatureDialog(false)}>
                    Cancel
                  </Button>
                  <Button onClick={applySignature} disabled={!signatureData}>
                    Apply Signature
                  </Button>
                </div>
              </div>
            </TabsContent>
            
            <TabsContent value="type" className="space-y-4">
              <div className="space-y-4">
                <div>
                  <Label htmlFor="typed-signature">Type your signature</Label>
                  <Input
                    id="typed-signature"
                    placeholder="Enter your full name"
                    className="text-2xl font-script"
                    style={{ fontFamily: 'cursive' }}
                  />
                </div>
                
                <div className="flex justify-end space-x-2">
                  <Button variant="outline" onClick={() => setShowSignatureDialog(false)}>
                    Cancel
                  </Button>
                  <Button onClick={applySignature}>
                    Apply Signature
                  </Button>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SigningInterface;