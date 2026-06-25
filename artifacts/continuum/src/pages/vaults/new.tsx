import { AppLayout } from "@/components/layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useCreateVault, getListVaultsQueryKey } from "@workspace/api-client-react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Shield, Plus, Trash2, Key } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const formSchema = z.object({
  name: z.string().min(1, "Name is required"),
  ownerPubkey: z.string().min(1, "Owner pubkey is required"),
  inactivityThresholdDays: z.number().min(1).max(3650),
  multisigM: z.number().min(1),
  multisigN: z.number().min(1),
  beneficiaryPubkeys: z.array(
    z.object({
      pubkey: z.string().min(1, "Pubkey is required")
    })
  ).min(1, "At least one beneficiary pubkey is required"),
  notes: z.string().optional()
}).refine(data => data.multisigM <= data.multisigN, {
  message: "Required signatures (M) cannot be greater than total signatures (N)",
  path: ["multisigM"]
});

export default function NewVault() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const createVault = useCreateVault();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      ownerPubkey: "",
      inactivityThresholdDays: 365,
      multisigM: 2,
      multisigN: 3,
      beneficiaryPubkeys: [{ pubkey: "" }],
      notes: ""
    }
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "beneficiaryPubkeys"
  });

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    createVault.mutate({
      data: {
        name: values.name,
        ownerPubkey: values.ownerPubkey,
        inactivityThresholdDays: values.inactivityThresholdDays,
        multisigM: values.multisigM,
        multisigN: values.multisigN,
        beneficiaryPubkeys: values.beneficiaryPubkeys.map(b => b.pubkey),
        notes: values.notes
      }
    }, {
      onSuccess: (vault) => {
        toast({
          title: "Vault Created",
          description: `Vault ${vault.name} established.`,
        });
        queryClient.invalidateQueries({ queryKey: getListVaultsQueryKey() });
        setLocation(`/vaults/${vault.id}`);
      },
      onError: (error: any) => {
        toast({
          variant: "destructive",
          title: "Error creating vault",
          description: error?.response?.data?.error || "An unexpected error occurred.",
        });
      }
    });
  };

  return (
    <AppLayout>
      <div className="max-w-3xl mx-auto space-y-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-2">Initialize Vault</h1>
          <p className="text-muted-foreground font-mono text-sm">Configure a new dead man's switch protocol.</p>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="w-5 h-5 text-primary" />
                  Primary Configuration
                </CardTitle>
                <CardDescription>Core details and owner identity.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Vault Name</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Cold Storage Alpha" className="bg-background font-mono" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="ownerPubkey"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Owner Public Key</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Key className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input placeholder="xpub..." className="pl-10 bg-background font-mono" {...field} />
                        </div>
                      </FormControl>
                      <FormDescription className="font-mono text-xs">The extended public key controlling the primary funds.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="inactivityThresholdDays"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-mono text-xs uppercase tracking-wider text-muted-foreground flex justify-between">
                        <span>Inactivity Threshold (Days)</span>
                        <span className="text-primary font-bold">{field.value}</span>
                      </FormLabel>
                      <FormControl>
                        <div className="pt-2">
                          <Slider
                            min={30}
                            max={3650}
                            step={1}
                            value={[field.value]}
                            onValueChange={(vals) => field.onChange(vals[0])}
                            className="py-4"
                          />
                        </div>
                      </FormControl>
                      <FormDescription className="font-mono text-xs">Days without a ping before the recovery protocol is triggered.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>

            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Key className="w-5 h-5 text-chart-2" />
                  Multisig Policy
                </CardTitle>
                <CardDescription>Configure the M-of-N threshold for recovery.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="multisigM"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Required Sigs (M)</FormLabel>
                        <FormControl>
                          <Input type="number" min={1} className="bg-background font-mono" {...field} onChange={e => field.onChange(parseInt(e.target.value) || 0)} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="multisigN"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Total Keys (N)</FormLabel>
                        <FormControl>
                          <Input type="number" min={1} className="bg-background font-mono" {...field} onChange={e => field.onChange(parseInt(e.target.value) || 0)} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="space-y-4 pt-4">
                  <FormLabel className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Beneficiary Public Keys</FormLabel>
                  {fields.map((field, index) => (
                    <FormField
                      key={field.id}
                      control={form.control}
                      name={`beneficiaryPubkeys.${index}.pubkey`}
                      render={({ field: formField }) => (
                        <FormItem>
                          <FormControl>
                            <div className="flex gap-2">
                              <Input placeholder={`Beneficiary ${index + 1} xpub...`} className="bg-background font-mono flex-1" {...formField} />
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                onClick={() => remove(index)}
                                disabled={fields.length === 1}
                                className="border-border hover:bg-destructive/20 hover:text-destructive hover:border-destructive"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full border-dashed font-mono text-xs uppercase tracking-wider mt-2"
                    onClick={() => append({ pubkey: "" })}
                  >
                    <Plus className="w-4 h-4 mr-2" /> Add Beneficiary Key
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle>Metadata</CardTitle>
              </CardHeader>
              <CardContent>
                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Notes (Optional)</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Encrypted instructions or context..." className="bg-background font-mono min-h-[100px]" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>

            <div className="flex justify-end gap-4">
              <Button 
                type="button" 
                variant="ghost" 
                onClick={() => setLocation("/vaults")}
                className="font-mono uppercase text-xs"
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                disabled={createVault.isPending}
                className="font-mono uppercase text-xs tracking-wide px-8"
              >
                {createVault.isPending ? "Initializing..." : "Initialize Vault"}
              </Button>
            </div>
          </form>
        </Form>
      </div>
    </AppLayout>
  );
}