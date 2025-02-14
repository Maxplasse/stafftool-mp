import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { fr } from 'date-fns/locale';
import { Button } from "@/components/ui/button";

interface CRADialogProps {
  mission: {
    id: string;
    label: string;
  };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedMonth: Date;
}

export function CRADialog({ mission, open, onOpenChange, selectedMonth }: CRADialogProps) {
  const { toast } = useToast();
  const [selectedDays, setSelectedDays] = useState<{ [key: string]: number }>({});

  // Add useEffect to load existing values when dialog opens
  useEffect(() => {
    const fetchCRA = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Create a date for the first day of the selected month
      const monthDate = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth(), 1);
      const monthStr = monthDate.toISOString().split('T')[0];
      console.log('Fetching CRA for month:', monthStr);
      
      const { data, error } = await supabase
        .from('cra')
        .select('*')
        .eq('mission_id', mission.id)
        .eq('user_id', user.id)
        .eq('month', monthStr)
        .single();

      console.log('Fetched CRA:', data, 'Error:', error);

      if (data?.days_values) {
        console.log('Setting days values:', data.days_values);
        setSelectedDays(data.days_values);
      }
    };

    if (open) {
      fetchCRA();
    }
  }, [open, mission.id, selectedMonth]);

  // Add a debug log to see when selectedDays changes
  useEffect(() => {
    console.log('selectedDays updated:', selectedDays);
  }, [selectedDays]);

  // Simple click handler
  const handleDayClick = (date: Date) => {
    console.log('Day clicked:', date); // Debug log
    
    const dateStr = date.toISOString().split('T')[0];
    const currentValue = selectedDays[dateStr] || 0;
    let newValue: number;

    if (currentValue === 0) newValue = 0.5;
    else if (currentValue === 0.5) newValue = 1;
    else newValue = 0;

    console.log('Setting day value:', { dateStr, currentValue, newValue }); // Debug log

    setSelectedDays(prev => {
      const newDays = {
        ...prev,
        [dateStr]: newValue
      };
      console.log('New selectedDays state:', newDays); // Debug log
      return newDays;
    });
  };

  // Save handler
  const handleSave = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast({
          title: "Erreur",
          description: "Utilisateur non connecté",
          variant: "destructive",
        });
        return;
      }

      // Group CRAs by month
      const crasByMonth = Object.entries(selectedDays).reduce((acc, [date, days]) => {
        const monthDate = new Date(date);
        const monthKey = `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, '0')}`;
        
        if (!acc[monthKey]) {
          acc[monthKey] = {
            dates: [],
            totalDays: 0,
            daysValues: {}
          };
        }
        
        acc[monthKey].dates.push(date);
        acc[monthKey].totalDays += days;
        acc[monthKey].daysValues[date] = days;
        
        return acc;
      }, {} as Record<string, { dates: string[], totalDays: number, daysValues: Record<string, number> }>);

      // Create/Update one CRA per month
      const cras = Object.entries(crasByMonth).map(([monthKey, { dates, totalDays, daysValues }]) => {
        const [year, month] = monthKey.split('-').map(Number);
        // Create a date for the first day of the month
        const monthDate = new Date(year, month - 1, 1);  // Use first day of month

        return {
          mission_id: mission.id,
          user_id: user.id,
          date: dates[0],
          days_count: totalDays,
          days_list: dates,
          days_values: daysValues,
          month: monthDate.toISOString().split('T')[0],  // Format as YYYY-MM-DD
          year: year,
          status: 'en_cours',
          revenue: 0,
          cost: 0
        };
      });

      // Try to update existing CRA first, if not exists then insert
      for (const cra of cras) {
        const { error: upsertError } = await supabase
          .from('cra')
          .upsert(cra, {
            onConflict: 'mission_id,user_id,month',  // Assuming these fields form a unique constraint
            ignoreDuplicates: false
          });

        if (upsertError) throw upsertError;
      }

      toast({
        title: "Succès",
        description: "CRAs enregistrés avec succès",
      });

      onOpenChange(false);
    } catch (error) {
      console.error('Save error:', error);
      toast({
        title: "Erreur",
        description: "Erreur lors de l'enregistrement des CRAs",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Déclarer mes CRA pour "{mission.label}"</DialogTitle>
          <DialogDescription>
            Cliquez une fois pour 0,5 jour, deux fois pour 1 jour, trois fois pour supprimer
          </DialogDescription>
        </DialogHeader>
        
        <Calendar
          mode="single"
          selected={undefined}
          month={selectedMonth}
          onDayClick={handleDayClick}
          locale={fr}
          modifiers={{
            halfDay: (date) => {
              const value = selectedDays[date.toISOString().split('T')[0]];
              return value === 0.5;
            },
            fullDay: (date) => {
              const value = selectedDays[date.toISOString().split('T')[0]];
              return value === 1;
            },
          }}
          modifiersClassNames={{
            halfDay: "bg-primary/50",
            fullDay: "bg-primary",
          }}
          className="rounded-md border"
          disabled={(date) => date.getDay() === 0 || date.getDay() === 6}
          components={{
            Day: ({ date, displayMonth, selected, ...props }) => {
              const dateStr = date.toISOString().split('T')[0];
              const value = selectedDays[dateStr];
              return (
                <button 
                  type="button"
                  onClick={() => handleDayClick(date)}
                  className={`relative flex items-center justify-center h-9 w-9 p-0 font-normal cursor-pointer hover:bg-accent rounded-md
                    ${value === 0.5 ? 'bg-primary/50' : ''}
                    ${value === 1 ? 'bg-primary' : ''}
                  `}
                >
                  {value ? value : date.getDate()}
                </button>
              );
            },
            NavButton: () => null
          }}
          ISOWeek
        />

        <Button onClick={handleSave} className="mt-4">
          Enregistrer
        </Button>
      </DialogContent>
    </Dialog>
  );
} 