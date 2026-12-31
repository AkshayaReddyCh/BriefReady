import { useCallback, useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Activity, CheckCircle2, RefreshCw, ServerCrash } from "lucide-react";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { Button } from "@/components/ui/button";
import { apiClient, type HealthResponse } from "@/services/api";
import { env } from "@/utils/env";

const queryClient = new QueryClient();

type ConnectionState =
  | { status: "loading" }
  | { status: "connected"; data: HealthResponse }
  | { status: "error"; message: string };

export function DevConnectivityScreen() {
  const [state, setState] = useState<ConnectionState>({ status: "loading" });

  const checkHealth = useCallback(async () => {
    setState({ status: "loading" });
    try {
      const data = await apiClient.getHealth();
      setState({ status: "connected", data });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to reach backend API";
      setState({ status: "error", message });
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <section className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <Activity className="h-6 w-6 text-slate-900" />
          <h1 className="text-xl font-semibold text-slate-900">
            BriefReady — Phase 1 Dev Check
          </h1>
        </div>

        <p className="mt-2 text-sm text-slate-600">
          Temporary development screen verifying live frontend-to-backend
          connectivity.
        </p>

        <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Backend Endpoint
          </div>
          <div className="mt-1 font-mono text-sm text-slate-800">
            {env.apiBaseUrl}/health
          </div>

          <div className="mt-4 flex items-center gap-2">
            {state.status === "loading" && (
              <span className="text-sm text-slate-600">
                Checking backend status...
              </span>
            )}
            {state.status === "connected" && (
              <div className="flex items-center gap-2 text-emerald-700">
                <CheckCircle2 className="h-5 w-5" />
                <span className="text-sm font-medium">
                  Connected ({state.data.application}: {state.data.status})
                </span>
              </div>
            )}
            {state.status === "error" && (
              <div className="flex items-center gap-2 text-red-700">
                <ServerCrash className="h-5 w-5" />
                <span className="text-sm font-medium">
                  Disconnected ({state.message})
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => void checkHealth()}
          >
            <RefreshCw className="h-4 w-4" />
            Re-check Backend
          </Button>
        </div>
      </section>
    </main>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <DevConnectivityScreen />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
