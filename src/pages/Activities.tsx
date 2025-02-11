
import { useState } from "react";
import { Calendar } from "@/components/ui/calendar";
import { useActivitiesData } from "@/hooks/useActivitiesData";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FileText, Calendar as CalendarIcon } from "lucide-react";

const currentYear = new Date().getFullYear();
const currentMonth = new Date().getMonth() + 1;
const years = Array.from({ length: 5 }, (_, i) => currentYear + i);

export default function Activities() {
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const { userMissions, activities } = useActivitiesData(selectedYear, selectedMonth);

  const clientMissions = userMissions.filter(mission => mission.type === 'billable');
  const internalMissions = userMissions.filter(mission => mission.type === 'internal');

  return (
    <div className="animate-fade-in space-y-8">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-bold">Mon activité</h1>
          <Select
            value={selectedMonth.toString()}
            onValueChange={(value) => setSelectedMonth(parseInt(value))}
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
            onValueChange={(value) => setSelectedYear(parseInt(value))}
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
          {/* Calendrier en pleine largeur */}
          <Calendar
            mode="single"
            month={new Date(selectedYear, selectedMonth - 1)}
            locale={fr}
            weekStartsOn={1}
            className="w-full"
          />

          {/* Cards des missions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Missions Client avec style inspiré de PayFit */}
            <div className="space-y-4">
              <h2 className="text-lg font-semibold px-1">Missions Client</h2>
              <div className="space-y-3">
                {clientMissions.map((mission) => (
                  <div
                    key={mission.id}
                    className="bg-white rounded-lg shadow-sm hover:shadow-md transition-shadow p-4 border border-gray-100"
                  >
                    <div className="flex flex-col gap-2">
                      <h3 className="font-medium text-gray-900">{mission.label}</h3>
                      <p className="text-sm text-gray-500">
                        {mission.clients?.name}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Missions Internes avec style inspiré de PayFit */}
            <div className="space-y-4">
              <h2 className="text-lg font-semibold px-1">Missions Internes</h2>
              <div className="space-y-3">
                {internalMissions.map((mission) => (
                  <div
                    key={mission.id}
                    className="bg-white rounded-lg shadow-sm hover:shadow-md transition-shadow p-4 border border-gray-100"
                  >
                    <div className="flex flex-col gap-2">
                      <h3 className="font-medium text-gray-900">{mission.label}</h3>
                      <p className="text-sm text-gray-500">
                        {mission.clients?.name}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="absence">
          <div className="text-center text-gray-500 py-8">
            Le formulaire d'absence sera implémenté prochainement.
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
