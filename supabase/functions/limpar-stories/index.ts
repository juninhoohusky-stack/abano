// Abanô — limpar-stories: apaga as fotos e os stories que já passaram de 24 horas.
// Chamada a cada hora pelo relógio do banco (cron). Pode ser chamada por qualquer um sem risco:
// ela só apaga o que já venceu. Ao publicar no Supabase, deixe "Verify JWT" DESLIGADO.

const URL_BASE = Deno.env.get("SUPABASE_URL")!;
const CHAVE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CAB = { apikey: CHAVE, Authorization: `Bearer ${CHAVE}`, "Content-Type": "application/json" };
const PASTA = `${URL_BASE}/storage/v1/object/public/fotos/`;

Deno.serve(async () => {
  const resposta = (dados: unknown, status = 200) =>
    new Response(JSON.stringify(dados), { status, headers: { "Content-Type": "application/json" } });
  try {
    let apagados = 0, fotos = 0;
    for (let volta = 0; volta < 10; volta++) {
      const agora = new Date().toISOString();
      const r = await fetch(`${URL_BASE}/rest/v1/stories?select=id,foto_url&expira_em=lt.${agora}&limit=200`, { headers: CAB });
      if (!r.ok) return resposta({ erro: "não deu para ler os stories", detalhe: await r.text() }, 500);
      const lista: { id: string; foto_url: string }[] = await r.json();
      if (!lista.length) break;

      const caminhos = lista.map((s) => s.foto_url).filter((u) => u.startsWith(PASTA)).map((u) => u.slice(PASTA.length));
      if (caminhos.length) {
        const f = await fetch(`${URL_BASE}/storage/v1/object/fotos`, { method: "DELETE", headers: CAB, body: JSON.stringify({ prefixes: caminhos }) });
        if (!f.ok) return resposta({ erro: "não deu para apagar as fotos", detalhe: await f.text() }, 500);
        fotos += caminhos.length;
      }
      const ids = lista.map((s) => s.id).join(",");
      const d = await fetch(`${URL_BASE}/rest/v1/stories?id=in.(${ids})`, { method: "DELETE", headers: CAB });
      if (!d.ok) return resposta({ erro: "não deu para apagar os stories", detalhe: await d.text() }, 500);
      apagados += lista.length;
      if (lista.length < 200) break;
    }
    return resposta({ ok: true, stories_apagados: apagados, fotos_apagadas: fotos });
  } catch (e) {
    return resposta({ erro: String(e) }, 500);
  }
});
