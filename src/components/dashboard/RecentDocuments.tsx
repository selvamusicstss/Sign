import { FileText, Clock, CheckCircle, AlertCircle, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';

const documents = [
  {
    id: '1',
    title: 'Employment Agreement - Sarah Chen.pdf',
    status: 'completed',
    lastActivity: '45 minutes ago',
    recipients: ['sarah.chen@techcorp.com', 'hr@company.com'],
    progress: 100,
    fileSize: '2.4 MB',
    type: 'employment'
  },
  {
    id: '2',
    title: 'Vendor Contract - Microsoft Corp.pdf',
    status: 'pending',
    lastActivity: '3 hours ago',
    recipients: ['contracts@microsoft.com', 'legal@microsoft.com'],
    progress: 75,
    fileSize: '3.1 MB',
    type: 'vendor'
  },
  {
    id: '3',
    title: 'NDA - Startup Acquisition.pdf',
    status: 'pending',
    lastActivity: '1 day ago',
    recipients: ['ceo@startup.com', 'investors@vc.com'],
    progress: 25,
    fileSize: '1.8 MB',
    type: 'nda'
  },
  {
    id: '4',
    title: 'Service Agreement - CloudTech.pdf',
    status: 'draft',
    lastActivity: '2 days ago',
    recipients: [],
    progress: 0,
    fileSize: '2.7 MB',
    type: 'service'
  },
  {
    id: '5',
    title: 'Partnership Agreement - Global Systems.pdf',
    status: 'completed',
    lastActivity: '3 days ago',
    recipients: ['partnerships@globalsys.com', 'legal@globalsys.com'],
    progress: 100,
    fileSize: '4.2 MB',
    type: 'partnership'
  },
  {
    id: '6',
    title: 'Consulting Agreement - John Smith.pdf',
    status: 'pending',
    lastActivity: '4 days ago',
    recipients: ['john.smith@consultant.com'],
    progress: 60,
    fileSize: '1.9 MB',
    type: 'consulting'
  },
];

const getStatusIcon = (status: string) => {
  switch (status) {
    case 'completed':
      return <CheckCircle className="w-4 h-4 text-success" />;
    case 'pending':
      return <Clock className="w-4 h-4 text-warning" />;
    case 'draft':
      return <AlertCircle className="w-4 h-4 text-muted-foreground" />;
    default:
      return <FileText className="w-4 h-4 text-muted-foreground" />;
  }
};

const getStatusClass = (status: string) => {
  switch (status) {
    case 'completed':
      return 'status-completed';
    case 'pending':
      return 'status-pending';
    case 'draft':
      return 'status-draft';
    default:
      return 'status-draft';
  }
};

export default function RecentDocuments() {
  return (
    <div className="card-elevated">
      <div className="px-6 py-4 border-b border-border">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-foreground">Recent Documents</h2>
          <Button variant="ghost" size="sm">
            View All
          </Button>
        </div>
      </div>
      
      <div className="divide-y divide-border">
        {documents.map((doc) => (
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
                      {doc.status.charAt(0).toUpperCase() + doc.status.slice(1)}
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
              
              <Button variant="ghost" size="sm" className="ml-4">
                <Eye className="w-4 h-4" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}