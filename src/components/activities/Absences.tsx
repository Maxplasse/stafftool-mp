import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Plus, Palmtree, ChevronRight, InfoIcon, ArrowLeft } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AbsenceForm } from './AbsenceForm';
import { useAbsences } from '@/hooks/useAbsences';
import { fr } from 'date-fns/locale';
import { 
  isSameDay, 
  isWithinInterval, 
  format, 
  addMonths, 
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
import CRACalendar from './CRACalendar';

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
  const [date, setDate] = useState<Date | undefined>();
  const [selectedDates, setSelectedDates] = useState<Date[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const queryClient = useQueryClient();
  const [currentStep, setCurrentStep] = useState<1 | 2>(1);
  const [visibleStep, setVisibleStep] = useState<1 | 2>(1);
  const [selectedAbsenceType, setSelectedAbsenceType] = useState<string | null>(null);
  
  // Mettre à jour visibleStep avec un léger délai pour permettre une transition fluide
  useEffect(() => {
    if (currentStep !== visibleStep) {
      const timer = setTimeout(() => {
        setVisibleStep(currentStep);
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [currentStep, visibleStep]);

  // Function to calculate forecasted balance based on current date and target date
  const calculateForecastedBalance = (currentBalance: number, targetDate: Date, type: string): number => {
    // Only apply accrual to CP balances
    if (type !== 'holidays_current_year' && type !== 'holidays_previous_year') return currentBalance;
    
    const today = new Date();
    today.setHours(0, 0, 0, 0); // Normalize to start of day
    
    const target = new Date(targetDate);
    target.setHours(0, 0, 0, 0); // Normalize to start of day
    
    // If target date is in the past or current month, return current balance
    if (target <= today) {
      return currentBalance;
    }
    
    const currentYear = today.getFullYear();
    const targetYear = target.getFullYear();
    const targetMonth = target.getMonth(); // 0-based (0 = January, 5 = June, etc.)
    
    // CP N-1 (holidays_previous_year) accumulates until end of May of current year
    if (type === 'holidays_previous_year') {
      // End of accumulation period for CP N-1 is May 31st of current year
      const accumulationEndDate = new Date(currentYear, 4, 31); // May 31st
      accumulationEndDate.setHours(23, 59, 59, 999);
      
      // If target date is after accumulation period, calculate up to end of May only
      let effectiveTargetDate = target;
      if (target > accumulationEndDate) {
        effectiveTargetDate = accumulationEndDate;
      }
      
      // Calculate months between today and effective target date (calendar months, not full months)
      const yearDiff = effectiveTargetDate.getFullYear() - today.getFullYear();
      const monthDiff = effectiveTargetDate.getMonth() - today.getMonth();
      const monthsToAdd = yearDiff * 12 + monthDiff;
      
      if (monthsToAdd <= 0) {
        return currentBalance; // No accumulation
      }
      
      return parseFloat((currentBalance + (monthsToAdd * MONTHLY_ACCRUAL_RATE)).toFixed(2));
    }
    
    // CP N (holidays_current_year) accumulates from June of current year to May of next year
    if (type === 'holidays_current_year') {
      // Start of accumulation period for CP N is June 1st of current year
      const accumulationStartDate = new Date(currentYear, 5, 1); // June 1st
      accumulationStartDate.setHours(0, 0, 0, 0);
      
      // End of accumulation period for CP N is May 31st of next year
      const accumulationEndDate = new Date(currentYear + 1, 4, 31); // May 31st of next year
      accumulationEndDate.setHours(23, 59, 59, 999);
      
      // If we haven't reached June yet, no accumulation for this CP cycle
      if (today < accumulationStartDate) {
        return currentBalance; // No accumulation yet
      }
      
      // If target is before June, no accumulation to show
      if (target < accumulationStartDate) {
        return currentBalance;
      }
      
      // If target date is after accumulation period, calculate up to end of May only
      let effectiveTargetDate = target;
      if (target > accumulationEndDate) {
        effectiveTargetDate = accumulationEndDate;
      }
      
      // Calculate months between today and effective target date (calendar months, not full months)
      const yearDiff = effectiveTargetDate.getFullYear() - today.getFullYear();
      const monthDiff = effectiveTargetDate.getMonth() - today.getMonth();
      const monthsToAdd = yearDiff * 12 + monthDiff;
      
      if (monthsToAdd <= 0) {
        return currentBalance; // No accumulation
      }
      
      return parseFloat((currentBalance + (monthsToAdd * MONTHLY_ACCRUAL_RATE)).toFixed(2));
    }
    
    // Default: no change
    return currentBalance;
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
    setCurrentStep(1);
    queryClient.invalidateQueries({ queryKey: ['absences'] });
    queryClient.invalidateQueries({ queryKey: ['absence-balances'] });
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
                        {balance.type === 'holidays_current_year' && (
                          <p className="text-xs text-muted-foreground border-l-2 border-blue-500 pl-2">
                            <strong>CP N :</strong> Accumulation de Juin {new Date().getFullYear()} à Mai {new Date().getFullYear() + 1}
                          </p>
                        )}
                        {balance.type === 'holidays_previous_year' && (
                          <p className="text-xs text-muted-foreground border-l-2 border-orange-500 pl-2">
                            <strong>CP N-1 :</strong> Accumulation jusqu'à Mai {new Date().getFullYear()} (fin du cycle)
                          </p>
                        )}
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
                            Juin {new Date().getFullYear()} à Mai {new Date().getFullYear() + 1}
                          </p>
                        )}
                        {balance.type === 'holidays_previous_year' && (
                          <p className="mt-1">
                            <span className="font-medium">Période d'accumulation:</span>{' '}
                            Jusqu'à Mai {new Date().getFullYear()} (fin du cycle)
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
                            Juin {new Date().getFullYear()} à Mai {new Date().getFullYear() + 1}
                          </p>
                        )}
                        {balance.type === 'holidays_previous_year' && (
                          <p className="mt-1">
                            <span className="font-medium">Période d'accumulation:</span>{' '}
                            Jusqu'à Mai {new Date().getFullYear()} (fin du cycle)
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
          <Dialog open={isOpen} onOpenChange={(open) => {
            setIsOpen(open);
            if (!open) {
              // Réinitialiser l'étape à 1 et nettoyer localStorage lors de la fermeture du dialogue
              console.log("Dialog fermé, réinitialisation à l'étape 1");
              setCurrentStep(1);
              setVisibleStep(1);
              setSelectedAbsenceType(null);
              
              // Nettoyer les données persistantes dans localStorage
              if (typeof window !== 'undefined') {
                localStorage.removeItem('absenceType');
              }
            }
          }}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Ajouter une absence
              </Button>
            </DialogTrigger>
            <DialogContent 
              className={cn(
                "max-h-[90vh] overflow-y-auto transition-all duration-300 ease-in-out transform",
                visibleStep === 1 
                  ? "sm:max-w-[400px]"
                  : "sm:max-w-[800px]"
              )}
            >
              <DialogHeader>
                <div className="flex items-center gap-2">
                  {currentStep === 2 && (
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={() => {
                        console.log("Bouton retour cliqué, étape actuelle:", currentStep);
                        setCurrentStep(1);
                        console.log("Après setCurrentStep, nouvelle étape:", 1);
                      }} 
                      className="p-0 h-8"
                    >
                      <ArrowLeft className="h-4 w-4 mr-1" />
                    </Button>
                  )}
                  <DialogTitle>
                    Nouvelle absence
                  </DialogTitle>
                </div>
              </DialogHeader>
              <AbsenceForm 
                key={`absence-form-${isOpen}-step-${currentStep}`}
                onSuccess={handleAbsenceSuccess} 
                balances={balances || []} 
                selectedMonth={new Date(year, month - 1)}
                preSelectedDate={date}
                onStepChange={(step) => {
                  console.log("Changement d'étape demandé:", step);
                  setCurrentStep(step);
                }}
                onTypeChange={(type) => {
                  console.log("Type d'absence sélectionné:", type);
                  setSelectedAbsenceType(type);
                }}
                currentStep={currentStep}
              />
            </DialogContent>
          </Dialog>
        </div>

        <div className="border rounded-lg">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Dates</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Jours</TableHead>
                <TableHead>Statut</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {absences?.filter(absence => {
                // Filter absences to only show those with dates in the current month
                const currentMonthStart = new Date(year, month - 1, 1); // Start of selected month
                const currentMonthEnd = new Date(year, month, 0); // End of selected month
                
                // Check if any date in dates_with_values falls within the current month
                if (absence.dates_with_values) {
                  if (Array.isArray(absence.dates_with_values)) {
                    return absence.dates_with_values.some((dv: any) => {
                      const absenceDate = new Date(dv.date);
                      return absenceDate >= currentMonthStart && absenceDate <= currentMonthEnd;
                    });
                  } else if (typeof absence.dates_with_values === 'object') {
                    // If dates_with_values is an object with date keys
                    return Object.keys(absence.dates_with_values).some(dateStr => {
                      const absenceDate = new Date(dateStr);
                      return absenceDate >= currentMonthStart && absenceDate <= currentMonthEnd;
                    });
                  }
                }
                
                // If no specific dates are found, fallback to checking if start/end date overlaps with current month
                const startDate = new Date(absence.start_date);
                const endDate = new Date(absence.end_date);
                
                return (
                  // Check if date range overlaps with current month
                  (startDate <= currentMonthEnd && endDate >= currentMonthStart)
                );
              }).map((absence) => {
                // Group dates by consecutive ranges
                if (absence.dates_with_values && absence.dates_with_values.length > 0) {
                  // Filter dates to only include those in the current month
                  const currentMonthStart = new Date(year, month - 1, 1);
                  const currentMonthEnd = new Date(year, month, 0);
                  
                  const filteredDates = absence.dates_with_values.filter((dv: any) => {
                    const absenceDate = new Date(dv.date);
                    return absenceDate >= currentMonthStart && absenceDate <= currentMonthEnd;
                  });
                  
                  // Sort dates chronologically
                  const sortedDates = [...filteredDates].sort((a, b) => 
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
                    </TableRow>
                  ));
                } else {
                  // Fallback to start/end dates if dates_with_values is not available
                  // Filter to show only if dates overlap with current month
                  const startDate = new Date(absence.start_date);
                  const endDate = new Date(absence.end_date);
                  const currentMonthStart = new Date(year, month - 1, 1);
                  const currentMonthEnd = new Date(year, month, 0);
                  
                  // Calculate days in current month for this absence
                  let daysInMonth = absence.days_count;
                  
                  // If the absence spans multiple months, calculate only days in current month
                  if (startDate < currentMonthStart || endDate > currentMonthEnd) {
                    const startForCalc = startDate < currentMonthStart ? currentMonthStart : startDate;
                    const endForCalc = endDate > currentMonthEnd ? currentMonthEnd : endDate;
                    
                    // Simple approximation - would need more complex logic for a precise count
                    const millisInDay = 24 * 60 * 60 * 1000;
                    const absenceDuration = endDate.getTime() - startDate.getTime();
                    const monthDuration = endForCalc.getTime() - startForCalc.getTime();
                    
                    if (absenceDuration > 0) {
                      daysInMonth = Math.ceil(absence.days_count * (monthDuration / absenceDuration));
                    }
                  }
                  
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
                        {daysInMonth}
                      </TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded-full text-xs ${getStatusBadgeColor(absence.status)}`}>
                          {absence.status === 'pending' ? 'En attente' : 
                           absence.status === 'approved' ? 'Approuvé' : 'Refusé'}
                        </span>
                      </TableCell>
                    </TableRow>
                  );
                }
              })}
            </TableBody>
          </Table>
        </div>
      </div>

      <CRACalendar 
        year={year} 
        month={month}
        onDayClick={(date) => {
          // Only handle clicks for days without absences
          const year = date.getFullYear();
          const month = date.getMonth();
          const dayOfMonth = date.getDate();
          const dateString = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
          
          // Find all absences for this specific date - only check dates_with_values
          const hasAbsence = absences?.some(absence => {
            // Check if the date appears in dates_with_values
            if (absence.dates_with_values) {
              if (Array.isArray(absence.dates_with_values)) {
                return absence.dates_with_values.some(
                  (dv: {date: string, days: number}) => 
                    (dv.date && dv.date.split('T')[0] === dateString) ||
                    (typeof dv === 'object' && dv.date === dateString)
                );
              } else if (typeof absence.dates_with_values === 'object') {
                // If dates_with_values is an object with date keys
                return !!absence.dates_with_values[dateString];
              }
            }
            
            // No fallback to start/end date range - we only check specific dates
            return false;
          });
          
          if (!hasAbsence) {
            setDate(date);
            setIsOpen(true);
          }
        }}
      />
    </div>
  );
} 