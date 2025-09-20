import { useState } from 'react';
import { ZoomIn, ZoomOut, RotateCw, Download, Send, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import heroSigningImage from '@/assets/hero-signing.jpg';

export default function SigningInterface() {
  const [zoomLevel, setZoomLevel] = useState(100);
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = 3;

  const handleZoomIn = () => {
    setZoomLevel(prev => Math.min(prev + 25, 200));
  };

  const handleZoomOut = () => {
    setZoomLevel(prev => Math.max(prev - 25, 50));
  };

  return (
    <div className="h-full flex flex-col bg-background">
      {/* Header */}
      <div className="border-b border-border p-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-foreground mb-1">
              Employment Agreement.pdf
            </h1>
            <div className="flex items-center space-x-4 text-sm text-muted-foreground">
              <span>Page {currentPage} of {totalPages}</span>
              <span>•</span>
              <span>Zoom: {zoomLevel}%</span>
            </div>
          </div>
          
          <div className="flex items-center space-x-2">
            <Button variant="ghost" size="sm" onClick={handleZoomOut}>
              <ZoomOut className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={handleZoomIn}>
              <ZoomIn className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="sm">
              <RotateCw className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="sm">
              <Download className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>

      <div className="flex-1 flex">
        {/* Document Viewer */}
        <div className="flex-1 p-4 overflow-auto bg-muted/30">
          <div className="max-w-4xl mx-auto">
            <div 
              className="bg-white shadow-card rounded-lg overflow-hidden relative"
              style={{ transform: `scale(${zoomLevel / 100})`, transformOrigin: 'top center' }}
            >
              <img 
                src={heroSigningImage}
                alt="Document preview"
                className="w-full h-auto"
              />
              
              {/* Signature Fields Overlay */}
              <div className="absolute inset-0">
                {/* Signature Field 1 */}
                <div 
                  className="absolute border-2 border-dashed border-primary bg-primary/10 rounded cursor-pointer hover:bg-primary/20 transition-colors"
                  style={{ 
                    left: '10%', 
                    top: '60%', 
                    width: '200px', 
                    height: '50px' 
                  }}
                >
                  <div className="absolute -top-6 left-0 text-xs text-primary font-medium bg-primary-light px-2 py-1 rounded">
                    Your Signature
                  </div>
                </div>
                
                {/* Date Field */}
                <div 
                  className="absolute border-2 border-dashed border-warning bg-warning/10 rounded cursor-pointer hover:bg-warning/20 transition-colors"
                  style={{ 
                    left: '60%', 
                    top: '65%', 
                    width: '120px', 
                    height: '30px' 
                  }}
                >
                  <div className="absolute -top-6 left-0 text-xs text-warning font-medium bg-warning-light px-2 py-1 rounded">
                    Date
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Signing Panel */}
        <div className="w-80 border-l border-border bg-card">
          <div className="p-4 border-b border-border">
            <h2 className="text-lg font-semibold text-foreground mb-2">Sign Document</h2>
            <p className="text-sm text-muted-foreground">
              Complete the required fields to finish signing
            </p>
          </div>
          
          <div className="p-4 space-y-6">
            {/* Signing Progress */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-foreground">Progress</span>
                <span className="text-sm text-muted-foreground">1 of 2 fields</span>
              </div>
              <div className="w-full bg-muted rounded-full h-2">
                <div className="bg-primary h-2 rounded-full" style={{ width: '50%' }}></div>
              </div>
            </div>

            {/* Recipients */}
            <div>
              <h3 className="text-sm font-medium text-foreground mb-3">Recipients</h3>
              <div className="space-y-2">
                <div className="flex items-center space-x-3 p-2 rounded-lg bg-primary-light">
                  <div className="w-6 h-6 bg-primary rounded-full flex items-center justify-center">
                    <User className="w-3 h-3 text-primary-foreground" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-foreground">You</p>
                    <p className="text-xs text-muted-foreground">alex@company.com</p>
                  </div>
                  <span className="text-xs text-primary font-medium">Signing</span>
                </div>
                
                <div className="flex items-center space-x-3 p-2 rounded-lg">
                  <div className="w-6 h-6 bg-muted rounded-full flex items-center justify-center">
                    <User className="w-3 h-3 text-muted-foreground" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-foreground">John Doe</p>
                    <p className="text-xs text-muted-foreground">john@company.com</p>
                  </div>
                  <span className="text-xs text-muted-foreground">Waiting</span>
                </div>
              </div>
            </div>

            {/* Required Fields */}
            <div>
              <h3 className="text-sm font-medium text-foreground mb-3">Required Fields</h3>
              <div className="space-y-2">
                <div className="p-3 border border-primary rounded-lg bg-primary-light">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-medium text-foreground">Signature</span>
                    <span className="text-xs text-primary">Required</span>
                  </div>
                  <p className="text-xs text-muted-foreground">Click on the signature field in the document</p>
                </div>
                
                <div className="p-3 border border-border rounded-lg">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-medium text-foreground">Date</span>
                    <span className="text-xs text-muted-foreground">Optional</span>
                  </div>
                  <p className="text-xs text-muted-foreground">Click on the date field in the document</p>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="space-y-3 pt-4 border-t border-border">
              <Button className="w-full btn-primary" disabled>
                <Send className="w-4 h-4 mr-2" />
                Complete Signing
              </Button>
              <Button variant="ghost" className="w-full">
                Save Draft
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}