import { ForecastData, MissionConsultant, ConsultantWithMissions } from "@/lib/forecast";
import { EmptyState } from "./EmptyState";
import { useState } from "react";
import TableSkeleton from "./TableSkeleton";
import React from "react";

interface Mission {
  id: string;
  label: string;
  tjm: number;
  client: {
    name: string;
  };
}

interface ForecastViewProps {
  data: ForecastData | null;
  year: number;
  isLoading?: boolean;
  error?: Error | null;
}

interface TeamViewProps extends ForecastViewProps {
  expandedConsultants: string[];
  onToggleConsultant: (id: string) => void;
}

interface AllForecastViewProps extends ForecastViewProps {
  selectedTeam: string;
  selectedTeamName?: string;
}

function MissionTable({ missions, year }: { missions: MissionConsultant[], year: number }) {
  console.log('MissionTable props:', { missions, year });

  const months = [
    "Janv.", "Fév.", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Aout", "Sept.", "Oct.", "Nov.", "Dec."
  ];

  return (
    <table className="w-full">
      <thead>
        <tr className="border-b">
          <th className="text-left p-4">Missions</th>
          <th className="text-right p-4">TJM</th>
          {months.map(month => (
            <th key={month} className="text-right p-4">{month}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {missions.map(mission => {
          console.log('Processing mission:', mission);
          return (
            <tr key={mission.id} className="border-b">
              <td className="p-4">{mission.mission.label}</td>
              <td className="text-right p-4">{mission.mission.tjm}€</td>
              {months.map((_, index) => {
                const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
                const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
                return (
                  <td key={monthStr} className="text-right p-4">
                    {days || '-'}
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function PersonalForecastView({ data, year, isLoading, error }: ForecastViewProps) {
  if (isLoading) return <div></div>;
  if (error) return <div>Error loading forecast: {(error as Error).message}</div>;
  if (!data) return <EmptyState message="Données non disponibles" />;
  if (!data.consultants?.[0]?.missions?.length) {
    return <EmptyState message="Aucune mission pour cette année" />;
  }

  return <MissionTable missions={data.consultants[0].missions} year={year} />;
}

export function AllForecastView({ data, year, isLoading, error, selectedTeam, selectedTeamName }: AllForecastViewProps) {
  const [expandedConsultants, setExpandedConsultants] = useState<string[]>([]);
  
  if (isLoading) return <TableSkeleton />;
  if (error) return <div>Error loading forecast: {(error as Error).message}</div>;
  if (!data?.consultants?.length) {
    return <EmptyState message="Aucune mission pour cette année" />;
  }

  // Filter consultants by team name (lowercase comparison)
  const filteredConsultants = selectedTeam === "all" 
    ? data.consultants
    : data.consultants.filter(consultant => {
        console.log('Filtering consultant:', { consultant, selectedTeamName });
        return consultant.team?.toLowerCase() === selectedTeamName;
      });

  if (!filteredConsultants.length) {
    return <EmptyState message="Aucun consultant dans cette équipe" />;
  }

  const toggleConsultant = (id: string) => {
    setExpandedConsultants(prev => 
      prev.includes(id) ? prev.filter(cid => cid !== id) : [...prev, id]
    );
  };

  return (
    <table className="w-full">
      <thead>
        <tr className="border-b">
          <th className="text-left p-4">Consultant</th>
          <th className="text-right p-4">Tx Prod hors pipe</th>
          <th className="text-right p-4">Tx Factu hors pipe</th>
          <th className="text-right p-4">Tx Factu avec pipe</th>
        </tr>
      </thead>
      <tbody>
        {filteredConsultants.map(consultant => (
          <React.Fragment key={consultant.id}>
            <tr className="border-b hover:bg-gray-50">
              <td className="p-4">
                <button 
                  onClick={() => toggleConsultant(consultant.id)}
                  className="flex items-center gap-2"
                >
                  {expandedConsultants.includes(consultant.id) ? '▼' : '▶'}
                  {consultant.full_name}
                </button>
              </td>
              <td className="text-right p-4">{consultant.metrics.productionRate.toFixed(2)}%</td>
              <td className="text-right p-4">{consultant.metrics.billingRateExclPipe.toFixed(2)}%</td>
              <td className="text-right p-4">{consultant.metrics.billingRateInclPipe.toFixed(2)}%</td>
            </tr>
            {expandedConsultants.includes(consultant.id) && (
              <tr>
                <td colSpan={4} className="bg-gray-50 p-4">
                  <MissionTable 
                    missions={consultant.missions} 
                    year={year}
                  />
                </td>
              </tr>
            )}
          </React.Fragment>
        ))}
      </tbody>
    </table>
  );
}

export function TeamForecastView({ data, year, isLoading, error, expandedConsultants, onToggleConsultant }: TeamViewProps) {
  if (isLoading) return <div></div>;
  if (error) return <div>Error loading forecast: {(error as Error).message}</div>;
  if (!data?.consultants?.length) {
    return <EmptyState message="Aucune mission d'équipe pour cette année" />;
  }

  const months = [
    "Janv.", "Fév.", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Aout", "Sept.", "Oct.", "Nov.", "Dec."
  ];

  return (
    <table className="w-full">
      <thead>
        <tr className="border-b">
          <th className="text-left p-4">Consultant</th>
          <th className="text-right p-4">TJM Moyen</th>
          {months.map(month => (
            <th key={month} className="text-right p-4">{month}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {data.consultants.map(consultant => {
          // Calculate monthly totals
          const monthlyTotals = months.map((_, index) => {
            const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
            return consultant.missions.reduce((total, mission) => {
              const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
              return total + days;
            }, 0);
          });

          // Calculate average TJM
          const avgTjm = consultant.missions.reduce((sum, m) => sum + m.mission.tjm, 0) / 
            (consultant.missions.length || 1);

          return (
            <>
              <tr key={consultant.id} className="border-b hover:bg-gray-50">
                <td className="p-4">
                  <button 
                    onClick={() => onToggleConsultant(consultant.id)}
                    className="flex items-center gap-2"
                  >
                    {expandedConsultants.includes(consultant.id) ? '▼' : '▶'}
                    {consultant.full_name}
                  </button>
                </td>
                <td className="text-right p-4">{Math.round(avgTjm)}€</td>
                {monthlyTotals.map((total, index) => (
                  <td key={index} className="text-right p-4">
                    {total || '-'}
                  </td>
                ))}
              </tr>
              {expandedConsultants.includes(consultant.id) && (
                <tr>
                  <td colSpan={14} className="bg-gray-50 p-4">
                    <MissionTable 
                      missions={consultant.missions} 
                      year={year}
                    />
                  </td>
                </tr>
              )}
            </>
          );
        })}
      </tbody>
    </table>
  );
} 