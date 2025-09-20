import { useState } from 'react';
import { BarChart3, TrendingUp, Download, Calendar, Filter, Users, FileText, Clock, CheckCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

const reportData = {
  overview: {
    totalDocuments: 1247,
    completedDocuments: 1198,
    pendingDocuments: 34,
    draftDocuments: 15,
    completionRate: 96.2,
    averageSigningTime: '2.3 days',
    totalSignatures: 2891,
    activeUsers: 45
  },
  monthlyStats: [
    { month: 'Jan', documents: 98, completed: 94, pending: 4 },
    { month: 'Feb', documents: 112, completed: 108, pending: 4 },
    { month: 'Mar', documents: 134, completed: 128, pending: 6 },
    { month: 'Apr', documents: 145, completed: 140, pending: 5 },
    { month: 'May', documents: 167, completed: 161, pending: 6 },
    { month: 'Jun', documents: 189, completed: 182, pending: 7 },
    { month: 'Jul', documents: 203, completed: 196, pending: 7 },
    { month: 'Aug', documents: 178, completed: 173, pending: 5 },
    { month: 'Sep', documents: 156, completed: 150, pending: 6 },
    { month: 'Oct', documents: 142, completed: 138, pending: 4 },
    { month: 'Nov', documents: 123, completed: 118, pending: 5 },
    { month: 'Dec', documents: 89, completed: 86, pending: 3 }
  ],
  topUsers: [
    { name: 'Alexandra Johnson', email: 'alex@company.com', documents: 89, signatures: 156 },
    { name: 'Michael Chen', email: 'michael@company.com', documents: 67, signatures: 134 },
    { name: 'Sarah Wilson', email: 'sarah@company.com', documents: 54, signatures: 98 },
    { name: 'David Brown', email: 'david@company.com', documents: 43, signatures: 87 },
    { name: 'Lisa Garcia', email: 'lisa@company.com', documents: 39, signatures: 76 }
  ],
  documentTypes: [
    { type: 'Employment Agreements', count: 234, percentage: 18.8 },
    { type: 'NDAs', count: 189, percentage: 15.2 },
    { type: 'Service Contracts', count: 167, percentage: 13.4 },
    { type: 'Vendor Agreements', count: 143, percentage: 11.5 },
    { type: 'Partnership Agreements', count: 98, percentage: 7.9 },
    { type: 'Other', count: 416, percentage: 33.4 }
  ],
  recentActivity: [
    {
      type: 'document_completed',
      description: 'Employment Agreement completed by Sarah Chen',
      timestamp: '2024-01-15T14:30:00Z',
      user: 'Sarah Chen'
    },
    {
      type: 'document_sent',
      description: 'Vendor Contract sent to Microsoft Corp',
      timestamp: '2024-01-15T11:45:00Z',
      user: 'Alexandra Johnson'
    },
    {
      type: 'template_used',
      description: 'NDA template used for Startup Acquisition',
      timestamp: '2024-01-15T09:20:00Z',
      user: 'Michael Chen'
    },
    {
      type: 'user_invited',
      description: 'New user invited to Legal Department',
      timestamp: '2024-01-14T16:15:00Z',
      user: 'David Brown'
    }
  ]
};

export default function Reports() {
  const [dateRange, setDateRange] = useState('last-30-days');
  const [selectedMetric, setSelectedMetric] = useState('documents');

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground mb-2">Analytics & Reports</h1>
          <p className="text-muted-foreground">
            Track your document signing performance and user engagement
          </p>
        </div>
        
        <div className="flex items-center space-x-2">
          <Button variant="ghost" size="sm">
            <Filter className="w-4 h-4 mr-2" />
            Filters
          </Button>
          <Button className="btn-primary">
            <Download className="w-4 h-4 mr-2" />
            Export Report
          </Button>
        </div>
      </div>

      {/* Date Range Selector */}
      <div className="card-elevated p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Calendar className="w-5 h-5 text-muted-foreground" />
            <span className="text-sm font-medium text-foreground">Date Range:</span>
            <div className="flex space-x-2">
              {['last-7-days', 'last-30-days', 'last-90-days', 'year-to-date'].map((range) => (
                <Button
                  key={range}
                  variant={dateRange === range ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setDateRange(range)}
                  className="text-xs"
                >
                  {range.replace('-', ' ').replace(/\b\w/g, l => l.toUpperCase())}
                </Button>
              ))}
            </div>
          </div>
          
          <Button variant="ghost" size="sm">
            Custom Range
          </Button>
        </div>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="card-elevated p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground mb-1">Total Documents</p>
              <p className="text-3xl font-bold text-foreground">{reportData.overview.totalDocuments.toLocaleString()}</p>
              <p className="text-sm text-success mt-1">+23% from last month</p>
            </div>
            <div className="p-3 rounded-lg bg-primary-light">
              <FileText className="w-6 h-6 text-primary" />
            </div>
          </div>
        </div>

        <div className="card-elevated p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground mb-1">Completion Rate</p>
              <p className="text-3xl font-bold text-foreground">{reportData.overview.completionRate}%</p>
              <p className="text-sm text-success mt-1">+2.1% from last month</p>
            </div>
            <div className="p-3 rounded-lg bg-success-light">
              <CheckCircle className="w-6 h-6 text-success" />
            </div>
          </div>
        </div>

        <div className="card-elevated p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground mb-1">Avg. Signing Time</p>
              <p className="text-3xl font-bold text-foreground">{reportData.overview.averageSigningTime}</p>
              <p className="text-sm text-success mt-1">-0.3 days faster</p>
            </div>
            <div className="p-3 rounded-lg bg-warning-light">
              <Clock className="w-6 h-6 text-warning" />
            </div>
          </div>
        </div>

        <div className="card-elevated p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground mb-1">Active Users</p>
              <p className="text-3xl font-bold text-foreground">{reportData.overview.activeUsers}</p>
              <p className="text-sm text-success mt-1">+8 new users</p>
            </div>
            <div className="p-3 rounded-lg bg-primary-light">
              <Users className="w-6 h-6 text-primary" />
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Trends Chart */}
        <div className="card-elevated p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold text-foreground">Monthly Document Trends</h2>
            <div className="flex space-x-2">
              {['documents', 'completed', 'pending'].map((metric) => (
                <Button
                  key={metric}
                  variant={selectedMetric === metric ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setSelectedMetric(metric)}
                  className="text-xs"
                >
                  {metric.charAt(0).toUpperCase() + metric.slice(1)}
                </Button>
              ))}
            </div>
          </div>
          
          <div className="h-64 flex items-end justify-between space-x-2">
            {reportData.monthlyStats.map((stat, index) => (
              <div key={stat.month} className="flex-1 flex flex-col items-center">
                <div 
                  className="w-full bg-primary rounded-t-sm mb-2 transition-all duration-300 hover:bg-primary-hover"
                  style={{ 
                    height: `${(stat[selectedMetric as keyof typeof stat] as number / Math.max(...reportData.monthlyStats.map(s => s[selectedMetric as keyof typeof s] as number))) * 200}px` 
                  }}
                ></div>
                <span className="text-xs text-muted-foreground">{stat.month}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Document Types Distribution */}
        <div className="card-elevated p-6">
          <h2 className="text-lg font-semibold text-foreground mb-6">Document Types</h2>
          
          <div className="space-y-4">
            {reportData.documentTypes.map((docType, index) => (
              <div key={docType.type}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-foreground">{docType.type}</span>
                  <div className="text-right">
                    <span className="text-sm font-bold text-foreground">{docType.count}</span>
                    <span className="text-xs text-muted-foreground ml-2">({docType.percentage}%)</span>
                  </div>
                </div>
                <div className="w-full bg-muted rounded-full h-2">
                  <div 
                    className="bg-primary h-2 rounded-full transition-all duration-500"
                    style={{ width: `${docType.percentage}%` }}
                  ></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Users */}
        <div className="card-elevated p-6">
          <h2 className="text-lg font-semibold text-foreground mb-6">Top Performers</h2>
          
          <div className="space-y-4">
            {reportData.topUsers.map((user, index) => (
              <div key={user.email} className="flex items-center justify-between p-3 bg-muted rounded-lg">
                <div className="flex items-center space-x-3">
                  <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center">
                    <span className="text-sm font-bold text-primary-foreground">
                      {user.name.split(' ').map(n => n[0]).join('')}
                    </span>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground">{user.name}</p>
                    <p className="text-xs text-muted-foreground">{user.email}</p>
                  </div>
                </div>
                
                <div className="text-right">
                  <p className="text-sm font-bold text-foreground">{user.documents} docs</p>
                  <p className="text-xs text-muted-foreground">{user.signatures} signatures</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="card-elevated p-6">
          <h2 className="text-lg font-semibold text-foreground mb-6">Recent Activity</h2>
          
          <div className="space-y-4">
            {reportData.recentActivity.map((activity, index) => (
              <div key={index} className="flex items-start space-x-3 p-3 bg-muted rounded-lg">
                <div className="w-2 h-2 bg-primary rounded-full mt-2 flex-shrink-0"></div>
                <div className="flex-1">
                  <p className="text-sm text-foreground">{activity.description}</p>
                  <div className="flex items-center justify-between mt-1">
                    <p className="text-xs text-muted-foreground">
                      {new Date(activity.timestamp).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </p>
                    <span className="text-xs text-primary font-medium">{activity.user}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}