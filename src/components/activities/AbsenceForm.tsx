import { useState } from 'react';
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
      
      // Only check balance for types that have balance
      const selectedBalance = balances.find(b => b.type === type);
      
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

      const dates_with_values = durationType === 'multiple_days' 
        ? generateDatesWithValues(dateRange!.from, dateRange!.to)
        : generateDatesWithValues(date!, date!);

      // Create legacy dates_list for backwards compatibility
      const dates_list = dates_with_values.map(item => item.date);

      const { error: rpcError } = await supabase.rpc('create_absence', {
        p_user_id: user.id,
        p_type: type,
        p_start_date: durationType === 'multiple_days' ? fixDate(dateRange!.from) : fixDate(date!),
        p_end_date: durationType === 'multiple_days' ? fixDate(dateRange!.to) : fixDate(date!),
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

      {(durationType === 'half_day' || durationType === 'full_day') && (
        <div className="space-y-4">
          <Label>Date</Label>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={cn(
                  "w-full justify-start text-left font-normal",
                  !date && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {date ? format(date, "dd/MM/yyyy") : "jj/mm/aaaa"}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-auto p-0">
              <DayPicker
                mode="single"
                selected={date}
                onSelect={setDate}
                locale={fr}
                showOutsideDays={true}
                weekStartsOn={1}
                className="border-none"
                classNames={{
                  months: "flex flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0",
                  month: "space-y-4",
                  caption: "flex justify-center pt-1 relative items-center",
                  caption_label: "text-sm font-medium",
                  nav: "space-x-1 flex items-center",
                  nav_button: "h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100",
                  nav_button_previous: "absolute left-1",
                  nav_button_next: "absolute right-1",
                  table: "w-full border-collapse space-y-1",
                  head_row: "flex w-full justify-between",
                  head_cell: "text-muted-foreground rounded-md w-9 font-normal text-[0.8rem] text-center",
                  row: "flex w-full mt-2 justify-between",
                  cell: "relative p-0 text-center text-sm focus-within:relative focus-within:z-20",
                  day: "h-9 w-9 p-0 font-normal hover:bg-accent hover:text-accent-foreground",
                  day_selected: "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
                  day_today: "bg-accent text-accent-foreground",
                  day_outside: "text-muted-foreground opacity-50 aria-hidden:hidden",
                  day_disabled: "text-muted-foreground opacity-50",
                  day_range_middle: "aria-selected:bg-accent aria-selected:text-accent-foreground",
                  day_hidden: "invisible",
                }}
                components={{
                  IconLeft: ({ ...props }) => <ChevronLeftIcon className="h-4 w-4" />,
                  IconRight: ({ ...props }) => <ChevronRightIcon className="h-4 w-4" />,
                }}
              />
            </PopoverContent>
          </Popover>
          
          {durationType === 'half_day' && (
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

      {durationType === 'multiple_days' && (
        <div className="space-y-4">
          <Label>Période</Label>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={cn(
                  "w-full justify-start text-left font-normal",
                  !dateRange && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {dateRange?.from ? (
                  dateRange.to ? (
                    <>
                      {format(dateRange.from, "dd/MM/yyyy")} - {format(dateRange.to, "dd/MM/yyyy")}
                    </>
                  ) : (
                    format(dateRange.from, "dd/MM/yyyy")
                  )
                ) : (
                  "Sélectionner les dates"
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-auto p-0">
              <DayPicker
                mode="range"
                selected={dateRange}
                onSelect={setDateRange}
                locale={fr}
                showOutsideDays={true}
                weekStartsOn={1}
                className="border-none"
                classNames={{
                  months: "flex flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0",
                  month: "space-y-4",
                  caption: "flex justify-center pt-1 relative items-center",
                  caption_label: "text-sm font-medium",
                  nav: "space-x-1 flex items-center",
                  nav_button: "h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100",
                  nav_button_previous: "absolute left-1",
                  nav_button_next: "absolute right-1",
                  table: "w-full border-collapse space-y-1",
                  head_row: "flex w-full justify-between",
                  head_cell: "text-muted-foreground rounded-md w-9 font-normal text-[0.8rem] text-center",
                  row: "flex w-full mt-2 justify-between",
                  cell: "relative p-0 text-center text-sm focus-within:relative focus-within:z-20",
                  day: "h-9 w-9 p-0 font-normal hover:bg-accent hover:text-accent-foreground",
                  day_selected: "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
                  day_today: "bg-accent text-accent-foreground",
                  day_outside: "text-muted-foreground opacity-50 aria-hidden:hidden",
                  day_disabled: "text-muted-foreground opacity-50",
                  day_range_middle: "aria-selected:bg-accent aria-selected:text-accent-foreground",
                  day_hidden: "invisible",
                }}
                components={{
                  IconLeft: ({ ...props }) => <ChevronLeftIcon className="h-4 w-4" />,
                  IconRight: ({ ...props }) => <ChevronRightIcon className="h-4 w-4" />,
                }}
              />
            </PopoverContent>
          </Popover>
        </div>
      )}

      <Button onClick={handleSubmit} className="w-full">
        Enregistrer
      </Button>
    </div>
  );
} 