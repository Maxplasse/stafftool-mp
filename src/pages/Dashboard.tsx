import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { BarChart3, PieChart } from "lucide-react";
import { KPITable } from "@/components/dashboard/KPITable";
import { Layout } from "@/components/layout/Layout";
import CreateGraph from "@/components/dashboard/CreateGraph";
import { GraphSelectionProvider } from '@/contexts/GraphSelectionProvider';
import { TeamFilter } from "@/components/dashboard/TeamFilter";
import { useState, useEffect } from "react";
import { useKPIData } from "@/hooks/useKPIData";
import { YearFilter } from "@/components/dashboard/YearFilter";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AnalysesTable } from "@/components/dashboard/AnalysesTable";
import { Input } from "@/components/ui/input";

const months = [
  { value: "all", label: "Tous les mois" },
  { value: "0", label: "Janvier" },
  { value: "1", label: "Février" },
  { value: "2", label: "Mars" },
  { value: "3", label: "Avril" },
  { value: "4", label: "Mai" },
  { value: "5", label: "Juin" },
  { value: "6", label: "Juillet" },
  { value: "7", label: "Août" },
  { value: "8", label: "Sept." },
  { value: "9", label: "Oct." },
  { value: "10", label: "Nov." },
  { value: "11", label: "Déc." }
];

