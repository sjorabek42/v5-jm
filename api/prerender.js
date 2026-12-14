export const config = {
  runtime: 'edge',
};

export default async function handler(req) {
  const url = new URL(req.url);
  // Target URL so'rovi Prerender'ga to'g'ri yetib borishi uchun
  const targetUrl = `https://service.prerender.io/https://${url.host}${url.pathname}${url.search}`;

  try {
    const response = await fetch(targetUrl, {
      headers: {
        'X-Prerender-Token': 'IHV5H9WyrgVKcZgvRedd',
        'User-Agent': req.headers.get('user-agent') || '',
      },
    });

    const html = await response.text();

    return new Response(html, {
      status: response.status,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'public, max-age=86400, s-maxage=86400',
      },
    });
  } catch (error) {
    return new Response('Prerender error: ' + error.message, { status: 500 });
  }
}
