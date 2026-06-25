import { 
  useGetVault, 
  useListPings, 
  useListBeneficiaries, 
  useGetVaultActivity, 
  useSendPing, 
  useTriggerRecovery, 
  useAddBeneficiary,
  useSendTestNotification,
  getGetVaultQueryKey,
  getListPingsQueryKey,
  getListBeneficiariesQueryKey,
  getGetVaultActivityQueryKey
} from "@workspace/api-client-react";
import { AppLayout, StatusBadge, CopyText } from "@/components/layout";
import { useParams, Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Progress } from "@/components/ui/progress";
import { Activity, Shield, AlertTriangle, Key, Clock, Zap, Lock, Eye, Check, ChevronRight, Bell } from "lucide-react";
import { useState } from "react";

const pingSchema = z.object({
  amountSats: z.coerce.number().min(1, "Must be at least 1 satoshi")
});

const beneficiarySchema = z.object({
  name: z.string().min(1, "Name is required"),
  pubkey: z.string().min(1, "Public key is required"),
  role: z.enum(["primary", "backup"]),
  sortOrder: z.coerce.number().optional(),
  email: z.string().email("Invalid email").optional().or(z.literal("")),
  webhookUrl: z.string().url("Invalid URL").optional().or(z.literal("")),
});

export default function VaultDetail() {
  const { id } = useParams();
  const vaultId = parseInt(id || "0", 10);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: vault, isLoading: vaultLoading } = useGetVault(vaultId, { 
    query: { enabled: !!vaultId, queryKey: getGetVaultQueryKey(vaultId) } 
  });
  const { data: pings, isLoading: pingsLoading } = useListPings(vaultId, { 
    query: { enabled: !!vaultId, queryKey: getListPingsQueryKey(vaultId) } 
  });
  const { data: beneficiaries, isLoading: beneficiariesLoading } = useListBeneficiaries(vaultId, { 
    query: { enabled: !!vaultId, queryKey: getListBeneficiariesQueryKey(vaultId) } 
  });
  const { data: activities, isLoading: activitiesLoading } = useGetVaultActivity(vaultId, { 
    query: { enabled: !!vaultId, queryKey: getGetVaultActivityQueryKey(vaultId) } 
  });

  const sendPing = useSendPing();
  const triggerRecovery = useTriggerRecovery();
  const addBeneficiary = useAddBeneficiary();
  const sendTestNotification = useSendTestNotification();

  const [isPingOpen, setIsPingOpen] = useState(false);
  const [isBeneficiaryOpen, setIsBeneficiaryOpen] = useState(false);
  const [invoice, setInvoice] = useState<string | null>(null);

  const pingForm = useForm<z.infer<typeof pingSchema>>({
    resolver: zodResolver(pingSchema),
    defaultValues: { amountSats: 1000 }
  });

  const beneficiaryForm = useForm<z.infer<typeof beneficiarySchema>>({
    resolver: zodResolver(beneficiarySchema),
    defaultValues: { name: "", pubkey: "", role: "primary", sortOrder: 0, email: "", webhookUrl: "" }
  });

  const onPingSubmit = (values: z.infer<typeof pingSchema>) => {
    sendPing.mutate({
      id: vaultId,
      data: { amountSats: values.amountSats }
    }, {
      onSuccess: (data) => {
        setInvoice(data.lightningInvoice);
        queryClient.invalidateQueries({ queryKey: getListPingsQueryKey(vaultId) });
        queryClient.invalidateQueries({ queryKey: getGetVaultQueryKey(vaultId) });
        queryClient.invalidateQueries({ queryKey: getGetVaultActivityQueryKey(vaultId) });
      },
      onError: (error: any) => {
        toast({ variant: "destructive", title: "Ping Failed", description: error?.response?.data?.error || "Failed to generate invoice." });
      }
    });
  };

  const onTriggerRecovery = () => {
    triggerRecovery.mutate({ id: vaultId }, {
      onSuccess: () => {
        toast({ title: "Recovery Triggered", description: "Vault has been marked as triggered." });
        queryClient.invalidateQueries({ queryKey: getGetVaultQueryKey(vaultId) });
        queryClient.invalidateQueries({ queryKey: getGetVaultActivityQueryKey(vaultId) });
      },
      onError: (error: any) => {
        toast({ variant: "destructive", title: "Action Failed", description: error?.response?.data?.error || "Failed to trigger recovery." });
      }
    });
  };

  const onTestNotification = () => {
    sendTestNotification.mutate({ id: vaultId }, {
      onSuccess: (data) => {
        const count = data.dispatched ?? 0;
        if (count === 0) {
          toast({ title: "No Contacts", description: "No beneficiaries have an email or webhook configured." });
        } else {
          toast({ title: "Test Sent", description: `Dispatched to ${count} beneficiar${count === 1 ? "y" : "ies"}.` });
        }
        queryClient.invalidateQueries({ queryKey: getGetVaultActivityQueryKey(vaultId) });
      },
      onError: (error: any) => {
        toast({ variant: "destructive", title: "Test Failed", description: error?.response?.data?.error || "Could not send test notification." });
      }
    });
  };

  const onBeneficiarySubmit = (values: z.infer<typeof beneficiarySchema>) => {
    addBeneficiary.mutate({
      id: vaultId,
      data: values
    }, {
      onSuccess: () => {
        toast({ title: "Beneficiary Added", description: "The public key has been added to the protocol." });
        setIsBeneficiaryOpen(false);
        beneficiaryForm.reset();
        queryClient.invalidateQueries({ queryKey: getListBeneficiariesQueryKey(vaultId) });
        queryClient.invalidateQueries({ queryKey: getGetVaultQueryKey(vaultId) });
      },
      onError: (error: any) => {
        toast({ variant: "destructive", title: "Failed to Add", description: error?.response?.data?.error || "An error occurred." });
      }
    });
  };

  if (vaultLoading) {
    return (
      <AppLayout>
        <div className="space-y-6">
          <Skeleton className="h-32 w-full" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Skeleton className="h-96 w-full lg:col-span-2" />
            <Skeleton className="h-96 w-full" />
          </div>
        </div>
      </AppLayout>
    );
  }

  if (!vault) return <AppLayout><div>Vault not found.</div></AppLayout>;

  return (
    <AppLayout>
      <div className="space-y-8">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-3xl font-bold tracking-tight">{vault.name}</h1>
              <StatusBadge status={vault.status} />
            </div>
            <p className="text-muted-foreground font-mono text-sm flex items-center gap-2">
              <Shield className="w-4 h-4" /> Vault #{vault.id}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {vault.status === 'active' && (
              <>
                <Button 
                  variant="outline" 
                  className="font-mono text-xs uppercase tracking-wide border-primary text-primary hover:bg-primary/10"
                  onClick={() => setIsPingOpen(true)}
                >
                  <Zap className="w-4 h-4 mr-2" /> Send Ping
                </Button>
                <Button
                  variant="outline"
                  className="font-mono text-xs uppercase tracking-wide"
                  onClick={onTestNotification}
                  disabled={sendTestNotification.isPending}
                >
                  <Bell className="w-4 h-4 mr-2" />
                  {sendTestNotification.isPending ? "Sending..." : "Test Notify"}
                </Button>
                <Button 
                  variant="destructive" 
                  className="font-mono text-xs uppercase tracking-wide"
                  onClick={onTriggerRecovery}
                  disabled={triggerRecovery.isPending}
                >
                  <AlertTriangle className="w-4 h-4 mr-2" /> 
                  {triggerRecovery.isPending ? "Triggering..." : "Trigger Recovery"}
                </Button>
              </>
            )}
            {(vault.status === 'triggered' || vault.status === 'recovered') && (
              <Link href={`/vaults/${vault.id}/recovery`}>
                <Button className="font-mono text-xs uppercase tracking-wide">
                  <Lock className="w-4 h-4 mr-2" /> View Recovery Packages
                </Button>
              </Link>
            )}
          </div>
        </div>

        {vault.status === 'active' && vault.daysUntilTrigger !== null && (
          <Card className="bg-card border-border border-l-4 border-l-chart-2">
            <CardContent className="pt-6">
              <div className="flex justify-between items-end mb-2">
                <div>
                  <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-1">Time to Trigger</h3>
                  <div className="text-2xl font-mono font-bold flex items-center gap-2">
                    <Clock className="w-5 h-5 text-chart-2" />
                    {vault.daysUntilTrigger} <span className="text-muted-foreground text-sm">/ {vault.inactivityThresholdDays} Days</span>
                  </div>
                </div>
                <div className="text-right text-xs font-mono text-muted-foreground">
                  Last Ping: {vault.lastPingAt ? new Date(vault.lastPingAt).toLocaleString() : 'Never'}
                </div>
              </div>
              <Progress 
                value={Math.max(0, 100 - ((vault.daysUntilTrigger / vault.inactivityThresholdDays) * 100))} 
                className="h-2 bg-secondary" 
                indicatorClassName={vault.daysUntilTrigger < 10 ? "bg-primary" : "bg-chart-2"}
              />
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Key className="w-5 h-5 text-primary" /> Cryptographic Details
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Owner Public Key</span>
                    <div className="p-3 bg-secondary rounded border border-border break-all">
                      <CopyText text={vault.ownerPubkey} truncate={false} className="w-full flex justify-between" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Bitcoin Address</span>
                    <div className="p-3 bg-secondary rounded border border-border break-all">
                      {vault.bitcoinAddress ? (
                        <CopyText text={vault.bitcoinAddress} truncate={false} className="w-full flex justify-between" />
                      ) : (
                        <span className="font-mono text-xs text-muted-foreground">Pending setup...</span>
                      )}
                    </div>
                  </div>
                </div>
                
                {vault.descriptor && (
                  <div className="space-y-1">
                    <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Output Descriptor</span>
                    <div className="p-3 bg-background rounded border border-border overflow-x-auto">
                      <CopyText text={vault.descriptor} truncate={false} className="w-full flex justify-between text-muted-foreground whitespace-pre-wrap font-mono text-[10px]" />
                    </div>
                  </div>
                )}
                
                {vault.redeemScript && (
                  <div className="space-y-1">
                    <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Redeem Script</span>
                    <div className="p-3 bg-background rounded border border-border overflow-x-auto break-all">
                      <CopyText text={vault.redeemScript} truncate={false} className="w-full flex justify-between text-muted-foreground font-mono text-[10px]" />
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Tabs defaultValue="beneficiaries" className="w-full">
              <TabsList className="bg-secondary p-1">
                <TabsTrigger value="beneficiaries" className="font-mono text-xs uppercase tracking-wide">Beneficiaries</TabsTrigger>
                <TabsTrigger value="pings" className="font-mono text-xs uppercase tracking-wide">Ping History</TabsTrigger>
                <TabsTrigger value="activity" className="font-mono text-xs uppercase tracking-wide">Activity Timeline</TabsTrigger>
              </TabsList>
              
              <TabsContent value="beneficiaries" className="mt-4">
                <Card className="bg-card border-border">
                  <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                      <CardTitle className="text-lg">Beneficiaries</CardTitle>
                      <CardDescription>
                        Multisig Policy: {vault.multisigM}-of-{vault.multisigN}
                      </CardDescription>
                    </div>
                    {vault.status === 'active' && (
                      <Button variant="outline" size="sm" onClick={() => setIsBeneficiaryOpen(true)} className="font-mono text-xs uppercase tracking-wide">
                        Add
                      </Button>
                    )}
                  </CardHeader>
                  <CardContent>
                    {beneficiariesLoading ? (
                      <Skeleton className="h-20 w-full" />
                    ) : !beneficiaries?.length ? (
                      <div className="text-center py-6 text-sm text-muted-foreground">No beneficiaries found.</div>
                    ) : (
                      <div className="space-y-4">
                        {beneficiaries.map(b => (
                          <div key={b.id} className="flex flex-col md:flex-row md:items-center justify-between p-4 rounded-lg bg-secondary/30 border border-border gap-4">
                            <div>
                              <div className="flex items-center gap-2 mb-1">
                                <h4 className="font-bold">{b.name}</h4>
                                <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-mono tracking-wider border ${b.role === 'primary' ? 'bg-primary/20 text-primary border-primary/30' : 'bg-background text-muted-foreground border-border'}`}>
                                  {b.role}
                                </span>
                              </div>
                              <CopyText text={b.pubkey} />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="pings" className="mt-4">
                <Card className="bg-card border-border">
                  <CardContent className="pt-6">
                    {pingsLoading ? (
                      <Skeleton className="h-40 w-full" />
                    ) : !pings?.length ? (
                      <div className="text-center py-6 text-sm text-muted-foreground">No pings recorded.</div>
                    ) : (
                      <div className="space-y-3">
                        {pings.map(ping => (
                          <div key={ping.id} className="flex items-center justify-between p-3 rounded bg-secondary/30 border border-border">
                            <div className="flex items-center gap-3">
                              <Zap className={`w-4 h-4 ${ping.status === 'paid' ? 'text-chart-2' : ping.status === 'pending' ? 'text-primary' : 'text-destructive'}`} />
                              <div>
                                <div className="font-mono text-sm">{ping.amountSats} sats</div>
                                <div className="text-xs text-muted-foreground">{new Date(ping.createdAt).toLocaleString()}</div>
                              </div>
                            </div>
                            <StatusBadge status={ping.status} />
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="activity" className="mt-4">
                <Card className="bg-card border-border">
                  <CardContent className="pt-6">
                    {activitiesLoading ? (
                      <Skeleton className="h-40 w-full" />
                    ) : !activities?.length ? (
                      <div className="text-center py-6 text-sm text-muted-foreground">No activity recorded.</div>
                    ) : (
                      <div className="space-y-4">
                        {activities.map((activity, i) => (
                          <div key={activity.id} className="relative pl-6 pb-4 last:pb-0">
                            {i !== activities.length - 1 && (
                              <div className="absolute left-[11px] top-2 bottom-0 w-px bg-border"></div>
                            )}
                            <div className="absolute left-0 top-1.5 w-6 h-6 rounded-full bg-secondary border border-border flex items-center justify-center -ml-1">
                              <Activity className="w-3 h-3 text-muted-foreground" />
                            </div>
                            <div>
                              <p className="text-sm">{activity.description}</p>
                              <p className="text-xs font-mono text-muted-foreground mt-1">
                                {new Date(activity.timestamp).toLocaleString()}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>

          <div className="space-y-6">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-lg">Notes</CardTitle>
              </CardHeader>
              <CardContent>
                {vault.notes ? (
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap font-mono p-3 bg-secondary/30 rounded border border-border">
                    {vault.notes}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground italic">No notes provided.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <Dialog open={isPingOpen} onOpenChange={setIsPingOpen}>
        <DialogContent className="bg-card border-border sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Send Proof-of-Life Ping</DialogTitle>
            <DialogDescription>
              Generate a Lightning invoice to reset the inactivity timer.
            </DialogDescription>
          </DialogHeader>
          
          {invoice ? (
            <div className="space-y-4">
              <div className="p-4 bg-background border border-border rounded-lg break-all">
                <p className="font-mono text-xs text-primary leading-relaxed">{invoice}</p>
              </div>
              <div className="flex gap-2">
                <Button className="w-full font-mono uppercase text-xs" onClick={() => {
                  navigator.clipboard.writeText(invoice);
                  toast({ title: "Copied", description: "Invoice copied to clipboard." });
                }}>
                  Copy Invoice
                </Button>
                <Button variant="outline" className="w-full font-mono uppercase text-xs" onClick={() => {
                  setInvoice(null);
                  setIsPingOpen(false);
                }}>Close</Button>
              </div>
            </div>
          ) : (
            <Form {...pingForm}>
              <form onSubmit={pingForm.handleSubmit(onPingSubmit)} className="space-y-4">
                <FormField
                  control={pingForm.control}
                  name="amountSats"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-mono text-xs uppercase tracking-wider">Amount (Sats)</FormLabel>
                      <FormControl>
                        <Input type="number" className="bg-background font-mono" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <DialogFooter>
                  <Button type="button" variant="ghost" onClick={() => setIsPingOpen(false)} className="font-mono text-xs uppercase">Cancel</Button>
                  <Button type="submit" disabled={sendPing.isPending} className="font-mono text-xs uppercase">
                    {sendPing.isPending ? "Generating..." : "Generate Invoice"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={isBeneficiaryOpen} onOpenChange={setIsBeneficiaryOpen}>
        <DialogContent className="bg-card border-border sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Add Beneficiary</DialogTitle>
            <DialogDescription>
              Register a new public key to the recovery protocol.
            </DialogDescription>
          </DialogHeader>
          
          <Form {...beneficiaryForm}>
            <form onSubmit={beneficiaryForm.handleSubmit(onBeneficiarySubmit)} className="space-y-4">
              <FormField
                control={beneficiaryForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="font-mono text-xs uppercase tracking-wider">Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Legal Counsel" className="bg-background font-mono" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={beneficiaryForm.control}
                name="pubkey"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="font-mono text-xs uppercase tracking-wider">Public Key</FormLabel>
                    <FormControl>
                      <Input placeholder="xpub..." className="bg-background font-mono" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={beneficiaryForm.control}
                name="role"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="font-mono text-xs uppercase tracking-wider">Role</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger className="bg-background font-mono">
                          <SelectValue placeholder="Select a role" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="primary" className="font-mono text-xs uppercase">Primary</SelectItem>
                        <SelectItem value="backup" className="font-mono text-xs uppercase">Backup</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="border-t border-border pt-4 space-y-1">
                <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium mb-3">Recovery Notifications (optional)</p>
                <FormField
                  control={beneficiaryForm.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-mono text-xs uppercase tracking-wider">Email Address</FormLabel>
                      <FormControl>
                        <Input placeholder="beneficiary@example.com" className="bg-background font-mono" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={beneficiaryForm.control}
                  name="webhookUrl"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-mono text-xs uppercase tracking-wider">Webhook URL</FormLabel>
                      <FormControl>
                        <Input placeholder="https://your-server.com/webhook" className="bg-background font-mono" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setIsBeneficiaryOpen(false)} className="font-mono text-xs uppercase">Cancel</Button>
                <Button type="submit" disabled={addBeneficiary.isPending} className="font-mono text-xs uppercase">
                  {addBeneficiary.isPending ? "Adding..." : "Add Key"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}