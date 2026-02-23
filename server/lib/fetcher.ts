import dns from "dns";
import { URL } from "url";
import ipaddr from "ipaddr.js";

// Security Helpers
function isPrivateIP(ip: string): boolean {
  try {
    const addr = ipaddr.parse(ip);
    const range = addr.range();
    
    // Check for IPv4 private ranges
    if (addr.kind() === 'ipv4') {
      return [
        'private',
        'loopback',
        'linkLocal',
        'reserved',
        'broadcast',
        'carrierGradeNat'
      ].includes(range);
    }
    
    // Check for IPv6 private ranges
    if (addr.kind() === 'ipv6') {
      return [
        'uniqueLocal',
        'loopback',
        'linkLocal',
        'reserved',
        'unspecified' // ::
      ].includes(range);
    }
    
    return false;
  } catch (e) {
    return true; // If invalid IP, treat as unsafe
  }
}

async function validateAndResolve(urlStr: string): Promise<string> {
  const url = new URL(urlStr);
  
  // 1. Protocol Check
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error(`Protocolo não permitido: ${url.protocol}`);
  }

  // 2. Port Check (allow only 80, 443, or empty which implies default)
  // Allow configured local port for testing
  const allowedPorts = ['80', '443', '5000'];
  if (process.env.PORT) {
    allowedPorts.push(String(process.env.PORT));
  }
  if (url.port && !allowedPorts.includes(url.port)) {
    throw new Error(`Porta não permitida: ${url.port}`);
  }

  // 3. Credentials Check
  if (url.username || url.password) {
    throw new Error("URLs com credenciais não são permitidas");
  }

  // Allow localhost explicitly
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
    return url.hostname;
  }

  // 4. DNS Resolution & IP Check
  // We resolve to check if the hostname points to a private IP
  return new Promise((resolve, reject) => {
    dns.lookup(url.hostname, { all: true }, (err, addresses) => {
      if (err) {
        if (err.code === 'ENOTFOUND') {
          return reject(new Error(`Site não encontrado (DNS): ${url.hostname}`));
        }
        return reject(new Error("Não foi possível resolver o DNS"));
      }
      
      // Check ALL resolved IPs (in case of DNS rebinding/round-robin to private)
      for (const record of addresses) {
        if (isPrivateIP(record.address)) {
          return reject(new Error(`Endereço IP bloqueado/privado: ${record.address}`));
        }
      }
      
      resolve(url.hostname);
    });
  });
}

export async function fetchWithSecurity(urlStr: string, redirects = 0): Promise<string> {
  const MAX_REDIRECTS = 3;
  const MAX_SIZE = 1024 * 1024; // 1MB

  if (redirects > MAX_REDIRECTS) {
    throw new Error("Muitos redirecionamentos");
  }

  await validateAndResolve(urlStr);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000); // 10s global timeout per fetch

  try {
    const res = await fetch(urlStr, {
      signal: controller.signal,
      redirect: 'manual', // Handle redirects manually to validate target
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    });

    clearTimeout(timeout);

    // Handle Redirects
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) throw new Error("Redirecionamento sem destino");
      
      const nextUrl = new URL(location, urlStr).toString();
      return fetchWithSecurity(nextUrl, redirects + 1);
    }

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    // Validate Content-Type
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('text/html') && 
        !contentType.includes('text/plain') && 
        !contentType.includes('xml') && 
        !contentType.includes('application/xml') &&
        !contentType.includes('text/xml')) {
      throw new Error(`Tipo de conteúdo não suportado: ${contentType}`);
    }

    // Stream Reading with Limit
    const reader = res.body?.getReader();
    if (!reader) throw new Error("Não foi possível ler a resposta");

    let receivedLength = 0;
    const chunks: Uint8Array[] = [];

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      receivedLength += value.length;
      if (receivedLength > MAX_SIZE) {
        controller.abort(); // Close connection
        throw new Error("Página muito grande (limite de 1MB)");
      }
      chunks.push(value);
    }

    // Combine chunks
    const allChunks = new Uint8Array(receivedLength);
    let position = 0;
    for (const chunk of chunks) {
      allChunks.set(chunk, position);
      position += chunk.length;
    }

    return new TextDecoder('utf-8').decode(allChunks);

  } catch (err: any) {
    clearTimeout(timeout);
    throw err;
  }
}
