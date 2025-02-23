import { Sidebar } from "@/components/navigation/Sidebar";
import MobileNav from "@/components/navigation/MobileNav";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-gray-100">
      <Sidebar />
      <main className="md:ml-[240px] min-h-screen pb-16 md:pb-0">
        {children}
      </main>
      <MobileNav />
    </div>
  );
} 