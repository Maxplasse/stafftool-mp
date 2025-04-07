import { useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { AbsenceBalance, AbsenceType } from '@/lib/types/absence';
import { differenceInBusinessDays, format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { CalendarIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { fr } from 'date-fns/locale';
import { DayPicker, DateRange } from "react-day-picker";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { isWorkingDay } from '@/lib/utils/holidays';

type DurationType = 'half_day' | 'full_day' | 'multiple_days';

interface AbsenceFormProps {
  onSuccess: () => void;
  balances: AbsenceBalance[];
}

export function AbsenceForm({ onSuccess, balances }: AbsenceFormProps) {
  const [type, setType] = useState<AbsenceType>();
  const [durationType, setDurationType] = useState<DurationType>('full_day');
  const [date, setDate] = useState<Date>();
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const [halfDayPeriod, setHalfDayPeriod] = useState<'morning' | 'afternoon'>('morning');
  const { toast } = useToast();

  // Direct handlers with explicit inline rendering
  const handleDateClick = useCallback((selectedDate: Date) => {
    console.log('Date directly clicked:', selectedDate);
    if (isWorkingDay(selectedDate)) {
      setDate(selectedDate);
      return true; // indicate success
    }
    return false; // not a working day
  }, []);
  
  const handleRangeStartClick = useCallback((selectedDate: Date) => {
    console.log('Range start directly clicked:', selectedDate);
    if (isWorkingDay(selectedDate)) {
      setDateRange({ from: selectedDate, to: dateRange?.to });
      return true;
    }
    return false;
  }, [dateRange]);
  
  const handleRangeEndClick = useCallback((selectedDate: Date) => {
    console.log('Range end directly clicked:', selectedDate);
    if (isWorkingDay(selectedDate) && dateRange?.from && selectedDate >= dateRange.from) {
      setDateRange({ from: dateRange.from, to: selectedDate });
      return true;
    }
    return false;
  }, [dateRange]);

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
    const month = date?.getMonth() || today.getMonth();
    const year = date?.getFullYear() || today.getFullYear();
    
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
            className="p-1 rounded-md hover:bg-gray-100"
            onClick={() => {
              const newDate = new Date(year, month - 1, 1);
              if (durationType === 'full_day' || durationType === 'half_day') {
                setDate(undefined);
              } else {
                setDateRange(undefined);
              }
            }}
          >
            <ChevronLeftIcon className="h-4 w-4" />
          </button>
          <div className="font-medium">
            {new Date(year, month).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
          </div>
          <button 
            type="button"
            className="p-1 rounded-md hover:bg-gray-100"
            onClick={() => {
              const newDate = new Date(year, month + 1, 1);
              if (durationType === 'full_day' || durationType === 'half_day') {
                setDate(undefined);
              } else {
                setDateRange(undefined);
              }
            }}
          >
            <ChevronRightIcon className="h-4 w-4" />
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
            
            const isDisabled = !isWorkingDay(day);
            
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
            
            return (
              <button
                key={day.getTime()}
                type="button"
                onClick={handleClick}
                className={cn(
                  "h-8 w-8 rounded-full flex items-center justify-center text-sm",
                  isToday && "bg-gray-100",
                  isSelected && "bg-blue-600 text-white",
                  isInRange && !isSelected && "bg-blue-100",
                  isDisabled ? "text-gray-300 cursor-not-allowed" : "hover:bg-gray-100 cursor-pointer"
                )}
                disabled={isDisabled}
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
          {renderDatePicker()}
          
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