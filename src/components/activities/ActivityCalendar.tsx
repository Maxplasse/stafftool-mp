import { Calendar } from "@/components/ui/calendar";
import { fr } from "date-fns/locale";
import { CSSProperties } from "react";

interface Activity {
  date: string;
  duration: number;
  mission_id: string;
}

interface ActivityCalendarProps {
  date: Date;
  activities: Activity[];
  onMonthChange: (month: Date) => void;
  onDateSelect: (date: Date | undefined) => void;
  selectedDate?: Date;
  getMissionLabel: (missionId: string) => string;
  onActivityClick: (activity: Activity) => void;
}

export function ActivityCalendar({
  date,
  activities,
  onMonthChange,
  onDateSelect,
  selectedDate,
  getMissionLabel,
  onActivityClick,
}: ActivityCalendarProps) {
  const weekDays = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

  // Calcul des jours du mois pour la construction du calendrier
  const getDaysInMonth = (year: number, month: number) => {
    return new Date(year, month + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (year: number, month: number) => {
    const firstDay = new Date(year, month, 1).getDay();
    return firstDay === 0 ? 6 : firstDay - 1; // Ajustement pour commencer par lundi (0 = lundi, 6 = dimanche)
  };

  const year = date.getFullYear();
  const month = date.getMonth();
  const daysInMonth = getDaysInMonth(year, month);
  const firstDayOfMonth = getFirstDayOfMonth(year, month);

  // Construction des semaines pour l'affichage du tableau
  const weeks: (number | null)[][] = [];
  let day = 1;
  let dayCounter = 0;

  for (let i = 0; i < 6; i++) { // 6 semaines maximum par mois
    const week: (number | null)[] = [];
    for (let j = 0; j < 7; j++) { // 7 jours par semaine
      if (i === 0 && j < firstDayOfMonth || day > daysInMonth) {
        week.push(null);
      } else {
        week.push(day);
        day++;
      }
      dayCounter++;
    }
    weeks.push(week);
    if (day > daysInMonth && dayCounter % 7 === 0) break;
  }

  // Vérifie si un jour spécifique est un jour du weekend
  const isWeekend = (dayOfWeek: number) => {
    return dayOfWeek === 5 || dayOfWeek === 6; // 5 = Samedi, 6 = Dimanche
  };

  return (
    <div className="rounded-lg border">
      <div className="p-4">
        <div className="flex justify-between items-center mb-4">
          <button className="p-1 rounded-md hover:bg-gray-100" onClick={() => {
            const prevMonth = new Date(date);
            prevMonth.setMonth(prevMonth.getMonth() - 1);
            onMonthChange(prevMonth);
          }}>
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <div className="text-lg font-medium">
            {date.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
          </div>
          <button className="p-1 rounded-md hover:bg-gray-100" onClick={() => {
            const nextMonth = new Date(date);
            nextMonth.setMonth(nextMonth.getMonth() + 1);
            onMonthChange(nextMonth);
          }}>
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>
        </div>

        <table className="w-full border-collapse">
          <thead>
            <tr>
              {weekDays.map((day, index) => (
                <th key={index} className="text-sm text-gray-500 font-normal pb-2 text-center">
                  {day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week, weekIndex) => (
              <tr key={weekIndex} className="h-[100px]">
                {week.map((dayNum, dayIndex) => {
                  if (dayNum === null) {
                    return <td key={dayIndex} className="border bg-gray-50"></td>;
                  }

                  const currentDate = new Date(year, month, dayNum);
                  const dateString = currentDate.toISOString().split('T')[0];
                  const dayActivities = activities.filter(activity => activity.date === dateString);
                  
                  const isSelected = selectedDate && 
                    selectedDate.getDate() === currentDate.getDate() &&
                    selectedDate.getMonth() === currentDate.getMonth() &&
                    selectedDate.getFullYear() === currentDate.getFullYear();
                  
                  const isWeekendDay = isWeekend(dayIndex);
                  
                  return (
                    <td 
                      key={dayIndex}
                      onClick={() => onDateSelect(new Date(currentDate))}
                      className={`border align-top cursor-pointer hover:bg-gray-50 transition-colors relative ${
                        isSelected ? 'bg-blue-50' : ''
                      }`}
                    >
                      <div className="p-2">
                        <div className={`text-center mb-2 ${isWeekendDay ? 'text-gray-400' : ''}`}>
                          {dayNum}
                        </div>
                        <div className="space-y-1">
                          {dayActivities.map((activity, idx) => (
                            <div
                              key={idx}
                              className={`text-xs bg-primary/10 rounded p-1 w-[90%] mx-auto hover:bg-primary/20 ${
                                activity.duration === 0.5 ? 'h-[35px]' : 'h-[70px]'
                              }`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onActivityClick(activity);
                              }}
                            >
                              <div className="flex items-center gap-1">
                                <span className="font-medium whitespace-nowrap">{activity.duration}j</span>
                                <span className="truncate">{getMissionLabel(activity.mission_id)}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
