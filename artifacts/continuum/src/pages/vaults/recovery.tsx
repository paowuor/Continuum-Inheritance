import {
  useGetRecoveryPackages,
  useGetVault,
  useListNotifications,
  getGetRecoveryPackagesQueryKey,
  getGetVaultQueryKey,
  getListNotificationsQueryKey,
} from "@workspace/api-client-react";
import { AppLayout, StatusBadge, CopyText } from "@/components/layout";
import { useParams, Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Lock,
  Eye,
  EyeOff,
  Shield,
  ArrowLeft,
  AlertTriangle,
  Mail,
  Webhook,
  CheckCircle,
  XCircle,
  Clock,
  Beaker,
} from "lucide-react";
import { useState } from "react";

function NotificationStatusIcon({ status }: { status: string }) {
  if (status === "sent") return <CheckCircle className="h-4 w-4 text-chart-2" />;
  if (status === "failed") return <XCircle className="h-4 w-4 text-destructive" />;
  if (status === "simulated") return <Beaker className="h-4 w-4 text-primary" />;
  return <Clock className="h-4 w-4 text-muted-foreground" />;
}

function NotificationStatusBadge({ status }: { status: string }) {
  const variants: Record<string, string> = {
    sent: "bg-chart-2/10 text-chart-2 border-chart-2/30",
    failed: "bg-destructive/10 text-destructive border-destructive/30",
    simulated: "bg-primary/10 text-primary border-primary/30",
    pending: "bg-muted text-muted-foreground border-border",
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono border ${variants[status] ?? variants.pending}`}>
      <NotificationStatusIcon status={status} />
      {status}
    </span>
  );
}

export default function VaultRecovery() {
  const { id } = useParams();
  const vaultId = parseInt(id || "0", 10);

  const { data: vault, isLoading: vaultLoading } = useGetVault(vaultId, {
    query: { enabled: !!vaultId, queryKey: getGetVaultQueryKey(vaultId) },
  });

  const { data: packages, isLoading: packagesLoading } = useGetRecoveryPackages(vaultId, {
    query: { enabled: !!vaultId, queryKey: getGetRecoveryPackagesQueryKey(vaultId) },
  });

  const { data: notifications, isLoading: notificationsLoading } = useListNotifications(vaultId, {
    query: { enabled: !!vaultId, queryKey: getListNotificationsQueryKey(vaultId), refetchInterval: 5000 },
  });

  const [revealedPackages, setRevealedPackages] = useState<Record<number, boolean>>({});

  const toggleReveal = (pkgId: number) => {
    setRevealedPackages((prev) => ({ ...prev, [pkgId]: !prev[pkgId] }));
  };

  if (vaultLoading || packagesLoading) {
    return (
      <AppLayout>
        <div className="space-y-6">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AppLayout>
    );
  }

  if (!vault || !packages) return <AppLayout><div>Data not found.</div></AppLayout>;

  const sentCount = notifications?.filter((n) => n.status === "sent").length ?? 0;
  const failedCount = notifications?.filter((n) => n.status === "failed").length ?? 0;
  const simulatedCount = notifications?.filter((n) => n.status === "simulated").length ?? 0;

  return (
    <AppLayout>
      <div className="space-y-8 max-w-4xl mx-auto">
        <div className="mb-4">
          <Link href={`/vaults/${vault.id}`}>
            <Button variant="ghost" size="sm" className="font-mono text-xs uppercase tracking-wider text-muted-foreground hover:text-foreground pl-0">
              <ArrowLeft className="w-4 h-4 mr-2" /> Back to Vault
            </Button>
          </Link>
        </div>

        <div>
          <div className="flex items-center gap-3 mb-2">
            <h1 className="text-3xl font-bold tracking-tight">Recovery Packages</h1>
            <StatusBadge status={vault.status} />
          </div>
          <p className="text-muted-foreground font-mono text-sm flex items-center gap-2">
            <Shield className="w-4 h-4" /> Vault #{vault.id}: {vault.name}
          </p>
        </div>

        {vault.status !== "triggered" && vault.status !== "recovered" ? (
          <Card className="bg-destructive/10 border-destructive/30">
            <CardContent className="p-8 text-center">
              <AlertTriangle className="w-12 h-12 text-destructive mx-auto mb-4" />
              <h3 className="text-xl font-bold mb-2 text-destructive">Recovery Unavailable</h3>
              <p className="text-muted-foreground font-mono text-sm">
                These packages are sealed. The vault must be in a triggered state to access recovery payloads.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {packages.length === 0 ? (
              <div className="text-center py-12 border border-dashed rounded-lg bg-card/50">
                <Lock className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
                <h3 className="text-lg font-medium">No payloads generated</h3>
                <p className="text-sm text-muted-foreground">No recovery packages were created for this vault.</p>
              </div>
            ) : (
              packages.map((pkg) => {
                const isRevealed = revealedPackages[pkg.id];
                const pkgNotifs = notifications?.filter((n) => n.beneficiaryId === pkg.beneficiaryId) ?? [];
                return (
                  <Card key={pkg.id} className="bg-card border-border overflow-hidden">
                    <CardHeader className="bg-secondary/50 border-b border-border flex flex-row items-center justify-between py-4">
                      <div>
                        <CardTitle className="text-lg flex items-center gap-2">
                          <Lock className="w-4 h-4 text-primary" /> {pkg.beneficiaryName}
                        </CardTitle>
                        <CardDescription className="font-mono text-xs mt-1">
                          Released: {pkg.releasedAt ? new Date(pkg.releasedAt).toLocaleString() : "Pending"}
                        </CardDescription>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="font-mono text-xs uppercase tracking-wider"
                        onClick={() => toggleReveal(pkg.id)}
                      >
                        {isRevealed ? (
                          <><EyeOff className="w-4 h-4 mr-2" /> Hide Payload</>
                        ) : (
                          <><Eye className="w-4 h-4 mr-2" /> Reveal Payload</>
                        )}
                      </Button>
                    </CardHeader>

                    <CardContent className="p-0">
                      <div className="relative">
                        <div className={`p-6 bg-background font-mono text-xs text-muted-foreground break-all whitespace-pre-wrap transition-all duration-300 ${!isRevealed ? "blur-md opacity-50 select-none" : ""}`}>
                          {pkg.encryptedPayload}
                        </div>
                        {!isRevealed && (
                          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <div className="px-4 py-2 bg-card border border-border rounded shadow-lg flex items-center gap-2 font-mono text-xs uppercase tracking-wider font-bold">
                              <Lock className="w-4 h-4 text-primary" /> Encrypted Payload Sealed
                            </div>
                          </div>
                        )}
                      </div>

                      {isRevealed && (
                        <div className="p-3 bg-secondary/50 border-t border-border flex justify-end">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="font-mono text-xs uppercase tracking-wider"
                            onClick={() => navigator.clipboard.writeText(pkg.encryptedPayload)}
                          >
                            <CopyText text="Copy Raw Payload" truncate={false} />
                          </Button>
                        </div>
                      )}

                      {/* Per-package notification status */}
                      {pkgNotifs.length > 0 && (
                        <div className="border-t border-border p-4 space-y-2">
                          <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium mb-3">Notifications</p>
                          {pkgNotifs.map((notif) => (
                            <div key={notif.id} className="flex items-center justify-between p-2.5 rounded bg-secondary/40 border border-border">
                              <div className="flex items-center gap-2">
                                {notif.channel === "email" ? (
                                  <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                                ) : (
                                  <Webhook className="h-3.5 w-3.5 text-muted-foreground" />
                                )}
                                <span className="text-xs font-mono text-muted-foreground truncate max-w-[200px]">
                                  {notif.destination}
                                </span>
                              </div>
                              <div className="flex items-center gap-3">
                                {notif.sentAt && (
                                  <span className="text-xs text-muted-foreground font-mono">
                                    {new Date(notif.sentAt).toLocaleTimeString()}
                                  </span>
                                )}
                                <NotificationStatusBadge status={notif.status} />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        )}

        {/* Notification Log */}
        <Card className="bg-card border-border">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <Mail className="h-4 w-4 text-primary" />
                Notification Dispatch Log
              </CardTitle>
              <div className="flex items-center gap-2">
                {sentCount > 0 && (
                  <Badge variant="outline" className="text-xs font-mono border-chart-2/50 text-chart-2">
                    {sentCount} sent
                  </Badge>
                )}
                {simulatedCount > 0 && (
                  <Badge variant="outline" className="text-xs font-mono border-primary/50 text-primary">
                    {simulatedCount} simulated
                  </Badge>
                )}
                {failedCount > 0 && (
                  <Badge variant="outline" className="text-xs font-mono border-destructive/50 text-destructive">
                    {failedCount} failed
                  </Badge>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {notificationsLoading ? (
              <div className="space-y-2">
                {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-12" />)}
              </div>
            ) : !notifications || notifications.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Mail className="h-8 w-8 mx-auto mb-2 opacity-40" />
                <p className="text-sm">No notifications dispatched yet.</p>
                <p className="text-xs mt-1 font-mono">
                  Add email or webhook URLs to beneficiaries to enable notifications.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {notifications.map((notif) => (
                  <div key={notif.id} className="flex items-center justify-between p-3 rounded-lg bg-secondary/40 border border-border">
                    <div className="flex items-center gap-3">
                      <div className="p-1.5 bg-background rounded border border-border">
                        {notif.channel === "email" ? (
                          <Mail className="h-3.5 w-3.5 text-primary" />
                        ) : (
                          <Webhook className="h-3.5 w-3.5 text-primary" />
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-mono font-medium">{notif.destination}</p>
                        <p className="text-xs text-muted-foreground">
                          Beneficiary #{notif.beneficiaryId} &middot; {notif.channel}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-right">
                      {notif.errorMessage && (
                        <span className="text-xs text-destructive font-mono max-w-[160px] truncate" title={notif.errorMessage}>
                          {notif.errorMessage}
                        </span>
                      )}
                      {notif.sentAt && (
                        <span className="text-xs text-muted-foreground font-mono">
                          {new Date(notif.sentAt).toLocaleTimeString()}
                        </span>
                      )}
                      <NotificationStatusBadge status={notif.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
