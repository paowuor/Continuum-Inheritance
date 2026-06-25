import { useGetRecoveryPackages, useGetVault, getGetRecoveryPackagesQueryKey, getGetVaultQueryKey } from "@workspace/api-client-react";
import { AppLayout, StatusBadge, CopyText } from "@/components/layout";
import { useParams, Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Lock, Eye, EyeOff, Shield, ArrowLeft, Download, AlertTriangle } from "lucide-react";
import { useState } from "react";

export default function VaultRecovery() {
  const { id } = useParams();
  const vaultId = parseInt(id || "0", 10);

  const { data: vault, isLoading: vaultLoading } = useGetVault(vaultId, { 
    query: { enabled: !!vaultId, queryKey: getGetVaultQueryKey(vaultId) } 
  });
  
  const { data: packages, isLoading: packagesLoading } = useGetRecoveryPackages(vaultId, { 
    query: { enabled: !!vaultId, queryKey: getGetRecoveryPackagesQueryKey(vaultId) } 
  });

  const [revealedPackages, setRevealedPackages] = useState<Record<number, boolean>>({});

  const toggleReveal = (pkgId: number) => {
    setRevealedPackages(prev => ({
      ...prev,
      [pkgId]: !prev[pkgId]
    }));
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

        {vault.status !== 'triggered' && vault.status !== 'recovered' ? (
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
              packages.map(pkg => {
                const isRevealed = revealedPackages[pkg.id];
                return (
                  <Card key={pkg.id} className="bg-card border-border overflow-hidden">
                    <CardHeader className="bg-secondary/50 border-b border-border flex flex-row items-center justify-between py-4">
                      <div>
                        <CardTitle className="text-lg flex items-center gap-2">
                          <Lock className="w-4 h-4 text-primary" /> {pkg.beneficiaryName}
                        </CardTitle>
                        <CardDescription className="font-mono text-xs mt-1">
                          Generated: {new Date(pkg.createdAt).toLocaleString()}
                        </CardDescription>
                      </div>
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="font-mono text-xs uppercase tracking-wider"
                        onClick={() => toggleReveal(pkg.id)}
                      >
                        {isRevealed ? <><EyeOff className="w-4 h-4 mr-2" /> Hide Payload</> : <><Eye className="w-4 h-4 mr-2" /> Reveal Payload</>}
                      </Button>
                    </CardHeader>
                    <CardContent className="p-0">
                      <div className="relative">
                        <div className={`p-6 bg-background font-mono text-xs text-muted-foreground break-all whitespace-pre-wrap transition-all duration-300 ${!isRevealed ? 'blur-md opacity-50 select-none' : ''}`}>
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
                          <Button variant="ghost" size="sm" className="font-mono text-xs uppercase tracking-wider" onClick={() => {
                            navigator.clipboard.writeText(pkg.encryptedPayload);
                          }}>
                            <CopyText text="Copy Raw Payload" truncate={false} />
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        )}
      </div>
    </AppLayout>
  );
}