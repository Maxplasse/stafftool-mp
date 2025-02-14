import { useState } from "react";
import { useForecastData } from "@/hooks/useForecastData";
import { Layout } from "@/components/layout/Layout";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function Forecast() {
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const { data: forecast } = useForecastData(selectedYear);

  const months = [
    "Janv.", "Fév.", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Aout", "Sept.", "Oct.", "Nov.", "Dec."
  ];

  return (
    <Layout>
      <div className="animate-fade-in space-y-8 p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Mon prévisionnel</h1>
          <Select
            value={selectedYear.toString()}
            onValueChange={(value) => setSelectedYear(parseInt(value))}
          >
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[2024, 2025, 2026].map((year) => (
                <SelectItem key={year} value={year.toString()}>
                  {year}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">
                  Taux d'occupation
                </p>
                <div className="flex items-baseline justify-between">
                  <h2 className="text-3xl font-bold">{forecast?.occupancyRate.toFixed(0)}%</h2>
                  <p className="text-sm text-muted-foreground">
                    Cible: 90%
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">
                  Jours staffés
                </p>
                <div className="flex items-baseline justify-between">
                  <h2 className="text-3xl font-bold">{forecast?.staffedDays}</h2>
                  <p className="text-sm text-muted-foreground">
                    Total: {forecast?.totalDays}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">
                  Missions actives
                </p>
                <h2 className="text-3xl font-bold">{forecast?.activeMissions}</h2>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">
                  CA Prévisionnel
                </p>
                <h2 className="text-3xl font-bold">{(forecast?.forecastedRevenue / 1000000).toFixed(1)}M€</h2>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="rounded-lg border">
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
              {forecast?.monthlyAllocations.map(({ mission, allocations }) => (
                <tr key={mission.id} className="border-b">
                  <td className="p-4">{mission.label}</td>
                  <td className="text-right p-4">{mission.tjm}€</td>
                  {months.map((_, index) => {
                    const month = `${selectedYear}-${String(index + 1).padStart(2, '0')}`;
                    return (
                      <td key={month} className="text-right p-4">
                        {allocations[month] || '-'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
} 