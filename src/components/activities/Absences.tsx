import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Plus, Palmtree, ChevronRight, InfoIcon } from 'lucide-react';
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
  const queryClient = useQueryClient();

  // Function to calculate forecasted balance based on current date and target date
  const calculateForecastedBalance = (currentBalance: number, targetDate: Date, type: string): number => {
    // Only apply accrual to current year CP
    if (type !== 'holidays_current_year') return currentBalance;
    
    const today = new Date();
    const monthsAhead = differenceInMonths(targetDate, today);
    
    // Only forecast future months (monthsAhead > 0)
    if (monthsAhead <= 0) return currentBalance;
    
    return parseFloat((currentBalance + (monthsAhead * MONTHLY_ACCRUAL_RATE)).toFixed(2));
  };

  // Get the selected month and year as a Date object
  const selectedMonth = new Date(year, month - 1, 1);
  
  // Generate forecast data for next 6 months from today (not the selected month)
  const generateForecastData = (balance: number, type: string) => {
    // Only generate forecast for current year CP
    if (type !== 'holidays_current_year') return [];
    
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
    // Only forecast for current year CP
    if (type !== 'holidays_current_year') return null;
    
    const today = new Date();
    
    // Create date for selected month
    const targetDate = new Date(year, month - 1, 15); // Use middle of month to avoid edge cases
    
    // Only show forecast for future months
    if (targetDate <= today) return null;
    
    return calculateForecastedBalance(balance, targetDate, type);
  };

  // Get the next month for the tooltip
  const getNextMonthForecast = (balance: number, type: string) => {
    // Only apply to current year CP
    if (type !== 'holidays_current_year') return null;
    
    const today = new Date();
    const nextMonth = addMonths(today, 1);
    return calculateForecastedBalance(balance, nextMonth, type);
  };

  const isAbsenceDay = (day: Date) => {
    if (!absences) return false;
    
    return absences.some(absence => {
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
    switch (type) {
      case 'holidays_current_year': return `CP ${currentYear}`;
      case 'holidays_previous_year': return `CP ${previousYear}`;
      case 'rtt': return 'RTT';
      case 'sick_leave': return 'Arrêt maladie';
      case 'exceptional_leave': return 'Congé exceptionnel';
      case 'unpaid_leave': return 'Congé sans solde';
      default: return type;
    }
  };

  const handleAbsenceSuccess = () => {
    setIsOpen(false);
    queryClient.invalidateQueries({ queryKey: ['absences'] });
    queryClient.invalidateQueries({ queryKey: ['absence-balances'] });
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
                
                {balance.type === 'holidays_current_year' && (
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
                                <TableCell className="text-right font-medium">{forecast.balance}</TableCell>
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
                {balance.balance}
                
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
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
                
                {/* If no specific month forecast, show next month forecast */}
                {forecast === null && balance.type === 'holidays_current_year' && nextMonthForecast !== null && (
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
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
              </p>
              <p className="text-sm text-muted-foreground">
                Prendre avant {new Date(balance.expiry_date).toLocaleDateString()}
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
              />
            </SheetContent>
          </Sheet>
        </div>

        <div className="border rounded-lg">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Début</TableHead>
                <TableHead>Fin</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Statut</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {absences?.map((absence) => (
                <TableRow key={absence.id}>
                  <TableCell>
                    {format(new Date(absence.start_date), 'dd/MM/yyyy')}
                  </TableCell>
                  <TableCell>
                    {format(new Date(absence.end_date), 'dd/MM/yyyy')}
                  </TableCell>
                  <TableCell>
                    {getFormattedAbsenceType(absence.type)}
                  </TableCell>
                  <TableCell>
                    <span className={`px-2 py-1 rounded-full text-xs ${getStatusBadgeColor(absence.status)}`}>
                      {absence.status === 'pending' ? 'En attente' : 
                       absence.status === 'approved' ? 'Approuvé' : 'Refusé'}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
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
              const hasAbsence = isAbsenceDay(date);

              return (
                <button
                  type="button"
                  {...props}
                  className={cn(
                    "relative h-9 w-9 p-0 font-normal",
                    hasAbsence && "bg-blue-100 text-blue-600",
                    "hover:bg-accent rounded-md",
                    "focus:bg-accent focus:text-accent-foreground focus:ring-0"
                  )}
                >
                  <time dateTime={dateStr}>
                    {date.getDate()}
                  </time>
                  {hasAbsence && (
                    <Icons.holiday className="h-3 w-3 absolute top-0 right-0 text-blue-500" />
                  )}
                </button>
              );
            },
          }}
        />
      </div>
    </div>
  );
} 