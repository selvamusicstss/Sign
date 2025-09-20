import { useState } from 'react';
import { User, Mail, Phone, Building, MapPin, Calendar, Edit, Camera, Save, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

const profileData = {
  id: 'user-001',
  name: 'Alexandra Johnson',
  email: 'alexandra.johnson@company.com',
  phone: '+1 (555) 123-4567',
  company: 'TechCorp Solutions',
  position: 'Senior Legal Counsel',
  department: 'Legal Department',
  location: 'San Francisco, CA',
  joinDate: '2022-03-15',
  avatar: '/api/placeholder/120/120',
  bio: 'Experienced legal professional specializing in contract management and digital transformation. Leading the adoption of electronic signature solutions across the organization.',
  stats: {
    documentsProcessed: 1247,
    signaturesCompleted: 892,
    templatesCreated: 45,
    teamMembers: 12,
  },
  preferences: {
    emailNotifications: true,
    smsAlerts: false,
    autoReminders: true,
    signatureStyle: 'typed',
  },
  recentActivity: [
    {
      type: 'document_signed',
      description: 'Signed Employment Agreement for John Smith',
      timestamp: '2024-01-15T10:30:00Z',
    },
    {
      type: 'template_created',
      description: 'Created new NDA template',
      timestamp: '2024-01-14T16:45:00Z',
    },
    {
      type: 'document_sent',
      description: 'Sent Partnership Agreement to external parties',
      timestamp: '2024-01-14T09:15:00Z',
    },
  ],
};

export default function Profile() {
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState(profileData);

  const handleSave = () => {
    // Here you would typically save to a backend
    console.log('Saving profile data:', formData);
    setIsEditing(false);
  };

  const handleCancel = () => {
    setFormData(profileData);
    setIsEditing(false);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground mb-2">Profile Settings</h1>
          <p className="text-muted-foreground">
            Manage your account information and preferences
          </p>
        </div>
        
        {!isEditing ? (
          <Button 
            className="btn-primary"
            onClick={() => setIsEditing(true)}
          >
            <Edit className="w-4 h-4 mr-2" />
            Edit Profile
          </Button>
        ) : (
          <div className="flex space-x-2">
            <Button 
              className="btn-primary"
              onClick={handleSave}
            >
              <Save className="w-4 h-4 mr-2" />
              Save Changes
            </Button>
            <Button 
              variant="ghost"
              onClick={handleCancel}
            >
              <X className="w-4 h-4 mr-2" />
              Cancel
            </Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Profile Info Card */}
        <div className="lg:col-span-2 space-y-6">
          <div className="card-elevated p-6">
            <h2 className="text-xl font-semibold text-foreground mb-6">Personal Information</h2>
            
            <div className="flex items-start space-x-6 mb-6">
              <div className="relative">
                <div className="w-24 h-24 bg-gradient-primary rounded-full flex items-center justify-center">
                  <User className="w-12 h-12 text-primary-foreground" />
                </div>
                {isEditing && (
                  <button className="absolute -bottom-2 -right-2 w-8 h-8 bg-primary rounded-full flex items-center justify-center hover:bg-primary-hover transition-colors">
                    <Camera className="w-4 h-4 text-primary-foreground" />
                  </button>
                )}
              </div>
              
              <div className="flex-1">
                <h3 className="text-2xl font-bold text-foreground mb-1">
                  {formData.name}
                </h3>
                <p className="text-muted-foreground mb-2">{formData.position}</p>
                <div className="flex items-center text-sm text-muted-foreground space-x-4">
                  <div className="flex items-center">
                    <Building className="w-4 h-4 mr-1" />
                    {formData.company}
                  </div>
                  <div className="flex items-center">
                    <MapPin className="w-4 h-4 mr-1" />
                    {formData.location}
                  </div>
                </div>
              </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div>
                  <Label htmlFor="name">Full Name</Label>
                  {isEditing ? (
                    <Input
                      id="name"
                      value={formData.name}
                      onChange={(e) => setFormData({...formData, name: e.target.value})}
                      className="mt-1"
                    />
                  ) : (
                    <div className="mt-1 p-3 bg-muted rounded-lg">
                      {formData.name}
                    </div>
                  )}
                </div>
                
                <div>
                  <Label htmlFor="email">Email Address</Label>
                  {isEditing ? (
                    <Input
                      id="email"
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({...formData, email: e.target.value})}
                      className="mt-1"
                    />
                  ) : (
                    <div className="mt-1 p-3 bg-muted rounded-lg flex items-center">
                      <Mail className="w-4 h-4 mr-2 text-muted-foreground" />
                      {formData.email}
                    </div>
                  )}
                </div>
                
                <div>
                  <Label htmlFor="phone">Phone Number</Label>
                  {isEditing ? (
                    <Input
                      id="phone"
                      value={formData.phone}
                      onChange={(e) => setFormData({...formData, phone: e.target.value})}
                      className="mt-1"
                    />
                  ) : (
                    <div className="mt-1 p-3 bg-muted rounded-lg flex items-center">
                      <Phone className="w-4 h-4 mr-2 text-muted-foreground" />
                      {formData.phone}
                    </div>
                  )}
                </div>
              </div>
              
              <div className="space-y-4">
                <div>
                  <Label htmlFor="company">Company</Label>
                  {isEditing ? (
                    <Input
                      id="company"
                      value={formData.company}
                      onChange={(e) => setFormData({...formData, company: e.target.value})}
                      className="mt-1"
                    />
                  ) : (
                    <div className="mt-1 p-3 bg-muted rounded-lg">
                      {formData.company}
                    </div>
                  )}
                </div>
                
                <div>
                  <Label htmlFor="position">Position</Label>
                  {isEditing ? (
                    <Input
                      id="position"
                      value={formData.position}
                      onChange={(e) => setFormData({...formData, position: e.target.value})}
                      className="mt-1"
                    />
                  ) : (
                    <div className="mt-1 p-3 bg-muted rounded-lg">
                      {formData.position}
                    </div>
                  )}
                </div>
                
                <div>
                  <Label htmlFor="location">Location</Label>
                  {isEditing ? (
                    <Input
                      id="location"
                      value={formData.location}
                      onChange={(e) => setFormData({...formData, location: e.target.value})}
                      className="mt-1"
                    />
                  ) : (
                    <div className="mt-1 p-3 bg-muted rounded-lg flex items-center">
                      <MapPin className="w-4 h-4 mr-2 text-muted-foreground" />
                      {formData.location}
                    </div>
                  )}
                </div>
              </div>
            </div>
            
            <div className="mt-6">
              <Label htmlFor="bio">Bio</Label>
              {isEditing ? (
                <Textarea
                  id="bio"
                  value={formData.bio}
                  onChange={(e) => setFormData({...formData, bio: e.target.value})}
                  className="mt-1"
                  rows={3}
                />
              ) : (
                <div className="mt-1 p-3 bg-muted rounded-lg">
                  {formData.bio}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Stats and Activity Sidebar */}
        <div className="space-y-6">
          {/* Stats Card */}
          <div className="card-elevated p-6">
            <h3 className="text-lg font-semibold text-foreground mb-4">Account Statistics</h3>
            
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
                <span className="text-sm text-muted-foreground">Documents Processed</span>
                <span className="text-lg font-bold text-primary">{profileData.stats.documentsProcessed.toLocaleString()}</span>
              </div>
              
              <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
                <span className="text-sm text-muted-foreground">Signatures Completed</span>
                <span className="text-lg font-bold text-success">{profileData.stats.signaturesCompleted.toLocaleString()}</span>
              </div>
              
              <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
                <span className="text-sm text-muted-foreground">Templates Created</span>
                <span className="text-lg font-bold text-warning">{profileData.stats.templatesCreated}</span>
              </div>
              
              <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
                <span className="text-sm text-muted-foreground">Team Members</span>
                <span className="text-lg font-bold text-foreground">{profileData.stats.teamMembers}</span>
              </div>
            </div>
            
            <div className="mt-4 pt-4 border-t border-border">
              <div className="flex items-center text-sm text-muted-foreground">
                <Calendar className="w-4 h-4 mr-2" />
                Member since {new Date(profileData.joinDate).toLocaleDateString('en-US', { 
                  year: 'numeric', 
                  month: 'long' 
                })}
              </div>
            </div>
          </div>

          {/* Recent Activity */}
          <div className="card-elevated p-6">
            <h3 className="text-lg font-semibold text-foreground mb-4">Recent Activity</h3>
            
            <div className="space-y-3">
              {profileData.recentActivity.map((activity, index) => (
                <div key={index} className="flex items-start space-x-3 p-3 bg-muted rounded-lg">
                  <div className="w-2 h-2 bg-primary rounded-full mt-2 flex-shrink-0"></div>
                  <div className="flex-1">
                    <p className="text-sm text-foreground">{activity.description}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {new Date(activity.timestamp).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}