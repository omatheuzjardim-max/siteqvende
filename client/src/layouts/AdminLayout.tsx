
import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { adminAuth } from "@/lib/adminAuth";
import { 
  BarChart, 
  Target, 
  Brain, 
  Settings, 
  LogOut, 
  LayoutDashboard,
  FileText,
  Search
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";

interface AdminLayoutProps {
  children: React.ReactNode;
}
import { SystemAlerts } from "@/components/admin/SystemAlerts";

export default function AdminLayout({ children }: AdminLayoutProps) {
  const [location, setLocation] = useLocation();
  const [isAuthorized, setIsAuthorized] = useState(false);

  useEffect(() => {
    const check = async () => {
      const isAuth = await adminAuth.checkAuth();
      if (!isAuth) {
        setLocation("/admin/login");
      } else {
        setIsAuthorized(true);
      }
    };
    check();
  }, [location, setLocation]);

  const handleLogout = async () => {
    await adminAuth.logout();
    setLocation("/admin/login");
  };

  if (!isAuthorized) return null;

  const isActive = (path: string) => location === path;
  const isGroupActive = (prefix: string) => location.startsWith(prefix);

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 text-slate-300 flex-shrink-0 flex flex-col fixed h-full z-10 transition-all duration-300 shadow-xl">
        <div className="h-16 flex items-center px-6 bg-slate-950 shadow-sm border-b border-slate-800">
          <LayoutDashboard className="w-6 h-6 text-primary mr-2" />
          <span className="font-bold text-lg text-white tracking-tight">Admin Panel</span>
        </div>

        <ScrollArea className="flex-1 py-4">
          <nav className="space-y-6 px-3">
            {/* Diagnósticos */}
            <div>
              <div className="px-3 mb-2 text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center">
                <BarChart className="w-3 h-3 mr-2" />
                Diagnósticos
              </div>
              <div className="space-y-1">
                <Link href="/admin/diagnosticos/sites" className={`flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${isActive('/admin/diagnosticos/sites') || isActive('/admin/diagnostics') ? 'bg-primary text-white shadow-md' : 'hover:bg-slate-800 hover:text-white'}`}>
                    Sites
                </Link>
                <Link href="/admin/inteligencia" className={`flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${isActive('/admin/inteligencia') ? 'bg-primary text-white shadow-md' : 'hover:bg-slate-800 hover:text-white'}`}>
                    Tecnologias & Padrões
                </Link>
                <div className="px-3 py-2 text-sm text-slate-600 cursor-not-allowed flex items-center justify-between group">
                  Tráfego
                  <span className="text-[10px] bg-slate-800 text-slate-500 px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity">Em breve</span>
                </div>
                <div className="px-3 py-2 text-sm text-slate-600 cursor-not-allowed flex items-center justify-between group">
                  Funil
                  <span className="text-[10px] bg-slate-800 text-slate-500 px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity">Em breve</span>
                </div>
                <div className="px-3 py-2 text-sm text-slate-600 cursor-not-allowed flex items-center justify-between group">
                  Autoridade
                  <span className="text-[10px] bg-slate-800 text-slate-500 px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity">Em breve</span>
                </div>
              </div>
            </div>

            {/* Oportunidades */}
            <div>
              <div className="px-3 mb-2 text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center">
                <Target className="w-3 h-3 mr-2" />
                Oportunidades
              </div>
              <div className="space-y-1">
                <Link href="/admin/oportunidades" className={`flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${isActive('/admin/oportunidades') ? 'bg-primary text-white shadow-md' : 'hover:bg-slate-800 hover:text-white'}`}>
                    Kanban
                </Link>
                <Link href="/admin/contatos" className={`flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${isActive('/admin/contatos') ? 'bg-primary text-white shadow-md' : 'hover:bg-slate-800 hover:text-white'}`}>
                    Contatos
                </Link>
              </div>
            </div>

            {/* Conteúdo */}
            <div>
              <div className="px-3 mb-2 text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center">
                <FileText className="w-3 h-3 mr-2" />
                Conteúdo
              </div>
              <div className="space-y-1">
                <Link href="/admin/blog" className={`flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${isActive('/admin/blog') ? 'bg-primary text-white shadow-md' : 'hover:bg-slate-800 hover:text-white'}`}>
                    Blog Posts
                </Link>
                <Link href="/admin/blog/automation/logs" className={`flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${isActive('/admin/blog/automation/logs') ? 'bg-primary text-white shadow-md' : 'hover:bg-slate-800 hover:text-white'}`}>
                    Logs Autopilot
                </Link>
                <Link href="/admin/blog/automation/insights" className={`flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${isActive('/admin/blog/automation/insights') ? 'bg-primary text-white shadow-md' : 'hover:bg-slate-800 hover:text-white'}`}>
                    Insights
                </Link>
              </div>
            </div>

            {/* SEO */}
            <div>
              <div className="px-3 mb-2 text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center">
                <Search className="w-3 h-3 mr-2" />
                SEO
              </div>
              <div className="space-y-1">
                <Link href="/admin/seo" className={`flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${isGroupActive('/admin/seo') ? 'bg-primary text-white shadow-md' : 'hover:bg-slate-800 hover:text-white'}`}>
                    Painel SEO
                </Link>
              </div>
            </div>

            {/* Configurações */}
            <div>
              <div className="px-3 mb-2 text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center">
                <Settings className="w-3 h-3 mr-2" />
                Configurações
              </div>
              <div className="space-y-1">
                <Link href="/admin/configuracoes" className={`flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${isActive('/admin/configuracoes') ? 'bg-primary text-white shadow-md' : 'hover:bg-slate-800 hover:text-white'}`}>
                    Geral
                </Link>
              </div>
            </div>
          </nav>
        </ScrollArea>

        <div className="p-4 bg-slate-950 border-t border-slate-800">
          <Button 
            variant="ghost" 
            className="w-full text-slate-400 hover:text-white hover:bg-slate-800 justify-start"
            onClick={handleLogout}
          >
            <LogOut className="w-4 h-4 mr-2" />
            Sair
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 ml-64 p-8 overflow-y-auto h-screen">
        <div className="max-w-7xl mx-auto animate-in fade-in duration-500">
          <SystemAlerts />
          {children}
        </div>
      </main>
    </div>
  );
}
