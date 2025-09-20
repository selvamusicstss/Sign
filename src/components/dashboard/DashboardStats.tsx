import { FileText, PenTool, CheckCircle, Clock, TrendingUp } from 'lucide-react';

const stats = [
  {
    name: 'Total Documents',
    value: '1,247',
    change: '+23%',
    changeType: 'increase',
    icon: FileText,
    color: 'text-primary',
    bgColor: 'bg-primary-light',
    description: 'All documents processed'
  },
  {
    name: 'Pending Signatures',
    value: '34',
    change: '-12%',
    changeType: 'decrease',
    icon: Clock,
    color: 'text-warning',
    bgColor: 'bg-warning-light',
    description: 'Awaiting signatures'
  },
  {
    name: 'Completed This Month',
    value: '89',
    change: '+31%',
    changeType: 'increase',
    icon: CheckCircle,
    color: 'text-success',
    bgColor: 'bg-success-light',
    description: 'Documents signed'
  },
  {
    name: 'Completion Rate',
    value: '96.2%',
    change: '+4.3%',
    changeType: 'increase',
    icon: TrendingUp,
    color: 'text-success',
    bgColor: 'bg-success-light',
    description: 'Success rate'
  },
];

export default function DashboardStats() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
      {stats.map((stat) => (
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