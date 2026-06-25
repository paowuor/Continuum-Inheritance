import { useGetDashboard } from "@workspace/api-client-react";
import { AppLayout, StatusBadge } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, Shield, AlertTriangle, Users, Zap, Clock } from "lucide-react";

export default function Dashboard() {
  const { data: dashboard, isLoading } = useGetDashboard();

  if (isLoading) {
    return (
      <AppLayout>
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-32 w-full" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Skeleton className="h-96 w-full" />
            <Skeleton className="h-96 w-full" />
          </div>
        </div>
      </AppLayout>
    );
  }

  if (!dashboard) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-64 border border-dashed rounded-lg">
          <div className="text-center">
            <AlertTriangle className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
            <h3 className="text-lg font-medium">Unable to load dashboard</h3>
            <p className="text-sm text-muted-foreground">Please check your connection and try again.</p>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-2">Protocol Status</h1>
          <p className="text-muted-foreground font-mono text-sm">Global overview of active inheritance vaults.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="bg-card/50 border-border">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Active Vaults</CardTitle>
              <Shield className="h-4 w-4 text-chart-2" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold font-mono">{dashboard.activeVaults}</div>
              <p className="text-xs text-muted-foreground mt-1">Out of {dashboard.totalVaults} total</p>
            </CardContent>
          </Card>
          <Card className="bg-card/50 border-border">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Triggered</CardTitle>
              <AlertTriangle className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold font-mono">{dashboard.triggeredVaults}</div>
              <p className="text-xs text-muted-foreground mt-1">In recovery phase</p>
            </CardContent>
          </Card>
          <Card className="bg-card/50 border-border">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Pings</CardTitle>
              <Activity className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold font-mono">{dashboard.totalPings}</div>
              <p className="text-xs text-muted-foreground mt-1">Proof-of-life checks</p>
            </CardContent>
          </Card>
          <Card className="bg-card/50 border-border">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Beneficiaries</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold font-mono">{dashboard.totalBeneficiaries}</div>
              <p className="text-xs text-muted-foreground mt-1">Registered recipients</p>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Zap className="h-4 w-4 text-primary" />
                Recent Proof-of-Life Pings
              </CardTitle>
            </CardHeader>
            <CardContent>
              {dashboard.recentPings.length === 0 ? (
                <div className="text-center py-6 text-sm text-muted-foreground">
                  No recent pings recorded.
                </div>
              ) : (
                <div className="space-y-4">
                  {dashboard.recentPings.map(ping => (
                    <div key={ping.id} className="flex items-center justify-between p-3 rounded-lg bg-secondary/50 border border-border">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-background rounded-md">
                          <Activity className="h-4 w-4 text-muted-foreground" />
                        </div>
                        <div>
                          <p className="text-sm font-medium font-mono">Vault #{ping.vaultId}</p>
                          <p className="text-xs text-muted-foreground font-mono flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {new Date(ping.createdAt).toLocaleString()}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-bold font-mono text-primary">{ping.amountSats} sats</div>
                        <StatusBadge status={ping.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="text-lg">Vault Status Breakdown</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {dashboard.vaultStatusBreakdown.map(stat => (
                  <div key={stat.status} className="flex items-center">
                    <div className="w-24 text-sm font-medium uppercase tracking-wider text-muted-foreground">{stat.status}</div>
                    <div className="flex-1 ml-4">
                      <div className="h-2 rounded-full bg-secondary overflow-hidden">
                        <div 
                          className={`h-full ${stat.status === 'active' ? 'bg-chart-2' : stat.status === 'triggered' ? 'bg-primary' : 'bg-muted-foreground'}`} 
                          style={{ width: `${dashboard.totalVaults > 0 ? (stat.count / dashboard.totalVaults) * 100 : 0}%` }}
                        />
                      </div>
                    </div>
                    <div className="w-12 text-right text-sm font-mono">{stat.count}</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppLayout>
  );
}