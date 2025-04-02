import { ForecastData, MissionConsultant, ConsultantWithMissions } from "@/lib/forecast";
import { EmptyState } from "./EmptyState";
import { useState } from "react";
import TableSkeleton from "./TableSkeleton";
import React from "react";
import { useAbsences } from "@/hooks/useAbsences";
import { ConsultantDetailsModal } from "./ConsultantDetailsModal";

interface Mission {
  id: string;
  label: string;
  tjm: number;
  client: {
    name: string;
  };
}

interface Absence {
  id: string;
  user_id: string;
  type: string;
  start_date: string;
  end_date: string;
  half_day?: string;
  days_count: number;
  status: string;
  dates_list: string[];
  dates_with_values?: { date: string; days: number }[];
}

interface ForecastViewProps {
  data: ForecastData | null;
  year: number;
  isLoading?: boolean;
  error?: Error | null;
}

interface TeamViewProps extends ForecastViewProps {
  // No need for expandedConsultants and onToggleConsultant anymore
}

interface AllForecastViewProps extends ForecastViewProps {
  selectedTeam: string;
  selectedTeamName?: string;
}

function MissionTable({ missions, year }: { missions: MissionConsultant[], year: number }) {
  const months = [
    "Janv.", "Fév.", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Aout", "Sept.", "Oct.", "Nov.", "Dec."
  ];

  // Get user_id from the consultant data
  const { data: absences } = useAbsences(year, undefined);

  // Calculate absence days per month
  const absenceDays = months.map((_, index) => {
    const month = index + 1;
    const monthStr = `${year}-${String(month).padStart(2, '0')}`;

    return absences?.reduce((total, absence) => {
      // Use dates_with_values field if available
      if (absence.dates_with_values?.length) {
        return total + absence.dates_with_values
          .filter(item => item.date.startsWith(monthStr))
          .reduce((sum, item) => sum + item.days, 0);
      }
      
      // Fallback to old calculation method
      // Generate dates list between start and end date
      const dates = [];
      const currentDate = new Date(absence.start_date);
      const endDate = new Date(absence.end_date);
      
      while (currentDate <= endDate) {
        dates.push(currentDate.toISOString().split('T')[0]);
        currentDate.setDate(currentDate.getDate() + 1);
      }

      // Count days in this month
      const daysInMonth = dates.filter(date => 
        date.startsWith(monthStr)
      ).length;

      if (daysInMonth > 0) {
        // If this is the last date and it's a half day
        const isLastDayInMonth = dates
          .filter(date => date.startsWith(monthStr))
          .includes(dates[dates.length - 1]);

        if (isLastDayInMonth && absence.half_day) {
          return total + daysInMonth - 0.5;
        }
        return total + daysInMonth;
      }
      return total;
    }, 0) || 0;
  });

  return (
    <table className="w-full">
      <thead>
        <tr className="border-b">
          <th className="text-left p-4">Missions / Absences</th>
          <th className="text-right p-4">TJM</th>
          {months.map(month => (
            <th key={month} className="text-right p-4">{month}</th>
          ))}
        </tr>
      </thead>
      <tbody>
          {/* Add Absences row */}
          <tr className="border-b bg-gray-50">
          <td className="p-4 font-medium">Absences</td>
          <td className="text-right p-4">-</td>
          {absenceDays.map((days, index) => (
            <td key={index} className="text-right p-4">
              {days > 0 ? days : '-'}
            </td>
          ))}
        </tr>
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
  const [selectedConsultant, setSelectedConsultant] = useState<ConsultantWithMissions | null>(null);
  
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

  const handleConsultantClick = (consultant: ConsultantWithMissions) => {
    setSelectedConsultant(consultant);
  };

  const handleCloseModal = () => {
    setSelectedConsultant(null);
  };

  return (
    <>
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
            <tr 
              key={consultant.id} 
              className="border-b hover:bg-gray-50 cursor-pointer"
              onClick={() => handleConsultantClick(consultant)}
            >
              <td className="p-4">
                <div className="flex items-center gap-2">
                  {consultant.full_name}
                </div>
              </td>
              <td className="text-right p-4">{consultant.metrics.productionRate.toFixed(2)}%</td>
              <td className="text-right p-4">{consultant.metrics.billingRateExclPipe.toFixed(2)}%</td>
              <td className="text-right p-4">{consultant.metrics.billingRateInclPipe.toFixed(2)}%</td>
            </tr>
          ))}
        </tbody>
      </table>

      <ConsultantDetailsModal 
        consultant={selectedConsultant}
        year={year}
        isOpen={selectedConsultant !== null} 
        onClose={handleCloseModal}
      />
    </>
  );
}

export function TeamForecastView({ data, year, isLoading, error }: TeamViewProps) {
  const [selectedConsultant, setSelectedConsultant] = useState<ConsultantWithMissions | null>(null);
  
  if (isLoading) return <div></div>;
  if (error) return <div>Error loading forecast: {(error as Error).message}</div>;
  if (!data?.consultants?.length) {
    return <EmptyState message="Aucune mission d'équipe pour cette année" />;
  }

  const months = [
    "Janv.", "Fév.", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Aout", "Sept.", "Oct.", "Nov.", "Dec."
  ];

  const handleConsultantClick = (consultant: ConsultantWithMissions) => {
    setSelectedConsultant(consultant);
  };

  const handleCloseModal = () => {
    setSelectedConsultant(null);
  };

  return (
    <>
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

            // Calculate average TJM - exclude missions with TJM = 0
            const missionsWithTjm = consultant.missions.filter(m => m.mission.tjm > 0);
            const avgTjm = missionsWithTjm.length > 0 
              ? missionsWithTjm.reduce((sum, m) => sum + m.mission.tjm, 0) / missionsWithTjm.length
              : 0;

            return (
              <tr key={consultant.id} className="border-b hover:bg-gray-50 cursor-pointer" onClick={() => handleConsultantClick(consultant)}>
                <td className="p-4">
                  <div className="flex items-center gap-2">
                    {consultant.full_name}
                  </div>
                </td>
                <td className="text-right p-4">{Math.round(avgTjm)}€</td>
                {monthlyTotals.map((total, index) => (
                  <td key={index} className="text-right p-4">
                    {total || '-'}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>

      <ConsultantDetailsModal 
        consultant={selectedConsultant}
        year={year}
        isOpen={selectedConsultant !== null} 
        onClose={handleCloseModal}
      />
    </>
  );
} 