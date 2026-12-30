import type { RouteObject } from "react-router";
import { Layout } from "./components/Layout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { PageLoader } from "./components/ui/feedback";
import { AuthCallback } from "./pages/AuthCallback";
import { Crash } from "./pages/Crash";
import { Home } from "./pages/Home";
import { Login } from "./pages/Login";
import { NotFound } from "./pages/NotFound";
import { SessionDetail } from "./pages/SessionDetail";

// Signed-in areas load on demand, so catalog visitors do not download form code.
const dashboard = async () => ({ Component: (await import("./pages/Dashboard")).Dashboard });
const studio = async () => ({
  Component: (await import("./pages/creator/CreatorDashboard")).CreatorDashboard,
});
const sessionForm = () => import("./pages/creator/SessionForm");

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    errorElement: <Crash />,
    hydrateFallbackElement: <PageLoader />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/sessions/:id", element: <SessionDetail /> },
      { path: "/login", element: <Login /> },
      { path: "/auth/callback/:provider", element: <AuthCallback /> },
      { element: <ProtectedRoute />, children: [{ path: "/dashboard", lazy: dashboard }] },
      {
        path: "/creator",
        element: <ProtectedRoute role="creator" />,
        children: [
          { index: true, lazy: studio },
          {
            path: "sessions/new",
            lazy: async () => ({ Component: (await sessionForm()).NewSession }),
          },
          {
            path: "sessions/:id/edit",
            lazy: async () => ({ Component: (await sessionForm()).EditSession }),
          },
        ],
      },
      { path: "*", element: <NotFound /> },
    ],
  },
];
