import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Layout } from "@/components/layout/Layout";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUser } from "@/hooks/useUser";
import { 
  fetchPersonalForecast, 
  fetchAllForecast, 
  fetchTeamForecast,
  ForecastData 
} from "@/lib/forecast";
import { PersonalForecastView, AllForecastView, TeamForecastView } from "@/components/forecast/Views";
import { supabase } from "@/integrations/supabase/client";

type ViewType = "personal" | "all" | "team";

export default function Forecast() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [view, setView] = useState<ViewType>("personal");
  const [selectedTeam, setSelectedTeam] = useState<string>("all");
  const { user } = useUser();
  
  // Add state for month selection
  const currentDate = new Date();
  const prevMonth = currentDate.getMonth() === 0 ? 12 : currentDate.getMonth();
  const [selectedMonth, setSelectedMonth] = useState(prevMonth);

  const { data: userRole } = useQuery({
    queryKey: ["userRole", user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user?.id)
        .single();
      return data?.role;
    },
    enabled: !!user?.id
  });

  const isConsultant = userRole === 'consultant';

  const { data: teams } = useQuery({
    queryKey: ["teams"],
    queryFn: async () => {
      const { data } = await supabase
        .from('teams')
        .select('id, name')
        .order('name');
      return data || [];
    }
  });

  const { data: forecastData, isLoading, error } = useQuery<ForecastData | null>({
    queryKey: ["forecast", year, view, user?.id, selectedTeam, selectedMonth],
    queryFn: async () => {
      if (!user?.id) {
        throw new Error("User not authenticated");
      }

      try {
        switch (view) {
          case "personal":
            return await fetchPersonalForecast(user.id, year);
          case "all":
            return await fetchAllForecast(year);
          case "team":
            return await fetchTeamForecast(user.id, year);
          default:
            return null;
        }
      } catch (err) {
        console.error('Fetch error:', err);
        throw err;
      }
    },
    enabled: !!user?.id
  });
  
  // Month change handler
  const handleMonthChange = (month: number) => {
    setSelectedMonth(month);
  };

  return (
    <Layout>
      <div className="animate-fade-in space-y-8 p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Prévisionnel</h1>
          <div className="flex gap-2">
            {!isConsultant && view === "all" && (
              <Select
                value={selectedTeam}
                onValueChange={setSelectedTeam}
              >
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Toutes les équipes" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les équipes</SelectItem>
                  {teams?.map(team => (
                    <SelectItem key={team.id} value={team.name.toLowerCase()}>
                      {team.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            
            {/* Month filter dropdown */}
            {(view === "all" || view === "team") && (
              <Select
                value={selectedMonth.toString()}
                onValueChange={(value) => handleMonthChange(parseInt(value))}
              >
                <SelectTrigger className="w-40 bg-blue-50 border-blue-300">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Tous les mois</SelectItem>
                  <SelectItem value="1">Janvier</SelectItem>
                  <SelectItem value="2">Février</SelectItem>
                  <SelectItem value="3">Mars</SelectItem>
                  <SelectItem value="4">Avril</SelectItem>
                  <SelectItem value="5">Mai</SelectItem>
                  <SelectItem value="6">Juin</SelectItem>
                  <SelectItem value="7">Juillet</SelectItem>
                  <SelectItem value="8">Août</SelectItem>
                  <SelectItem value="9">Septembre</SelectItem>
                  <SelectItem value="10">Octobre</SelectItem>
                  <SelectItem value="11">Novembre</SelectItem>
                  <SelectItem value="12">Décembre</SelectItem>
                </SelectContent>
              </Select>
            )}
            
            <Select
              value={year.toString()}
              onValueChange={(value) => setYear(parseInt(value))}
            >
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[2024, 2025, 2026].map((year) => (
                  <SelectItem key={year} value={year.toString()}>
                    {year}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {isConsultant ? (
          <PersonalForecastView 
            data={forecastData} 
            year={year}
            isLoading={isLoading}
            error={error as Error | null}
          />
        ) : (
          <Tabs value={view} onValueChange={(v) => setView(v as ViewType)}>
            <TabsList>
              <TabsTrigger value="personal">Mon prévisionnel</TabsTrigger>
              <TabsTrigger value="all">Tous Digi</TabsTrigger>
              <TabsTrigger value="team">Mon équipe</TabsTrigger>
            </TabsList>

            <TabsContent value="personal">
              <PersonalForecastView 
                data={forecastData} 
                year={year}
                isLoading={isLoading}
                error={error as Error | null}
              />
            </TabsContent>

            <TabsContent value="all">
              <AllForecastView 
                data={forecastData} 
                year={year}
                isLoading={isLoading}
                error={error as Error | null}
                selectedTeam={selectedTeam}
                selectedTeamName={selectedTeam}
                selectedMonth={selectedMonth}
                onMonthChange={handleMonthChange}
              />
            </TabsContent>

            <TabsContent value="team">
              <TeamForecastView 
                data={forecastData} 
                year={year}
                isLoading={isLoading}
                error={error as Error | null}
                selectedMonth={selectedMonth}
                onMonthChange={handleMonthChange}
              />
            </TabsContent>
          </Tabs>
        )}
      </div>
    </Layout>
  );
} 