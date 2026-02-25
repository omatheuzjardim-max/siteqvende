import { Switch, Route } from "wouter";
import { useEffect } from "react";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Home from "@/pages/home";
import PrivacyPolicy from "@/pages/privacy-policy";
import TermsOfService from "@/pages/terms-of-service";
import Avaliar from "@/pages/Avaliar";
import Blog from "@/pages/Blog";
import BlogPost from "@/pages/BlogPost";
import BlogCategory from "@/pages/BlogCategory";
import NotFound from "@/pages/not-found";
import AdminLogin from "@/pages/admin/Login";
import AdminDiagnostics from "@/pages/admin/Diagnostics";
import AdminDiagnosticDetail from "@/pages/admin/DiagnosticDetail";
import AdminOpportunities from "@/pages/admin/Opportunities";
import Report from "@/pages/Report";

import AdminContacts from "@/pages/admin/Contacts";
import AdminIntelligence from "@/pages/admin/Intelligence";
import AdminSettings from "@/pages/admin/Settings";
import AdminBlogList from "@/pages/admin/BlogList";
import AdminBlogEdit from "@/pages/admin/BlogEdit";
import AutopilotLogs from "@/pages/admin/AutopilotLogs";
import AutopilotInsights from "@/pages/admin/AutopilotInsights";
import AdminSeoHub from "@/pages/admin/SeoHub";
import AdminSeoBlog from "@/pages/admin/SeoBlog";
import AdminSeoIndexation from "@/pages/admin/SeoIndexation";
import AdminSeoRedirects from "@/pages/admin/SeoRedirects";
import { useLocation } from "wouter";

import ProtectedRoute from "@/lib/ProtectedRoute";

function RedirectToAdmin() {
  const [, setLocation] = useLocation();
  setLocation("/admin/diagnostics");
  return null;
}

function Router() {
  return (
    <Switch>
      {/* Admin Routes */}
      <Route path="/admin/login" component={AdminLogin} />
      
      <ProtectedRoute path="/admin/diagnostics" component={AdminDiagnostics} />
      <ProtectedRoute path="/admin/diagnostics/:id" component={AdminDiagnosticDetail} />
      <ProtectedRoute path="/admin/diagnosticos/sites" component={AdminDiagnostics} />
      <ProtectedRoute path="/admin/oportunidades" component={AdminOpportunities} />
      <ProtectedRoute path="/admin/contatos" component={AdminContacts} />
      <ProtectedRoute path="/admin/inteligencia" component={AdminIntelligence} />
      <ProtectedRoute path="/admin/configuracoes" component={AdminSettings} />
      <ProtectedRoute path="/admin/seo" component={AdminSeoHub} />
      <ProtectedRoute path="/admin/seo/blog" component={AdminSeoBlog} />
      <ProtectedRoute path="/admin/seo/indexacao" component={AdminSeoIndexation} />
      <ProtectedRoute path="/admin/seo/redirecionamentos" component={AdminSeoRedirects} />
      
      {/* Blog Admin Routes */}
      <ProtectedRoute path="/admin/blog" component={AdminBlogList} />
      <ProtectedRoute path="/admin/blog/automation/logs" component={AutopilotLogs} />
      <ProtectedRoute path="/admin/blog/automation/insights" component={AutopilotInsights} />
      <ProtectedRoute path="/admin/blog/new" component={AdminBlogEdit} />
      <ProtectedRoute path="/admin/blog/:id" component={AdminBlogEdit} />

      <Route path="/admin" component={RedirectToAdmin} />

      {/* Public Routes */}
      <Route path="/" component={Home}/>
      <Route path="/avaliar" component={Avaliar}/>
      <Route path="/relatorio/:id" component={Report}/>
      <Route path="/blog" component={Blog}/>
      <Route path="/blog/categoria/:slug" component={BlogCategory}/>
      <Route path="/blog/:slug" component={BlogPost}/>
      <Route path="/privacy-policy" component={PrivacyPolicy}/>
      <Route path="/terms-of-service" component={TermsOfService}/>
      <Route component={() => <NotFound />} />
    </Switch>
  );
}

function ScrollToTopOnRouteChange() {
  const [location] = useLocation();

  useEffect(() => {
    if (typeof window === "undefined") return;
    // SPA navigation should start at the top to avoid carrying scroll between pages.
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [location]);

  return null;
}

function App() {
  return (
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <ScrollToTopOnRouteChange />
          <Router />
        </TooltipProvider>
      </QueryClientProvider>
    </HelmetProvider>
  );
}

export default App;
