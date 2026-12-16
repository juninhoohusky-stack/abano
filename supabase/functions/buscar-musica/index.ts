// Abanô — buscar-musica: busca músicas (prévias de 30 s da Apple Music) para o Burburinho.
// Por que existe: no iPhone, o endereço de busca da Apple (itunes.apple.com/search) não responde
// ao site. Ele manda abrir o app Música, e a busca falha. Aqui a busca é feita pelo servidor,
// que recebe a lista normal.
// Uso: GET /functions/v1/buscar-musica?q=nome da música
// Ao publicar no Supabase, deixe "Verify JWT" DESLIGADO: a função só lê a busca pública da Apple.

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS" };
const RE_PREVIA = /^https:\/\/audio-ssl\.itunes\.apple\.com\//;
const RE_CAPA = /^https:\/\/is[0-9]+-ssl\.mzstatic\.com\//;
const RE_LINK = /^https:\/\/music\.apple\.com\//;

function json(dados: unknown, status = 200, horas = 0) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": horas ? `public, max-age=${horas * 3600}` : "no-store" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "GET") return json({ erro: "Use GET." }, 405);

  const q = (new URL(req.url).searchParams.get("q") || "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (q.length < 2) return json({ musicas: [] });

  try {
    const r = await fetch(
      "https://itunes.apple.com/search?media=music&entity=song&country=BR&limit=25&term=" + encodeURIComponent(q),
      { headers: { "User-Agent": "Mozilla/5.0 (compatible; AbanoBot/1.0; +https://abano.com.br)", "Accept": "application/json" }, signal: AbortSignal.timeout(8000) },
    );
    if (!r.ok) return json({ erro: "A busca da Apple não respondeu." }, 502);
    const j = await r.json();
    // deno-lint-ignore no-explicit-any
    const musicas = (j.results || []).filter((x: any) =>
      x.trackExplicitness !== "explicit" && RE_PREVIA.test(x.previewUrl || "") && RE_CAPA.test(x.artworkUrl100 || "")
    ).slice(0, 12).map((x: any) => ({
      titulo: String(x.trackName || "").slice(0, 150),
      artista: String(x.artistName || "").slice(0, 150),
      capa: String(x.artworkUrl100).replace("100x100bb", "300x300bb"),
      previa: x.previewUrl,
      link: RE_LINK.test(x.trackViewUrl || "") ? x.trackViewUrl : null,
    }));
    return json({ musicas }, 200, 6);
  } catch {
    return json({ erro: "A busca da Apple não respondeu." }, 502);
  }
});
