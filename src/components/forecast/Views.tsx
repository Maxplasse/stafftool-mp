import { ForecastData, ConsultantWithMissions } from "@/lib/forecast";
import { EmptyState } from "./EmptyState";
import { useState, useEffect, useMemo } from "react";
import TableSkeleton from "./TableSkeleton";
import React from "react";
import { useAbsences } from "@/hooks/useAbsences";
import { ConsultantDetailsModal } from "./ConsultantDetailsModal";
import { supabase } from "@/integrations/supabase/client";
import { useForecastData } from "@/hooks/useForecastData";
import { getWorkingDaysInMonth } from "@/lib/utils/holidays";

interface Mission {
  id: string;
  label: string;
  tjm: number;
  client: {
    name: string;
  };
}

interface MissionConsultant {
  id: string;
  mission: {
    id: string;
    label: string;
    tjm: number;
    type: 'billable' | 'internal' | 'other';
    client: {
      name: string;
    };
  };
  monthly_days: Array<{
    month: string;
    days: number;
  }>;
  status?: string;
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
  selectedMonth: number;
  onMonthChange: (month: number) => void;
}

interface AllForecastViewProps extends ForecastViewProps {
  selectedTeam: string;
  selectedTeamName?: string;
  selectedMonth: number;
  onMonthChange: (month: number) => void;
}

// Add type for the mission data from Supabase
interface MissionConsultantData {
  id: string;
  mission_id: string;
  consultant_id: string;
  monthly_days: Array<{ month: string; days: number; }>;
  daily_rate: number;
  missions: {
    id: string;
    label: string;
    client_id: string;
    type: string;
  };
}

