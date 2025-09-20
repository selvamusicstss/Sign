import { Plus, Upload, Files, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';

const actions = [
  {
    title: 'Upload Document',
    description: 'Upload a new document for signing',
    icon: Upload,
    action: 'upload',
    className: 'btn-primary',
  },
  {
    title: 'Create from Template',
    description: 'Start with a pre-built template',
    icon: Files,
    action: 'template',
    className: 'btn-secondary',
  },
  {
    title: 'Send for Signature',
    description: 'Send document to recipients',
    icon: Users,
    action: 'send',
    className: 'btn-success',
  },
];

export default function QuickActions() {
  const handleAction = (action: string) => {
    console.log(`Executing action: ${action}`);
    // Here you would implement the actual navigation/modal opening logic
  };

  return (
    <div className="card-elevated p-6 mb-8">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-foreground mb-2">Quick Actions</h2>
        <p className="text-sm text-muted-foreground">
          Get started with common tasks
        </p>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {actions.map((action) => (
          <div
            key={action.action}
            className="p-4 rounded-lg border border-border hover:border-primary/50 transition-colors cursor-pointer group"
            onClick={() => handleAction(action.action)}
          >
            <div className="flex items-start space-x-3">
              <div className="p-2 rounded-lg bg-primary-light group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                <action.icon className="w-5 h-5 text-primary group-hover:text-primary-foreground" />
              </div>
              
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-medium text-foreground mb-1">
                  {action.title}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {action.description}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>
      
      <div className="mt-6 pt-4 border-t border-border">
        <Button className="w-full md:w-auto btn-primary">
          <Plus className="w-4 h-4 mr-2" />
          New Document
        </Button>
      </div>
    </div>
  );
}