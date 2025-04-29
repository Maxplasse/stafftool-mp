import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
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
  const [isInitialized, setIsInitialized] = useState(false);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastRefreshTimestamp, setLastRefreshTimestamp] = useState(0);

  // Simplified refreshNotifications function without debounce logic
  const refreshNotifications = useCallback(async () => {
    // Skip refresh logic if no session exists
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      return;
    }

    try {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Get user profile with managed users
      const { data: userProfile } = await supabase
        .from('profiles')
        .select('managed')
        .eq('id', user.id)
        .single();

      // If no managed users, exit early
      if (!userProfile?.managed || !Array.isArray(userProfile.managed) || userProfile.managed.length === 0) {
        setNotifications({ cra: 0, absence: 0 });
        return;
      }

      // Get all managed user IDs
      const managedIds = userProfile.managed.filter(id => typeof id === 'string');
      
      if (managedIds.length === 0) {
        setNotifications({ cra: 0, absence: 0 });
        return;
      }

      // Run both queries in parallel for efficiency
      const [crasResult, absencesResult] = await Promise.all([
        // Select only user_id from CRAs with status "soumis"
        supabase
          .from('cra')
          .select('user_id')
          .in('user_id', managedIds)
          .eq('status', 'soumis'),
        
        // Count absences with status "pending"
        supabase
          .from('absences')
          .select('id')
          .in('user_id', managedIds)
          .eq('status', 'pending')
      ]);

      // Create set of unique user IDs with pending CRAs
      const uniqueUsersWithPendingCRAs = new Set(crasResult.data?.map(cra => cra.user_id) || []);
      
      // Update notification counts - CRAs grouped by user, absences counted individually
      setNotifications({
        cra: uniqueUsersWithPendingCRAs.size,
        absence: absencesResult.data?.length || 0
      });
      
      // Update timestamp
      setLastRefreshTimestamp(Date.now());
    } catch (error) {
      // Silent error - don't disrupt the UI
    }
  }, []);

  // Listen for auth state changes (login/logout)
  useEffect(() => {
    // Set up auth state listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN') {
        refreshNotifications();
      } else if (event === 'SIGNED_OUT') {
        clearNotifications();
      }
    });

    // Check if user is already logged in
    const checkSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (session) {
        await refreshNotifications();
      }
      
      setSessionChecked(true);
    };
    
    checkSession();

    // Cleanup subscription on unmount
    return () => {
      subscription.unsubscribe();
    };
  }, [refreshNotifications]);

  // When visiting the approbation page, refresh notifications instead of clearing
  useEffect(() => {
    // Only refresh if on the approbation page and after session check
    if (location.pathname === '/approbation' && sessionChecked && !isRefreshing) {
      refreshNotifications();
    }
  }, [location.pathname, sessionChecked, refreshNotifications, isRefreshing]);

  // Clear notifications of a specific type or all if no type provided
  const clearNotifications = (type?: NotificationType) => {
    if (type) {
      setNotifications(prev => ({ ...prev, [type]: 0 }));
    } else {
      setNotifications({ cra: 0, absence: 0 });
    }
  };

  // Set up polling interval - only after session is checked
  useEffect(() => {
    if (!sessionChecked) return;
    
    // Set up polling every 3 minutes (was 5 minutes)
    const interval = setInterval(refreshNotifications, 3 * 60 * 1000);
    
    return () => clearInterval(interval);
  }, [sessionChecked, refreshNotifications]);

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