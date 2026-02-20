import { useEffect, useState } from "react";
import { useRoute } from "wouter";
import { DiagnosticReport } from "@/components/DiagnosticReport";
import { AuditResponse } from "@shared/types";

export default function Report() {
  const [, params] = useRoute("/relatorio/:id");
  const id = params?.id;
  const [data, setData] = useState<AuditResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!id) return;
      try {
        const response = await fetch(`/api/diagnostics/${id}`);
        if (!response.ok) {
          throw new Error("Falha ao carregar diagnóstico");
        }
        const payload = await response.json();
        if (!active) return;
        setData(payload as AuditResponse);
      } catch {
        if (!active) return;
        setError("Não foi possível carregar o relatório.");
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [id]);

  const ready = data ? "true" : error ? "true" : "false";

  return (
    <div className="min-h-screen bg-gray-100">
      {data ? (
        <div data-report-ready={ready}>
          <style>{`@page { margin: 0; } #report-page-1, #report-page-2 { page-break-after: always; }`}</style>
          <DiagnosticReport data={data} mode="pdf" />
        </div>
      ) : (
        <div className="w-full h-screen flex items-center justify-center text-slate-500" data-report-ready={ready}>
          {error || "Carregando relatório..."}
        </div>
      )}
    </div>
  );
}
