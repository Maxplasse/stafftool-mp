interface KPICardProps {
  title: string;
  value: number;
  cible: number;
}

export function KPICard({ title, value, cible }: KPICardProps) {
  return (
    <div className="rounded-lg bg-card p-6 shadow-sm">
      <h3 className="text-lg text-muted-foreground">{title}</h3>
      <div className="mt-2 flex flex-col gap-1">
        <p className="text-4xl font-bold">{value.toLocaleString()}€</p>
        <p className="text-sm text-muted-foreground">
          Cible: {cible.toLocaleString()}€
        </p>
      </div>
    </div>
  );
} 