import DashboardStats from '@/components/dashboard/DashboardStats';
import QuickActions from '@/components/dashboard/QuickActions';
import RecentDocuments from '@/components/dashboard/RecentDocuments';
import { useAuth } from '@/hooks/useAuth';

export default function Dashboard() {
  const { user } = useAuth();
  
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground mb-2">
          {getGreeting()}, {user?.firstName || 'there'}
        </h1>
        <p className="text-muted-foreground">
          Here's what's happening with your documents today.
        </p>
      </div>

      {/* Stats Overview */}
      <DashboardStats />

      {/* Quick Actions */}
      <QuickActions />

      {/* Recent Documents */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <RecentDocuments />
        </div>
        
        {/* Activity Feed */}
        <div className="card-elevated">
          <div className="px-6 py-4 border-b border-border">
            <h2 className="text-lg font-semibold text-foreground">Recent Activity</h2>
          </div>
          
          <div className="p-6 space-y-4">
            <div className="flex items-start space-x-3">
              <div className="w-2 h-2 bg-success rounded-full mt-2 flex-shrink-0"></div>
              <div>
                <p className="text-sm text-foreground">
                  <span className="font-medium">Sarah Chen</span> signed Employment Agreement
                </p>
                <p className="text-xs text-muted-foreground">45 minutes ago</p>
              </div>
            </div>
            
            <div className="flex items-start space-x-3">
              <div className="w-2 h-2 bg-primary rounded-full mt-2 flex-shrink-0"></div>
              <div>
                <p className="text-sm text-foreground">
                  New vendor contract uploaded: <span className="font-medium">Microsoft Corp</span>
                </p>
                <p className="text-xs text-muted-foreground">3 hours ago</p>
              </div>
            </div>
            
            <div className="flex items-start space-x-3">
              <div className="w-2 h-2 bg-warning rounded-full mt-2 flex-shrink-0"></div>
              <div>
                <p className="text-sm text-foreground">
                  Reminder sent to <span className="font-medium">ceo@startup.com</span> for NDA
                </p>
                <p className="text-xs text-muted-foreground">1 day ago</p>
              </div>
            </div>
            
            <div className="flex items-start space-x-3">
              <div className="w-2 h-2 bg-success rounded-full mt-2 flex-shrink-0"></div>
              <div>
                <p className="text-sm text-foreground">
                  <span className="font-medium">Global Systems</span> completed Partnership Agreement
                </p>
                <p className="text-xs text-muted-foreground">3 days ago</p>
              </div>
            </div>
            
            <div className="flex items-start space-x-3">
              <div className="w-2 h-2 bg-primary rounded-full mt-2 flex-shrink-0"></div>
              <div>
                <p className="text-sm text-foreground">
                  New template created: <span className="font-medium">Consulting Agreement v2.0</span>
                </p>
                <p className="text-xs text-muted-foreground">4 days ago</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}