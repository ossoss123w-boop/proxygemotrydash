const GDPS_BASES = [
  "https://gdpseditor.com/database",
  "https://gg000.ps.fhgdps.com/database",
  "https://stargdps24.ps.fhgdps.com/database",
  "https://tidals.ps.fhgdps.com/database",
  "https://galaxygdps.ps.fhgdps.com/database",
];

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "*");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  const fullUrl = new URL(req.url, "http://localhost");

  // Modo diagnóstico: abrir /api/proxy?test=1 en el navegador
  if (fullUrl.searchParams.get("test") === "1") {
    const report = [];
    for (const base of GDPS_BASES) {
      try {
        const r = await fetch(`${base}/getGJLevels21.php`, {
          method: "POST",
          headers: {
            "User-Agent": UA,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: "secret=Wmfd2893gb7&type=4&page=0",
        });
        const txt = await r.text();
        report.push(`[${r.status}] ${base} -> ${txt.slice(0, 45)}`);
      } catch (e) {
        report.push(`[ERR] ${base} -> ${e.message}`);
      }
    }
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

  const headers = {
    "User-Agent": UA,
    "Accept": "*/*",
  };
  if (req.method === "POST") {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
  }

  if (endpoint.endsWith(".php")) {
    for (const base of GDPS_BASES) {
      try {
        const upstream = await fetch(`${base}/${endpoint}${search}`, {
          method: req.method,
          headers,
          body: req.method === "POST" ? bodyStr : undefined,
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

  try {
    const upstream = await fetch(target, {
      method: req.method,
      headers,
      body: req.method === "POST" ? bodyStr : undefined,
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
