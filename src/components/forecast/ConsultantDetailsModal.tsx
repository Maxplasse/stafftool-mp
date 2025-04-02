import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MissionConsultant } from "@/lib/forecast";
import React from "react";
import { useAbsences } from "@/hooks/useAbsences";

interface ConsultantDetailsModalProps {
  consultant: {
    id: string;
    full_name: string;
    missions: MissionConsultant[];
  } | null;
  year: number;
  isOpen: boolean;
  onClose: () => void;
}

export function ConsultantDetailsModal({ consultant, year, isOpen, onClose }: ConsultantDetailsModalProps) {
  if (!consultant) return null;

  const months = [
    "Janv.", "Fév.", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Aout", "Sept.", "Oct.", "Nov.", "Dec."
  ];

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

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="text-xl">
            Détails - {consultant.full_name}
          </DialogTitle>
        </DialogHeader>
        
        <div className="mt-4 max-h-[70vh] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white">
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
              {consultant.missions.map(mission => (
                <tr key={mission.id} className="border-b hover:bg-gray-50">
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
              ))}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
} 