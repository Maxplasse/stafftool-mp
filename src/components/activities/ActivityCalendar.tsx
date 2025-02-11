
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
  const modifiers = {
    booked: activities.map(activity => new Date(activity.date)),
  };

  const modifiersStyles: Record<string, CSSProperties> = {
    booked: {
      color: 'inherit',
      position: 'relative'
    },
  };

  return (
    <div className="rounded-lg border">
      <Calendar
        mode="single"
        month={date}
        onMonthChange={onMonthChange}
        locale={fr}
        weekStartsOn={1}
        className="w-full h-[800px] [&_.rdp-table]:h-full [&_.rdp-tbody]:h-full [&_.rdp-cell]:h-full [&_.rdp-head_cell]:h-16 [&_.rdp-tbody_tr]:h-[calc((800px-4rem)/6)]"
        selected={selectedDate}
        onSelect={onDateSelect}
        modifiers={modifiers}
        modifiersStyles={modifiersStyles}
        components={{
          Day: ({ date: dayDate, ...props }) => {
            const dayActivities = activities.filter(
              activity => activity.date === dayDate.toISOString().split('T')[0]
            );
            
            return (
              <div 
                onClick={() => onDateSelect(dayDate)}
                className="h-full border-t p-2 cursor-pointer hover:bg-accent/50 transition-colors group"
              >
                <div className="text-sm font-medium mb-1">{dayDate.getDate()}</div>
                <div className="space-y-1">
                  {dayActivities.map((activity, index) => (
                    <div
                      key={index}
                      className={`text-xs bg-primary/10 rounded p-1 w-[90%] mx-auto group-hover:bg-primary/20 ${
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
            );
          }
        }}
      />
    </div>
  );
}
