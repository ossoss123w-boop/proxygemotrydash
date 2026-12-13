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

  try {
    const parsed = new URL(target);
    const innerUrl = parsed.searchParams.get("url");
    if (innerUrl) target = innerUrl;

    const finalParsed = new URL(target);
    if (finalParsed.hostname.includes("boomlings")) {
      const endpoint = finalParsed.pathname.replace(/\/+$/, "").split("/").pop();
      target = `https://www.boomlings.com/database/${endpoint}${finalParsed.search}`;
    } else if (target.startsWith("http://")) {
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

  try {
    const upstream = await fetch(target, {
      method: req.method,
      headers,
      body: req.method === "POST" ? rawBody : undefined,
      redirect: "follow",
    });

    const arrayBuf = await upstream.arrayBuffer();
    const contentType = upstream.headers.get("content-type") || "text/plain; charset=utf-8";

    res.setHeader("Content-Type", contentType);
    return res.status(upstream.status).send(Buffer.from(arrayBuf));
  } catch (err) {
    return res.status(502).send(String(err));
  }
};

module.exports.config = {
  api: {
    bodyParser: false,
  },
};
