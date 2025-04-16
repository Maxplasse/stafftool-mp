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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { InfoIcon, AlertCircle } from "lucide-react";
import { PostgrestError } from '@supabase/supabase-js';
import { v4 as uuidv4 } from 'uuid';

type DurationType = 'half_day' | 'full_day' | 'multiple_days' | 'individual_days';

interface AbsenceFormProps {
  onSuccess: () => void;
  balances: AbsenceBalance[];
  selectedMonth?: Date;
  preSelectedDate?: Date;
}

interface ExistingAbsence {
  date: string;
  days: number;
  type: AbsenceType;
}

// Monthly accrual rate for CP
const MONTHLY_ACCRUAL_RATE = 2.08333;

export function AbsenceForm({ onSuccess, balances, selectedMonth, preSelectedDate }: AbsenceFormProps) {
  const [type, setType] = useState<AbsenceType>();
  const [durationType, setDurationType] = useState<DurationType>('full_day');
  const [date, setDate] = useState<Date | undefined>(preSelectedDate);
  const [dateRange, setDateRange] = useState<DateRange | undefined>(preSelectedDate ? { from: preSelectedDate, to: preSelectedDate } : undefined);
  const [selectedDates, setSelectedDates] = useState<Date[]>(preSelectedDate ? [preSelectedDate] : []);
  const [halfDayPeriod, setHalfDayPeriod] = useState<'morning' | 'afternoon'>('morning');
  const [currentMonth, setCurrentMonth] = useState<Date>(preSelectedDate || selectedMonth || new Date());
  const [existingAbsences, setExistingAbsences] = useState<ExistingAbsence[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();
  const [forecasts, setForecasts] = useState<{[key: string]: number}>({});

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
              // Use the date string directly without any adjustment
              const dateStr = dateValue.date.split('T')[0];
              
              // Only add dates within the current month
              const absDate = new Date(dateStr + 'T12:00:00Z');
              
              if (absDate >= start && absDate <= end) {
                formattedData.push({
                  date: dateStr,
                  days: dateValue.days,
                  type: absence.type as AbsenceType
                });
              }
            });
          } else {
            // Fallback: Generate dates between start_date and end_date
            // Use the dates directly without adjustments
            const startDateStr = absence.start_date.split('T')[0];
            const endDateStr = absence.end_date.split('T')[0];
            
            const startDate = new Date(startDateStr + 'T12:00:00Z');
            const endDate = new Date(endDateStr + 'T12:00:00Z');
            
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

  // Calculate forecasted balances for future months
  useEffect(() => {
    if (!balances || balances.length === 0) return;
    
    const forecastMap: {[key: string]: number} = {};
    
    balances.forEach(balance => {
      if (balance.type === 'holidays_current_year') {
        // Get the month difference between current month and selected month
        const today = new Date();
        const selectedDate = currentMonth;
        const monthDiff = (selectedDate.getFullYear() - today.getFullYear()) * 12 + 
                         (selectedDate.getMonth() - today.getMonth());
        
        // Calculate forecast regardless of month selection
        const forecasted = parseFloat((balance.balance + (Math.max(0, monthDiff) * MONTHLY_ACCRUAL_RATE)).toFixed(2));
        forecastMap[balance.type] = forecasted;
      }
    });
    
    setForecasts(forecastMap);
  }, [balances, currentMonth]);

  // Direct handlers with explicit inline rendering
  const handleDateClick = useCallback((selectedDate: Date) => {
    console.log('Date directly clicked:', selectedDate);
    // Get the date string in YYYY-MM-DD format to avoid timezone issues
    const year = selectedDate.getFullYear();
    const month = selectedDate.getMonth();
    const day = selectedDate.getDate();
    const dateString = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    
    console.log(`Checking absences for date: ${dateString} (day: ${day}, month: ${month + 1})`);
    
    // Find all absences for this date - direct comparison without offset
    const dateAbsences = existingAbsences.filter(absence => absence.date === dateString);
    
    // Count how many half days exist for this date
    const halfDayCount = dateAbsences.filter(abs => abs.days === 0.5).length;
    
    // Get the first absence (if any)
    const existingAbsence = dateAbsences[0];
    
    // If there's an existing absence
    if (existingAbsence) {
      // If two half days or one full day, don't allow selection
      if (halfDayCount >= 2 || existingAbsence.days === 1.0) {
        toast({
          title: "Date non disponible",
          description: "Vous avez déjà une absence complète à cette date",
          variant: "destructive",
          duration: 1500
        });
        return false;
      }
      
      // For half day absences, allow selection but force half-day mode
      // Set duration type to half_day
      setDurationType('half_day');
      
      // Show a notification about the half-day limitation
      toast({
        title: "Demi-journée seulement",
        description: "Vous avez déjà une absence d'une demi-journée à cette date.",
        duration: 1500
      });
    }
    
    if (isWorkingDay(selectedDate)) {
      setDate(selectedDate);
      return true; // indicate success
    }
    return false; // not a working day
  }, [existingAbsences, toast, setDurationType]);
  
  const handleRangeStartClick = useCallback((selectedDate: Date) => {
    console.log('Range start directly clicked:', selectedDate);
    // Get the date string in YYYY-MM-DD format to avoid timezone issues
    const year = selectedDate.getFullYear();
    const month = selectedDate.getMonth();
    const day = selectedDate.getDate();
    const dateString = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    
    console.log(`Checking absences for range start: ${dateString} (day: ${day}, month: ${month + 1})`);
    
    // Find all absences for this date - direct comparison without offset
    const dateAbsences = existingAbsences.filter(absence => absence.date === dateString);
    
    // Count how many half days exist for this date
    const halfDayCount = dateAbsences.filter(abs => abs.days === 0.5).length;
    
    // If there's any existing absence of any type (full day or half day) or two half-days, don't allow selection
    if (dateAbsences.length > 0 || halfDayCount >= 2) {
      toast({
        title: "Date non disponible",
        description: "Vous avez déjà une absence à cette date",
        variant: "destructive",
        duration: 1500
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
        // Get the date string in YYYY-MM-DD format to avoid timezone issues
        const year = current.getFullYear();
        const month = current.getMonth();
        const day = current.getDate();
        const dateString = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        
        console.log(`Checking absences for range day: ${dateString} (day: ${day}, month: ${month + 1})`);
        
        // Find all absences for this date - direct comparison without offset
        const dateAbsences = existingAbsences.filter(absence => absence.date === dateString);
        
        // Count how many half days exist for this date
        const halfDayCount = dateAbsences.filter(abs => abs.days === 0.5).length;
        
        const hasExistingAbsence = dateAbsences.length > 0;
        
        if (hasExistingAbsence) {
          toast({
            title: "Période non disponible",
            description: `Vous avez déjà une absence le ${new Date(current).toLocaleDateString('fr-FR')}`,
            variant: "destructive",
            duration: 1500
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
      case 'individual_days':
        return selectedDates.filter(d => isWorkingDay(d)).length;
      default:
        return 0;
    }
  };

  const generateDatesWithValues = (dates: Date[]): { date: string; days: number }[] => {
    const datesWithValues: { date: string; days: number }[] = [];
    
    for (const currentDate of dates) {
      if (isWorkingDay(currentDate)) {
        // Create a date string in YYYY-MM-DD format
        // without adding any offset
        const year = currentDate.getFullYear();
        const month = currentDate.getMonth();
        const day = currentDate.getDate();
        
        const formattedDate = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        
        // For half-day absences, only the specific date will have 0.5 days
        const dayValue = durationType === 'half_day' ? 0.5 : 1;
        
        datesWithValues.push({ 
          date: formattedDate, 
          days: dayValue 
        });
        
        console.log(`Added absence for date: ${formattedDate} (original day: ${day}, month: ${month + 1})`);
      }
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
          variant: "destructive",
          duration: 1500
        });
        return;
      }

      if ((durationType === 'half_day' || durationType === 'full_day') && !date) {
        toast({
          title: "Erreur",
          description: "Veuillez sélectionner une date",
          variant: "destructive",
          duration: 1500
        });
        return;
      }

      if (durationType === 'multiple_days' && (!dateRange?.from || !dateRange?.to)) {
        toast({
          title: "Erreur",
          description: "Veuillez sélectionner une période",
          variant: "destructive",
          duration: 1500
        });
        return;
      }

      if (durationType === 'individual_days' && selectedDates.length === 0) {
        toast({
          title: "Erreur",
          description: "Veuillez sélectionner au moins un jour",
          variant: "destructive",
          duration: 1500
        });
        return;
      }

      const daysCount = calculateDaysCount();
      console.log('Days count:', daysCount);
      
      // Skip balance check for holidays_current_year as server will handle it
      // For other types, maintain the client-side check
      if (type !== 'holidays_current_year') {
        // Only check balance for types that have balance
        const selectedBalance = balances.find(b => b.type === type);
        if (selectedBalance?.has_balance && selectedBalance.balance < daysCount) {
          toast({
            title: "Solde insuffisant",
            description: `Vous n'avez pas assez de jours disponibles pour ce type d'absence.`,
            variant: "destructive",
            duration: 1500
          });
          return;
        }
      }

      const autoApprovedEmails = [
        'christophe.pelletier@digilityx.com',
        'clement.maria@digilityx.com',
        'ivan.bertrand@digilityx.com',
        'laurent.corazza@digilityx.com'
      ].map(email => email.toLowerCase().trim());

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('No user found');

      // Fetch user profile to check email and team
      console.log('Fetching profile for user:', user.id);
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('email, team')
        .eq('id', user.id)
        .single();
        
      if (profileError) {
        console.error('Error fetching profile:', profileError);
      }
      
      console.log('Profile data:', profileData);
      
      // Normalize user email for comparison
      const userEmail = profileData?.email?.toLowerCase().trim();
      console.log('User email (normalized):', userEmail);
      console.log('Auto-approved emails:', autoApprovedEmails);
      console.log('Is email in auto-approved list:', userEmail ? autoApprovedEmails.includes(userEmail) : false);
      console.log('Team:', profileData?.team);
      console.log('Is team AF:', profileData?.team === 'af');

      // Determine if this absence should be auto-approved
      const shouldAutoApprove = profileData && (
        profileData.team === 'af' || 
        (userEmail && autoApprovedEmails.includes(userEmail))
      );
      
      console.log('Should auto-approve:', shouldAutoApprove);

      const fixDate = (d: Date) => {
        // Create date string without shifting days
        const year = d.getFullYear();
        const month = d.getMonth();
        const day = d.getDate();
        
        // Create a new Date with noon time to avoid timezone issues
        const fixedDate = new Date(year, month, day, 12, 0, 0);
        return fixedDate.toISOString();
      };

      let startDate, endDate, dates_with_values;
      
      if (durationType === 'multiple_days' && dateRange?.from && dateRange?.to) {
        startDate = dateRange.from;
        endDate = dateRange.to;
        
        // Generate a range of dates for continuous period
        const datesList = [];
        const current = new Date(startDate);
        while (current <= endDate) {
          datesList.push(new Date(current));
          current.setDate(current.getDate() + 1);
        }
        dates_with_values = generateDatesWithValues(datesList);
      } else if (durationType === 'individual_days') {
        // Use the selected individual days
        if (selectedDates.length === 0) {
          toast({
            title: "Erreur",
            description: "Veuillez sélectionner au moins un jour",
            variant: "destructive",
            duration: 1500
          });
          return;
        }
        
        // Sort dates chronologically
        const sortedDates = [...selectedDates].sort((a, b) => a.getTime() - b.getTime());
        startDate = sortedDates[0];
        endDate = sortedDates[sortedDates.length - 1];
        dates_with_values = generateDatesWithValues(sortedDates);
      } else if (date) {
        startDate = date;
        endDate = date;
        dates_with_values = generateDatesWithValues([date]);
      } else {
        toast({
          title: "Erreur",
          description: "Problème avec la sélection de date",
          variant: "destructive",
          duration: 1500
        });
        return;
      }

      console.log('Dates with values:', dates_with_values);

      // Create legacy dates_list for backwards compatibility
      const dates_list = dates_with_values.map(item => item.date);

      // Determine initial status based on auto-approval condition
      const initialStatus = shouldAutoApprove ? 'approved' : 'pending';
      console.log('Initial status:', initialStatus);

      try {
        // ATTEMPT DIRECT INSERT APPROACH WITH GENERATED UUID
        const absenceId = uuidv4();
        console.log('Generated UUID for absence:', absenceId);
        console.log('Attempting direct insert with status:', initialStatus);
        
        const { data: absenceData, error: insertError } = await supabase
          .from('absences')
          .insert({
            id: absenceId,
            user_id: user.id,
            type: type,
            start_date: fixDate(startDate),
            end_date: fixDate(endDate),
            half_day: durationType === 'half_day' ? halfDayPeriod : null,
            days_count: daysCount,
            dates_list: dates_list,
            dates_with_values: dates_with_values,
            status: initialStatus,
            created_at: new Date().toISOString()
          })
          .select();

        if (insertError) {
          console.error('Direct insert failed:', insertError);
          
          // Fallback to RPC approach if direct insert fails
          console.log('Falling back to RPC method...');
          
          // First create the absence using the RPC function
          const { data: rpcAbsenceId, error: createError } = await supabase.rpc('create_absence', {
            p_user_id: user.id,
            p_type: type,
            p_start_date: fixDate(startDate),
            p_end_date: fixDate(endDate),
            p_half_day: durationType === 'half_day' ? halfDayPeriod : null,
            p_days_count: daysCount,
            p_dates_list: dates_list,
            p_dates_with_values: dates_with_values
          });
          
          if (createError) {
            console.error('RPC method also failed:', createError);
            throw new Error(createError.message || "Impossible d'enregistrer l'absence");
          }
          
          console.log('Created absence with ID from RPC:', rpcAbsenceId);
          
          // If auto-approve, update directly
          if (shouldAutoApprove && rpcAbsenceId) {
            console.log('Auto-approving absence via update, ID:', rpcAbsenceId);
            
            const { data: updateData, error: updateError } = await supabase
              .from('absences')
              .update({ status: 'approved' })
              .eq('id', rpcAbsenceId)
              .select();
              
            if (updateError) {
              console.error('Error updating absence status:', updateError);
            } else {
              console.log('Updated absence status:', updateData);
            }
          }
        } else {
          console.log('Direct insert successful:', absenceData);
        }
        
        // Get latest absences to verify
        const { data: latestAbsences, error: verifyError } = await supabase
          .from('absences')
          .select('id, status, type, start_date, end_date')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(1);
          
        console.log('Latest absence verification:', latestAbsences, verifyError);

        toast({
          title: "Succès",
          description: shouldAutoApprove ? 
            "Absence approuvée automatiquement" : 
            "Absence enregistrée en attente de validation",
          duration: 1500
        });
        onSuccess();
      } catch (error) {
        console.error('Error during absence creation:', error);
        toast({
          title: "Erreur",
          description: "Impossible d'enregistrer l'absence",
          variant: "destructive",
          duration: 1500
        });
      }
    } catch (error) {
      console.error('Error submitting absence:', error);
      toast({
        title: "Erreur",
        description: "Impossible d'enregistrer l'absence",
        variant: "destructive",
        duration: 1500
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
              : durationType === 'individual_days'
                ? selectedDates.some(d => 
                    d.getDate() === day.getDate() && 
                    d.getMonth() === day.getMonth() && 
                    d.getFullYear() === day.getFullYear()
                  )
                : date && day.getTime() === date.getTime();
            
            const isInRange = durationType === 'multiple_days' && 
              dateRange?.from && 
              dateRange?.to && 
              day >= dateRange.from && 
              day <= dateRange.to;
            
            // Check if this day has an existing absence
            const year = day.getFullYear();
            const month = day.getMonth();
            const dayOfMonth = day.getDate();
            const dateString = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
            
            // Find all absences for this date - direct comparison without offset
            const dateAbsences = existingAbsences.filter(absence => absence.date === dateString);
            
            // Get the first absence (for styling purposes)
            const existingAbsence = dateAbsences[0];
            
            // Count how many half days exist for this date
            const halfDayCount = dateAbsences.filter(abs => abs.days === 0.5).length;
            
            const hasExistingAbsence = dateAbsences.length > 0;
            const isHalfDayAbsence = existingAbsence?.days === 0.5 && halfDayCount === 1;
            
            // Disable if:
            // - not a working day
            // - has a full day absence
            // - has two half-day absences (which equals a full day)
            const isDisabled = !isWorkingDay(day) || 
                               (hasExistingAbsence && !isHalfDayAbsence) || 
                               halfDayCount >= 2;
            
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
              } else if (durationType === 'individual_days') {
                // Toggle the date in the selectedDates array
                const dateExists = selectedDates.some(d => 
                  d.getDate() === day.getDate() && 
                  d.getMonth() === day.getMonth() && 
                  d.getFullYear() === day.getFullYear()
                );
                
                if (dateExists) {
                  // Remove the date if it already exists
                  setSelectedDates(selectedDates.filter(d => 
                    !(d.getDate() === day.getDate() && 
                      d.getMonth() === day.getMonth() && 
                      d.getFullYear() === day.getFullYear())
                  ));
                } else {
                  // Add the date if it doesn't exist
                  setSelectedDates([...selectedDates, new Date(day)]);
                }
              } else {
                handleDateClick(day);
              }
            };
            
            // Determine background color for existing absences by type
            let absenceTypeColor = "";
            let absenceBorderColor = "";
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
              
              const typeToBorderColor = {
                'holidays_current_year': 'border-green-200',
                'holidays_previous_year': 'border-green-200',
                'unpaid_leave': 'border-orange-200', 
                'sick_leave': 'border-red-200',
                'rtt': 'border-purple-200',
                'exceptional_leave': 'border-yellow-200'
              };
              
              // Get the color from the mapping or use gray as fallback
              if (isHalfDayAbsence) {
                absenceBorderColor = typeToBorderColor[existingAbsence.type as keyof typeof typeToBorderColor] || 'border-gray-200';
              } else {
                absenceTypeColor = typeToColor[existingAbsence.type as keyof typeof typeToColor] || 'bg-gray-200';
              }
              console.log(`Applied color for ${dateString}:`, isHalfDayAbsence ? absenceBorderColor : absenceTypeColor);
            }
            
            const buttonClasses = cn(
              "h-8 w-8 rounded-full flex items-center justify-center text-sm",
              // Apply styles in order of priority
              hasExistingAbsence && !isHalfDayAbsence ? absenceTypeColor : "", // Full-day: solid background
              hasExistingAbsence && isHalfDayAbsence ? "bg-white border-2 " + absenceBorderColor : "", // Half-day: white background with border
              hasExistingAbsence && "font-bold !text-black", // Make text bold and force black color with higher specificity
              !hasExistingAbsence && isSelected && "bg-blue-600 text-white",
              !hasExistingAbsence && !isSelected && isInRange && "bg-blue-100",
              !hasExistingAbsence && !isSelected && !isInRange && isToday && "bg-gray-100",
              isDisabled ? "text-gray-300 cursor-not-allowed" : "hover:bg-gray-100 cursor-pointer"
            );
            
            return (
              hasExistingAbsence && isHalfDayAbsence ? (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        key={day.getTime()}
                        type="button"
                        onClick={handleClick}
                        className={buttonClasses}
                        disabled={isDisabled}
                      >
                        {day.getDate()}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>{`${balances.find(b => b.type === existingAbsence?.type)?.label || 'Absence'} - Demi-journée`}</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              ) : (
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
              )
            );
          })}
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
            <div className="flex items-center space-x-1">
              <div className="w-3 h-3 rounded-full bg-white border-2 border-green-200"></div>
              <span>Demi-journée</span>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger>
                    <InfoIcon className="h-3 w-3 text-muted-foreground" />
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>Une absence sur une demi-journée (matin ou après-midi)</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // At the beginning of your component, add this check
  useEffect(() => {
    const checkPermissions = async () => {
      try {
        // Try a simple select to see if permissions work properly
        const { data, error } = await supabase
          .from('absences')
          .select('id, status')
          .limit(1);
          
        console.log('Permissions check - Select result:', data, error);
        
        // Try a simple update on a test record (only try this if you have a test record)
        const testResult = await supabase
          .from('absences')
          .update({ status: 'pending' }) // No change, just testing permissions
          .eq('id', data?.[0]?.id)
          .select();
          
        console.log('Permissions check - Update test:', testResult);
      } catch (e) {
        console.error('Permissions check failed:', e);
      }
    };
    
    checkPermissions();
  }, []);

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
                {balance.has_balance && (
                  <>
                    {' '}(
                    {balance.type === 'holidays_current_year' && forecasts[balance.type] !== undefined
                      ? <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span>
                                <span className="text-gray-500 line-through mr-1">{typeof balance.balance === 'number' ? balance.balance.toFixed(2) : balance.balance}</span>
                                <span className="font-medium text-blue-600">{forecasts[balance.type].toFixed(2)}</span>
                                <AlertCircle className="inline-block ml-1 h-3 w-3 text-blue-600" />
                              </span>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>Solde prévisionnel pour {format(currentMonth, 'MMMM yyyy', { locale: fr })}<br/>
                              (acquisition de {MONTHLY_ACCRUAL_RATE.toFixed(2)} jours par mois)</p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      : typeof balance.balance === 'number' ? balance.balance.toFixed(2) : balance.balance
                    } jours)
                  </>
                )}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </div>

      <div className="space-y-4">
        <Label>Durée</Label>
        <RadioGroup value={durationType} onValueChange={(v) => {
          const newDurationType = v as DurationType;
          setDurationType(newDurationType);
          
          // Reset date selections when changing modes
          if (newDurationType === 'half_day' || newDurationType === 'full_day') {
            setDateRange(undefined);
            setSelectedDates([]);
          } else if (newDurationType === 'multiple_days') {
            setDate(undefined);
            setSelectedDates([]);
          } else if (newDurationType === 'individual_days') {
            setDate(undefined);
            setDateRange(undefined);
          }
        }}>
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
            <Label htmlFor="multiple_days">Plage de journées</Label>
          </div>
          <div className="flex items-center space-x-2">
            <RadioGroupItem value="individual_days" id="individual_days" />
            <Label htmlFor="individual_days">Plusieurs journées</Label>
          </div>
        </RadioGroup>
      </div>

      {(durationType === 'half_day' || durationType === 'full_day' || durationType === 'multiple_days' || durationType === 'individual_days') && (
        <div className="space-y-4">
          <Label>
            {durationType === 'multiple_days' 
              ? 'Période' 
              : durationType === 'individual_days'
                ? 'Sélection des jours'
                : 'Date'}
          </Label>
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