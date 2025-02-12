import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { BarChart3, PieChart } from "lucide-react";
import { KPITable } from "@/components/dashboard/KPITable";
import { Layout } from "@/components/layout/Layout";
import CreateGraph from "@/components/dashboard/CreateGraph";
import { GraphSelectionProvider } from '@/contexts/GraphSelectionProvider';

export default function Dashboard() {
  const kpiData = {
    collaborators: {
      target: 42,
      actual: 41.25,
      label: "NB Collab Cible"
    },
    revenue: {
      target: 77285,
      actual: 73311,
      label: "Revenue par CLT"
    },
    workingDays: {
      total: 252,
      current: 22,
      label: "Jours travaillables"
    },
    billingRate: {
      withoutPipe: 34.29,
      withPipe: 41.56,
      production: 41.37,
      label: "Taux de facturation"
    }
  };

  return (
    <GraphSelectionProvider>
      <Layout>
        <div className="animate-fade-in space-y-8 p-6">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold">Tableau de bord</h1>
            <CreateGraph />
          </div>

          <Tabs defaultValue="kpi" className="w-full">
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

            <TabsContent value="kpi" className="space-y-8 mt-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Collaborators Card */}
                <Card>
                  <CardContent className="pt-6">
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-muted-foreground">
                        {kpiData.collaborators.label}
                      </p>
                      <div className="flex items-baseline justify-between">
                        <h2 className="text-3xl font-bold">
                          {kpiData.collaborators.actual}
                        </h2>
                        <p className="text-sm text-muted-foreground">
                          Cible: {kpiData.collaborators.target}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Revenue Card */}
                <Card>
                  <CardContent className="pt-6">
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-muted-foreground">
                        {kpiData.revenue.label}
                      </p>
                      <div className="flex items-baseline justify-between">
                        <h2 className="text-3xl font-bold">
                          {kpiData.revenue.actual.toLocaleString()}€
                        </h2>
                        <p className="text-sm text-muted-foreground">
                          Cible: {kpiData.revenue.target.toLocaleString()}€
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Working Days Card */}
                <Card>
                  <CardContent className="pt-6">
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-muted-foreground">
                        {kpiData.workingDays.label}
                      </p>
                      <div className="flex items-baseline justify-between">
                        <h2 className="text-3xl font-bold">
                          {kpiData.workingDays.current}
                        </h2>
                        <p className="text-sm text-muted-foreground">
                          Total: {kpiData.workingDays.total}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Billing Rate Card */}
                <Card>
                  <CardContent className="pt-6">
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-muted-foreground">
                        {kpiData.billingRate.label}
                      </p>
                      <div className="space-y-1">
                        <div className="flex items-baseline justify-between">
                          <p className="text-sm">Sans pipe</p>
                          <p className="text-sm font-medium">
                            {kpiData.billingRate.withoutPipe}%
                          </p>
                        </div>
                        <div className="flex items-baseline justify-between">
                          <p className="text-sm">Avec pipe</p>
                          <p className="text-sm font-medium">
                            {kpiData.billingRate.withPipe}%
                          </p>
                        </div>
                        <div className="flex items-baseline justify-between">
                          <p className="text-sm">Production</p>
                          <p className="text-sm font-medium">
                            {kpiData.billingRate.production}%
                          </p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
              
              <KPITable />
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