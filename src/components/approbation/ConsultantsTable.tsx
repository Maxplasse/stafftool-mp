import { Badge } from "@/components/ui/badge";

interface ConsultantsTableProps {
  consultants: Array<{
    id: string;
    full_name: string;
  }>;
  onCellClick: (consultantId: string, month: string) => void;
}

const months = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Aout", "Sept.", "Octobre", "Nov.", "Déc."
];

export function ConsultantsTable({ consultants, onCellClick }: ConsultantsTableProps) {
  return (
    <div className="mt-6 overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr>
            <th className="text-left p-2">Consultant</th>
            {months.map(month => (
              <th key={month} className="p-2">{month}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {consultants.map(consultant => (
            <tr key={consultant.id}>
              <td className="p-2">{consultant.full_name}</td>
              {months.map((month, index) => (
                <td key={month} className="p-2">
                  <Badge 
                    variant="outline"
                    className="cursor-pointer hover:bg-secondary"
                    onClick={() => onCellClick(consultant.id, `2024-${String(index + 1).padStart(2, '0')}`)}
                  >
                    Validé
                  </Badge>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
} 