function MissionTable({ missions, year }: { missions: MissionConsultant[], year: number }) {
  const months = [
    "Janv.", "Fév.", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Aout", "Sept.", "Oct.", "Nov.", "Dec."
  ];

  // Get user_id from the consultant data
  const { data: absences } = useAbsences(year, undefined, undefined, "approved");

  // Sort missions: billable first (grouped by client), then internal
  const sortedMissions = useMemo(() => {
    // First separate missions by type
    const billableMissions = missions.filter(m => m.mission.type === 'billable');
    const internalMissions = missions.filter(m => m.mission.type === 'internal');
    const otherMissions = missions.filter(m => m.mission.type !== 'billable' && m.mission.type !== 'internal');
    
    // Group billable missions by client
    const clientGroups: Record<string, MissionConsultant[]> = {};
    
    billableMissions.forEach(mission => {
      const clientName = mission.mission.client?.name || 'Unnamed Client';
      if (!clientGroups[clientName]) {
        clientGroups[clientName] = [];
      }
      clientGroups[clientName].push(mission);
    });
    
    // Flatten the grouped billable missions
    const sortedBillableMissions = Object.values(clientGroups).flat();
    
    // Combine all mission types in the desired order
    return [...sortedBillableMissions, ...internalMissions, ...otherMissions];
  }, [missions]);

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

  // Calculate metrics for each month
  const workingDays = Array(12).fill(0).map((_, index) => 
    getWorkingDaysInMonth(year, index)
  );
  
  // Calculate total days declared per month (all missions)
  const totalDaysDeclared = Array(12).fill(0).map((_, index) => {
    const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
    return sortedMissions.reduce((total, mission) => {
      const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
      return total + days;
    }, 0);
  });
  
  // Calculate billable days per month (excluding internal missions)
  const totalDaysBilled = Array(12).fill(0).map((_, index) => {
    const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
    return sortedMissions
      .filter(mission => mission.mission.type === 'billable')
      .reduce((total, mission) => {
        const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
        return total + days;
      }, 0);
  });
  
  // Calculate billable days per month (including all billable missions, both signed and pipeline)
  const totalBillableDaysWithPipe = Array(12).fill(0).map((_, index) => {
    const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
    return sortedMissions
      .filter(mission => mission.mission.type === 'billable')
      .reduce((total, mission) => {
        const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
        return total + days;
      }, 0);
  });
  
  // Calculate inter-contract days
  const intercontractDays = workingDays.map((days, index) => {
    return Math.max(0, days - totalDaysDeclared[index] - absenceDays[index]);
  });
  
  // Calculate staffing rate (excluding pipeline)
  const staffingRate = workingDays.map((days, index) => {
    // Debug log to verify absence days
    console.log(`DEBUG - Staffing rate calculation for month ${index + 1}:`, {
      workingDays: days,
      absenceDays: absenceDays[index],
      adjustedWorkingDays: Math.max(0, days - absenceDays[index])
    });
    
    // Adjust working days by subtracting absence days
    const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
    return adjustedWorkingDays > 0 ? ((totalDaysDeclared[index]) / adjustedWorkingDays) * 100 : 0;
  });
  
  // Calculate billing rate (including pipeline)
  const billingRateWithPipe = workingDays.map((days, index) => {
    // Adjust working days by subtracting absence days for consistent calculation
    const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
    return adjustedWorkingDays > 0 ? (totalBillableDaysWithPipe[index] / adjustedWorkingDays) * 100 : 0;
  });
  
  // Calculate billing rate (excluding pipeline)
  const billingRateWithoutPipe = workingDays.map((days, index) => {
    // Adjust working days by subtracting absence days for consistent calculation
    const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
    return adjustedWorkingDays > 0 ? (totalDaysBilled[index] / adjustedWorkingDays) * 100 : 0;
  });
  
  // Calculate invoicing rate (excluding pipeline)
  const invoicingRateWithoutPipe = workingDays.map((days, index) => {
    return days > 0 ? (totalDaysBilled[index] / (days - absenceDays[index])) * 100 : 0;
  });
  
  // Calculate invoicing rate (including pipeline)
  const invoicingRateWithPipe = workingDays.map((days, index) => {
    return days > 0 ? (totalBillableDaysWithPipe[index] / (days - absenceDays[index])) * 100 : 0;
  });

  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b">
          <th className="text-left p-2.5">Missions / Absences</th>
          <th className="text-right p-2.5">TJM</th>
          {months.map(month => (
            <th key={month} className="text-right p-2.5">{month}</th>
          ))}
        </tr>
      </thead>
      <tbody>
          {/* Add Absences row */}
          <tr className="border-b bg-gray-50">
          <td className="p-2.5 font-medium">Absences</td>
          <td className="text-right p-2.5">-</td>
          {absenceDays.map((days, index) => (
            <td key={index} className="text-right p-2.5">
              {days > 0 ? days : '-'}
            </td>
          ))}
        </tr>
        {sortedMissions.map(mission => {
          const isPipeline = mission.status === 'pipeline';
          return (
            <tr key={mission.id} className={`border-b ${isPipeline ? 'bg-blue-50' : ''}`}>
              <td className="p-2.5 max-w-[220px] break-words">
                <div className="flex items-center gap-2">
                  <span>{mission.mission.label}</span>
                  {isPipeline && (
                    <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-blue-100 text-blue-800">
                      Pipeline
                    </span>
                  )}
                  <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${
                    mission.mission.type === 'billable' 
                      ? 'bg-green-100 text-green-800' 
                      : 'bg-gray-100 text-gray-800'
                  }`}>
                    {mission.mission.type === 'billable' ? 'Facturable' : 'Interne'}
                  </span>
                </div>
              </td>
              <td className="text-right p-2.5">{mission.mission.tjm}€</td>
              {months.map((_, index) => {
                const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
                const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
                return (
                  <td key={monthStr} className="text-right p-2.5">
                    {days || '-'}
                  </td>
                );
              })}
            </tr>
          );
        })}
        
        {/* Metrics section with separator */}
        <tr className="border-b bg-blue-100">
          <td colSpan={14} className="py-1.5 px-2.5 font-semibold text-blue-800">Métriques</td>
        </tr>
        
        {/* Metrics rows */}
        <tr className="border-b hover:bg-gray-50">
          <td className="p-2.5 font-medium">Jours ouvrés</td>
          <td className="text-right p-2.5">-</td>
          {workingDays.map((days, i) => (
            <td key={i} className="text-right p-2.5">{days}</td>
          ))}
        </tr>
        <tr className="border-b hover:bg-gray-50">
          <td className="p-2.5 font-medium">Jours déclarés</td>
          <td className="text-right p-2.5">-</td>
          {totalDaysDeclared.map((days, i) => (
            <td key={i} className="text-right p-2.5">{days.toFixed(1)}</td>
          ))}
        </tr>
        <tr className="border-b hover:bg-gray-50">
          <td className="p-2.5 font-medium">Jours facturés</td>
          <td className="text-right p-2.5">-</td>
          {totalDaysBilled.map((days, i) => (
            <td key={i} className="text-right p-2.5">{days.toFixed(1)}</td>
          ))}
        </tr>
        <tr className="border-b hover:bg-gray-50">
          <td className="p-2.5 font-medium">Absences</td>
          <td className="text-right p-2.5">-</td>
          {absenceDays.map((days, i) => (
            <td key={i} className="text-right p-2.5">{days > 0 ? days.toFixed(1) : '-'}</td>
          ))}
        </tr>
        <tr className="border-b hover:bg-gray-50">
          <td className="p-2.5 font-medium">Inter-contrat</td>
          <td className="text-right p-2.5">-</td>
          {intercontractDays.map((days, i) => (
            <td key={i} className="text-right p-2.5">{days.toFixed(1)}</td>
          ))}
        </tr>
        <tr className="border-b hover:bg-gray-50">
          <td className="p-2.5 font-medium">Taux de staffing</td>
          <td className="text-right p-2.5">-</td>
          {staffingRate.map((rate, i) => (
            <td key={i} className="text-right p-2.5">{rate.toFixed(1)}%</td>
          ))}
        </tr>
        <tr className="border-b hover:bg-gray-50">
          <td className="p-2.5 font-medium">Taux de facturation (hors pipe)</td>
          <td className="text-right p-2.5">-</td>
          {billingRateWithoutPipe.map((rate, i) => (
            <td key={i} className="text-right p-2.5">{rate.toFixed(1)}%</td>
          ))}
        </tr>
        <tr className="border-b hover:bg-gray-50">
          <td className="p-2.5 font-medium">Taux de facturation (avec pipe)</td>
          <td className="text-right p-2.5">-</td>
          {billingRateWithPipe.map((rate, i) => (
            <td key={i} className="text-right p-2.5">{rate.toFixed(1)}%</td>
          ))}
        </tr>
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

  // Sort missions: billable first, then internal
  // Group billable missions by client
  const missions = data.consultants[0].missions as MissionConsultant[];
  
  // Debug mission types
  console.log('Mission types in Personal Forecast:', 
    missions.map(m => ({
      label: m.mission.label,
      type: m.mission.type,
      client: m.mission.client?.name,
      status: m.status
    }))
  );

  // First, separate missions by type
  const billableMissions = missions.filter(m => m.mission.type === 'billable');
  const internalMissions = missions.filter(m => m.mission.type !== 'billable');
  
  // Group billable missions by client
  const clientGroups: Record<string, MissionConsultant[]> = {};
  
  billableMissions.forEach(mission => {
    const clientName = mission.mission.client?.name || 'Sans client';
    if (!clientGroups[clientName]) {
      clientGroups[clientName] = [];
    }
    clientGroups[clientName].push(mission);
  });
  
  // Flatten the grouped billable missions
  const flattenedBillableMissions = Object.values(clientGroups).flat();
  
  // Combine the flattened billable missions with internal missions
  const sortedMissions = [...flattenedBillableMissions, ...internalMissions];

  return <MissionTable missions={sortedMissions} year={year} />;
}

export function AllForecastView({ 
  data, 
  year, 
  isLoading, 
  error, 
  selectedTeam, 
  selectedTeamName,
  selectedMonth,
  onMonthChange = () => {}
}: AllForecastViewProps) {
  const [selectedConsultant, setSelectedConsultant] = useState<ConsultantWithMissions | null>(null);
  const [missionsCountMap, setMissionsCountMap] = useState<Record<string, number>>({});
  const [absenceDaysMap, setAbsenceDaysMap] = useState<Record<string, number>>({});
  const [productionRates, setProductionRates] = useState<Record<string, number>>({});
  const [invoicingRatesExclPipe, setInvoicingRatesExclPipe] = useState<Record<string, number>>({});
  const [invoicingRatesInclPipe, setInvoicingRatesInclPipe] = useState<Record<string, number>>({});
  
  // Month names for the dropdown
  const months = [
    "Tous les mois", "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"
  ];
  
  // Fetch missions count and absence days for each consultant
  useEffect(() => {
    const fetchConsultantData = async () => {
      if (!data?.consultants?.length) return;
      
      // Initialize empty maps
      const missionsCount: Record<string, number> = {};
      const absenceDays: Record<string, number> = {};
      const productionRates: Record<string, number> = {};
      const invoicingRatesExclPipe: Record<string, number> = {};
      const invoicingRatesInclPipe: Record<string, number> = {};
      
      // Create a lookup map for all consultants to use throughout the function
      const consultantsByStringId = new Map();
      data.consultants.forEach(c => {
        const stringId = c.id.toString();
        consultantsByStringId.set(stringId, c);
      });
      
      console.log("DEBUG - consultant ID handling:", {
        uniqueConsultantCount: consultantsByStringId.size,
        firstFewConsultants: [...consultantsByStringId.entries()].slice(0, 3).map(([id, c]) => ({
          id,
          name: c.full_name
        }))
      });
      
      // Calculate working days for the selected month or year
      let workingDaysInPeriod = 0;
      
      if (selectedMonth > 0) {
        // For a specific month, calculate working days
        const daysInMonth = new Date(year, selectedMonth, 0).getDate();
        for (let day = 1; day <= daysInMonth; day++) {
          const date = new Date(year, selectedMonth - 1, day);
          const dayOfWeek = date.getDay();
          // 0 = Sunday, 6 = Saturday
          if (dayOfWeek !== 0 && dayOfWeek !== 6) {
            workingDaysInPeriod++;
          }
        }
      } else {
        // For the entire year, sum up working days for each month
        for (let month = 1; month <= 12; month++) {
          const daysInMonth = new Date(year, month, 0).getDate();
          for (let day = 1; day <= daysInMonth; day++) {
            const date = new Date(year, month - 1, day);
            const dayOfWeek = date.getDay();
            // 0 = Sunday, 6 = Saturday
            if (dayOfWeek !== 0 && dayOfWeek !== 6) {
              workingDaysInPeriod++;
            }
          }
        }
      }
      
      console.log(`DEBUG - Working days in period:`, {
        selectedMonth,
        year,
        workingDaysInPeriod
      });
      
      // FIRST fetch absences data for all consultants
      try {
        const { data: absencesData, error } = await supabase
          .from('absences')
          .select('user_id, days_count, dates_with_values, start_date, end_date')
          .eq('status', 'approved');
        
        if (error) throw error;
        
        // Group absences by consultant ID
        const absencesByConsultant = new Map();
        
        (absencesData || []).forEach(absence => {
          if (!absence.user_id) return;
          
          const userId = absence.user_id.toString();
          
          if (!consultantsByStringId.has(userId)) return;
          
          if (!absencesByConsultant.has(userId)) {
            absencesByConsultant.set(userId, []);
          }
          
          absencesByConsultant.get(userId).push(absence);
        });
        
        // Calculate total absence days for each consultant
        data.consultants.forEach(consultant => {
          const consultantId = consultant.id.toString();
          const consultantAbsences = absencesByConsultant.get(consultantId) || [];
          let totalAbsenceDays = 0;
          
          consultantAbsences.forEach(absence => {
            // Use dates_with_values if available for more accurate counting
            if (absence.dates_with_values?.length) {
              absence.dates_with_values.forEach(item => {
                // Apply month/year filter
                if (selectedMonth > 0) {
                  const monthStr = `${year}-${String(selectedMonth).padStart(2, '0')}`;
                  if (item.date.startsWith(monthStr)) {
                    totalAbsenceDays += parseFloat(item.days.toString()) || 0;
                  }
                } else if (item.date.startsWith(`${year}`)) {
                  totalAbsenceDays += parseFloat(item.days.toString()) || 0;
                }
              });
            } else {
              // Fallback to days_count if dates_with_values not available
              const startDate = new Date(absence.start_date);
              const endDate = new Date(absence.end_date);
              
              // Check if the absence period overlaps with our selected time period
              if (selectedMonth > 0) {
                // For specific month
                const monthStart = new Date(year, selectedMonth - 1, 1);
                const monthEnd = new Date(year, selectedMonth, 0);
                
                if (startDate <= monthEnd && endDate >= monthStart) {
                  // Calculate overlap
                  totalAbsenceDays += absence.days_count || 0;
                }
              } else {
                // For whole year
                const yearStart = new Date(year, 0, 1);
                const yearEnd = new Date(year, 11, 31);
                
                if (startDate <= yearEnd && endDate >= yearStart) {
                  totalAbsenceDays += absence.days_count || 0;
                }
              }
            }
          });
          
          // Store the total
          absenceDays[consultantId] = totalAbsenceDays;
        });
        
        console.log("DEBUG - Absences calculation:", {
          totalAbsencesCount: (absencesData || []).length,
          consultantsWithAbsences: absencesByConsultant.size,
          sampleConsultants: data.consultants.slice(0, 3).map(c => ({
            name: c.full_name,
            id: c.id.toString(),
            absenceDays: absenceDays[c.id.toString()]
          }))
        });
        
        // Store absences first so they're available for production rate calculations
        setAbsenceDaysMap(absenceDays);
        
        // SECOND - process CRA data for production rate AFTER we have absence data
        try {
          // Get ALL CRA data without filtering by consultant IDs first
          const { data: craData, error: craError } = await supabase
            .from('cra')
            .select('*')
            .in('status', ['soumis', 'en_cours']);
          
          if (craError) {
            console.error("Error fetching CRA data:", craError);
          }
          
          // Log raw CRA data to understand structure
          console.log(`DEBUG - Raw CRA data:`, {
            totalCraCount: (craData || []).length,
            sampleCras: (craData || []).slice(0, 3),
            // Check date format of a sample CRA
            sampleDateFormat: craData?.[0]?.date ? {
              date: craData[0].date,
              type: typeof craData[0].date
            } : null
          });
          
          // Filter CRA data for the selected time period
          const filteredCraData = (craData || []).filter(cra => {
            if (selectedMonth > 0) {
              // Specific month filter
              const monthStr = `${year}-${String(selectedMonth).padStart(2, '0')}`;
              return cra.date?.startsWith(monthStr);
            } else {
              // Year filter
              return cra.date?.startsWith(`${year}-`);
            }
          });
          
          console.log(`DEBUG - CRA data filtered by date:`, {
            totalCount: filteredCraData.length,
            yearFilter: year,
            monthFilter: selectedMonth,
            sampleEntries: filteredCraData.slice(0, 3)
          });
          
          // Group CRA entries by consultant ID 
          const craByConsultant = new Map();
          
          filteredCraData.forEach(cra => {
            if (!cra.user_id) return;
            
            const userId = cra.user_id.toString();
            
            // Only include if this is one of our consultants
            if (!consultantsByStringId.has(userId)) return;
            
            if (!craByConsultant.has(userId)) {
              craByConsultant.set(userId, []);
            }
            
            craByConsultant.get(userId).push(cra);
          });
          
          console.log(`DEBUG - CRA grouped by consultant:`, {
            consultantCount: craByConsultant.size,
            consultantIds: [...craByConsultant.keys()].slice(0, 5),
            firstConsultantCraCount: craByConsultant.size > 0 ? 
              craByConsultant.get([...craByConsultant.keys()][0])?.length : 0
          });
          
          // Calculate production rate for each consultant (same as staffing rate in the modal)
          data.consultants.forEach(consultant => {
            const consultantId = consultant.id.toString();
            const consultantCras = craByConsultant.get(consultantId) || [];
            
            // Sum up the days count from CRAs
            const totalDaysDeclared = consultantCras.reduce((sum, cra) => {
              return sum + (parseFloat(cra.days_count) || 0);
            }, 0);
            
            // Get absence days for this consultant
            const consultantAbsenceDays = absenceDays[consultantId] || 0;
            
            // Adjust working days by subtracting absence days
            const adjustedWorkingDays = Math.max(0, workingDaysInPeriod - consultantAbsenceDays);
            
            // Check if the selected period is in the past (we have actual CRA data)
            const currentDate = new Date();
            const currentYear = currentDate.getFullYear();
            const currentMonth = currentDate.getMonth() + 1; // JavaScript months are 0-indexed
            
            const isPastPeriod = (year < currentYear) || 
                               (year === currentYear && 
                                (selectedMonth === 0 || selectedMonth < currentMonth));
                                
            console.log(`DEBUG - Period check for ${consultant.full_name}:`, {
              year,
              currentYear,
              selectedMonth,
              currentMonth,
              isPastPeriod,
              hasCraData: consultantCras.length > 0
            });
            
            // Calculate production rate (same as staffing rate in the modal)
            if (isPastPeriod && consultantCras.length > 0) {
              // Calculate the production rate based on real CRA days
              // Remove absence days from the denominator for production rate
              const denominator = Math.max(0, workingDaysInPeriod - consultantAbsenceDays);
              productionRates[consultantId] = denominator > 0 
                ? (totalDaysDeclared / denominator) * 100 
                : 0;
                
              console.log(`DEBUG - Production rate from CRA for ${consultant.full_name}:`, {
                id: consultant.id,
                stringId: consultantId,
                totalDaysDeclared,
                workingDaysInPeriod,
                absenceDays: consultantAbsenceDays,
                denominator,
                productionRate: productionRates[consultantId],
                source: "CRA",
                craEntries: consultantCras.length
              });
              
              // We still need to calculate invoicing rates even when using CRA data for production rate
              // Calculate days billed (excluding internal missions)
              let totalDaysBilled = 0;
              let totalMissionDays = 0;
              let totalBillableDaysWithPipe = 0;
              
              consultant.missions.forEach(mission => {
                // Type assertion for mission with status
                const missionWithStatus = mission as MissionConsultant & { status?: 'pipeline' | 'signed' | 'completed' };
                
                let missionDays = 0;
                
                // Sum up days for the selected period
                if (selectedMonth > 0) {
                  // For specific month
                  const monthStr = `${year}-${String(selectedMonth).padStart(2, '0')}`;
                  const monthData = mission.monthly_days.find(md => md.month === monthStr);
                  if (monthData) {
                    missionDays = monthData.days;
                  }
                } else {
                  // For whole year
                  mission.monthly_days.forEach(md => {
                    if (md.month.startsWith(`${year}-`)) {
                      missionDays += md.days;
                    }
                  });
                }
                
                // Skip pipeline missions for internal projects
                if (mission.mission.type === 'internal' && missionWithStatus.status === 'pipeline') {
                  return;
                }
                
                // Add to total days declared (all missions except internal pipeline)
                totalMissionDays += missionDays;
                
                // Add to billable days only if mission is billable
                if (mission.mission.type === 'billable') {
                  // Include all billable missions (with pipeline) in this calculation
                  totalBillableDaysWithPipe += missionDays;
                  
                  // Non-pipeline billable missions
                  if (missionWithStatus.status !== 'pipeline') {
                    totalDaysBilled += missionDays;
                  }
                }
              });
              
              // Calculate invoicing rates (use adjusted working days for these)
              if (adjustedWorkingDays > 0) {
                // Excluding pipeline (only billable missions)
                invoicingRatesExclPipe[consultantId] = (totalDaysBilled / adjustedWorkingDays) * 100;
                
                // Including pipeline (all billable missions including pipeline)
                invoicingRatesInclPipe[consultantId] = (totalBillableDaysWithPipe / adjustedWorkingDays) * 100;
              } else {
                invoicingRatesExclPipe[consultantId] = 0;
                invoicingRatesInclPipe[consultantId] = 0;
              }
              
              // Special detailed logging for consultant with ID 41ada571-4efa-4158-9b00-ff94ddeac31f or named "Clément Schoofs"
              const isTargetConsultant = consultantId === '41ada571-4efa-4158-9b00-ff94ddeac31f' || 
                                        consultant.full_name.includes('Clément Schoofs');
              
              if (isTargetConsultant && (selectedMonth === 0 || selectedMonth === 5)) { // Check for all months or specifically May (5)
                console.log(`==================== DETAILED CALCULATION FOR ${consultant.full_name} (${selectedMonth === 5 ? 'MAI' : 'ALL MONTHS'}) ====================`);
                console.log(`CONSULTANT ID: ${consultantId}`);
                
                console.log(`TAUX DE PRODUCTION RAW DATA:`, {
                  consultantName: consultant.full_name,
                  totalMissionDays,
                  workingDaysInPeriod,
                  absenceDays: consultantAbsenceDays,
                  adjustedWorkingDays,
                  formula: `(${totalMissionDays} / (${workingDaysInPeriod} - ${consultantAbsenceDays})) * 100`,
                  calculation: `(${totalMissionDays} / ${adjustedWorkingDays}) * 100 = ${productionRates[consultantId].toFixed(1)}%`
                });
                
                // List all missions with their days
                console.log(`MISSIONS BREAKDOWN:`, consultant.missions.map(m => ({
                  id: m.id,
                  label: m.mission?.label,
                  type: m.mission?.type,
                  status: (m as any).status,
                  daysInPeriod: selectedMonth > 0 
                    ? m.monthly_days.find(md => md.month === `${year}-${String(selectedMonth).padStart(2, '0')}`)?.days || 0
                    : m.monthly_days.filter(md => md.month.startsWith(`${year}-`))
                        .reduce((sum, md) => sum + md.days, 0)
                })));
                
                // Also show additional key calculations
                console.log(`ADDITIONAL METRICS:`, {
                  // Taux de facturation calculations
                  invoicingRateExclPipe: {
                    formula: `(${totalDaysBilled} / ${adjustedWorkingDays}) * 100`,
                    result: `${invoicingRatesExclPipe[consultantId].toFixed(1)}%`
                  },
                  invoicingRateInclPipe: {
                    formula: `(${totalBillableDaysWithPipe} / ${adjustedWorkingDays}) * 100`,
                    result: `${invoicingRatesInclPipe[consultantId].toFixed(1)}%`
                  }
                });
                
                console.log(`==================== END CALCULATION FOR ${consultant.full_name} ====================`);
              }
              
              console.log(`DEBUG - Invoicing rates for ${consultant.full_name}:`, {
                id: consultant.id,
                stringId: consultantId,
                totalDaysBilled,
                totalMissionDays,
                totalBillableDaysWithPipe,
                workingDaysInPeriod,
                absenceDays: consultantAbsenceDays,
                adjustedWorkingDays,
                invoicingRateExclPipe: invoicingRatesExclPipe[consultantId],
                invoicingRateInclPipe: invoicingRatesInclPipe[consultantId]
              });
            } else {
              // FALLBACK: For future periods or when no CRA data available, calculate from mission allocations
              let totalMissionDays = 0;
              let totalBillableDays = 0;
              let totalBillableDaysWithPipe = 0;
              let totalValidMissionDays = 0;
              
              // Get all mission days for this consultant in the selected period
              consultant.missions.forEach(mission => {
                // Type assertion for mission with status
                const missionWithStatus = mission as MissionConsultant & { status?: 'pipeline' | 'signed' | 'completed' };
                
                let missionDays = 0;
                
                if (selectedMonth > 0) {
                  // For specific month
                  const monthStr = `${year}-${String(selectedMonth).padStart(2, '0')}`;
                  const monthData = mission.monthly_days.find(md => md.month === monthStr);
                  if (monthData) {
                    missionDays = monthData.days;
                  }
                } else {
                  // For whole year
                  mission.monthly_days.forEach(md => {
                    if (md.month.startsWith(`${year}-`)) {
                      missionDays += md.days;
                    }
                  });
                }
                
                // Skip if there are no days in the period
                if (missionDays <= 0) {
                  return;
                }
                
                // Skip pipeline missions for internal projects
                if (mission.mission.type === 'internal' && missionWithStatus.status === 'pipeline') {
                  return;
                }
                
                // Add to total days (all missions except internal pipeline)
                totalValidMissionDays += missionDays;
                totalMissionDays += missionDays;
                
                // Only billable missions that are NOT pipeline
                if (mission.mission.type === 'billable' && missionWithStatus.status !== 'pipeline') {
                  totalBillableDays += missionDays;
                }
                
                // All billable missions including pipeline
                if (mission.mission.type === 'billable') {
                  totalBillableDaysWithPipe += missionDays;
                }
              });
              
              // Calculate production rate using working days minus absence days as denominator
              const denominator = Math.max(0, workingDaysInPeriod - consultantAbsenceDays);
              productionRates[consultantId] = denominator > 0 
                ? (totalMissionDays / denominator) * 100 
                : 0;
                
              // For invoicing rates, continue using adjusted working days
              // Excluding pipeline (only billable missions that are not pipeline)
              invoicingRatesExclPipe[consultantId] = adjustedWorkingDays > 0
                ? (totalBillableDays / adjustedWorkingDays) * 100
                : 0;
              
              // Including pipeline (all billable missions including pipeline)
              invoicingRatesInclPipe[consultantId] = adjustedWorkingDays > 0
                ? (totalBillableDaysWithPipe / adjustedWorkingDays) * 100
                : 0;
              
              // Special detailed logging for consultant with ID 41ada571-4efa-4158-9b00-ff94ddeac31f or named "Clément Schoofs"
              const isTargetConsultant = consultantId === '41ada571-4efa-4158-9b00-ff94ddeac31f' || 
                                        consultant.full_name.includes('Clément Schoofs');
              
              if (isTargetConsultant && (selectedMonth === 0 || selectedMonth === 5)) { // Check for all months or specifically May (5)
                console.log(`==================== DETAILED CALCULATION FOR ${consultant.full_name} (${selectedMonth === 5 ? 'MAI' : 'ALL MONTHS'}) ====================`);
                console.log(`CONSULTANT ID: ${consultantId}`);
                
                console.log(`TAUX DE PRODUCTION RAW DATA:`, {
                  consultantName: consultant.full_name,
                  totalMissionDays,
                  workingDaysInPeriod,
                  absenceDays: consultantAbsenceDays,
                  adjustedWorkingDays,
                  formula: `(${totalMissionDays} / (${workingDaysInPeriod} - ${consultantAbsenceDays})) * 100`,
                  calculation: `(${totalMissionDays} / ${adjustedWorkingDays}) * 100 = ${productionRates[consultantId].toFixed(1)}%`
                });
                
                // List all missions with their days
                console.log(`MISSIONS BREAKDOWN:`, consultant.missions.map(m => ({
                  id: m.id,
                  label: m.mission?.label,
                  type: m.mission?.type,
                  status: (m as any).status,
                  daysInPeriod: selectedMonth > 0 
                    ? m.monthly_days.find(md => md.month === `${year}-${String(selectedMonth).padStart(2, '0')}`)?.days || 0
                    : m.monthly_days.filter(md => md.month.startsWith(`${year}-`))
                        .reduce((sum, md) => sum + md.days, 0)
                })));
                
                // Also show additional key calculations
                console.log(`ADDITIONAL METRICS:`, {
                  // Taux de facturation calculations
                  invoicingRateExclPipe: {
                    formula: `(${totalBillableDays} / ${adjustedWorkingDays}) * 100`,
                    result: `${invoicingRatesExclPipe[consultantId].toFixed(1)}%`
                  },
                  invoicingRateInclPipe: {
                    formula: `(${totalBillableDaysWithPipe} / ${adjustedWorkingDays}) * 100`,
                    result: `${invoicingRatesInclPipe[consultantId].toFixed(1)}%`
                  }
                });
                
                console.log(`==================== END CALCULATION FOR ${consultant.full_name} ====================`);
              }
              
              console.log(`DEBUG - Production and invoicing rates from MISSION ALLOCATION for ${consultant.full_name}:`, {
                id: consultant.id,
                stringId: consultantId,
                totalMissionDays,
                totalBillableDays,
                totalBillableDaysWithPipe,
                totalValidMissionDays,
                workingDaysInPeriod,
                absenceDays: consultantAbsenceDays,
                adjustedWorkingDays,
                productionRate: productionRates[consultantId],
                invoicingRateExclPipe: invoicingRatesExclPipe[consultantId],
                invoicingRateInclPipe: invoicingRatesInclPipe[consultantId],
                source: "MISSION_ALLOCATION",
                isPastPeriod,
                craEntries: 0,
                missions: consultant.missions.length
              });
            }
          });
          
          // Update state with all rates
          setProductionRates(productionRates);
          setInvoicingRatesExclPipe(invoicingRatesExclPipe);
          setInvoicingRatesInclPipe(invoicingRatesInclPipe);
        } catch (error) {
          console.error('Error calculating production rates:', error);
        }
      } catch (error) {
        console.error('Error fetching absence data:', error);
      }
      
      // THIRD fetch mission data after both absences and production rates
      try {
        const { data: missionData, error: missionError } = await supabase
          .from('mission_consultants')
          .select('id, consultant_id, status, monthly_days')
          .neq('status', 'pipeline');
        
        if (missionError) throw missionError;
        
        // Group missions by consultant ID
        const missionsByConsultant = new Map();
        
        (missionData || []).forEach(mission => {
          if (!mission.consultant_id) return;
          
          const consultantId = mission.consultant_id.toString();
          
          if (!consultantsByStringId.has(consultantId)) return;
          
          if (!missionsByConsultant.has(consultantId)) {
            missionsByConsultant.set(consultantId, []);
          }
          
          missionsByConsultant.get(consultantId).push(mission);
        });
        
        // Count non-pipeline missions per consultant for selected period only
        data.consultants.forEach(consultant => {
          const consultantId = consultant.id.toString();
          let consultantMissions = missionsByConsultant.get(consultantId) || [];
          
          // Apply month filter if selected
          if (selectedMonth > 0) {
            const monthStr = `${year}-${String(selectedMonth).padStart(2, '0')}`;
            consultantMissions = consultantMissions.filter(m => 
              (m.monthly_days || []).some(md => md.month === monthStr && md.days > 0)
            );
          } else {
            // Filter by year only
            const yearStr = `${year}-`;
            consultantMissions = consultantMissions.filter(m => 
              (m.monthly_days || []).some(md => md.month?.startsWith(yearStr) && md.days > 0)
            );
          }
          
          // Store the count
          missionsCount[consultantId] = consultantMissions.length;
        });
        
        console.log("DEBUG - Missions count calculation:", {
          totalMissionsCount: (missionData || []).length,
          consultantsWithMissions: missionsByConsultant.size,
          sampleConsultants: data.consultants.slice(0, 3).map(c => ({
            name: c.full_name,
            id: c.id.toString(),
            missionCount: missionsCount[c.id.toString()]
          }))
        });
        
        setMissionsCountMap(missionsCount);
      } catch (error) {
        console.error('Error fetching mission data:', error);
      }
      
      // Final verification of all data
      console.log("DEBUG - FINAL DATA VERIFICATION:", {
        totalConsultants: data.consultants.length,
        consultantsWithProductionRates: Object.keys(productionRates).length,
        consultantsWithInvoicingRatesExclPipe: Object.keys(invoicingRatesExclPipe).length,
        consultantsWithInvoicingRatesInclPipe: Object.keys(invoicingRatesInclPipe).length,
        consultantsWithMissionCounts: Object.keys(missionsCount).length,
        consultantsWithAbsenceDays: Object.keys(absenceDays).length,
        // Sample all data for first few consultants
        sampleData: data.consultants.slice(0, 5).map(c => {
          const id = c.id.toString();
          return {
            name: c.full_name,
            id,
            productionRate: productionRates[id] || 0,
            invoicingRateExclPipe: invoicingRatesExclPipe[id] || 0,
            invoicingRateInclPipe: invoicingRatesInclPipe[id] || 0,
            missionsCount: missionsCount[id] || 0,
            absenceDays: absenceDays[id] || 0
          };
        })
      });
    };
    
    fetchConsultantData();
  }, [data, year, selectedMonth]);
  
  if (isLoading) return <TableSkeleton />;
  if (error) return <div>Error loading forecast: {(error as Error).message}</div>;
  if (!data?.consultants?.length) {
    return <EmptyState message="Aucune mission pour cette année" />;
  }
  
  // Filter consultants by team name (lowercase comparison)
  const filteredConsultants = selectedTeam === "all" 
    ? data.consultants
    : data.consultants.filter(consultant => {
        return consultant.team?.toLowerCase() === selectedTeamName;
      });

  if (!filteredConsultants.length) {
    return <EmptyState message="Aucun consultant dans cette équipe" />;
  }

  // Month selection handler
  const handleMonthChange = (value: string) => {
    if (typeof onMonthChange === 'function') {
      onMonthChange(parseInt(value));
    }
  };

  const handleConsultantClick = async (consultant: ConsultantWithMissions) => {
    try {
      // Fetch all missions for this consultant (including pipeline)
      const { data, error } = await supabase
        .from('mission_consultants')
        .select(`
          id,
          mission_id,
          consultant_id,
          monthly_days,
          daily_rate,
          status,
          missions (
            id,
            label,
            client_id,
            type
          )
        `)
        .eq('consultant_id', consultant.id);

      if (error) throw error;

      // Process the missions data and apply year filter
      const formattedMissions: MissionConsultant[] = [];
      
      for (const mc of data || []) {
        try {
          // Skip if missions property is not valid
          if (!mc || !mc.missions) continue;
          
          // Get mission data
          const mission = Array.isArray(mc.missions) ? mc.missions[0] : mc.missions;
          if (!mission) continue;
          
          // Check if this mission has data for the selected year
          const monthlyDays = mc.monthly_days || [];
          const hasDataForYear = monthlyDays.some(md => 
            md.month.startsWith(`${year}-`)
          );
          
          // Only include missions with data for the selected year
          if (hasDataForYear) {
            formattedMissions.push({
              id: mc.id,
              mission: {
                id: mission.id || '',
                label: mission.label || '',
                tjm: mc.daily_rate,
                type: (mission.type as 'billable' | 'internal' | 'other') || 'other',
                client: {
                  name: ''
                }
              },
              monthly_days: monthlyDays,
              status: mc.status
            });
          }
        } catch (err) {
          console.error('Error processing mission:', err);
        }
      }

      // Create consultant object with all missions
      const consultantWithMissions = {
        ...consultant,
        missions: formattedMissions
      };

      setSelectedConsultant(consultantWithMissions);
    } catch (error) {
      console.error('Error fetching consultant missions:', error);
      setSelectedConsultant(consultant); // Fallback to original consultant data
    }
  };

  const handleCloseModal = () => {
    setSelectedConsultant(null);
  };

  return (
    <>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b">
            <th className="text-left p-2.5">Consultant</th>
            <th className="text-right p-2.5">Nb missions</th>
            <th className="text-right p-2.5">Absences</th>
            <th className="text-right p-2.5">Taux de production</th>
            <th className="text-right p-2.5">Taux de facturation (hors pipe)</th>
            <th className="text-right p-2.5">Taux de facturation (avec pipe)</th>
          </tr>
        </thead>
        <tbody>
          {filteredConsultants.map(consultant => {
            // Get actual missions count for this year
            const consultantStringId = consultant.id.toString();
            const missionsCount = missionsCountMap[consultantStringId] || 0;
            // Get absences data
            const absenceDays = absenceDaysMap[consultantStringId] || 0;
            
            // Log detailed metrics for debugging
            console.log(`Metrics for ${consultant.full_name}:`, {
              id: consultant.id,
              stringId: consultantStringId,
              missionsCount,
              absenceDays,
              productionRate: productionRates[consultantStringId] || 0,
              invoicingRateExclPipe: invoicingRatesExclPipe[consultantStringId] || 0,
              invoicingRateInclPipe: invoicingRatesInclPipe[consultantStringId] || 0,
              rawMissions: consultant.missions.length,
              yearMissions: consultant.missions.filter(m => 
                m.monthly_days.some(md => md.month.startsWith(`${year}-`))
              ).length,
              activeMissions: consultant.missions.filter(m => 
                m.monthly_days.some(md => md.days > 0)
              ).length,
              teamName: consultant.team,
              year,
              selectedMonth
            });
            
            return (
              <tr 
                key={consultant.id} 
                className="border-b hover:bg-gray-50 cursor-pointer"
                onClick={() => handleConsultantClick(consultant)}
              >
                <td className="p-2.5">
                  <div className="flex items-center gap-2">
                    {consultant.full_name}
                  </div>
                </td>
                <td className="text-right p-2.5">{missionsCount}</td>
                <td className="text-right p-2.5">{(absenceDays).toFixed(1)}</td>
                <td className="text-right p-2.5">{(productionRates[consultantStringId] || 0).toFixed(1)}%</td>
                <td className="text-right p-2.5">{(invoicingRatesExclPipe[consultantStringId] || 0).toFixed(1)}%</td>
                <td className="text-right p-2.5">{(invoicingRatesInclPipe[consultantStringId] || 0).toFixed(1)}%</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <ConsultantDetailsModal 
        consultant={selectedConsultant as any}
        year={year}
        month={selectedMonth}
        isOpen={selectedConsultant !== null} 
        onClose={handleCloseModal}
      />
    </>
  );
}

export function TeamForecastView({ 
  data, 
  year, 
  isLoading, 
  error,
  selectedMonth,
  onMonthChange = () => {}
}: TeamViewProps) {
  const [selectedConsultant, setSelectedConsultant] = useState<ConsultantWithMissions | null>(null);
  const [missionsCountMap, setMissionsCountMap] = useState<Record<string, number>>({});
  const [absenceDaysMap, setAbsenceDaysMap] = useState<Record<string, number>>({});
  const [productionRates, setProductionRates] = useState<Record<string, number>>({});
  const [invoicingRatesExclPipe, setInvoicingRatesExclPipe] = useState<Record<string, number>>({});
  const [invoicingRatesInclPipe, setInvoicingRatesInclPipe] = useState<Record<string, number>>({});
  const [managedConsultants, setManagedConsultants] = useState<string[]>([]);
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  
  // Fetch current user's managed consultants
  useEffect(() => {
    const fetchManagedConsultants = async () => {
      try {
        // Get current user
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          console.log('No authenticated user found');
          setIsDataLoaded(true);
          return;
        }
        
        console.log('Current user:', user.id);
        
        try {
          // Get user profile to check managed users
          const { data: profileData, error: profileError } = await supabase
            .from('profiles')
            .select('managed')
            .eq('id', user.id)
            .single();
            
          if (profileError) {
            console.error('Error fetching profile data:', profileError);
            // Even if there's an error, we'll show all consultants
            setIsDataLoaded(true);
            return;
          }
          
          console.log('Profile data:', profileData);
          
          // Check if user has managed consultants
          if (profileData?.managed && Array.isArray(profileData.managed) && profileData.managed.length > 0) {
            console.log('Setting managed consultants:', profileData.managed);
            setManagedConsultants(profileData.managed);
    } else {
            console.log('No managed consultants found, showing all consultants');
            setManagedConsultants([]);
          }
          
          setIsDataLoaded(true);
        } catch (profileError) {
          console.error('Error processing profile data:', profileError);
          setManagedConsultants([]);
          setIsDataLoaded(true);
        }
      } catch (error) {
        console.error('Error fetching managed consultants:', error);
        // Default to showing all consultants on error
        setManagedConsultants([]);
        setIsDataLoaded(true);
      }
    };
    
    fetchManagedConsultants();
  }, []);
  
  // Fetch missions count and absence days for each consultant
  useEffect(() => {
    const fetchConsultantData = async () => {
      if (!data?.consultants?.length) return;
      
      // Initialize empty maps
      const missionsCount: Record<string, number> = {};
      const absenceDays: Record<string, number> = {};
      const productionRates: Record<string, number> = {};
      const invoicingRatesExclPipe: Record<string, number> = {};
      const invoicingRatesInclPipe: Record<string, number> = {};
      
      // Create a lookup map for all consultants to use throughout the function
      const consultantsByStringId = new Map();
      data.consultants.forEach(c => {
        const stringId = c.id.toString();
        consultantsByStringId.set(stringId, c);
      });
      
      // Calculate working days for the selected month or year
      let workingDaysInPeriod = 0;
      
      if (selectedMonth > 0) {
        // For a specific month, calculate working days
        const daysInMonth = new Date(year, selectedMonth, 0).getDate();
        for (let day = 1; day <= daysInMonth; day++) {
          const date = new Date(year, selectedMonth - 1, day);
          const dayOfWeek = date.getDay();
          // 0 = Sunday, 6 = Saturday
          if (dayOfWeek !== 0 && dayOfWeek !== 6) {
            workingDaysInPeriod++;
          }
        }
      } else {
        // For the entire year, sum up working days for each month
        for (let month = 1; month <= 12; month++) {
          const daysInMonth = new Date(year, month, 0).getDate();
          for (let day = 1; day <= daysInMonth; day++) {
            const date = new Date(year, month - 1, day);
            const dayOfWeek = date.getDay();
            // 0 = Sunday, 6 = Saturday
            if (dayOfWeek !== 0 && dayOfWeek !== 6) {
              workingDaysInPeriod++;
            }
          }
        }
      }
      
      // FIRST fetch absences data for all consultants
      try {
        const { data: absencesData, error } = await supabase
          .from('absences')
          .select('user_id, days_count, dates_with_values, start_date, end_date')
          .eq('status', 'approved');
        
        if (error) throw error;
        
        // Group absences by consultant ID
        const absencesByConsultant = new Map();
        
        (absencesData || []).forEach(absence => {
          if (!absence.user_id) return;
          
          const userId = absence.user_id.toString();
          
          if (!consultantsByStringId.has(userId)) return;
          
          if (!absencesByConsultant.has(userId)) {
            absencesByConsultant.set(userId, []);
          }
          
          absencesByConsultant.get(userId).push(absence);
        });
        
        // Calculate total absence days for each consultant
        data.consultants.forEach(consultant => {
          const consultantId = consultant.id.toString();
          const consultantAbsences = absencesByConsultant.get(consultantId) || [];
          let totalAbsenceDays = 0;
          
          consultantAbsences.forEach(absence => {
            // Use dates_with_values if available for more accurate counting
            if (absence.dates_with_values?.length) {
              absence.dates_with_values.forEach(item => {
                // Apply month/year filter
                if (selectedMonth > 0) {
                  const monthStr = `${year}-${String(selectedMonth).padStart(2, '0')}`;
                  if (item.date.startsWith(monthStr)) {
                    totalAbsenceDays += parseFloat(item.days.toString()) || 0;
                  }
                } else if (item.date.startsWith(`${year}`)) {
                  totalAbsenceDays += parseFloat(item.days.toString()) || 0;
                }
              });
            } else {
              // Fallback to days_count if dates_with_values not available
              const startDate = new Date(absence.start_date);
              const endDate = new Date(absence.end_date);
              
              // Check if the absence period overlaps with our selected time period
              if (selectedMonth > 0) {
                // For specific month
                const monthStart = new Date(year, selectedMonth - 1, 1);
                const monthEnd = new Date(year, selectedMonth, 0);
                
                if (startDate <= monthEnd && endDate >= monthStart) {
                  // Calculate overlap
                  totalAbsenceDays += absence.days_count || 0;
                }
              } else {
                // For whole year
                const yearStart = new Date(year, 0, 1);
                const yearEnd = new Date(year, 11, 31);
                
                if (startDate <= yearEnd && endDate >= yearStart) {
                  totalAbsenceDays += absence.days_count || 0;
                }
              }
            }
          });
          
          // Store the total
          absenceDays[consultantId] = totalAbsenceDays;
        });
        
        // Store absences first so they're available for production rate calculations
        setAbsenceDaysMap(absenceDays);
        
        // SECOND - process CRA data for production rate AFTER we have absence data
        try {
          // Get ALL CRA data without filtering by consultant IDs first
          const { data: craData, error: craError } = await supabase
            .from('cra')
            .select('*')
            .in('status', ['soumis', 'en_cours']);
          
          if (craError) {
            console.error("Error fetching CRA data:", craError);
          }
          
          // Filter CRA data for the selected time period
          const filteredCraData = (craData || []).filter(cra => {
            if (selectedMonth > 0) {
              // Specific month filter
              const monthStr = `${year}-${String(selectedMonth).padStart(2, '0')}`;
              return cra.date?.startsWith(monthStr);
            } else {
              // Year filter
              return cra.date?.startsWith(`${year}-`);
            }
          });
          
          // Group CRA entries by consultant ID 
          const craByConsultant = new Map();
          
          filteredCraData.forEach(cra => {
            if (!cra.user_id) return;
            
            const userId = cra.user_id.toString();
            
            // Only include if this is one of our consultants
            if (!consultantsByStringId.has(userId)) return;
            
            if (!craByConsultant.has(userId)) {
              craByConsultant.set(userId, []);
            }
            
            craByConsultant.get(userId).push(cra);
          });
          
          // Calculate production rate for each consultant (same as staffing rate in the modal)
          data.consultants.forEach(consultant => {
            const consultantId = consultant.id.toString();
            const consultantCras = craByConsultant.get(consultantId) || [];
            
            // Sum up the days count from CRAs
            const totalDaysDeclared = consultantCras.reduce((sum, cra) => {
              return sum + (parseFloat(cra.days_count) || 0);
            }, 0);
            
            // Get absence days for this consultant
            const consultantAbsenceDays = absenceDays[consultantId] || 0;
            
            // Adjust working days by subtracting absence days
            const adjustedWorkingDays = Math.max(0, workingDaysInPeriod - consultantAbsenceDays);
            
            // Check if the selected period is in the past (we have actual CRA data)
            const currentDate = new Date();
            const currentYear = currentDate.getFullYear();
            const currentMonth = currentDate.getMonth() + 1; // JavaScript months are 0-indexed
            
            const isPastPeriod = (year < currentYear) || 
                               (year === currentYear && 
                                (selectedMonth === 0 || selectedMonth < currentMonth));
            
            // Calculate production rate (same as staffing rate in the modal)
            if (isPastPeriod && consultantCras.length > 0) {
              // Calculate the production rate based on real CRA days
              // Remove absence days from the denominator for production rate
              const denominator = Math.max(0, workingDaysInPeriod - consultantAbsenceDays);
              productionRates[consultantId] = denominator > 0 
                ? (totalDaysDeclared / denominator) * 100 
                : 0;
              
              // We still need to calculate invoicing rates even when using CRA data for production rate
              // Calculate days billed (excluding internal missions)
              let totalDaysBilled = 0;
              let totalMissionDays = 0;
              let totalBillableDaysWithPipe = 0;
              
              consultant.missions.forEach(mission => {
                // Type assertion for mission with status
                const missionWithStatus = mission as MissionConsultant & { status?: 'pipeline' | 'signed' | 'completed' };
                
                let missionDays = 0;
                
                // Sum up days for the selected period
                if (selectedMonth > 0) {
                  // For specific month
                  const monthStr = `${year}-${String(selectedMonth).padStart(2, '0')}`;
                  const monthData = mission.monthly_days.find(md => md.month === monthStr);
                  if (monthData) {
                    missionDays = monthData.days;
                  }
                } else {
                  // For whole year
                  mission.monthly_days.forEach(md => {
                    if (md.month.startsWith(`${year}-`)) {
                      missionDays += md.days;
                    }
                  });
                }
                
                // Skip pipeline missions for internal projects
                if (mission.mission.type === 'internal' && missionWithStatus.status === 'pipeline') {
                  return;
                }
                
                // Add to total days declared (all missions except internal pipeline)
                totalMissionDays += missionDays;
                
                // Add to billable days only if mission is billable
                if (mission.mission.type === 'billable') {
                  // Include all billable missions (with pipeline) in this calculation
                  totalBillableDaysWithPipe += missionDays;
                  
                  // Non-pipeline billable missions
                  if (missionWithStatus.status !== 'pipeline') {
                    totalDaysBilled += missionDays;
                  }
                }
              });
              
              // Calculate invoicing rates (use adjusted working days for these)
              if (adjustedWorkingDays > 0) {
                // Excluding pipeline (only billable missions)
                invoicingRatesExclPipe[consultantId] = (totalDaysBilled / adjustedWorkingDays) * 100;
                
                // Including pipeline (all billable missions including pipeline)
                invoicingRatesInclPipe[consultantId] = (totalBillableDaysWithPipe / adjustedWorkingDays) * 100;
              } else {
                invoicingRatesExclPipe[consultantId] = 0;
                invoicingRatesInclPipe[consultantId] = 0;
              }
            } else {
              // FALLBACK: For future periods or when no CRA data available, calculate from mission allocations
              let totalMissionDays = 0;
              let totalBillableDays = 0;
              let totalBillableDaysWithPipe = 0;
              let totalValidMissionDays = 0;
              
              // Get all mission days for this consultant in the selected period
              consultant.missions.forEach(mission => {
                // Type assertion for mission with status
                const missionWithStatus = mission as MissionConsultant & { status?: 'pipeline' | 'signed' | 'completed' };
                
                let missionDays = 0;
                
                if (selectedMonth > 0) {
                  // For specific month
                  const monthStr = `${year}-${String(selectedMonth).padStart(2, '0')}`;
                  const monthData = mission.monthly_days.find(md => md.month === monthStr);
                  if (monthData) {
                    missionDays = monthData.days;
                  }
                } else {
                  // For whole year
                  mission.monthly_days.forEach(md => {
                    if (md.month.startsWith(`${year}-`)) {
                      missionDays += md.days;
                    }
                  });
                }
                
                // Skip if there are no days in the period
                if (missionDays <= 0) {
                  return;
                }
                
                // Skip pipeline missions for internal projects
                if (mission.mission.type === 'internal' && missionWithStatus.status === 'pipeline') {
                  return;
                }
                
                // Add to total days (all missions except internal pipeline)
                totalValidMissionDays += missionDays;
                totalMissionDays += missionDays;
                
                // Only billable missions that are NOT pipeline
                if (mission.mission.type === 'billable' && missionWithStatus.status !== 'pipeline') {
                  totalBillableDays += missionDays;
                }
                
                // All billable missions including pipeline
                if (mission.mission.type === 'billable') {
                  totalBillableDaysWithPipe += missionDays;
                }
              });
              
              // Calculate production rate using working days minus absence days as denominator
              const denominator = Math.max(0, workingDaysInPeriod - consultantAbsenceDays);
              productionRates[consultantId] = denominator > 0 
                ? (totalMissionDays / denominator) * 100 
                : 0;
                
              // For invoicing rates, continue using adjusted working days
              // Excluding pipeline (only billable missions that are not pipeline)
              invoicingRatesExclPipe[consultantId] = adjustedWorkingDays > 0
                ? (totalBillableDays / adjustedWorkingDays) * 100
                : 0;
              
              // Including pipeline (all billable missions including pipeline)
              invoicingRatesInclPipe[consultantId] = adjustedWorkingDays > 0
                ? (totalBillableDaysWithPipe / adjustedWorkingDays) * 100
                : 0;
              
              // Special detailed logging for consultant with ID 41ada571-4efa-4158-9b00-ff94ddeac31f or named "Clément Schoofs"
              const isTargetConsultant = consultantId === '41ada571-4efa-4158-9b00-ff94ddeac31f' || 
                                        consultant.full_name.includes('Clément Schoofs');
              
              if (isTargetConsultant && (selectedMonth === 0 || selectedMonth === 5)) { // Check for all months or specifically May (5)
                console.log(`==================== DETAILED CALCULATION FOR ${consultant.full_name} (${selectedMonth === 5 ? 'MAI' : 'ALL MONTHS'}) ====================`);
                console.log(`CONSULTANT ID: ${consultantId}`);
                
                console.log(`TAUX DE PRODUCTION RAW DATA:`, {
                  consultantName: consultant.full_name,
                  totalMissionDays,
                  workingDaysInPeriod,
                  absenceDays: consultantAbsenceDays,
                  adjustedWorkingDays,
                  formula: `(${totalMissionDays} / (${workingDaysInPeriod} - ${consultantAbsenceDays})) * 100`,
                  calculation: `(${totalMissionDays} / ${adjustedWorkingDays}) * 100 = ${productionRates[consultantId].toFixed(1)}%`
                });
                
                // List all missions with their days
                console.log(`MISSIONS BREAKDOWN:`, consultant.missions.map(m => ({
                  id: m.id,
                  label: m.mission?.label,
                  type: m.mission?.type,
                  status: (m as any).status,
                  daysInPeriod: selectedMonth > 0 
                    ? m.monthly_days.find(md => md.month === `${year}-${String(selectedMonth).padStart(2, '0')}`)?.days || 0
                    : m.monthly_days.filter(md => md.month.startsWith(`${year}-`))
                        .reduce((sum, md) => sum + md.days, 0)
                })));
                
                // Also show additional key calculations
                console.log(`ADDITIONAL METRICS:`, {
                  // Taux de facturation calculations
                  invoicingRateExclPipe: {
                    formula: `(${totalBillableDays} / ${adjustedWorkingDays}) * 100`,
                    result: `${invoicingRatesExclPipe[consultantId].toFixed(1)}%`
                  },
                  invoicingRateInclPipe: {
                    formula: `(${totalBillableDaysWithPipe} / ${adjustedWorkingDays}) * 100`,
                    result: `${invoicingRatesInclPipe[consultantId].toFixed(1)}%`
                  }
                });
                
                console.log(`==================== END CALCULATION FOR ${consultant.full_name} ====================`);
              }
              
              console.log(`DEBUG - Production and invoicing rates from MISSION ALLOCATION for ${consultant.full_name}:`, {
                id: consultant.id,
                stringId: consultantId,
                totalMissionDays,
                totalBillableDays,
                totalBillableDaysWithPipe,
                totalValidMissionDays,
                workingDaysInPeriod,
                absenceDays: consultantAbsenceDays,
                adjustedWorkingDays,
                productionRate: productionRates[consultantId],
                invoicingRateExclPipe: invoicingRatesExclPipe[consultantId],
                invoicingRateInclPipe: invoicingRatesInclPipe[consultantId],
                source: "MISSION_ALLOCATION",
                isPastPeriod,
                craEntries: 0,
                missions: consultant.missions.length
              });
            }
          });
          
          // Update state with all rates
          setProductionRates(productionRates);
          setInvoicingRatesExclPipe(invoicingRatesExclPipe);
          setInvoicingRatesInclPipe(invoicingRatesInclPipe);
        } catch (error) {
          console.error('Error calculating production rates:', error);
        }
      } catch (error) {
        console.error('Error fetching absence data:', error);
      }
      
      // THIRD fetch mission data after both absences and production rates
      try {
        const { data: missionData, error: missionError } = await supabase
          .from('mission_consultants')
          .select('id, consultant_id, status, monthly_days')
          .neq('status', 'pipeline');
        
        if (missionError) throw missionError;
        
        // Group missions by consultant ID
        const missionsByConsultant = new Map();
        
        (missionData || []).forEach(mission => {
          if (!mission.consultant_id) return;
          
          const consultantId = mission.consultant_id.toString();
          
          if (!consultantsByStringId.has(consultantId)) return;
          
          if (!missionsByConsultant.has(consultantId)) {
            missionsByConsultant.set(consultantId, []);
          }
          
          missionsByConsultant.get(consultantId).push(mission);
        });
        
        // Count non-pipeline missions per consultant for selected period only
        data.consultants.forEach(consultant => {
          const consultantId = consultant.id.toString();
          let consultantMissions = missionsByConsultant.get(consultantId) || [];
          
          // Apply month filter if selected
          if (selectedMonth > 0) {
            const monthStr = `${year}-${String(selectedMonth).padStart(2, '0')}`;
            consultantMissions = consultantMissions.filter(m => 
              (m.monthly_days || []).some(md => md.month === monthStr && md.days > 0)
            );
          } else {
            // Filter by year only
            const yearStr = `${year}-`;
            consultantMissions = consultantMissions.filter(m => 
              (m.monthly_days || []).some(md => md.month?.startsWith(yearStr) && md.days > 0)
            );
          }
          
          // Store the count
          missionsCount[consultantId] = consultantMissions.length;
        });
        
        setMissionsCountMap(missionsCount);
      } catch (error) {
        console.error('Error fetching mission data:', error);
      }
    };
    
    fetchConsultantData();
  }, [data, year, selectedMonth]);
  
  if (isLoading) return <TableSkeleton />;
  if (error) return <div>Error loading forecast: {(error as Error).message}</div>;
  if (!data?.consultants?.length) {
    return <EmptyState message="Aucune mission pour cette année" />;
  }
  
  if (!isDataLoaded) {
    return <TableSkeleton />;
  }
  
  // Filter consultants by managed IDs
  const filteredConsultants = managedConsultants.length > 0
    ? data.consultants.filter(consultant => managedConsultants.includes(consultant.id.toString()))
    : data.consultants; // Admin without managed list can see all

  if (!filteredConsultants.length) {
    return <EmptyState message="Aucun consultant dans votre équipe" />;
  }

  const handleConsultantClick = async (consultant: ConsultantWithMissions) => {
    try {
      // Fetch all missions for this consultant (including pipeline)
      const { data, error } = await supabase
        .from('mission_consultants')
        .select(`
          id,
          mission_id,
          consultant_id,
          monthly_days,
          daily_rate,
          status,
          missions (
            id,
            label,
            client_id,
            type
          )
        `)
        .eq('consultant_id', consultant.id);

      if (error) throw error;

      // Process the missions data and apply year filter
      const formattedMissions: MissionConsultant[] = [];
      
      for (const mc of data || []) {
        try {
          // Skip if missions property is not valid
          if (!mc || !mc.missions) continue;
          
          // Get mission data
          const mission = Array.isArray(mc.missions) ? mc.missions[0] : mc.missions;
          if (!mission) continue;
          
          // Check if this mission has data for the selected year
          const monthlyDays = mc.monthly_days || [];
          const hasDataForYear = monthlyDays.some(md => 
            md.month.startsWith(`${year}-`)
          );
          
          // Only include missions with data for the selected year
          if (hasDataForYear) {
            formattedMissions.push({
              id: mc.id,
              mission: {
                id: mission.id || '',
                label: mission.label || '',
                tjm: mc.daily_rate,
                type: (mission.type as 'billable' | 'internal' | 'other') || 'other',
                client: {
                  name: ''
                }
              },
              monthly_days: monthlyDays,
              status: mc.status
            });
          }
        } catch (err) {
          console.error('Error processing mission:', err);
        }
      }

      // Create consultant object with all missions
      const consultantWithMissions = {
        ...consultant,
        missions: formattedMissions
      };

      setSelectedConsultant(consultantWithMissions);
    } catch (error) {
      console.error('Error fetching consultant missions:', error);
      setSelectedConsultant(consultant); // Fallback to original consultant data
    }
  };

  const handleCloseModal = () => {
    setSelectedConsultant(null);
  };

  return (
    <>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b">
            <th className="text-left p-2.5">Consultant</th>
            <th className="text-right p-2.5">Nb missions</th>
            <th className="text-right p-2.5">Absences</th>
            <th className="text-right p-2.5">Taux de production</th>
            <th className="text-right p-2.5">Taux de facturation (hors pipe)</th>
            <th className="text-right p-2.5">Taux de facturation (avec pipe)</th>
          </tr>
        </thead>
        <tbody>
          {filteredConsultants.map(consultant => {
            // Get actual missions count for this year
            const consultantStringId = consultant.id.toString();
            const missionsCount = missionsCountMap[consultantStringId] || 0;
            // Get absences data
            const absenceDays = absenceDaysMap[consultantStringId] || 0;
            
            return (
              <tr 
                key={consultant.id} 
                className="border-b hover:bg-gray-50 cursor-pointer"
                onClick={() => handleConsultantClick(consultant)}
              >
                <td className="p-2.5">
                  <div className="flex items-center gap-2">
                    {consultant.full_name}
                  </div>
                </td>
                <td className="text-right p-2.5">{missionsCount}</td>
                <td className="text-right p-2.5">{(absenceDays).toFixed(1)}</td>
                <td className="text-right p-2.5">{(productionRates[consultantStringId] || 0).toFixed(1)}%</td>
                <td className="text-right p-2.5">{(invoicingRatesExclPipe[consultantStringId] || 0).toFixed(1)}%</td>
                <td className="text-right p-2.5">{(invoicingRatesInclPipe[consultantStringId] || 0).toFixed(1)}%</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <ConsultantDetailsModal 
        consultant={selectedConsultant as any}
        year={year}
        month={selectedMonth} 
        isOpen={selectedConsultant !== null} 
        onClose={handleCloseModal}
      />
    </>
  );
}

// Add month to the modal interface (this is likely defined elsewhere, we're guessing it would be similar to this)
interface ConsultantDetailsModalProps {
  consultant: ConsultantWithMissions | null;
  year: number;
  month?: number; // Make it optional for backward compatibility
  isOpen: boolean;
  onClose: () => void;
}

// Exported ForecastApp function (likely to be defined in this file)
export function ForecastApp({ data, year: initialYear }: { data: ForecastData | null, year: number }) {
  const [year, setYear] = useState(initialYear);
  const [selectedTeam, setSelectedTeam] = useState("all");
  const [selectedTeamName, setSelectedTeamName] = useState<string | undefined>(undefined);
  const currentDate = new Date();
  // Get previous month (for January, this will be 12/December)
  const prevMonth = currentDate.getMonth() === 0 ? 12 : currentDate.getMonth();
  const [selectedMonth, setSelectedMonth] = useState(prevMonth);
  const [tab, setTab] = useState("all"); // "all" | "personal" | "team"
  
  // For debugging purposes
  console.log('FORECAST APP STATE:', { 
    tab, 
    selectedMonth, 
    year,
    monthFilterShouldBeVisible: tab === "all" || tab === "team"
  });

  const { data: forecastData, isLoading, error } = useForecastData(year) as unknown as { 
    data: ForecastData, 
    isLoading: boolean, 
    error: Error | null 
  };
  
  // Get unique team names from the forecast data
  const teamNames = useMemo(() => {
    if (!forecastData?.consultants) return [];
    
    const teams = forecastData.consultants
      .map(c => c.team)
      .filter((team, index, self) => 
        team && self.indexOf(team) === index
      ) as string[];
    
    return teams.sort();
  }, [forecastData]);
  
  const handleYearChange = (newYear: number) => {
    setYear(newYear);
  };
  
  const handleTeamChange = (team: string, teamName?: string) => {
    setSelectedTeam(team);
    setSelectedTeamName(teamName);
  };
  
  const handleMonthChange = (month: number) => {
    setSelectedMonth(month);
  };
  
  return (
    <div className="container mx-auto my-8 px-4">
      <div className="mb-8 flex flex-wrap gap-4 items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold mb-2">Forecast</h1>
          <div className="flex gap-2">
            <button
              onClick={() => setTab("all")}
              className={`px-3 py-1 rounded-md ${
                tab === "all" ? "bg-blue-600 text-white" : "bg-gray-100"
              }`}
            >
              Général
            </button>
            <button
              onClick={() => setTab("personal")}
              className={`px-3 py-1 rounded-md ${
                tab === "personal" ? "bg-blue-600 text-white" : "bg-gray-100"
              }`}
            >
              Mes missions
            </button>
            <button
              onClick={() => setTab("team")}
              className={`px-3 py-1 rounded-md ${
                tab === "team" ? "bg-blue-600 text-white" : "bg-gray-100"
              }`}
            >
              Par équipe
            </button>
          </div>
        </div>
        
        <div className="flex gap-2 items-center">
          {tab === "all" && (
            <select
              value={selectedTeam}
              onChange={(e) => {
                const value = e.target.value;
                if (value === "all") {
                  handleTeamChange("all");
                } else {
                  // Find the team name for the value
                  const teamName = teamNames.find(t => t.toLowerCase() === value.toLowerCase());
                  handleTeamChange(value, teamName);
                }
              }}
              className="border border-gray-300 rounded-md px-3 py-2"
            >
              <option value="all">Toutes les équipes</option>
              {teamNames.map(team => (
                <option key={team} value={team.toLowerCase()}>{team}</option>
              ))}
            </select>
          )}
          
          <div className="flex gap-4 items-center">
            {/* Month filter with prominent styling */}
            {(() => {
              const shouldShowMonthFilter = tab === "all" || tab === "team";
              console.log('MONTH FILTER RENDERING:', { 
                tab, 
                shouldShowMonthFilter,
                condition: '(tab === "all" || tab === "team")'
              });
              return shouldShowMonthFilter && (
                <div className="flex items-center bg-blue-50 p-2 rounded-md border-2 border-blue-300">
                  <span className="font-bold mr-2 text-blue-700">Mois:</span>
                  <select
                    value={(selectedMonth || 0).toString()}
                    onChange={(e) => handleMonthChange(parseInt(e.target.value))}
                    className="border border-blue-300 rounded-md px-3 py-2 w-40 bg-white font-medium"
                  >
                    <option value="0">Tous les mois</option>
                    <option value="1">Janvier</option>
                    <option value="2">Février</option>
                    <option value="3">Mars</option>
                    <option value="4">Avril</option>
                    <option value="5">Mai</option>
                    <option value="6">Juin</option>
                    <option value="7">Juillet</option>
                    <option value="8">Août</option>
                    <option value="9">Septembre</option>
                    <option value="10">Octobre</option>
                    <option value="11">Novembre</option>
                    <option value="12">Décembre</option>
                  </select>
                </div>
              );
            })()}
            
            <div className="flex items-center">
              <span className="font-medium mr-2">Année:</span>
              <select
                value={year}
                onChange={(e) => handleYearChange(parseInt(e.target.value))}
                className="border border-gray-300 rounded-md px-3 py-2 bg-white"
              >
                <option value="2023">2023</option>
                <option value="2024">2024</option>
                <option value="2025">2025</option>
              </select>
            </div>
          </div>
        </div>
      </div>
      
      <div>
        {tab === "all" && (
          <AllForecastView 
            data={forecastData}
            year={year}
            isLoading={isLoading}
            error={error}
            selectedTeam={selectedTeam}
            selectedTeamName={selectedTeamName}
            selectedMonth={selectedMonth}
            onMonthChange={handleMonthChange}
          />
        )}
        {tab === "personal" && (
          <PersonalForecastView 
            data={forecastData}
            year={year}
            isLoading={isLoading}
            error={error}
          />
        )}
        {tab === "team" && (
          <TeamForecastView 
            data={forecastData}
            year={year}
            isLoading={isLoading}
            error={error}
            selectedMonth={selectedMonth}
            onMonthChange={handleMonthChange}
          />
        )}
      </div>
    </div>
  );
} 