import { useState } from "react";
import { useActivitiesData } from "@/hooks/useActivitiesData";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FileText, Calendar as CalendarIcon, Clock } from "lucide-react";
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
import { useQueryClient } from '@tanstack/react-query';
import { AbsenceForm } from "@/components/activities/AbsenceForm";
import { useAbsences } from "@/hooks/useAbsences";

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
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedType, setSelectedType] = useState<string>("all");
  const { userMissions, activities, refetch } = useActivitiesData(selectedYear, selectedMonth);
  const [date, setDate] = useState<Date>(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [isActivityDialogOpen, setIsActivityDialogOpen] = useState(false);
  const { toast } = useToast();
  const [isUpdatingReminders, setIsUpdatingReminders] = useState(false);
  const [selectedMission, setSelectedMission] = useState<{ id: string; label: string } | null>(null);
  const queryClient = useQueryClient();
  const { balances } = useAbsences();

  const handleMonthChange = (month: Date) => {
    setSelectedMonth(month.getMonth() + 1);
    setSelectedYear(month.getFullYear());
    setDate(month);
  };

  const handleDropdownMonthChange = (newMonth: number) => {
    const newDate = new Date(date);
    newDate.setMonth(newMonth - 1);
    setDate(newDate);
    setSelectedMonth(newMonth);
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
    : userMissions.filter((m: Mission) => m.mission.type === selectedType);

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
        
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" disabled={isUpdatingReminders}>
              <Clock className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => toggleReminder('weekly')}>
              Recevoir un rappel hebdomadaire
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => toggleReminder('monthly')}>
              Recevoir un rappel mensuel
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Tabs defaultValue="cra" className="w-full">
        <TabsList>
          <TabsTrigger value="cra" className="flex items-center gap-2">
            <FileText className="h-4 w-4" />
            CRA
          </TabsTrigger>
          <TabsTrigger value="absence" className="flex items-center gap-2">
            <CalendarIcon className="h-4 w-4" />
            Absence
          </TabsTrigger>
        </TabsList>

        <TabsContent value="cra" className="space-y-8">
          <ActivityFilters
            selectedType={selectedType}
            onTypeChange={setSelectedType}
          />

          <MissionsList 
            missions={filteredMissions} 
            onMissionClick={(mission) => setSelectedMission(mission)} 
          />
        </TabsContent>

        <TabsContent value="absence">
          <div className="space-y-6">
            <Absences />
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
        />
      )}
    </div>
  );
}
