import React, { useMemo } from 'react';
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
import { TeamFilter } from "./TeamFilter";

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
    ],
  },
];

const months = ["Janv.", "Fév.", "Mars", "Avril", "Mai", "Juin", "Juillet", "Aout", "Sept.", "Oct.", "Nov.", "Dec.", "Total"];

export function KPITable() {
  const [selectedTeam, setSelectedTeam] = useState<string | null>(null);
  const { isSelecting, selectedRows, handleRowSelection } = useGraphSelection();
  const { data: kpiData, isLoading } = useKPIData(selectedTeam);
  
  const [expandedGroups, setExpandedGroups] = useState<string[]>(
    kpiGroups.map(group => group.title)
  );

  // Update the kpiGroups with dynamic data
  const updatedKpiGroups = useMemo(() => {
    if (!kpiData) return kpiGroups;

    return kpiGroups.map(group => {
      if (group.title === "Collaborateurs") {
        return {
          ...group,
          metrics: group.metrics.map(metric => {
            if (metric.name === "NB Collab Cible") {
              return {
                ...metric,
                values: kpiData.nbCollabCible,
                highlight: true
              };
            }
            if (metric.name === "NB Collab Réel") {
              return {
                ...metric,
                values: kpiData.nbCollabReel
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
              return {
                ...metric,
                values: kpiData.revenueCLT
              };
            }
            return metric;
          })
        };
      }
      if (group.title === "Temps") {
        return {
          ...group,
          metrics: group.metrics.map(metric => {
            if (metric.name === "TJM") {
              return {
                ...metric,
                values: kpiData.tjm,
                highlight: true
              };
            }
            if (metric.name === "Jours travaillables") {
              return {
                ...metric,
                values: kpiData.workingDays
              };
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
              return {
                ...metric,
                values: kpiData?.caCible || metric.values,
                highlight: true
              };
            }
            if (metric.name === "CAVA") {
              return {
                ...metric,
                values: kpiData?.cava || metric.values
              };
            }
            if (metric.name === "CA%") {
              // Calculate percentage with null checks
              const percentages = (kpiData?.cava || []).map((cava, index) => {
                const target = (kpiData?.caCible || [])[index];
                return target ? Math.round((cava / target) * 100) : 0;
              });
              return {
                ...metric,
                values: percentages.length ? percentages : metric.values
              };
            }
            return metric;
          })
        };
      }
      return group;
    });
  }, [kpiData]);

  const toggleGroup = (title: string) => {
    if (!isSelecting) {
      setExpandedGroups(prev => 
        prev.includes(title) 
          ? prev.filter(t => t !== title)
          : [...prev, title]
      );
    }
  };

  const formatValue = (value: number | string) => {
    if (typeof value === "number") {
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
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger>
                <InfoIcon className="h-4 w-4 text-muted-foreground" />
              </TooltipTrigger>
              <TooltipContent>
                <p>Je n'ai pas compris ce calcul @Enzo</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      );
    }
    if (name === "CA Cible") {
      return (
        <div className="flex items-center gap-2">
          <span className="text-red-500 font-medium">{name}</span>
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

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="flex justify-end">
          <TeamFilter 
            selectedTeam={selectedTeam} 
            onTeamChange={setSelectedTeam} 
          />
        </div>
        <div className="border rounded-lg p-8 flex items-center justify-center">
          <div className="text-muted-foreground">Chargement des données...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <TeamFilter 
          selectedTeam={selectedTeam} 
          onTeamChange={setSelectedTeam} 
        />
      </div>
      <div className="border rounded-lg">
        <Table className="kpi-table">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-[250px]">Recap</TableHead>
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
                  className={`
                    hover:bg-muted/50
                    ${!isSelecting ? 'cursor-pointer' : ''}
                    ${selectedRows.includes(group.title) ? 'selected' : ''}
                  `}
                  onClick={() => toggleGroup(group.title)}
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
                      ${metric.highlight ? "bg-muted/50" : ""}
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
                        {formatValue(value)}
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