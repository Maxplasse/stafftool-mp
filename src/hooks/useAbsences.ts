import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Absence, AbsenceBalance, AbsenceType } from '@/lib/types/absence';

// Get current year for dynamic CP labels
const currentYear = new Date().getFullYear();
const previousYear = currentYear - 1;
const currentMonth = new Date().getMonth(); // 0-11
const MONTHLY_ACCRUAL_RATE = 2.08333;

const ABSENCE_TYPES = {
  rtt: {
    label: 'RTT',
    has_balance: true,
    expiry_date: '2026-01-31'
  },
  holidays_current_year: {
    label: `CP ${currentYear}`,
    has_balance: true,
    expiry_date: `${currentYear + 1}-02-28`
  },
  holidays_previous_year: {
    label: `CP ${previousYear}`,
    has_balance: true,
    expiry_date: `${currentYear}-02-28`
  },
  sick_leave: {
    label: 'Arrêt maladie',
    has_balance: false,
    expiry_date: ''
  },
  exceptional_leave: {
    label: 'Congé exceptionnel',
    has_balance: false,
    expiry_date: ''
  },
  unpaid_leave: {
    label: 'Congé sans solde',
    has_balance: false,
    expiry_date: ''
  }
} as const;

export function useAbsences(year?: number, month?: number, userId?: string, status?: string | string[]) {
  const absencesQuery = useQuery<Absence[]>({
    queryKey: ['absences', year, month, userId, status],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('No session');
      console.log('Fetching absences for user:', userId || session.user.id, 'year:', year, 'month:', month, 'status:', status);
      
      let query = supabase
        .from('absences')
        .select('*, dates_with_values')
        .eq('user_id', userId || session.user.id)
        .order('start_date', { ascending: false });

      // Filter by status if provided
      if (status) {
        if (Array.isArray(status)) {
          // If multiple statuses provided, use 'in' operator
          query = query.in('status', status);
        } else {
          // Single status as before
          query = query.eq('status', status);
        }
      }

      // Only add date filters if year and month are provided
      if (year !== undefined && month !== undefined) {
        const startOfMonth = `${year}-${String(month).padStart(2, '0')}-01`;
        const startOfNextMonth = month === 12 
          ? `${year + 1}-01-01`
          : `${year}-${String(month + 1).padStart(2, '0')}-01`;

        query = query
          .or(`and(start_date.gte.${startOfMonth},start_date.lt.${startOfNextMonth}),and(end_date.gte.${startOfMonth},end_date.lt.${startOfNextMonth}),and(start_date.lte.${startOfMonth},end_date.gte.${startOfNextMonth})`);
      }

      const { data, error } = await query;
      if (error) {
        console.error('Error fetching absences:', error);
        throw error;
      }
      console.log('Fetched absences:', data);
      return data;
    }
  });

  const balancesQuery = useQuery<AbsenceBalance[]>({
    queryKey: ['absence-balances'],
    queryFn: async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error('No session');
        console.log('Fetching absence balances for user:', session.user.id);

        // Get profile data
        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', session.user.id)
          .single();

        if (error) {
          console.error('Error fetching profile:', error);
          throw error;
        }
        
        console.log('Profile data for balances:', data);

        // Calculate balances
        return Object.entries(ABSENCE_TYPES).map(([type, config]) => {
          // Default balance is 0
          let balance = 0;
          
          // Map the frontend types to database columns
          if (type === 'holidays_current_year') {
            // Use holidays_current_year directly - no need for mapping
            balance = data?.holidays_current_year || 0;
          } else if (type === 'holidays_previous_year') {
            balance = data?.holidays_previous_year || 0;
          } else if (type === 'rtt') {
            balance = data?.rtt || 0;
          }
          
          return {
            type: type as AbsenceType,
            label: config.label,
            balance: balance,
            expiry_date: config.expiry_date || '',
            has_balance: config.has_balance
          };
        });
      } catch (error) {
        console.error('Error in balancesQuery:', error);
        throw error;
      }
    }
  });

  return {
    data: absencesQuery.data,
    balances: balancesQuery.data,
    isLoading: absencesQuery.isLoading || balancesQuery.isLoading,
    error: absencesQuery.error || balancesQuery.error
  };
} 