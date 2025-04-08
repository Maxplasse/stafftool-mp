import { Button } from "@/components/ui/button";
import { PlusCircle, Info } from "lucide-react";
import { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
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
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const months = ["Janv.", "Fév.", "Mars", "Avril", "Mai", "Juin", "Juillet", "Aout", "Sept.", "Oct.", "Nov.", "Dec."];

export default function CreateGraph() {
  const { isSelecting, setIsSelecting, selectedRows } = useGraphSelection();
  const [showGraph, setShowGraph] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);

  const startSelection = () => {
    // Reset any previous selection
    setIsSelecting(false);
    setTimeout(() => {
      setIsSelecting(true);
      document.body.classList.add('selecting-mode');
      setShowInstructions(true);
      setShowGraph(false);
    }, 10);
  };

  const resetSelection = () => {
    setIsSelecting(false);
    document.body.classList.remove('selecting-mode');
    setShowGraph(false);
    setShowInstructions(false);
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
      setShowInstructions(false);
      document.body.classList.remove('selecting-mode');
    }
  }, [selectedRows]);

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

      {/* Instructions Dialog */}
      <Dialog open={showInstructions} onOpenChange={setShowInstructions}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Comment créer un graphique</DialogTitle>
            <DialogDescription>
              Suivez ces étapes pour créer un graphique comparatif
            </DialogDescription>
          </DialogHeader>
          <Alert className="bg-blue-50 border-blue-200">
            <Info className="h-5 w-5 text-blue-500" />
            <AlertTitle>Instructions</AlertTitle>
            <AlertDescription className="mt-2">
              <ol className="list-decimal pl-5 space-y-2">
                <li>Sélectionnez un premier indicateur dans le tableau en cliquant sur sa ligne</li>
                <li>Sélectionnez un deuxième indicateur différent</li>
                <li>Le graphique comparatif apparaîtra automatiquement</li>
              </ol>
              <p className="mt-3 text-sm font-medium">Vous devez sélectionner exactement deux indicateurs pour créer un graphique.</p>
            </AlertDescription>
          </Alert>
        </DialogContent>
      </Dialog>

      {/* Graph Dialog */}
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