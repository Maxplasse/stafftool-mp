import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { fr } from 'date-fns/locale';
import { Button } from "@/components/ui/button";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useAbsences } from "@/hooks/useAbsences";
import { Icons } from "@/components/icons";
import { cn } from "@/lib/utils";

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
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [selectedDays, setSelectedDays] = useState<{ [key: string]: number }>({});
  const { data: absences } = useAbsences(
    selectedMonth.getFullYear(),
    selectedMonth.getMonth() + 1
  );

  const monthStr = `${selectedMonth.getFullYear()}-${String(selectedMonth.getMonth() + 1).padStart(2, '0')}`;

  // Use React Query for CRA data
  const { data: craData } = useQuery({
    queryKey: ['cra', mission.id, monthStr],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return null;

      const year = selectedMonth.getFullYear();
      const month = selectedMonth.getMonth() + 1;
      
      console.log('Fetching CRA with params:', {
        mission_id: mission.id,
        user_id: session.user.id,
        year,
        month
      });

      // Query similar to useActivitiesData
      const { data, error } = await supabase
        .from('cra')
        .select('days_values, date')  // Include date field
        .eq('mission_id', mission.id)
        .eq('user_id', session.user.id)
        .gte('date', `${year}-${String(month).padStart(2, '0')}-01`)  // Use date range instead
        .lt('date', `${year}-${String(month + 1).padStart(2, '0')}-01`)
        .maybeSingle();

      console.log('CRA Query Result:', { data, error });

      return data;
    },
    enabled: open
  });

  // Add a query for other missions' CRAs
  const { data: otherCRAs } = useQuery({
    queryKey: ['all-cras', monthStr],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return null;

      const year = selectedMonth.getFullYear();
      const month = selectedMonth.getMonth() + 1;

      // First get CRAs using date range
      const { data: cras } = await supabase
        .from('cra')
        .select('days_values, mission_id')
        .eq('user_id', session.user.id)
        .gte('date', `${year}-${String(month).padStart(2, '0')}-01`)
        .lt('date', `${year}-${String(month + 1).padStart(2, '0')}-01`)
        .neq('mission_id', mission.id);

      if (!cras) return null;

      // Then get mission labels
      const { data: missions } = await supabase
        .from('missions')
        .select('id, label')
        .in('id', cras.map(cra => cra.mission_id));

      return cras.map(cra => ({
        ...cra,
        missions: missions?.find(m => m.id === cra.mission_id)
      }));
    },
    enabled: open
  });

  // Update selectedDays when craData changes
  useEffect(() => {
    if (craData?.days_values) {
      console.log('Setting days from CRA:', craData.days_values);
      setSelectedDays(craData.days_values as Record<string, number>);  // Type assertion for the JSONB data
    } else if (open) {
      console.log('Resetting days - no CRA data');
      setSelectedDays({});
    }
  }, [craData, open]);

  // Add debug logging for selectedDays
  useEffect(() => {
    console.log('Current selectedDays:', selectedDays);
  }, [selectedDays]);

  const isHoliday = (date: Date) => {
    if (!absences) return { isFullDay: false, isHalfDay: false };
    
    const holiday = absences.find(absence => {
      const startDate = new Date(absence.start_date);
      const endDate = new Date(absence.end_date);
      const checkDate = new Date(date);
      
      // Reset times to compare dates only
      startDate.setHours(0, 0, 0, 0);
      endDate.setHours(0, 0, 0, 0);
      checkDate.setHours(0, 0, 0, 0);
      
      return checkDate >= startDate && checkDate <= endDate;
    });

    // Add debug logging
    console.log('Holiday check:', {
      date: date.toISOString(),
      holiday,
      isFullDay: holiday && !holiday.half_day,
      isHalfDay: holiday?.half_day === 'morning' || holiday?.half_day === 'afternoon'
    });

    return {
      isFullDay: Boolean(holiday) && !holiday.half_day,  // Make sure holiday exists and has no half_day value
      isHalfDay: Boolean(holiday?.half_day)  // Any value in half_day indicates it's a half day
    };
  };

  const handleDayClick = (date: Date) => {
    const holiday = isHoliday(date);
    if (holiday.isFullDay) return; // Prevent clicks on full holiday days
    
    const dateStr = date.toISOString().split('T')[0];
    const currentValue = selectedDays[dateStr] || 0;
    let newValue: number;

    // If it's a half-day holiday, only allow 0.5 day max
    if (holiday.isHalfDay) {
      newValue = currentValue === 0.5 ? 0 : 0.5;
    } else {
      if (currentValue === 0) newValue = 0.5;
      else if (currentValue === 0.5) newValue = 1;
      else newValue = 0;
    }

    setSelectedDays(prev => ({
      ...prev,
      [dateStr]: newValue
    }));
  };

  // Helper to check if day has other CRAs
  const getOtherMissionCRA = (date: Date) => {
    const dateStr = date.toISOString().split('T')[0];
    return otherCRAs?.find(cra => 
      cra.days_values?.[dateStr]
    );
  };

  // Save handler
  const handleSave = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        toast({
          title: "Erreur",
          description: "Utilisateur non connecté",
          variant: "destructive",
        });
        return;
      }

      console.log('Saving days:', selectedDays); // Debug log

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

      console.log('CRAs by month:', crasByMonth); // Debug log

      // Create/Update one CRA per month
      const cras = Object.entries(crasByMonth).map(([monthKey, { dates, totalDays, daysValues }]) => {
        const [year, month] = monthKey.split('-').map(Number);
        const firstDayOfMonth = `${year}-${String(month).padStart(2, '0')}-01`;
        const lastDayOfMonth = new Date(year, month, 0).toISOString().split('T')[0];

        const cra = {
          mission_id: mission.id,
          user_id: session.user.id,
          date: firstDayOfMonth,
          days_count: totalDays,
          days_list: dates,  // Already in YYYY-MM-DD format
          days_values: daysValues,
          status: 'en_cours',
          revenue: 0,
          cost: 0
        };

        return cra;
      });

      // Try to insert/update directly
      for (const cra of cras) {
        // First check if CRA exists for this date range
        const { data: existingCra } = await supabase
          .from('cra')
          .select('id')
          .eq('mission_id', cra.mission_id)
          .eq('user_id', cra.user_id)
          .eq('date', cra.date)
          .single();

        if (existingCra) {
          // Update existing CRA
          const { error: updateError } = await supabase
            .from('cra')
            .update(cra)
            .eq('id', existingCra.id);

          if (updateError) throw updateError;
        } else {
          // Insert new CRA
          const { error: insertError } = await supabase
            .from('cra')
            .insert(cra);

          if (insertError) throw insertError;
        }
      }

      toast({
        title: "Succès",
        description: "CRAs enregistrés avec succès",
      });

      // Invalidate both the activities and CRA queries
      await Promise.all([
        queryClient.invalidateQueries({ 
          queryKey: ['activities', monthStr] 
        }),
        queryClient.invalidateQueries({
          queryKey: ['cra', mission.id, monthStr]
        })
      ]);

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
          disableNavigation={true}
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
          className="rounded-md border [&_.rdp-row]:mt-6"
          disabled={(date) => date.getDay() === 0 || date.getDay() === 6}
          components={{
            Day: ({ date, displayMonth, ...props }) => {
              const dateStr = date.toISOString().split('T')[0];
              const value = selectedDays[dateStr];
              const holiday = isHoliday(date);
              const otherMissionCRA = getOtherMissionCRA(date);
              
              return (
                <button 
                  type="button"
                  onClick={() => handleDayClick(date)}
                  disabled={holiday.isFullDay || holiday.isHalfDay || otherMissionCRA}
                  title={otherMissionCRA ? `CRA déclaré pour: ${otherMissionCRA.missions.label}` : undefined}
                  className={cn(
                    "relative flex flex-col items-center justify-between",
                    "h-12 w-12 p-1",
                    "rounded-md",
                    (holiday.isFullDay || holiday.isHalfDay) && "bg-blue-100 text-blue-600 cursor-not-allowed",
                    otherMissionCRA && "bg-gray-100 text-gray-600 cursor-not-allowed",
                    !holiday.isFullDay && !holiday.isHalfDay && !otherMissionCRA && "cursor-pointer hover:bg-accent",
                    value === 0.5 && "bg-primary/50",
                    value === 1 && "bg-primary"
                  )}
                >
                  <div className="relative w-full">
                    <time dateTime={dateStr} className="font-normal">
                      {date.getDate()}
                    </time>
                    {(holiday.isFullDay || holiday.isHalfDay) && (
                      <Icons.holiday className="h-3 w-3 absolute top-0 right-0 text-blue-500" />
                    )}
                  </div>
                  {otherMissionCRA ? (
                    <span className="text-[8px] leading-tight font-medium truncate w-full text-center px-0.5">
                      {otherMissionCRA.missions.label
                        .split(' ')
                        .slice(0, 2)  // Take first 2 words
                        .join(' ')
                        .substring(0, 12)  // Limit to 12 characters
                        + (otherMissionCRA.missions.label.length > 12 ? '...' : '')}
                    </span>
                  ) : value ? (
                    <span className="text-xs font-medium">
                      {value}j
                    </span>
                  ) : null}
                </button>
              );
            }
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