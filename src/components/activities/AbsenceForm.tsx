import { useState, useCallback, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { AbsenceBalance, AbsenceType } from '@/lib/types/absence';
import { differenceInBusinessDays, format, addMonths, subMonths, startOfMonth, endOfMonth } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { fr } from 'date-fns/locale';
import { DayPicker, DateRange } from "react-day-picker";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { isWorkingDay } from '@/lib/utils/holidays';

type DurationType = 'half_day' | 'full_day' | 'multiple_days';

interface AbsenceFormProps {
  onSuccess: () => void;
  balances: AbsenceBalance[];
  selectedMonth?: Date;
}

interface ExistingAbsence {
  date: string;
  days: number;
  type: AbsenceType;
}

export function AbsenceForm({ onSuccess, balances, selectedMonth }: AbsenceFormProps) {
  const [type, setType] = useState<AbsenceType>();
  const [durationType, setDurationType] = useState<DurationType>('full_day');
  const [date, setDate] = useState<Date>();
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const [halfDayPeriod, setHalfDayPeriod] = useState<'morning' | 'afternoon'>('morning');
  const [currentMonth, setCurrentMonth] = useState<Date>(selectedMonth || new Date());
  const [existingAbsences, setExistingAbsences] = useState<ExistingAbsence[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  // Fetch existing absences when the month changes
  useEffect(() => {
    const fetchExistingAbsences = async () => {
      try {
        setIsLoading(true);
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const start = startOfMonth(currentMonth);
        const end = endOfMonth(currentMonth);
        
        // Log fetch parameters for debugging
        console.log('Fetching absences for period:', {
          start: start.toISOString().split('T')[0],
          end: end.toISOString().split('T')[0],
          userId: user.id
        });
        
        // First fetch all absences that overlap with this month (similar to Absences.tsx)
        const startMonthStr = start.toISOString().split('T')[0];
        const endMonthStr = end.toISOString().split('T')[0];
        const nextMonthStr = addMonths(start, 1).toISOString().split('T')[0];
        
        // Get absences that overlap with the current month
        const { data: absencesData, error: absencesError } = await supabase
          .from('absences')
          .select('*, dates_with_values')
          .eq('user_id', user.id)
          .or(`and(start_date.gte.${startMonthStr},start_date.lt.${nextMonthStr}),and(end_date.gte.${startMonthStr},end_date.lt.${nextMonthStr}),and(start_date.lte.${startMonthStr},end_date.gte.${nextMonthStr})`);
          
        if (absencesError) {
          console.error('Error fetching absences:', absencesError);
          return;
        }
        
        console.log('Raw absences data:', absencesData);
        
        // Convert to the format we need for the calendar
        // Extract all the individual dates from the absences
        const formattedData: ExistingAbsence[] = [];
        
        absencesData?.forEach(absence => {
          // Use dates_with_values if available
          if (absence.dates_with_values && Array.isArray(absence.dates_with_values)) {
            absence.dates_with_values.forEach((dateValue: { date: string, days: number }) => {
              // Adjust for the day offset by subtracting one day from the date
              const rawDateStr = dateValue.date.split('T')[0];
              const dateObj = new Date(rawDateStr);
              dateObj.setDate(dateObj.getDate() - 1); // Subtract one day to fix offset
              const correctedDateStr = dateObj.toISOString().split('T')[0];
              
              // Only add dates within the current month
              const absDate = new Date(correctedDateStr + 'T12:00:00Z');
              
              if (absDate >= start && absDate <= end) {
                formattedData.push({
                  date: correctedDateStr,
                  days: dateValue.days,
                  type: absence.type as AbsenceType
                });
              }
            });
          } else {
            // Fallback: Generate dates between start_date and end_date
            // Fix the date shifting by properly parsing the dates without timezone issues
            const startDateStr = absence.start_date.split('T')[0];
            const endDateStr = absence.end_date.split('T')[0];
            
            // Create dates and adjust by subtracting one day
            const startDateObj = new Date(startDateStr);
            const endDateObj = new Date(endDateStr);
            startDateObj.setDate(startDateObj.getDate() - 1);
            endDateObj.setDate(endDateObj.getDate() - 1);
            
            const startDate = new Date(startDateObj.toISOString().split('T')[0] + 'T12:00:00Z');
            const endDate = new Date(endDateObj.toISOString().split('T')[0] + 'T12:00:00Z');
            
            const current = new Date(startDate);
            
            while (current <= endDate) {
              // Only add dates within the current month
              if (current >= start && current <= end) {
                formattedData.push({
                  date: current.toISOString().split('T')[0],
                  days: 1, // Default to full day if no detailed info
                  type: absence.type as AbsenceType
                });
              }
              current.setDate(current.getDate() + 1);
            }
          }
        });
        
        console.log('Formatted absence dates with adjusted dates:', formattedData.map(item => {
          const originalDate = new Date(item.date);
          const nextDay = new Date(originalDate);
          nextDay.setDate(nextDay.getDate() + 1);
          
          return {
            ...item,
            jsDate: originalDate.toISOString(),
            nextDayDate: nextDay.toISOString(),
            localDate: originalDate.toLocaleDateString()
          };
        }));
        
        // Log the calendar date range we're displaying
        console.log('Calendar date range:', {
          startOfMonth: start.toISOString(),
          endOfMonth: end.toISOString()
        });
        
        setExistingAbsences(formattedData);
      } catch (error) {
        console.error('Error in fetchExistingAbsences:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchExistingAbsences();
  }, [currentMonth]);

  // Direct handlers with explicit inline rendering
  const handleDateClick = useCallback((selectedDate: Date) => {
    console.log('Date directly clicked:', selectedDate);
    // Check if date has an existing absence
    const dateString = selectedDate.toISOString().split('T')[0];
    const hasExistingAbsence = existingAbsences.some(absence => absence.date === dateString);
    
    if (hasExistingAbsence) {
      toast({
        title: "Date non disponible",
        description: "Vous avez déjà une absence à cette date",
        variant: "destructive"
      });
      return false;
    }
    
    if (isWorkingDay(selectedDate)) {
      setDate(selectedDate);
      return true; // indicate success
    }
    return false; // not a working day
  }, [existingAbsences, toast]);
  
  const handleRangeStartClick = useCallback((selectedDate: Date) => {
    console.log('Range start directly clicked:', selectedDate);
    // Check if date has an existing absence
    const dateString = selectedDate.toISOString().split('T')[0];
    const hasExistingAbsence = existingAbsences.some(absence => absence.date === dateString);
    
    if (hasExistingAbsence) {
      toast({
        title: "Date non disponible",
        description: "Vous avez déjà une absence à cette date",
        variant: "destructive"
      });
      return false;
    }
    
    if (isWorkingDay(selectedDate)) {
      setDateRange({ from: selectedDate, to: dateRange?.to });
      return true;
    }
    return false;
  }, [dateRange, existingAbsences, toast]);
  
  const handleRangeEndClick = useCallback((selectedDate: Date) => {
    console.log('Range end directly clicked:', selectedDate);
    // For range end, we need to check all dates between start and end
    if (!dateRange?.from) return false;
    
    if (isWorkingDay(selectedDate) && dateRange.from && selectedDate >= dateRange.from) {
      // Check if any date in the range has an existing absence
      const start = new Date(dateRange.from);
      const end = new Date(selectedDate);
      const current = new Date(start);
      
      while (current <= end) {
        const dateString = current.toISOString().split('T')[0];
        const hasExistingAbsence = existingAbsences.some(absence => absence.date === dateString);
        
        if (hasExistingAbsence) {
          toast({
            title: "Période non disponible",
            description: `Vous avez déjà une absence le ${new Date(dateString).toLocaleDateString('fr-FR')}`,
            variant: "destructive"
          });
          return false;
        }
        current.setDate(current.getDate() + 1);
      }
      
      setDateRange({ from: dateRange.from, to: selectedDate });
      return true;
    }
    return false;
  }, [dateRange, existingAbsences, toast]);

  const handlePreviousMonth = () => {
    setCurrentMonth(prev => subMonths(prev, 1));
  };

  const handleNextMonth = () => {
    setCurrentMonth(prev => addMonths(prev, 1));
  };

  const calculateDaysCount = (): number => {
    switch (durationType) {
      case 'half_day':
        return 0.5;
      case 'full_day':
        return isWorkingDay(date!) ? 1 : 0;
      case 'multiple_days':
        if (!dateRange?.from || !dateRange?.to) return 0;
        let count = 0;
        const current = new Date(dateRange.from);
        while (current <= dateRange.to) {
          if (isWorkingDay(current)) {
            count++;
          }
          current.setDate(current.getDate() + 1);
        }
        return count;
      default:
        return 0;
    }
  };

  const generateDatesWithValues = (startDate: Date, endDate: Date): { date: string; days: number }[] => {
    const datesWithValues: { date: string; days: number }[] = [];
    const currentDate = new Date(startDate);
    currentDate.setHours(12);
    const finalDate = new Date(endDate);
    finalDate.setHours(12);
    
    while (currentDate <= finalDate) {
      if (isWorkingDay(currentDate)) {
        const formattedDate = currentDate.toISOString().split('T')[0];
        // For half-day absences, only the specific date will have 0.5 days
        const dayValue = durationType === 'half_day' && 
                        currentDate.getDate() === startDate.getDate() && 
                        currentDate.getMonth() === startDate.getMonth() && 
                        currentDate.getFullYear() === startDate.getFullYear() 
                        ? 0.5 : 1;
        datesWithValues.push({ 
          date: formattedDate, 
          days: dayValue 
        });
      }
      currentDate.setDate(currentDate.getDate() + 1);
    }
    return datesWithValues;
  };

  const handleSubmit = async () => {
    try {
      console.log('Submit clicked, values:', { 
        type, 
        durationType, 
        date, 
        dateRange, 
        halfDayPeriod 
      });
      
      if (!type) {
        toast({
          title: "Erreur",
          description: "Veuillez sélectionner un type d'absence",
          variant: "destructive"
        });
        return;
      }

      if ((durationType === 'half_day' || durationType === 'full_day') && !date) {
        toast({
          title: "Erreur",
          description: "Veuillez sélectionner une date",
          variant: "destructive"
        });
        return;
      }

      if (durationType === 'multiple_days' && (!dateRange?.from || !dateRange?.to)) {
        toast({
          title: "Erreur",
          description: "Veuillez sélectionner une période",
          variant: "destructive"
        });
        return;
      }

      const daysCount = calculateDaysCount();
      console.log('Days count:', daysCount);
      
      // Only check balance for types that have balance
      const selectedBalance = balances.find(b => b.type === type);
      console.log('Selected balance:', selectedBalance);
      
      // Skip the balance check to let the server handle it accurately
      // The server has the most up-to-date balance information in the profile
      // This avoids issues with accrued days calculation differences between client and server

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('No user found');

      const fixDate = (d: Date) => {
        const date = new Date(d);
        date.setHours(12);
        return date.toISOString();
      };

      let startDate, endDate;
      if (durationType === 'multiple_days' && dateRange?.from && dateRange?.to) {
        startDate = dateRange.from;
        endDate = dateRange.to;
      } else if (date) {
        startDate = date;
        endDate = date;
      } else {
        toast({
          title: "Erreur",
          description: "Problème avec la sélection de date",
          variant: "destructive"
        });
        return;
      }

      const dates_with_values = durationType === 'multiple_days' && dateRange?.from && dateRange?.to
        ? generateDatesWithValues(dateRange.from, dateRange.to)
        : generateDatesWithValues(date!, date!);

      console.log('Dates with values:', dates_with_values);

      // Create legacy dates_list for backwards compatibility
      const dates_list = dates_with_values.map(item => item.date);

      console.log('Calling create_absence with params:', {
        p_user_id: user.id,
        p_type: type,
        p_start_date: fixDate(startDate),
        p_end_date: fixDate(endDate),
        p_half_day: durationType === 'half_day' ? halfDayPeriod : null,
        p_days_count: daysCount,
        p_dates_list: dates_list,
        p_dates_with_values: dates_with_values
      });

      // Pass the p_dates_with_values as direct object (Supabase will handle JSON conversion)
      const { error: rpcError } = await supabase.rpc('create_absence', {
        p_user_id: user.id,
        p_type: type,
        p_start_date: fixDate(startDate),
        p_end_date: fixDate(endDate),
        p_half_day: durationType === 'half_day' ? halfDayPeriod : null,
        p_days_count: daysCount,
        p_dates_list: dates_list,
        p_dates_with_values: dates_with_values
      });

      if (rpcError) {
        // Show a more descriptive error message when the balance is insufficient
        if (rpcError.message.includes('Insufficient balance')) {
          toast({
            title: "Solde insuffisant",
            description: `Vous n'avez pas assez de jours disponibles pour ce type d'absence.`,
            variant: "destructive"
          });
          return;
        }
        
        // Display the specific error message from the database
        console.error('RPC Error:', rpcError);
        toast({
          title: "Erreur",
          description: rpcError.message || "Une erreur s'est produite lors de l'enregistrement de l'absence",
          variant: "destructive"
        });
        return;
      }

      toast({
        title: "Succès",
        description: "Absence enregistrée"
      });
      onSuccess();
    } catch (error) {
      console.error('Error submitting absence:', error);
      toast({
        title: "Erreur",
        description: "Impossible d'enregistrer l'absence",
        variant: "destructive"
      });
    }
  };

  const renderDatePicker = () => {
    // Render a calendar with clickable days directly
    const today = new Date();
    const month = currentMonth.getMonth();
    const year = currentMonth.getFullYear();
    
    // Create a calendar grid for the current month
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    
    // Get the day of the week for the first day (0 = Sunday, 1 = Monday, etc.)
    let firstDayOfWeek = firstDay.getDay();
    if (firstDayOfWeek === 0) firstDayOfWeek = 7; // Convert Sunday from 0 to 7 for easier calculation
    
    // Create an array of week days
    const weekDays = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
    
    // Create an array of days to display
    const days = [];
    
    // Add empty cells for days before the first day of the month
    for (let i = 1; i < firstDayOfWeek; i++) {
      days.push(null);
    }
    
    // Add days of the month
    for (let i = 1; i <= lastDay.getDate(); i++) {
      days.push(new Date(year, month, i));
    }
    
    return (
      <div className="border rounded-md p-3">
        <div className="flex justify-between items-center mb-4">
          <button 
            type="button" 
            onClick={handlePreviousMonth}
            className="w-8 h-8 flex items-center justify-center hover:bg-gray-100 rounded-full"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="font-medium">
            {new Date(year, month).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
          </div>
          <button 
            type="button" 
            onClick={handleNextMonth}
            className="w-8 h-8 flex items-center justify-center hover:bg-gray-100 rounded-full"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        
        <div className="grid grid-cols-7 gap-1 mb-2">
          {weekDays.map((day, index) => (
            <div key={index} className="text-center text-sm text-gray-500 font-medium">
              {day}
            </div>
          ))}
        </div>
        
        <div className="grid grid-cols-7 gap-1">
          {days.map((day, index) => {
            if (!day) {
              return <div key={`empty-${index}`} className="h-8 w-8" />;
            }
            
            const isToday = 
              day.getDate() === today.getDate() && 
              day.getMonth() === today.getMonth() && 
              day.getFullYear() === today.getFullYear();
            
            const isSelected = durationType === 'multiple_days'
              ? (dateRange?.from && day.getTime() === dateRange.from.getTime()) || 
                (dateRange?.to && day.getTime() === dateRange.to.getTime())
              : date && day.getTime() === date.getTime();
            
            const isInRange = durationType === 'multiple_days' && 
              dateRange?.from && 
              dateRange?.to && 
              day >= dateRange.from && 
              day <= dateRange.to;
            
            // Check if this day has an existing absence
            const dateString = day.toISOString().split('T')[0];
            
            // Simple direct match now that we've already adjusted the dates
            const existingAbsence = existingAbsences.find(absence => 
              absence.date.split('T')[0] === dateString
            );
            
            const hasExistingAbsence = Boolean(existingAbsence);
            
            const isDisabled = !isWorkingDay(day) || hasExistingAbsence;
            
            // Handle click based on current mode
            const handleClick = () => {
              if (isDisabled) return;
              
              if (durationType === 'multiple_days') {
                if (!dateRange?.from) {
                  handleRangeStartClick(day);
                } else if (!dateRange?.to) {
                  handleRangeEndClick(day);
                } else {
                  // Reset range and set new start
                  setDateRange({ from: day, to: undefined });
                }
              } else {
                handleDateClick(day);
              }
            };
            
            // Determine background color for existing absences by type
            let absenceTypeColor = "";
            if (hasExistingAbsence && existingAbsence) {
              console.log(`Coloring day ${dateString} for absence type:`, existingAbsence.type);
              
              // Use a simple mapping approach for the type to color
              const typeToColor = {
                'holidays_current_year': 'bg-green-200',
                'holidays_previous_year': 'bg-green-200',
                'unpaid_leave': 'bg-orange-200', 
                'sick_leave': 'bg-red-200',
                'rtt': 'bg-purple-200',
                'exceptional_leave': 'bg-yellow-200'
              };
              
              // Get the color from the mapping or use gray as fallback
              absenceTypeColor = typeToColor[existingAbsence.type as keyof typeof typeToColor] || 'bg-gray-200';
              console.log(`Applied color for ${dateString}:`, absenceTypeColor);
            }
            
            const buttonClasses = cn(
              "h-8 w-8 rounded-full flex items-center justify-center text-sm",
              // Apply styles in order of priority
              hasExistingAbsence ? absenceTypeColor : "", // Absence color has highest priority
              hasExistingAbsence && "font-bold !text-black", // Make text bold and force black color with higher specificity
              !hasExistingAbsence && isSelected && "bg-blue-600 text-white",
              !hasExistingAbsence && !isSelected && isInRange && "bg-blue-100",
              !hasExistingAbsence && !isSelected && !isInRange && isToday && "bg-gray-100",
              isDisabled ? "text-gray-300 cursor-not-allowed" : "hover:bg-gray-100 cursor-pointer"
            );
            
            return (
              <button
                key={day.getTime()}
                type="button"
                onClick={handleClick}
                className={buttonClasses}
                disabled={isDisabled}
                title={hasExistingAbsence ? `Absence: ${balances.find(b => b.type === existingAbsence?.type)?.label || 'Absence'}` : ''}
              >
                {day.getDate()}
              </button>
            );
          })}
        </div>
        
        {/* Show current selection */}
        <div className="mt-3 text-sm">
          {durationType === 'multiple_days' ? (
            <div>
              {dateRange?.from && (
                <div>Début: {dateRange.from.toLocaleDateString('fr-FR')}</div>
              )}
              {dateRange?.to && (
                <div>Fin: {dateRange.to.toLocaleDateString('fr-FR')}</div>
              )}
            </div>
          ) : date ? (
            <div>Sélection: {date.toLocaleDateString('fr-FR')}</div>
          ) : null}
        </div>
        
        {/* Show legend for absence types */}
        <div className="mt-4 text-xs space-y-1">
          <div className="font-medium">Légende:</div>
          <div className="flex flex-wrap gap-2">
            <div className="flex items-center space-x-1">
              <div className="w-3 h-3 rounded-full bg-green-200"></div>
              <span>Congés payés</span>
            </div>
            <div className="flex items-center space-x-1">
              <div className="w-3 h-3 rounded-full bg-orange-200"></div>
              <span>Congés sans solde</span>
            </div>
            <div className="flex items-center space-x-1">
              <div className="w-3 h-3 rounded-full bg-red-200"></div>
              <span>Maladie</span>
            </div>
            <div className="flex items-center space-x-1">
              <div className="w-3 h-3 rounded-full bg-purple-200"></div>
              <span>RTT</span>
            </div>
            <div className="flex items-center space-x-1">
              <div className="w-3 h-3 rounded-full bg-yellow-200"></div>
              <span>Congé exceptionnel</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 pt-6">
      <div className="space-y-4">
        <Label>Type d'absence</Label>
        <RadioGroup value={type} onValueChange={(v) => setType(v as AbsenceType)}>
          {balances.map((balance) => (
            <div key={balance.type} className="flex items-center space-x-2">
              <RadioGroupItem value={balance.type} id={balance.type} />
              <Label htmlFor={balance.type}>
                {balance.label}
                {balance.has_balance && ` (${balance.balance} jours)`}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </div>

      <div className="space-y-4">
        <Label>Durée</Label>
        <RadioGroup value={durationType} onValueChange={(v) => setDurationType(v as DurationType)}>
          <div className="flex items-center space-x-2">
            <RadioGroupItem value="half_day" id="half_day" />
            <Label htmlFor="half_day">Demi-journée</Label>
          </div>
          <div className="flex items-center space-x-2">
            <RadioGroupItem value="full_day" id="full_day" />
            <Label htmlFor="full_day">Journée</Label>
          </div>
          <div className="flex items-center space-x-2">
            <RadioGroupItem value="multiple_days" id="multiple_days" />
            <Label htmlFor="multiple_days">Plusieurs journées</Label>
          </div>
        </RadioGroup>
      </div>

      {(durationType === 'half_day' || durationType === 'full_day' || durationType === 'multiple_days') && (
        <div className="space-y-4">
          <Label>{durationType === 'multiple_days' ? 'Période' : 'Date'}</Label>
          {isLoading ? (
            <div className="flex justify-center p-4">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
            </div>
          ) : (
            renderDatePicker()
          )}
          
          {durationType === 'half_day' && date && (
            <RadioGroup value={halfDayPeriod} onValueChange={(v) => setHalfDayPeriod(v as 'morning' | 'afternoon')}>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="morning" id="morning" />
                <Label htmlFor="morning">Matin</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="afternoon" id="afternoon" />
                <Label htmlFor="afternoon">Après-midi</Label>
              </div>
            </RadioGroup>
          )}
        </div>
      )}

      <Button onClick={handleSubmit} className="w-full">
        Enregistrer
      </Button>
    </div>
  );
} 