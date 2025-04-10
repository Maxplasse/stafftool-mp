import React from 'react';
import { useNotifications } from '../src/contexts/NotificationContext';
import { Badge, Button } from '../src/components/ui';

const NotificationExample: React.FC = () => {
  // Use the notifications hook to access notification data and functions
  const { notifications, clearNotifications, refreshNotifications } = useNotifications();

  // Total notifications count
  const totalNotifications = notifications.cra + notifications.absence;

  return (
    <div className="p-4">
      <h2 className="text-xl font-bold mb-4">Notifications Example</h2>
      
      <div className="flex items-center space-x-4 mb-6">
        <div className="flex items-center">
          <span className="mr-2">CRAs pending:</span>
          <Badge variant={notifications.cra > 0 ? "destructive" : "secondary"}>
            {notifications.cra}
          </Badge>
        </div>
        
        <div className="flex items-center">
          <span className="mr-2">Absences pending:</span>
          <Badge variant={notifications.absence > 0 ? "destructive" : "secondary"}>
            {notifications.absence}
          </Badge>
        </div>
        
        <div className="flex items-center">
          <span className="mr-2">Total:</span>
          <Badge variant={totalNotifications > 0 ? "destructive" : "secondary"}>
            {totalNotifications}
          </Badge>
        </div>
      </div>
      
      <div className="flex space-x-2">
        <Button onClick={() => refreshNotifications()}>
          Refresh Notifications
        </Button>
        
        <Button 
          variant="outline" 
          onClick={() => clearNotifications('cra')}
          disabled={notifications.cra === 0}
        >
          Clear CRA Notifications
        </Button>
        
        <Button 
          variant="outline" 
          onClick={() => clearNotifications('absence')}
          disabled={notifications.absence === 0}
        >
          Clear Absence Notifications
        </Button>
        
        <Button 
          variant="outline" 
          onClick={() => clearNotifications()}
          disabled={totalNotifications === 0}
        >
          Clear All Notifications
        </Button>
      </div>
    </div>
  );
};

export default NotificationExample; 