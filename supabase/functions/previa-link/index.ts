// Abanô — previa-link: lê o título e a imagem de um link colado na Comunidade
// (as mesmas informações que o WhatsApp usa para montar a prévia).
// Uso: GET /functions/v1/previa-link?url=https://...
// Ao publicar no Supabase, deixe "Verify JWT" DESLIGADO: a função só lê páginas públicas.

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS" };
const UA = "Mozilla/5.0 (compatible; AbanoBot/1.0; +https://abano.com.br)";
const LIMITE = 600_000; // lê no máximo ~600 KB da página

type Previa = { url: string; site: string; titulo?: string; descricao?: string; imagem?: string };

function resposta(dados: Previa, horas: number) {
  return new Response(JSON.stringify(dados), {
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": `public, max-age=${horas * 3600}` },
  });
}

/** Só endereços públicos: nada de IP, localhost ou rede interna. */
function permitido(u: URL): boolean {
  if (u.protocol !== "https:" && u.protocol !== "http:") return false;
  if (u.port && u.port !== "443" && u.port !== "80") return false;
  if (u.username || u.password) return false;
  const h = u.hostname.toLowerCase();
  if (!h.includes(".") || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".localhost") || h === "localhost") return false;
  if (/^[\d.]+$/.test(h) || h.includes(":") || h.startsWith("[")) return false;
  if (h.endsWith("supabase.co") || h.endsWith("supabase.in")) return false;
  return true;
}

function entidades(t: string): string {
  return t
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
}
function limpo(t: string | undefined, max: number): string | undefined {
  if (!t) return undefined;
  const s = entidades(t).replace(/\s+/g, " ").trim();
  if (!s) return undefined;
  return s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s;
}
function imagemOk(src: string | undefined, base: URL): string | undefined {
  if (!src) return undefined;
  try {
    const u = new URL(entidades(src.trim()), base);
    if (u.protocol === "http:") u.protocol = "https:";
    return u.protocol === "https:" && permitido(u) ? u.toString() : undefined;
  } catch { return undefined; }
}

/** Busca seguindo até 4 redirecionamentos, conferindo cada endereço. */
async function buscar(inicio: URL, aceitar: string): Promise<{ res: Response; final: URL } | null> {
  let u = inicio;
  for (let i = 0; i < 5; i++) {
    if (!permitido(u)) return null;
    const res = await fetch(u, {
      headers: { "User-Agent": UA, "Accept": aceitar, "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.7" },
      redirect: "manual",
      signal: AbortSignal.timeout(7000),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      await res.body?.cancel();
      u = new URL(res.headers.get("location")!, u);
      continue;
    }
    return { res, final: u };
  }
  return null;
}

async function lerTexto(res: Response): Promise<string> {
  const leitor = res.body?.getReader();
  if (!leitor) return "";
  const partes: Uint8Array[] = [];
  let total = 0;
  while (total < LIMITE) {
    const { done, value } = await leitor.read();
    if (done || !value) break;
    partes.push(value); total += value.length;
    // O que interessa está no <head>
    if (new TextDecoder().decode(value).includes("</head>")) break;
  }
  await leitor.cancel().catch(() => {});
  const bytes = new Uint8Array(total);
  let i = 0;
  for (const p of partes) { bytes.set(p, i); i += p.length; }
  let charset = /charset=([\w-]+)/i.exec(res.headers.get("content-type") || "")?.[1];
  const bruto = new TextDecoder("utf-8").decode(bytes);
  charset ||= /<meta[^>]+charset=["']?([\w-]+)/i.exec(bruto)?.[1];
  if (charset && !/utf-?8/i.test(charset)) {
    try { return new TextDecoder(charset.toLowerCase()).decode(bytes); } catch { /* fica utf-8 */ }
  }
  return bruto;
}

function meta(html: string, nomes: string[]): string | undefined {
  for (const nome of nomes) {
    const n = nome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const a = new RegExp(`<meta[^>]+(?:property|name)=["']${n}["'][^>]*content=["']([^"']*)["']`, "i").exec(html);
    if (a?.[1]) return a[1];
    const b = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${n}["']`, "i").exec(html);
    if (b?.[1]) return b[1];
  }
  return undefined;
}

async function oembed(endpoint: string, alvo: URL, base: Previa): Promise<Previa> {
  const r = await buscar(new URL(endpoint + encodeURIComponent(alvo.toString())), "application/json");
  if (!r || !r.res.ok) { await r?.res.body?.cancel(); return base; }
  const j = await r.res.json().catch(() => ({}));
  return {
    ...base,
    titulo: limpo(j.title, 140) || base.titulo,
    descricao: limpo(j.author_name, 80),
    imagem: imagemOk(j.thumbnail_url, alvo) || base.imagem,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  let alvo: URL;
  try {
    const bruto = new URL(req.url).searchParams.get("url") || "";
    if (bruto.length > 2000) throw new Error();
    alvo = new URL(bruto);
  } catch {
    return new Response(JSON.stringify({ erro: "link inválido" }), { status: 400, headers: { ...CORS, "Content-Type": "application/json" } });
  }
  const site = alvo.hostname.replace(/^www\./, "");
  const base: Previa = { url: alvo.toString(), site };
  if (!permitido(alvo)) return resposta(base, 24);

  try {
    // YouTube e TikTok têm um jeito oficial de dar título e capa
    if (/(^|\.)(youtube\.com|youtu\.be)$/.test(site)) {
      const id = /(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{11})/.exec(alvo.toString())?.[1];
      const comCapa = id ? { ...base, site: "YouTube", imagem: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` } : { ...base, site: "YouTube" };
      return resposta(await oembed("https://www.youtube.com/oembed?format=json&url=", alvo, comCapa), 24 * 7);
    }
    if (/(^|\.)tiktok\.com$/.test(site)) {
      return resposta(await oembed("https://www.tiktok.com/oembed?url=", alvo, { ...base, site: "TikTok" }), 24);
    }

    const r = await buscar(alvo, "text/html,application/xhtml+xml");
    if (!r) return resposta(base, 24);
    const tipo = r.res.headers.get("content-type") || "";
    if (!r.res.ok || !/html/i.test(tipo)) {
      await r.res.body?.cancel();
      if (/^image\//i.test(tipo)) return resposta({ ...base, imagem: imagemOk(r.final.toString(), r.final) }, 24);
      return resposta(base, 6);
    }
    const html = await lerTexto(r.res);
    const titulo = meta(html, ["og:title", "twitter:title"]) || /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1];
    const nomeSite = meta(html, ["og:site_name", "application-name"]);
    return resposta({
      url: base.url,
      site: limpo(nomeSite, 40) || site,
      titulo: limpo(titulo, 140),
      descricao: limpo(meta(html, ["og:description", "twitter:description", "description"]), 200),
      imagem: imagemOk(meta(html, ["og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"]), r.final),
    }, 24);
  } catch {
    return resposta(base, 1);
  }
});
