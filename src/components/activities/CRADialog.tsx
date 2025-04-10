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
import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface CRADialogProps {
  mission: {
    id: string;
    label: string;
  };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedMonth: Date;
}

// New component for viewing locked CRAs
export function CRAViewDialog({ mission, open, onOpenChange, selectedMonth }: CRADialogProps) {
  const { data: craData } = useQuery({
    queryKey: ['cra', mission.id, `${selectedMonth.getFullYear()}-${String(selectedMonth.getMonth() + 1).padStart(2, '0')}`],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return null;

      const year = selectedMonth.getFullYear();
      const month = selectedMonth.getMonth() + 1;
      
      const { data, error } = await supabase
        .from('cra')
        .select('days_values, date, status, id')
        .eq('mission_id', mission.id)
        .eq('user_id', session.user.id)
        .gte('date', `${year}-${String(month).padStart(2, '0')}-01`)
        .lt('date', `${year}-${String(month + 1).padStart(2, '0')}-01`)
        .maybeSingle();

      if (error) {
        console.error('Error fetching CRA data:', error);
      }

      return data;
    },
    enabled: open
  });

  // Function to get the month's name in French
  const getMonthName = (date: Date) => {
    return date.toLocaleString('fr-FR', { month: 'long' });
  };

  // Function to count total days in the CRA
  const getTotalDaysInCRA = () => {
    if (!craData?.days_values) return 0;
    // Cast days_values to a Record<string, number> to fix type issues
    const daysValues = craData.days_values as Record<string, number>;
    return Object.values(daysValues).reduce((sum, value) => sum + value, 0);
  };

  // Function to get all days in the CRA
  const getCRADaysList = () => {
    if (!craData?.days_values) return [];
    
    // Cast days_values to a Record<string, number> to fix type issues
    const daysValues = craData.days_values as Record<string, number>;
    
    return Object.entries(daysValues)
      .filter(([_, value]) => value > 0)
      .map(([dateStr, value]) => {
        const date = new Date(dateStr);
        return {
          date,
          dayOfMonth: date.getDate(),
          value
        };
      })
      .sort((a, b) => a.dayOfMonth - b.dayOfMonth);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>CRA verrouillé - {mission.label}</DialogTitle>
          <DialogDescription>
            Ce CRA est verrouillé et ne peut plus être modifié
          </DialogDescription>
        </DialogHeader>
        
        <Alert variant="destructive" className="my-3">
          <div className="flex items-center space-x-2">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Ce CRA a déjà été soumis ou validé et ne peut plus être modifié.
            </AlertDescription>
          </div>
        </Alert>
        
        <div className="w-full p-4">
          <div className="flex flex-col gap-2">
            <div className="text-gray-600 dark:text-gray-300 text-sm">
              Le CRA du mois de <span className="font-semibold">{getMonthName(selectedMonth)}</span> est verrouillé.
            </div>
            
            <div className="text-gray-600 dark:text-gray-300 text-sm mt-2">
              <div className="font-semibold">
                Résumé du CRA pour {mission.label}:
              </div>
              <div className="mt-1">
                Total des jours déclarés: <span className="font-medium">{getTotalDaysInCRA()}</span>
              </div>
              
              {getCRADaysList().length > 0 ? (
                <div className="mt-2">
                  <div className="mb-1">Jours déclarés:</div>
                  <div className="grid grid-cols-1 gap-1 mt-1">
                    {getCRADaysList().map((item) => (
                      <div key={item.date.toISOString()} className="flex items-center gap-2">
                        <div className="text-xs bg-gray-100 dark:bg-gray-700 rounded px-2 py-1 w-24">
                          {item.dayOfMonth} {getMonthName(selectedMonth)}
                        </div>
                        <div className="text-xs">
                          {item.value} jour{item.value > 1 ? 's' : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mt-2 text-amber-500">
                  Aucun jour déclaré pour ce mois.
                </div>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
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

  // Add a query to check if CRAs for this month are already submitted or validated
  const { data: monthStatus } = useQuery({
    queryKey: ['cra-status', monthStr],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return null;

      const year = selectedMonth.getFullYear();
      const month = selectedMonth.getMonth() + 1;
      
      // Get all CRAs for this month
      const { data, error } = await supabase
        .from('cra')
        .select('status')
        .eq('user_id', session.user.id)
        .gte('date', `${year}-${String(month).padStart(2, '0')}-01`)
        .lt('date', `${year}-${String(month+1).padStart(2, '0')}-01`);

      if (error) {
        console.error('Error checking CRA status:', error);
        return null;
      }

      // If any CRA is validated, the month is validated
      if (data?.some(cra => cra.status === 'valide')) return 'valide';
      // If any CRA is submitted, the month is submitted
      if (data?.some(cra => cra.status === 'soumis')) return 'soumis';
      
      return 'en_cours';
    },
    enabled: open
  });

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
        .select('days_values, date, status, id')  // Added id to the selection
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

  // Determine if month is locked (submitted or validated) at the MONTH level, not just this mission
  const isMonthLocked = monthStatus === 'valide' || monthStatus === 'soumis' || craData?.status === 'soumis' || craData?.status === 'valide';

  // If the month is locked, show the CRAViewDialog instead
  if (isMonthLocked) {
    return <CRAViewDialog mission={mission} open={open} onOpenChange={onOpenChange} selectedMonth={selectedMonth} />;
  }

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
    // Skip days that don't belong to the current month
    if (date.getMonth() !== selectedMonth.getMonth()) return;

    const dateStr = date.toISOString().split('T')[0];
    const otherMissionCRAs = getOtherMissionCRAs(date);
    const holiday = isHoliday(date);
    const currentValue = selectedDays[dateStr] || 0;
    
    // If it's a holiday, do nothing
    if (holiday.isFullDay || holiday.isHalfDay) {
      return;
    }

    // If we have 1 full day from another mission, do nothing
    const otherMissionHasFullDay = otherMissionCRAs.some(cra => 
      cra.days_values[dateStr] === 1 && cra.missions.id !== mission.id
    );
    if (otherMissionHasFullDay) {
      return;
    }

    // If we have 1 full day for current mission, allow toggling only this mission
    if (currentValue === 1) {
      setSelectedDays(prev => ({
        ...prev,
        [dateStr]: 0
      }));
      return;
    }

    // If other mission has 0.5 days, toggle between 0 and 0.5
    if (otherMissionCRAs.some(cra => 
      cra.days_values[dateStr] === 0.5 && cra.missions.id !== mission.id
    )) {
      setSelectedDays(prev => ({
        ...prev,
        [dateStr]: prev[dateStr] === 0.5 ? 0 : 0.5
      }));
      return;
    }

    // Normal progression for days with no other missions: 0 -> 0.5 -> 1 -> 0
    setSelectedDays(prev => {
      if (currentValue === 0) return { ...prev, [dateStr]: 0.5 };
      if (currentValue === 0.5) return { ...prev, [dateStr]: 1 };
      return { ...prev, [dateStr]: 0 };
    });
  };

  // Helper to check if day has other CRAs
  const getOtherMissionCRAs = (date: Date) => {
    const dateStr = date.toISOString().split('T')[0];
    return otherCRAs?.filter(cra => 
      cra.days_values?.[dateStr]
    ) || [];
  };

  // Helper to get total days for a date across all missions
  const getTotalDaysForDate = (date: Date, otherMissionCRAs: any[]) => {
    const dateStr = date.toISOString().split('T')[0];
    const currentMissionDays = selectedDays[dateStr] || 0;
    const otherMissionsDays = otherMissionCRAs.reduce((sum, cra) => 
      sum + (cra.days_values[dateStr] || 0), 0
    );
    return currentMissionDays + otherMissionsDays;
  };

  // Helper to check if current mission has days on this date
  const hasCurrentMissionDays = (date: Date) => {
    const dateStr = date.toISOString().split('T')[0];
    return (selectedDays[dateStr] || 0) > 0;
  };

  // Helper function to split text into two lines with smarter truncation
  const splitIntoTwoLines = (text: string, maxLength: number) => {
    // If text fits in one line, return just one line
    if (text.length <= maxLength) return [text];
    
    // If text is longer than 2 lines worth, we'll need to truncate the second line
    const totalMaxLength = maxLength * 2;
    const needsTruncation = text.length > totalMaxLength;
    
    // Find the best split point near the middle
    const midPoint = Math.floor(maxLength);
    const firstSpaceAfterMid = text.indexOf(' ', midPoint);
    const lastSpaceBeforeMid = text.lastIndexOf(' ', midPoint);
    
    let splitPoint;
    if (firstSpaceAfterMid === -1 && lastSpaceBeforeMid === -1) {
      // No spaces found, force split at midPoint
      splitPoint = midPoint;
    } else if (firstSpaceAfterMid === -1) {
      splitPoint = lastSpaceBeforeMid;
    } else if (lastSpaceBeforeMid === -1) {
      splitPoint = firstSpaceAfterMid;
    } else {
      // Use the closest space to the midpoint
      splitPoint = (midPoint - lastSpaceBeforeMid < firstSpaceAfterMid - midPoint)
        ? lastSpaceBeforeMid
        : firstSpaceAfterMid;
    }
    
    const firstLine = text.slice(0, splitPoint).trim();
    let secondLine = text.slice(splitPoint).trim();
    
    // Only truncate second line if total text is too long
    if (needsTruncation && secondLine.length > maxLength) {
      secondLine = secondLine.slice(0, maxLength - 3) + '...';
    }
    
    return [firstLine, secondLine];
  };

  // Helper to truncate text with ellipsis
  const truncateText = (text: string, limit: number) => {
    if (text.length <= limit) return text;
    return text.slice(0, limit) + '...';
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
          .select('id, status')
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

      // After successful save, update the cache directly
      queryClient.setQueryData(
        ['user-missions', selectedMonth.getFullYear(), selectedMonth.getMonth() + 1],
        (oldData: any) => {
          if (!oldData) return oldData;
          
          // Calculate total days for this mission in this month
          const totalDays = Object.values(selectedDays).reduce((sum, days) => sum + days, 0);

          // Update the mission's reported days in the cached data
          return oldData.map((missionData: any) => {
            if (missionData.mission.id === mission.id) {
              return {
                ...missionData,
                reported_days: totalDays
              };
            }
            return missionData;
          });
        }
      );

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
      <DialogContent className="max-w-3xl">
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
          disabled={(date) => {
            // Disable days not in current month
            if (date.getMonth() !== selectedMonth.getMonth()) return true;
            // Otherwise, just disable weekends
            return date.getDay() === 0 || date.getDay() === 6;
          }}
          components={{
            Day: ({ date, displayMonth, ...props }) => {
              const dateStr = date.toISOString().split('T')[0];
              const value = selectedDays[dateStr];
              const holiday = isHoliday(date);
              const otherMissionCRAs = getOtherMissionCRAs(date);
              
              return (
                <button 
                  type="button"
                  onClick={() => handleDayClick(date)}
                  disabled={
                    date.getMonth() !== selectedMonth.getMonth() ||
                    holiday.isFullDay || 
                    holiday.isHalfDay || 
                    (getTotalDaysForDate(date, otherMissionCRAs) >= 1 && !hasCurrentMissionDays(date))
                  }
                  title={otherMissionCRAs.length ? 
                    otherMissionCRAs.map(cra => `${cra.missions.label} (${cra.days_values[dateStr]}j)`).join('\n') 
                    : undefined}
                  className={cn(
                    "relative flex flex-col items-center justify-between",
                    "h-20 w-20 p-1",
                    "rounded-md",
                    date.getMonth() !== selectedMonth.getMonth() && "opacity-30 text-gray-400 cursor-not-allowed",
                    (holiday.isFullDay || holiday.isHalfDay) && "bg-blue-100 text-blue-600 cursor-not-allowed",
                    getTotalDaysForDate(date, otherMissionCRAs) >= 1 && !hasCurrentMissionDays(date) && "bg-gray-100 text-gray-600 cursor-not-allowed",
                    otherMissionCRAs.some(cra => cra.days_values[dateStr] === 0.5) && "bg-gray-100/50 text-gray-600",
                    !holiday.isFullDay && !holiday.isHalfDay && (getTotalDaysForDate(date, otherMissionCRAs) < 1 || hasCurrentMissionDays(date)) && 
                      "cursor-pointer hover:bg-accent group",
                    value === 0.5 && "bg-primary/50",
                    value === 1 && "bg-primary text-white"
                  )}
                >
                  <div className="relative w-full">
                    <time dateTime={dateStr} className={cn(
                      "font-normal group-hover:text-black",
                      value === 1 && "text-white"
                    )}>
                      {date.getDate()}
                    </time>
                    {(holiday.isFullDay || holiday.isHalfDay) && (
                      <Icons.holiday className="h-3 w-3 absolute top-0 right-0 text-blue-500" />
                    )}
                  </div>
                  {/* First show other missions */}
                  {otherMissionCRAs.length > 0 && (
                    <div className={cn(
                      "leading-tight font-medium w-full h-full flex flex-col justify-center gap-1 px-1",
                      value === 1 && "text-white",
                      "group-hover:text-black"
                    )}>
                      {otherMissionCRAs.map((cra, index) => (
                        <div key={index} className="flex flex-col w-full">
                          <span className="flex justify-center items-center gap-0.5 flex-shrink-0">
                            <span className={cn(
                              "text-[2px]",
                              value === 1 && "text-white",
                              "group-hover:text-black"
                            )}>•</span>
                            <span className={cn(
                              "font-medium whitespace-nowrap",
                              otherMissionCRAs.length > 1 ? "text-[8px]" : "text-[10px]",
                              value === 1 && "text-white",
                              "group-hover:text-black"
                            )}>
                              {cra.days_values[dateStr]}j
                            </span>
                          </span>
                          <div className="flex flex-col">
                            <span className={cn(
                              "block text-center",
                              otherMissionCRAs.length > 1 ? "text-[7px]" : "text-[9px]",
                              value === 1 && "text-white",
                              "group-hover:text-black"
                            )}>
                              {truncateText(cra.missions.label, 10)}
                            </span>
                          </div>
                        </div>
                      ))}
                      {value > 0 && (
                        <div className="flex flex-col w-full">
                          <span className="flex justify-center items-center gap-0.5 flex-shrink-0">
                            <span className="text-[2px]">•</span>
                            <span className="text-[8px] font-medium whitespace-nowrap">
                              {value}j
                            </span>
                          </span>
                          <div className="flex flex-col">
                            <span className="block text-[8px] text-center">
                              {truncateText(mission.label, 10)}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {/* Show current mission alone if no other missions */}
                  {value > 0 && otherMissionCRAs.length === 0 && (
                    <div className={cn(
                      "flex flex-col items-center justify-center h-full px-1",
                      value === 1 && "text-white",
                      "group-hover:text-black"
                    )}>
                      <span className={cn(
                        "text-xs font-medium",
                        value === 1 && "text-white",
                        "group-hover:text-black"
                      )}>
                        {value}j
                      </span>
                      <span className={cn(
                        "text-[9px] text-center",
                        value === 1 && "text-white",
                        "group-hover:text-black"
                      )}>
                        {truncateText(mission.label, 10)}
                      </span>
                    </div>
                  )}
                </button>
              );
            }
          }}
          ISOWeek
        />

        <Button 
          onClick={handleSave} 
          className="mt-4"
        >
          Enregistrer
        </Button>
      </DialogContent>
    </Dialog>
  );
} 