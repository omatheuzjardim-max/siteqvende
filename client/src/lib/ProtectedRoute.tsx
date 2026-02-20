import { useEffect, useState } from "react";
import { Route, useLocation } from "wouter";
import { adminAuth } from "@/lib/adminAuth";

type Props = {
  path: string;
  component: React.ComponentType<any>;
};

export default function ProtectedRoute({ path, component: Component }: Props) {
  const [, setLocation] = useLocation();
  const [status, setStatus] = useState<"checking" | "ok" | "nope">("checking");

  useEffect(() => {
    let mounted = true;

    (async () => {
      const isAuthenticated = await adminAuth.checkAuth();
      if (mounted) {
        setStatus(isAuthenticated ? "ok" : "nope");
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  if (status === "checking") {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">Verificando sessão...</div>;
  }

  if (status === "nope") {
    // Redireciona para login mas salva a tentativa de acesso se quiser (opcional)
    // Usando setTimeout para evitar render loop warning do wouter
    setTimeout(() => setLocation("/admin/login"), 0);
    return null;
  }

  return <Route path={path} component={Component} />;
}
