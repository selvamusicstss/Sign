import { useEffect, useState } from 'react';
import { FileText, CheckCircle, Clock, TrendingUp, Loader2 } from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/hooks/useAuth';

interface DashboardStats {
  totalDocuments: number;
  pendingSignatures: number;
  completedThisMonth: number;
  completionRate: number;
  trends: {
    documents: number;
    pending: number;
    completed: number;
    completionRate: number;
  };
}

export default function DashboardStats() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const { api } = useApi();
  const { user } = useAuth();

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const response = await api.get('/dashboard/stats');
        setStats(response.data);
      } catch (error) {
        console.error('Failed to fetch dashboard stats:', error);
        // Fallback to mock data
        setStats({
          totalDocuments: 1247,
          pendingSignatures: 34,
          completedThisMonth: 89,
          completionRate: 96.2,
          trends: {
            documents: 23,
            pending: -12,
            completed: 31,
            completionRate: 4.3,
          },
        });
      } finally {
        setLoading(false);
      }
    };

    if (user) {
      fetchStats();
    }
  }, [api, user]);

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="card-elevated p-6 animate-pulse">
            <div className="flex items-center justify-between">
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-muted rounded w-24"></div>
                <div className="h-8 bg-muted rounded w-16"></div>
                <div className="h-4 bg-muted rounded w-20"></div>
              </div>
              <div className="w-12 h-12 bg-muted rounded-lg"></div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <div className="col-span-full flex items-center justify-center p-8">
          <div className="text-center">
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-muted-foreground" />
            <p className="text-muted-foreground">Loading dashboard stats...</p>
          </div>
        </div>
      </div>
    );
  }

  const statItems = [
    {
      name: 'Total Documents',
      value: stats.totalDocuments.toLocaleString(),
      change: `${stats.trends.documents >= 0 ? '+' : ''}${stats.trends.documents}%`,
      changeType: stats.trends.documents >= 0 ? 'increase' : 'decrease',
      icon: FileText,
      color: 'text-primary',
      bgColor: 'bg-primary-light',
      description: 'All documents processed'
    },
    {
      name: 'Pending Signatures',
      value: stats.pendingSignatures.toString(),
      change: `${stats.trends.pending >= 0 ? '+' : ''}${stats.trends.pending}%`,
      changeType: stats.trends.pending <= 0 ? 'increase' : 'decrease', // Fewer pending is better
      icon: Clock,
      color: 'text-warning',
      bgColor: 'bg-warning-light',
      description: 'Awaiting signatures'
    },
    {
      name: 'Completed This Month',
      value: stats.completedThisMonth.toString(),
      change: `${stats.trends.completed >= 0 ? '+' : ''}${stats.trends.completed}%`,
      changeType: stats.trends.completed >= 0 ? 'increase' : 'decrease',
      icon: CheckCircle,
      color: 'text-success',
      bgColor: 'bg-success-light',
      description: 'Documents signed'
    },
    {
      name: 'Completion Rate',
      value: `${stats.completionRate.toFixed(1)}%`,
      change: `${stats.trends.completionRate >= 0 ? '+' : ''}${stats.trends.completionRate.toFixed(1)}%`,
      changeType: stats.trends.completionRate >= 0 ? 'increase' : 'decrease',
      icon: TrendingUp,
      color: 'text-success',
      bgColor: 'bg-success-light',
      description: 'Success rate'
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
      {statItems.map((stat) => (
        <div
          key={stat.name}
          className="card-elevated p-6 hover:scale-105 transition-transform duration-200 animate-fade-in"
        >
          <div className="flex items-center justify-between">
            <div className="flex-1">
              <p className="text-sm font-medium text-muted-foreground mb-1">
                {stat.name}
              </p>
              <p className="text-3xl font-bold text-foreground mb-2">
                {stat.value}
              </p>
              <div className="flex items-center text-sm">
                <span
                  className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                    stat.changeType === 'increase'
                      ? 'text-success bg-success-light'
                      : 'text-warning bg-warning-light'
                  }`}
                >
                  {stat.change}
                </span>
                <span className="ml-2 text-muted-foreground">vs last month</span>
              </div>
            </div>
            <div className={`p-3 rounded-lg ${stat.bgColor}`}>
              <stat.icon className={`w-6 h-6 ${stat.color}`} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}