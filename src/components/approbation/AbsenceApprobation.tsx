import { useAbsencesForApproval } from "@/hooks/useAbsencesForApproval";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Check, X } from "lucide-react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AbsenceType } from "@/lib/types/absence";
import { useNotifications } from "@/contexts/NotificationContext";
import { useMemo, useCallback } from "react";

interface AbsenceApprobationProps {
  selectedYear: number;
  forceRefreshNotifications: () => Promise<void>;
}

const AbsenceApprobation = ({ selectedYear, forceRefreshNotifications }: AbsenceApprobationProps) => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { refreshNotifications } = useNotifications();

  // Memoize the query function to prevent unnecessary re-renders
  const fetchAbsences = useCallback(async () => {
    // First get current user's managed profiles
    const { data: { user } } = await supabase.auth.getUser();
    const { data: currentUserProfile } = await supabase
      .from('profiles')
      .select('managed')
      .eq('id', user?.id)
      .single();

    if (!currentUserProfile?.managed?.length) return [];

    // Get absences for the entire year for managed profiles
    const startOfYear = `${selectedYear}-01-01`;
    const endOfYear = `${selectedYear}-12-31`;

    const { data } = await supabase
      .from('absences')
      .select(`
        *,
        profiles (
          full_name
        )
      `)
      .in('user_id', currentUserProfile.managed)
      .gte('start_date', startOfYear)
      .lte('start_date', endOfYear)
      .order('start_date', { ascending: false });
    
    return data || [];
  }, [selectedYear]);

  // Use the memoized query function
  const { data: absences = [], isLoading, error, refetch } = useQuery({
    queryKey: ['absences', selectedYear],
    queryFn: fetchAbsences,
    staleTime: 5 * 60 * 1000, // 5 minutes
    refetchOnWindowFocus: false,
  });
  
  // Sort absences to show pending ones first
  const sortedAbsences = useMemo(() => {
    if (!absences) return [];
    
    return [...absences].sort((a, b) => {
      // First priority: pending status first
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (a.status !== 'pending' && b.status === 'pending') return 1;
      
      // Second priority: sort by start date (recent first)
      return new Date(b.start_date).getTime() - new Date(a.start_date).getTime();
    });
  }, [absences]);

  const getStatusBadgeColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-yellow-100 text-yellow-800';
      case 'approved': return 'bg-green-100 text-green-800';
      case 'rejected': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'pending': return 'En attente';
      case 'approved': return 'Validé';
      case 'rejected': return 'Refusé';
      default: return status;
    }
  };

  // Helper function to determine which holiday column exists in the database
  const checkAndGetHolidayColumn = async (userId: string): Promise<string> => {
    try {
      // First try holidays_current_year (newer schema)
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('holidays_current_year')
        .eq('id', userId)
        .single();
      
      if (!error) {
        return 'holidays_current_year';
      }
    } catch (e) {
      console.log('holidays_current_year column not found, trying holidays_count');
    }
    
    try {
      // Then try holidays_count (older schema)
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('holidays_count')
        .eq('id', userId)
        .single();
      
      if (!error) {
        return 'holidays_count';
      }
    } catch (e) {
      console.log('holidays_count column not found either');
    }
    
    // Default to the newer column name if we can't determine
    return 'holidays_current_year';
  };

  const handleStatusUpdate = async (absenceId: string, newStatus: 'approved' | 'rejected') => {
    console.log(`Updating absence ${absenceId} to ${newStatus}`);
    try {
      // If rejecting, first get the absence details to know how to update balances
      if (newStatus === 'rejected') {
        // Get the absence details
        const { data: absenceData, error: fetchError } = await supabase
          .from('absences')
          .select('*')
          .eq('id', absenceId)
          .single();
        
        if (fetchError) throw fetchError;
        
        // Check if the absence type requires balance increment
        const absenceType = absenceData.type as AbsenceType;
        const hasBalance = ['rtt', 'holidays_current_year', 'holidays_previous_year', 'holidays_two_years_ago'].includes(absenceType);
        
        if (hasBalance) {
          // Map absence type to profile column
          let balanceColumn: string;
          
          switch (absenceType) {
            case 'rtt':
              balanceColumn = 'rtt';
              break;
            case 'holidays_current_year':
              // Dynamically determine which column name to use
              balanceColumn = await checkAndGetHolidayColumn(absenceData.user_id);
              break;
            case 'holidays_previous_year':
              balanceColumn = 'holidays_previous_year';
              break;
            case 'holidays_two_years_ago':
              balanceColumn = 'holidays_two_years_ago';
              break;
            default:
              balanceColumn = '';
          }
          
          if (balanceColumn) {
            // First get the current balance
            const { data: profileData, error: profileError } = await supabase
              .from('profiles')
              .select(balanceColumn)
              .eq('id', absenceData.user_id)
              .single();
              
            if (profileError) {
              console.error('Error fetching profile balance:', profileError);
              throw profileError;
            }
            
            // Calculate new balance
            const currentBalance = profileData[balanceColumn] || 0;
            const newBalance = currentBalance + absenceData.days_count;
            
            // Update the balance
            const { error: updateError } = await supabase
              .from('profiles')
              .update({ [balanceColumn]: newBalance })
              .eq('id', absenceData.user_id);
              
            if (updateError) {
              console.error('Error updating balance:', updateError);
              throw updateError;
            }
          }
        }
      }

      // Update absence status
      const { error } = await supabase
        .from('absences')
        .update({ status: newStatus })
        .eq('id', absenceId);

      if (error) throw error;
      
      // First invalidate all absence queries to ensure data is refreshed
      queryClient.invalidateQueries({ queryKey: ['absences'] });
      
      // Then specifically invalidate the current year's absences
      queryClient.invalidateQueries({ queryKey: ['absences', selectedYear] });
      
      // Finally, force refresh notifications immediately after updating absence status
      await forceRefreshNotifications();
      
      // And refetch data to update UI
      await refetch();

      toast({
        title: "Succès",
        description: `Absence ${newStatus === 'approved' ? 'approuvée' : 'refusée'}`,
      });
    } catch (error) {
      console.error('Error updating absence status:', error);
      toast({
        title: "Erreur",
        description: "Impossible de mettre à jour le statut",
        variant: "destructive",
      });
    }
  };

  // Helper function to generate dates list (excluding weekends)
  const generateDatesList = (startDate: Date, endDate: Date): string[] => {
    const dates: string[] = [];
    const currentDate = new Date(startDate);
    
    while (currentDate <= endDate) {
      // Only add weekdays (0 = Sunday, 6 = Saturday)
      if (currentDate.getDay() !== 0 && currentDate.getDay() !== 6) {
        dates.push(currentDate.toISOString().split('T')[0]);
      }
      currentDate.setDate(currentDate.getDate() + 1);
    }
    return dates;
  };

  if (error) {
    return (
      <div className="text-red-500 p-4">
        Une erreur est survenue lors du chargement des absences
      </div>
    );
  }

  if (isLoading) {
    return <div className="p-4">Chargement des absences...</div>;
  }

  if (!sortedAbsences.length) {
    return (
      <div className="text-muted-foreground p-4">
        Aucune absence en attente de validation
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Collaborateur</TableHead>
            <TableHead>Date de début</TableHead>
            <TableHead>Date de fin</TableHead>
            <TableHead>Nb jours</TableHead>
            <TableHead>Statut</TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortedAbsences.map((absence) => (
            <TableRow 
              key={absence.id}
              className={absence.status === 'pending' ? 'bg-yellow-50' : ''}
            >
              <TableCell>{absence.profiles.full_name}</TableCell>
              <TableCell>
                {format(new Date(absence.start_date), 'dd/MM/yyyy', { locale: fr })}
              </TableCell>
              <TableCell>
                {format(new Date(absence.end_date), 'dd/MM/yyyy', { locale: fr })}
              </TableCell>
              <TableCell>{absence.days_count}</TableCell>
              <TableCell>
                <span className={`px-2 py-1 rounded-full text-xs ${getStatusBadgeColor(absence.status)}`}>
                  {getStatusText(absence.status)}
                </span>
              </TableCell>
              <TableCell className="space-x-2">
                {absence.status === 'pending' && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-green-600 hover:text-green-700"
                      onClick={() => handleStatusUpdate(absence.id, 'approved')}
                    >
                      <Check className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-red-600 hover:text-red-700"
                      onClick={() => handleStatusUpdate(absence.id, 'rejected')}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};

export { AbsenceApprobation };
export default AbsenceApprobation; 