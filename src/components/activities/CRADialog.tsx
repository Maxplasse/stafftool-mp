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
import { AlertCircle, Gift, Sun, Flower, Award, Flag, PartyPopper, GlassWater, Salad, Snowflake } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface CRADialogProps {
  mission: {
    id: string;
    label: string;
  };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedMonth: Date;
  mission_consultant_id?: string;
}

// New interface to include mission_consultant_id
interface MissionConsultant {
  id: string;
  mission_id: string;
  consultant_id: string;
}

// Utility function to check for French national holidays
const isFrenchHoliday = (date: Date): { isHoliday: boolean; name: string } => {
  const year = date.getFullYear();
  const month = date.getMonth() + 1; // Month is 0-indexed in JS
  const day = date.getDate();
  
  // Format date for easy comparison
  const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  
  // Fixed French holidays
  const fixedHolidays: Record<string, string> = {
    [`${year}-01-01`]: "Jour de l'an",
    [`${year}-05-01`]: "Fête du Travail",
    [`${year}-05-08`]: "Victoire 1945",
    [`${year}-07-14`]: "Fête Nationale",
    [`${year}-08-15`]: "Assomption",
    [`${year}-11-01`]: "Toussaint",
    [`${year}-11-11`]: "Armistice 1918",
    [`${year}-12-25`]: "Noël",
  };
  
  // Check for fixed holidays
  if (fixedHolidays[dateStr]) {
    return { isHoliday: true, name: fixedHolidays[dateStr] };
  }
  
  // Easter-based holidays require calculating Easter date first
  // This is a simplified implementation of the Meeus/Jones/Butcher algorithm
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month_easter = Math.floor((h + l - 7 * m + 114) / 31);
  const day_easter = ((h + l - 7 * m + 114) % 31) + 1;
  
  // Create Easter date
  const easterDate = new Date(year, month_easter - 1, day_easter);
  
  // Easter Monday (day after Easter)
  const easterMonday = new Date(easterDate);
  easterMonday.setDate(easterDate.getDate() + 1);
  
  // Ascension Thursday (40 days after Easter)
  const ascensionThursday = new Date(easterDate);
  ascensionThursday.setDate(easterDate.getDate() + 39);
  
  // Pentecost Monday (50 days after Easter + 1)
  const pentecostMonday = new Date(easterDate);
  pentecostMonday.setDate(easterDate.getDate() + 50);
  
  // Format dates for comparison
  const easterMondayStr = `${easterMonday.getFullYear()}-${String(easterMonday.getMonth() + 1).padStart(2, '0')}-${String(easterMonday.getDate()).padStart(2, '0')}`;
  const ascensionThursdayStr = `${ascensionThursday.getFullYear()}-${String(ascensionThursday.getMonth() + 1).padStart(2, '0')}-${String(ascensionThursday.getDate()).padStart(2, '0')}`;
  const pentecostMondayStr = `${pentecostMonday.getFullYear()}-${String(pentecostMonday.getMonth() + 1).padStart(2, '0')}-${String(pentecostMonday.getDate()).padStart(2, '0')}`;
  
  // Check Easter-based holidays
  if (dateStr === easterMondayStr) {
    return { isHoliday: true, name: "Lundi de Pâques" };
  }
  if (dateStr === ascensionThursdayStr) {
    return { isHoliday: true, name: "Jeudi de l'Ascension" };
  }
  if (dateStr === pentecostMondayStr) {
    return { isHoliday: true, name: "Lundi de Pentecôte" };
  }
  
  return { isHoliday: false, name: "" };
};

// Helper function to get the appropriate holiday icon based on the holiday name
const getHolidayIcon = (holidayName: string) => {
  switch (holidayName) {
    case "Jour de l'an":
      return <PartyPopper className="h-3 w-3 text-red-500" />;
    case "Lundi de Pâques":
      return <Flower className="h-3 w-3 text-pink-500" />;
    case "Fête du Travail":
      return <Award className="h-3 w-3 text-red-500" />;
    case "Victoire 1945":
      return <Flag className="h-3 w-3 text-blue-500" />;
    case "Jeudi de l'Ascension":
      return <GlassWater className="h-3 w-3 text-cyan-500" />;
    case "Lundi de Pentecôte":
      return <Salad className="h-3 w-3 text-green-500" />;
    case "Fête Nationale":
      return <Flag className="h-3 w-3 text-blue-500" />;
    case "Assomption":
      return <Sun className="h-3 w-3 text-amber-500" />;
    case "Toussaint":
      return <Award className="h-3 w-3 text-orange-500" />;
    case "Armistice 1918":
      return <Flag className="h-3 w-3 text-blue-500" />;
    case "Noël":
      return <Gift className="h-3 w-3 text-red-500" />;
    default:
      return <Snowflake className="h-3 w-3 text-red-500" />;
  }
};

