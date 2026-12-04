const MAX_REDIRECTS = 2;

const METHODS_WITH_BODY = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);

const STRIPPED_REQUEST_HEADERS = new Set([
  "host",
  "content-length",
  "connection",
  "keep-alive",
  "transfer-encoding",
  "accept-encoding",
]);

const STRIPPED_RESPONSE_HEADERS = new Set([
  "content-encoding",
  "transfer-encoding",
  "content-length",
  "connection",
  "keep-alive",
]);

function getInternalApiBaseUrl(): string {
  return (process.env.INTERNAL_API_URL || "http://localhost:8000").replace(
    /\/+$/,
    ""
  );
}

async function proxyRequest(request: Request): Promise<Response> {
  const incomingUrl = new URL(request.url);
  const pathAfterProxy =
    incomingUrl.pathname.replace(/^\/api-proxy/, "") || "/";
  const baseUrl = getInternalApiBaseUrl();

  let targetUrl = `${baseUrl}${pathAfterProxy}${incomingUrl.search}`;

  const forwardHeaders = new Headers();
  request.headers.forEach((value, key) => {
    if (!STRIPPED_REQUEST_HEADERS.has(key.toLowerCase())) {
      forwardHeaders.set(key, value);
    }
  });

  const method = request.method.toUpperCase();
  let bodyBuffer: ArrayBuffer | undefined;
  if (METHODS_WITH_BODY.has(method)) {
    const rawBody = await request.arrayBuffer();
    if (rawBody.byteLength > 0) {
      bodyBuffer = rawBody;
    }
  }

  let upstreamResponse: Response | null = null;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    upstreamResponse = await fetch(targetUrl, {
      method,
      headers: forwardHeaders,
      body: bodyBuffer,
      redirect: "manual",
    });

    if (
      (upstreamResponse.status === 307 || upstreamResponse.status === 308) &&
      hop < MAX_REDIRECTS
    ) {
      const location = upstreamResponse.headers.get("location");
      if (location) {
        targetUrl = new URL(location, targetUrl).toString();
        continue;
      }
    }

    break;
  }

  if (!upstreamResponse) {
    return Response.json(
      { detail: "Falha ao encaminhar requisição para o backend." },
      { status: 502 }
    );
  }

  const responseHeaders = new Headers();
  upstreamResponse.headers.forEach((value, key) => {
    if (!STRIPPED_RESPONSE_HEADERS.has(key.toLowerCase())) {
      responseHeaders.set(key, value);
    }
  });

  if (method === "HEAD" || NULL_BODY_STATUSES.has(upstreamResponse.status)) {
    return new Response(null, {
      status: upstreamResponse.status,
      headers: responseHeaders,
    });
  }

  const responseBody = await upstreamResponse.arrayBuffer();
  return new Response(responseBody, {
    status: upstreamResponse.status,
    headers: responseHeaders,
  });
}

export async function GET(request: Request): Promise<Response> {
  return proxyRequest(request);
}

export async function POST(request: Request): Promise<Response> {
  return proxyRequest(request);
}

export async function PUT(request: Request): Promise<Response> {
  return proxyRequest(request);
}

export async function PATCH(request: Request): Promise<Response> {
  return proxyRequest(request);
}

export async function DELETE(request: Request): Promise<Response> {
  return proxyRequest(request);
}

export async function OPTIONS(request: Request): Promise<Response> {
  return proxyRequest(request);
}

export async function HEAD(request: Request): Promise<Response> {
  return proxyRequest(request);
}
