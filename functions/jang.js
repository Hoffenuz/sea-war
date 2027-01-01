// O'yin sahifasi bilan bir manzildagi ulanish (wss://<sayt>/jang) onlayn serverga uzatiladi.
// Shunda o'yinchi tarmog'i faqat bitta manzilni ochadi. Server manzili kodda yo'q: u Cloudflare'dagi SERVER sirida turadi
// (npx wrangler pages secret put SERVER --project-name mavj-dengiz). KALIT — server bilan umumiy sir, serverda /etc/mavj.env da.
export function onRequest({ request, env }) {
  if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Bu manzil faqat WebSocket uchun.', { status: 426 });
  if (!env.SERVER) return new Response('SERVER sozlanmagan.', { status: 503 });
  const headers = new Headers(request.headers);
  headers.set('x-mavj-ip', request.headers.get('cf-connecting-ip') ?? '');
  headers.set('x-mavj-kalit', env.KALIT ?? '');
  return fetch(env.SERVER, { headers });
}
