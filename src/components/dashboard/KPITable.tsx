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
      { name: "TJM sur CRA", values: [866, 884, 868, 877, 871, 869, 887, 891, 885, 892, 918, 909, 878], highlight: true },
      { name: "Jours travaillables", values: [22, 20, 21, 21, 20, 20, 22, 20, 22, 23, 19, 22, 252] },
      { name: "Nb congés", values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
    ],
  },
  {
    title: "Chiffre d'affaires",
    metrics: [
      { name: "CA Cible", values: [532230, 512650, 512620, 520960, 426980, 491610, 548000, 340790, 482560, 600720, 495850, 445690, 5910660] },
      { name: "CAVA", values: [476160, 492952, 452036, 341145, 289850, 284175, 117800, 79425, 100525, 67500, 51150, 51150, 2803868] },
      { name: "CA%", values: [89, 96, 88, 65, 68, 58, 21, 23, 21, 11, 10, 11, 52] },
      { name: "Taux de facturation hors pipe", values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
      { name: "Taux de facturation (hors pipe) sur CRA", values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
      { name: "Taux de facturation avec pipe", values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
      { name: "Taux de prod", values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
      { name: "varCum /cibleCA (en k€)", values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
      { name: "Pipe Pondéré (en k€)", values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
      { name: "CA + PipeP", values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
      { name: "CA + PipeP %", values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
    ],
  },
];

const months = ["Janv.", "Fév.", "Mars", "Avril", "Mai", "Juin", "Juillet", "Aout", "Sept.", "Oct.", "Nov.", "Dec.", "Total"];

interface KPIData {
  nbCollabCible: any[];
  nbCollabReel: number[];
  revenueCLT: number[];
  tjm: number[];
  tjmCRA: number[];
  workingDays: number[];
  absenceDays: number[];
  cava: any[];
  caCible: number[];
  tauxFacturationHorsPipe: number[];
  tauxFacturationHorsPipeCRA: number[];
  tauxFacturationAvecPipe: number[];
  tauxProd: number[];
  missions: Array<{
    mission_consultants: Array<{
      monthly_days: Array<{ 
        month: string; 
        days: number;
        tjm?: number;
      }>;
      daily_rate: number;
    }>;
  }>;
  revenueCLTNew: number[];
  varCum: number[];
  pipePondere: number[];
  caPlusPipeP: number[];
  caPlusPipePPercent: number[];
  monthlyCRADays: number[];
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
                values: kpiData.nbCollabReel.map(value => 
                  // Only subtract 3 for "Toutes les équipes" or "AF" team filter
                  !teamId || teamId === "AF" ? Math.max(0, value - 3) : value
                ) 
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
            if (metric.name === "TJM sur CRA") {
              return { ...metric, values: kpiData.tjmCRA || metric.values, highlight: true };
            }
            if (metric.name === "Jours travaillables") {
              return { ...metric, values: kpiData.workingDays || metric.values };
            }
            if (metric.name === "Nb congés") {
              return { ...metric, values: kpiData.absenceDays || metric.values };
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
            if (metric.name === "Taux de facturation (hors pipe) sur CRA") {
              // For now, use the same values as tauxFacturationHorsPipe
              // In the future, this will be replaced with CRA-based calculations for past months
              return { ...metric, values: kpiData.tauxFacturationHorsPipe || metric.values };
            }
            if (metric.name === "Taux de facturation avec pipe") {
              return { ...metric, values: kpiData.tauxFacturationAvecPipe || metric.values };
            }
            if (metric.name === "Taux de prod") {
              return { ...metric, values: kpiData.tauxProd || metric.values };
            }
            if (metric.name === "varCum /cibleCA (en k€)") {
              // Calculate varCum values without including total
              let cumulativeDifference = 0;
              const varCum = [];
              
              for (let i = 0; i < (kpiData.caCible || []).length - 1; i++) {
                const caCible = (kpiData.caCible || [])[i] || 0;
                const cava = (kpiData.cava || [])[i] || 0;
                
                // Calculate difference for current month
                const difference = caCible - cava;
                
                // Add to cumulative total
                cumulativeDifference += difference;
                
                // Push to varCum array divided by 1000 and rounded to an integer
                varCum.push(Math.round(cumulativeDifference / 1000));
              }
              
              // Add null or empty value for the total column
              varCum.push('');

              return { ...metric, values: varCum.length ? varCum : metric.values };
            }
            if (metric.name === "Pipe Pondéré (en k€)") {
              return { ...metric, values: kpiData.pipePondere || metric.values };
            }
            if (metric.name === "CA + PipeP") {
              return { ...metric, values: kpiData.caPlusPipeP || metric.values };
            }
            if (metric.name === "CA + PipeP %") {
              return { ...metric, values: kpiData.caPlusPipePPercent || metric.values };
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
    console.log('TJM sur CRA values:', kpiData?.tjmCRA);
  }, [kpiData]);

  const formatValue = (value: number | string, metricName: string) => {
    if (typeof value === "number") {
      // Regular percentage for CA%
      if (metricName === "CA%" || metricName === "CA + PipeP %") {
        return `${value}%`;
      }
      // Red percentage for new rate metrics
      if (metricName === "Taux de facturation hors pipe" || 
          metricName === "Taux de facturation (hors pipe) sur CRA" || 
          metricName === "Taux de facturation avec pipe" || 
          metricName === "Taux de prod") {
        return <span className="">{value}%</span>;
      }
      // Format values in k€ without decimal places
      if (metricName === "varCum /cibleCA (en k€)" || metricName === "Pipe Pondéré (en k€)") {
        return Math.round(value).toLocaleString();
      }
      if (value > 1000) return value.toLocaleString();
      if (Number.isInteger(value)) return value.toString();
      return value.toFixed(2);
    }
    return value;
  };

  const renderMetricName = (name: string) => {
    // Split long metric names to display on two lines
    if (name === "Taux de facturation hors pipe") {
      return (
        <div className="flex flex-col">
          <span>Taux de facturation</span>
          <span>hors pipe</span>
        </div>
      );
    }
    if (name === "Taux de facturation (hors pipe) sur CRA") {
      return (
        <div className="flex flex-col">
          <span>Taux de facturation</span>
          <span className="flex items-center gap-2">
            <span>(hors pipe) sur CRA</span>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger>
                  <InfoIcon className="h-4 w-4 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent className="w-72">
                  <p>Pour les mois passés: Jours facturés (CRA) / Total jours reportés en CRA (missions facturables)</p>
                  <p className="text-xs mt-1">Pour les mois futurs: Identique au taux de facturation hors pipe</p>
                  <p className="text-xs mt-1">Note: Actuellement utilise la même méthode que le taux hors pipe pour tous les mois</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </span>
        </div>
      );
    }
    if (name === "Taux de facturation avec pipe") {
      return (
        <div className="flex flex-col">
          <span>Taux de facturation</span>
          <span>avec pipe</span>
        </div>
      );
    }
    if (name === "Taux de prod") {
      return (
        <div className="flex flex-col">
          <span>Taux de prod</span>
          <span className="flex items-center gap-2">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger>
                  <InfoIcon className="h-4 w-4 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent className="w-72">
                  <p>Numérateur: Somme des jours déclarés en mission_consultants.monthly_days pour le mois correspondant</p>
                  <p className="text-xs mt-1">Dénominateur: Total des jours travaillables pour les consultants (hors AF)</p>
                  <p className="text-xs mt-1">SQL: Somme des jours dans mission_consultants.monthly_days en excluant les consultants AF</p>
                  <p className="text-xs mt-1">Note: Les consultants AF sont exclus via une liste de leurs IDs spécifiques</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </span>
        </div>
      );
    }
    if (name === "varCum /cibleCA (en k€)") {
      return (
        <div className="flex flex-col">
          <span>varCum /cibleCA</span>
          <span>(en k€)</span>
        </div>
      );
    }
    if (name === "Pipe Pondéré (en k€)") {
      return (
        <div className="flex flex-col">
          <span>Pipe Pondéré</span>
          <span>(en k€)</span>
        </div>
      );
    }
    if (name === "TJM") {
      return (
        <div className="flex items-center gap-2">
          <span className="font-medium">{name}</span>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger>
                <InfoIcon className="h-4 w-4 text-muted-foreground" />
              </TooltipTrigger>
              <TooltipContent className="w-52">
                <p>CA facturé / Jours facturés</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      );
    }
    if (name === "TJM sur CRA") {
      return (
        <div className="flex items-center gap-2">
          <span className="font-medium">{name}</span>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger>
                <InfoIcon className="h-4 w-4 text-muted-foreground" />
              </TooltipTrigger>
              <TooltipContent className="w-52">
                <p>CA facturé / Jours facturés (sur CRA)</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      );
    }
    if (name === "NB CR HA") {
      return (
        <div className="flex items-center gap-2">
          {name}
        </div>
      );
    }
    if (name === "Revenue par CLT") {
      return (
        <div className="flex items-center gap-2">
          <span className="font-medium">{name}</span>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger>
                <InfoIcon className="h-4 w-4 text-muted-foreground" />
              </TooltipTrigger>
              <TooltipContent>
                <p>CA facturé / (Nb collaborateurs réel)</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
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
                <p>Exclusion des absences</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      );
    }
    if (name === "Nb congés") {
      return (
        <div className="flex items-center gap-2">
          <span className="font-medium">{name}</span>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger>
                <InfoIcon className="h-4 w-4 text-muted-foreground" />
              </TooltipTrigger>
              <TooltipContent>
                <p>Absences validées dans la période</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      );
    }
    return name;
  };

  const calculateKPIs = (missions) => {
    const monthlyTotals = new Map<string, { revenue: number; days: number }>();

    missions.forEach(mission => {
      mission.mission_consultants?.forEach(mc => {
        mc.monthly_days?.forEach(md => {
          // Get the month-specific TJM from the monthly_days array
          const tjm = md.tjm ?? mc.daily_rate;
          const days = parseFloat(String(md.days).replace(',', '.'));
          const revenue = days * tjm;
          
          const monthKey = md.month;
          const current = monthlyTotals.get(monthKey) || { revenue: 0, days: 0 };
          
          console.log(`Month ${monthKey}:`, {
            consultant_tjm: mc.daily_rate,
            month_specific_tjm: md.tjm,
            used_tjm: tjm,
            days,
            revenue
          });

          monthlyTotals.set(monthKey, {
            revenue: current.revenue + revenue,
            days: current.days + days
          });
        });
      });
    });

    return {
      revenue: Array.from(monthlyTotals.values()).reduce((sum, v) => sum + v.revenue, 0),
      days: Array.from(monthlyTotals.values()).reduce((sum, v) => sum + v.days, 0)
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
      <div className="rounded-lg border overflow-x-auto">
        <Table className="w-full table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-[160px]">Recap</TableHead>
              {months.map((month) => (
                <TableHead key={month} className="text-right px-2 w-[60px]">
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
                    <TableCell key={i} className="px-2" />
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
                    <TableCell className="pl-8 truncate">
                      {renderMetricName(metric.name)}
                    </TableCell>
                    {metric.values.map((value, i) => (
                      <TableCell 
                        key={i} 
                        className="text-right px-2 text-sm"
                      >
                        {(metric.name === "varCum /cibleCA (en k€)" && i === metric.values.length - 1) 
                         ? "-" 
                         : (metric.name === "TJM" || metric.name === "TJM sur CRA") ? (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger className="cursor-help w-full text-right">
                                  {formatValue(value, metric.name)}
                                </TooltipTrigger>
                                <TooltipContent side="top" className="p-2 bg-[#443F95] text-white">
                                  <div className="text-xs">
                                    {i < 12 ? (
                                      <>
                                        <div className="font-bold mb-1">{metric.name} {months[i]}</div>
                                        <div>CA: {(kpiData?.cava?.[i] || 0).toLocaleString()}€</div>
                                        <div>Pipe: {((kpiData?.pipePondere?.[i] || 0) * 1000).toLocaleString()}€</div>
                                        {metric.name === "TJM sur CRA" ? (
                                          <>
                                            <div>Jours facturés: {Math.round((kpiData?.cava?.[i] || 0) / (value as number))}</div>
                                            <div>Jours facturés (avec pipe): {Math.round(((kpiData?.cava?.[i] || 0) + ((kpiData?.pipePondere?.[i] || 0) * 1000)) / (value as number))}</div>
                                            <div className="mt-1 pt-1 border-t border-gray-600">
                                              <span className="font-bold">Calcul {metric.name}:</span> {(kpiData?.cava?.[i] || 0).toLocaleString()}€ ÷ {
                                                new Date(year, i) < new Date() && kpiData?.monthlyCRADays?.[i] > 0
                                                  ? Math.round((kpiData?.cava?.[i] || 0) / (value as number))  // Use the calculated days for past months
                                                  : Math.round(((kpiData?.cava?.[i] || 0) + ((kpiData?.pipePondere?.[i] || 0) * 1000)) / (value as number)) // Use same days as TJM with pipe for current/future
                                              } jours = {value}€
                                            </div>
                                            <div className="mt-1 text-xs">
                                              <span className="font-bold">Note:</span> {new Date(year, i) < new Date() 
                                                ? <>Pour les mois passés, le calcul est basé sur les jours<br/>déclarés en CRA (missions facturables uniquement).</> 
                                                : <>Pour les mois futurs, le calcul utilise le TJM standard<br/> avec le même nombre de jours (avec pipe).</>
                                              }
                                            </div>
                                          </>
                                        ) : (
                                          <>
                                            <div>Jours facturés: {Math.round((kpiData?.cava?.[i] || 0) / (value as number))}</div>
                                            <div>Jours facturés (avec pipe): {Math.round(((kpiData?.cava?.[i] || 0) + ((kpiData?.pipePondere?.[i] || 0) * 1000)) / (value as number))}</div>
                                            <div className="mt-1 pt-1 border-t border-gray-600">
                                              <span className="font-bold">Calcul {metric.name} actuel:</span> {((kpiData?.cava?.[i] || 0) + ((kpiData?.pipePondere?.[i] || 0) * 1000)).toLocaleString()}€ ÷ {Math.round(((kpiData?.cava?.[i] || 0) + ((kpiData?.pipePondere?.[i] || 0) * 1000)) / (value as number))} = {value}€
                                            </div>
                                          </>
                                        )}
                                      </>
                                    ) : (
                                      <>
                                        <div className="font-bold">Total annuel</div>
                                        <div>CA: {(kpiData?.cava?.[12] || 0).toLocaleString()}€</div>
                                        <div>Pipe: {((kpiData?.pipePondere?.[12] || 0) * 1000).toLocaleString()}€</div>
                                        {metric.name === "TJM sur CRA" ? (
                                          <>
                                            <div>Jours facturés total: {Math.round((kpiData?.cava?.[12] || 0) / (value as number))}</div>
                                            <div>Jours facturés total (avec pipe): {Math.round(((kpiData?.cava?.[12] || 0) + ((kpiData?.pipePondere?.[12] || 0) * 1000)) / (value as number))}</div>
                                            <div className="mt-1 pt-1 border-t border-gray-600">
                                              <span className="font-bold">Calcul {metric.name}:</span> {(kpiData?.cava?.[12] || 0).toLocaleString()}€ ÷ {Math.round(((kpiData?.cava?.[12] || 0) + ((kpiData?.pipePondere?.[12] || 0) * 1000)) / (value as number))} jours = {value}€
                                            </div>
                                            <div className="mt-1 text-xs">
                                              <span className="font-bold">Note:</span> Le TJM sur CRA annuel est calculé comme un mélange des mois passés (basé sur CRA) et futurs (basé sur TJM standard avec pipe).
                                            </div>
                                          </>
                                        ) : (
                                          <>
                                            <div>Jours facturés total: {Math.round((kpiData?.cava?.[12] || 0) / (value as number))}</div>
                                            <div>Jours facturés total (avec pipe): {Math.round(((kpiData?.cava?.[12] || 0) + ((kpiData?.pipePondere?.[12] || 0) * 1000)) / (value as number))}</div>
                                            <div className="mt-1 pt-1 border-t border-gray-600">
                                              <span className="font-bold">Calcul {metric.name}:</span> {(kpiData?.cava?.[12] || 0).toLocaleString()}€ ÷ {Math.round(((kpiData?.cava?.[12] || 0) + ((kpiData?.pipePondere?.[12] || 0) * 1000)) / (value as number))} jours = {value}€
                                            </div>
                                            <div className="mt-1 text-xs">
                                              <span className="font-bold">Note:</span> Le taux annuel est calculé comme un mélange des mois passés (basé sur CRA) et futurs (basé sur le calcul standard).
                                            </div>
                                          </>
                                        )}
                                      </>
                                    )}
                                  </div>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          ) : metric.name === "Taux de facturation (hors pipe) sur CRA" ? (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger className="cursor-help w-full text-right">
                                  {formatValue(value, metric.name)}
                                </TooltipTrigger>
                                <TooltipContent side="top" className="p-2 bg-[#443F95] text-white w-72">
                                  <div className="text-xs">
                                    {i < 12 ? (
                                      <>
                                        <div className="font-bold mb-1">Détails pour {months[i]}</div>
                                        <div>Jours facturés: {Math.round((kpiData?.cava?.[i] || 0) / (kpiData?.tjm?.[i] || 1))}</div>
                                        
                                        {new Date(year, i) < new Date() ? (
                                          // For past months, show CRA reported days
                                          <>
                                            <div>Total jours reportés en CRA: 
                                              {kpiData?.monthlyCRADays?.[i] || 0}
                                            </div>
                                            <div className="mt-1 font-semibold">
                                              Basé sur les jours reportés en CRA (missions facturables)
                                            </div>
                                            <div className="pt-1 border-t border-gray-600 mt-1">
                                              <span className="font-bold">Calcul:</span> {Math.round((kpiData?.cava?.[i] || 0) / (kpiData?.tjm?.[i] || 1))} jours facturés ÷ {kpiData?.monthlyCRADays?.[i] || 1} jours reportés en CRA = {value}%
                                            </div>
                                          </>
                                        ) : (
                                          // For future months, show the same as hors pipe
                                          <>
                                            <div>Total jours disponibles: {Math.round((kpiData?.workingDays?.[i] || 20) * (
                                              teamId ? (kpiData?.nbCollabReel?.[i] || 0) : Math.max(0, (kpiData?.nbCollabReel?.[i] || 0) - 3)
                                            ) - (kpiData?.absenceDays?.[i] || 0))}</div>
                                            <div className="mt-1 font-semibold">
                                              Utilise le même calcul que le taux de facturation hors pipe
                                            </div>
                                            <div className="pt-1 border-t border-gray-600 mt-1">
                                              <span className="font-bold">Calcul:</span> {Math.round((kpiData?.cava?.[i] || 0) / (kpiData?.tjm?.[i] || 1))} jours facturés ÷ {Math.round((kpiData?.workingDays?.[i] || 20) * (
                                              teamId ? (kpiData?.nbCollabReel?.[i] || 0) : Math.max(0, (kpiData?.nbCollabReel?.[i] || 0) - 3)
                                            ) - (kpiData?.absenceDays?.[i] || 0))} jours disponibles = {value}%
                                            </div>
                                          </>
                                        )}
                                        
                                        <div className="mt-1">
                                          <span className="font-bold">Note:</span> {new Date(year, i) < new Date() ? 
                                            "Utilise les jours reportés des missions facturables en CRA" : 
                                            "Les mois futurs utilisent le même calcul que le taux de facturation hors pipe"}
                                        </div>
                                      </>
                                    ) : (
                                      <>
                                        <div className="font-bold">Total annuel</div>
                                        <div>Jours facturés: {Math.round((kpiData?.cava?.[12] || 0) / (kpiData?.tjm?.[12] || 1))}</div>
                                        <div>Mélange de jours CRA et jours disponibles calculés</div>
                                        <div className="pt-1 border-t border-gray-600 mt-1">
                                          <span className="font-bold">Note:</span> Le taux annuel est calculé comme un mélange des mois passés (basé sur CRA) et futurs (basé sur le calcul standard).
                                        </div>
                                      </>
                                    )}
                                  </div>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          ) : metric.name === "Taux de facturation hors pipe" ? (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger className="cursor-help w-full text-right">
                                  {formatValue(value, metric.name)}
                                </TooltipTrigger>
                                <TooltipContent side="top" className="p-2 bg-[#443F95] text-white w-72">
                                  <div className="text-xs">
                                    {i < 12 ? (
                                      <>
                                        <div className="font-bold mb-1">Détails pour {months[i]}</div>
                                        <div>Jours facturés: {Math.round((kpiData?.cava?.[i] || 0) / (kpiData?.tjm?.[i] || 1))}</div>
                                        <div>Jours disponibles: {Math.round((kpiData?.workingDays?.[i] || 20) * (
                                          teamId ? (kpiData?.nbCollabReel?.[i] || 0) : Math.max(0, (kpiData?.nbCollabReel?.[i] || 0) - 3)
                                        ) - (kpiData?.absenceDays?.[i] || 0))}</div>
                                        <div className="mt-1 font-semibold">Taux de facturation hors absences et AF</div>
                                        <div className="pt-1 border-t border-gray-600 mt-1">
                                          <span className="font-bold">Calcul:</span> {Math.round((kpiData?.cava?.[i] || 0) / (kpiData?.tjm?.[i] || 1))} jours facturés ÷ {Math.round((kpiData?.workingDays?.[i] || 20) * (
                                          teamId ? (kpiData?.nbCollabReel?.[i] || 0) : Math.max(0, (kpiData?.nbCollabReel?.[i] || 0) - 3)
                                        ) - (kpiData?.absenceDays?.[i] || 0))} jours disponibles = {(Math.round((kpiData?.cava?.[i] || 0) / (kpiData?.tjm?.[i] || 1)) / Math.round((kpiData?.workingDays?.[i] || 20) * (
                                          teamId ? (kpiData?.nbCollabReel?.[i] || 0) : Math.max(0, (kpiData?.nbCollabReel?.[i] || 0) - 3)
                                        ) - (kpiData?.absenceDays?.[i] || 0)) * 100).toFixed(1)}%
                                        </div>
                                      </>
                                    ) : (
                                      <>
                                        <div className="font-bold">Total annuel</div>
                                        <div>Jours facturés: {Math.round((kpiData?.cava?.[12] || 0) / (kpiData?.tjm?.[12] || 1))}</div>
                                        <div>Jours disponibles: {Math.round((kpiData?.workingDays?.[12] || 252) * (
                                          teamId ? (kpiData?.nbCollabReel?.[12] || 0) : Math.max(0, (kpiData?.nbCollabReel?.[12] || 0) - 3)
                                        ) - (kpiData?.absenceDays?.[12] || 0))}</div>
                                        <div className="pt-1 border-t border-gray-600 mt-1">
                                          <span className="font-bold">Note:</span> Devrait être un mélange pondéré des mois passés (basé sur CRA) et futurs (calcul standard)
                                        </div>
                                      </>
                                    )}
                                  </div>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          ) : metric.name === "CA%" ? (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger className="cursor-help w-full text-right">
                                  {formatValue(value, metric.name)}
                                </TooltipTrigger>
                                <TooltipContent side="top" className="p-2 bg-[#443F95] text-white">
                                  <div className="text-xs">
                                    {i < 12 ? (
                                      <>
                                        <div className="font-bold mb-1">Détails pour {months[i]}</div>
                                        <div>CA: {(kpiData?.caCible?.[i] || 0).toLocaleString()}€</div>
                                        <div>CAVA: {(kpiData?.cava?.[i] || 0).toLocaleString()}€</div>
                                        <div className="mt-1 font-semibold">Taux de productivité (CAVA / CA Cible)</div>
                                        <div className="pt-1 border-t border-gray-600 mt-1">
                                          <span className="font-bold">Calcul:</span> {(kpiData?.cava?.[i] || 0).toLocaleString()}€ ÷ {(kpiData?.caCible?.[i] || 0).toLocaleString()}€ = {value}%
                                        </div>
                                      </>
                                    ) : (
                                      <>
                                        <div className="font-bold">Total annuel</div>
                                        <div>CA: {(kpiData?.caCible?.[12] || 0).toLocaleString()}€</div>
                                        <div>CAVA: {(kpiData?.cava?.[12] || 0).toLocaleString()}€</div>
                                        <div className="pt-1 border-t border-gray-600 mt-1">
                                          <span className="font-bold">Calcul:</span> {(kpiData?.cava?.[12] || 0).toLocaleString()}€ ÷ {(kpiData?.caCible?.[12] || 0).toLocaleString()}€ = {value}%
                                        </div>
                                      </>
                                    )}
                                  </div>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          ) : metric.name === "Taux de prod" ? (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger className="cursor-help w-full text-right">
                                  {formatValue(value, metric.name)}
                                </TooltipTrigger>
                              </Tooltip>
                            </TooltipProvider>
                          ) : React.isValidElement(formatValue(value, metric.name)) 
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