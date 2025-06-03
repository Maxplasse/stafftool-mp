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
import { CalendarIcon, ChevronLeft, ChevronRight, ArrowLeft } from 'lucide-react';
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
  onStepChange?: (step: 1 | 2) => void;
  onTypeChange?: (type: string) => void;
  currentStep?: 1 | 2;
}

interface ExistingAbsence {
  date: string;
  days: number;
  type: AbsenceType;
}

// Monthly accrual rate for CP
const MONTHLY_ACCRUAL_RATE = 2.08333;

export function AbsenceForm({ 
  onSuccess, 
  balances, 
  selectedMonth, 
  preSelectedDate, 
  onStepChange,
  onTypeChange,
  currentStep: externalStep
}: AbsenceFormProps) {
  // Récupérer le type d'absence depuis localStorage s'il existe
  const savedTypeFromStorage = typeof window !== 'undefined' ? localStorage.getItem('absenceType') : null;
  const [type, setType] = useState<AbsenceType>(savedTypeFromStorage as AbsenceType || undefined);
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
  const [insufficientBalanceError, setInsufficientBalanceError] = useState<string | null>(null);
  
  // Nouvel état pour gérer les étapes
  const [internalStep, setInternalStep] = useState<1 | 2>(externalStep || 1);
  
  // Utiliser l'étape fournie par les props si disponible, sinon l'étape interne
  const currentStep = externalStep !== undefined ? externalStep : internalStep;

  // Mettre à jour l'étape interne si l'étape externe change
  useEffect(() => {
    if (externalStep !== undefined && externalStep !== internalStep) {
      console.log("AbsenceForm: Mise à jour de l'étape interne:", externalStep);
      setInternalStep(externalStep);
    }
  }, [externalStep, internalStep]);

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
          .or(`and(start_date.gte.${startMonthStr},start_date.lt.${nextMonthStr}),and(end_date.gte.${startMonthStr},end_date.lt.${nextMonthStr}),and(start_date.lte.${startMonthStr},end_date.gte.${nextMonthStr})`)
          .neq('status', 'rejected');
          
        if (absencesError) {
          console.error('Error fetching absences:', absencesError);
          return;
        }
        
        console.log('Raw absences data:', absencesData);
        
        // Convert to the format we need for the calendar
        // Extract all the individual dates from the absences
        const formattedData: ExistingAbsence[] = [];
        
        absencesData?.forEach(absence => {
          // Skip rejected absences (as a safety check in case the filter above doesn't work)
          if (absence.status === 'rejected') return;
          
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
  const calculateForecasts = useCallback(() => {
    const today = new Date();
    
    console.log('======= CALCULATING FORECASTS =======');
    console.log('Current month set to:', format(currentMonth, 'MMMM yyyy'));
    // Calculate the year boundary for holiday accrual (June-May)
    console.log("Starting forecast calculation...");
    console.log("Current selected month:", format(currentMonth, 'MMMM yyyy'));
    
    const forecastMap: {[key: string]: number} = {};
    
    balances.forEach(balance => {
      // Handle forecast calculation for holidays
      if (balance.type === 'holidays_current_year' || balance.type === 'holidays_previous_year') {
        console.log(`Processing ${balance.type} with balance: ${balance.balance}`);
        
        const today = new Date();
        const selectedDate = currentMonth;
        
        // Get current year and month
        const currentYear = today.getFullYear();
        const todayMonth = today.getMonth(); // 0-based (0 = January, 11 = December)
        
        // Get selected year and month
        const selectedYear = selectedDate.getFullYear();
        const selectedMonth = selectedDate.getMonth();
        
        console.log(`Today is: ${format(today, 'dd MMMM yyyy')}, month index: ${todayMonth}`);
        console.log(`Selected month: ${format(selectedDate, 'dd MMMM yyyy')}, month index: ${selectedMonth}`);
        
        // Define accumulation periods based on balance type and selected date
        let accumulationEndDate: Date;
        let accumulationStartDate: Date;
        let monthsToAccrue: number = 0;
        
        if (balance.type === 'holidays_current_year') {
          // Current year cycle: June to May of the next year
          
          // First determine the calendar year of the CP label (the year in CP 2025)
          // For months January to May, the CP year is the same as the calendar year
          // For months June to December, the CP year is the next calendar year
          let cpYear: number;
          
          if (selectedMonth <= 4) { // Jan to May
            cpYear = selectedYear;
          } else { // June to Dec
            cpYear = selectedYear + 1;
          }
          
          console.log(`CP year for selected month: ${cpYear}`);
          
          // Now set the accumulation period based on the CP year
          accumulationStartDate = new Date(cpYear - 1, 5, 1); // June 1st of previous year (month index 5 = June)
          accumulationEndDate = new Date(cpYear, 4, 31);      // May 31st of CP year
          
          console.log(`Current year accumulation period: ${format(accumulationStartDate, 'dd MMM yyyy')} to ${format(accumulationEndDate, 'dd MMM yyyy')}`);
          console.log(`Accumulation start date details:`, {
            year: accumulationStartDate.getFullYear(),
            month: accumulationStartDate.getMonth(),
            monthName: format(accumulationStartDate, 'MMMM'),
            day: accumulationStartDate.getDate(),
            fullDate: accumulationStartDate.toISOString()
          });
          
          // Special case: If we're in May, we're at the end of the previous cycle
          // and should NOT accrue for the next cycle yet
          if (selectedMonth === 4) { // May
            console.log(`Selected month is May - no accrual for next cycle yet`);
            monthsToAccrue = 0;
          } 
          // If selected date is June, explicitly start accumulation
          else if (selectedMonth === 5 && selectedDate.getFullYear() === accumulationStartDate.getFullYear()) {
            // For June of the accumulation start year, start fresh - 1 month of accrual
            console.log(`Selected month is June (${selectedMonth}) of accumulation start year - starting accumulation`);
            monthsToAccrue = 1;
          }
          // If today's date is before the accumulation start, but selected date is after,
          // calculate only from the start date
          else if (today < accumulationStartDate && selectedDate >= accumulationStartDate) {
            const monthsFromStart = (selectedDate.getFullYear() - accumulationStartDate.getFullYear()) * 12 + 
                                   (selectedDate.getMonth() - accumulationStartDate.getMonth());
            monthsToAccrue = monthsFromStart;
            console.log(`Today is before accumulation starts. Will accrue ${monthsToAccrue} months from start date.`);
            console.log('Detailed calculation:', {
              selectedYear: selectedDate.getFullYear(),
              selectedMonth: selectedDate.getMonth(),
              selectedMonthName: format(selectedDate, 'MMMM'),
              accumulationStartYear: accumulationStartDate.getFullYear(),
              accumulationStartMonth: accumulationStartDate.getMonth(),
              accumulationStartMonthName: format(accumulationStartDate, 'MMMM'),
              yearDiff: selectedDate.getFullYear() - accumulationStartDate.getFullYear(),
              monthDiff: selectedDate.getMonth() - accumulationStartDate.getMonth(),
              calculationResult: monthsFromStart
            });
          }
          // If we're within the accumulation period and the selected date is also within it
          else if (today >= accumulationStartDate && today <= accumulationEndDate &&
                  selectedDate >= accumulationStartDate && selectedDate <= accumulationEndDate) {
            // Calculate from today to selected date
            monthsToAccrue = (selectedDate.getFullYear() - today.getFullYear()) * 12 + 
                            (selectedDate.getMonth() - today.getMonth());
            console.log(`Within accumulation period. Will accrue ${monthsToAccrue} months from today.`);
          }
          // If selected date is before accumulation starts
          else if (selectedDate < accumulationStartDate) {
            console.log(`Selected date is before accumulation start - no accrual`);
            monthsToAccrue = 0;
          }
          // If selected date is after accumulation ends
          else if (selectedDate > accumulationEndDate) {
            console.log(`Selected date is after accumulation end - no further accrual`);
            monthsToAccrue = 0;
          }
        } else if (balance.type === 'holidays_previous_year') {
          // Previous year CP: Always June of previous year to May of current year
          accumulationStartDate = new Date(selectedYear - 1, 5, 1); // June of last year
          accumulationEndDate = new Date(selectedYear, 4, 31);     // May of this year
          
          console.log(`Previous year accumulation period: ${format(accumulationStartDate, 'dd MMM yyyy')} to ${format(accumulationEndDate, 'dd MMM yyyy')}`);
          
          // Only calculate accrual if today is before the end of the accumulation period
          if (today <= accumulationEndDate && 
              selectedDate >= today && 
              selectedDate <= accumulationEndDate) {
            
            monthsToAccrue = (selectedDate.getFullYear() - today.getFullYear()) * 12 + 
                           (selectedDate.getMonth() - today.getMonth());
            
            console.log(`Within previous year accumulation period and today before end. Will accrue ${monthsToAccrue} months.`);
          } else if (today > accumulationEndDate) {
            // Si on est après mai, utiliser le solde complet accumulé jusqu'à mai (pas d'accumulation supplémentaire)
            console.log(`Today is after accumulation end date. No more accrual for previous year CP.`);
            monthsToAccrue = 0;
          } else {
            console.log(`Outside previous year accumulation period. No accrual.`);
            monthsToAccrue = 0;
          }
        }
        
        // Ensure no negative months
        monthsToAccrue = Math.max(0, monthsToAccrue);
        
        // Calculate the forecasted balance
        const forecasted = parseFloat((balance.balance + (monthsToAccrue * MONTHLY_ACCRUAL_RATE)).toFixed(2));
        forecastMap[balance.type] = forecasted;
        
        // Special case for debugging - if display month is June
        if (selectedDate.getMonth() === 5) {
          console.log("JUNE DETECTED - Verifying calculations:", {
            selectedMonth: selectedDate.getMonth(),
            selectedMonthName: format(selectedDate, 'MMMM'),
            year: selectedDate.getFullYear(),
            balance: balance.type,
            originalMonthsToAccrue: monthsToAccrue,
            forecastedBalance: forecasted,
            shouldBeJuneAccumulation: balance.type === 'holidays_current_year' && 
                                      selectedDate.getFullYear() === accumulationStartDate.getFullYear()
          });
          
          // Force correction for holidays_current_year in June of the accumulation year
          if (balance.type === 'holidays_current_year' && 
              selectedDate.getFullYear() === accumulationStartDate.getFullYear()) {
            // Force exactly one month of accumulation for June
            const correctedForecasted = parseFloat((balance.balance + MONTHLY_ACCRUAL_RATE).toFixed(2));
            forecastMap[balance.type] = correctedForecasted;
            console.log("Applied June correction:", {
              originalValue: forecasted,
              correctedValue: correctedForecasted
            });
          }
          
          // Special case for holidays_previous_year in June - preserve May's value
          if (balance.type === 'holidays_previous_year') {
            // For CP 2024 in June 2025, we should preserve the value from May 2025
            // Calculate what the accumulated value would have been in May
            const mayDate = new Date(selectedDate.getFullYear(), 4, 15); // May of the same year
            const mayAccumulationEndDate = new Date(selectedDate.getFullYear(), 4, 31); // May 31st
            
            // If today is before the end of May, calculate projected accumulation through May
            // Otherwise, use the full accumulated amount (12 months)
            const mayMonthsAccrued = today <= mayAccumulationEndDate ?
              // From today until May 31st
              (mayAccumulationEndDate.getFullYear() - today.getFullYear()) * 12 + 
              (mayAccumulationEndDate.getMonth() - today.getMonth()) :
              // Full accumulation (12 months)
              12;
              
            const mayForecasted = parseFloat((balance.balance + (Math.max(0, mayMonthsAccrued) * MONTHLY_ACCRUAL_RATE)).toFixed(2));
            forecastMap[balance.type] = mayForecasted;
            
            console.log("Preserved May value for CP 2024 in June:", {
              originalValue: forecasted,
              mayMonthsAccrued,
              preservedValue: mayForecasted
            });
          }
        }
        
        // Special case for months AFTER June - ensure proper monthly increments
        if (selectedDate.getMonth() > 5 && // After June (index 5)
            balance.type === 'holidays_current_year' && 
            selectedDate.getFullYear() === accumulationStartDate.getFullYear()) {
          // Calculate months since June
          const monthsSinceJune = selectedDate.getMonth() - 5; // 5 is June
          
          console.log("Post-June calculation:", {
            month: selectedDate.getMonth(),
            monthName: format(selectedDate, 'MMMM'),
            monthsSinceJune
          });
          
          // Force the correct number of months of accumulation
          const correctedForecasted = parseFloat((balance.balance + ((monthsSinceJune + 1) * MONTHLY_ACCRUAL_RATE)).toFixed(2));
          forecastMap[balance.type] = correctedForecasted;
          
          console.log("Applied post-June correction:", {
            originalValue: forecasted,
            monthsToAccrue: monthsSinceJune + 1,
            correctedValue: correctedForecasted
          });
        }
        
        // For holidays_previous_year after May, always maintain the May value
        // This keeps the CP 2024 counter consistent after the cycle ends
        if (selectedDate.getMonth() > 4 && // After May (index 4)
            balance.type === 'holidays_previous_year') {
          // Calculate what the accumulated value would have been in May
          const mayAccumulationEndDate = new Date(selectedDate.getFullYear(), 4, 31); // May 31st
          
          // If today is before the end of May, calculate projected accumulation through May
          // Otherwise, use the accumulated amount until May
          const mayMonthsAccrued = today <= mayAccumulationEndDate ?
            // From today until May 31st
            (mayAccumulationEndDate.getFullYear() - today.getFullYear()) * 12 + 
            (mayAccumulationEndDate.getMonth() - today.getMonth()) :
            // No additional accrual after May
            0;
            
          // Si on est avant le 31 mai, on peut encore accumuler jusqu'à fin mai
          // Sinon, on utilise juste le solde actuel car l'accumulation est terminée
          const mayForecasted = today <= mayAccumulationEndDate ?
            parseFloat((balance.balance + (Math.max(0, mayMonthsAccrued) * MONTHLY_ACCRUAL_RATE)).toFixed(2)) :
            balance.balance;
            
          forecastMap[balance.type] = mayForecasted;
          
          console.log(`Adjusted previous year CP for month after May:`, {
            originalValue: forecasted,
            today: format(today, 'dd MMM yyyy'),
            mayEndDate: format(mayAccumulationEndDate, 'dd MMM yyyy'),
            todayBeforeMayEnd: today <= mayAccumulationEndDate,
            mayMonthsAccrued,
            adjustedValue: mayForecasted
          });
        }
        
        console.log(`Final forecast for ${balance.type}:`, {
          currentBalance: balance.balance,
          monthsToAccrue,
          accruedDays: monthsToAccrue * MONTHLY_ACCRUAL_RATE,
          forecastedBalance: forecasted,
          selectedMonth: format(selectedDate, 'MMMM yyyy')
        });
      }
    });
    
    setForecasts(forecastMap);
  }, [balances, currentMonth]);

  // Calculate forecasts whenever balances or current month changes
  useEffect(() => {
    calculateForecasts();
  }, [balances, currentMonth, calculateForecasts]);

  // Mettre à jour le parent lorsque le type change
  useEffect(() => {
    if (type) {
      // Stocker le type dans localStorage pour éviter sa perte entre les étapes
      if (typeof window !== 'undefined') {
        localStorage.setItem('absenceType', type);
      }
      
      if (onTypeChange) {
        console.log("AbsenceForm: Notification au parent du type d'absence:", type);
        onTypeChange(type);
      }
    }
  }, [type, onTypeChange]);

  // Fonction pour passer à l'étape suivante
  const goToNextStep = () => {
    if (!type) {
      toast({
        title: "Erreur",
        description: "Veuillez sélectionner un type d'absence",
        variant: "destructive",
        duration: 1500
      });
      return;
    }
    
    console.log("Passage à l'étape 2 avec le type:", type);
    
    // Si on contrôle l'étape depuis l'extérieur, informer le parent d'abord
    if (onStepChange) {
      console.log("AbsenceForm: Notification au parent de passer à l'étape 2");
      onStepChange(2);
    } 
    // Toujours mettre à jour l'étape interne en cas de besoin
    setInternalStep(2);
  };

  // Fonction pour revenir à l'étape précédente
  const goToPreviousStep = () => {
    console.log("Retour à l'étape 1 avec le type:", type);
    
    // Si on contrôle l'étape depuis l'extérieur, informer le parent d'abord
    if (onStepChange) {
      console.log("AbsenceForm: Notification au parent de revenir à l'étape 1");
      onStepChange(1);
    }
    // Toujours mettre à jour l'étape interne en cas de besoin
    setInternalStep(1);
  };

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

  // Check balance using forecasted values when available
  const checkBalance = useCallback(() => {
    if (!type) {
      setInsufficientBalanceError(null);
      return true;
    }

    const daysCount = calculateDaysCount();
    
    // Only check balance for types that have balance
    const selectedBalance = balances.find(b => b.type === type);
    
    // Use forecasted balance if available, otherwise use current balance
    const availableBalance = 
      (selectedBalance?.type === 'holidays_current_year' || selectedBalance?.type === 'holidays_previous_year') && 
      forecasts[selectedBalance.type] !== undefined
        ? forecasts[selectedBalance.type]
        : selectedBalance?.balance;
        
    if (selectedBalance?.has_balance && (availableBalance === undefined || availableBalance < daysCount)) {
      setInsufficientBalanceError(`Vous n'avez pas assez de jours disponibles pour ce type d'absence (${availableBalance === undefined ? 0 : availableBalance.toFixed(2)} jour${availableBalance !== 1 ? 's' : ''} disponible${availableBalance !== 1 ? 's' : ''}, ${daysCount} jour${daysCount !== 1 ? 's' : ''} requis).`);
      return false;
    }
    
    setInsufficientBalanceError(null);
    return true;
  }, [type, balances, forecasts, calculateDaysCount]);

  // Check balance whenever relevant values change
  useEffect(() => {
    checkBalance();
  }, [type, date, dateRange, selectedDates, durationType, halfDayPeriod, checkBalance]);

  // Fonction pour mettre à jour le type
  const handleTypeChange = (newType: AbsenceType) => {
    console.log("handleTypeChange:", newType);
    setType(newType);
    // La notification au parent se fait via l'effet useEffect ci-dessus
    // Le stockage dans localStorage se fait également via cet effet
  };

  // Nettoyer localStorage à la soumission réussie
  const handleFormSuccess = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('absenceType');
    }
    onSuccess();
  };

  // Modified submit function to handle the two-step process
  const handleSubmit = async () => {
    try {
      // First check if we're in step 1
      if (internalStep === 1) {
        goToNextStep();
        return;
      }
      
      // Continue with the existing submit logic for step 2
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
      
      // Check balance using forecasted values when available
      if (!checkBalance()) {
        toast({
          title: "Solde insuffisant",
          description: `Vous n'avez pas assez de jours disponibles pour ce type d'absence.`,
          variant: "destructive",
          duration: 1500
        });
        return;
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

        // Update the profile balance if the absence was successfully created
        // Only update for types that have a balance
        if (type === 'holidays_current_year' || type === 'holidays_previous_year' || 
            type === 'holidays_two_years_ago' || type === 'rtt') {
          
          console.log(`Updating user profile balance for ${type}, deducting ${daysCount} days`);
          
          // Get the current balance
          const currentBalance = balances.find(b => b.type === type)?.balance || 0;
          // Calculate new balance - allow negative balances for holiday types
          const newBalance = currentBalance - daysCount;
          
          console.log(`Balance calculation:`, {
            type,
            currentBalance,
            daysToDeduct: daysCount,
            newBalance
          });
          
          // Update the profile table with direct calculation
          const { data: profileUpdateData, error: profileUpdateError } = await supabase
            .from('profiles')
            .update({ [type]: newBalance })
            .eq('id', user.id)
            .select();
            
          if (profileUpdateError) {
            console.error(`Error updating ${type} balance:`, profileUpdateError);
          } else {
            console.log(`Successfully updated ${type} balance:`, profileUpdateData);
          }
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
        
        // Call success handler with cleanup
        handleFormSuccess();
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
      <div className="border rounded-md p-2">
        <div className="flex justify-between items-center mb-2">
          <button 
            type="button" 
            onClick={handlePreviousMonth}
            className="w-8 h-8 flex items-center justify-center hover:bg-gray-100 rounded-full"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="font-medium text-base">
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
        
        <div className="grid grid-cols-7 gap-1 mb-1">
          {weekDays.map((day, index) => (
            <div key={index} className="text-center text-xs text-gray-500 font-medium">
              {day}
            </div>
          ))}
        </div>
        
        <div className="grid grid-cols-7 gap-1">
          {days.map((day, index) => {
            if (!day) {
              return <div key={`empty-${index}`} className="p-1" />;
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
                'holidays_two_years_ago': 'bg-green-300',
                'unpaid_leave': 'bg-orange-200', 
                'sick_leave': 'bg-red-200',
                'rtt': 'bg-purple-200',
                'exceptional_leave': 'bg-yellow-200'
              };
              
              const typeToBorderColor = {
                'holidays_current_year': 'border-green-200',
                'holidays_previous_year': 'border-green-200',
                'holidays_two_years_ago': 'border-green-300',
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
              "h-8 w-8 rounded-full flex items-center justify-center text-xs",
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
                    <TooltipContent side="bottom" className="max-w-[300px]">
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
        
        {/* Légende plus compacte */}
        <div className="mt-2 text-xs space-y-0">
          <div className="font-medium text-xs">Légende:</div>
          <div className="grid grid-cols-2 gap-x-2 gap-y-0">
            <div className="flex items-center">
              <div className="w-2 h-2 rounded-full bg-green-200 mr-1"></div>
              <span className="text-xs">Congés payés</span>
            </div>
            <div className="flex items-center">
              <div className="w-2 h-2 rounded-full bg-orange-200 mr-1"></div>
              <span className="text-xs">Congés sans solde</span>
            </div>
            <div className="flex items-center">
              <div className="w-2 h-2 rounded-full bg-red-200 mr-1"></div>
              <span className="text-xs">Maladie</span>
            </div>
            <div className="flex items-center">
              <div className="w-2 h-2 rounded-full bg-purple-200 mr-1"></div>
              <span className="text-xs">RTT</span>
            </div>
            <div className="flex items-center">
              <div className="w-2 h-2 rounded-full bg-yellow-200 mr-1"></div>
              <span className="text-xs">Congé exceptionnel</span>
            </div>
            <div className="flex items-center">
              <div className="w-2 h-2 rounded-full bg-white border border-green-200 mr-1"></div>
              <span className="text-xs">Demi-journée</span>
            </div>
          </div>
        </div>
        
        {insufficientBalanceError && (
          <div className="mt-2 p-2 text-xs font-medium border border-red-300 bg-red-50 text-red-600 rounded-md flex items-start gap-2">
            <AlertCircle className="h-3 w-3 mt-0.5 shrink-0" />
            <span>{insufficientBalanceError}</span>
          </div>
        )}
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
    <div className="w-full">
      {internalStep === 1 ? (
        // Étape 1: Sélection du type d'absence
        <div className="space-y-3 pt-1">
          <div className="space-y-1">
            <Label className="text-sm">Type d'absence</Label>
            <RadioGroup value={type} onValueChange={(v) => handleTypeChange(v as AbsenceType)} className="space-y-1">
              {balances.map((balance) => (
                <div key={balance.type} className="flex items-center space-x-3">
                  <RadioGroupItem value={balance.type} id={balance.type} />
                  <Label htmlFor={balance.type} className="text-sm">
                    {balance.label}
                    {balance.has_balance && (
                      <>
                        {' '}(
                        {(balance.type === 'holidays_current_year' || balance.type === 'holidays_previous_year') && forecasts[balance.type] !== undefined ? (
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="font-medium text-blue-600 text-sm">
                                  {forecasts[balance.type].toFixed(2)} jours
                                  <AlertCircle className="inline-block ml-1 h-3 w-3 text-blue-600" />
                                </span>
                              </TooltipTrigger>
                              <TooltipContent side="bottom" className="max-w-[300px]">
                                <div>
                                  <p className="font-medium">Solde prévisionnel pour {format(currentMonth, 'MMMM yyyy', { locale: fr })}</p>
                                  <p className="mt-1">Acquisition de {MONTHLY_ACCRUAL_RATE.toFixed(2)} jours par mois</p>
                                  <p className="mt-1">Solde actuel: {typeof balance.balance === 'number' ? balance.balance.toFixed(2) : balance.balance} jours</p>
                                  {balance.type === 'holidays_current_year' ? (
                                    <p className="mt-1">
                                      <span className="font-medium">Période d'accumulation:</span>{' '}
                                      {currentMonth.getMonth() < 5 ? (
                                        <>Juin {currentMonth.getFullYear() - 1} à Mai {currentMonth.getFullYear()}</>
                                      ) : (
                                        <>Juin {currentMonth.getFullYear()} à Mai {currentMonth.getFullYear() + 1}</>
                                      )}
                                    </p>
                                  ) : (
                                    <p className="mt-1">
                                      <span className="font-medium">Période d'accumulation:</span> Juin {currentMonth.getFullYear() - 1} à Mai {currentMonth.getFullYear()}
                                    </p>
                                  )}
                                </div>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        ) : (
                          <span>{typeof balance.balance === 'number' ? balance.balance.toFixed(2) : balance.balance} jours</span>
                        )}
                        )
                      </>
                    )}
                  </Label>
                </div>
              ))}
            </RadioGroup>
          </div>

          <Button onClick={goToNextStep} className="w-full py-1.5 h-auto text-sm mt-2">
            Continuer
          </Button>
        </div>
      ) : (
        // Étape 2: Sélection de la durée et de la date
        <div className="space-y-1 pt-1">
          {/* Type d'absence sélectionné en haut de l'étape 2 */}
          {type && (
            <div className="mb-1">
              <div className="flex items-center">
                <div className="w-3 h-3 rounded-full bg-blue-600 mr-2"></div>
                <p className="font-medium text-sm">
                  {balances.find(b => b.type === type)?.label}
                  {balances.find(b => b.type === type)?.has_balance && (
                    <span className="ml-1 font-normal text-gray-600">
                      ({(type === 'holidays_current_year' || type === 'holidays_previous_year') && forecasts[type] !== undefined ? 
                        forecasts[type].toFixed(2) : 
                        balances.find(b => b.type === type)?.balance.toFixed(2)} jours)
                    </span>
                  )}
                </p>
              </div>
            </div>
          )}

          <div className="space-y-1">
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
                setSelectedDates([]);
              }
            }}>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="half_day" id="half_day" />
                  <Label htmlFor="half_day" className="text-sm whitespace-nowrap">Demi-journée</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="full_day" id="full_day" />
                  <Label htmlFor="full_day" className="text-sm whitespace-nowrap">Journée</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="multiple_days" id="multiple_days" />
                  <Label htmlFor="multiple_days" className="text-sm whitespace-nowrap">Plage de jours</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="individual_days" id="individual_days" />
                  <Label htmlFor="individual_days" className="text-sm whitespace-nowrap">Jours multiples</Label>
                </div>
              </div>
            </RadioGroup>
          </div>

          {durationType === 'half_day' && date && (
            <div className="space-y-1 mt-1">
              <Label className="text-sm">Période de la journée</Label>
              <RadioGroup value={halfDayPeriod} onValueChange={(v) => setHalfDayPeriod(v as 'morning' | 'afternoon')}>
                <div className="flex gap-6">
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="morning" id="morning" />
                    <Label htmlFor="morning" className="text-sm">Matin</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="afternoon" id="afternoon" />
                    <Label htmlFor="afternoon" className="text-sm">Après-midi</Label>
                  </div>
                </div>
              </RadioGroup>
            </div>
          )}

          {(durationType === 'half_day' || durationType === 'full_day' || durationType === 'multiple_days' || durationType === 'individual_days') && (
            <div className="space-y-1 mt-1">
              <Label className="text-sm">
                {durationType === 'multiple_days' 
                  ? 'Période' 
                  : durationType === 'individual_days'
                    ? 'Sélection des jours'
                    : 'Date'}
              </Label>
              {isLoading ? (
                <div className="flex justify-center p-1">
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600"></div>
                </div>
              ) : (
                renderDatePicker()
              )}
            </div>
          )}

          <div className="flex gap-2 mt-2">
            <Button 
              onClick={handleSubmit} 
              className="w-full py-1.5 h-auto text-sm"
            >
              Enregistrer
            </Button>
          </div>
        </div>
      )}
    </div>
  );
} 