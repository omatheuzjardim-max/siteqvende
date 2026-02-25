import crypto from "crypto";

type GscServiceAccount = {
  client_email: string;
  private_key: string;
};

export type GscEnvConfig = {
  serviceAccount: GscServiceAccount | null;
  siteUrl: string | null;
};

type GscSearchAnalyticsRow = {
  keys?: string[];
  clicks?: number;
  impressions?: number;
  ctr?: number;
  position?: number;
};

function b64url(input: Buffer | string) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  return buf
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function normalizePrivateKey(key: string) {
  return key.replace(/\\n/g, "\n").trim();
}

function parseServiceAccountJson(raw: string | undefined): GscServiceAccount | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const clientEmail = String((parsed as any).client_email || "").trim();
    const privateKey = String((parsed as any).private_key || "");
    if (!clientEmail || !privateKey) return null;
    return {
      client_email: clientEmail,
      private_key: normalizePrivateKey(privateKey),
    };
  } catch {
    return null;
  }
}

export function getGscEnvConfig(): GscEnvConfig {
  const fromJson = parseServiceAccountJson(process.env.GSC_SERVICE_ACCOUNT_JSON);
  const clientEmail = String(process.env.GSC_SERVICE_ACCOUNT_EMAIL || "").trim();
  const privateKey = String(process.env.GSC_SERVICE_ACCOUNT_PRIVATE_KEY || "");
  const fromParts =
    clientEmail && privateKey
      ? {
          client_email: clientEmail,
          private_key: normalizePrivateKey(privateKey),
        }
      : null;

  const serviceAccount = fromJson || fromParts || null;
  const siteUrl = String(process.env.GSC_SITE_URL || process.env.PUBLIC_BASE_URL || process.env.SITE_URL || "").trim() || null;

  return { serviceAccount, siteUrl };
}

function buildServiceAccountAssertion(serviceAccount: GscServiceAccount, scope: string) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const payload = {
    iss: serviceAccount.client_email,
    scope,
    aud: "https://oauth2.googleapis.com/token",
    exp: now + 3600,
    iat: now,
  };
  const encodedHeader = b64url(JSON.stringify(header));
  const encodedPayload = b64url(JSON.stringify(payload));
  const unsigned = `${encodedHeader}.${encodedPayload}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const signature = signer.sign(serviceAccount.private_key);
  return `${unsigned}.${b64url(signature)}`;
}

export async function getGscAccessToken(scope = "https://www.googleapis.com/auth/webmasters.readonly") {
  const { serviceAccount } = getGscEnvConfig();
  if (!serviceAccount) {
    throw new Error("GSC service account não configurado");
  }

  const assertion = buildServiceAccountAssertion(serviceAccount, scope);
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });

  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`Falha ao obter token GSC (${resp.status}): ${text.slice(0, 300)}`);
  }

  const data = (await resp.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error("Resposta de token GSC sem access_token");
  }

  return data.access_token;
}

async function gscFetchJson<T>(path: string, init: RequestInit = {}, scope?: string): Promise<T> {
  const token = await getGscAccessToken(scope);
  const resp = await fetch(`https://searchconsole.googleapis.com${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(init.headers || {}),
    },
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`GSC API ${path} falhou (${resp.status}): ${text.slice(0, 500)}`);
  }
  return (await resp.json()) as T;
}

export async function listGscSites() {
  const data = await gscFetchJson<{ siteEntry?: Array<{ siteUrl: string; permissionLevel?: string }> }>(
    "/webmasters/v3/sites"
  );
  return Array.isArray(data.siteEntry) ? data.siteEntry : [];
}

export async function queryGscPagePerformance(params: {
  siteUrl: string;
  pageUrl: string;
  startDate: string;
  endDate: string;
}) {
  const site = encodeURIComponent(params.siteUrl);
  const body = {
    startDate: params.startDate,
    endDate: params.endDate,
    dimensions: ["page"],
    rowLimit: 1,
    dimensionFilterGroups: [
      {
        filters: [
          {
            dimension: "page",
            operator: "equals",
            expression: params.pageUrl,
          },
        ],
      },
    ],
  };

  const data = await gscFetchJson<{ rows?: GscSearchAnalyticsRow[] }>(
    `/webmasters/v3/sites/${site}/searchAnalytics/query`,
    {
      method: "POST",
      body: JSON.stringify(body),
    }
  );

  const row = Array.isArray(data.rows) && data.rows.length > 0 ? data.rows[0] : null;
  return {
    found: !!row,
    clicks: row ? Number(row.clicks || 0) : 0,
    impressions: row ? Number(row.impressions || 0) : 0,
    ctr: row ? Number((row.ctr || 0) * 100) : 0, // normalize to percentage
    position: row && Number.isFinite(row.position as number) ? Number((row.position || 0).toFixed(1)) : null,
  };
}

export function resolveGscSiteUrlOverride(candidate?: string | null) {
  const raw = String(candidate || "").trim();
  if (!raw) return null;
  return raw.replace(/\/+$/, "/");
}

