import { useState } from 'react';
import { Search, Filter, Plus, Grid, List } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import DocumentUpload from '@/components/documents/DocumentUpload';
import DocumentList from '@/components/documents/DocumentList';

export default function Documents() {
  const [showUpload, setShowUpload] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground mb-2">Documents</h1>
          <p className="text-muted-foreground">
            Manage and track all your documents in one place
          </p>
        </div>
        
        <Button 
          className="btn-primary"
          onClick={() => setShowUpload(!showUpload)}
        >
          <Plus className="w-4 h-4 mr-2" />
          Upload Document
        </Button>
      </div>

      {/* Upload Section */}
      {showUpload && (
        <div className="animate-slide-up">
          <DocumentUpload />
        </div>
      )}

      {/* Filters and Search */}
      <div className="card-elevated p-4">
        <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
          <div className="flex-1 max-w-md">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
              <Input
                type="search"
                placeholder="Search documents..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>
          
          <div className="flex items-center space-x-2">
            <Button variant="ghost" size="sm">
              <Filter className="w-4 h-4 mr-2" />
              Filters
            </Button>
            
            <div className="flex border border-border rounded-lg">
              <Button
                variant={viewMode === 'list' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setViewMode('list')}
                className="rounded-r-none"
              >
                <List className="w-4 h-4" />
              </Button>
              <Button
                variant={viewMode === 'grid' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setViewMode('grid')}
                className="rounded-l-none"
              >
                <Grid className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
        
        {/* Status Filter Pills */}
        <div className="flex flex-wrap gap-2 mt-4">
          <Button 
            variant={statusFilter === '' ? 'default' : 'ghost'} 
            size="sm"
            onClick={() => setStatusFilter('')}
          >
            All
          </Button>
          <Button 
            variant={statusFilter === 'completed' ? 'default' : 'ghost'} 
            size="sm"
            onClick={() => setStatusFilter('completed')}
          >
            Completed
          </Button>
          <Button 
            variant={statusFilter === 'in_progress' ? 'default' : 'ghost'} 
            size="sm"
            onClick={() => setStatusFilter('in_progress')}
          >
            In Progress
          </Button>
          <Button 
            variant={statusFilter === 'sent' ? 'default' : 'ghost'} 
            size="sm"
            onClick={() => setStatusFilter('sent')}
          >
            Sent
          </Button>
          <Button 
            variant={statusFilter === 'draft' ? 'default' : 'ghost'} 
            size="sm"
            onClick={() => setStatusFilter('draft')}
          >
            Draft
          </Button>
        </div>
      </div>

      {/* Documents List */}
      <div>
        <DocumentList 
          searchQuery={searchQuery}
          statusFilter={statusFilter}
          viewMode={viewMode}
        />
      </div>

      {/* Empty State (when no documents) */}
      {/* <div className="text-center py-12">
        <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
        <h3 className="text-lg font-medium text-foreground mb-2">No documents yet</h3>
        <p className="text-muted-foreground mb-4">
          Upload your first document to get started with electronic signatures
        </p>
        <Button className="btn-primary">
          <Plus className="w-4 h-4 mr-2" />
          Upload Document
        </Button>
      </div> */}
    </div>
  );
}