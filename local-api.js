import studio from "./api/studio.js";
export async function localAPI(req, res) {
  let body = "";
  req.setEncoding("utf8");
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 4200000) {
      res.writeHead(413);
      return res.end('{"error":"File too large"}');
    }
  }
  try {
    req.body = JSON.parse(body || "{}");
  } catch {
    res.writeHead(400);
    return res.end('{"error":"Invalid request"}');
  }
  return studio(req, res);
}
