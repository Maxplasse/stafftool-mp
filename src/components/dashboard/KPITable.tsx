import React, { useMemo, useEffect } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ChevronDown, ChevronRight, InfoIcon } from "lucide-react";
import { useState } from "react";
import { useGraphSelection } from '@/contexts/GraphSelectionContext';
import { useKPIData } from "@/hooks/useKPIData";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface KPIGroup {
  title: string;
  metrics: {
    name: string;
    values: (number | string)[];
    highlight?: boolean;
  }[];
}

export const kpiGroups: KPIGroup[] = [
  {
    title: "Collaborateurs",
    metrics: [
      { name: "NB Collab Cible", values: [42, 42, 42, 41, 41, 41, 41, 41, 43, 43, 43, 43, 42], highlight: true },
      { name: "NB Collab Réel", values: [42.25, 42, 41.48, 41, 41, 41, 41, 41, 41, 41, 41, 41, 41.25] },
      { name: "NB CR HA", values: [39.25, 39, 38.48, 38, 38, 38, 38, 38, 38, 38, 38, 38, 38.25] },
    ],
  },
  {
    title: "Revenue",
    metrics: [
      { name: "Revenue par CLT", values: [12098, 12606, 11747, 8978, 7628, 7478, 3100, 2090, 2645, 1776, 1346, 1346, 77285] },
      { name: "Revenue par CLT (new)", values: [12519, 12754, 11835, 9034, 7628, 7478, 3100, 2090, 2645, 1776, 1346, 1346, 73311] },
    ],
  },
  {
    title: "Temps",
    metrics: [
      { name: "TJM", values: [866, 884, 868, 877, 871, 869, 887, 891, 885, 892, 918, 909, 878], highlight: true },
      { name: "Jours travaillables", values: [22, 20, 21, 21, 20, 20, 22, 20, 22, 23, 19, 22, 252] },
    ],
  },
  {
    title: "Chiffre d'affaires",
    metrics: [
      { name: "CA Cible", values: [532230, 512650, 512620, 520960, 426980, 491610, 548000, 340790, 482560, 600720, 495850, 445690, 5910660] },
      { name: "CAVA", values: [476160, 492952, 452036, 341145, 289850, 284175, 117800, 79425, 100525, 67500, 51150, 51150, 2803868] },
      { name: "CA%", values: [89, 96, 88, 65, 68, 58, 21, 23, 21, 11, 10, 11, 52] },
      { name: "Taux de facturation hors pipe", values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
      { name: "Taux de facturation avec pipe", values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
      { name: "Taux de prod", values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
    ],
  },
];

const months = ["Janv.", "Fév.", "Mars", "Avril", "Mai", "Juin", "Juillet", "Aout", "Sept.", "Oct.", "Nov.", "Dec.", "Total"];

interface KPIData {
  nbCollabCible: any[];
  nbCollabReel: number[];
  revenueCLT: number[];
  tjm: number[];
  workingDays: number[];
  cava: any[];
  caCible: number[];
  tauxFacturationHorsPipe: number[];
  tauxFacturationAvecPipe: number[];
  tauxProd: number[];
  missions: Array<{
    mission_consultants: Array<{
      monthly_days: Array<{ month: string; days: number }>;
      daily_rate: number;
    }>;
  }>;
  revenueCLTNew: number[];
}

interface KPITableProps {
  teamId: string | null;
  year: number;
}

export function KPITable({ teamId, year }: KPITableProps) {
  const { isSelecting, selectedRows, handleRowSelection } = useGraphSelection();
  const { data: kpiData, isLoading } = useKPIData(teamId, year);
  
  const [expandedGroups, setExpandedGroups] = useState<string[]>(
    kpiGroups.map(group => group.title)
  );

  // Update the kpiGroups with dynamic data
  const updatedKpiGroups = useMemo(() => {
    if (!kpiData) return kpiGroups;

    // Add logging here
    console.log('KPI Data:', kpiData);
    console.log('TJM values:', kpiData?.tjm);

    return kpiGroups.map(group => {
      if (group.title === "Collaborateurs") {
        return {
          ...group,
          metrics: group.metrics.map(metric => {
            if (metric.name === "NB Collab Cible") {
              return { ...metric, values: kpiData.nbCollabCible || metric.values, highlight: true };
            }
            if (metric.name === "NB Collab Réel") {
              return { ...metric, values: kpiData.nbCollabReel || metric.values };
            }
            if (metric.name === "NB CR HA") {
              return { 
                ...metric, 
                values: kpiData.nbCollabReel.map(value => Math.max(0, value - 3)) 
              };
            }
            return metric;
          })
        };
      }
      if (group.title === "Revenue") {
        return {
          ...group,
          metrics: group.metrics.map(metric => {
            if (metric.name === "Revenue par CLT") {
              return { ...metric, values: kpiData.revenueCLT || metric.values };
            }
            if (metric.name === "Revenue par CLT (new)") {
              return { ...metric, values: kpiData.revenueCLTNew || metric.values };
            }
            return metric;
          })
        };
      }
      if (group.title === "Temps") {
        group.metrics.forEach(metric => {
          if (metric.name === "TJM") {
            console.log('TJM metric values:', metric.values);
            console.log('TJM calculation source:', metric);
          }
        });
        return {
          ...group,
          metrics: group.metrics.map(metric => {
            if (metric.name === "TJM") {
              return { ...metric, values: kpiData.tjm || metric.values, highlight: true };
            }
            if (metric.name === "Jours travaillables") {
              return { ...metric, values: kpiData.workingDays || metric.values };
            }
            return metric;
          })
        };
      }
      if (group.title === "Chiffre d'affaires") {
        return {
          ...group,
          metrics: group.metrics.map(metric => {
            if (metric.name === "CA Cible") {
              return { ...metric, values: kpiData.caCible || metric.values, highlight: true };
            }
            if (metric.name === "CAVA") {
              return { ...metric, values: kpiData.cava || metric.values };
            }
            if (metric.name === "CA%") {
              const percentages = (kpiData.cava || []).map((cava, index) => {
                const target = (kpiData.caCible || [])[index];
                return target ? Math.round((cava / target) * 100) : 0;
              });
              return {
                ...metric,
                values: percentages.length ? percentages : metric.values
              };
            }
            if (metric.name === "Taux de facturation hors pipe") {
              return { ...metric, values: kpiData.tauxFacturationHorsPipe || metric.values };
            }
            if (metric.name === "Taux de facturation avec pipe") {
              return { ...metric, values: kpiData.tauxFacturationAvecPipe || metric.values };
            }
            if (metric.name === "Taux de prod") {
              return { ...metric, values: kpiData.tauxProd || metric.values };
            }
            return metric;
          })
        };
      }
      return group;
    });
  }, [kpiData]);

  // First, let's add logging to see what data we're receiving
  useEffect(() => {
    console.log('KPI Data:', kpiData);
    // Log the TJM values specifically
    console.log('TJM values:', kpiData?.tjm);
  }, [kpiData]);

  const formatValue = (value: number | string, metricName: string) => {
    if (typeof value === "number") {
      // Regular percentage for CA%
      if (metricName === "CA%") {
        return `${value}%`;
      }
      // Red percentage for new rate metrics
      if (metricName === "Taux de facturation hors pipe" || 
          metricName === "Taux de facturation avec pipe" || 
          metricName === "Taux de prod") {
        return <span className="">{value}%</span>;
      }
      if (value > 1000) return value.toLocaleString();
      if (Number.isInteger(value)) return value.toString();
      return value.toFixed(2);
    }
    return value;
  };

  const renderMetricName = (name: string) => {
    if (name === "NB CR HA") {
      return (
        <div className="flex items-center gap-2">
          {name}
        </div>
      );
    }
    if (name === "Revenue par CLT (new)") {
      return (
        <div className="flex items-center gap-2">
          <span className="font-medium">{name}</span>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger>
                <InfoIcon className="h-4 w-4 text-muted-foreground" />
              </TooltipTrigger>
              <TooltipContent>
                <p>Intégrer dans le portail admin</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      );
    }
    return name;
  };

  const calculateKPIs = (missions) => {
    let jan2024Revenue = 0;
    let jan2024Days = 0;

    missions.forEach(mission => {
      mission.mission_consultants?.forEach(mc => {
        mc.monthly_days?.forEach(md => {
          if (md.month === '2024-01') {
            const days = parseFloat(String(md.days).replace(',', '.'));
            const revenue = days * mc.daily_rate;
            
            console.log(`Consultant with rate ${mc.daily_rate}€:`);
            console.log(`  Days: ${days}`);
            console.log(`  Revenue: ${revenue}€`);
            
            jan2024Days += days;
            jan2024Revenue += revenue;
            
            console.log(`Running totals - Days: ${jan2024Days}, Revenue: ${jan2024Revenue}`);
            console.log(`Current TJM: ${Math.round(jan2024Revenue / jan2024Days)}€`);
            console.log('---');
          }
        });
      });
    });

    console.log('\nJanuary 2024 Final Totals:');
    console.log(`Total Days: ${jan2024Days}`);
    console.log(`Total Revenue: ${jan2024Revenue}€`);
    console.log(`Calculated TJM: ${Math.round(jan2024Revenue / jan2024Days)}€`);

    // Log monthly totals and TJM calculation
    const monthlyTotals = new Map<string, { revenue: number; days: number }>();
    monthlyTotals.set('January', { revenue: jan2024Revenue, days: jan2024Days });

    // Calculate overall totals
    let totalRevenue = 0;
    let totalDays = 0;
    monthlyTotals.forEach(value => {
      totalRevenue += value.revenue;
      totalDays += value.days;
    });

    const overallTJM = totalDays > 0 ? Math.round(totalRevenue / totalDays) : 0;
    console.log('Overall:');
    console.log(`- Total Days: ${totalDays}`);
    console.log(`- Total Revenue: ${totalRevenue}`);
    console.log(`- Average TJM: ${overallTJM}€`);

    return {
      revenue: totalRevenue,
      days: totalDays,
      tjm: overallTJM
    };
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="border rounded-lg p-8 flex items-center justify-center">
          <div className="text-muted-foreground">Chargement des données...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Recap</TableHead>
              {months.map((month) => (
                <TableHead key={month} className="text-right">
                  {month}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {updatedKpiGroups.map((group) => (
              <React.Fragment key={group.title}>
                <TableRow 
                  className="cursor-pointer hover:bg-muted"
                  style={{ backgroundColor: 'rgba(54, 97, 246, 0.1)' }}
                  onClick={() => {
                    setExpandedGroups(prev =>
                      prev.includes(group.title)
                        ? prev.filter(t => t !== group.title)
                        : [...prev, group.title]
                    );
                  }}
                >
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      {expandedGroups.includes(group.title) ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                      {group.title}
                    </div>
                  </TableCell>
                  {Array(13).fill(null).map((_, i) => (
                    <TableCell key={i} />
                  ))}
                </TableRow>
                {expandedGroups.includes(group.title) && group.metrics.map((metric) => (
                  <TableRow 
                    key={metric.name}
                    className={`
                      bg-background
                      ${selectedRows.includes(metric.name) ? 'selected' : ''}
                      ${isSelecting ? 'cursor-pointer' : ''}
                    `}
                    onClick={() => isSelecting && handleRowSelection(metric.name)}
                  >
                    <TableCell className="pl-8">
                      {renderMetricName(metric.name)}
                    </TableCell>
                    {metric.values.map((value, i) => (
                      <TableCell key={i} className="text-right">
                        {React.isValidElement(formatValue(value, metric.name)) 
                          ? formatValue(value, metric.name)
                          : formatValue(value, metric.name)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </React.Fragment>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
} 