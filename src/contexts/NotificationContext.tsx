import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useLocation } from 'react-router-dom';

type NotificationType = 'cra' | 'absence';

interface NotificationContextType {
  notifications: {
    cra: number;
    absence: number;
  };
  clearNotifications: (type?: NotificationType) => void;
  refreshNotifications: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [notifications, setNotifications] = useState<{ cra: number; absence: number }>({
    cra: 0,
    absence: 0
  });
  const location = useLocation();

  // Clear notifications when visiting the approbation page
  useEffect(() => {
    if (location.pathname === '/approbation') {
      // If the user is on the approbation page, clear all notifications
      clearNotifications();
    }
  }, [location.pathname]);

  const refreshNotifications = async () => {
    try {
      // Check if user has manager role
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      console.log('Current user ID:', user.id);

      // Try to fetch profile with user roles through separate queries
      const { data: userProfile, error: profileError } = await supabase
        .from('profiles')
        .select('id, managed')
        .eq('id', user.id)
        .single();

      if (profileError) {
        console.error('Error fetching user profile:', profileError);
        return;
      }

      console.log('User profile data:', userProfile);

      // Get roles directly from user_roles table
      const { data: userRoles, error: rolesError } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id);

      if (rolesError) {
        console.error('Error fetching user roles:', rolesError);
      } else {
        console.log('Direct user roles query:', userRoles);
      }

      // Only continue if user is a manager or admin
      const isManagerOrAdmin = userRoles?.some(role => 
        role.role === 'manager' || role.role === 'admin'
      );

      console.log('Is manager or admin:', isManagerOrAdmin);
      console.log('Has managed users:', !!userProfile?.managed?.length);

      if (!isManagerOrAdmin || !userProfile?.managed?.length) {
        setNotifications({ cra: 0, absence: 0 });
        return;
      }

      // Ensure managedIds is always a valid array of user IDs
      let managedIds: string[] = [];
      
      if (userProfile?.managed) {
        if (Array.isArray(userProfile.managed)) {
          // Filter out any non-string values and empty strings
          managedIds = userProfile.managed.filter(id => 
            typeof id === 'string' && id.trim() !== ''
          );
        } else if (typeof userProfile.managed === 'string' && userProfile.managed.trim() !== '') {
          // Single string value
          managedIds = [userProfile.managed];
        } else if (typeof userProfile.managed === 'object') {
          // Try to handle case where it might be an object with IDs
          try {
            const possibleIds = Object.values(userProfile.managed);
            managedIds = possibleIds
              .filter(id => typeof id === 'string' && id.trim() !== '')
              .map(id => id.toString());
          } catch (err) {
            console.error('Failed to extract IDs from managed object:', err);
          }
        }
      }
      
      console.log('Valid managed IDs:', managedIds);
      
      if (managedIds.length === 0) {
        console.log('No valid managed IDs found, setting notifications to 0');
        setNotifications({ cra: 0, absence: 0 });
        return;
      }

      // Check for pending CRAs
      const { data: pendingCras, error: crasError } = await supabase
        .from('cras')
        .select('id')
        .in('user_id', managedIds)
        .eq('status', 'pending');

      if (crasError) {
        console.error('Error fetching pending CRAs:', crasError);
      }

      // Check for pending absences
      supabase
        .from('absences')
        .select('id, date_start, date_end, approved, user_id')
        .in('user_id', managedIds)
        .is('approved', null)
        .then(({ data: absenceData, error: absenceError }) => {
          console.log('Absences query result:', { absenceData, absenceError, managedIds });
          
          if (absenceError) {
            console.error('Error fetching absences:', absenceError);
            return;
          }
          
          if (absenceData) {
            console.log('Found pending absences:', absenceData.length);
            // Log each pending absence for debugging
            absenceData.forEach(absence => {
              console.log('Pending absence:', {
                id: absence.id,
                user_id: absence.user_id,
                date_start: absence.date_start,
                date_end: absence.date_end,
                approved: absence.approved
              });
            });
            
            setNotifications((prev) => ({
              ...prev,
              absence: absenceData.length,
            }));
          } else {
            console.log('No absence data found');
            setNotifications((prev) => ({
              ...prev,
              absence: 0,
            }));
          }
        });

      console.log('Pending CRAs:', pendingCras?.length || 0);

      // Set initial CRA notifications
      setNotifications((prev) => ({
        ...prev,
        cra: pendingCras?.length || 0,
      }));
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  };

  // Clear notifications of a specific type or all if no type provided
  const clearNotifications = (type?: NotificationType) => {
    if (type) {
      setNotifications(prev => ({ ...prev, [type]: 0 }));
    } else {
      setNotifications({ cra: 0, absence: 0 });
    }
  };

  // Initial load and refresh on interval
  useEffect(() => {
    refreshNotifications();

    // Set up polling every 5 minutes
    const interval = setInterval(refreshNotifications, 5 * 60 * 1000);
    
    return () => clearInterval(interval);
  }, []);

  return (
    <NotificationContext.Provider 
      value={{ 
        notifications, 
        clearNotifications,
        refreshNotifications
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}; 