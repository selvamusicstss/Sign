import { useState } from 'react';
import { Search, Filter, Plus, Grid, List, Eye, Copy, Edit, Trash2, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const templateCategories = [
  'All Templates',
  'Employment',
  'Legal Contracts',
  'NDAs',
  'Vendor Agreements',
  'Service Contracts',
  'Real Estate',
  'Healthcare',
  'Finance'
];

const templates = [
  {
    id: 'tmp-001',
    name: 'Employment Agreement Template',
    category: 'Employment',
    description: 'Standard employment contract with customizable terms and conditions',
    usageCount: 247,
    createdDate: '2024-01-10',
    lastModified: '2024-01-15',
    status: 'active',
    tags: ['HR', 'Employment', 'Standard'],
    fields: 12,
    isPopular: true,
    thumbnail: '/api/placeholder/300/200'
  },
  {
    id: 'tmp-002',
    name: 'Non-Disclosure Agreement (Mutual)',
    category: 'NDAs',
    description: 'Mutual NDA template for business partnerships and collaborations',
    usageCount: 189,
    createdDate: '2024-01-08',
    lastModified: '2024-01-12',
    status: 'active',
    tags: ['NDA', 'Legal', 'Partnership'],
    fields: 8,
    isPopular: true,
    thumbnail: '/api/placeholder/300/200'
  },
  {
    id: 'tmp-003',
    name: 'Service Agreement Template',
    category: 'Service Contracts',
    description: 'Professional services contract with scope, deliverables, and payment terms',
    usageCount: 156,
    createdDate: '2024-01-05',
    lastModified: '2024-01-14',
    status: 'active',
    tags: ['Services', 'Consulting', 'SOW'],
    fields: 15,
    isPopular: false,
    thumbnail: '/api/placeholder/300/200'
  },
  {
    id: 'tmp-004',
    name: 'Vendor Contract Template',
    category: 'Vendor Agreements',
    description: 'Comprehensive vendor agreement with SLA and compliance requirements',
    usageCount: 98,
    createdDate: '2024-01-03',
    lastModified: '2024-01-11',
    status: 'active',
    tags: ['Vendor', 'Procurement', 'SLA'],
    fields: 18,
    isPopular: false,
    thumbnail: '/api/placeholder/300/200'
  },
  {
    id: 'tmp-005',
    name: 'Consulting Agreement',
    category: 'Legal Contracts',
    description: 'Independent contractor agreement for consulting services',
    usageCount: 134,
    createdDate: '2023-12-28',
    lastModified: '2024-01-09',
    status: 'active',
    tags: ['Consulting', 'Independent', 'Contractor'],
    fields: 10,
    isPopular: true,
    thumbnail: '/api/placeholder/300/200'
  },
  {
    id: 'tmp-006',
    name: 'Partnership Agreement',
    category: 'Legal Contracts',
    description: 'Strategic partnership agreement with revenue sharing terms',
    usageCount: 67,
    createdDate: '2023-12-20',
    lastModified: '2024-01-06',
    status: 'draft',
    tags: ['Partnership', 'Strategic', 'Revenue'],
    fields: 20,
    isPopular: false,
    thumbnail: '/api/placeholder/300/200'
  }
];

export default function Templates() {
  const [selectedCategory, setSelectedCategory] = useState('All Templates');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredTemplates = templates.filter(template => {
    const matchesCategory = selectedCategory === 'All Templates' || template.category === selectedCategory;
    const matchesSearch = template.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         template.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const popularTemplates = templates.filter(t => t.isPopular);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground mb-2">Document Templates</h1>
          <p className="text-muted-foreground">
            Create documents faster with pre-built templates
          </p>
        </div>
        
        <Button className="btn-primary">
          <Plus className="w-4 h-4 mr-2" />
          Create Template
        </Button>
      </div>

      {/* Popular Templates */}
      <div className="card-elevated p-6">
        <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center">
          <Star className="w-5 h-5 text-primary mr-2" />
          Popular Templates
        </h2>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {popularTemplates.map((template) => (
            <div key={template.id} className="p-4 border border-border rounded-lg hover:border-primary/50 transition-colors">
              <div className="flex items-start justify-between mb-3">
                <h3 className="text-sm font-medium text-foreground line-clamp-2">
                  {template.name}
                </h3>
                <div className="flex items-center space-x-1 ml-2">
                  <Button variant="ghost" size="sm">
                    <Eye className="w-3 h-3" />
                  </Button>
                  <Button variant="ghost" size="sm">
                    <Copy className="w-3 h-3" />
                  </Button>
                </div>
              </div>
              <p className="text-xs text-muted-foreground mb-2 line-clamp-2">
                {template.description}
              </p>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{template.usageCount} uses</span>
                <span>{template.fields} fields</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Filters and Search */}
      <div className="card-elevated p-4">
        <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-center justify-between">
          <div className="flex-1 max-w-md">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
              <Input
                type="search"
                placeholder="Search templates..."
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
                variant={viewMode === 'grid' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setViewMode('grid')}
                className="rounded-r-none"
              >
                <Grid className="w-4 h-4" />
              </Button>
              <Button
                variant={viewMode === 'list' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setViewMode('list')}
                className="rounded-l-none"
              >
                <List className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
        
        {/* Category Pills */}
        <div className="flex flex-wrap gap-2 mt-4">
          {templateCategories.map((category) => (
            <Button
              key={category}
              variant={selectedCategory === category ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setSelectedCategory(category)}
              className="text-xs"
            >
              {category}
            </Button>
          ))}
        </div>
      </div>

      {/* Templates Grid/List */}
      <div className={viewMode === 'grid' 
        ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6' 
        : 'space-y-4'
      }>
        {filteredTemplates.map((template) => (
          <div key={template.id} className="card-elevated p-6 hover:scale-105 transition-transform duration-200">
            <div className="flex items-start justify-between mb-4">
              <div className="flex-1">
                <div className="flex items-center space-x-2 mb-2">
                  <h3 className="text-lg font-semibold text-foreground line-clamp-2">
                    {template.name}
                  </h3>
                  {template.isPopular && (
                    <Star className="w-4 h-4 text-primary fill-current" />
                  )}
                </div>
                <span className="inline-block px-2 py-1 bg-primary-light text-primary text-xs rounded-full mb-2">
                  {template.category}
                </span>
              </div>
              
              <div className="flex items-center space-x-1">
                <Button variant="ghost" size="sm">
                  <Eye className="w-4 h-4" />
                </Button>
                <Button variant="ghost" size="sm">
                  <Copy className="w-4 h-4" />
                </Button>
                <Button variant="ghost" size="sm">
                  <Edit className="w-4 h-4" />
                </Button>
                <Button variant="ghost" size="sm">
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
            
            <p className="text-sm text-muted-foreground mb-4 line-clamp-3">
              {template.description}
            </p>
            
            <div className="flex flex-wrap gap-1 mb-4">
              {template.tags.map((tag) => (
                <span key={tag} className="px-2 py-1 bg-muted text-muted-foreground text-xs rounded">
                  {tag}
                </span>
              ))}
            </div>
            
            <div className="grid grid-cols-2 gap-4 text-sm text-muted-foreground mb-4">
              <div>
                <span className="block font-medium text-foreground">{template.usageCount}</span>
                <span>Times used</span>
              </div>
              <div>
                <span className="block font-medium text-foreground">{template.fields}</span>
                <span>Form fields</span>
              </div>
            </div>
            
            <div className="flex items-center justify-between text-xs text-muted-foreground border-t border-border pt-4">
              <span>Modified {new Date(template.lastModified).toLocaleDateString()}</span>
              <span className={`px-2 py-1 rounded-full text-xs ${
                template.status === 'active' 
                  ? 'bg-success-light text-success' 
                  : 'bg-warning-light text-warning'
              }`}>
                {template.status}
              </span>
            </div>
            
            <Button className="w-full btn-primary mt-4">
              Use Template
            </Button>
          </div>
        ))}
      </div>

      {filteredTemplates.length === 0 && (
        <div className="text-center py-12">
          <Search className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-medium text-foreground mb-2">No templates found</h3>
          <p className="text-muted-foreground mb-4">
            Try adjusting your search or category filters
          </p>
          <Button className="btn-primary">
            <Plus className="w-4 h-4 mr-2" />
            Create New Template
          </Button>
        </div>
      )}
    </div>
  );
}