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

export default function Absences() {
  const [isOpen, setIsOpen] = useState(false);
  const { data: absences, balances, isLoading } = useAbsences();

  const isAbsenceDay = (day: Date) => {
    if (!absences) return false;
    
    return absences.some(absence => {
      const startDate = new Date(absence.start_date);
      const endDate = new Date(absence.end_date);
      
      return isWithinInterval(day, { start: startDate, end: endDate });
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

  if (isLoading) {
    return <div>Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex gap-4 mt-6">
        {balances?.map((balance) => (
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
              <AbsenceForm onSuccess={() => setIsOpen(false)} balances={balances || []} />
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
          selected={[]}
          locale={fr}
          weekStartsOn={1}
          className="w-full"
          components={{
            DayContent: ({ date }) => (
              <div className="relative w-full h-full flex items-center justify-center">
                {date.getDate()}
                {isAbsenceDay(date) && (
                  <Palmtree className="absolute bottom-0 right-0 h-3 w-3 text-primary" />
                )}
              </div>
            )
          }}
          classNames={{
            root: "w-full",
            months: "w-full grid grid-cols-1",
            month: "w-full",
            table: "w-full border-collapse",
            head_row: "grid grid-cols-7",
            head_cell: "text-muted-foreground font-normal text-[0.8rem] h-9 text-center",
            row: "grid grid-cols-7 mt-2",
            cell: "h-9 w-full relative p-0 text-center text-sm focus-within:relative focus-within:z-20 [&:has([aria-selected])]:bg-accent first:[&:has([aria-selected])]:rounded-l-md last:[&:has([aria-selected])]:rounded-r-md",
            day: "h-9 w-full p-0 font-normal aria-selected:opacity-100",
            day_selected: "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
            day_today: "bg-accent text-accent-foreground",
            day_outside: "text-muted-foreground opacity-50",
            day_disabled: "text-muted-foreground opacity-50",
            day_range_middle: "aria-selected:bg-accent aria-selected:text-accent-foreground",
            day_hidden: "invisible",
            nav: "space-x-1 flex items-center",
            nav_button: "h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100",
            nav_button_previous: "absolute left-1",
            nav_button_next: "absolute right-1",
            caption: "flex justify-center pt-1 relative items-center text-sm font-medium",
          }}
          formatters={{
            formatCaption: (date) => {
              return date.toLocaleDateString('fr', { 
                month: 'long', 
                year: 'numeric' 
              }).toLowerCase();
            },
            formatWeekdayName: (date) => {
              return date.toLocaleDateString('fr', { weekday: 'short' }).slice(0, 2);
            }
          }}
        />
      </div>
    </div>
  );
} 