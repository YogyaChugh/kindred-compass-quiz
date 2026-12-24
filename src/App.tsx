import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "./pages/NotFound.tsx";
import Versions from "./pages/Versions.tsx";
import EditorialQuiz from "./variants/v1/EditorialQuiz.tsx";
import ConversationQuiz from "./variants/v2/ConversationQuiz.tsx";
import CardQuiz from "./variants/v3/CardQuiz.tsx";
import PatternChat from "./pages/PatternChat.tsx";
import ErrorBoundary from "./components/ErrorBoundary.tsx";

// Loaded only at /chat: it needs Supabase settings and would otherwise stop every page without them.
const Index = lazy(() => import("./pages/Index.tsx"));

const queryClient = new QueryClient();

// Static hosts with no server rewrites (GitHub Pages, a preview page) need hash URLs.
const Router = import.meta.env.VITE_ROUTER === "hash" ? HashRouter : BrowserRouter;

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <ErrorBoundary>
      <Router>
        <Routes>
          {/* The card design is the home page; /versions lists all three to compare. */}
          <Route path="/" element={<CardQuiz />} />
          <Route path="/versions" element={<Versions />} />
          <Route path="/v1" element={<EditorialQuiz />} />
          <Route path="/v2" element={<ConversationQuiz />} />
          <Route path="/v3" element={<CardQuiz />} />
          <Route path="/quiz" element={<Navigate to="/" replace />} />
          {/* Plain page for trying the pattern chat; its real designs come next. */}
          <Route path="/pattern" element={<PatternChat />} />
          <Route path="/chat" element={<Suspense fallback={null}><Index /></Suspense>} />
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Router>
      </ErrorBoundary>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
