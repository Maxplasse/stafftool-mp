import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Plus, Palmtree } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { AbsenceForm } from './AbsenceForm';
import { useAbsences } from '@/hooks/useAbsences';
import { fr } from 'date-fns/locale';
import { isSameDay, isWithinInterval, format } from 'date-fns';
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
        {balances?.filter(balance => balance.has_balance).map((balance) => (
          <div key={balance.type} className="p-4 bg-card rounded-lg border flex-1">
            <h3 className="font-medium">{balance.label}</h3>
            <p className="text-2xl font-bold">{balance.balance}</p>
            <p className="text-sm text-muted-foreground">
              Prendre avant {new Date(balance.expiry_date).toLocaleDateString()}
            </p>
          </div>
        ))}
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
            <SheetContent className="w-[400px]">
              <SheetHeader>
                <SheetTitle>Nouvelle absence</SheetTitle>
              </SheetHeader>
              <AbsenceForm 
                onSuccess={handleAbsenceSuccess} 
                balances={balances || []} 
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
        <Calendar
          mode="multiple"
          selected={selectedDates}
          onSelect={setSelectedDates}
          className="rounded-md border"
          locale={fr}
          weekStartsOn={1}
          disabled={(date) => date.getDay() === 0 || date.getDay() === 6}
          components={{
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
            }
          }}
        />
      </div>
    </div>
  );
} 