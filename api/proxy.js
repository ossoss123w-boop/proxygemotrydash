const SERVERS = [
  { base: "https://www.boomlings.com/database", ua: "" },
  { base: "https://gg000.ps.fhgdps.com", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
  { base: "https://gg000.ps.fhgdps.com/database", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
  { base: "https://stargdps24.ps.fhgdps.com", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
  { base: "https://stargdps24.ps.fhgdps.com/database", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
  { base: "https://tidals.ps.fhgdps.com", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
  { base: "https://gdps.dimisaio.be/database", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
  { base: "https://www.gdfun.net/database", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
];

async function tryServer(srv, endpoint, search, method, bodyStr) {
  const headers = {
    "User-Agent": srv.ua,
    "Accept": "*/*",
  };
  if (method === "POST") {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
  }

  const upstream = await fetch(`${srv.base}/${endpoint}${search}`, {
    method,
    headers,
    body: method === "POST" ? bodyStr : undefined,
    redirect: "follow",
    signal: AbortSignal.timeout(4000),
  });

  if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
  const buf = Buffer.from(await upstream.arrayBuffer());
  const text = buf.toString("utf8").trim();
  if (!text || text === "-1" || text.startsWith("<")) {
    throw new Error("Blocked or empty");
  }
  return buf;
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "*");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  const fullUrl = new URL(req.url, "http://localhost");

  if (fullUrl.searchParams.get("test") === "1") {
    const report = await Promise.all(
      SERVERS.map(async (srv) => {
        try {
          const r = await fetch(`${srv.base}/getGJLevels21.php`, {
            method: "POST",
            headers: {
              "User-Agent": srv.ua,
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: "secret=Wmfd2893gb7&type=4&page=0",
            signal: AbortSignal.timeout(4000),
          });
          const txt = await r.text();
          return `[${r.status}] ${srv.base} -> ${txt.slice(0, 50)}`;
        } catch (e) {
          return `[ERR] ${srv.base} -> ${e.message}`;
        }
      })
    );
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    return res.status(200).send(report.join("\n"));
  }

  let target = fullUrl.searchParams.get("url");
  if (!target) {
    return res.status(200).send("GD Proxy OK");
  }

  let endpoint = "";
  let search = "";
  try {
    const parsed = new URL(target);
    const innerUrl = parsed.searchParams.get("url");
    if (innerUrl) target = innerUrl;

    const finalParsed = new URL(target);
    endpoint = finalParsed.pathname.replace(/\/+$/, "").split("/").pop() || "";
    search = finalParsed.search;
    if (target.startsWith("http://")) {
      target = "https://" + target.slice(7);
    }
  } catch {
    return res.status(400).send("Invalid URL");
  }

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const bodyStr = chunks.length > 0 ? Buffer.concat(chunks).toString("utf8") : undefined;

  if (endpoint.endsWith(".php")) {
    try {
      const winnerBuf = await Promise.any(
        SERVERS.map((srv) => tryServer(srv, endpoint, search, req.method, bodyStr))
      );
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      return res.status(200).send(winnerBuf);
    } catch {
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      return res.status(200).send("-1");
    }
  }

  try {
    const upstream = await fetch(target, {
      method: req.method,
      headers: { "User-Agent": "", "Accept": "*/*" },
      body: req.method === "POST" ? bodyStr : undefined,
      redirect: "follow",
      signal: AbortSignal.timeout(4500),
    });
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "application/octet-stream");
    return res.status(upstream.status).send(buf);
  } catch (err) {
    return res.status(502).send(String(err));
  }
};

module.exports.config = {
  api: {
    bodyParser: false,
  },
};
