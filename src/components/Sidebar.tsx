import { useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Activity,
  BarChart3,
  Briefcase,
  Calendar,
  CheckSquare,
  ChevronLeft,
  LogOut,
  Menu,
  Users,
} from "lucide-react";
import { useState } from "react";

type NavItem = {
  title: string;
  icon: React.ElementType;
  href: string;
  roles: string[];
};

const navItems: NavItem[] = [
  {
    title: "Activités",
    icon: Activity,
    href: "/activities",
    roles: ["admin", "manager", "consultant"],
  },
  {
    title: "Prévisionnel",
    icon: Calendar,
    href: "/forecast",
    roles: ["admin", "manager", "consultant"],
  },
  {
    title: "Missions",
    icon: Briefcase,
    href: "/missions",
    roles: ["admin", "manager", "consultant"],
  },
  {
    title: "Clients",
    icon: Users,
    href: "/clients",
    roles: ["admin", "manager", "consultant"],
  },
  {
    title: "Approbation",
    icon: CheckSquare,
    href: "/approval",
    roles: ["admin", "manager"],
  },
  {
    title: "Dashboard",
    icon: BarChart3,
    href: "/dashboard",
    roles: ["admin", "manager"],
  },
];

interface SidebarProps {
  userRole?: string;
}

export function Sidebar({ userRole = "consultant" }: SidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const filteredNavItems = navItems.filter((item) =>
    item.roles.includes(userRole)
  );

  return (
    <div
      className={cn(
        "relative flex flex-col h-screen border-r bg-white/50 backdrop-blur-sm transition-all duration-300",
        isCollapsed ? "w-[80px]" : "w-[240px]"
      )}
    >
      <div className="flex h-14 items-center justify-between px-4 border-b">
        {!isCollapsed && (
          <img src="/stafftool.png" alt="StaffTool Logo" className="h-6" />
        )}
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto"
          onClick={() => setIsCollapsed(!isCollapsed)}
        >
          {isCollapsed ? <Menu className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </Button>
      </div>
      <ScrollArea className="flex-1 py-2">
        <nav className="grid gap-1 px-2">
          {filteredNavItems.map((item, index) => {
            const isActive = location.pathname === item.href;
            return (
              <Button
                key={index}
                variant={isActive ? "secondary" : "ghost"}
                className={cn(
                  "w-full justify-start gap-2",
                  isCollapsed && "justify-center"
                )}
                onClick={() => navigate(item.href)}
              >
                <item.icon className="h-4 w-4" />
                {!isCollapsed && <span>{item.title}</span>}
              </Button>
            );
          })}
        </nav>
      </ScrollArea>
      <div className="h-14 border-t flex items-center px-2">
        <Button
          variant="ghost"
          className={cn(
            "w-full justify-start gap-2",
            isCollapsed && "justify-center"
          )}
          onClick={() => navigate("/login")}
        >
          <LogOut className="h-4 w-4" />
          {!isCollapsed && <span>Déconnexion</span>}
        </Button>
      </div>
    </div>
  );
}
