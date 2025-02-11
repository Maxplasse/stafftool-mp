
import { useState } from "react";
import { useActivitiesData } from "@/hooks/useActivitiesData";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FileText, Calendar as CalendarIcon } from "lucide-react";
import { ActivityDialog } from "@/components/activities/ActivityDialog";
import { ActivityFilters } from "@/components/activities/ActivityFilters";
import { MissionsList } from "@/components/activities/MissionsList";
import { MonthYearPicker } from "@/components/activities/MonthYearPicker";
import { ActivityCalendar } from "@/components/activities/ActivityCalendar";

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
    : userMissions.filter(mission => mission.type === selectedType);

  const handleActivityAdded = () => {
    setSelectedDate(undefined);
    refetch();
  };

  const getMissionLabel = (missionId: string) => {
    const mission = userMissions.find(m => m.id === missionId);
    const label = mission?.label || '';
    return label.length > 10 ? `${label.substring(0, 10)}...` : label;
  };

  const handleActivityClick = (activity: any) => {
    setSelectedDate(new Date(activity.date));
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

          <MissionsList missions={filteredMissions} />

          <ActivityCalendar
            date={date}
            activities={activities}
            onMonthChange={handleMonthChange}
            onDateSelect={handleDateSelect}
            selectedDate={selectedDate}
            getMissionLabel={getMissionLabel}
            onActivityClick={handleActivityClick}
          />
        </TabsContent>

        <TabsContent value="absence">
          <div className="text-center text-gray-500 py-8">
            Le formulaire d'absence sera implémenté prochainement.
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
    </div>
  );
}
