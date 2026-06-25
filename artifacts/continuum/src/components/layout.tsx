import { Link, useLocation } from "wouter";
import { Copy, Check } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  const navItems = [
    { href: "/", label: "Dashboard" },
    { href: "/vaults", label: "Vaults" },
  ];

  return (
    <div className="min-h-[100dvh] flex flex-col md:flex-row bg-background text-foreground selection:bg-primary/30">
      <aside className="w-full md:w-64 border-b md:border-r border-border bg-card p-6 flex flex-col">
        <div className="flex items-center gap-3 mb-10">
          <div className="w-8 h-8 rounded bg-primary flex items-center justify-center font-mono font-bold text-primary-foreground">
            C
          </div>
          <span className="font-bold text-xl tracking-tight">Continuum</span>
        </div>
        
        <nav className="flex-1 space-y-1">
          {navItems.map((item) => {
            const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
            return (
              <Link 
                key={item.href} 
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-md transition-colors text-sm font-medium",
                  isActive 
                    ? "bg-primary/10 text-primary" 
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto pt-6 border-t border-border">
          <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-chart-2 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-chart-2"></span>
            </span>
            System Online
          </div>
        </div>
      </aside>
      
      <main className="flex-1 overflow-auto">
        <div className="max-w-6xl mx-auto p-6 md:p-10">
          {children}
        </div>
      </main>
    </div>
  );
}

export function CopyText({ text, truncate = true, className }: { text: string; truncate?: boolean; className?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const displayText = truncate && text.length > 16 
    ? `${text.slice(0, 8)}...${text.slice(-8)}` 
    : text;

  return (
    <div className={cn("flex items-center gap-2 inline-flex", className)}>
      <span className="font-mono text-xs text-muted-foreground">{displayText}</span>
      <button 
        onClick={handleCopy}
        className="p-1 text-muted-foreground hover:text-primary transition-colors focus:outline-none focus:ring-1 focus:ring-primary rounded"
        title="Copy to clipboard"
      >
        {copied ? <Check className="w-3.5 h-3.5 text-chart-2" /> : <Copy className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  let colorClass = "bg-muted text-muted-foreground border-muted-border";
  if (status === "active") colorClass = "bg-chart-2/10 text-chart-2 border-chart-2/20";
  if (status === "triggered") colorClass = "bg-primary/10 text-primary border-primary/20";
  if (status === "pending") colorClass = "bg-primary/10 text-primary border-primary/20";
  if (status === "paid") colorClass = "bg-chart-2/10 text-chart-2 border-chart-2/20";
  if (status === "expired") colorClass = "bg-destructive/10 text-destructive border-destructive/20";
  
  return (
    <span className={cn("px-2 py-0.5 rounded-full text-xs font-mono uppercase tracking-wider border", colorClass)}>
      {status}
    </span>
  );
}
