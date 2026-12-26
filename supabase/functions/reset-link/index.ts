// Makes a one-time "choose a new password" code for a customer. Only the shop admin can call it,
// and only for a registered customer: admin_start_reset checks both, using the caller's own login.
const url = Deno.env.get('SUPABASE_URL');
const secret = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const post = (path, key, authorization, body) => fetch(url + path, { method: 'POST', headers: { 'content-type': 'application/json', apikey: key, authorization }, body: JSON.stringify(body) });

Deno.serve(async req => {
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type', 'cache-control': 'no-store' };
  const reply = (status, data) => Response.json(data, { status, headers });
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  try {
    const { email } = await req.json();
    const allowed = await post('/rest/v1/rpc/admin_start_reset', req.headers.get('apikey') ?? '', req.headers.get('authorization') ?? '', { p: { email: String(email) } });
    const customer = await allowed.json();
    if (!allowed.ok) return reply(403, { message: customer.code === 'P0001' ? customer.message : 'Tidak dibenarkan.' });
    const made = await post('/auth/v1/admin/generate_link', secret, `Bearer ${secret}`, { type: 'recovery', email: customer.email });
    const link = await made.json(), code = link.hashed_token ?? link.properties?.hashed_token;
    if (!made.ok || !code) { console.error('generate_link failed', made.status, link.error_code ?? link.msg); return reply(502, { message: 'Pautan tidak dapat dibuat. Cuba lagi.' }); }
    return reply(200, { code });
  } catch (e) {
    console.error(e);
    return reply(400, { message: 'Pautan tidak dapat dibuat. Cuba lagi.' });
  }
});
