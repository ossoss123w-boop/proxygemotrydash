const GDPS_BASES = [
  "https://gg000.ps.fhgdps.com/database",
  "https://gg000.ps.fhgdps.com",
  "https://stargdps24.ps.fhgdps.com/database",
  "https://stargdps24.ps.fhgdps.com",
  "https://tidals.ps.fhgdps.com/database",
  "https://tidals.ps.fhgdps.com",
];

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "*");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  const fullUrl = new URL(req.url, "http://localhost");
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
  const rawBody = chunks.length > 0 ? Buffer.concat(chunks) : undefined;

  const headers = {
    "User-Agent": "",
    "Accept": "*/*",
  };
  if (req.method === "POST") {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
  }

  // Si es una petición .php de niveles/cuentas de GD, probar los GDPS públicos
  if (endpoint.endsWith(".php")) {
    for (const base of GDPS_BASES) {
      try {
        const upstream = await fetch(`${base}/${endpoint}${search}`, {
          method: req.method,
          headers,
          body: req.method === "POST" ? rawBody : undefined,
          redirect: "follow",
        });

        if (upstream.ok) {
          const buf = Buffer.from(await upstream.arrayBuffer());
          const text = buf.toString("utf8").trim();
          if (text && text !== "-1" && !text.startsWith("<")) {
            res.setHeader("Content-Type", "text/plain; charset=utf-8");
            return res.status(200).send(buf);
          }
        }
      } catch {}
    }

    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    return res.status(200).send("-1");
  }

  // Si es audio/música, pasarlo directo
  try {
    const upstream = await fetch(target, {
      method: req.method,
      headers,
      body: req.method === "POST" ? rawBody : undefined,
      redirect: "follow",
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
