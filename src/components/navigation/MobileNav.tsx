import { useLocation } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { Activity, Calendar, Briefcase, Users, CheckSquare, BarChart3, Code2 } from "lucide-react";

const navItems = [
  {
    label: "Activités",
    href: "/activities",
    icon: Activity
  },
  {
    label: "Prévisionnel",
    href: "/forecast",
    icon: Calendar
  },
  {
    label: "Missions",
    href: "/missions",
    icon: Briefcase
  },
  {
    label: "Clients",
    href: "/clients",
    icon: Users
  },
  {
    label: "Approbation",
    href: "/approbation",
    icon: CheckSquare
  },
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: BarChart3
  },
  {
    label: "Expertises",
    href: "/expertises",
    icon: Code2
  }
];

export default function MobileNav() {
  const location = useLocation();

  return (
    <nav className="block fixed bottom-0 left-0 right-0 z-50 h-16 bg-white border-t md:hidden">
      <div className="flex h-full">
        {navItems.map((item) => (
          <Link
            key={item.href}
            to={item.href}
            className={`flex-1 flex flex-col items-center justify-center ${
              location.pathname === item.href ? "text-primary" : "text-muted-foreground"
            }`}
          >
            <item.icon size={20} />
            <span className="text-xs mt-1">{item.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
} 