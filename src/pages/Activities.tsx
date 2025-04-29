import { useState } from "react";
import { useActivitiesData } from "@/hooks/useActivitiesData";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FileText, Calendar as CalendarIcon, Clock, CheckCircle } from "lucide-react";
import { ActivityDialog } from "@/components/activities/ActivityDialog";
import { ActivityFilters } from "@/components/activities/ActivityFilters";
import { MissionsList } from "@/components/activities/MissionsList";
import { MonthYearPicker } from "@/components/activities/MonthYearPicker";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { CRADialog } from "@/components/activities/CRADialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Absences from "@/components/activities/Absences";
import { useQueryClient, useQuery } from '@tanstack/react-query';
import { AbsenceForm } from "@/components/activities/AbsenceForm";
import { useAbsences } from "@/hooks/useAbsences";
import { CloseMonthDialog } from "@/components/activities/CloseMonthDialog";
import CRACalendar from "@/components/activities/CRACalendar";

interface Mission {
  id: string;  // mission_consultant id
  mission: {
    id: string;
    label: string;
    type: string;
    clients: Array<{ name: string }>;
  };
  monthly_days?: number;
  reported_days: number;
}

const currentYear = new Date().getFullYear();
const currentMonth = new Date().getMonth() + 1;

export default function Activities() {
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedType, setSelectedType] = useState<string>("all");
  const { userMissions, activities, refetch } = useActivitiesData(selectedYear, selectedMonth);
  const [date, setDate] = useState<Date>(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [isActivityDialogOpen, setIsActivityDialogOpen] = useState(false);
  const { toast } = useToast();
  const [isUpdatingReminders, setIsUpdatingReminders] = useState(false);
  const [selectedMission, setSelectedMission] = useState<{ id: string; label: string; mission_consultant_id?: string } | null>(null);
  const queryClient = useQueryClient();
  const { balances } = useAbsences();
  const [isCloseMonthDialogOpen, setIsCloseMonthDialogOpen] = useState(false);

  // Add this derived value at the top level
  const monthStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;

  // Query to check if the month is already closed/submitted - improved version
  const { data: monthStatus } = useQuery({
    queryKey: ['month-status', monthStr],
    queryFn: async () => {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return 'en_cours';
      
      // This matches the logic in CRADialog.tsx
      const { data, error } = await supabase
        .from('cra')
        .select('status')
        .eq('user_id', user.id)
        .gte('date', `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`)
        .lt('date', `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}-01`);
      
      if (error) {
        console.error('Error checking month status:', error);
        return 'en_cours';
      }
      
      // If any CRA is validated, the month is validated
      if (data?.some(cra => cra.status === 'valide')) return 'valide';
      
      // If any CRA is submitted, the month is submitted
      if (data?.some(cra => cra.status === 'soumis')) return 'soumis';
      
      return 'en_cours';
    }
  });
  
  // Derive if the month is closed (submitted or validated)
  const isMonthClosed = monthStatus === 'soumis' || monthStatus === 'valide';

  // Update the query and add logging
  const { data: missions, isLoading } = useQuery({
    queryKey: ['activities', monthStr],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return [];
      
      console.log('Fetching missions for:', {
        monthStr,
        selectedMonth,
        selectedYear
      });
      
      const { data, error } = await supabase
        .from('missions')
        .select(`
          id,
          label,
          client:clients (name),
          type,
          cra:cra!inner (
            days_count,
            days_values,
            month
          )
        `)
        .eq('cra.user_id', user.id)
        .eq('cra.month', `${monthStr}-01`);

      console.log('Query results:', {
        data,
        error,
        monthFilter: `${monthStr}-01`
      });

      if (error) throw error;
      return data;
    }
  });

  // Also log when missions change
  console.log('Current missions:', {
    monthStr,
    missionsCount: missions?.length,
    missions
  });

  const handleMonthChange = (month: Date) => {
    setSelectedMonth(month.getMonth() + 1);
    setSelectedYear(month.getFullYear());
    setDate(month);
  };

  const handleDropdownMonthChange = (newMonth: number) => {
    const newDate = new Date(date);
    newDate.setMonth(newMonth - 1);
    setDate(newDate);
    setSelectedMonth(newDate.getMonth() + 1);
  };

  const handleDropdownYearChange = (newYear: number) => {
    const newDate = new Date(date);
    newDate.setFullYear(newYear);
    setDate(newDate);
    setSelectedYear(newYear);
  };

  const handleDateSelect = (newDate: Date | undefined) => {
    if (!newDate) return;
    setSelectedDate(newDate);
    setIsActivityDialogOpen(true);
  };

  const filteredMissions = selectedType === "all" 
    ? userMissions 
    : userMissions.filter((m) => m.mission.type === selectedType);

  const handleActivityAdded = () => {
    setSelectedDate(undefined);
    refetch();
  };

  const getMissionLabel = (missionId: string) => {
    const mission = userMissions.find(m => m.mission.id === missionId);
    const label = mission?.mission.label || '';
    return label.length > 10 ? `${label.substring(0, 10)}...` : label;
  };

  const handleActivityClick = (activity: any) => {
    setSelectedDate(new Date(activity.date));
    setIsActivityDialogOpen(true);
  };

  const toggleReminder = async (type: 'weekly' | 'monthly') => {
    try {
      setIsUpdatingReminders(true);
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) return;

      const { data: userData, error: fetchError } = await supabase
        .from('profiles')
        .select(`${type}_reminder`)
        .eq('id', user.id)
        .single();

      if (fetchError) throw fetchError;

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ [`${type}_reminder`]: !userData?.[`${type}_reminder`] })
        .eq('id', user.id);

      if (updateError) throw updateError;

      toast({
        title: "Préférences mises à jour",
        description: `Les rappels ${type === 'weekly' ? 'hebdomadaires' : 'mensuels'} ont été ${!userData?.[`${type}_reminder`] ? 'activés' : 'désactivés'}.`,
      });
    } catch (error) {
      toast({
        title: "Erreur",
        description: "Impossible de mettre à jour les préférences de rappel.",
        variant: "destructive",
      });
    } finally {
      setIsUpdatingReminders(false);
    }
  };

  const selectedMonthFromFilter = new Date(selectedYear, selectedMonth - 1);

  const handleDateClick = (date: Date) => {
    setSelectedDate(date);
    setIsActivityDialogOpen(true);
  };

  return (
    <div className="animate-fade-in space-y-8">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-bold">Mon activité</h1>
          <MonthYearPicker
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
            onMonthChange={handleDropdownMonthChange}
            onYearChange={handleDropdownYearChange}
          />
        </div>
        

      </div>

      <Tabs defaultValue="cra" className="w-full">
        <div className="flex justify-between items-center">
          <TabsList>
            <TabsTrigger value="cra" className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              CRA
            </TabsTrigger>
            <TabsTrigger value="absence" className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4" />
              Absences
            </TabsTrigger>
          </TabsList>
          
          {isMonthClosed ? (
            <Button 
              variant="outline"
              className="bg-green-100 text-green-700 hover:bg-green-200 hover:text-green-800 border-green-300"
            >
              <CheckCircle className="h-4 w-4 mr-2" />
              Mois cloturé
            </Button>
          ) : (
            <Button 
              variant="default"
              onClick={() => setIsCloseMonthDialogOpen(true)}
            >
              Clôturer mois
            </Button>
          )}
        </div>

        <TabsContent value="cra" className="space-y-8">
          <ActivityFilters
            selectedType={selectedType}
            onTypeChange={setSelectedType}
          />

          <MissionsList 
            missions={filteredMissions} 
            onMissionClick={(mission) => setSelectedMission(mission)}
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
          />
          
          <CRACalendar 
            year={selectedYear}
            month={selectedMonth}
            onDayClick={handleDateClick}
            isClickable={false}
          />
        </TabsContent>

        <TabsContent value="absence">
          <div className="space-y-6">
            <Absences 
              year={selectedYear}
              month={selectedMonth}
            />
          </div>
        </TabsContent>
      </Tabs>

      <ActivityDialog
        isOpen={isActivityDialogOpen}
        onClose={() => {
          setIsActivityDialogOpen(false);
          setSelectedDate(undefined);
        }}
        selectedDates={selectedDate ? [selectedDate] : []}
        missions={userMissions}
        onActivityAdded={handleActivityAdded}
      />

      {selectedMission && (
        <CRADialog
          mission={selectedMission}
          open={!!selectedMission}
          onOpenChange={(open) => !open && setSelectedMission(null)}
          selectedMonth={selectedMonthFromFilter}
          mission_consultant_id={selectedMission.mission_consultant_id}
        />
      )}

      <CloseMonthDialog
        open={isCloseMonthDialogOpen}
        onOpenChange={setIsCloseMonthDialogOpen}
        year={selectedYear}
        month={selectedMonth}
      />
    </div>
  );
}
