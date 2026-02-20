
import { useEffect, useState } from "react";
import AdminLayout from "@/layouts/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { AdminDiagnosticsListResponse } from "@shared/types";
import { useToast } from "@/hooks/use-toast";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { InfoIcon } from "lucide-react";

export default function AdminContacts() {
  const [contacts, setContacts] = useState<AdminDiagnosticsListResponse[]>([]);
  const { toast } = useToast();

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      // Only fetch diagnostics where user gave consent
      const res = await fetch("/api/admin/diagnostics?consent=true");
      const data: AdminDiagnosticsListResponse[] = await res.json();
      
      // Filter those that actually have contact info
      const withContacts = data.filter(d => 
        (d.contacts?.emails?.length || 0) > 0 || 
        (d.contacts?.phones?.length || 0) > 0 || 
        (d.contacts?.whatsappNumbers?.length || 0) > 0
      );
      setContacts(withContacts);
    } catch (error) {
      toast({ title: "Erro ao carregar contatos" });
    }
  };

  return (
    <AdminLayout>
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900">Base de Contatos</h1>
        <p className="text-slate-500 mt-2">Dados públicos identificados durante a análise.</p>
      </div>

      <Alert className="mb-6 bg-blue-50 border-blue-200 text-blue-800">
        <InfoIcon className="h-4 w-4" />
        <AlertTitle>Aviso Legal</AlertTitle>
        <AlertDescription>
          Contatos extraídos apenas de informações públicas exibidas no site. Nenhum dado é armazenado sem consentimento explícito de opt-in.
        </AlertDescription>
      </Alert>

      <Card className="border-slate-200 shadow-sm">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                <TableHead className="font-semibold text-slate-700">Domínio</TableHead>
                <TableHead className="font-semibold text-slate-700">WhatsApp</TableHead>
                <TableHead className="font-semibold text-slate-700">Email</TableHead>
                <TableHead className="font-semibold text-slate-700">Telefones</TableHead>
                <TableHead className="font-semibold text-slate-700">Data Análise</TableHead>
                <TableHead className="font-semibold text-slate-700">Consentimento</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {contacts.map((contact, i) => (
                <TableRow key={i} className="hover:bg-slate-50/50 transition-colors">
                  <TableCell className="font-medium text-slate-900">{contact.hostname}</TableCell>
                  <TableCell>
                    {(contact.contacts?.whatsappNumbers || []).map((wa: string) => (
                      <div key={wa} className="text-sm text-slate-600">{wa}</div>
                    ))}
                  </TableCell>
                  <TableCell>
                    {(contact.contacts?.emails || []).map((email: string) => (
                      <div key={email} className="text-sm text-slate-600">{email}</div>
                    ))}
                  </TableCell>
                  <TableCell>
                     {(contact.contacts?.phones || []).map((p: string) => (
                      <div key={p} className="text-sm text-slate-600">{p}</div>
                    ))}
                  </TableCell>
                  <TableCell className="text-slate-600">{new Date(contact.timestamp).toLocaleDateString()}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                      Consentimento Ativo
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
              {contacts.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-slate-500">
                    Nenhum contato encontrado.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </AdminLayout>
  );
}
