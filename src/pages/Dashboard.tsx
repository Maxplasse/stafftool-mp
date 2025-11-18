import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { BarChart3, PieChart, Download } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import * as XLSX from "xlsx";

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

  // Function to export dashboard KPI data to Excel
  const exportDashboardToExcel = () => {
    if (!kpiData) return;

    const months = ["Janv.", "Fév.", "Mars", "Avril", "Mai", "Juin", "Juillet", "Aout", "Sept.", "Oct.", "Nov.", "Dec.", "Total"];

    // Prepare data structure
    const kpiGroups = [
      {
        title: "Collaborateurs",
        metrics: [
          { name: "NB Collab Cible", values: kpiData.nbCollabCible },
          { name: "NB Collab Réel", values: kpiData.nbCollabReel },
          { 
            name: "NB CR HA", 
            values: kpiData.nbCollabReel.map(value => 
              !selectedTeam || selectedTeam === "AF" ? Math.max(0, value - 3) : value
            )
          },
        ],
      },
      {
        title: "Revenue",
        metrics: [
          { name: "Revenue par CLT", values: kpiData.revenueCLT },
          { name: "Revenue par CLT (CRA)", values: kpiData.revenueCLTNew },
        ],
      },
      {
        title: "Temps",
        metrics: [
          { name: "TJM", values: kpiData.tjm },
          { name: "TJM sur CRA", values: kpiData.tjmCRA },
          { name: "Jours travaillables", values: kpiData.workingDays },
          { name: "Nb congés", values: kpiData.absenceDays },
        ],
      },
      {
        title: "Chiffre d'affaires",
        metrics: [
          { name: "CA Cible", values: kpiData.caCible },
          { name: "CAVA", values: kpiData.cavaWithAF || kpiData.cava },
          { 
            name: "CA%", 
            values: (kpiData.cavaWithAF || kpiData.cava).map((cava, index) => {
              const target = kpiData.caCible[index];
              return target ? Math.round((cava / target) * 100) : 0;
            })
          },
          { name: "Taux de facturation hors pipe", values: kpiData.tauxFacturationHorsPipe },
          { name: "Taux de facturation avec pipe", values: kpiData.tauxFacturationAvecPipe },
          { name: "Taux de prod", values: kpiData.tauxProd },
          { 
            name: "varCum /cibleCA (en k€)", 
            values: (() => {
              let cumulativeDifference = 0;
              const varCum = [];
              for (let i = 0; i < (kpiData.caCible || []).length - 1; i++) {
                const caCible = (kpiData.caCible || [])[i] || 0;
                const cava = (kpiData.cavaWithAF || kpiData.cava || [])[i] || 0;
                const difference = cava - caCible;
                cumulativeDifference += difference;
                varCum.push(Math.round(cumulativeDifference / 1000));
              }
              varCum.push('');
              return varCum;
            })()
          },
          { name: "Pipe Pondéré (en k€)", values: kpiData.pipePondere },
          { 
            name: "CA + PipeP", 
            values: (kpiData.cavaWithAF || kpiData.cava).map((cava, i) => {
              const pipePondere = (kpiData.pipePondere || [])[i] || 0;
              return Math.round(cava / 1000) + pipePondere;
            })
          },
          { 
            name: "CA + PipeP %", 
            values: (kpiData.cavaWithAF || kpiData.cava).map((cava, i) => {
              const pipePondere = (kpiData.pipePondere || [])[i] || 0;
              const caCible = (kpiData.caCible || [])[i] || 0;
              const caPlusPipeP = Math.round(cava / 1000) + pipePondere;
              return caCible ? Math.round((caPlusPipeP * 1000 / caCible) * 100) : 0;
            })
          },
        ],
      },
    ];

    // Build Excel data
    const excelData: any[] = [];

    kpiGroups.forEach((group) => {
      // Add group title row
      excelData.push([group.title, ...Array(13).fill('')]);
      
      // Add header row with months
      excelData.push(['Recap', ...months]);
      
      // Add metrics rows
      group.metrics.forEach((metric) => {
        const row = [metric.name];
        metric.values.forEach((value, index) => {
          // Format values
          if (metric.name.includes('%') && typeof value === 'number') {
            row.push(`${value}%`);
          } else if (typeof value === 'number') {
            if (value > 1000) {
              row.push(value.toLocaleString());
            } else if (Number.isInteger(value)) {
              row.push(value);
            } else {
              row.push(parseFloat(value.toFixed(2)));
            }
          } else {
            row.push(value);
          }
        });
        excelData.push(row);
      });
      
      // Add empty row between groups
      excelData.push([]);
    });

    // Create worksheet
    const worksheet = XLSX.utils.aoa_to_sheet(excelData);

    // Set column widths
    worksheet['!cols'] = [
      { wch: 35 }, // Recap column
      ...Array(13).fill({ wch: 12 }) // Month columns
    ];

    // Create workbook
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "KPI Dashboard");

    // Generate filename with year and team info
    const teamName = selectedTeam ? `_${selectedTeam}` : '';
    const fileName = `Dashboard_KPI_${selectedYear}${teamName}.xlsx`;

    // Save workbook as an XLSX file
    XLSX.writeFile(workbook, fileName);
  };

  useEffect(() => {
    if (kpiData && selectedYear === 2026) {
      console.log('--- KPI DATA FOR 2026 DEBUG ---');
      console.log('CAVA January 2026 (with AF):', kpiData.cavaWithAF[0]);
      console.log('CAVA January 2026 (without AF):', kpiData.cava[0]);
      console.log('CAVA February 2026 (with AF):', kpiData.cavaWithAF[1]);
      console.log('CAVA March 2026 (with AF):', kpiData.cavaWithAF[2]);
      
      // Log detailed comparison with SQL result
      console.log('--- COMPARISON WITH SQL QUERY ---');
      console.log('SQL Query result for January 2026:', 252975);
      console.log('Dashboard result for January 2026 (with AF):', kpiData.cavaWithAF[0]);
      console.log('Dashboard result for January 2026 (without AF):', kpiData.cava[0]);
      console.log('Difference with SQL (with AF):', 252975 - kpiData.cavaWithAF[0]);
      console.log('Difference with SQL (without AF):', 252975 - kpiData.cava[0]);
      
      // Log the annual total
      console.log('--- ANNUAL TOTALS ---');
      console.log('Annual CAVA (with AF, index 12):', kpiData.cavaWithAF[12]);
      console.log('Annual CAVA (without AF, index 12):', kpiData.cava[12]);
      console.log('Sum of monthly values (with AF):', kpiData.cavaWithAF.slice(0, 12).reduce((sum, val) => sum + val, 0));
      console.log('Sum of monthly values (without AF):', kpiData.cava.slice(0, 12).reduce((sum, val) => sum + val, 0));
    }
  }, [kpiData, selectedYear]);

  return (
    <GraphSelectionProvider>
      <Layout>
        <div className="animate-fade-in space-y-8 p-6 overflow-x-hidden">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold">Tableau de bord</h1>
            {activeTab === "kpi" && (
              <div className="flex items-center gap-2">
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={exportDashboardToExcel}
                  className="flex items-center gap-1"
                  disabled={!kpiData}
                >
                  <Download className="h-4 w-4" />
                  <span>Exporter</span>
                </Button>
                <CreateGraph />
              </div>
            )}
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