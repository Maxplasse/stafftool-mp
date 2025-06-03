import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DayPicker } from "react-day-picker";

import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

export type CalendarProps = React.ComponentProps<typeof DayPicker> & {
  onRangeSelect?: (start: Date, end: Date) => void;
  hideCaption?: boolean;
};

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  onRangeSelect,
  hideCaption,
  ...props
}: CalendarProps) {
  const [isDragging, setIsDragging] = React.useState(false);
  const [dragStartDate, setDragStartDate] = React.useState<Date | null>(null);
  const [currentHoverDate, setCurrentHoverDate] = React.useState<Date | null>(null);

  const handleMouseDown = (date: Date) => {
    setIsDragging(true);
    setDragStartDate(date);
    setCurrentHoverDate(date);
  };

  const handleMouseEnter = (date: Date) => {
    if (isDragging) {
      setCurrentHoverDate(date);
    }
  };

  const handleMouseUp = (date: Date) => {
    if (isDragging && dragStartDate) {
      setIsDragging(false);
      const startDate = new Date(Math.min(dragStartDate.getTime(), date.getTime()));
      const endDate = new Date(Math.max(dragStartDate.getTime(), date.getTime()));
      onRangeSelect?.(startDate, endDate);
      setDragStartDate(null);
      setCurrentHoverDate(null);
    }
  };

  // Calculate the range style for visual feedback
  const isInRange = (date: Date) => {
    if (!isDragging || !dragStartDate || !currentHoverDate) return false;
    const time = date.getTime();
    const start = Math.min(dragStartDate.getTime(), currentHoverDate.getTime());
    const end = Math.max(dragStartDate.getTime(), currentHoverDate.getTime());
    return time >= start && time <= end;
  };

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn("p-3 w-full", className)}
      classNames={{
        months: "flex flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0 w-full",
        month: "space-y-4 w-full",
        caption: cn("flex justify-center pt-1 relative items-center", hideCaption && "hidden"),
        caption_label: cn("text-sm font-medium", hideCaption && "hidden"),
        nav: cn("space-x-1 flex items-center", hideCaption && "hidden"),
        nav_button: cn(
          buttonVariants({ variant: "outline" }),
          "h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100",
          hideCaption && "hidden"
        ),
        nav_button_previous: "absolute left-1",
        nav_button_next: "absolute right-1",
        table: "w-full border-collapse space-y-1",
        head_row: "flex w-full text-center",
        head_cell:
          "text-muted-foreground rounded-md w-full font-normal text-[0.8rem] text-center",
        row: "flex w-full my-8",
        cell: "text-center text-sm p-0 relative h-9 w-full [&:has([aria-selected].day-range-end)]:rounded-r-md [&:has([aria-selected].day-outside)]:bg-accent/50 [&:has([aria-selected])]:bg-accent first:[&:has([aria-selected])]:rounded-l-md last:[&:has([aria-selected])]:rounded-r-md focus-within:relative focus-within:z-20",
        day: cn(
          buttonVariants({ variant: "ghost" }),
          "h-9 w-full p-0 font-normal aria-selected:opacity-100 text-center justify-center"
        ),
        day_range_end: "day-range-end",
        day_selected:
          "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
        day_today: "bg-accent text-accent-foreground",
        day_outside:
          "day-outside text-muted-foreground opacity-50 aria-selected:bg-accent/50 aria-selected:text-muted-foreground aria-selected:opacity-30",
        day_disabled: "text-muted-foreground opacity-50",
        day_range_middle:
          "aria-selected:bg-accent aria-selected:text-accent-foreground",
        day_hidden: "invisible",
        ...classNames,
      }}
      components={{
        IconLeft: () => <></>,
        IconRight: () => <></>,
        Day: ({ date, ...dayProps }) => (
          <button
            {...dayProps}
            onMouseDown={(e) => {
              e.preventDefault();
              handleMouseDown(date);
            }}
            onMouseEnter={() => handleMouseEnter(date)}
            onMouseUp={() => handleMouseUp(date)}
            className="flex justify-center items-center w-full h-full"
          >
            {date.getDate()}
          </button>
        ),
      }}
      {...props}
    />
  );
}
Calendar.displayName = "Calendar";

export { Calendar };
