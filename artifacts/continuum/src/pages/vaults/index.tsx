import { useListVaults } from "@workspace/api-client-react";
import { AppLayout, StatusBadge, CopyText } from "@/components/layout";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, Shield, Clock, ArrowRight } from "lucide-react";
import { Progress } from "@/components/ui/progress";

export default function VaultsList() {
  const { data: vaults, isLoading } = useListVaults();

  return (
    <AppLayout>
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight mb-2">Vaults</h1>
            <p className="text-muted-foreground font-mono text-sm">Manage your cryptographic inheritance protocols.</p>
          </div>
          <Link href="/vaults/new">
            <Button className="font-mono uppercase tracking-wide text-xs">
              <Plus className="w-4 h-4 mr-2" />
              New Vault
            </Button>
          </Link>
        </div>

        {isLoading ? (
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => (
              <Skeleton key={i} className="h-32 w-full" />
            ))}
          </div>
        ) : !vaults || vaults.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 border border-dashed rounded-lg bg-card/30">
            <div className="p-4 bg-secondary rounded-full mb-4">
              <Shield className="h-8 w-8 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-medium mb-2">No active vaults</h3>
            <p className="text-sm text-muted-foreground mb-6 text-center max-w-sm">
              Create a new vault to set up a dead man's switch and secure your legacy through a multi-signature protocol.
            </p>
            <Link href="/vaults/new">
              <Button variant="outline" className="font-mono uppercase tracking-wide text-xs">
                Create First Vault
              </Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {vaults.map(vault => (
              <Link key={vault.id} href={`/vaults/${vault.id}`}>
                <Card className="hover:border-primary/50 transition-colors cursor-pointer group bg-card border-border overflow-hidden relative">
                  <div className={`absolute top-0 left-0 w-1 h-full ${vault.status === 'active' ? 'bg-chart-2' : vault.status === 'triggered' ? 'bg-primary' : 'bg-muted'}`} />
                  <CardContent className="p-6 pl-8">
                    <div className="flex flex-col md:flex-row gap-6 md:items-center justify-between">
                      <div className="space-y-2">
                        <div className="flex items-center gap-3">
                          <h3 className="text-xl font-bold">{vault.name}</h3>
                          <StatusBadge status={vault.status} />
                        </div>
                        <div className="text-sm text-muted-foreground flex flex-wrap items-center gap-x-6 gap-y-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs opacity-70">ID:</span>
                            <span className="font-mono text-xs text-foreground">{vault.id}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs opacity-70">OWNER:</span>
                            <CopyText text={vault.ownerPubkey} />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col md:items-end gap-3 min-w-[200px]">
                        {vault.status === 'active' && vault.daysUntilTrigger !== null && (
                          <div className="w-full text-right">
                            <div className="flex justify-between items-center mb-1.5 text-xs font-mono">
                              <span className="text-muted-foreground flex items-center gap-1"><Clock className="w-3 h-3" /> TTL</span>
                              <span className={vault.daysUntilTrigger < 10 ? "text-primary font-bold" : "text-foreground"}>
                                {vault.daysUntilTrigger} / {vault.inactivityThresholdDays} days
                              </span>
                            </div>
                            <Progress 
                              value={Math.max(0, 100 - ((vault.daysUntilTrigger / vault.inactivityThresholdDays) * 100))} 
                              className="h-1.5 bg-secondary" 
                              indicatorClassName={vault.daysUntilTrigger < 10 ? "bg-primary" : "bg-chart-2"}
                            />
                          </div>
                        )}
                        
                        <div className="flex items-center gap-2 text-xs font-mono text-primary group-hover:underline uppercase tracking-wider">
                          Inspect <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}