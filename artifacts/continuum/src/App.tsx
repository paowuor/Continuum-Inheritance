import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";

import Dashboard from "@/pages/dashboard";
import VaultsList from "@/pages/vaults/index";
import NewVault from "@/pages/vaults/new";
import VaultDetail from "@/pages/vaults/detail";
import VaultRecovery from "@/pages/vaults/recovery";

const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/" component={Dashboard} />
      <Route path="/vaults" component={VaultsList} />
      <Route path="/vaults/new" component={NewVault} />
      <Route path="/vaults/:id" component={VaultDetail} />
      <Route path="/vaults/:id/recovery" component={VaultRecovery} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;