import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { BarChart3, PieChart } from "lucide-react";
import { KPITable } from "@/components/dashboard/KPITable";
import { Layout } from "@/components/layout/Layout";
import CreateGraph from "@/components/dashboard/CreateGraph";
import { GraphSelectionProvider } from '@/contexts/GraphSelectionProvider';
import { TeamFilter } from "@/components/dashboard/TeamFilter";
import { useState } from "react";
import { useKPIData } from "@/hooks/useKPIData";
import { YearFilter } from "@/components/dashboard/YearFilter";

export default function Dashboard() {
  const [selectedTeam, setSelectedTeam] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const { data: kpiData } = useKPIData(selectedTeam, selectedYear);

  return (
    <GraphSelectionProvider>
      <Layout>
        <div className="animate-fade-in space-y-8 p-6">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold">Tableau de bord</h1>
            <CreateGraph />
          </div>

          <Tabs defaultValue="kpi" className="w-full">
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
                <YearFilter 
                  selectedYear={selectedYear} 
                  onYearChange={setSelectedYear} 
                />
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
                      <div className="flex items-baseline justify-between">
                        <h2 className="text-3xl font-bold">
                          {(kpiData?.nbCollabReel[12] || 0).toFixed(1)}
                        </h2>
                        <p className="text-sm text-muted-foreground">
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
                      <div className="flex items-baseline justify-between">
                        <p className="text-4xl font-bold">
                          {((kpiData?.cava?.[12] || 0) / 1000).toLocaleString(undefined, {
                            maximumFractionDigits: 0
                          })}k€
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Cible: {((kpiData?.caCible?.[12] || 0) / 1000).toLocaleString(undefined, {
                            maximumFractionDigits: 0
                          })}k€
                        </p>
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
                        Taux de facturation
                      </p>
                      <div className="flex flex-col gap-1">
                        <div className="flex items-baseline justify-between">
                          <p>Sans pipe</p>
                          <p className="text-red-500">
                            {(kpiData?.tauxFacturationHorsPipe?.[12] || 0).toFixed(2)}%
                          </p>
                        </div>
                        <div className="flex items-baseline justify-between">
                          <p>Avec pipe</p>
                          <p className="text-red-500">
                            {(kpiData?.tauxFacturationAvecPipe?.[12] || 0).toFixed(2)}%
                          </p>
                        </div>
                        <div className="flex items-baseline justify-between">
                          <p>Production</p>
                          <p className="text-red-500">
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
              <div className="text-center text-muted-foreground py-8">
                Les analyses seront implémentées prochainement.
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </Layout>
    </GraphSelectionProvider>
  );
} 