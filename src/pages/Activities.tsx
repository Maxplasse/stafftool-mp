import { useState } from "react";
import { Calendar } from "@/components/ui/calendar";
import { useActivitiesData } from "@/hooks/useActivitiesData";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FileText, Calendar as CalendarIcon, Briefcase, Filter } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ActivityDialog } from "@/components/activities/ActivityDialog";
import { CSSProperties } from "react";

const currentYear = new Date().getFullYear();
const currentMonth = new Date().getMonth() + 1;
const years = Array.from({ length: 5 }, (_, i) => currentYear + i);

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

  const handleDropdownMonthChange = (value: string) => {
    const newMonth = parseInt(value);
    const newDate = new Date(date);
    newDate.setMonth(newMonth - 1);
    setDate(newDate);
    setSelectedMonth(newMonth);
  };

  const handleDropdownYearChange = (value: string) => {
    const newYear = parseInt(value);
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

  const handleDayClick = (dayDate: Date) => {
    setSelectedDate(dayDate);
    setIsActivityDialogOpen(true);
  };

  const getTypeColor = (type: string) => {
    const colors: Record<string, string> = {
      "internal": "bg-blue-100 text-blue-800",
      "billable": "bg-green-100 text-green-800",
    };
    return colors[type] || "bg-gray-100 text-gray-800";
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

  const modifiers = {
    booked: activities.map(activity => new Date(activity.date)),
  };

  const modifiersStyles: Record<string, CSSProperties> = {
    booked: {
      color: 'inherit',
      position: 'relative'
    },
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
          <Select
            value={selectedMonth.toString()}
            onValueChange={handleDropdownMonthChange}
          >
            <SelectTrigger className="w-32 border-dashed">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: 12 }, (_, i) => (
                <SelectItem key={i + 1} value={(i + 1).toString()}>
                  {format(new Date(2024, i, 1), "MMMM", { locale: fr })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={selectedYear.toString()}
            onValueChange={handleDropdownYearChange}
          >
            <SelectTrigger className="w-32 border-dashed">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {years.map((year) => (
                <SelectItem key={year} value={year.toString()}>
                  {year}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
          <div className="flex justify-end items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">Filtrer par type:</span>
            <Select value={selectedType} onValueChange={setSelectedType}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les types</SelectItem>
                <SelectItem value="internal">Interne</SelectItem>
                <SelectItem value="billable">Refacturable</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="rounded-lg border bg-card mt-4">
            {filteredMissions.length === 0 ? (
              <div className="p-4 text-muted-foreground">Aucune mission pour le moment.</div>
            ) : (
              <div className="divide-y">
                <div className="grid grid-cols-3 p-2 bg-accent/50 font-medium">
                  <div>Mission</div>
                  <div>Client</div>
                  <div>Type</div>
                </div>
                
                {filteredMissions.map((mission) => (
                  <div
                    key={mission.id}
                    className="grid grid-cols-3 py-2 px-4 items-center hover:bg-accent/50 transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                        <Briefcase className="h-4 w-4 text-primary" />
                      </div>
                      <div className="font-medium">{mission.label}</div>
                    </div>
                    <div className="text-muted-foreground">{mission.clients?.name}</div>
                    <div>
                      <Badge className={getTypeColor(mission.type)}>
                        {mission.type === 'internal' ? 'Interne' : 'Refacturable'}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-lg border">
            <Calendar
              mode="single"
              month={date}
              onMonthChange={handleMonthChange}
              locale={fr}
              weekStartsOn={1}
              className="w-full h-[800px] [&_.rdp-table]:h-full [&_.rdp-tbody]:h-full [&_.rdp-cell]:h-full [&_.rdp-head_cell]:h-16 [&_.rdp-tbody_tr]:h-[calc((800px-4rem)/6)]"
              selected={selectedDate}
              onSelect={handleDateSelect}
              modifiers={modifiers}
              modifiersStyles={modifiersStyles}
              components={{
                Day: ({ date: dayDate, ...props }) => {
                  const dayActivities = activities.filter(
                    activity => activity.date === dayDate.toISOString().split('T')[0]
                  );
                  
                  return (
                    <div 
                      onClick={() => handleDayClick(dayDate)}
                      className="h-full border-t p-2 cursor-pointer hover:bg-accent/50 transition-colors"
                    >
                      <div className="text-sm font-medium mb-1">{dayDate.getDate()}</div>
                      <div className="space-y-1">
                        {dayActivities.map((activity, index) => (
                          <div
                            key={index}
                            className={`text-xs bg-primary/10 rounded p-1 w-[90%] mx-auto cursor-pointer hover:bg-primary/20 transition-colors ${
                              activity.duration === 0.5 ? 'h-[35px]' : 'h-[70px]'
                            }`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleActivityClick(activity);
                            }}
                          >
                            <div className="flex items-center gap-1">
                              <span className="font-medium whitespace-nowrap">{activity.duration}j</span>
                              <span className="truncate">{getMissionLabel(activity.mission_id)}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                }
              }}
            />
          </div>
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
