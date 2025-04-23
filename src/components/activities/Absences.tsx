import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Plus, Palmtree, ChevronRight, InfoIcon, Trash2 } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { AbsenceForm } from './AbsenceForm';
import { useAbsences } from '@/hooks/useAbsences';
import { fr } from 'date-fns/locale';
import { 
  isSameDay, 
  isWithinInterval, 
  format, 
  addMonths, 
  differenceInMonths,
  parseISO
} from 'date-fns';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from '@/lib/utils';
import { Icons } from '@/components/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from '@/integrations/supabase/client';
import { toast } from "@/components/ui/use-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

// Constant for monthly accrual rate
const MONTHLY_ACCRUAL_RATE = 2.08333;

// Current year for dynamic CP labels
const currentYear = new Date().getFullYear();
const previousYear = currentYear - 1;

interface AbsencesProps {
  year: number;
  month: number;
}

export default function Absences({ year, month }: AbsencesProps) {
  const [isOpen, setIsOpen] = useState(false);
  const { data: absences, balances, isLoading } = useAbsences(year, month);
  const [date, setDate] = useState<Date>(new Date());
  const [selectedDates, setSelectedDates] = useState<Date[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [absenceToCancel, setAbsenceToCancel] = useState<string | null>(null);
  const queryClient = useQueryClient();

  // Function to calculate forecasted balance based on current date and target date
  const calculateForecastedBalance = (currentBalance: number, targetDate: Date, type: string): number => {
    // Only apply accrual to CP balances
    if (type !== 'holidays_current_year' && type !== 'holidays_previous_year') return currentBalance;
    
    const today = new Date();
    const currentMonth = today.getMonth();
    const currentYear = today.getFullYear();
    const targetMonth = targetDate.getMonth();
    const targetYear = targetDate.getFullYear();
    
    // For holidays_previous_year (CP 2024)
    if (type === 'holidays_previous_year') {
      // April should show the current balance (no forecast if we're in April)
      if (currentMonth === 3 && targetMonth === 3 && currentYear === targetYear) {
        return currentBalance;
      }
      
      // May should show current balance + one month of accrual if we're in April
      if (currentMonth === 3 && targetMonth === 4 && currentYear === targetYear) {
        return parseFloat((currentBalance + MONTHLY_ACCRUAL_RATE).toFixed(2));
      }
      
      // If the target date is after May, keep the May value (don't accumulate further)
      if (targetMonth > 4) {
        const mayEndDate = new Date(targetDate.getFullYear(), 4, 31); // May 31st
        
        // Calculate what the balance would be at the end of May
        const monthsToMay = differenceInMonths(mayEndDate, today);
        if (monthsToMay <= 0) return currentBalance; // Already past May
        return parseFloat((currentBalance + (monthsToMay * MONTHLY_ACCRUAL_RATE)).toFixed(2));
      }
      
      // For other cases, calculate normally
      const monthsAhead = differenceInMonths(targetDate, today);
      if (monthsAhead <= 0) return currentBalance; // Current or past month
      return parseFloat((currentBalance + (monthsAhead * MONTHLY_ACCRUAL_RATE)).toFixed(2));
    }
    
    // For holidays_current_year (CP 2025)
    if (type === 'holidays_current_year') {
      // Determine the accumulation period
      let accumulationStartDate: Date;
      let accumulationEndDate: Date;
      let cpYear: number;
      
      if (targetMonth <= 4) { // Jan to May
        cpYear = targetYear;
      } else { // June to Dec
        cpYear = targetYear + 1;
      }
      
      // Set accumulation period
      accumulationStartDate = new Date(cpYear - 1, 5, 1); // June 1st of previous year
      accumulationEndDate = new Date(cpYear, 4, 31);      // May 31st of CP year
      
      // If we're in May, don't accumulate for the next cycle yet
      if (targetMonth === 4) { // May
        return currentBalance;
      }
      
      // If target date is June exactly, explicitly calculate one month of accumulation
      if (targetMonth === 5 && targetDate.getFullYear() === accumulationStartDate.getFullYear()) {
        return parseFloat((currentBalance + MONTHLY_ACCRUAL_RATE).toFixed(2));
      }
      
      // For months after June, calculate based on months since June
      if (targetMonth > 5 && targetDate.getFullYear() === accumulationStartDate.getFullYear()) {
        const monthsSinceJune = targetMonth - 5; // 5 is June
        return parseFloat((currentBalance + ((monthsSinceJune + 1) * MONTHLY_ACCRUAL_RATE)).toFixed(2));
      }
      
      // Default case - calculate normally
      const monthsAhead = differenceInMonths(targetDate, today);
      if (monthsAhead <= 0) return currentBalance; // Current or past month
      return parseFloat((currentBalance + (monthsAhead * MONTHLY_ACCRUAL_RATE)).toFixed(2));
    }
    
    // Default behavior for other types
    const monthsAhead = differenceInMonths(targetDate, today);
    if (monthsAhead <= 0) return currentBalance; // Current or past month
    return parseFloat((currentBalance + (monthsAhead * MONTHLY_ACCRUAL_RATE)).toFixed(2));
  };

  // Get the selected month and year as a Date object
  const selectedMonth = new Date(year, month - 1, 1);
  
  // Generate forecast data for next 6 months from today (not the selected month)
  const generateForecastData = (balance: number, type: string) => {
    // Only generate forecast for CP balances
    if (type !== 'holidays_current_year' && type !== 'holidays_previous_year') return [];
    
    const today = new Date();
    const forecasts = [];
    
    for (let i = 1; i <= 6; i++) {
      const futureDate = addMonths(today, i);
      forecasts.push({
        month: format(futureDate, 'MMMM yyyy', { locale: fr }),
        balance: calculateForecastedBalance(balance, futureDate, type)
      });
    }
    
    return forecasts;
  };

  // Calculate the forecast for the selected month in the filter
  const getForecastForSelectedMonth = (balance: number, type: string) => {
    // Only forecast for CP balances
    if (type !== 'holidays_current_year' && type !== 'holidays_previous_year') return null;
    
    // Create date for selected month
    const targetDate = new Date(year, month - 1, 15); // Use middle of month to avoid edge cases
    
    // Always show forecast for the selected month
    return calculateForecastedBalance(balance, targetDate, type);
  };

  // Get the next month for the tooltip
  const getNextMonthForecast = (balance: number, type: string) => {
    // Only apply to CP balances
    if (type !== 'holidays_current_year' && type !== 'holidays_previous_year') return null;
    
    const today = new Date();
    const nextMonth = addMonths(today, 1);
    return calculateForecastedBalance(balance, nextMonth, type);
  };

  const isAbsenceDay = (day: Date) => {
    if (!absences) return false;
    
    // Format the day to YYYY-MM-DD for comparison with absence dates
    const year = day.getFullYear();
    const month = day.getMonth();
    const dayOfMonth = day.getDate();
    const dateString = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
    
    return absences.some(absence => {
      // First check if dates_with_values exists and use that
      if (absence.dates_with_values && Array.isArray(absence.dates_with_values)) {
        return absence.dates_with_values.some(
          (dateValue: { date: string, days: number }) => 
            dateValue.date.split('T')[0] === dateString
        );
      }
      
      // Fallback to start/end date range check
      const startDate = new Date(absence.start_date);
      startDate.setHours(0, 0, 0, 0);  // Set to start of day
      
      const endDate = new Date(absence.end_date);
      endDate.setHours(23, 59, 59, 999);  // Set to end of day
      
      const checkDate = new Date(day);
      checkDate.setHours(12, 0, 0, 0);  // Set to noon to avoid timezone issues
      
      return isWithinInterval(checkDate, { start: startDate, end: endDate });
    });
  };

  const getStatusBadgeColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-yellow-100 text-yellow-800';
      case 'approved': return 'bg-green-100 text-green-800';
      case 'rejected': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  // Function to get formatted absence type
  const getFormattedAbsenceType = (type: string) => {
    const typeMap = {
      'holidays_current_year': 'Congés payés',
      'holidays_previous_year': 'Congés payés (N-1)',
      'unpaid_leave': 'Congés sans solde', 
      'sick_leave': 'Maladie',
      'rtt': 'RTT',
      'exceptional_leave': 'Congé exceptionnel'
    };
    
    return typeMap[type as keyof typeof typeMap] || type;
  };

  const handleAbsenceSuccess = () => {
    setIsOpen(false);
    queryClient.invalidateQueries({ queryKey: ['absences'] });
    queryClient.invalidateQueries({ queryKey: ['absence-balances'] });
  };

  // Function to cancel a pending absence
  const handleCancelAbsence = async (absenceId: string) => {
    try {
      // Get the absence details first
      const { data: absence, error: fetchError } = await supabase
        .from('absences')
        .select('*')
        .eq('id', absenceId)
        .single();
      
      if (fetchError) {
        console.error('Error fetching absence:', fetchError);
        toast({
          title: "Erreur",
          description: "Impossible de récupérer les détails de l'absence",
          variant: "destructive",
          duration: 1500
        });
        return;
      }
      
      // Only allow canceling pending absences
      if (absence.status !== 'pending') {
        toast({
          title: "Action impossible",
          description: "Seules les absences en attente peuvent être annulées",
          variant: "destructive",
          duration: 1500
        });
        return;
      }
      
      // Delete the absence
      const { error: deleteError } = await supabase
        .from('absences')
        .delete()
        .eq('id', absenceId);
      
      if (deleteError) {
        console.error('Error deleting absence:', deleteError);
        toast({
          title: "Erreur",
          description: "Impossible d'annuler l'absence",
          variant: "destructive",
          duration: 1500
        });
        return;
      }
      
      // Check if we need to restore the balance
      if (absence.type === 'holidays_current_year' || 
          absence.type === 'holidays_previous_year' || 
          absence.type === 'holidays_two_years_ago' || 
          absence.type === 'rtt') {
        
        const daysToRestore = absence.days_count;
        const balanceType = absence.type;
        
        // Restore the balance by adding the days back
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error('No user found');
        
        // Get current balance
        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select(`*`)
          .eq('id', user.id)
          .single();
          
        if (profileError) {
          console.error('Error fetching profile:', profileError);
          // Continue despite error - the absence was already deleted
        } else {
          // Update the balance
          const currentBalance = profile[balanceType] || 0;
          const newBalance = currentBalance + daysToRestore;
          
          // Update the profile balance
          const { error: updateError } = await supabase
            .from('profiles')
            .update({ [balanceType]: newBalance })
            .eq('id', user.id);
            
          if (updateError) {
            console.error('Error restoring balance:', updateError);
            // Continue despite error - the absence was already deleted
          }
        }
      }
      
      // Success!
      toast({
        title: "Demande annulée",
        description: "L'absence a été annulée avec succès",
        duration: 1500
      });
      
      // Refresh data
      queryClient.invalidateQueries({ queryKey: ['absences'] });
      queryClient.invalidateQueries({ queryKey: ['absence-balances'] });
      
      // Close the dialog if it was open
      setAbsenceToCancel(null);
      
    } catch (error) {
      console.error('Error during absence cancellation:', error);
      toast({
        title: "Erreur",
        description: "Une erreur est survenue lors de l'annulation",
        variant: "destructive",
        duration: 1500
      });
    }
  };

  const getAbsenceTypeColor = (type: string) => {
    const typeToColor = {
      'holidays_current_year': 'bg-green-200 text-green-800',
      'holidays_previous_year': 'bg-green-200 text-green-800',
      'unpaid_leave': 'bg-orange-200 text-orange-800', 
      'sick_leave': 'bg-red-200 text-red-800',
      'rtt': 'bg-purple-200 text-purple-800',
      'exceptional_leave': 'bg-yellow-200 text-yellow-800'
    };
    
    return typeToColor[type as keyof typeof typeToColor] || 'bg-gray-200 text-gray-800';
  };

  const getAbsenceBorderColor = (type: string) => {
    const typeToBorderColor = {
      'holidays_current_year': 'border-green-200',
      'holidays_previous_year': 'border-green-200',
      'unpaid_leave': 'border-orange-200', 
      'sick_leave': 'border-red-200',
      'rtt': 'border-purple-200',
      'exceptional_leave': 'border-yellow-200'
    };
    
    return typeToBorderColor[type as keyof typeof typeToBorderColor] || 'border-gray-200';
  };

  if (isLoading) {
    return <div>Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex gap-4 mt-6">
        {balances?.filter(balance => balance.has_balance).map((balance) => {
          // Get forecast for this balance type for the selected month
          const forecast = getForecastForSelectedMonth(balance.balance, balance.type);
          const nextMonthForecast = getNextMonthForecast(balance.balance, balance.type);
          
          return (
            <div key={balance.type} className="p-4 bg-card rounded-lg border flex-1">
              <div className="flex justify-between items-start">
                <h3 className="font-medium">{balance.label}</h3>
                
                {(balance.type === 'holidays_current_year' || balance.type === 'holidays_previous_year') && (
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-8 w-8">
                        <InfoIcon className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-80">
                      <div className="space-y-2">
                        <h4 className="font-medium">Prévision des congés</h4>
                        <p className="text-sm text-muted-foreground">
                          Basé sur l'acquisition de {MONTHLY_ACCRUAL_RATE.toFixed(2)} jours par mois
                        </p>
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Mois</TableHead>
                              <TableHead className="text-right">Solde prévisionnel</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {generateForecastData(balance.balance, balance.type).map((forecast, index) => (
                              <TableRow key={index}>
                                <TableCell>{forecast.month}</TableCell>
                                <TableCell className="text-right font-medium">{typeof forecast.balance === 'number' ? forecast.balance.toFixed(2) : forecast.balance}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </PopoverContent>
                  </Popover>
                )}
              </div>
              <p className="text-2xl font-bold flex items-center">
                {typeof balance.balance === 'number' ? balance.balance.toFixed(2) : balance.balance}
                
                {/* Show forecast for the selected month if available */}
                {forecast !== null && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="ml-2 text-base text-blue-600 flex items-center">
                          <ChevronRight className="h-4 w-4" />
                          {forecast.toFixed(2)}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="right">
                        <p>Solde prévisionnel pour {format(selectedMonth, 'MMMM yyyy', { locale: fr })}<br/>
                        (basé sur une acquisition de {MONTHLY_ACCRUAL_RATE.toFixed(2)} jours par mois)</p>
                        {balance.type === 'holidays_current_year' && (
                          <p className="mt-1">
                            <span className="font-medium">Période d'accumulation:</span>{' '}
                            {selectedMonth.getMonth() < 5 ? (
                              // Before June, show previous year's cycle
                              <>Juin {selectedMonth.getFullYear() - 1} à Mai {selectedMonth.getFullYear()}</>
                            ) : (
                              // June or later, show current year's cycle
                              <>Juin {selectedMonth.getFullYear()} à Mai {selectedMonth.getFullYear() + 1}</>
                            )}
                          </p>
                        )}
                        {balance.type === 'holidays_previous_year' && (
                          <p className="mt-1">
                            <span className="font-medium">Période d'accumulation:</span> Juin {selectedMonth.getFullYear() - 1} à Mai {selectedMonth.getFullYear()}
                          </p>
                        )}
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
                
                {/* If no specific month forecast, show next month forecast */}
                {forecast === null && (balance.type === 'holidays_current_year' || balance.type === 'holidays_previous_year') && nextMonthForecast !== null && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="ml-2 text-base text-blue-600 flex items-center">
                          <ChevronRight className="h-4 w-4" />
                          {nextMonthForecast.toFixed(2)}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="right">
                        <p>Solde prévisionnel pour le mois prochain<br/>
                        (acquis à la fin du mois)</p>
                        {balance.type === 'holidays_current_year' && (
                          <p className="mt-1">
                            <span className="font-medium">Période d'accumulation:</span>{' '}
                            {new Date().getMonth() < 5 ? (
                              // Before June, show previous year's cycle
                              <>Juin {new Date().getFullYear() - 1} à Mai {new Date().getFullYear()}</>
                            ) : (
                              // June or later, show current year's cycle
                              <>Juin {new Date().getFullYear()} à Mai {new Date().getFullYear() + 1}</>
                            )}
                          </p>
                        )}
                        {balance.type === 'holidays_previous_year' && (
                          <p className="mt-1">
                            <span className="font-medium">Période d'accumulation:</span> Juin {new Date().getFullYear() - 1} à Mai {new Date().getFullYear()}
                          </p>
                        )}
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
              </p>
              <p className="text-sm text-muted-foreground">
                Prendre avant {balance.type === 'holidays_current_year' 
                  ? '28/02/2027'  // CP 2025 expiry
                  : balance.type === 'holidays_previous_year' 
                  ? '28/02/2026'  // CP 2024 expiry
                  : new Date(balance.expiry_date).toLocaleDateString()}
              </p>
            </div>
          );
        })}
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Mes demandes</h2>
          <Sheet open={isOpen} onOpenChange={setIsOpen}>
            <SheetTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Ajouter une absence
              </Button>
            </SheetTrigger>
            <SheetContent className="w-[400px] overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Nouvelle absence</SheetTitle>
              </SheetHeader>
              <AbsenceForm 
                onSuccess={handleAbsenceSuccess} 
                balances={balances || []} 
                selectedMonth={new Date(year, month - 1)}
                preSelectedDate={date}
              />
            </SheetContent>
          </Sheet>
        </div>

        <div className="border rounded-lg">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Dates</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Jours</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead className="w-[100px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {absences?.map((absence) => {
                // Group dates by consecutive ranges
                if (absence.dates_with_values && absence.dates_with_values.length > 0) {
                  // Sort dates chronologically
                  const sortedDates = [...absence.dates_with_values].sort((a, b) => 
                    new Date(a.date).getTime() - new Date(b.date).getTime()
                  );
                  
                  // Find consecutive date ranges
                  const dateRanges: { start: string, end: string, days: number[] }[] = [];
                  let currentRange: { start: string, end: string, days: number[] } | null = null;
                  
                  sortedDates.forEach((dateObj, index) => {
                    const currentDate = new Date(dateObj.date);
                    
                    if (!currentRange) {
                      // Start a new range
                      currentRange = { 
                        start: dateObj.date, 
                        end: dateObj.date, 
                        days: [dateObj.days] 
                      };
                    } else {
                      // Check if this date is consecutive with the previous date
                      const prevDate = new Date(sortedDates[index-1].date);
                      prevDate.setDate(prevDate.getDate() + 1);
                      
                      if (currentDate.getTime() === prevDate.getTime() && 
                          dateObj.days === sortedDates[index-1].days) {
                        // Extend current range
                        currentRange.end = dateObj.date;
                        currentRange.days.push(dateObj.days);
                      } else {
                        // End current range and start a new one
                        dateRanges.push(currentRange);
                        currentRange = { 
                          start: dateObj.date, 
                          end: dateObj.date, 
                          days: [dateObj.days] 
                        };
                      }
                    }
                    
                    // Add the last range if we're at the end
                    if (index === sortedDates.length - 1 && currentRange) {
                      dateRanges.push(currentRange);
                    }
                  });
                  
                  // Render each range as a separate row
                  return dateRanges.map((range, rangeIndex) => (
                    <TableRow key={`${absence.id}-${rangeIndex}`}>
                      <TableCell>
                        {range.start === range.end ? 
                          format(new Date(range.start), 'dd/MM/yyyy') : 
                          `${format(new Date(range.start), 'dd/MM/yyyy')} - ${format(new Date(range.end), 'dd/MM/yyyy')}`
                        }
                      </TableCell>
                      <TableCell>
                        {getFormattedAbsenceType(absence.type)}
                      </TableCell>
                      <TableCell>
                        {range.days[0] === 0.5 ? 
                          `${range.days.length * 0.5}` : 
                          range.days.length
                        }
                      </TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded-full text-xs ${getStatusBadgeColor(absence.status)}`}>
                          {absence.status === 'pending' ? 'En attente' : 
                           absence.status === 'approved' ? 'Approuvé' : 'Refusé'}
                        </span>
                      </TableCell>
                      <TableCell>
                        {absence.status === 'pending' && (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Annuler cette absence ?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Êtes-vous sûr de vouloir annuler cette demande d'absence ? 
                                  Cette action ne peut pas être annulée.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Annuler</AlertDialogCancel>
                                <AlertDialogAction 
                                  className="bg-red-500 hover:bg-red-600"
                                  onClick={() => handleCancelAbsence(absence.id)}
                                >
                                  Confirmer
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                      </TableCell>
                    </TableRow>
                  ));
                } else {
                  // Fallback to start/end dates if dates_with_values is not available
                  return (
                    <TableRow key={absence.id}>
                      <TableCell>
                        {format(new Date(absence.start_date), 'dd/MM/yyyy') === format(new Date(absence.end_date), 'dd/MM/yyyy') ?
                          format(new Date(absence.start_date), 'dd/MM/yyyy') :
                          `${format(new Date(absence.start_date), 'dd/MM/yyyy')} - ${format(new Date(absence.end_date), 'dd/MM/yyyy')}`
                        }
                      </TableCell>
                      <TableCell>
                        {getFormattedAbsenceType(absence.type)}
                      </TableCell>
                      <TableCell>
                        {absence.days_count}
                      </TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded-full text-xs ${getStatusBadgeColor(absence.status)}`}>
                          {absence.status === 'pending' ? 'En attente' : 
                           absence.status === 'approved' ? 'Approuvé' : 'Refusé'}
                        </span>
                      </TableCell>
                      <TableCell>
                        {absence.status === 'pending' && (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Annuler cette absence ?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Êtes-vous sûr de vouloir annuler cette demande d'absence ? 
                                  Cette action ne peut pas être annulée.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Annuler</AlertDialogCancel>
                                <AlertDialogAction 
                                  className="bg-red-500 hover:bg-red-600"
                                  onClick={() => handleCancelAbsence(absence.id)}
                                >
                                  Confirmer
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                }
              })}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="border rounded-lg p-4">
        <div className="text-center mb-4 font-medium">
          {format(selectedMonth, 'MMMM yyyy', { locale: fr })}
        </div>
        <Calendar
          mode="multiple"
          selected={selectedDates}
          onSelect={setSelectedDates}
          className="rounded-md"
          locale={fr}
          weekStartsOn={1}
          month={selectedMonth}
          defaultMonth={selectedMonth}
          disabled={(date) => date.getDay() === 0 || date.getDay() === 6}
          hideCaption
          components={{
            IconLeft: () => <></>,
            IconRight: () => <></>,
            Day: ({ date, displayMonth, ...props }) => {
              const dateStr = date.toISOString().split('T')[0];
              
              // Format the day to YYYY-MM-DD for absence checking
              const year = date.getFullYear();
              const month = date.getMonth();
              const dayOfMonth = date.getDate();
              const dateString = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
              
              // Find absences for this date
              let absenceTypeColor = "";
              let absenceBorderColor = "";
              let isHalfDayAbsence = false;
              let absenceTooltip = "";
              
              // Find all absences for this specific date
              const dateAbsences = absences?.flatMap(absence => {
                if (absence.dates_with_values && Array.isArray(absence.dates_with_values)) {
                  return absence.dates_with_values
                    .filter((dv: {date: string, days: number}) => dv.date.split('T')[0] === dateString)
                    .map((dv: {date: string, days: number}) => ({
                      type: absence.type,
                      days: dv.days,
                      status: absence.status
                    }));
                }
                return [];
              }) || [];
              
              // Determine styling based on the first absence found
              if (dateAbsences.length > 0) {
                const firstAbsence = dateAbsences[0];
                isHalfDayAbsence = firstAbsence.days === 0.5;
                
                if (isHalfDayAbsence) {
                  absenceBorderColor = getAbsenceBorderColor(firstAbsence.type);
                  absenceTooltip = `Demi-journée: ${getFormattedAbsenceType(firstAbsence.type)}`;
                } else {
                  absenceTypeColor = getAbsenceTypeColor(firstAbsence.type);
                  absenceTooltip = `Absence: ${getFormattedAbsenceType(firstAbsence.type)}`;
                }
              }
              
              // Check if we have any absence for this date
              const hasAbsence = dateAbsences.length > 0;

              // Handle day click - open the absence form
              const handleDayClick = (e: React.MouseEvent) => {
                // If there's already an absence, don't allow adding another
                if (hasAbsence) return;
                
                e.preventDefault();
                e.stopPropagation();
                
                // Set the clicked date and open the sheet
                setDate(date);
                setIsOpen(true);
              };

              return (
                <button
                  type="button"
                  {...props}
                  className={cn(
                    "relative h-9 w-9 p-0 font-normal",
                    hasAbsence && isHalfDayAbsence && "bg-white border-2 " + absenceBorderColor,
                    hasAbsence && !isHalfDayAbsence && absenceTypeColor,
                    !hasAbsence && "hover:bg-primary/10 cursor-pointer",
                    "hover:bg-accent rounded-md",
                    "focus:bg-accent focus:text-accent-foreground focus:ring-0"
                  )}
                  onClick={handleDayClick}
                  title={hasAbsence ? absenceTooltip : "Cliquez pour ajouter une absence"}
                >
                  {hasAbsence && (
                    <div className="absolute -top-1 -right-1 z-10">
                      <Palmtree className="h-3.5 w-3.5 text-slate-700 drop-shadow-sm" />
                    </div>
                  )}
                  <time dateTime={dateStr}>
                    {date.getDate()}
                  </time>
                </button>
              );
            },
          }}
        />
      </div>
    </div>
  );
} 