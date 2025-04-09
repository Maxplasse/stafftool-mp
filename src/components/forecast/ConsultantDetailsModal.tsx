import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MissionConsultant } from "@/lib/forecast";
import React, { useEffect, useState } from "react";
import { useAbsences } from "@/hooks/useAbsences";
import { getWorkingDaysInMonth } from "@/lib/utils/holidays";

interface ConsultantDetailsModalProps {
  consultant: {
    id: string;
    full_name: string;
    missions: MissionConsultant[];
  } | null;
  year: number;
  month?: number;
  isOpen: boolean;
  onClose: () => void;
}

export function ConsultantDetailsModal({ consultant, year, month, isOpen, onClose }: ConsultantDetailsModalProps) {
  if (!consultant) return null;

  const months = [
    "Janv.", "Fév.", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Aout", "Sept.", "Oct.", "Nov.", "Dec."
  ];

  // State for metrics
  const [metrics, setMetrics] = useState<{
    totalDaysDeclared: number[];
    totalDaysBilled: number[];
    absenceDays: number[];
    workingDays: number[];
    intercontractDays: number[];
    staffingRate: number[];
    billingRateWithPipe: number[];
    billingRateWithoutPipe: number[];
    invoicingRateWithoutPipe: number[];
    invoicingRateWithPipe: number[];
  }>({
    totalDaysDeclared: Array(12).fill(0),
    totalDaysBilled: Array(12).fill(0),
    absenceDays: Array(12).fill(0),
    workingDays: Array(12).fill(0),
    intercontractDays: Array(12).fill(0),
    staffingRate: Array(12).fill(0),
    billingRateWithPipe: Array(12).fill(0),
    billingRateWithoutPipe: Array(12).fill(0),
    invoicingRateWithoutPipe: Array(12).fill(0),
    invoicingRateWithPipe: Array(12).fill(0)
  });

  // Get user_id from the consultant data
  const { data: absences } = useAbsences(year, undefined, consultant.id);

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
  
  // Calculate metrics
  useEffect(() => {
    if (!consultant) return;
    
    // Calculate working days for each month
    const workingDays = Array(12).fill(0).map((_, index) => 
      getWorkingDaysInMonth(year, index)
    );
    
    // Calculate total days declared per month (all missions)
    const totalDaysDeclared = Array(12).fill(0).map((_, index) => {
      const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
      return consultant.missions.reduce((total, mission) => {
        const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
        return total + days;
      }, 0);
    });
    
    // Calculate billable days per month (excluding internal missions)
    const totalDaysBilled = Array(12).fill(0).map((_, index) => {
      const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
      return consultant.missions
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
      // Adjust working days by subtracting absence days
      const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
      return adjustedWorkingDays > 0 ? ((totalDaysDeclared[index]) / adjustedWorkingDays) * 100 : 0;
    });
    
    // Calculate billing rate (including pipeline)
    const billingRateWithPipe = workingDays.map((days, index) => {
      // Adjust working days by subtracting absence days for consistent calculation
      const adjustedWorkingDays = Math.max(0, days - absenceDays[index]);
      return adjustedWorkingDays > 0 ? (totalDaysDeclared[index] / adjustedWorkingDays) * 100 : 0;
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
      return days > 0 ? (totalDaysDeclared[index] / (days - absenceDays[index])) * 100 : 0;
    });
    
    setMetrics({
      totalDaysDeclared,
      totalDaysBilled,
      absenceDays,
      workingDays,
      intercontractDays,
      staffingRate,
      billingRateWithPipe,
      billingRateWithoutPipe,
      invoicingRateWithoutPipe,
      invoicingRateWithPipe
    });
  }, [consultant, year, absenceDays]);

  // Display all consultant missions without any filtering
  const allMissions = consultant.missions;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-[95vw] md:max-w-[90vw] lg:max-w-[85vw] w-full">
        <DialogHeader>
          <DialogTitle className="text-xl">
            Détails - {consultant.full_name}
          </DialogTitle>
        </DialogHeader>
        
        <div className="mt-4 max-h-[70vh] overflow-x-auto overflow-y-auto">
          <table className="w-full text-sm min-w-max">
            <thead className="sticky top-0 bg-white">
              <tr className="border-b">
                <th className="text-left p-4 max-w-[250px]">Missions / Absences / Métriques</th>
                <th className="text-right p-4 whitespace-nowrap w-20">TJM</th>
                {months.map(month => (
                  <th key={month} className="text-right p-2 whitespace-nowrap w-16">{month}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* Add Absences row */}
              <tr className="border-b bg-gray-50">
                <td className="p-4 font-medium max-w-[250px]">Absences</td>
                <td className="text-right p-4">-</td>
                {absenceDays.map((days, index) => (
                  <td key={index} className="text-right p-2">
                    {days > 0 ? days : '-'}
                  </td>
                ))}
              </tr>
              {allMissions.map(mission => (
                <tr key={mission.id} className="border-b hover:bg-gray-50">
                  <td className="p-4 max-w-[250px] break-words">{mission.mission.label}</td>
                  <td className="text-right p-4">{mission.mission.tjm}€</td>
                  {months.map((_, index) => {
                    const monthStr = `${year}-${String(index + 1).padStart(2, '0')}`;
                    const days = mission.monthly_days.find(md => md.month === monthStr)?.days || 0;
                    return (
                      <td key={monthStr} className="text-right p-2">
                        {days || '-'}
                      </td>
                    );
                  })}
                </tr>
              ))}
              
              {/* Metrics section with separator */}
              <tr className="border-b bg-gray-200">
                <td colSpan={14} className="py-2 px-4 font-semibold">Métriques</td>
              </tr>
              
              {/* Metrics rows */}
              <tr className="border-b hover:bg-gray-50">
                <td className="p-4 font-medium max-w-[250px]">Jours ouvrés</td>
                <td className="text-right p-4">-</td>
                {metrics.workingDays.map((days, i) => (
                  <td key={i} className="text-right p-2">{days}</td>
                ))}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="p-4 font-medium max-w-[250px]">Jours déclarés</td>
                <td className="text-right p-4">-</td>
                {metrics.totalDaysDeclared.map((days, i) => (
                  <td key={i} className="text-right p-2">{days.toFixed(1)}</td>
                ))}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="p-4 font-medium max-w-[250px]">Jours facturés</td>
                <td className="text-right p-4">-</td>
                {metrics.totalDaysBilled.map((days, i) => (
                  <td key={i} className="text-right p-2">{days.toFixed(1)}</td>
                ))}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="p-4 font-medium max-w-[250px]">Absences</td>
                <td className="text-right p-4">-</td>
                {metrics.absenceDays.map((days, i) => (
                  <td key={i} className="text-right p-2">{days > 0 ? days.toFixed(1) : '-'}</td>
                ))}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="p-4 font-medium max-w-[250px]">Inter-contrat</td>
                <td className="text-right p-4">-</td>
                {metrics.intercontractDays.map((days, i) => (
                  <td key={i} className="text-right p-2">{days.toFixed(1)}</td>
                ))}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="p-4 font-medium max-w-[250px]">Taux de staffing</td>
                <td className="text-right p-4">-</td>
                {metrics.staffingRate.map((rate, i) => (
                  <td key={i} className="text-right p-2">{rate.toFixed(1)}%</td>
                ))}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="p-4 font-medium max-w-[250px]">Taux de facturation (hors pipe)</td>
                <td className="text-right p-4">-</td>
                {metrics.billingRateWithoutPipe.map((rate, i) => (
                  <td key={i} className="text-right p-2">{rate.toFixed(1)}%</td>
                ))}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="p-4 font-medium max-w-[250px]">Taux de facturation (avec pipe)</td>
                <td className="text-right p-4">-</td>
                {metrics.billingRateWithPipe.map((rate, i) => (
                  <td key={i} className="text-right p-2">{rate.toFixed(1)}%</td>
                ))}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="p-4 font-medium max-w-[250px]">Taux d'invoice (hors pipe)</td>
                <td className="text-right p-4">-</td>
                {metrics.invoicingRateWithoutPipe.map((rate, i) => (
                  <td key={i} className="text-right p-2">{rate.toFixed(1)}%</td>
                ))}
              </tr>
              <tr className="border-b hover:bg-gray-50">
                <td className="p-4 font-medium max-w-[250px]">Taux d'invoice (avec pipe)</td>
                <td className="text-right p-4">-</td>
                {metrics.invoicingRateWithPipe.map((rate, i) => (
                  <td key={i} className="text-right p-2">{rate.toFixed(1)}%</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
} 