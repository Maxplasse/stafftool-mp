
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { UseFormReturn } from "react-hook-form";
import { MissionFormValues } from "./CreateMissionForm";
import { useEffect, useState } from "react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { CalendarIcon, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  form: UseFormReturn<MissionFormValues>;
}

export function MissionDates({ form }: Props) {
  const [startYear, setStartYear] = useState<number | null>(null);
  const [endYear, setEndYear] = useState<number | null>(null);
  const [yearMismatch, setYearMismatch] = useState(false);

  // Surveiller les changements de dates
  useEffect(() => {
    const startDate = form.watch('start_date');
    const endDate = form.watch('end_date');

    if (startDate) {
      const year = new Date(startDate).getFullYear();
      setStartYear(year);
      
      // Définir la date minimale pour la date de fin
      if (form.getValues('end_date') === '') {
        form.setValue('end_date', startDate);
      }
    }

    if (endDate) {
      setEndYear(new Date(endDate).getFullYear());
    }

    // Vérifier si les années sont différentes
    if (startDate && endDate) {
      const startYear = new Date(startDate).getFullYear();
      const endYear = new Date(endDate).getFullYear();
      setYearMismatch(startYear !== endYear);
    } else {
      setYearMismatch(false);
    }
  }, [form.watch('start_date'), form.watch('end_date')]);

  // Calculer les dates min et max pour les inputs
  const currentYear = new Date().getFullYear();
  const minDate = `${currentYear - 1}-01-01`; // Année précédente
  const maxDate = `${currentYear + 5}-12-31`; // 5 ans dans le futur

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="start_date"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Date de début</FormLabel>
              <FormControl>
                <div className="relative">
                  <Input 
                    type="date" 
                    {...field} 
                    min={minDate}
                    max={maxDate}
                    className="pl-10"
                  />
                  <CalendarIcon className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                </div>
              </FormControl>
              <FormDescription className="text-xs">
                Année: {startYear || '—'}
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="end_date"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Date de fin</FormLabel>
              <FormControl>
                <div className="relative">
                  <Input 
                    type="date" 
                    {...field} 
                    min={form.watch('start_date') || minDate}
                    max={form.watch('start_date') ? `${new Date(form.watch('start_date')).getFullYear()}-12-31` : maxDate}
                    className={cn(
                      "pl-10",
                      yearMismatch && "border-red-500 focus-visible:ring-red-500"
                    )}
                  />
                  <CalendarIcon className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                </div>
              </FormControl>
              <FormDescription className="text-xs flex items-center">
                Année: {endYear || '—'}
                {yearMismatch && (
                  <span className="flex items-center text-red-500 ml-2">
                    <AlertCircle className="h-3 w-3 mr-1" />
                    Doit être dans la même année
                  </span>
                )}
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      {startYear && endYear && startYear === endYear && (
        <div className="text-sm text-muted-foreground bg-muted p-2 rounded-md">
          La mission se déroule sur l'année {startYear}.
        </div>
      )}
    </div>
  );
}
