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
import { DayPicker } from "react-day-picker";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

type DurationType = 'half_day' | 'full_day' | 'multiple_days';

interface AbsenceFormProps {
  onSuccess: () => void;
  balances: AbsenceBalance[];
}

export function AbsenceForm({ onSuccess, balances }: AbsenceFormProps) {
  const [type, setType] = useState<AbsenceType>();
  const [durationType, setDurationType] = useState<DurationType>('full_day');
  const [date, setDate] = useState<Date>();
  const [startDate, setStartDate] = useState<Date>();
  const [endDate, setEndDate] = useState<Date>();
  const [halfDayPeriod, setHalfDayPeriod] = useState<'morning' | 'afternoon'>('morning');
  const { toast } = useToast();

  const calculateDaysCount = () => {
    switch (durationType) {
      case 'half_day':
        return 0.5;
      case 'full_day':
        return 1;
      case 'multiple_days':
        if (!startDate || !endDate) return 0;
        return differenceInBusinessDays(endDate, startDate) + 1;
      default:
        return 0;
    }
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

      if (durationType === 'multiple_days' && (!startDate || !endDate)) {
        toast({
          title: "Erreur",
          description: "Veuillez sélectionner une période",
          variant: "destructive"
        });
        return;
      }

      const daysCount = calculateDaysCount();
      const balance = balances.find(b => b.type === type)?.balance;

      if (!balance || daysCount > balance) {
        toast({
          title: "Erreur",
          description: "Solde insuffisant",
          variant: "destructive"
        });
        return;
      }

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('No user found');

      const { error: rpcError } = await supabase.rpc('create_absence', {
        p_user_id: user.id,
        p_type: type,
        p_start_date: (durationType === 'multiple_days' ? startDate : date)?.toISOString(),
        p_end_date: (durationType === 'multiple_days' ? endDate : date)?.toISOString(),
        p_half_day: durationType === 'half_day' ? halfDayPeriod : null,
        p_days_count: daysCount
      });

      if (rpcError) throw rpcError;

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
              <Label htmlFor={balance.type}>{balance.label} ({balance.balance} jours)</Label>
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
                showOutsideDays={false}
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
                  head_row: "flex",
                  head_cell: "text-muted-foreground rounded-md w-8 font-normal text-[0.8rem]",
                  row: "flex w-full mt-2",
                  cell: "text-center text-sm p-0 relative [&:has([aria-selected])]:bg-accent first:[&:has([aria-selected])]:rounded-l-md last:[&:has([aria-selected])]:rounded-r-md focus-within:relative focus-within:z-20",
                  day: "h-8 w-8 p-0 font-normal aria-selected:opacity-100",
                  day_selected: "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
                  day_today: "bg-accent text-accent-foreground",
                  day_outside: "text-muted-foreground opacity-50",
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
          <div>
            <Label>Date de début</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "w-full justify-start text-left font-normal",
                    !startDate && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {startDate ? format(startDate, "dd/MM/yyyy") : "jj/mm/aaaa"}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-auto p-0">
                <DayPicker
                  mode="single"
                  selected={startDate}
                  onSelect={setStartDate}
                  locale={fr}
                  showOutsideDays={false}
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
                    head_row: "flex",
                    head_cell: "text-muted-foreground rounded-md w-8 font-normal text-[0.8rem]",
                    row: "flex w-full mt-2",
                    cell: "text-center text-sm p-0 relative [&:has([aria-selected])]:bg-accent first:[&:has([aria-selected])]:rounded-l-md last:[&:has([aria-selected])]:rounded-r-md focus-within:relative focus-within:z-20",
                    day: "h-8 w-8 p-0 font-normal aria-selected:opacity-100",
                    day_selected: "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
                    day_today: "bg-accent text-accent-foreground",
                    day_outside: "text-muted-foreground opacity-50",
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
          <div>
            <Label>Date de fin</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "w-full justify-start text-left font-normal",
                    !endDate && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {endDate ? format(endDate, "dd/MM/yyyy") : "jj/mm/aaaa"}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-auto p-0">
                <DayPicker
                  mode="single"
                  selected={endDate}
                  onSelect={setEndDate}
                  locale={fr}
                  showOutsideDays={false}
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
                    head_row: "flex",
                    head_cell: "text-muted-foreground rounded-md w-8 font-normal text-[0.8rem]",
                    row: "flex w-full mt-2",
                    cell: "text-center text-sm p-0 relative [&:has([aria-selected])]:bg-accent first:[&:has([aria-selected])]:rounded-l-md last:[&:has([aria-selected])]:rounded-r-md focus-within:relative focus-within:z-20",
                    day: "h-8 w-8 p-0 font-normal aria-selected:opacity-100",
                    day_selected: "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
                    day_today: "bg-accent text-accent-foreground",
                    day_outside: "text-muted-foreground opacity-50",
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
        </div>
      )}

      <Button onClick={handleSubmit} className="w-full">
        Enregistrer
      </Button>
    </div>
  );
} 