import { useState } from 'react';
import '../styles/dashboard.css';

const Dashboard = () => {
  const [isSelectingGraph, setIsSelectingGraph] = useState(false);
  const [selectedLines, setSelectedLines] = useState([]);

  const handleCreateGraph = () => {
    setIsSelectingGraph(true);
  };

  const handleLineSelect = (lineId) => {
    if (!isSelectingGraph) return;
    
    setSelectedLines(prev => {
      if (prev.includes(lineId)) {
        return prev.filter(id => id !== lineId);
      }
      if (prev.length < 2) {
        return [...prev, lineId];
      }
      return prev;
    });

    if (selectedLines.length === 2) {
      // Create graph with selected lines
      createGraph(selectedLines);
      // Reset selection mode
      setIsSelectingGraph(false);
      setSelectedLines([]);
    }
  };

  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <h1>Dashboard</h1>
        <button 
          className="create-graph-btn"
          onClick={handleCreateGraph}
        >
          Créer graph
        </button>
      </div>

      {isSelectingGraph && (
        <div className="overlay active">
          <div className="board-selectable">
            {/* Your existing board content */}
            {lines.map(line => (
              <div
                key={line.id}
                className={`line-selectable ${selectedLines.includes(line.id) ? 'line-selected' : ''}`}
                onClick={() => handleLineSelect(line.id)}
              >
                {/* Line content */}
              </div>
            ))}
          </div>
        </div>
      )}
      {/* Rest of dashboard content */}
    </div>
  );
};

export default Dashboard; 