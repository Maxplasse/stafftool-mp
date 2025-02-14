import React from 'react';
import { Link } from 'react-router-dom';
import { LayoutGrid, FileText, Users, Building2, ClipboardCheck, BarChart3, Briefcase } from "lucide-react";

function Sidebar() {
  return (
    <div className="w-64 bg-card h-screen p-4 border-r">
      <nav className="space-y-2">
        <Link to="/dashboard" className="flex items-center gap-2 p-2 hover:bg-muted rounded-lg">
          <LayoutGrid className="h-4 w-4" />
          Dashboard
        </Link>
        <Link to="/missions" className="flex items-center gap-2 p-2 hover:bg-muted rounded-lg">
          <Briefcase className="h-4 w-4" />
          Missions
        </Link>
        <Link to="/activities" className="flex items-center gap-2 p-2 hover:bg-muted rounded-lg">
          <FileText className="h-4 w-4" />
          Activités
        </Link>
        <Link to="/expertises" className="flex items-center gap-2 p-2 hover:bg-muted rounded-lg">
          <Users className="h-4 w-4" />
          Expertises
        </Link>
        {/* ... other links ... */}
      </nav>
    </div>
  );
}

export default Sidebar; 