// Fallback terrain proxy when rewrites are unavailable.
// Browser requests stay same-origin; upstream is AWS terrarium (no CORS).

const UPSTREAM =
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.status(405).end('Method Not Allowed');
    return;
  }

  const z = Number(req.query.z);
  const x = Number(req.query.x);
  const yRaw = String(req.query.y || '');
  const y = Number(yRaw.replace(/\.png$/i, ''));

  if (![z, x, y].every((n) => Number.isInteger(n) && n >= 0) || z > 15) {
    res.status(400).end('Bad tile coordinates');
    return;
  }

  const url = `${UPSTREAM}/${z}/${x}/${y}.png`;
  try {
    const upstream = await fetch(url);
    if (!upstream.ok) {
      res.status(upstream.status).end(`Upstream ${upstream.status}`);
      return;
    }
    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.status(200).send(buffer);
  } catch (error) {
    res.status(502).end(error?.message || 'Terrain proxy failed');
  }
}
