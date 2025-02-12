import { Button } from "@/components/ui/button";
import { PlusCircle } from "lucide-react";
import { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useGraphSelection } from "@/contexts/GraphSelectionContext";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { kpiGroups } from "./KPITable";

const months = ["Janv.", "Fév.", "Mars", "Avril", "Mai", "Juin", "Juillet", "Aout", "Sept.", "Oct.", "Nov.", "Dec."];

export default function CreateGraph() {
  const { isSelecting, setIsSelecting, selectedRows } = useGraphSelection();
  const [showGraph, setShowGraph] = useState(false);

  const startSelection = () => {
    setIsSelecting(true);
    document.body.classList.add('selecting-mode');
  };

  const resetSelection = () => {
    setIsSelecting(false);
    document.body.classList.remove('selecting-mode');
    setShowGraph(false);
  };

  // Find the selected metrics data
  const graphData = useMemo(() => {
    if (selectedRows.length !== 2) return [];

    // Find the metrics in kpiGroups
    const selectedMetrics = kpiGroups.flatMap(group => 
      group.metrics.filter(metric => 
        selectedRows.includes(metric.name)
      )
    );

    // Transform data for the chart - only use first 12 months (exclude total)
    return months.map((month, index) => ({
      month,
      [selectedMetrics[0]?.name]: selectedMetrics[0]?.values[index],
      [selectedMetrics[1]?.name]: selectedMetrics[1]?.values[index],
    }));
  }, [selectedRows]);

  useEffect(() => {
    if (selectedRows.length === 2) {
      setShowGraph(true);
      document.body.classList.remove('selecting-mode');
    }
  }, [selectedRows]);

  if (!showGraph) {
    return (
      <Button 
        onClick={startSelection}
        className="flex items-center gap-2"
        disabled={isSelecting}
      >
        <PlusCircle className="h-4 w-4" />
        Créer graph
      </Button>
    );
  }

  return (
    <>
      <Button 
        onClick={startSelection}
        className="flex items-center gap-2"
        disabled={isSelecting}
      >
        <PlusCircle className="h-4 w-4" />
        Créer graph
      </Button>

      <Dialog open={showGraph} onOpenChange={resetSelection}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Graphique comparatif</DialogTitle>
          </DialogHeader>
          {graphData.length > 0 && (
            <div className="h-[400px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={graphData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  {selectedRows.map((metricName, index) => (
                    <Line
                      key={metricName}
                      type="monotone"
                      dataKey={metricName}
                      stroke={index === 0 ? "#8884d8" : "#82ca9d"}
                      strokeWidth={2}
                      dot={{ r: 4 }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
} 