export default function Dashboard() {
  const [selectedTeam, setSelectedTeam] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState("kpi");
  const [searchQuery, setSearchQuery] = useState("");
  const { data: kpiData, isLoading: kpiLoading, refetch: refetchKpi } = useKPIData(selectedTeam, selectedYear);

  useEffect(() => {
    if (kpiData && selectedYear === 2024) {
      console.log('--- KPI DATA FOR JANUARY 2024 ---');
      console.log('Taux de facturation hors pipe (January 2024):', kpiData.tauxFacturationHorsPipe[0]);
      console.log('FINAL VALUE DISPLAYED ON DASHBOARD:', kpiData.tauxFacturationHorsPipe[0].toFixed(2) + '%');
      
      console.log('--- KPI DATA FOR AUGUST 2024 ---');
      console.log('Taux de facturation hors pipe (August 2024):', kpiData.tauxFacturationHorsPipe[7]);
      console.log('FINAL VALUE DISPLAYED ON DASHBOARD:', kpiData.tauxFacturationHorsPipe[7].toFixed(2) + '%');
      
      console.log('--- KPI DATA FOR SEPTEMBER 2024 ---');
      console.log('Taux de facturation hors pipe (September 2024):', kpiData.tauxFacturationHorsPipe[8]);
      console.log('FINAL VALUE DISPLAYED ON DASHBOARD:', kpiData.tauxFacturationHorsPipe[8].toFixed(2) + '%');
      
      console.log('--- KPI DATA FOR OCTOBER 2024 ---');
      console.log('Taux de facturation hors pipe (October 2024):', kpiData.tauxFacturationHorsPipe[9]);
      console.log('FINAL VALUE DISPLAYED ON DASHBOARD:', kpiData.tauxFacturationHorsPipe[9].toFixed(2) + '%');
      
      console.log('--- KPI DATA FOR NOVEMBER 2024 ---');
      console.log('Taux de facturation hors pipe (November 2024):', kpiData.tauxFacturationHorsPipe[10]);
      console.log('FINAL VALUE DISPLAYED ON DASHBOARD:', kpiData.tauxFacturationHorsPipe[10].toFixed(2) + '%');
      
      console.log('--- KPI DATA FOR DECEMBER 2024 ---');
      console.log('Taux de facturation hors pipe (December 2024):', kpiData.tauxFacturationHorsPipe[11]);
      console.log('FINAL VALUE DISPLAYED ON DASHBOARD:', kpiData.tauxFacturationHorsPipe[11].toFixed(2) + '%');
      
      console.log('All monthly values:', kpiData.tauxFacturationHorsPipe);
    }
  }, [kpiData, selectedYear]);

  return (
    <GraphSelectionProvider>
      <Layout>
        <div className="animate-fade-in space-y-8 p-6 overflow-x-hidden">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold">Tableau de bord</h1>
            {activeTab === "kpi" && <CreateGraph />}
          </div>

          <Tabs defaultValue="kpi" className="w-full" onValueChange={setActiveTab}>
            <div className="flex items-center justify-between mb-4">
              <TabsList>
                <TabsTrigger value="kpi" className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4" />
                  KPI
                </TabsTrigger>
                <TabsTrigger value="analysis" className="flex items-center gap-2">
                  <PieChart className="h-4 w-4" />
                  Analyses
                </TabsTrigger>
              </TabsList>

              <div className="flex items-center gap-4">
                {activeTab === "analysis" && (
                  <>
                    <Input
                      placeholder="Rechercher une mission"
                      className="w-[300px]"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    <Select 
                      value={selectedMonth === null ? "all" : selectedMonth.toString()} 
                      onValueChange={(v) => setSelectedMonth(v === "all" ? null : Number(v))}
                    >
                      <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Mois" />
                      </SelectTrigger>
                      <SelectContent>
                        {months.map((month) => (
                          <SelectItem key={month.value} value={month.value}>
                            {month.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </>
                )}
                <Select value={selectedYear.toString()} onValueChange={(v) => setSelectedYear(Number(v))}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="Année" />
                  </SelectTrigger>
                  <SelectContent>
                    {[2023, 2024, 2025, 2026].map((year) => (
                      <SelectItem key={year} value={year.toString()}>
                        {year}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <TeamFilter 
                  selectedTeam={selectedTeam} 
                  onTeamChange={setSelectedTeam}
                />
              </div>
            </div>

            <TabsContent value="kpi" className="space-y-8 mt-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card>
                  <CardContent className="pt-6">
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-muted-foreground">
                        NB Collab Cible
                      </p>
                      <div className="items-baseline justify-between">
                        <h2 className="text-3xl font-bold">
                          {(kpiData?.nbCollabReel[12] || 0).toFixed(1)}
                        </h2>
                        <p className="mt-2 text-sm text-muted-foreground">
                          Cible: {(kpiData?.nbCollabCible[12] || 0).toFixed(1)}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-6">
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-muted-foreground">
                        CAVA
                      </p>
                      <div className="items-baseline justify-between">
                        <p className="text-4xl font-bold">
                          {((kpiData?.cavaWithAF?.[12] || 0) / 1000).toLocaleString(undefined, {
                            maximumFractionDigits: 0
                          })}k€
                        </p>
                        {kpiData?.caCible && (
                          <p className="mt-2 text-sm text-muted-foreground">
                            Cible: {((kpiData?.caCible?.[12] || 0) / 1000).toLocaleString(undefined, {
                              maximumFractionDigits: 0
                            })}k€
                          </p>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-6">
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-muted-foreground">
                        TJM
                      </p>
                      <div className="flex items-baseline justify-between">
                        <p className="text-4xl font-bold">
                          {kpiData?.tjm?.[12] || 0}€
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-6">
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-muted-foreground">
                        Taux moyen annuel (en %)
                      </p>
                      <div className="flex flex-col gap-1">
                        <div className="flex items-baseline justify-between">
                          <p>Factu sans pipe</p>
                          <p className="">
                            {(kpiData?.tauxFacturationHorsPipe?.[12] || 0).toFixed(2)}%
                          </p>
                        </div>
                        <div className="flex items-baseline justify-between">
                          <p>Factu avec pipe</p>
                          <p className="">
                            {(kpiData?.tauxFacturationAvecPipe?.[12] || 0).toFixed(2)}%
                          </p>
                        </div>
                        <div className="flex items-baseline justify-between">
                          <p>Production</p>
                          <p className="">
                            {(kpiData?.tauxProd?.[12] || 0).toFixed(2)}%
                          </p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
              
              <KPITable teamId={selectedTeam} year={selectedYear} />
            </TabsContent>

            <TabsContent value="analysis">
              <AnalysesTable 
                selectedYear={selectedYear} 
                selectedMonth={selectedMonth} 
                selectedTeam={selectedTeam}
                searchQuery={searchQuery}
              />
            </TabsContent>
          </Tabs>
        </div>
      </Layout>
    </GraphSelectionProvider>
  );
} 