import { QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@tutorhub/ui";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { Suspense, useEffect, useState } from "react";
import { scheduleBootSplashCheck } from "./app/bootSplash";
import { I18nProvider } from "./app/i18n";
import { createTutorHubQueryClient } from "./app/queryClient";
import { createAppRoutes } from "./app/routes";
import { SessionProvider } from "./app/session";
import { ThemeProvider } from "./app/theme";
import { LoadingScreen } from "./pages/RouteStates";

export function App() {
  const [queryClient] = useState(createTutorHubQueryClient);
  const [router] = useState(() => createBrowserRouter(createAppRoutes()));

  // LOADING-UX-01: the static splash leaves once no LoadingScreen holds it.
  useEffect(() => {
    scheduleBootSplashCheck();
  }, []);

  return (
    <TooltipProvider delayDuration={350}>
      <QueryClientProvider client={queryClient}>
        <I18nProvider>
          <ThemeProvider>
            <SessionProvider>
              <Suspense fallback={<LoadingScreen />}>
                <RouterProvider router={router} />
              </Suspense>
            </SessionProvider>
          </ThemeProvider>
        </I18nProvider>
      </QueryClientProvider>
    </TooltipProvider>
  );
}
