import { useState, useEffect } from "react";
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
  ForecastData,
  ConsultantWithMissions
} from "@/lib/forecast";
import { PersonalForecastView, TeamForecastView, DigiView } from "@/components/forecast/Views";
import { supabase } from "@/integrations/supabase/client";

type ViewType = "personal" | "team" | "digi";

export default function Forecast() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [view, setView] = useState<ViewType>("personal");
  const [selectedTeam, setSelectedTeam] = useState<string | undefined>("all");
  const [allTeamsData, setAllTeamsData] = useState<ForecastData | null>(null);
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
  // Check if user is admin to show DigiView
  const isAdmin = userRole === 'admin';
  // Check if user is manager
  const isManager = userRole === 'manager';
  // Variable to check if user can access DigiView
  const canAccessDigiView = isAdmin || isManager;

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

  // Create a new useEffect to handle fetching all teams data separately
  useEffect(() => {
    const fetchAllTeamsData = async () => {
      if (view !== "digi" || selectedTeam !== "all" || !teams?.length || !user?.id) {
        return;
      }

      try {
        console.log("Fetching all teams data individually...");
        // Start with an empty array of consultants
        let allConsultants: ConsultantWithMissions[] = [];
        
        // Fetch data for each team
        for (const team of teams) {
          console.log(`Fetching data for team: ${team.name}`);
          const teamData = await fetchAllForecast(year, team.name.toLowerCase());
          if (teamData?.consultants?.length) {
            // Add team's consultants to the combined array
            allConsultants = [...allConsultants, ...teamData.consultants];
          }
        }
        
        // Import the calculateMetrics function from forecast.ts
        // We need to recalculate metrics for each consultant to ensure they're correct
        const calculateWorkingDaysForYear = (year: number): number => {
          const currentYear = new Date().getFullYear();
          const currentMonth = new Date().getMonth(); // 0-11
        
          if (year < currentYear) {
            return 252; // Full year
          }
        
          // For current year, calculate up to current month
          return Math.min(252 * ((currentMonth + 1) / 12), 252);
        };
        
        const calculateMetrics = (consultant: ConsultantWithMissions, year: number) => {
          const workingDays = calculateWorkingDaysForYear(year);
          console.log(`Calcul pour ${consultant.full_name} - Jours ouvrés: ${workingDays}`);
          
          // Calculate days for each mission type
          const missionDays = consultant.missions.reduce((acc, mission) => {
            // Log each mission's monthly days
            console.log(`Mission ${mission.mission.label} (${mission.mission.type}):`, mission.monthly_days);
            
            const days = mission.monthly_days.reduce((sum, md) => {
              console.log(`  Mois ${md.month}: ${md.days || 0} jours`);
              return sum + (md.days || 0);
            }, 0);
            
            console.log(`  Total jours pour cette mission: ${days}`);
            
            switch (mission.mission.type) {
              case 'billable':
                acc.billable += days;
                break;
              case 'internal':
                acc.internal += days;
                break;
              default:
                acc.other += days;
            }
            return acc;
          }, { billable: 0, internal: 0, other: 0 });
        
          const totalDays = missionDays.billable + missionDays.internal + missionDays.other;
          
          console.log(`Résumé pour ${consultant.full_name}:`, {
            billableDays: missionDays.billable,
            internalDays: missionDays.internal,
            otherDays: missionDays.other,
            totalDays: totalDays,
            workingDays: workingDays
          });
        
          // Calculer les taux et les capper à 100% maximum
          const productionRate = Math.min((totalDays / workingDays) * 100, 100);
          const billingRateExclPipe = Math.min((missionDays.billable / workingDays) * 100, 100);
          const billingRateInclPipe = Math.min(((missionDays.billable + missionDays.internal) / workingDays) * 100, 100);
          
          return {
            productionRate,
            billingRateExclPipe,
            billingRateInclPipe,
            workingDays
          };
        };
        
        // Recalculate metrics for each consultant
        allConsultants.forEach(consultant => {
          console.log(`Avant recalcul - Consultant ${consultant.full_name}:`, {
            missions: consultant.missions.length,
            missionDetails: consultant.missions.map(m => ({
              label: m.mission.label,
              type: m.mission.type,
              monthlyDays: m.monthly_days
            })),
            metrics: consultant.metrics
          });
          
          consultant.metrics = calculateMetrics(consultant, year);
          
          console.log(`Après recalcul - Consultant ${consultant.full_name}:`, {
            productionRate: consultant.metrics.productionRate,
            billingRateExclPipe: consultant.metrics.billingRateExclPipe,
            billingRateInclPipe: consultant.metrics.billingRateInclPipe,
            workingDays: consultant.metrics.workingDays
          });
        });
        
        // Create combined metrics
        const combinedMetrics = {
          occupancyRate: 0,
          staffedDays: 0,
          totalDays: 252,
          activeMissions: allConsultants.reduce((sum, c) => sum + c.missions.length, 0),
          forecastedRevenue: 0,
          monthlyAllocations: []
        };
        
        // Set the combined data
        setAllTeamsData({
          consultants: allConsultants,
          metrics: combinedMetrics
        });
        
        console.log(`Combined data contains ${allConsultants.length} consultants`);
      } catch (error) {
        console.error("Error fetching all teams data:", error);
      }
    };
    
    fetchAllTeamsData();
  }, [view, selectedTeam, teams, year, user?.id]);

  const { data: forecastData, isLoading, error } = useQuery<ForecastData | null>({
    queryKey: ["forecast", year, view, user?.id, selectedTeam, selectedMonth],
    queryFn: async () => {
      if (!user?.id) {
        throw new Error("User not authenticated");
      }

      try {
        // If we're in digi view with "all" teams selected, use the data from fetchAllTeamsData
        if (view === "digi" && selectedTeam === "all") {
          console.log("Using pre-fetched all teams data");
          // Return null here, we'll use allTeamsData from state
          return null;
        }
        
        switch (view) {
          case "personal":
            return await fetchPersonalForecast(user.id, year);
          case "team":
            return await fetchTeamForecast(user.id, year);
          case "digi":
            return await fetchAllForecast(year, selectedTeam === "all" ? undefined : selectedTeam);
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
  
  // Use allTeamsData when in "digi" view with "all" teams selected
  const displayData = (view === "digi" && selectedTeam === "all") 
    ? allTeamsData 
    : forecastData;
    
  // Log pour déboguer les données affichées et le mois sélectionné
  console.log("Données pour l'affichage:", {
    view,
    selectedTeam,
    selectedMonth,
    year,
    environment: process.env.NODE_ENV, // Afficher l'environnement (development ou production)
    monthStr: selectedMonth > 0 ? `${year}-${String(selectedMonth).padStart(2, '0')}` : "année entière",
    consultantsCount: displayData?.consultants?.length || 0,
    // Afficher les détails pour quelques consultants si disponibles
    sampleConsultants: displayData?.consultants?.slice(0, 3).map(c => ({
      name: c.full_name,
      missions: c.missions.length,
      productionRate: c.metrics.productionRate,
      billingRateExclPipe: c.metrics.billingRateExclPipe,
      missionsSample: c.missions.slice(0, 2).map(m => ({
        label: m.mission.label,
        type: m.mission.type,
        status: m.status,
        monthlyDays: m.monthly_days.filter(md => md.month.includes(`${year}-09`) || md.month.includes(`${year}-10`))
      }))
    }))
  });
  
  // Month change handler
  const handleMonthChange = (month: number) => {
    console.log(`[Forecast] Changement de mois: ${month}`);
    setSelectedMonth(month);
  };

  return (
    <Layout>
      <div className="animate-fade-in space-y-8 p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Prévisionnel</h1>
          <div className="flex gap-2">
            {view === "digi" && (
              <Select
                value={selectedTeam}
                onValueChange={setSelectedTeam}
              >
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Toutes les équipes" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les équipes</SelectItem>
                  {teams?.map((team) => (
                    <SelectItem key={team.id} value={team.name.toLowerCase()}>
                      {team.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {(view === "team" || view === "digi") && (
              <Select
                value={selectedMonth.toString()}
                onValueChange={(value) => handleMonthChange(parseInt(value))}
              >
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="Sélectionner un mois" />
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
              <TabsTrigger value="team">Mon équipe</TabsTrigger>
              {canAccessDigiView && <TabsTrigger value="digi">Digi</TabsTrigger>}
            </TabsList>

            <TabsContent value="personal">
              <PersonalForecastView 
                data={forecastData} 
                year={year}
                isLoading={isLoading}
                error={error as Error | null}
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
            
            <TabsContent value="digi">
              <DigiView 
                data={displayData} 
                year={year}
                isLoading={isLoading && !allTeamsData}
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