// New component for viewing locked CRAs
export function CRAViewDialog({ mission, open, onOpenChange, selectedMonth, mission_consultant_id }: CRADialogProps) {
  // Use the passed mission_consultant_id directly
  const missionConsultantId = mission_consultant_id;

  const { data: craData, isLoading } = useQuery({
    queryKey: ['cra', mission.id, `${selectedMonth.getFullYear()}-${String(selectedMonth.getMonth() + 1).padStart(2, '0')}`, missionConsultantId],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return null;

      const year = selectedMonth.getFullYear();
      const month = selectedMonth.getMonth() + 1;
      
      // Calculate next month and handle year rollover
      const nextMonth = month === 12 ? 1 : month + 1;
      const nextYear = month === 12 ? year + 1 : year;
      
      // Modified query to include mission_consultant_id condition
      const query = supabase
        .from('cra')
        .select('days_values, date, status, id')
        .eq('mission_id', mission.id)
        .eq('user_id', session.user.id)
        .gte('date', `${year}-${String(month).padStart(2, '0')}-01`)
        .lt('date', `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`);
      
      // Only add mission_consultant_id filter if we have it
      if (missionConsultantId) {
        query.eq('mission_consultant_id', missionConsultantId);
      }
      
      const { data, error } = await query.maybeSingle();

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

  // Don't render until data is loaded
  if (!open) return null;
  if (isLoading) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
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

export function CRADialog({ mission, open, onOpenChange, selectedMonth, mission_consultant_id }: CRADialogProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [selectedDays, setSelectedDays] = useState<{ [key: string]: number }>({});
  const [missionConsultant, setMissionConsultant] = useState<MissionConsultant | null>(null);
  const { data: absences } = useAbsences(
    selectedMonth.getFullYear(),
    selectedMonth.getMonth() + 1,
    undefined,
    ["approved", "pending"] // Include both approved and pending absences
  );

  // Log the input mission_consultant_id for debugging
  useEffect(() => {
    console.log('CRADialog initialized with mission_consultant_id:', mission_consultant_id);
  }, [mission_consultant_id]);

  // If mission_consultant_id is provided, use it directly
  useEffect(() => {
    if (mission_consultant_id) {
      console.log('Using provided mission_consultant_id:', mission_consultant_id);
      setMissionConsultant({ 
        id: mission_consultant_id, 
        mission_id: mission.id, 
        consultant_id: '' // We don't need the consultant ID here
      });
    }
  }, [mission_consultant_id, mission.id]);

  // Only fetch mission_consultant if ID was not provided
  const { data: missionConsultantData, isLoading: isMissionConsultantLoading } = useQuery({
    queryKey: ['mission-consultant', mission.id, mission_consultant_id],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return null;

      console.log('Fetching mission_consultant with params:', {
        mission_id: mission.id,
        consultant_id: session.user.id,
        provided_mission_consultant_id: mission_consultant_id
      });

      // If mission_consultant_id is already provided, just return it structured
      if (mission_consultant_id) {
        return {
          id: mission_consultant_id,
          mission_id: mission.id,
          consultant_id: session.user.id
        };
      }

      // Otherwise fetch from database
      const { data, error } = await supabase
        .from('mission_consultants')
        .select('id, mission_id, consultant_id')
        .eq('mission_id', mission.id)
        .eq('consultant_id', session.user.id)
        .maybeSingle();

      if (error) {
        console.error('Error fetching mission_consultant:', error);
        return null;
      }

      console.log('Mission Consultant Query Result:', { data, error });
      return data;
    },
    enabled: open
  });

  // Update missionConsultant state when data is loaded
  useEffect(() => {
    if (missionConsultantData && (!missionConsultant || missionConsultant.id !== missionConsultantData.id)) {
      console.log('Setting missionConsultant from fetched data:', missionConsultantData);
      setMissionConsultant(missionConsultantData);
    }
  }, [missionConsultantData, missionConsultant]);

  const monthStr = `${selectedMonth.getFullYear()}-${String(selectedMonth.getMonth() + 1).padStart(2, '0')}`;

  // Add a query to check if CRAs for this month are already submitted or validated
  const { data: monthStatus, isLoading: isMonthStatusLoading } = useQuery({
    queryKey: ['cra-status', monthStr],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return null;

      const year = selectedMonth.getFullYear();
      const month = selectedMonth.getMonth() + 1;
      
      // Calculate next month and handle year rollover
      const nextMonth = month === 12 ? 1 : month + 1;
      const nextYear = month === 12 ? year + 1 : year;
      
      // Get all CRAs for this month
      const { data, error } = await supabase
        .from('cra')
        .select('status')
        .eq('user_id', session.user.id)
        .gte('date', `${year}-${String(month).padStart(2, '0')}-01`)
        .lt('date', `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`);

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

  // Use React Query for CRA data - use the mission_consultant.id
  const { data: craData, isLoading: isCraDataLoading } = useQuery({
    queryKey: ['cra', mission.id, monthStr, missionConsultant?.id],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return null;

      const year = selectedMonth.getFullYear();
      const month = selectedMonth.getMonth() + 1;
      
      // Calculate next month and handle year rollover
      const nextMonth = month === 12 ? 1 : month + 1;
      const nextYear = month === 12 ? year + 1 : year;
      
      console.log('Fetching CRA with params:', {
        mission_id: mission.id,
        user_id: session.user.id,
        mission_consultant_id: missionConsultant?.id,
        year,
        month
      });

      // Create base query
      const query = supabase
        .from('cra')
        .select('days_values, date, status, id')
        .eq('mission_id', mission.id)
        .eq('user_id', session.user.id)
        .gte('date', `${year}-${String(month).padStart(2, '0')}-01`)
        .lt('date', `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`);
      
      // Add mission_consultant_id filter if available
      if (missionConsultant?.id) {
        query.eq('mission_consultant_id', missionConsultant.id);
      }

      const { data, error } = await query.maybeSingle();

      console.log('CRA Query Result:', { data, error });

      return data;
    },
    enabled: open && !!missionConsultant?.id
  });

  // Add a query for other missions' CRAs
  const { data: otherCRAs, isLoading: isOtherCRAsLoading } = useQuery({
    queryKey: ['all-cras', monthStr],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return null;

      const year = selectedMonth.getFullYear();
      const month = selectedMonth.getMonth() + 1;

      // Calculate next month and handle year rollover
      const nextMonth = month === 12 ? 1 : month + 1;
      const nextYear = month === 12 ? year + 1 : year;

      // First get CRAs using date range
      const { data: cras } = await supabase
        .from('cra')
        .select('days_values, mission_id, mission_consultant_id')
        .eq('user_id', session.user.id)
        .gte('date', `${year}-${String(month).padStart(2, '0')}-01`)
        .lt('date', `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`);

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

  // All the other functions and handlers
  const isHoliday = (date: Date) => {
    if (!absences) return { isFullDay: false, isHalfDay: false, isPending: false };
    
    // Format the date to YYYY-MM-DD for consistent comparisons
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;
    
    // For debugging the first time we check this date
    if (date.getDate() === 1) {
      console.log(`Checking holidays for ${dateStr}, found ${absences.length} absences:`, 
        absences.map(a => ({
          start: a.start_date,
          end: a.end_date,
          type: a.type,
          status: a.status,
          dates_with_values_type: typeof a.dates_with_values,
          is_array: Array.isArray(a.dates_with_values)
        }))
      );
    }
    
    // Find any absences that include this date
    for (const absence of absences) {
      // Check the dates_with_values for specific date entries
      if (absence.dates_with_values) {
        try {
          // Handle the case where dates_with_values is an object (key-value pairs)
          if (typeof absence.dates_with_values === 'object' && !Array.isArray(absence.dates_with_values)) {
            const dayValue = absence.dates_with_values[dateStr];
            if (dayValue === 1) {
              if (date.getDate() === 1) console.log(`Found full-day holiday for ${dateStr} in object format, status: ${absence.status}`);
              return { 
                isFullDay: true, 
                isHalfDay: false, 
                isPending: absence.status === 'pending' 
              };
            } else if (dayValue === 0.5) {
              if (date.getDate() === 1) console.log(`Found half-day holiday for ${dateStr} in object format, status: ${absence.status}`);
              return { 
                isFullDay: false, 
                isHalfDay: true, 
                isPending: absence.status === 'pending' 
              };
            }
          } 
          // Handle the case where dates_with_values is an array of objects with date and days properties
          else if (Array.isArray(absence.dates_with_values)) {
            const matchingDay = absence.dates_with_values.find((dv: any) => 
              (dv.date && dv.date.split('T')[0] === dateStr) || 
              (typeof dv === 'object' && dv.date === dateStr)
            );
            
            if (matchingDay) {
              const dayValue = matchingDay.days || 0;
              if (dayValue === 1) {
                if (date.getDate() === 1) console.log(`Found full-day holiday for ${dateStr} in array format, status: ${absence.status}`);
                return { 
                  isFullDay: true, 
                  isHalfDay: false, 
                  isPending: absence.status === 'pending' 
                };
              } else if (dayValue === 0.5) {
                if (date.getDate() === 1) console.log(`Found half-day holiday for ${dateStr} in array format, status: ${absence.status}`);
                return { 
                  isFullDay: false, 
                  isHalfDay: true, 
                  isPending: absence.status === 'pending' 
                };
              }
            }
          }
        } catch (error) {
          console.error('Error processing dates_with_values for date', dateStr, error, absence.dates_with_values);
        }
      }
      
      // REMOVED: The fallback check for date range between start_date and end_date
      // We now only consider specific days in the dates_with_values array
    }
    
    return { isFullDay: false, isHalfDay: false, isPending: false };
  };

  const handleDayClick = (date: Date) => {
    // Skip days that don't belong to the current month
    if (date.getMonth() !== selectedMonth.getMonth()) return;
    
    // Skip weekends (Saturday is 6, Sunday is 0)
    if (date.getDay() === 0 || date.getDay() === 6) return;
    
    // Skip French holidays
    if (isFrenchHoliday(date).isHoliday) return;

    // Construct consistent date string in YYYY-MM-DD format
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;
    
    console.log(`Clicked on day: ${dateStr}`);
    
    const otherMissionCRAs = getOtherMissionCRAs(date);
    const holiday = isHoliday(date);
    const currentValue = selectedDays[dateStr] || 0;
    
    console.log(`Current value: ${currentValue}, has ${otherMissionCRAs.length} other mission CRAs, holiday:`, holiday);
    
    // If it's a full holiday, do nothing
    if (holiday.isFullDay) {
      console.log(`Skipping click on full holiday: ${dateStr}`);
      return;
    }

    // Check the total days already reported for this date across all missions/duplicates
    const totalReportedDays = otherMissionCRAs.reduce((sum, cra) => 
      sum + (cra.days_values[dateStr] || 0), 0
    );
    
    console.log(`Total reported days from other missions: ${totalReportedDays}`);

    // For half-day holidays, limit to 0.5 day max
    if (holiday.isHalfDay) {
      console.log(`Half-day holiday for ${dateStr}, toggling between 0 and 0.5`);
      if (totalReportedDays >= 0.5) {
        console.log(`Already have 0.5 days from other missions for half-day holiday on ${dateStr}`);
        return;
      }
      
      setSelectedDays(prev => ({
        ...prev,
        [dateStr]: currentValue === 0.5 ? 0 : 0.5
      }));
      return;
    }

    // If we have 1 full day from other missions, do nothing
    if (totalReportedDays >= 1) {
      console.log(`Already have 1 full day from other missions for ${dateStr}`);
      return;
    }

    // If we have 1 full day for current mission, allow toggling only this mission
    if (currentValue === 1) {
      console.log(`Setting ${dateStr} from 1 to 0`);
      setSelectedDays(prev => ({
        ...prev,
        [dateStr]: 0
      }));
      return;
    }

    // If other mission has 0.5 days, toggle between 0 and 0.5
    if (totalReportedDays === 0.5) {
      console.log(`Other mission has 0.5 days for ${dateStr}, toggling between 0 and 0.5`);
      setSelectedDays(prev => ({
        ...prev,
        [dateStr]: prev[dateStr] === 0.5 ? 0 : 0.5
      }));
      return;
    }

    // Normal progression for days with no other missions: 0 -> 0.5 -> 1 -> 0
    console.log(`Normal progression for ${dateStr}: ${currentValue} -> ${currentValue === 0 ? 0.5 : currentValue === 0.5 ? 1 : 0}`);
    setSelectedDays(prev => {
      if (currentValue === 0) return { ...prev, [dateStr]: 0.5 };
      if (currentValue === 0.5) return { ...prev, [dateStr]: 1 };
      return { ...prev, [dateStr]: 0 };
    });
  };

  // Helper to check if day has other CRAs
  const getOtherMissionCRAs = (date: Date) => {
    // Construct consistent date string
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;
    
    // Include tous les CRAs sauf celui du mission_consultant courant
    return otherCRAs?.filter(cra => {
      // Only include entries with days_values for this date
      if (!cra.days_values?.[dateStr]) return false;
      
      // Si ce n'est pas le mission_consultant_id actuel, l'inclure
      return cra.mission_consultant_id !== missionConsultant?.id;
    }) || [];
  };

  // Helper to get total days for a date across all missions
  const getTotalDaysForDate = (date: Date, otherMissionCRAs: any[]) => {
    // Construct consistent date string
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;
    
    const currentMissionDays = selectedDays[dateStr] || 0;
    const otherMissionsDays = otherMissionCRAs.reduce((sum, cra) => 
      sum + (cra.days_values[dateStr] || 0), 0
    );
    return currentMissionDays + otherMissionsDays;
  };

  // Helper to check if current mission has days on this date
  const hasCurrentMissionDays = (date: Date) => {
    // Construct consistent date string
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;
    
    return (selectedDays[dateStr] || 0) > 0;
  };

  // Helper for text handling
  const truncateText = (text: string, limit: number) => {
    if (text.length <= limit) return text;
    return text.slice(0, limit) + '...';
  };

  // Helper function to safely insert a CRA with fallback to update
  const safeInsertCRA = async (cra: any) => {
    try {
      // First check if a record already exists
      const { data: existing, error: findError } = await supabase
        .from('cra')
        .select('id')
        .eq('user_id', cra.user_id)
        .eq('mission_id', cra.mission_id)
        .eq('date', cra.date)
        .maybeSingle();
      
      if (findError) {
        console.error('Error checking for existing record:', findError);
      }
      
      // If record exists, update it
      if (existing) {
        console.log('Found existing record, updating directly:', existing.id);
        const { error: updateError } = await supabase
          .from('cra')
          .update(cra)
          .eq('id', existing.id);
        
        if (updateError) {
          console.error('Error updating existing record:', updateError);
          throw updateError;
        }
        
        return { success: true, updated: true };
      }
      
      // Otherwise try to insert
      console.log('No existing record found, attempting insert');
      const { error: insertError } = await supabase
        .from('cra')
        .insert(cra);
    
      // If there's no error, we're done
      if (!insertError) return { success: true };
    
      // If we still get a uniqueness constraint error (rare race condition)
      if (insertError.code === '23505') {
        console.log('Detected constraint violation. Falling back to update.');
        
        // Find the existing record by the conflicting key fields
        const { data: conflicting, error: secondFindError } = await supabase
          .from('cra')
          .select('id')
          .eq('user_id', cra.user_id)
          .eq('mission_id', cra.mission_id)
          .eq('date', cra.date)
          .maybeSingle();
    
        if (secondFindError) throw secondFindError;
        if (!conflicting) throw new Error('Could not find conflicting record despite constraint error');
    
        // Update the existing record
        const { error: updateError } = await supabase
          .from('cra')
          .update({
            mission_consultant_id: cra.mission_consultant_id,
            days_count: cra.days_count,
            days_list: cra.days_list,
            days_values: cra.days_values,
            status: cra.status,
            revenue: cra.revenue,
            cost: cra.cost
          })
          .eq('id', conflicting.id);
    
        if (updateError) throw updateError;
        return { success: true, updated: true, wasConflict: true };
      }
    
      // For any other error, throw it
      throw insertError;
    } catch (error) {
      console.error('Error in safeInsertCRA:', error);
      throw error;
    }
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

      // Check if we have a mission_consultant_id
      if (!missionConsultant?.id) {
        console.error('No mission_consultant_id found for this mission and user', {
          provided_mission_consultant_id: mission_consultant_id,
          missionConsultant,
          missionConsultantData,
          mission
        });
        toast({
          title: "Erreur",
          description: "Pas de lien consultant-mission trouvé. Veuillez contacter un administrateur.",
          variant: "destructive",
        });
        return;
      }

      console.log('Saving CRA with mission_consultant_id:', missionConsultant.id);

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
        const firstDayOfMonth = `${year}-${String(month).padStart(2, '0')}-01`;
        
        const cra = {
          mission_id: mission.id,
          user_id: session.user.id,
          mission_consultant_id: missionConsultant.id, // Use the specific mission_consultant.id
          date: firstDayOfMonth,
          days_count: totalDays,
          days_list: dates,
          days_values: daysValues,
          status: 'en_cours',
          revenue: 0,
          cost: 0
        };

        return cra;
      });

      // Try to insert/update directly
      for (const cra of cras) {
        // ÉTAPE 1: Vérifier s'il existe déjà un CRA avec le même mission_consultant_id
        const { data: exactMatch, error: exactMatchError } = await supabase
          .from('cra')
          .select('id, status')
          .eq('mission_consultant_id', cra.mission_consultant_id)
          .eq('user_id', cra.user_id)
          .eq('date', cra.date)
          .maybeSingle();

        if (exactMatchError) {
          console.error('Error checking for exact match:', exactMatchError);
        }

        if (exactMatch) {
          // Si nous avons une correspondance exacte, mettre à jour
          console.log('Updating exact match CRA:', exactMatch.id);
          const { error: updateError } = await supabase
            .from('cra')
            .update(cra)
            .eq('id', exactMatch.id);

          if (updateError) {
            console.error('Error updating exact match:', updateError);
            throw updateError;
          }
          continue; // Passer à l'itération suivante
        }

        // ÉTAPE 2: Vérifier s'il existe des CRAs conflictuels (même mission/user/date)
        const { data: conflictingCRAs } = await supabase
          .from('cra')
          .select('id, mission_consultant_id')
          .eq('mission_id', cra.mission_id)
          .eq('user_id', cra.user_id)
          .eq('date', cra.date)
          .eq('mission_consultant_id', cra.mission_consultant_id);

        if (conflictingCRAs && conflictingCRAs.length > 0) {
          console.log('Found conflicting CRAs:', conflictingCRAs);
          
          // Si les CRAs existants ont tous le même mission_consultant_id que celui qu'on essaie d'insérer
          if (conflictingCRAs.every(c => c.mission_consultant_id === cra.mission_consultant_id)) {
            // Mettre à jour le premier
            console.log('Updating first CRA with same mission_consultant_id:', conflictingCRAs[0].id);
            const { error: updateError } = await supabase
              .from('cra')
              .update(cra)
              .eq('id', conflictingCRAs[0].id);
              
            if (updateError) {
              console.error('Error updating first CRA:', updateError);
              throw updateError;
            }
          } else {
            // Sinon, supprimer tous les CRAs existants pour cette mission/utilisateur/date
            const craIds = conflictingCRAs.map(c => c.id);
            console.log('Deleting conflicting CRAs with IDs:', craIds);
            
            // Suppression un par un pour plus de sécurité
            for (const id of craIds) {
              const { error: deleteError } = await supabase
                .from('cra')
                .delete()
                .eq('id', id);
                
              if (deleteError) {
                console.error(`Error deleting conflicting CRA ${id}:`, deleteError);
                throw deleteError;
              }
            }
            
            // Attendre un peu pour s'assurer que les suppressions sont terminées
            await new Promise(resolve => setTimeout(resolve, 500));
            
            // Puis insérer le nouveau CRA
            console.log('Inserting new CRA after conflict resolution');
            try {
              await safeInsertCRA(cra);
            } catch (error) {
              console.error('Error inserting CRA after conflict resolution:', error);
              throw error;
            }
          }
          
          continue; // Passer à l'itération suivante
        }
        
        // ÉTAPE 3: Insérer directement si aucun conflit n'a été trouvé
        console.log('Inserting new CRA for mission_consultant_id:', cra.mission_consultant_id);
        try {
          await safeInsertCRA(cra);
        } catch (error) {
          console.error('Error inserting CRA:', error);
          throw error;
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
            // Use mission_consultant_id (the id field in missionData) instead of mission.id for filtering
            if (missionData.id === missionConsultant?.id) {
              return {
                ...missionData,
                reported_days: totalDays
              };
            }
            return missionData;
          });
        }
      );
      
      // Also explicitly invalidate the relevant queries to ensure fresh data
      console.log('Invalidating CRA queries to ensure fresh data');
      queryClient.invalidateQueries({
        queryKey: ['cra', mission.id, monthStr, missionConsultant?.id]
      });
      queryClient.invalidateQueries({
        queryKey: ['all-cras', monthStr]
      });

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

  // Determine if month is locked (submitted or validated) at the MONTH level, not just this mission
  const isMonthLocked = monthStatus === 'valide' || monthStatus === 'soumis' || craData?.status === 'soumis' || craData?.status === 'valide';
  
  // Check if we're still loading status data
  const isLoading = isMonthStatusLoading || isCraDataLoading || (isMonthLocked ? false : isOtherCRAsLoading);

  // Don't render anything until loading is complete to prevent flashing
  if (!open) return null;
  if (isLoading) return null;

  // Use conditional rendering that doesn't break the Rules of Hooks
  return isMonthLocked ? (
    <CRAViewDialog 
      mission={mission} 
      open={open} 
      onOpenChange={onOpenChange} 
      selectedMonth={selectedMonth}
      mission_consultant_id={missionConsultant?.id}
    />
  ) : (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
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
              // Construct consistent date string
              const year = date.getFullYear();
              const month = String(date.getMonth() + 1).padStart(2, '0');
              const day = String(date.getDate()).padStart(2, '0');
              const dateStr = `${year}-${month}-${day}`;
              
              return selectedDays[dateStr] === 0.5;
            },
            fullDay: (date) => {
              // Construct consistent date string
              const year = date.getFullYear();
              const month = String(date.getMonth() + 1).padStart(2, '0');
              const day = String(date.getDate()).padStart(2, '0');
              const dateStr = `${year}-${month}-${day}`;
              
              return selectedDays[dateStr] === 1;
            },
            weekend: (date) => {
              // Identify weekends (Saturday is 6, Sunday is 0)
              return date.getDay() === 0 || date.getDay() === 6;
            },
            frenchHoliday: (date) => {
              // Identify French holidays
              return isFrenchHoliday(date).isHoliday;
            }
          }}
          modifiersClassNames={{
            halfDay: "bg-primary/50",
            fullDay: "bg-primary",
            weekend: "opacity-30 text-gray-400 cursor-not-allowed",
            frenchHoliday: "bg-red-50 text-red-700 cursor-not-allowed"
          }}
          className="rounded-md border [&_.rdp-row]:mt-4 [&_.rdp-tbody]:gap-1"
          disabled={(date) => {
            // Disable days not in current month
            if (date.getMonth() !== selectedMonth.getMonth()) return true;
            // Disable weekends (Saturday is 6, Sunday is 0)
            if (date.getDay() === 0 || date.getDay() === 6) return true;
            // Disable French holidays
            if (isFrenchHoliday(date).isHoliday) return true;
            return false;
          }}
          components={{
            Day: ({ date, displayMonth, ...props }) => {
              // Construct date string in YYYY-MM-DD format to match database records
              const year = date.getFullYear();
              const month = String(date.getMonth() + 1).padStart(2, '0');
              const day = String(date.getDate()).padStart(2, '0');
              const dateStr = `${year}-${month}-${day}`;
              
              // Directly use the consistent dateStr to look up in selectedDays
              const value = selectedDays[dateStr];
              const holiday = isHoliday(date);
              const frenchHoliday = isFrenchHoliday(date);
              const otherMissionCRAs = getOtherMissionCRAs(date);
              const isWeekend = date.getDay() === 0 || date.getDay() === 6;
              const isOutsideCurrentMonth = date.getMonth() !== selectedMonth.getMonth();
              // Combined check for days that should appear faded
              const isFadedDay = isOutsideCurrentMonth || isWeekend;
              
              console.log(`Rendering day ${dateStr}, value:`, value, 'selectedDays has entry:', dateStr in selectedDays);
              
              // Handle French holidays with a special display
              if (frenchHoliday.isHoliday && !isOutsideCurrentMonth) {
                return (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button 
                          type="button"
                          disabled={true}
                          className={cn(
                            "relative flex flex-col items-center justify-between",
                            "h-16 w-20 p-1",
                            "rounded-md",
                            "bg-red-50 border border-red-100 text-red-700 cursor-not-allowed"
                          )}
                        >
                          <div className="relative w-full">
                            <time dateTime={dateStr} className="font-normal">
                              {date.getDate()}
                            </time>
                            <div className="absolute top-0 right-0">
                              {getHolidayIcon(frenchHoliday.name)}
                            </div>
                          </div>
                          <div className="flex flex-col items-center justify-center h-full">
                            <span className="text-[8px] font-medium text-center">
                              {frenchHoliday.name}
                            </span>
                          </div>
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Jour férié : {frenchHoliday.name}</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                );
              }
              
              return (
                (holiday.isFullDay || holiday.isHalfDay) && holiday.isPending ? (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button 
                          type="button"
                          onClick={() => handleDayClick(date)}
                          disabled={
                            isOutsideCurrentMonth ||
                            isWeekend ||
                            holiday.isFullDay || 
                            (getTotalDaysForDate(date, otherMissionCRAs) >= 1 && !hasCurrentMissionDays(date)) ||
                            // For half day absences, disable only if other missions already have 0.5 days
                            (holiday.isHalfDay && getTotalDaysForDate(date, otherMissionCRAs) >= 0.5 && !hasCurrentMissionDays(date))
                          }
                          title={otherMissionCRAs.length ? 
                            otherMissionCRAs.map(cra => {
                              // If this is the same mission as current but different mission_consultant
                              const isSameMissionDifferentConsultant = cra.mission_id === mission.id;
                              const missionLabel = cra.missions?.label || 'Mission';
                              const daysValue = cra.days_values[dateStr];
                              
                              // Try to get the consultant's name for better clarity
                              let consultantInfo = '';
                              if (isSameMissionDifferentConsultant && cra.mission_consultant_id) {
                                consultantInfo = ` (consultant ${cra.mission_consultant_id})`;
                              }
                              
                              return `${missionLabel}${consultantInfo} (${daysValue}j)`;
                            }).join('\n') 
                            : undefined}
                          className={cn(
                            "relative flex flex-col items-center justify-between",
                            "h-16 w-20 p-1",
                            "rounded-md",
                            isFadedDay && "opacity-30 text-gray-400 cursor-not-allowed",
                            // Different styles for approved vs pending absences
                            holiday.isFullDay && !holiday.isPending && "bg-blue-100 text-blue-600 cursor-not-allowed",
                            holiday.isFullDay && holiday.isPending && "bg-blue-50 text-blue-500 cursor-not-allowed border border-dashed border-blue-300",
                            // Half day absences get a striped or gradient background to show they're partially available
                            holiday.isHalfDay && !holiday.isPending && "bg-gradient-to-r from-blue-100 to-transparent text-blue-600",
                            holiday.isHalfDay && holiday.isPending && "bg-gradient-to-r from-blue-50 to-transparent text-blue-500 border-l border-dashed border-blue-300",
                            getTotalDaysForDate(date, otherMissionCRAs) >= 1 && !hasCurrentMissionDays(date) && "bg-gray-100 text-gray-600 cursor-not-allowed",
                            otherMissionCRAs.some(cra => cra.days_values[dateStr] === 0.5) && "bg-gray-100/50 text-gray-600",
                            !holiday.isFullDay && (holiday.isHalfDay ? getTotalDaysForDate(date, otherMissionCRAs) < 0.5 || hasCurrentMissionDays(date) : (getTotalDaysForDate(date, otherMissionCRAs) < 1 || hasCurrentMissionDays(date))) && 
                              "cursor-pointer hover:bg-accent group",
                            // Special style for half-day absence + half-day work
                            holiday.isHalfDay && value === 0.5 && "bg-gradient-to-r from-blue-100 to-primary/50",
                            !holiday.isHalfDay && value === 0.5 && "bg-primary/50",
                            !holiday.isHalfDay && value === 1 && "bg-primary text-white"
                          )}
                        >
                          <div className="relative w-full">
                            <time dateTime={dateStr} className={cn(
                              "font-normal",
                              isFadedDay && "text-gray-400",
                              !isFadedDay && value === 1 && "text-white",
                              !isFadedDay && "group-hover:text-black"
                            )}>
                              {date.getDate()}
                            </time>
                            {frenchHoliday.isHoliday ? (
                              <div className="absolute top-0 right-0">
                                {getHolidayIcon(frenchHoliday.name)}
                              </div>
                            ) : (holiday.isFullDay || holiday.isHalfDay) && (
                              <div className="absolute top-0 right-0">
                                <Icons.holiday className="h-3 w-3 text-blue-500" />
                              </div>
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
                                      otherMissionCRAs.length > 1 ? "text-[6px]" : "text-[8px]",
                                      value === 1 && "text-white",
                                      "group-hover:text-black"
                                    )}>
                                      {cra.days_values[dateStr]}j
                                    </span>
                                  </span>
                                  <div className="flex flex-col">
                                    <span className={cn(
                                      "block text-center",
                                      otherMissionCRAs.length > 1 ? "text-[6px]" : "text-[7px]",
                                      value === 1 && "text-white",
                                      "group-hover:text-black"
                                    )}>
                                      {truncateText(cra.missions?.label || 'Mission', 10)}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                          
                          {/* Show current mission alone if no other missions */}
                          {value > 0 && otherMissionCRAs.length === 0 && (
                            <div className={cn(
                              "flex flex-col items-center justify-center h-full px-1",
                              value === 1 && "text-white",
                              "group-hover:text-black"
                            )}>
                              <span className="text-[9px] font-medium">{value}j</span>
                            </div>
                          )}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent className="w-64">
                        <div className="space-y-2">
                          {holiday.isHalfDay ? (
                            <>
                              <p className="font-semibold">Absence partielle (demi-journée)</p>
                              <p className="text-sm">
                                {holiday.isPending ? 
                                  "Cette demi-journée d'absence est en cours de validation. Vous pouvez encore déclarer une demi-journée de travail." : 
                                  "Cette demi-journée d'absence est approuvée. Vous pouvez encore déclarer une demi-journée de travail."}
                              </p>
                            </>
                          ) : (
                            <>
                              <p className="font-semibold">Absence en attente de validation</p>
                              <p className="text-sm">Cette absence est en cours de validation par un administrateur. Elle est prise en compte pour empêcher les déclarations de jours de travail.</p>
                            </>
                          )}
                          
                          <div className="flex items-center space-x-2 text-sm">
                            <div className="w-3 h-3 border border-dashed border-blue-300 bg-blue-50 rounded"></div>
                            <span>Absence en attente</span>
                          </div>
                          <div className="flex items-center space-x-2 text-sm">
                            <div className="w-3 h-3 bg-blue-100 rounded"></div>
                            <span>Absence approuvée</span>
                          </div>
                          
                          {holiday.isHalfDay && (
                            <div className="mt-2 text-sm border-t pt-2 border-gray-200">
                              <div className="font-medium">Comment déclarer sur ce jour:</div>
                              <div className="mt-1">
                                Cliquez sur ce jour pour alterner entre 0 jour et 0,5 jour de travail.
                              </div>
                            </div>
                          )}
                        </div>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                ) : (
                  holiday.isHalfDay ? (
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button 
                            type="button"
                            onClick={() => handleDayClick(date)}
                            disabled={
                              isOutsideCurrentMonth ||
                              holiday.isFullDay || 
                              (getTotalDaysForDate(date, otherMissionCRAs) >= 1 && !hasCurrentMissionDays(date)) ||
                              (holiday.isHalfDay && getTotalDaysForDate(date, otherMissionCRAs) >= 0.5 && !hasCurrentMissionDays(date))
                            }
                            title={otherMissionCRAs.length ? 
                              otherMissionCRAs.map(cra => {
                                const isSameMissionDifferentConsultant = cra.mission_id === mission.id;
                                const missionLabel = cra.missions?.label || 'Mission';
                                const daysValue = cra.days_values[dateStr];
                                
                                let consultantInfo = '';
                                if (isSameMissionDifferentConsultant && cra.mission_consultant_id) {
                                  consultantInfo = ` (consultant ${cra.mission_consultant_id})`;
                                }
                                
                                return `${missionLabel}${consultantInfo} (${daysValue}j)`;
                              }).join('\n') 
                              : undefined}
                            className={cn(
                              "relative flex flex-col items-center justify-between",
                              "h-16 w-20 p-1",
                              "rounded-md",
                              isFadedDay && "opacity-30 text-gray-400 cursor-not-allowed",
                              holiday.isFullDay && !holiday.isPending && "bg-blue-100 text-blue-600 cursor-not-allowed",
                              holiday.isFullDay && holiday.isPending && "bg-blue-50 text-blue-500 cursor-not-allowed border border-dashed border-blue-300",
                              holiday.isHalfDay && !holiday.isPending && "bg-gradient-to-r from-blue-100 to-transparent text-blue-600",
                              holiday.isHalfDay && holiday.isPending && "bg-gradient-to-r from-blue-50 to-transparent text-blue-500 border-l border-dashed border-blue-300",
                              getTotalDaysForDate(date, otherMissionCRAs) >= 1 && !hasCurrentMissionDays(date) && "bg-gray-100 text-gray-600 cursor-not-allowed",
                              otherMissionCRAs.some(cra => cra.days_values[dateStr] === 0.5) && "bg-gray-100/50 text-gray-600",
                              !holiday.isFullDay && (holiday.isHalfDay ? getTotalDaysForDate(date, otherMissionCRAs) < 0.5 || hasCurrentMissionDays(date) : (getTotalDaysForDate(date, otherMissionCRAs) < 1 || hasCurrentMissionDays(date))) && 
                                "cursor-pointer hover:bg-accent group",
                              holiday.isHalfDay && value === 0.5 && "bg-gradient-to-r from-blue-100 to-primary/50",
                              !holiday.isHalfDay && value === 0.5 && "bg-primary/50",
                              !holiday.isHalfDay && value === 1 && "bg-primary text-white"
                            )}
                          >
                            <div className="relative w-full">
                              <time dateTime={dateStr} className={cn(
                                "font-normal",
                                isFadedDay && "text-gray-400",
                                !isFadedDay && value === 1 && "text-white",
                                !isFadedDay && "group-hover:text-black"
                              )}>
                                {date.getDate()}
                              </time>
                              {frenchHoliday.isHoliday ? (
                                <div className="absolute top-0 right-0">
                                  {getHolidayIcon(frenchHoliday.name)}
                                </div>
                              ) : (holiday.isFullDay || holiday.isHalfDay) && (
                                <div className="absolute top-0 right-0">
                                  <Icons.holiday className="h-3 w-3 text-blue-500" />
                                </div>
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
                                        otherMissionCRAs.length > 1 ? "text-[6px]" : "text-[8px]",
                                        value === 1 && "text-white",
                                        "group-hover:text-black"
                                      )}>
                                        {cra.days_values[dateStr]}j
                                      </span>
                                    </span>
                                    <div className="flex flex-col">
                                      <span className={cn(
                                        "block text-center",
                                        otherMissionCRAs.length > 1 ? "text-[6px]" : "text-[7px]",
                                        value === 1 && "text-white",
                                        "group-hover:text-black"
                                      )}>
                                        {truncateText(cra.missions?.label || 'Mission', 10)}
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
                                      <span className={cn(
                                        "block text-center text-[7px]",
                                        value === 1 && "text-white",
                                        "group-hover:text-black"
                                      )}>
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
                                <span className="text-[9px] font-medium">{value}j</span>
                              </div>
                            )}
                          </button>
                        </TooltipTrigger>
                        <TooltipContent className="w-64">
                          <div className="space-y-2">
                            <p className="font-semibold">Absence partielle (demi-journée)</p>
                            <p className="text-sm">
                              Cette demi-journée d'absence est approuvée. Vous pouvez encore déclarer une demi-journée de travail.
                            </p>
                            
                            <div className="flex items-center space-x-2 text-sm">
                              <div className="w-3 h-3 bg-blue-100 rounded"></div>
                              <span>Absence approuvée</span>
                            </div>
                            
                            <div className="mt-2 text-sm border-t pt-2 border-gray-200">
                              <div className="font-medium">Comment déclarer sur ce jour:</div>
                              <div className="mt-1">
                                Cliquez sur ce jour pour alterner entre 0 jour et 0,5 jour de travail.
                              </div>
                            </div>
                          </div>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  ) : (
                    <button 
                      type="button"
                      onClick={() => handleDayClick(date)}
                      disabled={
                        isOutsideCurrentMonth ||
                        holiday.isFullDay || 
                        (getTotalDaysForDate(date, otherMissionCRAs) >= 1 && !hasCurrentMissionDays(date)) ||
                        (holiday.isHalfDay && getTotalDaysForDate(date, otherMissionCRAs) >= 0.5 && !hasCurrentMissionDays(date))
                      }
                      title={otherMissionCRAs.length ? 
                        otherMissionCRAs.map(cra => {
                          // If this is the same mission as current but different mission_consultant
                          const isSameMissionDifferentConsultant = cra.mission_id === mission.id;
                          const missionLabel = cra.missions?.label || 'Mission';
                          const daysValue = cra.days_values[dateStr];
                          
                          // Try to get the consultant's name for better clarity
                          let consultantInfo = '';
                          if (isSameMissionDifferentConsultant && cra.mission_consultant_id) {
                            consultantInfo = ` (consultant ${cra.mission_consultant_id})`;
                          }
                          
                          return `${missionLabel}${consultantInfo} (${daysValue}j)`;
                        }).join('\n') 
                        : undefined}
                      className={cn(
                        "relative flex flex-col items-center justify-between",
                        "h-16 w-20 p-1",
                        "rounded-md",
                        isFadedDay && "opacity-30 text-gray-400 cursor-not-allowed",
                        holiday.isFullDay && !holiday.isPending && "bg-blue-100 text-blue-600 cursor-not-allowed",
                        holiday.isFullDay && holiday.isPending && "bg-blue-50 text-blue-500 cursor-not-allowed border border-dashed border-blue-300",
                        holiday.isHalfDay && !holiday.isPending && "bg-gradient-to-r from-blue-100 to-transparent text-blue-600",
                        holiday.isHalfDay && holiday.isPending && "bg-gradient-to-r from-blue-50 to-transparent text-blue-500 border-l border-dashed border-blue-300",
                        getTotalDaysForDate(date, otherMissionCRAs) >= 1 && !hasCurrentMissionDays(date) && "bg-gray-100 text-gray-600 cursor-not-allowed",
                        otherMissionCRAs.some(cra => cra.days_values[dateStr] === 0.5) && "bg-gray-100/50 text-gray-600",
                        !holiday.isFullDay && (holiday.isHalfDay ? getTotalDaysForDate(date, otherMissionCRAs) < 0.5 || hasCurrentMissionDays(date) : (getTotalDaysForDate(date, otherMissionCRAs) < 1 || hasCurrentMissionDays(date))) && 
                          "cursor-pointer hover:bg-accent group",
                        holiday.isHalfDay && value === 0.5 && "bg-gradient-to-r from-blue-100 to-primary/50",
                        !holiday.isHalfDay && value === 0.5 && "bg-primary/50",
                        !holiday.isHalfDay && value === 1 && "bg-primary text-white"
                      )}
                    >
                      <div className="relative w-full">
                        <time dateTime={dateStr} className={cn(
                          "font-normal",
                          isFadedDay && "text-gray-400",
                          !isFadedDay && value === 1 && "text-white",
                          !isFadedDay && "group-hover:text-black"
                        )}>
                          {date.getDate()}
                        </time>
                        {frenchHoliday.isHoliday ? (
                          <div className="absolute top-0 right-0">
                            {getHolidayIcon(frenchHoliday.name)}
                          </div>
                        ) : (holiday.isFullDay || holiday.isHalfDay) && (
                          <div className="absolute top-0 right-0">
                            <Icons.holiday className="h-3 w-3 text-blue-500" />
                          </div>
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
                                  otherMissionCRAs.length > 1 ? "text-[6px]" : "text-[8px]",
                                  value === 1 && "text-white",
                                  "group-hover:text-black"
                                )}>
                                  {cra.days_values[dateStr]}j
                                </span>
                              </span>
                              <div className="flex flex-col">
                                <span className={cn(
                                  "block text-center",
                                  otherMissionCRAs.length > 1 ? "text-[6px]" : "text-[7px]",
                                  value === 1 && "text-white",
                                  "group-hover:text-black"
                                )}>
                                  {truncateText(cra.missions?.label || 'Mission', 10)}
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
                                <span className={cn(
                                  "block text-center text-[7px]",
                                  value === 1 && "text-white",
                                  "group-hover:text-black"
                                )}>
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
                          <span className="text-[9px] font-medium">{value}j</span>
                        </div>
                      )}
                    </button>
                  )
                )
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