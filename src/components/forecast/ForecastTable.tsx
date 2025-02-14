import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const months = ["Janv.", "Fév.", "Mars", "Avril", "Mai", "Juin", "Juillet", "Aout", "Sept.", "Oct.", "Nov.", "Dec."];

interface ForecastRow {
  mission: string;
  tjm: number;
  monthlyDays: number[];
}

const mockData: ForecastRow[] = [
  {
    mission: "Formations Airt",
    tjm: 0,
    monthlyDays: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 0.5],
  },
  {
    mission: "LFM DC 2024",
    tjm: 900,
    monthlyDays: [0, 0, 0, 0, 0, 1.5, 0, 0, 0, 0, 0, 0],
  },
];

export function ForecastTable() {
  const formatDays = (days: number) => {
    return days === 0 ? "" : days.toString();
  };

  return (
    <div className="border rounded-lg">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Missions</TableHead>
            <TableHead className="text-right">TJM</TableHead>
            {months.map((month) => (
              <TableHead key={month} className="text-right">
                {month}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {mockData.map((row, index) => (
            <TableRow key={index}>
              <TableCell className="font-medium">{row.mission}</TableCell>
              <TableCell className="text-right">{row.tjm || "-"}</TableCell>
              {row.monthlyDays.map((days, idx) => (
                <TableCell key={idx} className="text-right">
                  {formatDays(days)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
} 