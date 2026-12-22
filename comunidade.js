/* Abanô — Comunidade (feed, publicações, clubes, perfis).
   Leitura aberta para todos; ações (curtir, comentar, publicar, votar,
   salvar, seguir, participar) pedem conta e voltam para a ação depois do login.
   Depende de supabase-js, lista.js e conta.js (window.abanoConta). */
(() => {
  "use strict";
  const C = window.abanoConta;
  const centro = document.getElementById("com-centro");
  if (!C || !centro) return;
  const sb = C.sb;
  // O perfil oficial do Abanô é neutro: nunca entra no ranking nem no mural de destaques.
  const PERFIS_OFICIAIS = new Set(["abano"]);
  const destaquesSemOficial = async (clube, limite) => {
    const r = await sb.rpc("membros_destaque", { p_dias: 10, p_clube: clube, p_limite: limite + PERFIS_OFICIAIS.size });
    if (r.error || !r.data) return r;
    return { ...r, data: r.data.filter((m) => !PERFIS_OFICIAIS.has(m.usuario)).slice(0, limite) };
  };
  const q = new URLSearchParams(location.search);
  const POR_PAGINA = 15;
  const SEL = "*, perfil:perfis!posts_autor_fkey(id,usuario,nome,foto_url), clube_info:clubes!posts_clube_fkey(id,nome)";
  const PASTA_FOTOS = SUPABASE_URL + "/storage/v1/object/public/fotos/";
  // GIFs nos comentários: busca no GIPHY (chave pública da API, feita para ficar no site). Vazia = sem busca, só GIF do aparelho.
  const GIPHY_KEY = "";
  const GIF_OK = /^https:\/\/media\.giphy\.com\/media\/[A-Za-z0-9]+\/200\.webp$/;
  const est = { admin: false, fixados: new Map(), feedFixados: null, sessao: null, eu: null, curtidas: new Set(), salvos: new Set(), votos: new Map(), clubes: new Set(), seguindo: new Set(), bloqueados: new Set(), posts: new Map(), previas: new Map() };

  // ---------- Utilidades ----------
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n) => Number(n || 0).toLocaleString("pt-BR");
  const plural = (n, um, varios) => num(n) + " " + (Number(n) === 1 ? um : varios);
  const aqui = () => location.pathname + location.search;
  const linkPost = (id) => "comunidade/?p=" + encodeURIComponent(id);
  const linkPerfil = (u) => "comunidade/?u=" + encodeURIComponent(u);
  const linkClube = (c) => "comunidade/?c=" + encodeURIComponent(c);

  function tempo(iso) {
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return "agora";
    if (s < 3600) return "há " + Math.floor(s / 60) + " min";
    if (s < 86400) return "há " + Math.floor(s / 3600) + " h";
    if (s < 86400 * 7) { const d = Math.floor(s / 86400); return "há " + d + (d === 1 ? " dia" : " dias"); }
    return new Date(iso).toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" });
  }
  function avatar(perfil, classe) {
    if (!perfil) return `<span class="av av-vazio ${classe || ""}" aria-hidden="true"><img src="logo-pata.svg" alt="" width="30" height="30"></span>`;
    const p = perfil;
    const fotoOk = p.foto_url && String(p.foto_url).indexOf(PASTA_FOTOS) === 0;
    return `<span class="av ${classe || ""}" aria-hidden="true">${fotoOk ? `<img src="${esc(p.foto_url)}" alt="" loading="lazy">` : esc((p.nome || "?").trim().charAt(0).toUpperCase())}</span>`;
  }
  const ICONE = {
    curtir: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.1A4.4 4.4 0 0 1 12 7.6a4.4 4.4 0 0 1 7.5 2.8c0 5.5-7.5 10.1-7.5 10.1z"/></svg>',
    comentar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 3.5V17h0A2.5 2.5 0 0 1 4 14.5z"/></svg>',
    salvar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11a1 1 0 0 1 1 1v16l-6.5-4.2-6.5 4.2v-16a1 1 0 0 1 1-1z"/></svg>',
    compartilhar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M5 12.5v6A2 2 0 0 0 7 20.5h10a2 2 0 0 0 2-2v-6"/></svg>',
    mais: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18.5" cy="12" r="1.6"/></svg>',
    mudo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16v-5a6 6 0 0 1 9.6-4.8M18 11v5l1.6 2.4H8M10 21a2.2 2.2 0 0 0 4 0M3.5 3.5l17 17"/></svg>',
    estrela: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z" fill="currentColor"/></svg>',
    insta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r=".6" fill="currentColor"/></svg>',
    mensagem: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 11.5a8.5 8.5 0 0 1-12.4 7.6L3.5 20.5l1.4-4.4A8.5 8.5 0 1 1 20.5 11.5z"/></svg>',
    convidar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9.5" cy="8" r="3.5"/><path d="M3 20a6.5 6.5 0 0 1 11.5-4.2M18.5 13v6M15.5 16h6"/></svg>',
    zap: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.2a9.7 9.7 0 0 0-8.4 14.6L2.3 21.7l5-1.3A9.7 9.7 0 1 0 12 2.2zm0 17.7a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 19.9zm4.4-6c-.2-.1-1.4-.7-1.7-.8-.2-.1-.4-.1-.5.1l-.8.9c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.7.3 2.8 2.8 0 0 0-.9 2.1 4.9 4.9 0 0 0 1 2.6 11.2 11.2 0 0 0 4.3 3.8c1.6.7 2.2.7 3 .6.5-.1 1.4-.6 1.7-1.2.2-.6.2-1 .1-1.1l-.5-.3z"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg>',
    verificado: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.4 1.8 3-.2.9 2.9 2.5 1.7-1 2.8 1 2.8-2.5 1.7-.9 2.9-3-.2L12 21.5l-2.4-1.8-3 .2-.9-2.9-2.5-1.7 1-2.8-1-2.8 2.5-1.7.9-2.9 3 .2z" fill="currentColor"/><path d="m8.4 12.2 2.4 2.4 4.8-4.9" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  let toastTimer;
  function toast(msg) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("ver");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("ver"), 3200);
  }
  function erroMsg(e) { return C.traduzir(e); }

  function definirMeta(titulo, descricao, canonico) {
    document.title = titulo;
    const d = document.querySelector('meta[name="description"]');
    if (d && descricao) d.setAttribute("content", descricao);
    const c = document.querySelector('link[rel="canonical"]');
    if (c && canonico) c.setAttribute("href", "https://abano.com.br/" + canonico);
    const ogt = document.querySelector('meta[property="og:title"]');
    if (ogt) ogt.setAttribute("content", titulo);
  }

  // Mesma regra do banco: só anúncios explícitos de venda de animais
  function pareceVenda(t) {
    return /(filhote|ninhada|cachorr|cadel|\bgat[oa]s?\b|gatinh|husky|huskies|golden|spitz|lulu|labrador|\bpets?\b|\bc[ãa]es\b|\bc[ãa]o\b)/i.test(t)
      && /(\bvende-se\b|\bvendem-se\b|[àa] venda\b|\bvendo ([0-9]+ )?(filhote|ninhada|cachorrinh|gatinh))/i.test(t);
  }

  // ---------- Login para agir (com volta para a ação) ----------
  const CHAVE_ACAO = "abano-acao";
  function exigir(acao) {
    if (est.eu && est.eu.suspenso && acao && acao.tipo !== "denunciar") {
      toast("Sua conta está suspensa pela moderação. Escreva para contato@abano.com.br se achar que foi um engano.");
      return false;
    }
    if (est.sessao && est.eu && est.eu.aceitou && est.eu.estado) return true;
    if (est.sessao && est.eu && (!est.eu.aceitou || !est.eu.estado)) {
      guardarAcao(acao);
      location.href = "conta.html?volta=" + encodeURIComponent(aqui());
      return false;
    }
    guardarAcao(acao);
    abrirLogin(acao);
    return false;
  }
  function guardarAcao(acao) {
    try { localStorage.setItem(CHAVE_ACAO, JSON.stringify({ acao: acao, url: aqui(), ts: Date.now() })); } catch (e) {}
  }
  const TITULOS_LOGIN = {
    curtir: "Gostou dessa publicação?", curtir_burburinho: "Gostou desse burburinho?", comentar: "Quer participar da conversa?", salvar: "Quer guardar essa publicação?",
    votar: "Quer votar nessa enquete?", publicar: "Quer compartilhar com a comunidade?", participar: "Quer participar desse clube?",
    seguir: "Quer acompanhar esse tutor?", denunciar: "Viu algo errado?", bloquear: "Quer bloquear alguém?", salvos: "Quer ver suas publicações salvas?", perfil: "Quer montar seu perfil?",
    membros: "Quer conhecer os membros do clube?", convidar: "Quer chamar amigos para o clube?", mensagem: "Quer conversar com esse tutor?", mensagens: "Quer ver suas conversas?"
  };
  function abrirLogin(acao) {
    const d = document.getElementById("dialogo-login");
    const volta = encodeURIComponent(aqui());
    document.getElementById("login-titulo").textContent = (TITULOS_LOGIN[acao && acao.tipo] || "Gostou dessa publicação?") + " Entre para a Comunidade Abanô e participe da conversa!";
    document.getElementById("login-entrar").href = "entrar.html?volta=" + volta;
    document.getElementById("login-criar").href = "cadastro.html?volta=" + volta;
    d.showModal();
  }
  // "Agora não": esquece a ação guardada
  const dl = document.getElementById("dialogo-login");
  if (dl) dl.addEventListener("close", () => { try { localStorage.removeItem(CHAVE_ACAO); } catch (e) {} });
  function executarPendente() {
    let p = null;
    try { p = JSON.parse(localStorage.getItem(CHAVE_ACAO) || "null"); } catch (e) {}
    if (!p) return;
    if (!est.sessao || !est.eu || !est.eu.aceitou) return;
    try { localStorage.removeItem(CHAVE_ACAO); } catch (e) {}
    if (Date.now() - p.ts > 30 * 60 * 1000 || p.url !== aqui()) return;
    const a = p.acao || {};
    const alvo = () => centro.querySelector(`[data-acao="${a.tipo}"][data-id="${a.id}"]` + (a.opcao != null ? `[data-opcao="${a.opcao}"]` : ""));
    setTimeout(() => {
      if (a.tipo === "curtir" && !est.curtidas.has(a.id)) acoes.curtir(a.id);
      else if (a.tipo === "salvar" && !est.salvos.has(a.id)) acoes.salvar(a.id);
      else if (a.tipo === "votar") acoes.votar(a.id, a.opcao);
      else if (a.tipo === "participar" && !est.clubes.has(a.id)) acoes.participar(a.id);
      else if (a.tipo === "seguir" && !est.seguindo.has(a.id)) acoes.seguir(a.id);
      else if (a.tipo === "comentar") { const c = document.getElementById("comentario-texto") || document.getElementById("cr-" + a.id); if (c) c.focus(); }
      else if (a.tipo === "publicar") { const c = document.getElementById("compor-texto"); if (c) c.focus(); }
      const el = alvo(); if (el) el.scrollIntoView({ block: "center" });
    }, 400);
  }

  // ---------- Topo da Comunidade: menu da pessoa ----------
  try { document.documentElement.classList.toggle("tem-sessao", !!localStorage.getItem("sb-igpwzidpiypzukmnskdb-auth-token")); } catch (e) {}
  const menuTopo = document.querySelector(".ct-menu");
  if (menuTopo) {
    document.addEventListener("click", (e) => { if (menuTopo.open && !menuTopo.contains(e.target)) menuTopo.open = false; });
    menuTopo.addEventListener("keydown", (e) => { if (e.key === "Escape" && menuTopo.open) { menuTopo.open = false; menuTopo.querySelector("summary").focus(); } });
  }

  // ---------- Estado do usuário ----------
  async function carregarEu() {
    const s = await sb.auth.getSession();
    est.sessao = s.data.session;
    if (!est.sessao) return;
    const r = await sb.rpc("minha_conta");
    if (r.error) return;
    est.eu = await C.completarEstado(r.data);
    const quem = document.querySelector(".ct-quem");
    if (quem && est.eu) quem.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg><b>${esc(String(est.eu.nome || "Minha conta").trim().split(/\s+/)[0])}</b>`;
    // Foto no topo: um toque e abre o próprio perfil (no celular e no computador)
    if (est.eu && menuTopo && !document.querySelector(".ct-eu")) {
      menuTopo.insertAdjacentHTML("beforebegin", `<a class="ct-eu" href="comunidade/?u=eu" aria-label="Meu perfil" title="Meu perfil">${avatar(est.eu)}</a>`);
    }
    const [cl, sg, bl] = await Promise.all([
      sb.from("clube_membros").select("clube").eq("usuario", est.eu.id),
      sb.from("seguidores").select("seguido").eq("seguidor", est.eu.id),
      sb.from("bloqueios").select("bloqueado").eq("bloqueador", est.eu.id)
    ]);
    (bl.data || []).forEach((x) => est.bloqueados.add(x.bloqueado));
    (cl.data || []).forEach((x) => est.clubes.add(x.clube));
    (sg.data || []).forEach((x) => est.seguindo.add(x.seguido));
    const adm = await sb.rpc("eh_admin");
    est.admin = !adm.error && adm.data === true;
    try { if (est.admin) localStorage.setItem("abano-admin", "1"); else if (!adm.error) localStorage.removeItem("abano-admin"); } catch (e) {}
  }
  async function carregarMeusEstados(posts) {
    if (!est.eu || !posts.length) return;
    const ids = posts.map((p) => p.id);
    const enquetes = posts.filter((p) => p.tipo === "enquete").map((p) => p.id);
    const [c, s, v] = await Promise.all([
      sb.from("curtidas").select("post").eq("usuario", est.eu.id).in("post", ids),
      sb.from("salvos").select("post").eq("usuario", est.eu.id).in("post", ids),
      enquetes.length ? sb.from("enquete_votos").select("post,opcao").eq("usuario", est.eu.id).in("post", enquetes) : Promise.resolve({ data: [] })
    ]);
    (c.data || []).forEach((x) => est.curtidas.add(x.post));
    (s.data || []).forEach((x) => est.salvos.add(x.post));
    (v.data || []).forEach((x) => est.votos.set(x.post, x.opcao));
  }

  // ---------- Cartão de publicação ----------
  function idYoutube(url) {
    const m = String(url).match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : null;
  }
  function blocoVideo(p) {
    if (!p.video_url) return "";
    const yt = idYoutube(p.video_url);
    if (yt) return `<div class="video" data-yt="${esc(yt)}"><button type="button" class="video-play" data-acao="video" data-id="${esc(p.id)}"><span class="play" aria-hidden="true"></span>Assistir ao vídeo do YouTube</button></div>`;
    return blocoPrevia(p.video_url);
  }
  // Prévia grande de links (imagem, título e site), como no WhatsApp. Os dados vêm da função previa-link.
  const PREVIA_FUNCAO = SUPABASE_URL + "/functions/v1/previa-link?url=";
  function sitePrevia(url) {
    try {
      const h = new URL(url).hostname.replace(/^www\./, "");
      return /(^|\.)(youtube\.com|youtu\.be)$/.test(h) ? "YouTube" : /(^|\.)instagram\.com$/.test(h) ? "Instagram" : /(^|\.)tiktok\.com$/.test(h) ? "TikTok" : h;
    } catch (e) { return ""; }
  }
  function blocoPrevia(url) {
    const site = sitePrevia(url);
    if (!site) return "";
    const yt = idYoutube(url);
    const capa = yt ? `<span class="lc-img"><img src="https://i.ytimg.com/vi/${esc(yt)}/hqdefault.jpg" alt="" loading="lazy" referrerpolicy="no-referrer"><span class="play" aria-hidden="true"></span></span>` : "";
    return `<a class="link-card${yt ? " com-img" : " carregando"}" href="${esc(url)}" target="_blank" rel="noopener nofollow ugc" data-previa="${esc(url)}" data-site="${esc(site)}">${capa}
      <span class="lc-txt"><small class="lc-site">${esc(site)}</small><b class="lc-tit">${yt ? "Vídeo do YouTube" : esc(site)}</b><span class="lc-desc"></span></span></a>`;
  }
  // O primeiro link de fora do Abanô no texto (só em publicação sem foto, vídeo ou enquete)
  function blocoLink(p) {
    if (p.video_url || p.tipo === "enquete" || (p.fotos || []).length || !p.texto) return "";
    const re = new RegExp(RE_LINK.source, "gi");
    let m;
    while ((m = re.exec(p.texto))) {
      let url = m[2].replace(/[.,!?;:*_”'")]+$/, "");
      if (/^www\./i.test(url)) url = "https://" + url;
      if (/^https?:\/\/(www\.)?abano\.com\.br(\/|$)/i.test(url)) continue;
      return blocoPrevia(url);
    }
    return "";
  }
  const previas = new Map();
  function buscarPrevia(url) {
    if (!previas.has(url)) {
      previas.set(url, fetch(PREVIA_FUNCAO + encodeURIComponent(url)).then((r) => (r.ok ? r.json() : null)).catch(() => null));
    }
    return previas.get(url);
  }
  function preencherPrevia(a) {
    a.dataset.ok = "1";
    buscarPrevia(a.dataset.previa).then((d) => {
      a.classList.remove("carregando");
      if (!d) return;
      const tit = a.querySelector(".lc-tit"), desc = a.querySelector(".lc-desc"), site = a.querySelector(".lc-site");
      if (d.titulo) tit.textContent = d.titulo;
      if (d.descricao) desc.textContent = d.descricao;
      if (d.site && !/^(YouTube|Instagram|TikTok)$/.test(a.dataset.site)) site.textContent = d.site;
      if (d.imagem && /^https:\/\//.test(d.imagem) && !a.querySelector(".lc-img")) {
        const caixa = document.createElement("span"); caixa.className = "lc-img";
        const img = document.createElement("img");
        img.alt = ""; img.loading = "lazy"; img.referrerPolicy = "no-referrer"; img.src = d.imagem;
        img.addEventListener("error", () => { caixa.remove(); a.classList.remove("com-img"); });
        caixa.appendChild(img);
        if (a.dataset.site === "TikTok" || a.dataset.site === "Instagram") { const pl = document.createElement("span"); pl.className = "play"; pl.setAttribute("aria-hidden", "true"); caixa.appendChild(pl); }
        a.prepend(caixa); a.classList.add("com-img");
      }
    });
  }
  function procurarPrevias(raiz) {
    (raiz.querySelectorAll ? raiz : document).querySelectorAll("a[data-previa]:not([data-ok])").forEach(preencherPrevia);
  }
  new MutationObserver((ms) => { if (ms.some((m) => m.addedNodes.length)) procurarPrevias(document); })
    .observe(document.documentElement, { childList: true, subtree: true });
  // Música da publicação: o nome pequeno embaixo de quem postou. Ela toca sozinha quando a publicação está na tela
  // e para quando a pessoa rola para longe. Tocar no nome desliga (ou liga) o som de todas, e a escolha fica guardada.
  const RE_PREVIA_POST = /^https:\/\/audio-ssl\.itunes\.apple\.com\//;
  const ICO_NOTA_POST = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18.5V6l11-2.5V16"/><circle cx="6.5" cy="18.5" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/></svg>';
  const ICO_SEM_SOM = '<svg class="pm-mudo" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5"/></svg>';
  function musicaPost(p) {
    if (!p.musica_previa || !RE_PREVIA_POST.test(p.musica_previa)) return "";
    const nome = (p.musica_titulo || "Música") + (p.musica_artista ? " · " + p.musica_artista : "");
    return `<button type="button" class="post-musica" data-musica="${esc(p.musica_previa)}" aria-pressed="false" aria-label="Som da música ${esc(nome)}">${ICO_NOTA_POST}<span>${esc(nome)}</span><i class="pm-ondas" aria-hidden="true"><b></b><b></b><b></b></i>${ICO_SEM_SOM}<em class="pm-dica" aria-hidden="true">Toque para ouvir</em></button>`;
  }
  (function musicaDasPublicacoes() {
    const SILENCIO = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
    const som = new Audio(); som.loop = true; som.preload = "none";
    let atual = null, mudo = false, liberado = false, bloqueado = false, espera = 0;
    try { mudo = localStorage.getItem("abano-post-mudo") === "1"; } catch (e) {}
    const economia = !!(navigator.connection && navigator.connection.saveData);
    function marcar(b, estado) {
      if (!b) return;
      b.classList.toggle("tocando", estado === "tocando");
      b.classList.toggle("chamando", estado === "chamando");
      b.setAttribute("aria-pressed", String(estado === "tocando"));
    }
    function parar() { som.pause(); marcar(atual, ""); atual = null; }
    function tocar(b) {
      if (atual !== b) parar();
      atual = b;
      if (som.src !== b.dataset.musica) som.src = b.dataset.musica;
      som.play().then(() => {
        if (atual !== b) return;
        liberado = true; bloqueado = false; marcar(b, "tocando");
      }, (erro) => {
        if (atual !== b) return;
        // O navegador só libera som depois do primeiro toque na página: até lá, a publicação convida a tocar
        if (erro && erro.name === "NotAllowedError") { bloqueado = true; marcar(b, "chamando"); }
        else if (!erro || erro.name !== "AbortError") marcar(b, "");
      });
    }
    // A publicação com música que está mais no meio da tela
    function daVez() {
      const alto = window.innerHeight, meio = alto / 2;
      let melhor = null, menor = Infinity;
      document.querySelectorAll(".post-musica").forEach((b) => {
        const post = b.closest(".post"); if (!post) return;
        const r = (post.querySelector(".fotos") || post).getBoundingClientRect();
        if (!r.height) return;
        const visivel = Math.min(r.bottom, alto) - Math.max(r.top, 0);
        if (visivel < Math.min(r.height, alto) * 0.5) return;
        const longe = Math.abs((r.top + r.bottom) / 2 - meio);
        if (longe < menor) { menor = longe; melhor = b; }
      });
      return melhor;
    }
    function conferir() {
      espera = 0;
      const b = document.hidden || document.querySelector("dialog[open]") || document.querySelector(".msg-audio.tocando") ? null : daVez();
      if (!b) { if (atual) parar(); return; }
      if (mudo || economia && !liberado) { if (atual) parar(); return; }
      if (b === atual && (!som.paused || bloqueado)) return;
      tocar(b);
    }
    function agendar() { if (!espera) espera = setTimeout(conferir, 180); }
    document.documentElement.classList.toggle("posts-mudos", mudo);
    document.addEventListener("click", (e) => {
      const b = e.target.closest(".post-musica");
      if (!b) return;
      e.preventDefault();
      const ligar = !b.classList.contains("tocando");
      mudo = !ligar; liberado = liberado || ligar;
      try { localStorage.setItem("abano-post-mudo", mudo ? "1" : "0"); } catch (x) {}
      document.documentElement.classList.toggle("posts-mudos", mudo);
      if (ligar) tocar(b); else parar();
    });
    // Primeiro toque em qualquer lugar da página libera o som (no iPhone, o mesmo tocador precisa ter sido usado num toque)
    function liberar(e) {
      if (liberado || mudo || economia || e.target.closest && e.target.closest(".post-musica")) return;
      if (atual) { tocar(atual); return; }
      som.src = SILENCIO;
      som.play().then(() => { liberado = true; if (!atual) som.pause(); agendar(); }, () => {});
    }
    ["click", "touchend", "keydown"].forEach((t) => document.addEventListener(t, liberar, { passive: true }));
    window.addEventListener("scroll", agendar, { passive: true });
    window.addEventListener("resize", agendar);
    window.addEventListener("pagehide", parar);
    document.addEventListener("visibilitychange", conferir);
    // Publicações que chegam, trocas de aba e janelas que abrem ou fecham
    new MutationObserver(agendar).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["open"] });
    agendar();
  })();
  function blocoFotos(p) {
    const fotos = (p.fotos || []).filter((f) => String(f).indexOf(PASTA_FOTOS) === 0);
    if (!fotos.length) return "";
    return `<div class="fotos n${fotos.length}">${fotos.map((f, i) => `<a href="${esc(f)}" data-galeria="${esc(p.id)}" data-i="${i}" aria-label="Ver foto ${i + 1} de ${fotos.length} em tela cheia"><img src="${esc(f)}" alt="Foto ${i + 1} da publicação de ${esc((p.perfil || {}).nome)}" loading="lazy" decoding="async"></a>`).join("")}</div>`;
  }
  function blocoEnquete(p) {
    if (p.tipo !== "enquete" || !p.opcoes) return "";
    const meu = est.votos.get(p.id);
    const ehMeu = est.eu && p.autor === est.eu.id;
    const mostrar = meu != null || ehMeu;
    const total = p.total_votos || 0;
    const itens = p.opcoes.map((o, i) => {
      const v = (p.votos || [])[i] || 0;
      const pct = total ? Math.round((v / total) * 100) : 0;
      if (mostrar) return `<li class="opc res${meu === i ? " minha" : ""}"><span class="barra" style="--p:${pct}%"></span><span class="txt">${esc(o)}${meu === i ? " <b>(seu voto)</b>" : ""}</span><span class="pct">${pct}%</span></li>`;
      return `<li><button type="button" class="opc" data-acao="votar" data-id="${esc(p.id)}" data-opcao="${i}">${esc(o)}</button></li>`;
    }).join("");
    return `<div class="enquete"><ul>${itens}</ul><p class="enq-total">${plural(total, "voto", "votos")}${mostrar ? "" : " · vote para ver o resultado"}</p></div>`;
  }
  // *negrito* e _itálico_, no estilo do WhatsApp. Recebe texto já escapado.
  const RE_NEGRITO = /(^|[\s(>"“'\u0001])\*(?=\S)([^*\n]*?\S)\*(?=[\s.,!?;:)"”'<\u0001]|$)/g;
  const RE_ITALICO = /(^|[\s(>"“'\u0001])_(?=\S)([^_\n]*?\S)_(?=[\s.,!?;:)"”'<\u0001]|$)/g;
  // Links (https://… ou www.…) viram links clicáveis; os de fora do Abanô abrem em outra aba
  const RE_LINK = /(^|[\s(>"“'*_])((?:https?:\/\/|www\.)[^\s<]+)/gi;
  function formatar(h) {
    const links = [];
    h = String(h).replace(RE_LINK, (m, antes, url) => {
      let resto = "";
      // Pontuação e marcas de formatação coladas no fim não fazem parte do link
      const fim = /(?:[.,!?;:*_”'"]|&quot;|&#39;|\)(?![^(]*\())+$/.exec(url);
      if (fim && fim[0].length < url.length) { resto = fim[0]; url = url.slice(0, -resto.length); }
      const href = /^www\./i.test(url) ? "https://" + url : url;
      const interno = /^https?:\/\/(www\.)?abano\.com\.br(\/|$)/i.test(href);
      links.push(`<a class="c-link" href="${href}"${interno ? "" : ' target="_blank" rel="noopener nofollow ugc"'}>${url}</a>`);
      return antes + "\u0001" + (links.length - 1) + "\u0001" + resto;
    });
    return h
      .replace(RE_NEGRITO, "$1<strong>$2</strong>")
      .replace(RE_ITALICO, "$1<em>$2</em>")
      .replace(/\u0001(\d+)\u0001/g, (m, i) => links[i]);
  }
  // Enquanto a pessoa escreve, o negrito e o itálico já aparecem no campo (sem mostrar os * e _).
  // O campo continua sendo o mesmo; por cima dele vai uma cópia desenhada só para mostrar o texto formatado.
  const espelhos = new Map();
  const ESTILOS_ESPELHO = ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "wordSpacing", "textIndent", "textTransform", "tabSize",
    "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "boxSizing", "borderRadius"];
  function espelhar(ta) {
    let m = espelhos.get(ta);
    const temMarca = /[*_]/.test(ta.value) && ta.isConnected;
    if (!temMarca) { if (m) { m.hidden = true; ta.classList.remove("com-espelho"); } return; }
    if (!m) {
      m = document.createElement("div");
      m.className = "espelho-fmt"; m.setAttribute("aria-hidden", "true");
      ta.after(m); espelhos.set(ta, m);
    }
    const cs = getComputedStyle(ta);
    ESTILOS_ESPELHO.forEach((k) => { m.style[k] = cs[k]; });
    const barra = ta.offsetWidth - ta.clientWidth - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth);
    if (barra > 0) m.style.paddingRight = parseFloat(cs.paddingRight) + barra + "px";
    m.hidden = false; ta.classList.add("com-espelho");
    m.style.top = "0px"; m.style.left = "0px";
    m.style.width = ta.offsetWidth + "px"; m.style.height = ta.offsetHeight + "px";
    const a = ta.getBoundingClientRect(), b = m.getBoundingClientRect();
    m.style.top = a.top - b.top + "px"; m.style.left = a.left - b.left + "px";
    m.innerHTML = esc(ta.value)
      .replace(RE_NEGRITO, '$1<span class="fm">*</span><b>$2</b><span class="fm">*</span>')
      .replace(RE_ITALICO, '$1<span class="fm">_</span><i>$2</i><span class="fm">_</span>')
      // Par vazio (botão N ou I clicado sem texto selecionado): fica escondido até a pessoa digitar
      .replace(/(^|[\s(>"“'])(\*\*|__)(?=[\s.,!?;:)"”'<]|$)/g, '$1<span class="fm">$2</span>') + "​";
    m.scrollTop = ta.scrollTop;
    m.dataset.v = ta.value;
  }
  ["input", "focusin", "select"].forEach((ev) => document.addEventListener(ev, (e) => { if (e.target instanceof HTMLTextAreaElement) espelhar(e.target); }));
  document.addEventListener("scroll", (e) => { const m = espelhos.get(e.target); if (m) m.scrollTop = e.target.scrollTop; }, true);
  window.addEventListener("resize", () => espelhos.forEach((m, ta) => espelhar(ta)));
  // Campos limpos ou trocados pelo próprio site (depois de publicar, por exemplo) também atualizam a cópia
  setInterval(() => espelhos.forEach((m, ta) => {
    if (!ta.isConnected) { m.remove(); espelhos.delete(ta); return; }
    if (m.hidden ? /[*_]/.test(ta.value) : m.dataset.v !== ta.value || m.offsetHeight !== ta.offsetHeight) { espelhar(ta); m.dataset.v = ta.value; }
  }), 300);
  const fmt = (t) => formatar(esc(t));
  // Botões de negrito e itálico: marcam o trecho selecionado no campo de texto
  document.addEventListener("mousedown", (e) => { if (e.target.closest("[data-fmt]")) e.preventDefault(); });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-fmt]"); if (!b) return;
    const ta = document.getElementById(b.dataset.alvo); if (!ta) return;
    const m = b.dataset.fmt === "b" ? "*" : "_";
    const ini = ta.selectionStart, fim = ta.selectionEnd, v = ta.value;
    let sel = v.slice(ini, fim);
    const espacoFim = /\s$/.test(sel) ? sel.match(/\s+$/)[0] : "";
    sel = sel.replace(/\s+$/, "");
    if (!sel) {
      ta.setRangeText(m + m, ini, fim, "end"); ta.selectionStart = ta.selectionEnd = ini + 1;
    } else if (sel.length > 1 && sel.startsWith(m) && sel.endsWith(m)) {
      ta.setRangeText(sel.slice(1, -1) + espacoFim, ini, fim, "select");
    } else {
      ta.setRangeText(m + sel + m + espacoFim, ini, fim, "select");
    }
    ta.focus();
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const barraFmt = (alvo) => `<span class="barra-fmt" role="group" aria-label="Formatar o texto"><button type="button" data-fmt="b" data-alvo="${alvo}" aria-label="Negrito" title="Negrito: *texto*"><b>N</b></button><button type="button" data-fmt="i" data-alvo="${alvo}" aria-label="Itálico" title="Itálico: _texto_"><i>I</i></button>${botaoEmoji(alvo)}</span>`;

  // ---------- Emojis: um painel único que insere o emoji onde o cursor está ----------
  const EMOJIS = ("🐶 🐱 🐾 🐕 🐈 🐩 🦮 🐕‍🦺 🐈‍⬛ 🐺 🐰 🐹 🐦 🐠 🐢 🦴 🎾 🧸 🏠 🛁 ✂️ 🍖 🥩 🐟 🩺 💉 💊 " +
    "❤️ 🧡 💛 💚 💙 💜 🩷 🤍 💕 😍 🥰 😘 😊 😄 😁 😂 🤣 😅 😉 😎 🤩 🥳 😇 🤗 🤔 🙄 😴 😢 😭 🥺 😮 😱 😡 " +
    "🙏 👏 👍 👎 🙌 💪 👀 ✨ 🔥 🎉 🎂 🎁 🌟 ☀️ 🌈 🌸 🌻 🍀 🎄 📸 📍 🚗 ✅ ❌ ⚠️ ❓ ❗ 💬").split(" ");
  const ACEITA_FOTO = "image/jpeg,image/png,image/webp,image/heic,image/gif";
  function botoesAnexo(onde) {
    return `<label class="btn-foto-c" title="Foto ou GIF do aparelho"><span class="sr">Adicionar foto ou GIF ${onde}</span><svg viewBox="0 0 24 24" aria-hidden="true">${ICONE_TIPO.foto}</svg><input type="file" accept="${ACEITA_FOTO}" hidden></label>` +
      (GIPHY_KEY ? `<button type="button" class="btn-gif-c" title="Buscar GIF" aria-haspopup="dialog"><span class="sr">Buscar GIF</span><span aria-hidden="true">GIF</span></button>` : "");
  }
  const previaAnexo = (alt) => `<div class="previa-foto-c" hidden><span><img alt="${alt}"><button type="button" class="tirar-foto-c" aria-label="Tirar a foto ou o GIF">×</button></span></div>`;
  function botaoEmoji(alvo) {
    return `<button type="button" class="btn-emoji" data-emoji-alvo="${alvo}" aria-label="Inserir emoji" aria-haspopup="dialog" aria-expanded="false" title="Emoji"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M8.6 14.2a4.2 4.2 0 0 0 6.8 0"/><path d="M9.2 9.8h.01M14.8 9.8h.01" stroke-width="2.6"/></svg></button>`;
  }
  let painelEmoji = null, botaoEmojiAtual = null;
  function fecharEmoji() {
    if (painelEmoji && !painelEmoji.hidden) { if (painelEmoji.hidePopover && painelEmoji.matches(":popover-open")) painelEmoji.hidePopover(); painelEmoji.hidden = true; }
    if (botaoEmojiAtual) botaoEmojiAtual.setAttribute("aria-expanded", "false");
    botaoEmojiAtual = null;
  }
  function abrirEmoji(b) {
    if (botaoEmojiAtual === b) { fecharEmoji(); return; }
    fecharEmoji();
    if (!painelEmoji) {
      painelEmoji = document.createElement("div");
      painelEmoji.className = "painel-emoji"; painelEmoji.hidden = true;
      painelEmoji.setAttribute("role", "dialog"); painelEmoji.setAttribute("aria-label", "Escolha um emoji");
      if ("popover" in painelEmoji) painelEmoji.setAttribute("popover", "manual");   // fica por cima até das janelas abertas
      painelEmoji.innerHTML = EMOJIS.map((e) => `<button type="button" data-emoji="${e}">${e}</button>`).join("");
      document.body.appendChild(painelEmoji);
    }
    botaoEmojiAtual = b; b.setAttribute("aria-expanded", "true");
    painelEmoji.hidden = false;
    if (painelEmoji.showPopover) painelEmoji.showPopover();
    const r = b.getBoundingClientRect(), w = painelEmoji.offsetWidth, h = painelEmoji.offsetHeight;
    let top = r.bottom + 6;
    if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 6);
    painelEmoji.style.left = Math.round(Math.min(Math.max(8, r.right - w), innerWidth - w - 8)) + "px";
    painelEmoji.style.top = Math.round(top) + "px";
  }
  document.addEventListener("mousedown", (e) => { if (e.target.closest("[data-emoji], .btn-emoji")) e.preventDefault(); });
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".btn-emoji");
    if (b) { abrirEmoji(b); return; }
    const em = e.target.closest("[data-emoji]");
    if (em && botaoEmojiAtual) {
      const campo = document.getElementById(botaoEmojiAtual.dataset.emojiAlvo); if (!campo) return;
      const ini = campo.selectionStart != null ? campo.selectionStart : campo.value.length, fim = campo.selectionEnd != null ? campo.selectionEnd : ini;
      if (campo.maxLength > 0 && campo.value.length - (fim - ini) + em.dataset.emoji.length > campo.maxLength) return;
      campo.setRangeText(em.dataset.emoji, ini, fim, "end");
      campo.focus();
      campo.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }
    if (painelEmoji && !painelEmoji.hidden && !e.target.closest(".painel-emoji")) fecharEmoji();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && botaoEmojiAtual) { const b = botaoEmojiAtual; fecharEmoji(); b.focus(); } });
  window.addEventListener("resize", fecharEmoji);

  // ---------- Marcar pessoas: ao digitar @, sugere perfis da Comunidade ----------
  let painelMarca = null, campoMarca = null, marcaIni = 0, marcaOpcoes = [], marcaSel = 0, marcaTimer = 0, marcaSeq = 0;
  function fecharMarca() {
    clearTimeout(marcaTimer); marcaSeq++;
    if (painelMarca && !painelMarca.hidden) { if (painelMarca.hidePopover && painelMarca.matches(":popover-open")) painelMarca.hidePopover(); painelMarca.hidden = true; }
    if (campoMarca) { campoMarca.removeAttribute("aria-activedescendant"); campoMarca.setAttribute("aria-expanded", "false"); }
    campoMarca = null; marcaOpcoes = [];
  }
  function termoMarca(ta) {
    if (ta.selectionStart !== ta.selectionEnd) return null;
    const ate = ta.value.slice(0, ta.selectionStart);
    const m = /(^|[\s(])([@#])([0-9A-Za-zÀ-ÿ_-]{0,30})$/.exec(ate);
    if (!m || (m[2] === "@" && !/^[a-zA-Z0-9_]{1,30}$/.test(m[3]))) return null;
    return { ini: ate.length - m[3].length - 1, termo: m[3].toLowerCase(), tipo: m[2] };
  }
  function desenharMarca() {
    painelMarca.innerHTML = marcaOpcoes.map((p, i) => p.clube
      ? `<li role="option" id="marca-${i}" data-marca="${esc(p.usuario)}" aria-selected="${i === marcaSel}"><span class="marca-clube" aria-hidden="true">#</span><span><b>${esc(p.nome)}</b><small>#${esc(p.usuario)} · clube</small></span></li>`
      : `<li role="option" id="marca-${i}" data-marca="${esc(p.usuario)}" aria-selected="${i === marcaSel}">${avatar(p)}<span><b>${esc(p.nome || p.usuario)}</b><small>@${esc(p.usuario)}${p.foraClube ? " · ainda não está no clube" : ""}</small></span></li>`).join("");
    campoMarca.setAttribute("aria-activedescendant", "marca-" + marcaSel);
  }
  function mostrarMarca(ta, lista) {
    if (!painelMarca) {
      painelMarca = document.createElement("ul");
      painelMarca.className = "painel-marca"; painelMarca.hidden = true; painelMarca.id = "painel-marca";
      painelMarca.setAttribute("role", "listbox"); painelMarca.setAttribute("aria-label", "Marcar uma pessoa");
      if ("popover" in painelMarca) painelMarca.setAttribute("popover", "manual");   // fica por cima até das janelas abertas
      // No celular o toque na lista tirava o foco do campo e a lista fechava antes de
      // escolher. Agora o toque (ou clique) escolhe a pessoa na hora em que o dedo sai,
      // e só não escolhe se a pessoa estava arrastando a lista
      let toque = null;
      painelMarca.addEventListener("mousedown", (e) => e.preventDefault());
      painelMarca.addEventListener("pointerdown", (e) => {
        const li = e.target.closest("[data-marca]");
        toque = li ? { li: li, y: e.clientY, campo: campoMarca, ini: marcaIni } : null;
        if (li && e.pointerType === "mouse") e.preventDefault();
      });
      painelMarca.addEventListener("pointerup", (e) => {
        const t = toque; toque = null;
        if (!t || Math.abs(e.clientY - t.y) > 12) return;
        const li = e.target.closest("[data-marca]") || t.li;
        e.preventDefault();
        escolherMarca(li.dataset.marca, t.campo, t.ini);
      });
      painelMarca.addEventListener("pointercancel", () => { toque = null; });
      painelMarca.addEventListener("click", (e) => { const li = e.target.closest("[data-marca]"); if (li && campoMarca) escolherMarca(li.dataset.marca); });
      document.body.appendChild(painelMarca);
    }
    campoMarca = ta; marcaOpcoes = lista; marcaSel = 0;
    ta.setAttribute("aria-controls", "painel-marca"); ta.setAttribute("aria-expanded", "true");
    desenharMarca();
    painelMarca.hidden = false;
    if (painelMarca.showPopover && !painelMarca.matches(":popover-open")) painelMarca.showPopover();
    const r = ta.getBoundingClientRect(), w = Math.min(300, innerWidth - 16);
    painelMarca.style.width = w + "px";
    const h = painelMarca.offsetHeight;
    let top = r.bottom + 4;
    if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 4);
    painelMarca.style.left = Math.round(Math.min(Math.max(8, r.left), innerWidth - w - 8)) + "px";
    painelMarca.style.top = Math.round(top) + "px";
  }
  function escolherMarca(usuario, campo, ini) {
    const ta = campoMarca || campo; if (!ta) return;
    if (ini != null) marcaIni = ini;
    const op = marcaOpcoes.find((p) => p.usuario === usuario);
    const fim = ta.selectionStart, ins = (op && op.clube ? "#" : "@") + usuario + " ";
    if (ta.maxLength > 0 && ta.value.length - (fim - marcaIni) + ins.length > ta.maxLength) { fecharMarca(); return; }
    ta.setRangeText(ins, marcaIni, fim, "end");
    fecharMarca(); ta.focus();
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }
  document.addEventListener("input", (e) => {
    const ta = e.target;
    const campoTexto = ta instanceof HTMLTextAreaElement || (ta instanceof HTMLInputElement && ta.closest(".coment-rapido, .form-resposta"));
    if (!campoTexto || ta.dataset.semMarca != null) return;
    const t = termoMarca(ta);
    if (!t) { if (campoMarca === ta || (painelMarca && !painelMarca.hidden)) fecharMarca(); return; }
    clearTimeout(marcaTimer);
    const seq = ++marcaSeq;
    if (t.tipo === "#") {
      // Clubes: a lista já está carregada, então aparece na hora
      const k = chaveTag(t.termo);
      const lista = Object.keys(nomesClubes)
        .filter((id) => !k || chaveTag(id).indexOf(k) >= 0 || chaveTag(nomesClubes[id]).indexOf(k) >= 0)
        .slice(0, 6).map((id) => ({ usuario: id, nome: nomesClubes[id], clube: true }));
      if (!lista.length) { fecharMarca(); return; }
      marcaIni = t.ini; mostrarMarca(ta, lista); return;
    }
    if (!t.termo) { fecharMarca(); return; }
    marcaTimer = setTimeout(async () => {
      const r = await sb.from("perfis").select("id,usuario,nome,foto_url").or(`usuario.ilike.${t.termo}*,nome.ilike.*${t.termo}*`).order("usuario").limit(8);
      if (seq !== marcaSeq || document.activeElement !== ta) return;
      let lista = (r.data || []).filter((p) => !(est.eu && p.id === est.eu.id) && !est.bloqueados.has(p.id)).slice(0, 6);
      if (!lista.length) { fecharMarca(); return; }
      // Num clube, dá para marcar qualquer pessoa: quem participa vem primeiro e
      // quem ainda não participa aparece avisado (para ver, vai precisar entrar no clube)
      const clube = clubeDoCampo(ta);
      if (clube) {
        const m = await sb.from("clube_membros").select("usuario").eq("clube", clube).in("usuario", lista.map((p) => p.id));
        if (seq !== marcaSeq || document.activeElement !== ta) return;
        if (!m.error) {
          const dentro = new Set((m.data || []).map((x) => x.usuario));
          lista = lista.map((p) => ({ ...p, foraClube: !dentro.has(p.id) })).sort((a, b) => a.foraClube - b.foraClube);
        }
      }
      marcaIni = t.ini; mostrarMarca(ta, lista);
    }, 180);
  });
  document.addEventListener("keydown", (e) => {
    if (!campoMarca || e.target !== campoMarca || !marcaOpcoes.length || painelMarca.hidden) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { marcaSel = (marcaSel + (e.key === "ArrowDown" ? 1 : marcaOpcoes.length - 1)) % marcaOpcoes.length; desenharMarca(); }
    else if (e.key === "Enter" || e.key === "Tab") escolherMarca(marcaOpcoes[marcaSel].usuario);
    else if (e.key === "Escape") fecharMarca();
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  document.addEventListener("focusout", (e) => { if (e.target === campoMarca) setTimeout(() => { if (campoMarca && document.activeElement !== campoMarca && !(painelMarca && painelMarca.matches(":hover, :active"))) fecharMarca(); }, 300); });
  // No celular o teclado e a barra do navegador mudam a altura da tela: só fecha se a largura mudar
  let larguraMarca = innerWidth;
  window.addEventListener("resize", () => { if (innerWidth !== larguraMarca) { larguraMarca = innerWidth; fecharMarca(); } });

  // Clube onde o texto vai aparecer: o escolhido na caixa de publicar ou o da publicação comentada
  function clubeDoCampo(ta) {
    if (ta.form && ta.form.clube) return ta.form.clube.value || null;
    const caixa = ta.closest("[data-coment]");
    const p = est.posts.get(caixa ? caixa.dataset.coment : q.get("p"));
    return p ? p.clube || null : null;
  }

  // "@usuario" em qualquer parte do texto vira link para o perfil
  // "#huskies" (ou "#Huskies", "#husky", "#goldenretrievers"...) vira link para o clube
  const chaveTag = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
  function clubeDaTag(tag) {
    const k = chaveTag(tag); if (k.length < 2) return null;
    const alts = [k, k + "s", k.replace(/y$/, "ies")];
    return Object.keys(nomesClubes).find((id) => [chaveTag(id), chaveTag(nomesClubes[id])].some((c) => alts.indexOf(c) >= 0)) || null;
  }
  const comClubes = (h) => h.replace(/(^|[\s(>,.!?])#([0-9A-Za-zÀ-ÿ_-]{2,40})/g, (m, antes, tag) => {
    const id = clubeDaTag(tag);
    return id ? `${antes}<a class="c-mencao c-tag-clube" href="${linkClube(id)}">#${tag}</a>` : m;
  });
  const comMencoes = (h) => comClubes(h.replace(/(^|[\s(>,.!?])@([a-z0-9_]{3,30})\b/g, (m, antes, u) => `${antes}<a class="c-mencao" href="${linkPerfil(u)}">@${u}</a>`));
  const expandidos = new Set();
  // Voltou para a página pelo botão do navegador: os textos abertos ficam curtos de novo
  window.addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    expandidos.clear();
    document.querySelectorAll('.ver-mais[data-acao="recolher"]').forEach((b) => { const p = est.posts.get(b.dataset.id); if (p) b.closest(".txt").outerHTML = textoPost(p); });
  });
  function textoPost(p, completo) {
    if (!p.texto) return "";
    const inteiro = `<p class="txt">${comMencoes(fmt(p.texto))}</p>`;
    if (completo) return inteiro;
    // Embaixo da foto ou do vídeo, só o comecinho; sem foto, um pouco mais. "ler mais" abre o resto ali mesmo
    const midia = (p.fotos || []).length || p.video_url;
    const limite = midia ? 125 : 280, linhas = midia ? 3 : 6;
    let corte = p.texto.split("\n").slice(0, linhas).join("\n");
    if (corte.length > limite) corte = corte.slice(0, limite).replace(/\s+\S*$/, "");
    corte = corte.trimEnd();
    const resto = p.texto.slice(corte.length);
    // Se falta só um pouquinho, mostra tudo de uma vez
    if (!resto.trim() || (resto.trim().length <= 30 && resto.trim().indexOf("\n") < 0 && corte.split("\n").length < linhas)) return inteiro;
    if (expandidos.has(p.id)) return `<p class="txt">${comMencoes(fmt(p.texto))} <button type="button" class="ver-mais" data-acao="recolher" data-id="${esc(p.id)}" aria-label="Mostrar só o começo do texto">ler menos</button></p>`;
    // Cortou no meio de um *negrito* ou _itálico_: fecha para não sobrar o sinal solto
    const aberto = corte.match(/(?:^|[\s(])([*_])(?=\S)[^*_\n]*$/);
    if (aberto && resto.split("\n")[0].indexOf(aberto[1]) >= 0) corte += aberto[1];
    return `<p class="txt">${comMencoes(fmt(corte))}… <button type="button" class="ver-mais" data-acao="expandir" data-id="${esc(p.id)}" aria-label="Ler o texto todo">ler mais</button></p>`;
  }
  function cartao(p, completo) {
    est.posts.set(p.id, p);
    const a = p.perfil || {};
    const curtido = est.curtidas.has(p.id), salvo = est.salvos.has(p.id);
    const ehMeu = est.eu && p.autor === est.eu.id;
    const pergunta = p.tipo === "pergunta", abano = p.especial === "adocao_abano", adotou = p.especial === "adocao_tutor";
    const autorHTML = abano
      ? `<a href="adocao.html" class="post-autor"><span class="av av-abano" aria-hidden="true"><img src="logo-pata.svg" alt="" width="30" height="30"></span><span><b>Abanô</b><small>Adoção concluída · <time datetime="${esc(p.criado_em)}">${tempo(p.criado_em)}</time></small></span></a>`
      : `<div class="post-autor"><a href="${linkPerfil(a.usuario)}" class="pa-av" tabindex="-1" aria-hidden="true">${avatar(a)}</a><span><a href="${linkPerfil(a.usuario)}" class="pa-nome" draggable="false"><b>${esc(a.nome || "Tutor")}</b></a><small><span class="pa-user">@${esc(a.usuario)}</span> · <time datetime="${esc(p.criado_em)}">${tempo(p.criado_em)}</time>${p.editado_em ? " · editado" : ""}</small>${musicaPost(p)}</span></div>`;
    return `<article class="post${pergunta ? " pergunta" : ""}${abano || adotou ? " post-adocao" : ""}" id="post-${esc(p.id)}" data-post="${esc(p.id)}" data-autor="${esc(p.autor)}">
      <header class="post-topo">
        ${autorHTML}
        ${p.id === est.fixado || est.feedFixados && est.feedFixados.has(p.id) ? `<span class="post-fixado" role="img" aria-label="Publicação fixada" title="Publicação fixada"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l-1 6 3 3v2h-4v6l-1 1-1-1v-6H7v-2l3-3z"/></svg></span>` : ""}
        ${p.clube_info ? `<a class="post-clube" href="${linkClube(p.clube_info.id)}">${esc(p.clube_info.nome)}</a>` : ""}
        <button type="button" class="post-mais" data-acao="opcoes" data-id="${esc(p.id)}" aria-label="${ehMeu ? "Opções da sua publicação" : "Mais opções: denunciar ou bloquear"}">${ICONE.mais}</button>
      </header>
      ${pergunta ? '<span class="selo-pergunta">Pergunta</span>' : ""}${abano || adotou ? `<span class="selo-adocao">${abano ? "Mais um pet adotado" : "Adotou pelo Abanô"}</span>` : ""}
      ${blocoFotos(p)}${blocoVideo(p)}
      ${textoPost(p, completo)}
      ${blocoLink(p)}${blocoEnquete(p)}
      ${abano ? '<a class="post-cta" href="adocao.html">Conheça os pets que ainda esperam por uma família</a>' : ""}
      ${pergunta ? '<p class="nota-vet">Dúvida de saúde? A comunidade ajuda com experiências, mas só um veterinário pode examinar e tratar o seu pet. Em emergências, procure atendimento na hora.</p>' : ""}
      <footer class="post-acoes">
        <button type="button" class="acao${curtido ? " ativa" : ""}" data-acao="curtir" data-id="${esc(p.id)}" aria-pressed="${curtido}">${ICONE.curtir}<span>${p.total_curtidas ? num(p.total_curtidas) : ""}</span><span class="sr">Curtir</span></button>
        <a class="acao" href="${linkPost(p.id)}#comentarios" data-abrir-coment="${esc(p.id)}">${ICONE.comentar}<span>${p.total_comentarios ? num(p.total_comentarios) : ""}</span><span class="sr">${pergunta ? "Responder" : "Comentar"}</span></a>
        <button type="button" class="acao${salvo ? " ativa" : ""}" data-acao="salvar" data-id="${esc(p.id)}" aria-pressed="${salvo}">${ICONE.salvar}<span class="sr">Salvar</span></button>
        <button type="button" class="acao" data-acao="compartilhar" data-id="${esc(p.id)}">${ICONE.compartilhar}<span class="sr">Compartilhar</span></button>
      </footer>
      ${completo ? "" : blocoComentarios(p)}
    </article>`;
  }
  // Comentários no próprio feed, como no Facebook: os 2 mais recentes já com Curtir,
  // Responder, Editar e Excluir; "Ver todos" abre o resto ali mesmo, sem trocar de tela
  function textoVerTodos(p) {
    const n = p.total_comentarios || 0, pergunta = p.tipo === "pergunta";
    return n === 1 ? (pergunta ? "Ver 1 resposta" : "Ver 1 comentário") : `Ver ${n > 2 ? "todos os " : "os "}${num(n)} ${pergunta ? "respostas" : "comentários"}`;
  }
  function blocoComentarios(p) {
    const n = p.total_comentarios || 0, pergunta = p.tipo === "pergunta";
    const previa = (est.previas.get(p.id) || []).filter((c) => !est.bloqueados.has(c.autor));
    const rp = est.respPrevias || new Map();
    let mostrados = previa.length;
    const itens = previa.map((c) => {
      const info = rp.get(c.id) || { total: 0, ultimas: [] };
      mostrados += info.ultimas.length;
      return conversa(c, new Map([[c.id, info.ultimas]]), p, info.total, info.total - info.ultimas.length);
    }).join("");
    const verTodos = n > mostrados ? `<button type="button" class="ver-coment" data-ver-coment="${esc(p.id)}">${textoVerTodos(p)}</button>` : "";
    const campo = foraDoClube(p)
      ? `<button type="button" class="coment-rapido coment-login" data-acao="comentar-login" data-id="${esc(p.id)}">${avatar(est.eu)}<span>Participe do clube para ${pergunta ? "responder" : "comentar"}…</span></button>`
      : est.eu && est.eu.aceitou
      ? `<form class="coment-rapido" data-post="${esc(p.id)}">${avatar(est.eu)}<label class="sr" for="cr-${esc(p.id)}">${pergunta ? "Sua resposta" : "Seu comentário"}</label><textarea id="cr-${esc(p.id)}" class="campo-linhas" rows="1" maxlength="2000" autocomplete="off" placeholder="${pergunta ? "Responda com a sua experiência…" : "Adicione um comentário…"}"></textarea>${botoesAnexo("ao comentário")}${botaoEmoji("cr-" + esc(p.id))}<button type="submit" disabled>Publicar</button>${previaAnexo("Foto ou GIF escolhido para o comentário")}</form>`
      : `<button type="button" class="coment-rapido coment-login" data-acao="comentar-login" data-id="${esc(p.id)}">${avatar(null)}<span>${pergunta ? "Entre para responder…" : "Entre para comentar…"}</span></button>`;
    return `<div class="post-coment" data-coment="${esc(p.id)}">${verTodos}<ol class="lista-comentarios lista-feed" data-lista-c="${esc(p.id)}">${itens}</ol>${campo}</div>`;
  }
  // Busca os comentários mais recentes dos posts que acabaram de aparecer no feed
  async function previasComentarios(posts) {
    const ids = posts.filter((p) => p.total_comentarios > 0).map((p) => p.id);
    if (!ids.length) return;
    const r = await sb.from("comentarios").select("*, perfil:perfis!comentarios_autor_fkey(id,usuario,nome,foto_url)")
      .in("post", ids).order("criado_em", { ascending: false }).limit(Math.min(200, ids.length * 6));
    if (r.error || !r.data) return;
    const por = new Map();
    r.data.filter((c) => !c.resposta_a).forEach((c) => { const l = por.get(c.post) || []; if (l.length < 2) { l.push(c); por.set(c.post, l); } });
    // As respostas aparecem logo abaixo do comentário, já no feed (as 2 últimas de cada conversa)
    const raizIds = [...por.values()].flat().map((c) => c.id);
    let resp = [];
    if (raizIds.length) {
      const rr = await sb.from("comentarios").select("*, perfil:perfis!comentarios_autor_fkey(id,usuario,nome,foto_url)").in("resposta_a", raizIds).order("criado_em", { ascending: false }).limit(300);
      if (!rr.error) resp = (rr.data || []).filter((c) => !est.bloqueados.has(c.autor));
    }
    const porRaiz = new Map();
    resp.forEach((c) => { const l = porRaiz.get(c.resposta_a) || []; l.push(c); porRaiz.set(c.resposta_a, l); });
    est.respPrevias = est.respPrevias || new Map();
    raizIds.forEach((id) => { const l = porRaiz.get(id) || []; est.respPrevias.set(id, { total: l.length, ultimas: l.slice(0, 2).reverse() }); });
    await lerMinhasCurtidasC([...por.values()].flat().concat(resp));
    por.forEach((l, id) => {
      est.previas.set(id, l.reverse());
      const p = est.posts.get(id);
      document.querySelectorAll(`[data-coment="${id}"]`).forEach((el) => { if (p) el.outerHTML = blocoComentarios(p); });
    });
  }
  function atualizarCartao(id) {
    const p = est.posts.get(id);
    document.querySelectorAll(`article[data-post="${id}"]`).forEach((el) => {
      const completo = el.closest(".ver-post") != null;
      const novo = document.createElement("div");
      novo.innerHTML = cartao(p, completo);
      const card = novo.firstElementChild;
      // Os comentários abertos (e o que a pessoa está digitando) continuam como estavam
      const velhos = el.querySelector(":scope > .post-coment"), novos = card.querySelector(":scope > .post-coment");
      if (velhos && novos) novos.replaceWith(velhos);
      el.replaceWith(card);
    });
  }

  // ---------- Lista paginada (rolagem infinita com botão de reserva) ----------
  async function buscar(fonte, cursor) {
    let r;
    if (fonte.tipo === "em-alta") {
      r = await sb.rpc("feed_para_voce", { p_offset: cursor || 0, p_limite: POR_PAGINA }).select(SEL);
      return { erro: r.error, posts: r.data || [], proximo: (cursor || 0) + POR_PAGINA };
    }
    if (fonte.tipo === "seguindo") {
      r = await sb.rpc("feed_seguindo", { p_antes: cursor || null, p_limite: POR_PAGINA }).select(SEL);
    } else if (fonte.tipo === "salvos") {
      let s = sb.from("salvos").select("criado_em, post:posts(" + SEL + ")").eq("usuario", est.eu.id).order("criado_em", { ascending: false }).limit(POR_PAGINA);
      if (cursor) s = s.lt("criado_em", cursor);
      r = await s;
      const linhas = r.data || [];
      return { erro: r.error, posts: linhas.map((x) => x.post).filter(Boolean), proximo: linhas.length ? linhas[linhas.length - 1].criado_em : null, fim: linhas.length < POR_PAGINA };
    } else {
      let s = sb.from("posts").select(SEL).order("criado_em", { ascending: false }).limit(POR_PAGINA);
      if (fonte.tipo === "perguntas") s = s.eq("tipo", "pergunta");
      if (fonte.clube) s = s.eq("clube", fonte.clube);
      if (fonte.soPerguntas) s = s.eq("tipo", "pergunta");
      if (fonte.autor) s = s.eq("autor", fonte.autor);
      if (cursor) s = s.lt("criado_em", cursor);
      r = await s;
    }
    const todos = r.data || [];
    const posts = fonte.excluir ? todos.filter((x) => x.id !== fonte.excluir) : todos;
    return { erro: r.error, posts: posts, proximo: todos.length ? todos[todos.length - 1].criado_em : null, fim: todos.length < POR_PAGINA };
  }
  function lista(container, fonte, vazio) {
    container.innerHTML = '<div class="posts" aria-live="polite"></div><p class="carregando">Carregando publicações…</p><button type="button" class="btn btn-sec mais-posts" hidden>Carregar mais</button>';
    const caixa = container.querySelector(".posts"), msg = container.querySelector(".carregando"), botao = container.querySelector(".mais-posts");
    let cursor = null, ocupado = false, acabou = false, total = 0;
    async function proxima() {
      if (ocupado || acabou) return;
      ocupado = true; botao.hidden = true; msg.hidden = false; msg.textContent = "Carregando publicações…";
      const r = await buscar(fonte, cursor);
      ocupado = false; msg.hidden = true;
      // As fixadas já estão no topo: não aparecem de novo no meio da lista
      const presos = fonte.fixados ? await fonte.fixados : null;
      if (presos && presos.size && !r.erro) {
        if (r.fim == null) r.fim = r.posts.length < POR_PAGINA;
        r.posts = r.posts.filter((p) => !presos.has(p.id));
      }
      if (r.erro) { msg.hidden = false; msg.textContent = "Não deu para carregar as publicações. Verifique sua internet e tente de novo."; botao.hidden = false; botao.textContent = "Tentar de novo"; return; }
      await carregarMeusEstados(r.posts);
      caixa.insertAdjacentHTML("beforeend", r.posts.map((p) => cartao(p)).join(""));
      previasComentarios(r.posts);
      total += r.posts.length;
      cursor = r.proximo;
      acabou = r.fim != null ? r.fim : r.posts.length < POR_PAGINA;
      if (!total && acabou && !(presos && presos.size)) { caixa.innerHTML = vazio; return; }
      if (acabou) { msg.hidden = false; msg.textContent = "Você chegou ao fim."; }
      else { botao.hidden = false; botao.textContent = "Carregar mais"; }
    }
    botao.addEventListener("click", proxima);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver((ent) => { if (ent[0].isIntersecting && !botao.hidden && !acabou) proxima(); }, { rootMargin: "600px" }).observe(botao);
    }
    proxima();
    return { inserirNoTopo: (p) => { if (caixa.querySelector(".vazio")) caixa.innerHTML = ""; caixa.insertAdjacentHTML("afterbegin", cartao(p)); } };
  }
  // Botão "Voltar": volta para a tela anterior da Comunidade; se a pessoa chegou
  // por um link de fora, leva para o lugar indicado (início da Comunidade ou clubes)
  const voltar = (destino) => `<a class="voltar" href="${destino || "comunidade/"}" data-voltar><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg><span>Voltar</span></a>`;
  // Nas mensagens, "Voltar" vai sempre para o feed (nunca de volta para a conversa que a pessoa acabou de fechar)
  const voltarFeed = '<a class="voltar" href="comunidade/"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg><span>Voltar</span></a>';
  document.addEventListener("click", (e) => {
    const v = e.target.closest("[data-voltar]");
    if (!v) return;
    let veioDaComunidade = false;
    try { veioDaComunidade = new URL(document.referrer).origin === location.origin && /\/comunidade\//.test(new URL(document.referrer).pathname); } catch (err) {}
    if (veioDaComunidade && history.length > 1) { e.preventDefault(); history.back(); }
  });
  const vazio = (titulo, texto, extra) => `<div class="vazio"><span class="vazio-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><ellipse cx="12" cy="15.5" rx="4.6" ry="3.8"/><ellipse cx="6.4" cy="10.4" rx="2" ry="2.5"/><ellipse cx="10" cy="6.8" rx="2" ry="2.6"/><ellipse cx="14" cy="6.8" rx="2" ry="2.6"/><ellipse cx="17.6" cy="10.4" rx="2" ry="2.5"/></svg></span><h3>${titulo}</h3><p>${texto}</p>${extra || ""}</div>`;

  // ---------- Caixa de publicar ----------
  const ICONE_TIPO = {
    texto: '<path d="m4 20 1-4.5L16.5 4a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L8.5 19z"/><path d="m14 6.5 3.5 3.5"/>',
    foto: '<rect x="3.5" y="4" width="17" height="16" rx="3"/><circle cx="9" cy="9.5" r="1.6"/><path d="m4.5 18 4.8-4.6 3 2.8 3.2-3.4 4.6 4.6"/>',
    video: '<circle cx="12" cy="12" r="9"/><path d="M10 8.3v7.4l6-3.7z"/>',
    pergunta: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.3 2.4c-.5.2-.8.6-.8 1.1V14M12 17h.01"/>',
    enquete: '<path d="M5 20v-7M12 20V5M19 20V9" stroke-width="4"/>'
  };
  function caixaPublicar(opcoes) {
    opcoes = opcoes || {};
    if (!est.eu || !est.eu.aceitou || !est.eu.estado) {
      return `<button type="button" class="compor-fake" data-acao="publicar">${avatar(null)}<span>Compartilhe uma foto, uma dúvida ou uma história do seu pet…</span></button>`;
    }
    // Administradores publicam em qualquer clube, mesmo sem participar
    const clubes = est.admin ? [...new Set([...est.clubes, ...Object.keys(nomesClubes)])] : [...est.clubes];
    return `<form class="compor" id="form-compor" novalidate>
      <div class="compor-linha"><a class="compor-eu" href="comunidade/?u=eu" aria-label="Meu perfil">${avatar(est.eu)}</a>
        <label class="sr" for="compor-texto">Sua publicação</label>
        <textarea id="compor-texto" name="texto" maxlength="5000" rows="2" placeholder="Compartilhe algo com a comunidade…"></textarea>
        <button type="button" class="compor-foto" aria-label="Adicionar foto"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONE_TIPO.foto}</svg></button>
      </div>
      <div class="compor-fmt">${barraFmt("compor-texto")}<small>Selecione um trecho para deixar em <b>negrito</b> ou <i>itálico</i></small></div>
      <div class="compor-extra" data-para="foto" hidden>
        <label class="btn btn-sec arquivo">Escolher fotos (até 4)<input type="file" id="compor-fotos" accept="image/jpeg,image/png,image/webp" multiple></label>
        <div class="previas" id="compor-previas"></div>
        <p class="compor-dica-foto" id="compor-dica-foto" hidden>Toque em <b>Editar</b> para cortar, girar, ajustar a luz ou colocar filtro.</p>
        <div class="compor-musica-linha"><button type="button" class="btn btn-sec btn-peq compor-musica" id="compor-musica"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18.5V6l11-2.5V16"/><circle cx="6.5" cy="18.5" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/></svg><span>Adicionar música</span></button></div>
      </div>
      <div class="compor-extra" data-para="video" hidden>
        <label class="rot" for="compor-video">Link do vídeo</label>
        <input id="compor-video" type="url" inputmode="url" placeholder="https://www.youtube.com/watch?v=… ou Instagram / TikTok" autocapitalize="none" spellcheck="false">
      </div>
      <div class="compor-extra" data-para="enquete" hidden>
        <div id="compor-opcoes">
          <input type="text" class="opcao-enq" maxlength="80" placeholder="Opção 1" aria-label="Opção 1">
          <input type="text" class="opcao-enq" maxlength="80" placeholder="Opção 2" aria-label="Opção 2">
        </div>
        <button type="button" class="link-botao" id="compor-mais-opcao">+ Adicionar opção</button>
      </div>
      <p class="compor-extra nota-vet" data-para="pergunta" hidden>Para sintomas, remédios e emergências, procure um veterinário. Aqui a comunidade troca experiências.</p>
      <div class="compor-rodape">
        <div class="tipos" role="radiogroup" aria-label="Tipo de publicação">
          ${[["texto", "Texto"], ["foto", "Foto"], ["video", "Vídeo"], ["pergunta", "Pergunta"], ["enquete", "Enquete"]].map(([v, t], i) => `<label class="chip-tipo"><input type="radio" name="tipo" value="${v}"${i === 0 ? " checked" : ""}><span><svg viewBox="0 0 24 24" aria-hidden="true">${ICONE_TIPO[v]}</svg>${t}</span></label>`).join("")}
        </div>
        <div class="compor-envio">
          <label class="sr" for="compor-clube">Publicar em</label>
          <select id="compor-clube" name="clube">
            <option value="">Feed geral</option>
            ${clubes.map((c) => `<option value="${esc(c)}"${opcoes.clube === c ? " selected" : ""}>${esc(nomeClube(c))}</option>`).join("")}
          </select>
          <button type="submit" class="btn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 3-9.5 18-2.6-7.9L3 9z"/><path d="m21 3-12.1 10.1"/></svg>Publicar</button>
        </div>
      </div>
      <p class="aviso-conta" id="compor-aviso" role="alert" hidden></p>
    </form>`;
  }
  const nomesClubes = {};
  const nomeClube = (id) => nomesClubes[id] || id;

  function ligarPublicar(aoPublicar) {
    const f = document.getElementById("form-compor");
    if (!f) return;
    const aviso = document.getElementById("compor-aviso");
    const texto = f.texto, fotosInput = document.getElementById("compor-fotos");
    let fotos = [], musica = null;   // fotos: { orig (arquivo escolhido), arq (como vai ser publicada), estado (edição) }
    const PLACE = { texto: "Compartilhe algo com a comunidade…", foto: "Escreva uma legenda (opcional)", video: "Conte sobre o vídeo (opcional)", pergunta: "Qual é a sua dúvida? Dê detalhes: idade, raça, há quanto tempo…", enquete: "Qual é a pergunta da enquete?" };
    const tipo = () => f.querySelector('input[name="tipo"]:checked').value;
    function trocarTipo() {
      const t = tipo();
      f.querySelectorAll(".compor-extra").forEach((el) => { el.hidden = el.dataset.para !== t; });
      texto.placeholder = PLACE[t];
    }
    f.addEventListener("change", (e) => { if (e.target.name === "tipo") trocarTipo(); });
    f.querySelector(".compor-foto").addEventListener("click", () => {
      f.querySelector('input[name="tipo"][value="foto"]').checked = true; trocarTipo(); fotosInput.click();
    });
    texto.addEventListener("input", () => { texto.style.height = "auto"; texto.style.height = Math.min(texto.scrollHeight, 360) + "px"; });
    fotosInput.addEventListener("change", () => {
      const novas = [...fotosInput.files].slice(0, Math.max(0, 4 - fotos.length));
      fotos = fotos.concat(novas.map((arq) => ({ orig: arq, arq, estado: null })));
      fotosInput.value = "";
      desenharPrevias();
      if (novas.length === 1) editarFotoN(fotos.length - 1);   // uma foto só: já abre o editor, como no Instagram
    });
    async function editarFotoN(i) {
      const ed = window.abanoBurburinho;
      if (!ed || !ed.editarFoto || !fotos[i]) return;
      const r = await ed.editarFoto(fotos[i].orig, fotos[i].estado);
      if (r && fotos[i]) { fotos[i].arq = r.arquivo; fotos[i].estado = r.estado; desenharPrevias(); }
    }
    const botaoMusica = document.getElementById("compor-musica");
    function mostrarMusica() {
      botaoMusica.classList.toggle("com-musica", !!musica);
      botaoMusica.querySelector("span").textContent = musica ? musica.titulo + (musica.artista ? " · " + musica.artista : "") : "Adicionar música";
      botaoMusica.setAttribute("aria-label", musica ? "Música: " + musica.titulo + ". Tocar para trocar ou tirar" : "Adicionar música");
    }
    botaoMusica.addEventListener("click", async () => {
      const ed = window.abanoBurburinho;
      if (!ed || !ed.escolherMusica) return;
      const m = await ed.escolherMusica(musica);
      if (m !== undefined) { musica = m; mostrarMusica(); }
    });
    function desenharPrevias() {
      const box = document.getElementById("compor-previas");
      box.innerHTML = "";
      box.querySelectorAll("img").forEach((im) => URL.revokeObjectURL(im.src));
      box.innerHTML = "";
      fotos.forEach((it, i) => {
        const d = document.createElement("div"); d.className = "previa";
        const img = new Image(); img.alt = ""; img.src = URL.createObjectURL(it.arq);
        const x = document.createElement("button"); x.type = "button"; x.textContent = "×"; x.setAttribute("aria-label", "Tirar foto " + (i + 1));
        x.addEventListener("click", () => { fotos.splice(i, 1); desenharPrevias(); });
        const ed = document.createElement("button"); ed.type = "button"; ed.className = "previa-editar"; ed.setAttribute("aria-label", "Editar foto " + (i + 1));
        ed.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>Editar';
        ed.addEventListener("click", () => editarFotoN(i));
        d.appendChild(img); d.appendChild(x); d.appendChild(ed); box.appendChild(d);
      });
      const dica = document.getElementById("compor-dica-foto"); if (dica) dica.hidden = !fotos.length;
    }
    document.getElementById("compor-mais-opcao").addEventListener("click", function () {
      const box = document.getElementById("compor-opcoes");
      const n = box.querySelectorAll("input").length;
      if (n >= 4) return;
      const i = document.createElement("input");
      i.type = "text"; i.className = "opcao-enq"; i.maxLength = 80; i.placeholder = "Opção " + (n + 1); i.setAttribute("aria-label", "Opção " + (n + 1));
      box.appendChild(i); i.focus();
      if (n + 1 >= 4) this.hidden = true;
    });
    const avisar = (m) => { aviso.textContent = m; aviso.hidden = !m; };

    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      avisar("");
      const t = tipo();
      const dados = { autor: est.eu.id, tipo: t, texto: texto.value.trim() || null, clube: f.clube.value || null };
      if (["texto", "pergunta", "enquete"].includes(t) && !dados.texto) { avisar("Escreva alguma coisa antes de publicar."); texto.focus(); return; }
      if (t === "pergunta" && dados.texto.length < 10) { avisar("Conte um pouco mais na pergunta (pelo menos 10 letras)."); texto.focus(); return; }
      if (dados.texto && pareceVenda(dados.texto)) { avisar("Venda de animais não é permitida na Comunidade Abanô. Para adoção responsável, use a área de adoção."); return; }
      if (t === "foto" && !fotos.length) { avisar("Escolha pelo menos uma foto."); return; }
      if (t === "video") {
        const v = document.getElementById("compor-video").value.trim();
        if (!/^https:\/\/([a-z0-9-]+\.)?(youtube\.com|youtu\.be|instagram\.com|tiktok\.com)\//i.test(v)) { avisar("Cole um link do YouTube, Instagram ou TikTok, começando com https://"); document.getElementById("compor-video").focus(); return; }
        dados.video_url = v;
      }
      if (t === "enquete") {
        const ops = [...f.querySelectorAll(".opcao-enq")].map((i) => i.value.trim()).filter(Boolean);
        if (ops.length < 2) { avisar("A enquete precisa de pelo menos 2 opções."); return; }
        dados.opcoes = ops;
      }
      const botao = f.querySelector("button[type=submit]");
      botao.disabled = true; botao.textContent = "Publicando…";
      const enviadas = [];
      try {
        if (t === "foto") {
          for (const it of fotos) enviadas.push(await C.enviarFoto(est.eu.id, "post", it.arq));
          dados.fotos = enviadas;
          if (musica) Object.assign(dados, { musica_titulo: musica.titulo, musica_artista: musica.artista, musica_capa: musica.capa, musica_previa: musica.previa, musica_link: musica.link });
        }
        let r = await sb.from("posts").insert(dados).select(SEL).single();
        if (r.error && /jwt|PGRST30[13]/i.test((r.error.code || "") + " " + (r.error.message || ""))) {
          await sb.auth.refreshSession();
          r = await sb.from("posts").insert(dados).select(SEL).single();
        }
        if (r.error) { console.error("Abanô: erro ao publicar", r.error); throw r.error; }
        f.reset(); fotos = []; musica = null; mostrarMusica(); desenharPrevias(); trocarTipo(); texto.style.height = "";
        toast("Publicado!");
        if (window.abanoApp) window.abanoApp.convidarAvisos();
        if (aoPublicar) aoPublicar(r.data);
      } catch (err) {
        enviadas.forEach((u) => C.apagarFoto(u));
        avisar(err && err.code ? erroMsg(err) : (err && err.message) || "Não deu para publicar agora.");
      } finally {
        botao.disabled = false; botao.textContent = "Publicar";
      }
    });
    if (q.get("niver")) prepararPostAniversario(q.get("niver"));

    // Vindo da Caderneta (?niver=PET): o post de aniversário já fica escrito, com a foto do pet
    async function prepararPostAniversario(petId) {
      const url = new URL(location.href); url.searchParams.delete("niver"); history.replaceState(null, "", url);
      const [rp, rf] = await Promise.all([
        sb.from("pets").select("id,nome,sexo,foto_url").eq("id", petId).eq("dono", est.eu.id).maybeSingle(),
        sb.from("pet_ficha").select("nascimento").eq("pet", petId).maybeSingle()
      ]);
      const pet = rp.data; if (!pet) return;
      const nasc = rf.data && rf.data.nascimento;
      let anos = 0;
      if (nasc) {
        const n = new Date(nasc + "T12:00:00"), h = new Date();
        anos = h.getFullYear() - n.getFullYear() - ((h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate() - (n.getMonth() === 1 && n.getDate() === 29 ? 1 : 0))) ? 1 : 0);
      }
      const ela = pet.sexo === "femea", idade = anos >= 1 ? ` ${ela ? "Ela" : "Ele"} está fazendo ${anos} ${anos === 1 ? "aninho" : "anos"}!` : "";
      texto.value = `Hoje é aniversário de ${pet.nome}! 🎂🐾${idade}\n\nDeixa um parabéns pra ${ela ? "ela" : "ele"} aqui nos comentários 🥳`;
      texto.dispatchEvent(new Event("input"));
      if (pet.foto_url && String(pet.foto_url).indexOf(PASTA_FOTOS) === 0) {
        try {
          const b = await (await fetch(pet.foto_url)).blob();
          if (/^image\/(jpeg|png|webp)$/.test(b.type)) {
            fotos = [new File([b], "aniversario." + b.type.split("/")[1], { type: b.type })];
            f.querySelector('input[name="tipo"][value="foto"]').checked = true; trocarTipo(); desenharPrevias();
          }
        } catch (e) { /* sem a foto, fica só o texto */ }
      }
      f.scrollIntoView({ block: "center" }); texto.focus();
      toast("O post de aniversário está pronto. Confira e toque em Publicar.");
    }
  }

  // ---------- Ações ----------
  const acoes = {
    async curtir(id) {
      const p = est.posts.get(id); if (!p) return;
      const tinha = est.curtidas.has(id);
      if (tinha) { est.curtidas.delete(id); p.total_curtidas = Math.max(0, p.total_curtidas - 1); }
      else { est.curtidas.add(id); p.total_curtidas++; }
      atualizarCartao(id);
      const r = tinha
        ? await sb.from("curtidas").delete().eq("post", id).eq("usuario", est.eu.id)
        : await sb.from("curtidas").insert({ post: id, usuario: est.eu.id });
      if (r.error && r.error.code !== "23505") {
        if (tinha) { est.curtidas.add(id); p.total_curtidas++; } else { est.curtidas.delete(id); p.total_curtidas--; }
        atualizarCartao(id); toast(erroMsg(r.error));
      }
    },
    async salvar(id) {
      const tinha = est.salvos.has(id);
      if (tinha) est.salvos.delete(id); else est.salvos.add(id);
      atualizarCartao(id);
      const r = tinha
        ? await sb.from("salvos").delete().eq("post", id).eq("usuario", est.eu.id)
        : await sb.from("salvos").insert({ post: id, usuario: est.eu.id });
      if (r.error && r.error.code !== "23505") { if (tinha) est.salvos.add(id); else est.salvos.delete(id); atualizarCartao(id); toast(erroMsg(r.error)); return; }
      toast(tinha ? "Removido dos salvos." : "Salvo! Veja em Salvos, no menu.");
    },
    async votar(id, opcao) {
      const p = est.posts.get(id); if (!p || est.votos.has(id)) return;
      const r = await sb.from("enquete_votos").insert({ post: id, usuario: est.eu.id, opcao: Number(opcao) });
      if (r.error && r.error.code !== "23505") { toast(erroMsg(r.error)); return; }
      est.votos.set(id, Number(opcao));
      const f = await sb.from("posts").select("votos,total_votos").eq("id", id).single();
      if (f.data) { p.votos = f.data.votos; p.total_votos = f.data.total_votos; }
      atualizarCartao(id);
    },
    compartilhar(id) {
      abrirOpcoes([
        ["Compartilhar no Story", () => story.abrir(id)],
        ["Enviar o link (WhatsApp e outros)", () => enviarLink(id)],
        ["Copiar link", () => copiarLink(id)]
      ]);
    },
    expandir(id, _o, b) {
      const p = est.posts.get(id), t = b.closest(".txt"); if (!p || !t) return;
      expandidos.add(id);
      t.outerHTML = textoPost(p);
    },
    recolher(id, _o, b) {
      const p = est.posts.get(id), t = b.closest(".txt"); if (!p || !t) return;
      const art = t.closest("article");
      expandidos.delete(id);
      t.outerHTML = textoPost(p);
      // Texto comprido: ao encurtar, a publicação continua na tela
      const txt = art && art.querySelector(":scope > .txt");
      if (txt && txt.getBoundingClientRect().top < 90) (p.fotos && p.fotos.length || p.video_url ? txt : art).scrollIntoView({ block: "center" });
    },
    editar(id) {
      const p = est.posts.get(id); if (!p) return;
      document.querySelectorAll(`article[data-post="${id}"]`).forEach((art, i) => {
        if (art.querySelector(".form-editar")) return;
        const tid = "editar-" + id + "-" + i;
        const html = `<form class="form-editar" data-editar-post="${esc(id)}" novalidate><label class="sr" for="${tid}">Editar o texto da publicação</label>
          <textarea id="${tid}" maxlength="5000" rows="3">${esc(p.texto || "")}</textarea>
          <div class="editar-rodape">${barraFmt(tid)}<span class="editar-botoes"><button type="button" class="btn btn-sec" data-cancelar-edicao="${esc(id)}">Cancelar</button><button type="submit" class="btn">Salvar</button></span></div>
          <p class="aviso-conta" role="alert" hidden></p></form>`;
        const txt = art.querySelector(":scope > .txt");
        if (txt) { txt.hidden = true; txt.insertAdjacentHTML("afterend", html); }
        else art.querySelector(".post-topo").insertAdjacentHTML("afterend", html);
        if (i === 0) {
          const ta = art.querySelector(".form-editar textarea");
          ta.style.height = Math.min(ta.scrollHeight + 4, 360) + "px";
          ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
        }
      });
    },
    async apagar(id) {
      const p = est.posts.get(id); if (!p) return;
      if (!confirm("Apagar esta publicação? Isso não pode ser desfeito.")) return;
      const r = await sb.from("posts").delete().eq("id", id);
      if (r.error) { toast(erroMsg(r.error)); return; }
      (p.fotos || []).forEach((u) => C.apagarFoto(u));
      document.querySelectorAll(`[data-post="${id}"]`).forEach((el) => el.remove());
      toast("Publicação apagada.");
      if (q.get("p") === id) location.href = "comunidade/";
    },
    async participar(clube) {
      const dentro = est.clubes.has(clube);
      const r = dentro
        ? await sb.from("clube_membros").delete().eq("clube", clube).eq("usuario", est.eu.id)
        : await sb.from("clube_membros").insert({ clube: clube, usuario: est.eu.id });
      if (r.error && r.error.code !== "23505") { toast(erroMsg(r.error)); return; }
      if (dentro) est.clubes.delete(clube); else est.clubes.add(clube);
      toast(dentro ? "Você saiu do clube." : "Bem-vindo(a) ao clube!");
      const cont = await sb.from("clubes").select("total_membros").eq("id", clube).single();
      document.querySelectorAll(`[data-clube="${clube}"]`).forEach((el) => {
        const b = el.querySelector('[data-acao="participar"]');
        if (b) { b.textContent = est.clubes.has(clube) ? "Participando" : "Participar"; b.classList.toggle("btn-sec", est.clubes.has(clube)); b.setAttribute("aria-pressed", est.clubes.has(clube)); }
        const m = el.querySelector(".membros");
        if (m && cont.data) m.textContent = textoMembros(cont.data.total_membros);
      });
      if (q.get("c") === clube || (q.get("p") && q.get("marcado") && !dentro)) rota();
    },
    async membros(clube) {
      const j = janelaSimples("Membros de " + (nomesClubes[clube] || "clube"));
      const [r, fr] = await Promise.all([
        sb.from("clube_membros").select("criado_em, perfil:perfis!clube_membros_usuario_fkey(id,usuario,nome,foto_url,cidade,estado)")
          .eq("clube", clube).order("criado_em", { ascending: false }).limit(300),
        sb.from("clube_fundadores").select("usuario,numero").eq("clube", clube)
      ]);
      if (!j.aberta()) return;
      if (r.error) { j.corpo.innerHTML = vazio("Não deu para carregar", erroMsg(r.error)); return; }
      const lista = (r.data || []).filter((m) => m.perfil && !est.bloqueados.has(m.perfil.id));
      if (!lista.length) { j.corpo.innerHTML = vazio("Ainda sem membros", "Seja o primeiro a participar deste clube."); return; }
      // Selo de fundador (os 100 primeiros); sem a tabela, a lista segue sem selo
      const fundador = new Map((!fr.error && fr.data ? fr.data : []).map((x) => [x.usuario, x.numero]));
      const item = (m, comLocal) => {
        const u = m.perfil, local = [u.cidade, u.estado].filter(Boolean).join(" / ");
        const ehEu = est.eu && est.eu.id === u.id, sigo = est.seguindo.has(u.id), n = fundador.get(u.id);
        return `<li><a class="pessoa" href="${linkPerfil(u.usuario)}">${avatar(u)}<span><b>${esc(u.nome)}</b><small>@${esc(u.usuario)}${comLocal && local ? " · " + esc(local) : ""}</small>${n ? `<em class="selo-fundador-mini">${ICONE.estrela}Fundador nº ${n}</em>` : ""}</span></a>${ehEu ? '<span class="pessoa-eu">Você</span>' : `<button type="button" class="btn btn-peq${sigo ? " btn-sec" : ""}" data-acao="seguir" data-id="${esc(u.id)}" aria-pressed="${sigo}">${sigo ? "Seguindo" : "Seguir"}</button>`}</li>`;
      };
      // Agrupa por cidade: a sua primeiro, depois as que têm mais membros
      const chave = (u) => u.cidade && u.cidade.trim() ? (u.cidade.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[̀-ͯ]/g, "") + "|" + (u.estado || "")) : (u.estado ? "|" + u.estado : "");
      const minha = est.eu && est.eu.cidade ? chave(est.eu) : null;
      const grupos = new Map();
      lista.forEach((m) => {
        const k = chave(m.perfil);
        if (!grupos.has(k)) grupos.set(k, { nome: !k ? "Sem cidade informada" : k.charAt(0) === "|" ? m.perfil.estado + " (cidade não informada)" : [m.perfil.cidade.trim(), m.perfil.estado].filter(Boolean).join(" / "), itens: [] });
        grupos.get(k).itens.push(m);
      });
      // Estados com mais membros primeiro; dentro do estado, cidades com mais membros e por último "cidade não informada"
      const uf = (k) => k.split("|")[1] || "", porUF = new Map();
      grupos.forEach((g, k) => { if (k) porUF.set(uf(k), (porUF.get(uf(k)) || 0) + g.itens.length); });
      const ufMinha = minha ? uf(minha) : null;
      const ordem = [...grupos.entries()].sort(([ka, a], [kb, b]) =>
        (!ka) - (!kb) || (kb === minha) - (ka === minha) || (uf(kb) === ufMinha) - (uf(ka) === ufMinha) ||
        (porUF.get(uf(kb)) || 0) - (porUF.get(uf(ka)) || 0) || uf(ka).localeCompare(uf(kb)) ||
        (ka.charAt(0) === "|") - (kb.charAt(0) === "|") || b.itens.length - a.itens.length || a.nome.localeCompare(b.nome, "pt-BR"));
      const nCidades = ordem.filter(([k]) => k && k.charAt(0) !== "|").length;
      const porCidade = ordem.map(([k, g]) => `<h3 class="membros-cidade">${esc(g.nome)}${k && k === minha ? " <span>sua cidade</span>" : ""}<small>${g.itens.length === 1 ? "1 membro" : g.itens.length + " membros"}</small></h3><ul class="lista-pessoas">${g.itens.map((m) => item(m, false)).join("")}</ul>`).join("");
      const recentes = `<ul class="lista-pessoas">${lista.map((m) => item(m, true)).join("")}</ul>`;
      const fundadores = lista.filter((m) => fundador.has(m.perfil.id)).sort((a, b) => fundador.get(a.perfil.id) - fundador.get(b.perfil.id));
      const abas = [["cidade", "Por cidade"], ["recentes", "Mais recentes"]].concat(fundadores.length ? [["fundadores", "Fundadores"]] : []);
      j.corpo.innerHTML = `<p class="membros-resumo">${lista.length === 1 ? "1 membro" : lista.length + " membros"}${nCidades ? ` em ${nCidades === 1 ? "1 cidade" : nCidades + " cidades"}` : ""}</p>
        <div class="membros-abas" role="tablist">${abas.map(([v, t], i) => `<button type="button" role="tab" data-ver="${v}" aria-selected="${i === 0}">${t}</button>`).join("")}</div>
        <div id="membros-lista">${porCidade}</div>`;
      const conteudo = { cidade: porCidade, recentes: recentes, fundadores: `<p class="membros-nota">Os 100 primeiros membros do clube ganham o selo de fundador, que aparece enquanto participam do clube.</p><ul class="lista-pessoas">${fundadores.map((m) => item(m, true)).join("")}</ul>` };
      j.corpo.querySelector(".membros-abas").addEventListener("click", (e) => {
        const b = e.target.closest("[data-ver]"); if (!b) return;
        j.corpo.querySelectorAll(".membros-abas [data-ver]").forEach((x) => x.setAttribute("aria-selected", x === b));
        j.corpo.querySelector("#membros-lista").innerHTML = conteudo[b.dataset.ver];
      });
    },
    async convidar(clube) {
      const nome = nomesClubes[clube] || "o clube";
      const url = "https://abano.com.br/comunidade/?c=" + encodeURIComponent(clube);
      const texto = `Vem participar do clube ${nome} na Comunidade Abanô! Lá a gente troca fotos, dicas e experiências com outros tutores 🐾 ${url}`;
      const j = janelaSimples("Convidar para " + nome);
      const dentro = est.clubes.has(clube);
      j.corpo.innerHTML = `<div class="convite-links">
          <a class="btn convite-zap" href="https://wa.me/?text=${encodeURIComponent(texto)}" target="_blank" rel="noopener">${ICONE.zap}<span>WhatsApp</span></a>
          <button type="button" class="btn btn-sec" id="convite-copiar">${ICONE.link}<span>Copiar link</span></button>
          ${navigator.share ? `<button type="button" class="btn btn-sec" id="convite-partilhar">${ICONE.compartilhar}<span>Outros apps</span></button>` : ""}
        </div>
        <h3 class="convite-sub">Convide tutores da Comunidade</h3>
        <div id="convite-pessoas">${dentro ? '<p class="carregando">Carregando…</p>' : `<p class="convite-nota">Participe do clube para convidar quem você segue. O convite chega no sininho da pessoa.</p>`}</div>`;
      j.corpo.querySelector("#convite-copiar").addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(url); toast("Link do clube copiado!"); } catch (e) { prompt("Copie o link:", url); }
      });
      const ps = j.corpo.querySelector("#convite-partilhar");
      if (ps) ps.addEventListener("click", async () => { try { await navigator.share({ title: "Clube " + nome + " no Abanô", text: texto, url: url }); } catch (e) {} });
      if (!dentro) return;
      const [seg, segMe, ja] = await Promise.all([
        sb.from("seguidores").select("perfil:perfis!seguidores_seguido_fkey(id,usuario,nome,foto_url)").eq("seguidor", est.eu.id).limit(300),
        sb.from("seguidores").select("perfil:perfis!seguidores_seguidor_fkey(id,usuario,nome,foto_url)").eq("seguido", est.eu.id).limit(300),
        sb.rpc("meus_convites_clube", { p_clube: clube })
      ]);
      if (!j.aberta()) return;
      const mapa = new Map();
      [...(seg.data || []), ...(segMe.data || [])].forEach((x) => { if (x.perfil && !est.bloqueados.has(x.perfil.id)) mapa.set(x.perfil.id, x.perfil); });
      const ids = [...mapa.keys()];
      const membros = ids.length ? await sb.from("clube_membros").select("usuario").eq("clube", clube).in("usuario", ids) : { data: [] };
      const jaMembro = new Set((membros.data || []).map((x) => x.usuario));
      const convidados = new Set((ja.data || []).map((x) => typeof x === "string" ? x : x.meus_convites_clube || x));
      const lista = [...mapa.values()].filter((u) => !jaMembro.has(u.id)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      const box = j.corpo.querySelector("#convite-pessoas");
      box.innerHTML = lista.length ? `<ul class="lista-pessoas">${lista.map((u) => `<li><a class="pessoa" href="${linkPerfil(u.usuario)}">${avatar(u)}<span><b>${esc(u.nome)}</b><small>@${esc(u.usuario)}</small></span></a>${convidados.has(u.id) ? '<span class="pessoa-eu">Convidado</span>' : `<button type="button" class="btn btn-peq" data-convidar-id="${esc(u.id)}">Convidar</button>`}</li>`).join("")}</ul>`
        : '<p class="convite-nota">Quem você segue (e quem segue você) já está no clube, ou você ainda não segue ninguém. Use o link acima para chamar amigos de fora da Comunidade.</p>';
      box.addEventListener("click", async (e) => {
        const b = e.target.closest("[data-convidar-id]"); if (!b) return;
        b.disabled = true;
        const r = await sb.rpc("convidar_para_clube", { p_clube: clube, p_para: b.dataset.convidarId });
        if (r.error) {
          b.disabled = false;
          toast(/convidar_para_clube/.test(r.error.message || "") ? "Os convites ainda estão sendo ativados no Abanô." : erroMsg(r.error));
          if (!/já convidou|já participa/i.test(r.error.message || "")) return;
        }
        b.outerHTML = '<span class="pessoa-eu">Convidado</span>';
        if (!r.error) toast("Convite enviado!");
      });
    },
    async mensagem(perfilId, _o, b) {
      const usuario = (b && b.dataset.usuario) || "";
      if (b) b.disabled = true;
      const r = await sb.rpc("abrir_conversa", { p_com: perfilId });
      if (b) b.disabled = false;
      if (r.error) {
        if (/abrir_conversa/.test(r.error.message || "")) { toast("As mensagens ainda estão sendo ativadas no Abanô."); return; }
        if (/Siga este perfil/i.test(r.error.message || "")) { avisoSeguir(perfilId, usuario); return; }
        toast(erroMsg(r.error)); return;
      }
      location.href = "comunidade/?v=mensagens&conversa=" + encodeURIComponent(r.data);
    },
    async seguir(perfilId) {
      const sigo = est.seguindo.has(perfilId);
      const r = sigo
        ? await sb.from("seguidores").delete().eq("seguidor", est.eu.id).eq("seguido", perfilId)
        : await sb.from("seguidores").insert({ seguidor: est.eu.id, seguido: perfilId });
      if (r.error && r.error.code !== "23505") { toast(erroMsg(r.error)); return; }
      if (sigo) est.seguindo.delete(perfilId); else est.seguindo.add(perfilId);
      document.querySelectorAll(`[data-acao="seguir"][data-id="${perfilId}"]`).forEach((b) => { b.textContent = sigo ? "Seguir" : "Seguindo"; b.classList.toggle("btn-sec", !sigo); b.setAttribute("aria-pressed", !sigo); });
      const n = document.getElementById("num-seguidores");
      if (n) n.textContent = Math.max(0, Number(n.textContent.replace(/\D/g, "")) + (sigo ? -1 : 1)).toLocaleString("pt-BR");
    }
  };
  // ---------- Menu ⋯, denúncias e bloqueios ----------
  function abrirOpcoes(itens) {
    const d = document.getElementById("dialogo-opcoes"), corpo = document.getElementById("opcoes-corpo");
    corpo.innerHTML = "";
    itens.forEach(([texto, fn, perigo]) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "menu-item" + (perigo ? " perigo" : ""); b.textContent = texto;
      b.addEventListener("click", () => { d.close(); fn(); });
      corpo.appendChild(b);
    });
    d.showModal();
  }
  async function fixar(p, fixar) {
    const r = await sb.rpc("fixar_no_clube", { p_clube: p.clube, p_post: fixar ? p.id : null });
    if (r.error) { toast(/fixar_no_clube/.test(r.error.message || "") ? "Falta ativar a publicação fixada no banco de dados." : erroMsg(r.error)); return; }
    est.fixados.set(p.clube, fixar ? p.id : null);
    toast(fixar ? "Publicação fixada no topo do clube." : "Publicação desafixada.");
    if (q.get("c") === p.clube) telaClube(p.clube);
  }
  // Publicações fixadas no topo do feed pela administração (a fixada por último vem primeiro)
  async function buscarFixados() {
    const r = await sb.from("posts_fixados").select("fixado_em, post:posts(" + SEL + ")").order("fixado_em", { ascending: false });
    const posts = (r.data || []).map((x) => x.post).filter((p) => p && !p.removido);
    est.feedFixados = new Set(posts.map((p) => p.id));
    return posts;
  }
  async function mostrarFixados(caixa) {
    try {
      const posts = await buscarFixados();
      if (!posts.length) return est.feedFixados;
      await carregarMeusEstados(posts);
      caixa.innerHTML = `<div class="posts">${posts.map((p) => cartao(p)).join("")}</div>`;
      previasComentarios(posts);
      return est.feedFixados;
    } catch (e) { est.feedFixados = null; caixa.innerHTML = ""; return null; }
  }
  async function fixarNoFeed(p, fixar) {
    const r = await sb.rpc("fixar_no_feed", { p_post: p.id, p_fixar: fixar });
    if (r.error) { toast(/function public\.fixar_no_feed/.test(r.error.message || "") ? "Falta ativar as publicações fixadas no banco de dados." : erroMsg(r.error)); return; }
    est.feedFixados = null;
    toast(fixar ? "Publicação fixada no topo do feed." : "Publicação desafixada.");
    if (document.getElementById("feed-fixados")) { telaFeed(); window.scrollTo({ top: 0, behavior: "smooth" }); }
  }
  function urlPost(id) { return "https://abano.com.br/" + linkPost(id); }
  async function enviarLink(id) {
    const p = est.posts.get(id);
    const titulo = p && p.texto ? p.texto.slice(0, 80) : "Publicação na Comunidade Abanô";
    if (navigator.share) { try { await navigator.share({ title: titulo, url: urlPost(id) }); } catch (e) {} return; }
    copiarLink(id);
  }
  async function copiarLink(id) {
    const url = urlPost(id);
    try { await navigator.clipboard.writeText(url); toast("Link copiado!"); } catch (e) { prompt("Copie o link:", url); }
  }

  // ---------- Arte para o Story (1080 x 1920) ----------
  const story = (() => {
    const W = 1080, H = 1920, TINTA = "#2B1622", SUAVE = "#6B5462", MAG = "#D10F5E";
    const F = (peso, tam) => `${peso} ${tam}px Nunito, "Segoe UI", Roboto, Arial, sans-serif`;
    let dlg, atual = null;
    function carregar(src) {
      return new Promise((ok) => {
        if (!src) return ok(null);
        const i = new Image();
        i.crossOrigin = "anonymous";
        i.onload = () => ok(i); i.onerror = () => ok(null);
        i.src = src;
      });
    }
    function caminho(c, x, y, w, h, r) {
      c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
    }
    function cobrir(c, img, x, y, w, h, r) {
      c.save(); caminho(c, x, y, w, h, r); c.clip();
      const k = Math.max(w / img.naturalWidth, h / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k;
      c.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
      c.restore();
    }
    function linhas(c, texto, larg, max) {
      const out = [];
      String(texto || "").replace(/\r/g, "").split("\n").forEach((par) => {
        let l = "";
        par.split(/\s+/).filter(Boolean).forEach((pal) => {
          const t = l ? l + " " + pal : pal;
          if (c.measureText(t).width <= larg || !l) l = t; else { out.push(l); l = pal; }
        });
        if (l) out.push(l);
      });
      if (out.length > max) {
        const cort = out.slice(0, max);
        let u = cort[max - 1];
        while (u && c.measureText(u + "…").width > larg) u = u.slice(0, -1);
        cort[max - 1] = u.replace(/\s+\S*$/, "") + "…";
        return cort;
      }
      return out;
    }
    function limpar(t) { return String(t || "").replace(/(^|\s)[*_](\S[^*_\n]*\S|\S)[*_](?=\s|$|[.,!?;:])/g, "$1$2").trim(); }
    async function gerar(p) {
      await Promise.all([document.fonts.load(F(900, 40)), document.fonts.load(F(700, 40))]).catch(() => {});
      const perfil = p.perfil || {};
      const fotos = (p.fotos || []).filter((f) => String(f).indexOf(PASTA_FOTOS) === 0);
      const yt = p.video_url ? idYoutube(p.video_url) : null;
      const [logo, avatar, midia] = await Promise.all([
        carregar("icone-192.png"),
        carregar(perfil.foto_url && String(perfil.foto_url).indexOf(PASTA_FOTOS) === 0 ? perfil.foto_url : null),
        carregar(fotos[0] || (yt ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : null))
      ]);
      const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
      const c = cv.getContext("2d");
      // Fundo
      const g = c.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#D10F5E"); g.addColorStop(.55, "#F0457F"); g.addColorStop(1, "#FF8A1E");
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.fillStyle = "rgba(255,255,255,.08)";
      [[930, 200, 260], [120, 1700, 300], [980, 1500, 140]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); });
      // Marca
      c.fillStyle = "#fff"; c.beginPath(); c.arc(130, 150, 54, 0, Math.PI * 2); c.fill();
      if (logo) { c.save(); caminho(c, 80, 100, 100, 100, 26); c.clip(); c.drawImage(logo, 80, 100, 100, 100); c.restore(); }
      c.textBaseline = "middle"; c.fillStyle = "#fff";
      c.font = F(900, 66); c.fillText("abanô", 202, 142);
      c.font = F(700, 30); c.globalAlpha = .9; c.fillText("Comunidade de tutores", 204, 196); c.globalAlpha = 1;
      // Cartão: mede antes de desenhar
      const X = 80, CW = 920, PAD = 44, IW = CW - PAD * 2;
      const temMidia = !!midia, enquete = p.tipo === "enquete" && Array.isArray(p.opcoes);
      const tamTxt = temMidia || enquete ? 38 : 52, altLinha = Math.round(tamTxt * 1.32);
      c.font = F(700, tamTxt);
      const txt = linhas(c, limpar(p.texto), IW, temMidia ? 4 : enquete ? 3 : 11);
      const alturaMidia = temMidia ? (yt && !fotos.length ? Math.round(IW * 9 / 16) : IW) : 0;
      const ops = enquete ? p.opcoes.slice(0, 4) : [];
      let h = PAD + 104 + 32;
      if (temMidia) h += alturaMidia + 32;
      if (txt.length) h += txt.length * altLinha + 12;
      if (ops.length) h += ops.length * 96 + 8;
      h += PAD - 12;
      const topo = 290, fundo = 1560, Y = Math.max(topo, Math.round(topo + (fundo - topo - h) / 2));
      c.save(); c.shadowColor = "rgba(60,0,30,.35)"; c.shadowBlur = 60; c.shadowOffsetY = 24;
      c.fillStyle = "#fff"; caminho(c, X, Y, CW, h, 48); c.fill(); c.restore();
      // Autor
      let y = Y + PAD;
      if (avatar) { c.save(); c.beginPath(); c.arc(X + PAD + 52, y + 52, 52, 0, Math.PI * 2); c.clip(); cobrir(c, avatar, X + PAD, y, 104, 104, 0); c.restore(); }
      else {
        c.fillStyle = MAG; c.beginPath(); c.arc(X + PAD + 52, y + 52, 52, 0, Math.PI * 2); c.fill();
        c.fillStyle = "#fff"; c.font = F(900, 48); c.textAlign = "center"; c.fillText((perfil.nome || "?").trim().charAt(0).toUpperCase(), X + PAD + 52, y + 54); c.textAlign = "left";
      }
      const tx = X + PAD + 128, larg = IW - 128;
      c.fillStyle = TINTA; c.font = F(900, 40);
      c.fillText(linhas(c, perfil.nome || "Tutor do Abanô", larg, 1)[0] || "", tx, y + 34);
      c.fillStyle = SUAVE; c.font = F(700, 30);
      c.fillText(perfil.usuario ? "@" + perfil.usuario : "Comunidade Abanô", tx, y + 78);
      y += 104 + 32;
      if (temMidia) {
        cobrir(c, midia, X + PAD, y, IW, alturaMidia, 28);
        if (yt && !fotos.length) {
          const cx = X + PAD + IW / 2, cy = y + alturaMidia / 2;
          c.fillStyle = "rgba(0,0,0,.55)"; c.beginPath(); c.arc(cx, cy, 64, 0, Math.PI * 2); c.fill();
          c.fillStyle = "#fff"; c.beginPath(); c.moveTo(cx - 20, cy - 32); c.lineTo(cx + 34, cy); c.lineTo(cx - 20, cy + 32); c.closePath(); c.fill();
        }
        if (fotos.length > 1) {
          c.font = F(800, 28); const t = "+" + (fotos.length - 1) + (fotos.length === 2 ? " foto" : " fotos"), tw = c.measureText(t).width + 36;
          c.fillStyle = "rgba(0,0,0,.6)"; caminho(c, X + PAD + IW - tw - 20, y + 20, tw, 52, 26); c.fill();
          c.fillStyle = "#fff"; c.fillText(t, X + PAD + IW - tw - 2, y + 47);
        }
        y += alturaMidia + 32;
      }
      c.fillStyle = TINTA; c.font = F(700, tamTxt); c.textBaseline = "alphabetic";
      txt.forEach((l, i) => c.fillText(l, X + PAD, y + tamTxt + i * altLinha));
      y += txt.length * altLinha + 12;
      c.textBaseline = "middle";
      ops.forEach((o) => {
        c.strokeStyle = "#F3D3DF"; c.lineWidth = 4; caminho(c, X + PAD, y, IW, 80, 40); c.stroke();
        c.fillStyle = TINTA; c.font = F(800, 32); c.fillText(linhas(c, o, IW - 64, 1)[0] || "", X + PAD + 32, y + 41);
        y += 96;
      });
      // Rodapé (espaço livre acima para o sticker de link)
      c.textAlign = "center"; c.fillStyle = "#fff";
      c.font = F(900, 44); c.fillText("Veja no Abanô", W / 2, 1720);
      c.font = F(700, 32); c.globalAlpha = .92; c.fillText("abano.com.br/comunidade", W / 2, 1780); c.globalAlpha = 1;
      c.textAlign = "left";
      return new Promise((ok) => cv.toBlob((b) => ok(b), "image/png"));
    }
    function montar() {
      dlg = document.createElement("dialog");
      dlg.className = "story-dialogo";
      dlg.setAttribute("aria-labelledby", "story-titulo");
      dlg.innerHTML = `<div class="story-topo"><h2 id="story-titulo">Compartilhar no Story</h2><button type="button" class="story-fechar" aria-label="Fechar">&times;</button></div>
        <div class="story-previa"><img alt="Arte da publicação para o Story"><p class="story-carregando">Preparando a arte…</p></div>
        <p class="story-dica">No Instagram, toque em <b>Story</b>. Depois use o <b>sticker de link</b> e cole o link da publicação: ele já fica copiado.</p>
        <div class="story-acoes"><button type="button" class="btn" data-s="partilhar">Compartilhar no Story</button><button type="button" class="btn btn-sec" data-s="baixar">Baixar imagem</button></div>`;
      document.body.appendChild(dlg);
      dlg.querySelector(".story-fechar").addEventListener("click", () => dlg.close());
      dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
      dlg.querySelector('[data-s="partilhar"]').addEventListener("click", partilhar);
      dlg.querySelector('[data-s="baixar"]').addEventListener("click", baixar);
    }
    function copiar() { try { navigator.clipboard.writeText(urlPost(atual.id)).catch(() => {}); } catch (e) {} }
    async function partilhar() {
      if (!atual || !atual.arquivo) return;
      copiar();
      const dados = { files: [atual.arquivo] };
      if (navigator.canShare && navigator.canShare(dados)) {
        try { await navigator.share(dados); toast("Link copiado! No Story, use o sticker de link e cole."); } catch (e) {}
        return;
      }
      baixar(true);
    }
    function baixar(semCopiar) {
      if (!atual || !atual.arquivo) return;
      if (semCopiar !== true) copiar();
      const a = document.createElement("a");
      a.href = atual.url; a.download = atual.arquivo.name;
      document.body.appendChild(a); a.click(); a.remove();
      toast("Imagem baixada e link copiado! Poste no Story e use o sticker de link.");
    }
    async function abrir(id) {
      const p = est.posts.get(id); if (!p) return;
      if (!dlg) montar();
      if (atual && atual.url) URL.revokeObjectURL(atual.url);
      atual = { id };
      const img = dlg.querySelector(".story-previa img"), car = dlg.querySelector(".story-carregando");
      img.hidden = true; car.hidden = false; car.textContent = "Preparando a arte…";
      dlg.querySelectorAll(".story-acoes .btn").forEach((b) => { b.disabled = true; });
      dlg.showModal();
      const blob = await gerar(p).catch(() => null);
      if (!blob || atual.id !== id) { if (!blob) car.textContent = "Não deu para preparar a arte agora. Tente de novo."; return; }
      atual.arquivo = new File([blob], "abano-story.png", { type: "image/png" });
      atual.url = URL.createObjectURL(blob);
      img.src = atual.url; img.hidden = false; car.hidden = true;
      dlg.querySelectorAll(".story-acoes .btn").forEach((b) => { b.disabled = false; });
    }
    return { abrir, gerar };
  })();

  acoes.opcoes = async (id) => {
    const p = est.posts.get(id); if (!p) return;
    if (est.admin && !est.feedFixados) { try { await buscarFixados(); } catch (e) {} }
    const u = (p.perfil || {}).usuario;
    const adm = est.admin && p.clube ? [est.fixados.get(p.clube) === p.id ? ["Desafixar do clube", () => fixar(p, false)] : ["Fixar no topo do clube (regras)", () => fixar(p, true)]] : [];
    if (est.admin) adm.unshift(est.feedFixados && est.feedFixados.has(id) ? ["Desafixar do feed", () => fixarNoFeed(p, false)] : ["Fixar no topo do feed", () => fixarNoFeed(p, true)]);
    if (est.eu && p.autor === est.eu.id) {
      const editavel = p.especial !== "adocao_abano";
      abrirOpcoes(adm.concat(editavel ? [["Editar publicação", () => acoes.editar(id)]] : [], [["Copiar link", () => copiarLink(id)], ["Apagar publicação", () => acoes.apagar(id), true]]));
      return;
    }
    abrirOpcoes(adm.concat([
      ["Copiar link", () => copiarLink(id)],
      ["Denunciar publicação", () => abrirDenuncia({ tipo: "post", id: id }), true],
      ["Bloquear @" + u, () => bloquear(p.autor, u), true]
    ]));
  };
  acoes["opcoes-perfil"] = (id, _o, el) => {
    const u = el.dataset.usuario;
    abrirOpcoes(est.bloqueados.has(id)
      ? [["Desbloquear @" + u, () => desbloquear(id)], ["Denunciar perfil", () => abrirDenuncia({ tipo: "perfil", id: id }), true]]
      : [["Denunciar perfil", () => abrirDenuncia({ tipo: "perfil", id: id }), true], ["Bloquear @" + u, () => bloquear(id, u), true]]);
  };
  acoes.desbloquear = (id) => desbloquear(id);

  async function bloquear(perfilId, usuario) {
    if (!exigir({ tipo: "bloquear", id: perfilId })) return;
    if (!confirm("Bloquear @" + usuario + "?\n\nVocê deixa de ver as publicações e comentários dessa pessoa. Ela não poderá comentar nas suas publicações nem seguir você. Ela não é avisada.")) return;
    const r = await sb.from("bloqueios").insert({ bloqueador: est.eu.id, bloqueado: perfilId });
    if (r.error && r.error.code !== "23505") { toast(erroMsg(r.error)); return; }
    est.bloqueados.add(perfilId); est.seguindo.delete(perfilId);
    document.querySelectorAll(`[data-autor="${perfilId}"]`).forEach((el) => el.remove());
    toast("@" + usuario + " foi bloqueado.");
    if (q.get("u")) rota();
  }
  async function desbloquear(perfilId) {
    const r = await sb.from("bloqueios").delete().eq("bloqueador", est.eu.id).eq("bloqueado", perfilId);
    if (r.error) { toast(erroMsg(r.error)); return; }
    est.bloqueados.delete(perfilId);
    toast("Perfil desbloqueado.");
    rota();
  }

  let alvoDenuncia = null;
  function abrirDenuncia(alvo) {
    if (!exigir({ tipo: "denunciar", id: alvo.id })) return;
    alvoDenuncia = alvo;
    const f = document.getElementById("form-denuncia");
    f.reset();
    document.getElementById("den-aviso").hidden = true;
    document.getElementById("den-titulo").textContent = { post: "Denunciar publicação", comentario: "Denunciar comentário", perfil: "Denunciar perfil" }[alvo.tipo];
    document.getElementById("dialogo-denuncia").showModal();
  }
  (function ligarDenuncia() {
    const f = document.getElementById("form-denuncia");
    if (!f) return;
    const d = document.getElementById("dialogo-denuncia"), av = document.getElementById("den-aviso");
    document.getElementById("den-cancelar").addEventListener("click", () => d.close());
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const motivo = (f.querySelector('input[name="motivo"]:checked') || {}).value;
      if (!motivo) { av.textContent = "Escolha um motivo."; av.hidden = false; return; }
      const dados = { denunciante: est.eu.id, alvo_tipo: alvoDenuncia.tipo, motivo: motivo, detalhe: f.detalhe.value.trim() || null };
      dados[alvoDenuncia.tipo] = alvoDenuncia.id;
      const b = f.querySelector('button[type="submit"]'); b.disabled = true;
      const r = await sb.from("denuncias").insert(dados);
      b.disabled = false;
      if (r.error && r.error.code !== "23505") { av.textContent = erroMsg(r.error); av.hidden = false; return; }
      d.close();
      toast("Denúncia enviada. Obrigado por cuidar da comunidade!");
    });
  })();

  const PRECISA_LOGIN = { convidar: 1, membros: 1, mensagem: 1, curtir: 1, salvar: 1, votar: 1, apagar: 1, participar: 1, seguir: 1, publicar: 1, desbloquear: 1, "comentar-login": 1 };

  // ---------- Visualizador de fotos (tela cheia, sem sair da página) ----------
  const galeria = (() => {
    const d = document.createElement("dialog");
    d.className = "galeria";
    d.setAttribute("aria-label", "Fotos da publicação");
    d.innerHTML = `<div class="gal-topo"><span class="gal-cont" aria-live="polite"></span><button type="button" class="gal-fechar" aria-label="Fechar as fotos">&times;</button></div>
      <button type="button" class="gal-seta gal-ant" aria-label="Foto anterior"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
      <div class="gal-palco"><img alt=""></div>
      <button type="button" class="gal-seta gal-prox" aria-label="Próxima foto"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
      <div class="gal-pontos" aria-hidden="true"></div>`;
    document.body.appendChild(d);
    const img = d.querySelector("img"), cont = d.querySelector(".gal-cont"), pontos = d.querySelector(".gal-pontos");
    let fotos = [], i = 0, nomeAutor = "", comHistorico = false;
    function mostrar(n) {
      i = (n + fotos.length) % fotos.length;
      img.src = fotos[i];
      img.alt = fotos.length > 1 ? `Foto ${i + 1} de ${fotos.length} da publicação de ${nomeAutor}` : `Foto de ${nomeAutor}`;
      cont.textContent = fotos.length > 1 ? `${i + 1} / ${fotos.length}` : "";
      d.classList.toggle("uma", fotos.length < 2);
      pontos.innerHTML = fotos.length > 1 ? fotos.map((_, k) => `<span${k === i ? ' class="ativo"' : ""}></span>`).join("") : "";
    }
    function abrir(lista, n, autor) {
      fotos = lista; nomeAutor = autor || "";
      mostrar(n);
      d.showModal();
      document.documentElement.classList.add("sem-rolar");
      // O botão "voltar" do celular fecha as fotos em vez de sair da página
      try { history.pushState({ galeria: 1 }, ""); comHistorico = true; } catch (e) { comHistorico = false; }
    }
    function fechar(peloVoltar) {
      if (!d.open) return;
      d.close();
      document.documentElement.classList.remove("sem-rolar");
      if (comHistorico && !peloVoltar) { comHistorico = false; history.back(); }
      comHistorico = false;
    }
    d.querySelector(".gal-fechar").addEventListener("click", () => fechar());
    d.querySelector(".gal-ant").addEventListener("click", () => mostrar(i - 1));
    d.querySelector(".gal-prox").addEventListener("click", () => mostrar(i + 1));
    d.addEventListener("cancel", (e) => { e.preventDefault(); fechar(); });
    d.addEventListener("click", (e) => { if (e.target === d || e.target.classList.contains("gal-palco")) fechar(); });
    d.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") mostrar(i - 1); if (e.key === "ArrowRight") mostrar(i + 1); });
    window.addEventListener("popstate", () => { if (d.open) fechar(true); });
    // Arrastar para o lado troca a foto; arrastar para baixo fecha
    let x0 = null, y0 = null;
    d.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    d.addEventListener("touchend", (e) => {
      if (x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) mostrar(i + (dx < 0 ? 1 : -1));
      else if (dy > 90 && Math.abs(dy) > Math.abs(dx)) fechar();
    });
    return { abrir };
  })();
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-foto-c]");
    if (!a || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    galeria.abrir([a.dataset.fotoC], 0, a.dataset.nome);
  });
  // Foto ou GIF no comentário e na resposta: escolher, ver a prévia e tirar
  const FORM_COMENT = "form.coment-rapido, #form-comentar, .form-resposta";
  function atualizarEnviar(f) {
    if (!f.classList.contains("coment-rapido")) return;
    f.querySelector("button[type=submit]").disabled = !(f.querySelector("textarea").value.trim() || f._foto || f._gif);
  }
  function tirarFotoResposta(f) {
    const pv = f.querySelector(".previa-foto-c"); if (!pv) return;
    const img = pv.querySelector("img");
    if (img.src && img.src.indexOf("blob:") === 0) URL.revokeObjectURL(img.src);
    img.removeAttribute("src"); pv.hidden = true; f._foto = null; f._gif = null;
    const inp = f.querySelector(".btn-foto-c input"); if (inp) inp.value = "";
    atualizarEnviar(f);
  }
  function mostrarAnexo(f, src) {
    const pv = f.querySelector(".previa-foto-c");
    pv.querySelector("img").src = src; pv.hidden = false;
    atualizarEnviar(f);
    f.querySelector("textarea").focus();
  }
  document.addEventListener("change", (e) => {
    const inp = e.target.closest(".btn-foto-c input"); if (!inp) return;
    const f = inp.closest(FORM_COMENT), arq = inp.files && inp.files[0];
    if (!f || !arq) return;
    if (!/^image\//.test(arq.type) && !/\.heic$/i.test(arq.name)) { toast("Escolha uma foto ou um GIF (JPG, PNG, WEBP, HEIC ou GIF)."); inp.value = ""; return; }
    if (arq.type === "image/gif" && arq.size > 8 * 1024 * 1024) { toast("Esse GIF é muito grande. Escolha um de até 8 MB."); inp.value = ""; return; }
    tirarFotoResposta(f);
    f._foto = arq;
    mostrarAnexo(f, URL.createObjectURL(arq));
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".tirar-foto-c"); if (!b) return;
    tirarFotoResposta(b.closest(FORM_COMENT));
  });
  // Envia a foto ou o GIF escolhido. GIF do aparelho sobe como está, para continuar animado.
  async function subirAnexo(f) {
    if (f._gif) return { gif: f._gif };
    const arq = f._foto; if (!arq) return {};
    toast(arq.type === "image/gif" ? "Enviando o GIF…" : "Enviando a foto…");
    if (arq.type !== "image/gif") return { foto: await C.enviarFoto(est.eu.id, "comentario", arq) };
    const caminho = est.eu.id + "/comentario-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + ".gif";
    const r = await sb.storage.from("fotos").upload(caminho, arq, { contentType: "image/gif", cacheControl: "31536000", upsert: false });
    if (r.error) throw new Error(/mime|type/i.test(r.error.message || "") ? "Enviar GIF do aparelho fica disponível em instantes." : /size|large|grande/i.test(r.error.message || "") ? "Esse GIF é muito grande. Tente um menor." : "Não deu para enviar o GIF. Tente de novo.");
    return { foto: PASTA_FOTOS + caminho };
  }
  const erroAnexo = (r, anexo) => {
    const msg = r.error.message || "";
    if (anexo.gif && /gif/.test(msg)) return "Comentar com GIF fica disponível em instantes.";
    if ((anexo.foto || anexo.gif) && /foto|texto/.test(msg)) return "Comentar com foto fica disponível em instantes.";
    return null;
  };

  // ---------- Busca de GIF (GIPHY) ----------
  const buscaGif = (() => {
    let dlg = null, alvo = null, tempo = null, pedido = 0;
    function criar() {
      dlg = document.createElement("dialog");
      dlg.className = "gif-dialogo";
      dlg.setAttribute("aria-label", "Escolher um GIF");
      dlg.innerHTML = `<div class="gif-topo"><label class="sr" for="gif-busca">Buscar GIF</label><input id="gif-busca" type="search" placeholder="Buscar GIF…" autocomplete="off" enterkeyhint="search"><button type="button" class="gif-fechar" aria-label="Fechar">×</button></div>
        <div class="gif-grade" role="list" aria-live="polite"></div>
        <p class="gif-giphy">Powered by GIPHY</p>`;
      document.body.appendChild(dlg);
      const inp = dlg.querySelector("input");
      inp.addEventListener("input", () => { clearTimeout(tempo); tempo = setTimeout(() => carregar(inp.value.trim()), 350); });
      dlg.querySelector(".gif-fechar").addEventListener("click", () => dlg.close());
      dlg.addEventListener("click", (e) => {
        if (e.target === dlg) { dlg.close(); return; }
        const b = e.target.closest("[data-gif]"); if (!b || !alvo) return;
        tirarFotoResposta(alvo);
        alvo._gif = b.dataset.gif;
        dlg.close();
        mostrarAnexo(alvo, alvo._gif);
      });
    }
    async function carregar(q) {
      const grade = dlg.querySelector(".gif-grade"), meu = ++pedido;
      grade.innerHTML = '<p class="gif-msg">Carregando…</p>';
      const url = "https://api.giphy.com/v1/gifs/" + (q ? "search" : "trending") + "?api_key=" + encodeURIComponent(GIPHY_KEY) + "&limit=24&rating=g&lang=pt&bundle=messaging_non_clips" + (q ? "&q=" + encodeURIComponent(q) : "");
      try {
        const r = await fetch(url); const j = await r.json();
        if (meu !== pedido) return;
        const lista = (j.data || []).filter((g) => /^[A-Za-z0-9]+$/.test(g.id));
        grade.innerHTML = lista.length ? lista.map((g) => `<button type="button" role="listitem" data-gif="https://media.giphy.com/media/${g.id}/200.webp"><img src="https://media.giphy.com/media/${g.id}/200w.webp" alt="${esc(g.title || "GIF")}" loading="lazy"></button>`).join("") : '<p class="gif-msg">Nenhum GIF encontrado. Tente outra palavra.</p>';
      } catch (err) { if (meu === pedido) grade.innerHTML = '<p class="gif-msg">Não deu para carregar os GIFs. Tente de novo.</p>'; }
    }
    function abrir(f) {
      if (!dlg) criar();
      alvo = f;
      const inp = dlg.querySelector("input"); inp.value = "";
      dlg.showModal(); inp.focus();
      carregar("");
    }
    return { abrir };
  })();
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".btn-gif-c"); if (!b) return;
    const f = b.closest(FORM_COMENT); if (!f) return;
    if (!exigir({ tipo: "comentar" })) return;
    buscaGif.abrir(f);
  });
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-galeria]");
    if (!a || e.metaKey || e.ctrlKey) return;
    const p = est.posts.get(a.dataset.galeria);
    if (!p) return;
    e.preventDefault();
    const fotos = (p.fotos || []).filter((f) => String(f).indexOf(PASTA_FOTOS) === 0);
    galeria.abrir(fotos, Number(a.dataset.i) || 0, (p.perfil || {}).nome);
  });

  // ---------- Comentar direto do feed ----------
  // Campos de comentário e resposta crescem com o texto (até umas 6 linhas).
  // No computador Enter publica e Shift+Enter pula linha; no celular Enter pula linha
  const crescer = (ta) => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight + 2, 150) + "px"; };
  document.addEventListener("input", (e) => { if (e.target.classList && e.target.classList.contains("campo-linhas")) crescer(e.target); });
  document.addEventListener("keydown", (e) => {
    const ta = e.target;
    if (e.key !== "Enter" || e.shiftKey || e.isComposing || !(ta.classList && ta.classList.contains("campo-linhas"))) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    e.preventDefault();
    if (ta.value.trim() || ta.form._foto || ta.form._gif) ta.form.requestSubmit();
  });
  document.addEventListener("input", (e) => {
    const f = e.target.closest(".coment-rapido");
    if (f && f.tagName === "FORM") atualizarEnviar(f);
  });
  document.addEventListener("click", (e) => {
    const c = e.target.closest("[data-cancelar-edicao]"); if (!c) return;
    atualizarCartao(c.dataset.cancelarEdicao);
  });
  document.addEventListener("submit", async (e) => {
    const f = e.target.closest("form[data-editar-post]"); if (!f) return;
    e.preventDefault();
    const id = f.dataset.editarPost, p = est.posts.get(id); if (!p) return;
    const ta = f.querySelector("textarea"), av = f.querySelector(".aviso-conta"), bt = f.querySelector("button[type=submit]");
    const texto = ta.value.trim();
    av.hidden = true;
    if (!texto && ["texto", "pergunta", "enquete"].includes(p.tipo)) { av.textContent = "A publicação precisa de um texto."; av.hidden = false; ta.focus(); return; }
    if (pareceVenda(texto)) { av.textContent = "Venda de animais não é permitida na Comunidade Abanô."; av.hidden = false; return; }
    if (texto === (p.texto || "")) { atualizarCartao(id); return; }
    bt.disabled = true;
    const r = await sb.from("posts").update({ texto: texto || null }).eq("id", id).select("texto,editado_em").single();
    bt.disabled = false;
    if (r.error) { av.textContent = erroMsg(r.error); av.hidden = false; return; }
    p.texto = r.data.texto; p.editado_em = r.data.editado_em || new Date().toISOString();
    expandidos.add(id);
    atualizarCartao(id);
    toast("Publicação editada.");
  });
  document.addEventListener("submit", async (e) => {
    const f = e.target.closest("form.coment-rapido");
    if (!f) return;
    e.preventDefault();
    const id = f.dataset.post, campo = f.querySelector("textarea"), botao = f.querySelector("button[type=submit]"), texto = campo.value.trim();
    if ((!texto && !f._foto && !f._gif) || !exigir({ tipo: "comentar", id: id }) || !liberadoNoClube(est.posts.get(id))) return;
    if (pareceVenda(texto)) { toast("Venda de animais não é permitida na Comunidade Abanô."); return; }
    botao.disabled = true; campo.disabled = true;
    let anexo;
    try { anexo = await subirAnexo(f); }
    catch (err) { botao.disabled = false; campo.disabled = false; toast(err.message || "Não deu para enviar a foto. Tente de novo."); return; }
    const r = await sb.from("comentarios").insert(Object.assign({ post: id, autor: est.eu.id, texto: texto }, anexo)).select("*, perfil:perfis!comentarios_autor_fkey(id,usuario,nome,foto_url)").single();
    campo.disabled = false;
    if (r.error) { if (anexo.foto) C.apagarFoto(anexo.foto); botao.disabled = false; toast(erroAnexo(r, anexo) || erroMsg(r.error)); return; }
    campo.value = ""; campo.style.height = ""; tirarFotoResposta(f);
    if (window.abanoApp) window.abanoApp.convidarAvisos();
    const p = est.posts.get(id);
    if (p) {
      p.total_comentarios = (p.total_comentarios || 0) + 1;
      est.previas.set(id, (est.previas.get(id) || []).concat([r.data]).slice(-2));
      const ol = f.parentElement.querySelector(":scope > [data-lista-c]");
      if (ol) { ol.insertAdjacentHTML("beforeend", conversa(r.data, new Map(), p)); ol.lastElementChild.scrollIntoView({ block: "nearest" }); }
      atualizarNumComentarios(p);
    }
  });


  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-acao]");
    if (!b || !document.body.contains(b)) return;
    const tipo = b.dataset.acao, id = b.dataset.id;
    if (tipo === "video") {
      const caixa = b.closest(".video");
      caixa.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(caixa.dataset.yt)}?autoplay=1" title="Vídeo do YouTube" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe>`;
      return;
    }
    if (tipo === "compartilhar") { acoes.compartilhar(id); return; }
    if (PRECISA_LOGIN[tipo] && !exigir({ tipo: tipo, id: id, opcao: b.dataset.opcao != null ? Number(b.dataset.opcao) : null })) return;
    if (tipo === "publicar") { const c = document.getElementById("compor-texto"); if (c) c.focus(); return; }
    if (tipo === "comentar-login") { const p = est.posts.get(id); if (p) liberadoNoClube(p); return; }
    if ((tipo === "curtir" || tipo === "votar") && !liberadoNoClube(est.posts.get(id))) return;
    if (acoes[tipo]) acoes[tipo](id, b.dataset.opcao, b);
  });

  // ---------- Telas ----------
  // ---------- Burburinhos (os stories da Comunidade): só foto, somem em 24 horas, com música opcional ----------
  // A música é a prévia oficial de 30 segundos da Apple Music (busca aberta do iTunes): nenhum áudio fica guardado no Abanô.
  const stories = (() => {
    const SEL_ST = "id,autor,foto_url,texto,texto_y,musica_titulo,musica_artista,musica_capa,musica_previa,musica_link,total_vistos,criado_em,expira_em,perfil:perfis!stories_autor_fkey(id,usuario,nome,foto_url)";
    const SEL_ST2 = SEL_ST.replace("total_vistos,", "total_vistos,total_curtidas,link_url,link_area,");   // curtidas e link (burburinho_curtidas_link.sql)
    const RE_LINK_ST = /^https?:\/\/[a-z0-9.-]+\.[a-z]{2,}([/?#]\S*)?$/i;
    const ICO_CORACAO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-8-4.9-8-10.6A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.9c0 5.7-8 10.6-8 10.6z"/></svg>';
    const ICO_LINK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/></svg>';
    // Lugar do link na foto (o link é desenhado na imagem e esse pedaço fica clicável)
    const areaOk = (a) => a && typeof a === "object" && ["x", "y", "w", "h"].every((k) => typeof a[k] === "number" && a[k] >= 0 && a[k] <= 1.5);
    const dominio = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return "Abrir link"; } };
    const RE_PREVIA = /^https:\/\/audio-ssl\.itunes\.apple\.com\//, RE_CAPA = /^https:\/\/is[0-9]+-ssl\.mzstatic\.com\//, RE_LINK_M = /^https:\/\/music\.apple\.com\//;
    const fotoOk = (u) => typeof u === "string" && u.indexOf(PASTA_FOTOS) === 0;
    const primeiroNome = (p) => String(p.nome || p.usuario || "").trim().split(/\s+/)[0];
    const ICO_SOM = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/></svg>';
    const ICO_MUDO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="m16 9.5 5 5M21 9.5l-5 5"/></svg>';
    const ICO_NOTA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18.5V6l11-2.5V16"/><circle cx="6.5" cy="18.5" r="2.5" fill="currentColor"/><circle cx="17.5" cy="16" r="2.5" fill="currentColor"/></svg>';
    const ICO_OLHO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    let grupos = [], vistos = new Set(), curtidos = new Set(), temCurtidas = true;

    async function carregar() {
      const agora = new Date().toISOString();
      let r = await sb.from("stories").select(SEL_ST2).gt("expira_em", agora).order("criado_em").limit(300);
      temCurtidas = !r.error;
      if (r.error) r = await sb.from("stories").select(SEL_ST).gt("expira_em", agora).order("criado_em").limit(300);
      if (r.error) { grupos = []; return; }
      const lista = (r.data || []).filter((s) => fotoOk(s.foto_url) && s.perfil && !est.bloqueados.has(s.autor));
      vistos = new Set();
      if (est.eu && lista.length) {
        const v = await sb.from("story_vistos").select("story").eq("usuario", est.eu.id).in("story", lista.map((s) => s.id));
        (v.data || []).forEach((x) => vistos.add(x.story));
        curtidos = new Set();
        if (temCurtidas) {
          const c = await sb.from("story_curtidas").select("story").eq("usuario", est.eu.id).in("story", lista.map((s) => s.id));
          (c.data || []).forEach((x) => curtidos.add(x.story));
        }
      }
      const mapa = new Map();
      lista.forEach((s) => { if (!mapa.has(s.autor)) mapa.set(s.autor, { perfil: s.perfil, itens: [] }); mapa.get(s.autor).itens.push(s); });
      grupos = [...mapa.values()];
      grupos.forEach(marcarGrupo);
      const eu = est.eu ? est.eu.id : null;
      // Primeiro o meu, depois quem ainda não vi (quem eu sigo antes), por último os já vistos
      grupos.sort((a, b) => (b.perfil.id === eu) - (a.perfil.id === eu) || a.visto - b.visto ||
        est.seguindo.has(b.perfil.id) - est.seguindo.has(a.perfil.id) || (a.ultimo < b.ultimo ? 1 : -1));
    }
    function marcarGrupo(g) {
      g.visto = g.itens.every((s) => vistos.has(s.id) || (est.eu && s.autor === est.eu.id));
      g.ultimo = g.itens.length ? g.itens[g.itens.length - 1].criado_em : "";
    }

    // ----- Faixa de bolinhas no topo do feed -----
    async function faixa() {
      const caixa = document.getElementById("stories-faixa");
      if (!caixa) return;
      desenhar(caixa, true);
      await carregar();
      if (caixa.isConnected) desenhar(caixa);
    }
    // Atalhos fixos no fim da faixa (como no modelo): clube, agenda e guias
    const ATALHOS = [
      { nome: "Husky Club", href: linkClube("huskies"), cls: "st-at-cheio", ico: '<path d="M5 4.5 8.5 8h7L19 4.5V11a7 7 0 0 1-14 0z"/><path d="M9.5 11.5h.01M14.5 11.5h.01M10.5 15c.9.7 2.1.7 3 0"/>' },
      { nome: "Eventos", href: "eventos.html", cls: "st-at-rosa", ico: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h2M12 14h2M16 14h.01M8 17h2M12 17h2"/>' },
      { nome: "Dicas", href: "guia/", cls: "st-at-amarelo", ico: '<path d="M9 17.5h6M10 20.5h4M12 3.5a6 6 0 0 0-3.6 10.8c.6.5.9 1.1.9 1.8v1.4h5.4v-1.4c0-.7.3-1.3.9-1.8A6 6 0 0 0 12 3.5z"/>' }
    ];
    const ICO_PATA = '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="6.2" cy="10" rx="2" ry="2.5"/><ellipse cx="10" cy="6.3" rx="2" ry="2.6"/><ellipse cx="14" cy="6.3" rx="2" ry="2.6"/><ellipse cx="17.8" cy="10" rx="2" ry="2.5"/><path d="M12 11.5c-3.2 0-6 3.3-6 5.8 0 1.6 1.4 2.5 3 2l1.6-.5a4.5 4.5 0 0 1 2.8 0l1.6.5c1.6.5 3-.4 3-2 0-2.5-2.8-5.8-6-5.8z"/></svg>';
    // A bolinha mostra a foto do burburinho que a pessoa ainda não viu (ou o último), como no modelo
    const capaGrupo = (g) => (g.itens.find((s) => !vistos.has(s.id)) || g.itens[g.itens.length - 1] || {}).foto_url;
    function desenhar(caixa, carregando) {
      caixa = caixa || document.getElementById("stories-faixa");
      if (!caixa) return;
      const eu = est.eu;
      const meu = eu ? grupos.find((g) => g.perfil.id === eu.id) : null;
      const outros = carregando ? [] : grupos.filter((g) => g !== meu);
      const foto = (g) => { const u = capaGrupo(g); return fotoOk(u) ? `<img class="st-av st-capa" src="${esc(u)}" alt="" loading="lazy" decoding="async">` : avatar(g.perfil, "st-av"); };
      const bolaEu = meu
        ? `<li class="st-item st-eu">
          <button type="button" class="st-bola visto" data-st="ver" data-autor="${esc(eu.id)}" aria-label="Ver o seu burburinho">${foto(meu)}</button>
          <button type="button" class="st-mais" data-st="novo" aria-label="Postar um burburinho"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg></button>
          <span class="st-nome">${esc(primeiroNome(meu.perfil) || "Você")}</span></li>`
        : `<li class="st-item st-eu"><button type="button" class="st-bola vazio" data-st="novo" aria-label="Postar um burburinho"><span class="st-novo-ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span></button><span class="st-nome st-nome-2">Seu Burburinho</span></li>`;
      const bolas = outros.map((g) => `<li class="st-item"><button type="button" class="st-bola ${g.visto ? "visto" : "novo"}" data-st="ver" data-autor="${esc(g.perfil.id)}" aria-label="Ver o burburinho de ${esc(g.perfil.nome)}${g.visto ? "" : ", novo"}">${foto(g)}</button><span class="st-nome">${esc(primeiroNome(g.perfil))}</span></li>`).join("");
      const atalhos = ATALHOS.map((a) => `<li class="st-item st-atalho"><a class="st-bola ${a.cls}" href="${a.href}" aria-label="${esc(a.nome)}"><span class="st-at-ico"><svg viewBox="0 0 24 24" aria-hidden="true">${a.ico}</svg></span></a><span class="st-nome">${esc(a.nome)}</span></li>`).join("");
      const temOutros = !carregando && outros.length > 0;
      caixa.innerHTML = `<section class="st-faixa" aria-labelledby="st-titulo">
        <div class="bb-cab"><span class="bb-cab-ico">${ICO_PATA}</span><div class="bb-cab-txt"><h2 id="st-titulo">Burburinhos</h2><p>Acompanhe os momentos, novidades e o que está rolando na comunidade!</p></div>${temOutros ? `<button type="button" class="st-todos" data-st="todos">Ver todos <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>` : ""}</div>
        <ul class="st-lista">${bolaEu}${bolas}${atalhos}</ul></section>`;
    }

    // ----- Ver os stories -----
    const ver = (() => {
      const d = document.createElement("dialog");
      d.className = "st-ver";
      d.setAttribute("aria-label", "Burburinho");
      d.innerHTML = `<div class="st-palco" tabindex="-1">
          <div class="st-fundo" aria-hidden="true"></div>
          <img class="st-foto" alt="">
          <div class="st-sombra" aria-hidden="true"></div>
          <div class="st-barras" aria-hidden="true"></div>
          <button type="button" class="st-zona st-ant" aria-label="Story anterior"></button>
          <button type="button" class="st-zona st-prox" aria-label="Próximo story"></button>
          <div class="st-cab">
            <a class="st-quem" href="#"></a>
            <button type="button" class="st-btn st-som" aria-label="Ligar o som" hidden></button>
            <button type="button" class="st-btn st-mais-op" aria-label="Mais opções">${ICONE.mais}</button>
            <button type="button" class="st-btn st-fechar" aria-label="Fechar o story">&times;</button>
          </div>
          <p class="st-texto"></p>
          <a class="st-musica" target="_blank" rel="noopener" hidden></a>
          <a class="st-link" target="_blank" rel="noopener nofollow ugc" hidden></a>
          <button type="button" class="st-curtir" aria-pressed="false" aria-label="Curtir" hidden>${ICO_CORACAO}</button>
          <form class="st-responder" hidden>
            <div class="st-rapidas" hidden>${["😍", "😂", "🥹", "👏", "🐾", "🔥"].map((e) => `<button type="button" data-emoji="${e}" aria-label="Responder com ${e}">${e}</button>`).join("")}</div>
            <p class="st-resp-aviso" hidden></p>
            <label class="sr" for="st-resp-txt">Responder o burburinho</label>
            <input id="st-resp-txt" type="text" maxlength="1000" autocomplete="off" enterkeyhint="send" placeholder="Responder…">
            <button type="submit" class="st-enviar" aria-label="Enviar resposta" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12 20 4l-4 16-4-7z"/><path d="m12 13 8-9"/></svg></button>
          </form>
          <div class="st-rodape" hidden><button type="button" class="st-vistos">${ICO_OLHO}<span></span></button><span class="st-n-curtidas" hidden>${ICO_CORACAO}<span></span></span><button type="button" class="st-apagar">Apagar burburinho</button></div>
          <div class="st-painel" hidden><div class="st-painel-cab"><h2></h2><button type="button" class="st-btn st-painel-fechar" aria-label="Fechar">&times;</button></div><div class="st-painel-corpo"></div></div>
        </div>`;
      document.body.appendChild(d);
      const $ = (s) => d.querySelector(s);
      const img = $(".st-foto"), fundo = $(".st-fundo"), barras = $(".st-barras"), quem = $(".st-quem"), texto = $(".st-texto"),
        musica = $(".st-musica"), somBtn = $(".st-som"), rodape = $(".st-rodape"), painel = $(".st-painel"),
        linkSt = $(".st-link"), curtirBtn = $(".st-curtir"), resp = $(".st-responder"), respTxt = $("#st-resp-txt"),
        respEnviar = $(".st-enviar"), respAviso = $(".st-resp-aviso"), rapidas = $(".st-rapidas");
      const som = new Audio();
      som.preload = "auto";
      let mudo = false;
      try { mudo = localStorage.getItem("abano-st-mudo") === "1"; } catch (e) {}
      let gi = 0, si = 0, ini = 0, gasto = 0, dur = 7000, raf = 0, pausado = false, comHistorico = false;
      const atual = () => grupos[gi] && grupos[gi].itens[si];

      function desenharSom() {
        somBtn.innerHTML = mudo ? ICO_MUDO : ICO_SOM;
        somBtn.setAttribute("aria-label", mudo ? "Ligar o som" : "Desligar o som");
      }
      function tocar() {
        const s = atual();
        if (!s || !s.musica_previa || mudo || pausado) { som.pause(); return; }
        const p = som.play();
        if (p && p.catch) p.catch(() => { mudo = true; desenharSom(); });
      }
      function primeiroNaoVisto(g) {
        const k = g.itens.findIndex((s) => !vistos.has(s.id));
        return k < 0 ? 0 : k;
      }
      function mostrar() {
        const g = grupos[gi], s = atual();
        if (!g || !s) { fechar(); return; }
        const p = g.perfil;
        img.src = s.foto_url;
        img.alt = "Burburinho de " + p.nome;
        fundo.style.backgroundImage = `url("${s.foto_url.replace(/"/g, "")}")`;
        barras.innerHTML = g.itens.map((_, k) => `<span><i style="width:${k < si ? 100 : 0}%"></i></span>`).join("");
        quem.href = linkPerfil(p.usuario);
        quem.innerHTML = `${avatar(p)}<span><b>${esc(primeiroNome(p))}</b><small>${tempo(s.criado_em)}</small></span>`;
        texto.textContent = s.texto || "";
        texto.hidden = !s.texto;
        texto.style.top = Math.round((s.texto_y || 0.72) * 100) + "%";
        const temMusica = !!(s.musica_previa && RE_PREVIA.test(s.musica_previa));
        musica.hidden = !temMusica;
        d.querySelector(".st-cab").classList.toggle("com-musica", temMusica);
        somBtn.hidden = !temMusica;
        if (temMusica) {
          musica.href = RE_LINK_M.test(s.musica_link || "") ? s.musica_link : "https://music.apple.com/br";
          // Só o nome da música, pequeno, embaixo do nome de quem postou (sem cartão)
          musica.innerHTML = `${ICO_NOTA}<span>${esc(s.musica_titulo || "Música")}${s.musica_artista ? " · " + esc(s.musica_artista) : ""}</span>`;
          musica.setAttribute("aria-label", "Música: " + (s.musica_titulo || "") + (s.musica_artista ? ", de " + s.musica_artista : "") + ". Abrir na Apple Music");
          if (som.src !== s.musica_previa) som.src = s.musica_previa;
          try { som.currentTime = 0; } catch (e) {}
        } else som.pause();
        desenharSom();
        const meu = est.eu && s.autor === est.eu.id;
        rodape.hidden = !meu;
        if (meu) rodape.querySelector(".st-vistos span").textContent = s.total_vistos ? `Visto por ${num(s.total_vistos)}` : "Ninguém viu ainda";
        const nc = rodape.querySelector(".st-n-curtidas");
        nc.hidden = !meu || !s.total_curtidas;
        if (meu && s.total_curtidas) { nc.lastChild.textContent = num(s.total_curtidas); nc.setAttribute("aria-label", s.total_curtidas === 1 ? "1 curtida" : num(s.total_curtidas) + " curtidas"); }
        // Link do burburinho: botão com o endereço do site, em cima da foto
        const temLink = !!(s.link_url && RE_LINK_ST.test(s.link_url));
        linkSt.hidden = !temLink;
        d.querySelector(".st-palco").classList.toggle("st-meu", !!meu);
        const area = temLink && areaOk(s.link_area) ? s.link_area : null;
        linkSt.classList.toggle("st-link-area", !!area);
        linkArea = area; linkSt.style.cssText = ""; posicionarLink(); requestAnimationFrame(posicionarLink);
        if (temLink) { linkSt.href = s.link_url; linkSt.innerHTML = area ? `<span class="sr">${esc(dominio(s.link_url))}</span>` : `${ICO_LINK}<span>${esc(dominio(s.link_url))}</span>`; linkSt.setAttribute("aria-label", "Abrir o link: " + dominio(s.link_url)); }
        // Curtir: só no burburinho dos outros
        curtirBtn.hidden = !!meu || !temCurtidas;
        desenharCurtir(s);
        // Responder: a mensagem vai para o chat com quem postou
        resp.hidden = !!meu;
        d.querySelector(".st-palco").classList.toggle("st-com-resp", !meu);
        respTxt.value = ""; respTxt.placeholder = "Responder a " + primeiroNome(p) + "…"; respAviso.hidden = true; rapidas.hidden = true; respEnviar.hidden = true;
        painel.hidden = true;
        dur = temMusica ? 15000 : 7000;
        gasto = 0; ini = performance.now(); pausado = false;
        tocar();
        marcarVisto(s);
        // Já carrega a próxima foto
        const prox = g.itens[si + 1] || (grupos[gi + 1] && grupos[gi + 1].itens[primeiroNaoVisto(grupos[gi + 1])]);
        if (prox) { const pi = new Image(); pi.src = prox.foto_url; }
        cancelAnimationFrame(raf); raf = requestAnimationFrame(passo);
      }
      function passo(t) {
        if (!d.open) return;
        if (!pausado) {
          const feito = Math.min(1, (gasto + (t - ini)) / dur);
          const barra = barras.children[si];
          if (barra) barra.firstChild.style.width = (feito * 100).toFixed(1) + "%";
          if (feito >= 1) { proximo(); return; }
        }
        raf = requestAnimationFrame(passo);
      }
      // A foto aparece inteira (object-fit: contain), às vezes com faixas: a área do link segue a foto de verdade
      let linkArea = null;
      function posicionarLink() {
        if (!linkArea) return;
        const pw = img.clientWidth, ph = img.clientHeight, nw = img.naturalWidth || 1080, nh = img.naturalHeight || 1920;
        if (!pw || !ph) return;
        const e = Math.min(pw / nw, ph / nh), w = nw * e, h = nh * e, x0 = img.offsetLeft + (pw - w) / 2, y0 = img.offsetTop + (ph - h) / 2;
        linkSt.style.cssText = `left:${x0 + linkArea.x * w}px;top:${y0 + linkArea.y * h}px;width:${linkArea.w * w}px;height:${linkArea.h * h}px;transform:translate(-50%,-50%) rotate(${Number(linkArea.r) || 0}rad)`;
      }
      img.addEventListener("load", posicionarLink);
      window.addEventListener("resize", posicionarLink);
      function desenharCurtir(s) {
        const on = curtidos.has(s.id);
        curtirBtn.classList.toggle("on", on);
        curtirBtn.setAttribute("aria-pressed", String(on));
        curtirBtn.setAttribute("aria-label", on ? "Descurtir" : "Curtir");
      }
      async function curtir() {
        const s = atual(); if (!s) return;
        if (!exigir({ tipo: "curtir_burburinho" })) return;
        const on = !curtidos.has(s.id);
        if (on) curtidos.add(s.id); else curtidos.delete(s.id);
        desenharCurtir(s);
        if (on) { curtirBtn.classList.remove("pulo"); void curtirBtn.offsetWidth; curtirBtn.classList.add("pulo"); }
        const r = on ? await sb.from("story_curtidas").insert({ story: s.id, usuario: est.eu.id })
          : await sb.from("story_curtidas").delete().eq("story", s.id).eq("usuario", est.eu.id);
        if (r.error && !(on && r.error.code === "23505")) {
          if (on) curtidos.delete(s.id); else curtidos.add(s.id);
          if (atual() === s) desenharCurtir(s);
          toast(erroMsg(r.error));
        }
      }
      // ----- Responder o burburinho (vai para o chat) -----
      let enviando = false;
      function abrirResposta() { pausar(true); rapidas.hidden = false; }
      function fecharResposta() {
        rapidas.hidden = true;
        if (!respTxt.value.trim() && painel.hidden) pausar(false);
      }
      async function responder(textoResp, reacao) {
        const s = atual(); const t = (textoResp || "").trim();
        if (!s || !t || enviando) return;
        if (!exigir({ tipo: "responder_burburinho" })) return;
        enviando = true; respEnviar.disabled = true;
        // A mesma reação no mesmo burburinho não vai duas vezes para o chat
        if (reacao) {
          const ja = await sb.from("mensagens").select("id").eq("story_id", s.id).eq("autor", est.eu.id).eq("texto", t).limit(1);
          if (!ja.error && ja.data && ja.data.length) {
            enviando = false; respEnviar.disabled = false;
            respTxt.blur(); fecharResposta();
            respAviso.textContent = "Você já reagiu com " + t; respAviso.hidden = false;
            setTimeout(() => { if (respAviso.textContent.indexOf("Você já reagiu") === 0) respAviso.hidden = true; }, 2500);
            return;
          }
        }
        const r = await sb.rpc("responder_story", { p_story: s.id, p_texto: t });
        enviando = false; respEnviar.disabled = false;
        if (r.error) {
          const msg = r.error.message || "";
          if (/Siga este perfil/i.test(msg)) {
            const g = grupos[gi];
            respAviso.innerHTML = `Para responder, siga <b>@${esc(g.perfil.usuario)}</b>. <button type="button" class="st-resp-seguir">Seguir</button>`;
            respAviso.hidden = false;
            respAviso.querySelector("button").addEventListener("click", async (e) => {
              e.currentTarget.disabled = true;
              if (!est.seguindo.has(g.perfil.id)) await acoes.seguir(g.perfil.id);
              if (est.seguindo.has(g.perfil.id)) { respAviso.hidden = true; responder(t, reacao); }
            });
            return;
          }
          toast(/responder_story/.test(msg) ? "Responder burburinhos fica disponível em instantes." : erroMsg(r.error));
          return;
        }
        if (textoResp === respTxt.value) respTxt.value = "";
        respEnviar.hidden = !respTxt.value.trim();
        respTxt.blur(); rapidas.hidden = true;
        respAviso.innerHTML = 'Enviado para o chat. <a href="comunidade/?v=mensagens&amp;conversa=' + encodeURIComponent(r.data.conversa) + '">Ver conversa</a>';
        respAviso.hidden = false;
        setTimeout(() => { if (respAviso.textContent.indexOf("Enviado") === 0) respAviso.hidden = true; }, 3500);
        if (painel.hidden) pausar(false);
      }
      respTxt.addEventListener("focus", abrirResposta);
      respTxt.addEventListener("blur", () => setTimeout(() => { if (document.activeElement && resp.contains(document.activeElement)) return; fecharResposta(); }, 150));
      respTxt.addEventListener("input", () => { respEnviar.hidden = !respTxt.value.trim(); });
      resp.addEventListener("submit", (e) => { e.preventDefault(); responder(respTxt.value); });
      rapidas.addEventListener("click", (e) => { const b = e.target.closest("[data-emoji]"); if (b) responder(b.dataset.emoji, true); });
      // Tocar num emoji ou em Enviar não tira o foco do campo (senão o teclado fecha antes do toque valer)
      [rapidas, respEnviar].forEach((el) => el.addEventListener("mousedown", (e) => e.preventDefault()));
      // Toques no campo não passam o burburinho
      resp.addEventListener("pointerdown", (e) => e.stopPropagation());
      function pausar(sim) {
        if (sim === pausado) return;
        if (sim) { gasto += performance.now() - ini; pausado = true; som.pause(); }
        else { ini = performance.now(); pausado = false; tocar(); }
      }
      function proximo() {
        const g = grupos[gi];
        if (g && si < g.itens.length - 1) { si++; mostrar(); return; }
        if (gi < grupos.length - 1) { gi++; si = primeiroNaoVisto(grupos[gi]); mostrar(); return; }
        fechar();
      }
      function anterior() {
        if (si > 0) { si--; mostrar(); return; }
        if (gi > 0) { gi--; si = grupos[gi].itens.length - 1; mostrar(); return; }
        gasto = 0; ini = performance.now();
        try { som.currentTime = 0; } catch (e) {}
      }
      async function marcarVisto(s) {
        if (!est.eu || s.autor === est.eu.id || vistos.has(s.id)) return;
        vistos.add(s.id);
        const r = await sb.from("story_vistos").insert({ story: s.id, usuario: est.eu.id });
        if (r.error && r.error.code !== "23505") vistos.delete(s.id);
      }
      function abrir(autorId) {
        const k = grupos.findIndex((g) => g.perfil.id === autorId);
        if (k < 0) return;
        gi = k; si = primeiroNaoVisto(grupos[k]);
        d.showModal();
        document.documentElement.classList.add("sem-rolar");
        try { history.pushState({ story: 1 }, ""); comHistorico = true; } catch (e) { comHistorico = false; }
        $(".st-palco").focus({ preventScroll: true });
        mostrar();   // no mesmo toque: assim o celular deixa a música tocar
      }
      function fechar(peloVoltar) {
        if (!d.open) return;
        cancelAnimationFrame(raf);
        som.pause();
        d.close();
        document.documentElement.classList.remove("sem-rolar");
        if (comHistorico && !peloVoltar) { comHistorico = false; history.back(); }
        comHistorico = false;
        grupos.forEach(marcarGrupo);
        desenhar();
      }
      async function verQuemViu() {
        const s = atual(); if (!s) return;
        pausar(true);
        painel.querySelector("h2").textContent = "Quem viu";
        const corpo = painel.querySelector(".st-painel-corpo");
        corpo.innerHTML = '<p class="carregando">Carregando…</p>';
        painel.hidden = false;
        const r = await sb.from("story_vistos").select("usuario, visto_em, perfil:perfis!story_vistos_usuario_fkey(usuario,nome,foto_url)").eq("story", s.id).neq("usuario", s.autor).order("visto_em", { ascending: false }).limit(300);
        const lista = (r.data || []).filter((x) => x.perfil);
        const quemCurtiu = new Set();
        if (temCurtidas && s.total_curtidas) {
          const c = await sb.from("story_curtidas").select("usuario").eq("story", s.id).limit(1000);
          (c.data || []).forEach((x) => quemCurtiu.add(x.usuario));
        }
        if (s.total_curtidas) painel.querySelector("h2").textContent = `Quem viu · ${s.total_curtidas === 1 ? "1 curtida" : num(s.total_curtidas) + " curtidas"}`;
        // Quem curtiu aparece primeiro
        lista.sort((a, b) => quemCurtiu.has(b.usuario) - quemCurtiu.has(a.usuario));
        corpo.innerHTML = lista.length
          ? `<ul class="st-quem-viu">${lista.map((x) => `<li><a href="${linkPerfil(x.perfil.usuario)}">${avatar(x.perfil)}<span><b>${esc(x.perfil.nome)}</b><small>@${esc(x.perfil.usuario)} · ${tempo(x.visto_em)}</small></span>${quemCurtiu.has(x.usuario) ? `<i class="st-curtiu" aria-label="Curtiu">${ICO_CORACAO}</i>` : ""}</a></li>`).join("")}</ul>`
          : '<p class="st-ninguem">Ninguém viu este story ainda. Quando alguém ver, aparece aqui.</p>';
      }
      async function apagar() {
        const s = atual(); if (!s) return;
        pausar(true);
        if (!confirm("Apagar este burburinho? Ele some na hora para todo mundo.")) { pausar(false); return; }
        const r = await sb.from("stories").delete().eq("id", s.id);
        if (r.error) { toast(erroMsg(r.error)); pausar(false); return; }
        C.apagarFoto(s.foto_url);
        const g = grupos[gi];
        g.itens.splice(si, 1);
        toast("Burburinho apagado.");
        if (!g.itens.length) { grupos.splice(gi, 1); fechar(); return; }
        if (si >= g.itens.length) si = g.itens.length - 1;
        mostrar();
      }
      async function encerrarAdmin() {
        const s = atual(); if (!s) return;
        if (!confirm("Tirar este burburinho do ar? (moderação)")) { pausar(false); return; }
        const r = await sb.from("stories").update({ expira_em: new Date().toISOString() }).eq("id", s.id);
        if (r.error) { toast(erroMsg(r.error)); pausar(false); return; }
        grupos[gi].itens.splice(si, 1);
        if (!grupos[gi].itens.length) grupos.splice(gi, 1);
        toast("Burburinho retirado.");
        fechar();
      }
      function opcoes() {
        const s = atual(); if (!s) return;
        pausar(true);
        const meu = est.eu && s.autor === est.eu.id;
        const itens = [];
        if (meu) itens.push({ t: "Apagar burburinho", fn: apagar });
        else {
          itens.push({ t: "Ver perfil", fn: () => { const u = grupos[gi].perfil.usuario; fechar(); location.href = linkPerfil(u); } });
          itens.push({ t: "Denunciar", fn: () => { const autor = s.autor; fechar(); abrirDenuncia({ tipo: "perfil", id: autor }); } });
          if (est.admin) itens.push({ t: "Tirar do ar (moderação)", fn: encerrarAdmin });
        }
        painel.querySelector("h2").textContent = "Opções";
        painel.querySelector(".st-painel-corpo").innerHTML = `<ul class="st-opcoes">${itens.map((x, k) => `<li><button type="button" data-k="${k}">${esc(x.t)}</button></li>`).join("")}</ul>`;
        painel.querySelectorAll(".st-opcoes button").forEach((b) => b.addEventListener("click", () => { painel.hidden = true; itens[b.dataset.k].fn(); }));
        painel.hidden = false;
      }
      $(".st-fechar").addEventListener("click", () => fechar());
      $(".st-mais-op").addEventListener("click", opcoes);
      $(".st-vistos").addEventListener("click", verQuemViu);
      $(".st-apagar").addEventListener("click", apagar);
      curtirBtn.addEventListener("click", curtir);
      linkSt.addEventListener("click", () => pausar(true));
      $(".st-painel-fechar").addEventListener("click", () => { painel.hidden = true; pausar(false); });
      somBtn.addEventListener("click", () => {
        mudo = !mudo;
        try { localStorage.setItem("abano-st-mudo", mudo ? "1" : "0"); } catch (e) {}
        desenharSom(); tocar();
      });
      musica.addEventListener("click", () => pausar(true));
      d.addEventListener("cancel", (e) => { e.preventDefault(); fechar(); });
      d.addEventListener("keydown", (e) => {
        if (!painel.hidden || e.target.closest && e.target.closest(".st-responder")) return;
        if (e.key === "ArrowRight") proximo();
        else if (e.key === "ArrowLeft") anterior();
        else if (e.key === " ") { e.preventDefault(); pausar(!pausado); }
      });
      window.addEventListener("popstate", () => { if (d.open) fechar(true); });
      document.addEventListener("visibilitychange", () => { if (d.open && painel.hidden && !resp.contains(document.activeElement)) pausar(document.hidden); });
      // Tocar à esquerda volta, à direita avança; segurar pausa; arrastar para baixo fecha
      let toque = null;
      d.querySelectorAll(".st-zona").forEach((z) => {
        const ir = () => (z.classList.contains("st-ant") ? anterior() : proximo());
        z.addEventListener("pointerdown", (e) => { toque = { t: Date.now(), y: e.clientY }; pausar(true); });
        z.addEventListener("pointerup", (e) => {
          if (!toque) return;
          const dy = e.clientY - toque.y, rapido = Date.now() - toque.t < 260;
          toque = null;
          if (dy > 90) { fechar(); return; }
          if (rapido) { ir(); return; }
          pausar(false);
        });
        z.addEventListener("pointercancel", () => { toque = null; pausar(false); });
        z.addEventListener("click", (e) => { if (e.detail === 0) ir(); });   // pelo teclado
      });
      return { abrir };
    })();

    // ----- Postar um burburinho: o editor fica em burburinho-editor.js -----
    // Ele devolve UMA imagem pronta (fotos, textos, figurinhas, ajustes e filtros já juntos) e a música escolhida.
    const criar = {
      abrir() {
        if (!window.abanoBurburinho) { toast("O editor ainda está carregando. Tente de novo em instantes."); return; }
        window.abanoBurburinho.abrir({
          aoPublicar: async (blob, m, extra) => {
            if (!est.eu) return "Entre na sua conta para publicar.";
            let url;
            try { url = await C.enviarFoto(est.eu.id, "story", blob); }
            catch (e) { return e.message || "Não deu para enviar a foto. Tente de novo."; }
            const dados = {
              autor: est.eu.id, foto_url: url, texto: null,
              musica_titulo: m ? m.titulo : null, musica_artista: m ? m.artista : null, musica_capa: m ? m.capa : null,
              musica_previa: m ? m.previa : null, musica_link: m ? m.link : null,
              ...(extra && extra.link ? { link_url: extra.link } : {}),
              ...(extra && extra.link && extra.area ? { link_area: extra.area } : {})
            };
            let r = await sb.from("stories").insert(dados);
            // Banco ainda sem o lugar do link: publica mesmo assim (o link vira o botão de baixo)
            if (r.error && dados.link_area && /link_area/.test(r.error.message || "")) { delete dados.link_area; r = await sb.from("stories").insert(dados); }
            if (r.error) { C.apagarFoto(url); return /10 stories/.test(r.error.message || "") ? "Você já postou 10 burburinhos hoje. Espere alguns deixarem de aparecer para postar mais." : erroMsg(r.error); }
            toast("Burburinho publicado! Ele fica no ar por 24 horas.");
            await carregar();
            desenhar();
            return null;
          }
        });
      }
    };

    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-st]");
      if (!b) return;
      if (b.dataset.st === "novo") { if (exigir({ tipo: "publicar" })) criar.abrir(); return; }
      if (b.dataset.st === "ver") ver.abrir(b.dataset.autor);
      if (b.dataset.st === "todos") { const eu = est.eu ? est.eu.id : null; const g = grupos.find((x) => x.perfil.id !== eu && !x.visto) || grupos.find((x) => x.perfil.id !== eu); if (g) ver.abrir(g.perfil.id); }
    });
    // ----- No perfil: a foto ganha o anel quando a pessoa tem burburinho no ar.
    // Tocar na foto mostra as duas opções: ver o burburinho ou ver a foto de perfil.
    async function noPerfil(u, caixa) {
      if (!caixa || !u) return;
      try { await carregar(); } catch (e) { return; }
      const g = grupos.find((x) => x.perfil.id === u.id);
      if (!g || !caixa.isConnected) return;
      caixa.classList.add("com-bb", g.visto ? "bb-visto" : "bb-novo");
      let alvo = caixa.querySelector(".perfil-foto-ampliar");
      const foto = alvo ? alvo.dataset.fotoC : null;
      if (alvo) { alvo.removeAttribute("data-foto-c"); alvo.style.cursor = "pointer"; }
      else {
        const av = caixa.querySelector(".av");
        if (!av) return;
        alvo = document.createElement("button"); alvo.type = "button"; alvo.className = "perfil-foto-ampliar"; alvo.style.cursor = "pointer";
        av.replaceWith(alvo); alvo.appendChild(av);
      }
      alvo.setAttribute("aria-label", "Ver o burburinho de " + u.nome);
      alvo.setAttribute("aria-haspopup", foto ? "menu" : "dialog");
      let menu = null;
      const fecharMenu = () => { if (menu) { menu.remove(); menu = null; alvo.setAttribute("aria-expanded", "false"); } };
      alvo.addEventListener("click", (e) => {
        e.preventDefault(); e.stopPropagation();
        if (!foto) { ver.abrir(u.id); return; }
        if (menu) { fecharMenu(); return; }
        menu = document.createElement("div");
        menu.className = "bb-perfil-menu"; menu.setAttribute("role", "menu");
        menu.innerHTML = `<button type="button" role="menuitem" data-bbp="ver"><span class="bb-perfil-ico">${ICO_PATA}</span>Ver burburinho</button><button type="button" role="menuitem" data-bbp="foto"><span class="bb-perfil-ico foto"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg></span>Ver foto de perfil</button>`;
        caixa.appendChild(menu); alvo.setAttribute("aria-expanded", "true");
        menu.querySelector("button").focus();
        menu.addEventListener("click", (ev) => {
          const b = ev.target.closest("[data-bbp]"); if (!b) return;
          ev.stopPropagation(); fecharMenu();
          if (b.dataset.bbp === "ver") ver.abrir(u.id); else galeria.abrir([foto], 0, u.nome);
        });
      });
      document.addEventListener("click", (e) => { if (menu && !menu.contains(e.target)) fecharMenu(); });
      document.addEventListener("keydown", (e) => { if (menu && e.key === "Escape") { fecharMenu(); alvo.focus(); } });
    }
    return { faixa, noPerfil };
  })();

  const ABAS = [["recentes", "Mais recentes"], ["seguindo", "Seguindo"], ["perguntas", "Perguntas"], ["em-alta", "Em alta"]];
  const ICONE_ABA = {
    recentes: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    seguindo: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M15.5 5.2a3 3 0 0 1 0 5.6M17.5 14.4A6 6 0 0 1 21 20"/>',
    perguntas: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.3 2.4c-.5.2-.8.6-.8 1.1V14M12 17h.01"/>',
    "em-alta": '<path d="m3 17 6-6 4 4 8-8"/><path d="M15.5 7H21v5.5"/>'
  };

  function telaFeed() {
    let f = q.get("f") || "recentes";
    if (f === "para-voce") f = "em-alta";
    if (!ABAS.some((a) => a[0] === f)) f = "recentes";
    definirMeta(f === "perguntas" ? "Perguntas e respostas | Comunidade Abanô" : "Comunidade Abanô | Tutores de cães, gatos e outros pets",
      "Um espaço para compartilhar experiências, conhecer outros tutores e descobrir o universo pet.", "comunidade/" + (f === "perguntas" ? "?f=perguntas" : ""));
    centro.innerHTML = `${f === "recentes" ? "" : voltar("comunidade/")}
      <section class="com-capa">
        <h1>Comunidade <span>Abanô</span></h1>
        <p>Um espaço para compartilhar experiências, conhecer outros tutores e descobrir o universo pet.</p>
        <span class="capa-pets" aria-hidden="true"><img src="imagens/comunidade-trio.webp" width="760" height="585" alt=""></span>
      </section>
      <div id="stories-faixa"></div>
      ${caixaPublicar()}
      ${f === "recentes" || f === "em-alta" ? '<div id="niver-hoje"></div>' : ""}
      <nav class="abas-feed" aria-label="Filtros do feed">
        ${ABAS.map(([v, t]) => `<a href="comunidade/${v === "recentes" ? "" : "?f=" + v}"${v === f ? ' aria-current="page"' : ""}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONE_ABA[v]}</svg>${t}</a>`).join("")}
      </nav>
      ${f === "recentes" || f === "em-alta" ? '<div id="feed-fixados"></div>' : ""}
      <div id="feed"></div>`;
    const feed = document.getElementById("feed");
    if (f === "seguindo" && !est.eu) {
      feed.innerHTML = vazio("Veja quem você segue", "Entre na sua conta para ver as publicações dos tutores que você acompanha.", '<button type="button" class="btn" data-acao="seguir-login">Entrar</button>');
      feed.querySelector("button").addEventListener("click", () => abrirLogin({ tipo: "seguir" }));
      return;
    }
    const vazios = {
      "em-alta": vazio("A comunidade está começando", "Ainda não há publicações. Que tal ser o primeiro a compartilhar uma foto ou uma história do seu pet?"),
      "recentes": vazio("A comunidade está começando", "Ainda não há publicações. Que tal ser o primeiro?"),
      "perguntas": vazio("Nenhuma pergunta ainda", "Tem uma dúvida sobre rotina, alimentação ou comportamento? Pergunte para a comunidade."),
      "seguindo": vazio("Nada por aqui ainda", "Você ainda não segue ninguém, ou quem você segue não publicou. Visite perfis e toque em Seguir.")
    };
    aniversariantesHoje();
    stories.faixa();
    const topo = document.getElementById("feed-fixados");
    const l = lista(feed, { tipo: f, fixados: topo ? mostrarFixados(topo) : null }, vazios[f]);
    ligarPublicar((p) => { if (f !== "seguindo" && (f !== "perguntas" || p.tipo === "pergunta")) l.inserirNoTopo(p); });
  }

  // Faixa "Aniversariantes de hoje": pets cujo tutor deixou aparecer (a data de nascimento fica privada)
  async function aniversariantesHoje() {
    const caixa = document.getElementById("niver-hoje"); if (!caixa) return;
    const r = await sb.rpc("aniversariantes_hoje");
    if (r.error || !r.data || !r.data.length || !caixa.isConnected) return;
    caixa.innerHTML = `<section class="niver-faixa" aria-labelledby="niver-t">
      <h2 id="niver-t"><span aria-hidden="true">🎂</span> Aniversariantes de hoje</h2>
      <ul>${r.data.map((p) => {
        const foto = p.foto_url && String(p.foto_url).indexOf(PASTA_FOTOS) === 0 ? `<img src="${esc(p.foto_url)}" alt="" loading="lazy">` : `<span>${esc(String(p.nome).charAt(0).toUpperCase())}</span>`;
        return `<li><a href="${linkPerfil(p.tutor_usuario)}"><span class="niver-foto">${foto}</span><b>${esc(p.nome)}</b><small>${p.anos} ${p.anos === 1 ? "aninho" : "anos"} hoje</small><small class="niver-tutor">@${esc(p.tutor_usuario)}</small></a></li>`;
      }).join("")}</ul></section>`;
  }

  const resumoPost = (p) => (p.texto || (p.tipo === "foto" ? "Foto" : "Vídeo") + " de " + p.perfil.nome).replace(/\s+/g, " ");
  // Dados estruturados para buscadores. Sai uma vez com o post e de novo quando os comentários carregam
  // (o Google pede o campo "comment" sempre que a publicação tem comentários).
  function dadosEstruturados(p, comentarios) {
    const site = "https://abano.com.br/";
    const pessoa = (x) => ({ "@type": "Person", "name": x.nome, "url": site + linkPerfil(x.usuario) });
    const contador = (acao, n) => ({ "@type": "InteractionCounter", "interactionType": "https://schema.org/" + acao, "userInteractionCount": n || 0 });
    const validos = comentarios.filter((c) => c.perfil && (c.texto || c.foto || c.gif));
    const ids = new Set(validos.map((c) => c.id));
    const comentario = (c) => {
      const d = { "@type": "Comment", "datePublished": c.criado_em, "url": site + linkPost(p.id) + "#c-" + c.id, "author": pessoa(c.perfil), "interactionStatistic": contador("LikeAction", c.total_curtidas) };
      if (c.texto) d.text = c.texto;
      if (c.foto && String(c.foto).indexOf(PASTA_FOTOS) === 0) d.image = c.foto;
      else if (c.gif && GIF_OK.test(c.gif)) d.image = c.gif;
      const respostas = validos.filter((x) => x.resposta_a === c.id).map(comentario);
      if (respostas.length) d.comment = respostas;
      return d;
    };
    const resumo = resumoPost(p);
    const dados = { "@context": "https://schema.org", "@type": "DiscussionForumPosting", "headline": resumo.slice(0, 110), "text": p.texto || "", "datePublished": p.criado_em, "url": site + linkPost(p.id), "author": pessoa(p.perfil), "interactionStatistic": [contador("LikeAction", p.total_curtidas), contador("CommentAction", p.total_comentarios)] };
    const raiz = validos.filter((c) => !c.resposta_a || !ids.has(c.resposta_a)).map(comentario);
    if (raiz.length) dados.comment = raiz;
    let ld = document.getElementById("ld-post");
    if (!ld) { ld = document.createElement("script"); ld.type = "application/ld+json"; ld.id = "ld-post"; document.head.appendChild(ld); }
    ld.textContent = JSON.stringify(dados);
  }
  async function telaPost(id) {
    centro.innerHTML = '<p class="carregando">Carregando…</p>';
    const r = await sb.from("posts").select(SEL).eq("id", id).maybeSingle();
    if (r.error || !r.data) {
      definirMeta("Publicação não encontrada | Comunidade Abanô", null, "comunidade/");
      centro.innerHTML = voltar("comunidade/") + vazio("Publicação não encontrada", "Ela pode ter sido apagada pelo autor.", '<a class="btn" href="comunidade/">Voltar para a Comunidade</a>');
      return;
    }
    const p = r.data;
    if (q.get("marcado") && p.clube && est.eu && !est.admin && !est.clubes.has(p.clube) && p.autor !== est.eu.id) { portaDoClube(p); return; }
    await carregarMeusEstados([p]);
    const resumo = resumoPost(p);
    definirMeta(resumo.slice(0, 60) + (resumo.length > 60 ? "…" : "") + " | Comunidade Abanô", resumo.slice(0, 155), linkPost(p.id));
    centro.innerHTML = `
      ${voltar("comunidade/")}
      <div class="ver-post">${cartao(p, true)}</div>
      ${secaoComentarios(p)}`;
    dadosEstruturados(p, []);

    ligarComentarios(p);
    if (location.hash === "#comentarios") setTimeout(() => document.getElementById("comentarios").scrollIntoView(), 50);
  }
  function portaDoClube(p) {
    const nome = (p.clube_info && p.clube_info.nome) || nomeClube(p.clube), quem = p.perfil || {};
    definirMeta("Você foi marcado no clube " + nome + " | Comunidade Abanô", null, linkPost(p.id));
    centro.innerHTML = `${voltar("comunidade/")}
      <section class="porta-clube" data-clube="${esc(p.clube)}">
        <span class="vazio-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.6"/><path d="M15.6 12v1.4a2.6 2.6 0 0 0 5.2 0V12a8.8 8.8 0 1 0-3.5 7"/></svg></span>
        <h1>Você foi marcado no clube ${esc(nome)}</h1>
        <p><b>${esc(quem.nome || "Um tutor")}</b> marcou você numa conversa do clube. Participe do clube para ver a publicação e responder.</p>
        <div class="porta-botoes"><button type="button" class="btn" data-acao="participar" data-id="${esc(p.clube)}" aria-pressed="false">Participar do clube</button><a class="btn btn-sec" href="${linkClube(p.clube)}">Conhecer o clube</a></div>
      </section>`;
  }
  // Seção de comentários (lista + campo de comentar), usada na página do post
  function secaoComentarios(p) {
    const pergunta = p.tipo === "pergunta";
    return `<section class="comentarios" id="comentarios" aria-label="${pergunta ? "Respostas" : "Comentários"}">
        <div class="coment-cab"><h2>${pergunta ? "Respostas" : "Comentários"} <small id="num-coment">${p.total_comentarios ? "(" + num(p.total_comentarios) + ")" : ""}</small></h2>
          <label class="ordem-coment"><span class="sr">Ordenar ${pergunta ? "respostas" : "comentários"}</span><select id="ordem-coment">${ORDENS_C.map(([v, t]) => `<option value="${v}"${v === ordemC ? " selected" : ""}>${t}</option>`).join("")}</select></label></div>
        <ol class="lista-comentarios" id="lista-comentarios" data-lista-c="${esc(p.id)}"><li class="carregando">Carregando…</li></ol>
        ${foraDoClube(p)
          ? `<button type="button" class="compor-fake" id="comentar-login">${avatar(est.eu)}<span>Participe do clube para ${pergunta ? "responder" : "comentar"}</span></button>`
          : est.eu && est.eu.aceitou
          ? `<form class="comentar" id="form-comentar" novalidate>${avatar(est.eu)}<label class="sr" for="comentario-texto">${pergunta ? "Sua resposta" : "Seu comentário"}</label><textarea id="comentario-texto" maxlength="2000" rows="1" placeholder="${pergunta ? "Escreva uma resposta…" : "Escreva um comentário…"}"></textarea>${barraFmt("comentario-texto")}${previaAnexo("Foto ou GIF escolhido para o comentário")}<div class="comentar-acoes">${botoesAnexo("ao comentário")}<button type="submit" class="btn">${pergunta ? "Responder" : "Publicar"}</button></div><p class="aviso-conta" id="comentar-aviso" role="alert" hidden></p></form>`
          : `<button type="button" class="compor-fake" id="comentar-login">${avatar(null)}<span>${pergunta ? "Entre para responder" : "Entre para comentar"}</span></button>`}
      </section>`;
  }
  function ligarComentarios(p) {
    const lb = document.getElementById("comentar-login");
    if (lb) lb.addEventListener("click", () => { if (exigir({ tipo: "comentar", id: p.id })) liberadoNoClube(p); });
    carregarComentarios(p, document.getElementById("lista-comentarios"));
    const f = document.getElementById("form-comentar");
    if (!f) return;
    const ta = f.querySelector("textarea"), av = document.getElementById("comentar-aviso");
    ta.addEventListener("input", () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 160) + "px"; });
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(hover: hover)").matches) { e.preventDefault(); f.requestSubmit(); } });
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const texto = ta.value.trim();
      av.hidden = true;
      if (!texto && !f._foto && !f._gif) { ta.focus(); return; }
      if (pareceVenda(texto)) { av.textContent = "Venda de animais não é permitida na Comunidade Abanô."; av.hidden = false; return; }
      const b = f.querySelector("button[type=submit]"); b.disabled = true;
      let anexo;
      try { anexo = await subirAnexo(f); }
      catch (err) { b.disabled = false; av.textContent = err.message || "Não deu para enviar a foto. Tente de novo."; av.hidden = false; return; }
      const r2 = await sb.from("comentarios").insert(Object.assign({ post: p.id, autor: est.eu.id, texto: texto }, anexo)).select("*, perfil:perfis!comentarios_autor_fkey(id,usuario,nome,foto_url)").single();
      b.disabled = false;
      if (r2.error) { if (anexo.foto) C.apagarFoto(anexo.foto); av.textContent = erroAnexo(r2, anexo) || erroMsg(r2.error); av.hidden = false; return; }
      ta.value = ""; ta.style.height = ""; tirarFotoResposta(f);
      p.total_comentarios = (p.total_comentarios || 0) + 1;
      const ol = document.getElementById("lista-comentarios");
      if (ol.querySelector(".vazio-c")) ol.innerHTML = "";
      if (ol._comentarios) ol._comentarios.push(r2.data);
      const noTopo = ordemC === "recentes";
      ol.insertAdjacentHTML(noTopo ? "afterbegin" : "beforeend", conversa(r2.data, new Map(), p));
      (noTopo ? ol.firstElementChild : ol.lastElementChild).scrollIntoView({ block: "nearest" });
      atualizarNumComentarios(p);
    });
  }

  // ---------- Janela simples por cima da página (membros do clube, avisos) ----------
  function janelaSimples(titulo, aoFechar) {
    const d = document.createElement("dialog");
    d.className = "janela-coment janela-simples";
    d.setAttribute("aria-label", titulo);
    d.innerHTML = `<div class="jc-caixa"><div class="jc-topo"><span class="jc-pega" aria-hidden="true"></span><h2 class="js-titulo">${esc(titulo)}</h2><button type="button" class="jc-fechar" aria-label="Fechar">&times;</button></div><div class="jc-corpo"><p class="carregando">Carregando…</p></div></div>`;
    document.body.appendChild(d);
    const fechar = () => { if (!d.open) return; if (aoFechar) aoFechar(); d.close(); d.remove(); document.documentElement.classList.remove("sem-rolar"); };
    d.querySelector(".jc-fechar").addEventListener("click", fechar);
    d.addEventListener("cancel", (e) => { e.preventDefault(); fechar(); });
    d.addEventListener("click", (e) => { if (e.target === d) fechar(); });
    d.showModal();
    document.documentElement.classList.add("sem-rolar");
    return { d, corpo: d.querySelector(".jc-corpo"), fechar, aberta: () => d.open };
  }
  // Clubes: qualquer pessoa vê as publicações; curtir, comentar e votar é só para quem participa do clube
  const foraDoClube = (p) => !!(p && p.clube && est.eu && !est.admin && !est.clubes.has(p.clube) && p.autor !== est.eu.id);
  function pedirClube(p) {
    const nome = nomesClubes[p.clube] || "do clube";
    const j = janelaSimples("Participe do clube para interagir");
    j.d.classList.add("janela-pedir-clube");
    j.corpo.innerHTML = `<p class="pedir-clube-txt">As publicações de ${esc(nome)} são abertas para todo mundo ver. Para curtir, comentar e responder, participe do clube.</p>
      <div class="porta-botoes"><button type="button" class="btn" data-pedir-participar>Participar do clube</button><button type="button" class="btn btn-sec" data-pedir-fechar>Agora não</button></div>`;
    j.corpo.querySelector("[data-pedir-fechar]").addEventListener("click", j.fechar);
    j.corpo.querySelector("[data-pedir-participar]").addEventListener("click", async () => { j.fechar(); if (!est.clubes.has(p.clube)) await acoes.participar(p.clube);
      if (est.clubes.has(p.clube)) trocarCamposComentario(p.clube);
    });
  }
  // Troca o "Participe do clube para comentar" pelo campo de comentar (ou vice-versa) nos posts do clube
  function trocarCamposComentario(clube) {
    est.posts.forEach((x, id) => {
      if (x.clube !== clube) return;
      atualizarCartao(id);
      document.querySelectorAll(`[data-coment="${id}"] > .coment-rapido`).forEach((velho) => {
        const tmp = document.createElement("div"); tmp.innerHTML = blocoComentarios(x);
        const campo = tmp.querySelector(":scope > .post-coment > .coment-rapido");
        if (campo) velho.replaceWith(campo);
      });
    });
  }
  // true quando pode seguir; senão mostra o convite do clube
  const liberadoNoClube = (p) => { if (foraDoClube(p)) { pedirClube(p); return false; } return true; };
  function avisoSeguir(perfilId, usuario) {
    const j = janelaSimples("Siga para conversar");
    const sigo = est.seguindo.has(perfilId);
    j.corpo.innerHTML = `<div class="aviso-seguir"><span class="vazio-ico" aria-hidden="true">${ICONE.mensagem}</span>
      <p>Para iniciar uma conversa, você precisa seguir ${usuario ? "<b>@" + esc(usuario) + "</b>" : "este tutor"}. Assim, as mensagens chegam só de quem você escolheu acompanhar.</p>
      <div class="aviso-seguir-botoes"><button type="button" class="btn${sigo ? " btn-sec" : ""}" data-acao="seguir" data-id="${esc(perfilId)}" aria-pressed="${sigo}">${sigo ? "Seguindo" : "Seguir"}</button>
      <button type="button" class="btn btn-sec" id="aviso-seguir-conversar">Iniciar conversa</button></div></div>`;
    j.corpo.querySelector("#aviso-seguir-conversar").addEventListener("click", () => {
      if (!est.seguindo.has(perfilId)) { toast("Toque em Seguir primeiro."); return; }
      j.fechar(); acoes.mensagem(perfilId, null, { dataset: { usuario } });
    });
  }

  // ---------- Comentários abertos no próprio feed ----------
  async function abrirTodosComentarios(caixa, focar) {
    const p = est.posts.get(caixa.dataset.coment); if (!p) return;
    const ver = caixa.querySelector(":scope > .ver-coment"), ol = caixa.querySelector(":scope > [data-lista-c]");
    if (ver && !ver.disabled) {
      ver.disabled = true; ver.textContent = "Carregando…";
      const ok = await carregarComentarios(p, ol);
      if (ok) ver.remove(); else { ver.disabled = false; ver.textContent = textoVerTodos(p); }
    }
    if (focar) {
      const campo = caixa.querySelector(".coment-rapido textarea") || caixa.querySelector(".coment-login");
      if (campo) { campo.focus({ preventScroll: true }); campo.scrollIntoView({ block: "center", behavior: "smooth" }); }
    }
  }
  document.addEventListener("click", (e) => {
    const v = e.target.closest("[data-ver-coment]");
    if (v) { abrirTodosComentarios(v.closest("[data-coment]"), false); return; }
    const a = e.target.closest("[data-abrir-coment]");
    if (!a || e.metaKey || e.ctrlKey || a.closest(".ver-post")) return;
    const caixa = a.closest("[data-post]") && a.closest("[data-post]").querySelector(":scope > [data-coment]");
    if (!caixa) return;
    e.preventDefault();
    abrirTodosComentarios(caixa, true);
  });

  // ---------- Comentários: curtir, responder e conversas (respostas num nível só) ----------
  const CORACAO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-8-4.9-8-10.6A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.9c0 5.7-8 10.6-8 10.6z"/></svg>';
  const comCurtidos = new Set();
  const textosComentarios = new Map();
  function itemComentario(c, p, resposta, extra) {
    const a = c.perfil || {};
    textosComentarios.set(c.id, c.texto);
    const posso = est.eu && (c.autor === est.eu.id || p.autor === est.eu.id);
    const meu = est.eu && c.autor === est.eu.id;
    const curti = comCurtidos.has(c.id), n = c.total_curtidas || 0;
    const foto = c.foto && String(c.foto).indexOf(PASTA_FOTOS) === 0 ? c.foto : null;
    const gif = c.gif && GIF_OK.test(c.gif) ? c.gif : null;
    return `<li class="comentario${resposta ? " resposta" : ""}" data-comentario="${esc(c.id)}" data-autor="${esc(c.autor)}" data-usuario="${esc(a.usuario)}"${foto ? ` data-foto="${esc(foto)}"` : ""}>
      <a href="${linkPerfil(a.usuario)}" class="c-av" tabindex="-1" aria-hidden="true">${avatar(a)}</a>
      <div class="c-corpo">
        <div class="c-linha"><div class="c-balao"><p class="c-cab"><a class="c-nome" href="${linkPerfil(a.usuario)}" draggable="false">${esc(a.nome || "Tutor")}</a><time datetime="${esc(c.criado_em)}">${tempo(c.criado_em)}</time>${c.editado_em ? '<span class="c-editado">editado</span>' : ""}</p>
          <p class="c-txt"${c.texto ? "" : " hidden"}>${textoComMencao(c.texto)}</p>
          ${foto ? `<a class="c-foto" href="${esc(foto)}" data-foto-c="${esc(foto)}" data-nome="${esc(a.nome || "")}" aria-label="Ver a foto do comentário em tela cheia"><img src="${esc(foto)}" alt="Foto enviada por ${esc(a.nome || "Tutor")}" loading="lazy" decoding="async"></a>` : ""}
          ${gif ? `<span class="c-gif"><img src="${esc(gif)}" alt="GIF enviado por ${esc(a.nome || "Tutor")}" loading="lazy" decoding="async"><small>via GIPHY</small></span>` : ""}
          </div>
          <button type="button" class="c-curtir c-coracao${curti ? " ativa" : ""}" data-c="${esc(c.id)}" aria-pressed="${curti}" aria-label="${curti ? "Descurtir" : "Curtir"}${n ? " · " + plural(n, "curtida", "curtidas") : ""}">${CORACAO}<span class="c-num">${n ? num(n) : ""}</span></button></div>
        ${extra && extra.fio ? extra.fio : ""}
        <div class="c-meta"><button type="button" class="c-responder" data-c="${esc(c.id)}" data-pai="${esc(resposta ? (c.resposta_a || c.id) : c.id)}">Responder</button>
          <span class="c-mais-caixa"><button type="button" class="c-mais" data-c="${esc(c.id)}" aria-label="Mais ações do comentário" aria-expanded="false">${ICONE.mais}</button>
          <div class="c-menu" hidden>${meu ? `<button type="button" class="c-editar" data-c="${esc(c.id)}">Editar</button>` : ""}${posso ? `<button type="button" class="c-apagar" data-c="${esc(c.id)}">Excluir</button>` : ""}${meu ? "" : `<button type="button" class="c-denunciar" data-c="${esc(c.id)}">Denunciar</button>`}</div></span></div>
        ${extra ? (typeof extra === "string" ? extra : extra.lista || "") : ""}
      </div>
    </li>`;
  }
  // "@usuario" no começo da resposta vira link para o perfil
  function textoComMencao(t) { return comMencoes(fmt(t || "")); }
  // Pílula "2 respostas": mostra quantas respostas a conversa tem e abre/fecha a conversa
  const ICO_RESP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 7 4.5 12l5 5"/><path d="M4.5 12h9a6 6 0 0 1 6 6v.5"/></svg>';
  const ICO_SETA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>';
  const pilulaFio = (id, n, aberto) => n ? `<button type="button" class="c-fio" data-fio="${esc(id)}" aria-expanded="${aberto}">${ICO_RESP}<span>${plural(n, "resposta", "respostas")}</span>${ICO_SETA}</button>` : "";
  function conversa(c, respostas, p, total, mais) {
    const filhas = respostas.get(c.id) || [];
    const n = Math.max(total || 0, filhas.length);
    const verMais = mais ? `<li class="c-ver-mais"><button type="button" class="link-botao" data-ver-resp="${esc(c.id)}">Ver ${mais > 1 ? "mais " + mais + " respostas" : "mais 1 resposta"}</button></li>` : "";
    // As respostas começam recolhidas: só abrem ao tocar em "X respostas", ao responder ou vindo de um aviso
    return itemComentario(c, p, false, { fio: pilulaFio(c.id, n, false), lista: `<ol class="c-respostas" data-respostas="${esc(c.id)}"${n ? " hidden" : ""}>${verMais}${filhas.map((r) => itemComentario(r, p, true)).join("")}</ol>` });
  }
  // Atualiza a pílula depois de responder ou apagar uma resposta
  function atualizarFio(liRaiz) {
    if (!liRaiz) return;
    const ol = liRaiz.querySelector(":scope > .c-corpo > .c-respostas");
    const n = ol ? ol.querySelectorAll(":scope > .comentario").length + (Number(ol.dataset.escondidas) || 0) : 0;
    const velha = liRaiz.querySelector(":scope > .c-corpo > .c-fio");
    const html = pilulaFio(liRaiz.dataset.comentario, n, true);
    if (velha) { if (html) velha.outerHTML = html; else velha.remove(); }
    else if (html) liRaiz.querySelector(":scope > .c-corpo > .c-linha").insertAdjacentHTML("afterend", html);
    if (ol) ol.hidden = false;
  }
  // Quais destes comentários eu já curti
  async function lerMinhasCurtidasC(lista) {
    if (!est.eu || !lista.length) return;
    const k = await sb.from("curtidas_comentarios").select("comentario").eq("usuario", est.eu.id).in("comentario", lista.map((c) => c.id));
    if (!k.error) (k.data || []).forEach((x) => comCurtidos.add(x.comentario));
  }
  async function carregarComentarios(p, ol) {
    const r = await sb.from("comentarios").select("*, perfil:perfis!comentarios_autor_fkey(id,usuario,nome,foto_url)").eq("post", p.id).order("criado_em").limit(500);
    if (r.error) {
      if (ol.id === "lista-comentarios") ol.innerHTML = `<li class="vazio-c">Não deu para carregar. ${esc(erroMsg(r.error))}</li>`;
      else toast(erroMsg(r.error));
      return false;
    }
    const todos = (r.data || []).filter((c) => !est.bloqueados.has(c.autor));
    await lerMinhasCurtidasC(todos);
    ol._comentarios = todos;
    desenharComentarios(p, ol);
    if (ol.id === "lista-comentarios") dadosEstruturados(p, todos);
    irAoComentario(ol);
    return true;
  }
  // Ordem das conversas: mais recentes, mais curtidas (contando as respostas) ou mais antigas.
  // As respostas dentro de cada conversa ficam sempre na ordem em que foram escritas.
  const ORDENS_C = [["recentes", "Mais recentes"], ["curtidos", "Mais curtidos"], ["antigos", "Mais antigos"]];
  let ordemC = "recentes";
  try { const o = localStorage.getItem("abano-ordem-coment"); if (ORDENS_C.some((x) => x[0] === o)) ordemC = o; } catch (e) {}
  function desenharComentarios(p, ol) {
    const todos = ol._comentarios || [];
    const ids = new Set(todos.map((c) => c.id));
    const respostas = new Map();
    const raiz = todos.filter((c) => {
      if (c.resposta_a && ids.has(c.resposta_a)) { const l = respostas.get(c.resposta_a) || []; l.push(c); respostas.set(c.resposta_a, l); return false; }
      return true;
    });
    const pontos = (c) => (c.total_curtidas || 0) + (respostas.get(c.id) || []).reduce((s, x) => s + 1 + (x.total_curtidas || 0), 0);
    const ordem = ol.id === "lista-comentarios" ? ordemC : "antigos";
    if (ordem === "recentes") raiz.reverse();
    else if (ordem === "curtidos") raiz.sort((a, b) => pontos(b) - pontos(a) || (a.criado_em < b.criado_em ? 1 : -1));
    ol.innerHTML = raiz.length ? raiz.map((c) => conversa(c, respostas, p)).join("") : (ol.id === "lista-comentarios" ? `<li class="vazio-c">${p.tipo === "pergunta" ? "Ninguém respondeu ainda. Compartilhe sua experiência!" : "Ainda sem comentários. Comece a conversa!"}</li>` : "");
  }
  // Veio de um aviso do sino ("respondeu seu comentário"): rola até a conversa e destaca
  function irAoComentario(ol) {
    const m = /^#c-([0-9a-f-]{36})$/i.exec(location.hash || "");
    if (!m) return;
    const li = ol.querySelector(`[data-comentario="${m[1]}"]`);
    if (!li) return;
    const raiz = li.closest(".c-respostas") ? li.closest(".c-respostas").closest(".comentario") : li;
    const lista = raiz.querySelector(":scope > .c-corpo > .c-respostas"); if (lista) lista.hidden = false;
    const pil = raiz.querySelector(":scope > .c-corpo > .c-fio"); if (pil) pil.setAttribute("aria-expanded", "true");
    setTimeout(() => { li.scrollIntoView({ block: "center" }); li.classList.add("c-destaque"); setTimeout(() => li.classList.remove("c-destaque"), 2600); }, 120);
  }
  const postDaLista = (el) => { const l = el.closest("[data-lista-c]"); return l ? est.posts.get(l.dataset.listaC) : null; };
  const fecharMenusC = (exceto) => document.querySelectorAll(".c-menu:not([hidden])").forEach((m) => { if (m !== exceto) { m.hidden = true; const b = m.parentElement.querySelector(".c-mais"); if (b) b.setAttribute("aria-expanded", "false"); } });
  document.addEventListener("click", async (e) => {
    const mais = e.target.closest(".c-mais");
    if (mais) {
      const menu = mais.parentElement.querySelector(".c-menu");
      fecharMenusC(menu);
      menu.hidden = !menu.hidden; mais.setAttribute("aria-expanded", String(!menu.hidden));
      return;
    }
    if (!e.target.closest(".c-menu")) fecharMenusC();
    else setTimeout(() => fecharMenusC(), 0);
    const fio = e.target.closest(".c-fio");
    if (fio) {
      const lista = fio.closest(".comentario").querySelector(":scope > .c-corpo > .c-respostas");
      const abrir = fio.getAttribute("aria-expanded") !== "true";
      fio.setAttribute("aria-expanded", String(abrir));
      if (lista) lista.hidden = !abrir;
      const f = fio.closest(".comentario").querySelector(":scope > .c-corpo > .form-resposta"); if (f && !abrir) f.remove();
      return;
    }
    const vm = e.target.closest("[data-ver-resp]");
    if (vm) {
      const ol = vm.closest("[data-lista-c]"), p = ol && est.posts.get(ol.dataset.listaC);
      if (!p) return;
      vm.disabled = true; vm.textContent = "Carregando…";
      const ok = await carregarComentarios(p, ol);
      if (ok) { const ver = ol.parentElement.querySelector(":scope > .ver-coment"); if (ver) ver.remove(); }
      else { vm.disabled = false; vm.textContent = "Ver mais respostas"; }
      return;
    }
  });
  document.addEventListener("change", (e) => {
    const sel = e.target.closest("#ordem-coment"); if (!sel) return;
    ordemC = sel.value;
    try { localStorage.setItem("abano-ordem-coment", ordemC); } catch (er) {}
    const ol = document.getElementById("lista-comentarios"), p = ol && est.posts.get(ol.dataset.listaC);
    if (p && ol._comentarios) desenharComentarios(p, ol);
  });
  document.addEventListener("click", async (e) => {
    const alvo = e.target.closest(".c-denunciar, .c-curtir, .c-responder, .c-editar, [data-cancelar-c], .c-apagar");
    if (!alvo) return;
    const p = postDaLista(alvo); if (!p) return;
    if (alvo.matches(".c-denunciar")) { abrirDenuncia({ tipo: "comentario", id: alvo.dataset.c }); return; }
    if (alvo.matches(".c-curtir")) { if (exigir({ tipo: "comentar" }) && liberadoNoClube(p)) curtirComentario(alvo); return; }
    if (alvo.matches(".c-responder")) { if (exigir({ tipo: "comentar" }) && liberadoNoClube(p)) abrirResposta(alvo, p); return; }
    if (alvo.matches(".c-editar")) { editarComentario(alvo); return; }
    if (alvo.matches("[data-cancelar-c]")) { fecharEdicaoComentario(alvo.closest(".comentario")); return; }
    if (!confirm("Excluir este comentário? As respostas a ele também somem.")) return;
    const r2 = await sb.from("comentarios").delete().eq("id", alvo.dataset.c);
    if (r2.error) { toast(erroMsg(r2.error)); return; }
    const li = alvo.closest(".comentario");
    const raizDoApagado = li.classList.contains("resposta") ? li.parentElement.closest(".comentario") : null;
    [li].concat([...li.querySelectorAll(".c-respostas .comentario")]).forEach((x) => { if (x.dataset.foto) C.apagarFoto(x.dataset.foto); });
    const apagados = [li.dataset.comentario].concat([...li.querySelectorAll(".c-respostas .comentario")].map((x) => x.dataset.comentario));
    p.total_comentarios = Math.max(0, (p.total_comentarios || 0) - apagados.length);
    if (est.previas.has(p.id)) est.previas.set(p.id, est.previas.get(p.id).filter((c) => !apagados.includes(c.id)));
    li.remove();
    const olC = document.getElementById("lista-comentarios");
    if (olC && olC._comentarios) olC._comentarios = olC._comentarios.filter((c) => !apagados.includes(c.id));
    atualizarFio(raizDoApagado);
    atualizarNumComentarios(p);
    toast("Comentário excluído.");
  });
  document.addEventListener("submit", (e) => {
    const fe = e.target.closest(".form-editar-c");
    if (fe) { e.preventDefault(); salvarComentario(fe); return; }
    const f = e.target.closest(".form-resposta"); if (!f) return;
    const p = postDaLista(f); if (!p) return;
    e.preventDefault();
    enviarResposta(f, p);
  });
  // ---------- Editar o próprio comentário ----------
  function editarComentario(b) {
    const li = b.closest(".comentario"), id = b.dataset.c;
    const balao = li.querySelector(":scope > .c-corpo > .c-linha");
    if (li.querySelector(":scope > .c-corpo > .form-editar-c")) return;
    const tid = "editar-c-" + id;
    balao.hidden = true;
    balao.insertAdjacentHTML("afterend", `<form class="form-editar form-editar-c" data-c="${esc(id)}" novalidate><label class="sr" for="${tid}">Editar comentário</label>
      <textarea id="${tid}" maxlength="2000" rows="2">${esc(textosComentarios.get(id) || "")}</textarea>
      <div class="editar-rodape">${barraFmt(tid)}<span class="editar-botoes"><button type="button" class="btn btn-sec btn-peq" data-cancelar-c>Cancelar</button><button type="submit" class="btn btn-peq">Salvar</button></span></div>
      <p class="aviso-conta" role="alert" hidden></p></form>`);
    const ta = li.querySelector(".form-editar-c textarea");
    ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  }
  function fecharEdicaoComentario(li) {
    const f = li.querySelector(":scope > .c-corpo > .form-editar-c"); if (f) f.remove();
    li.querySelector(":scope > .c-corpo > .c-linha").hidden = false;
  }
  async function salvarComentario(f) {
    const id = f.dataset.c, ta = f.querySelector("textarea"), av = f.querySelector(".aviso-conta"), bt = f.querySelector("button[type=submit]");
    const texto = ta.value.trim();
    av.hidden = true;
    if (!texto) { av.textContent = "O comentário não pode ficar vazio."; av.hidden = false; ta.focus(); return; }
    if (pareceVenda(texto)) { av.textContent = "Venda de animais não é permitida na Comunidade Abanô."; av.hidden = false; return; }
    const li = f.closest(".comentario");
    if (texto === textosComentarios.get(id)) { fecharEdicaoComentario(li); return; }
    bt.disabled = true;
    const r = await sb.from("comentarios").update({ texto: texto }).eq("id", id).select("texto,editado_em").single();
    bt.disabled = false;
    if (r.error) { av.textContent = /editado_em|permission|policy/i.test(r.error.message || "") ? "Editar comentários fica disponível em instantes." : erroMsg(r.error); av.hidden = false; return; }
    textosComentarios.set(id, r.data.texto);
    const txtC = li.querySelector(":scope > .c-corpo > .c-linha > .c-balao > .c-txt");
    txtC.innerHTML = textoComMencao(r.data.texto); txtC.hidden = false;
    const cab = li.querySelector(":scope > .c-corpo > .c-linha .c-cab");
    if (cab && !cab.querySelector(".c-editado")) cab.querySelector("time").insertAdjacentHTML("afterend", '<span class="c-editado">editado</span>');
    fecharEdicaoComentario(li);
    toast("Comentário editado.");
  }
  function atualizarNumComentarios(p) {
    const n = document.getElementById("num-coment");
    if (n) n.textContent = p.total_comentarios ? "(" + num(p.total_comentarios) + ")" : "";
    est.posts.set(p.id, p);
    document.querySelectorAll(`[data-post="${p.id}"] > .post-acoes > a.acao > span:first-of-type`).forEach((acao) => { acao.textContent = p.total_comentarios ? num(p.total_comentarios) : ""; });
  }
  async function curtirComentario(b) {
    if (!exigir({ tipo: "comentar" })) return;
    const id = b.dataset.c, li = b.closest(".comentario"), curti = comCurtidos.has(id);
    b.disabled = true;
    const r = curti
      ? await sb.from("curtidas_comentarios").delete().eq("comentario", id).eq("usuario", est.eu.id)
      : await sb.from("curtidas_comentarios").insert({ comentario: id, usuario: est.eu.id });
    b.disabled = false;
    if (r.error && r.error.code !== "23505") { toast(/curtidas_comentarios/.test(r.error.message || "") ? "Curtir comentários fica disponível em instantes." : erroMsg(r.error)); return; }
    if (curti) comCurtidos.delete(id); else comCurtidos.add(id);
    const coracao = li.querySelector(`:scope > .c-corpo > .c-linha > .c-coracao`), txt = li.querySelector(`:scope > .c-corpo > .c-meta > .c-curtir-txt`);
    const cont = coracao && coracao.querySelector(".c-num");
    const novo = Math.max(0, (cont ? Number(cont.textContent.replace(/\D/g, "")) || 0 : 0) + (curti ? -1 : 1));
    [coracao, txt].forEach((x) => { if (x) { x.classList.toggle("ativa", !curti); x.setAttribute("aria-pressed", String(!curti)); } });
    if (txt) txt.textContent = curti ? "Curtir" : "Curtido";
    if (cont) cont.textContent = novo ? num(novo) : "";
    if (coracao) { coracao.setAttribute("aria-label", (curti ? "Curtir" : "Descurtir") + (novo ? " · " + plural(novo, "curtida", "curtidas") : "")); if (!curti) { coracao.classList.remove("pulo"); void coracao.offsetWidth; coracao.classList.add("pulo"); } }
    const olC = document.getElementById("lista-comentarios");
    const dado = olC && olC._comentarios && olC._comentarios.find((c) => c.id === id); if (dado) dado.total_curtidas = novo;
  }
  function abrirResposta(b, p) {
    if (!exigir({ tipo: "comentar" })) return;
    const pai = b.dataset.pai, alvo = b.closest(".comentario");
    const lista = b.closest("[data-lista-c]").querySelector(`[data-respostas="${pai}"]`);
    if (!lista) return;
    lista.hidden = false;
    const pil = lista.parentElement.querySelector(":scope > .c-fio"); if (pil) pil.setAttribute("aria-expanded", "true");
    let f = lista.parentElement.querySelector(":scope > .form-resposta");
    if (!f) {
      lista.insertAdjacentHTML("afterend", `<form class="form-resposta" data-pai="${esc(pai)}">${avatar(est.eu)}<label class="sr" for="resp-${esc(pai)}">Sua resposta</label><textarea id="resp-${esc(pai)}" class="campo-linhas" rows="1" maxlength="2000" autocomplete="off" placeholder="Escreva uma resposta…"></textarea>${botoesAnexo("à resposta")}${botaoEmoji("resp-" + esc(pai))}<button type="submit">Enviar</button>${previaAnexo("Foto ou GIF escolhido para a resposta")}</form>`);
      f = lista.parentElement.querySelector(":scope > .form-resposta");
    }
    const campo = f.querySelector("textarea");
    // Responder a uma resposta marca a pessoa com @, como no Facebook
    const usuario = alvo.dataset.usuario;
    if (alvo.classList.contains("resposta") && usuario && (!est.eu || usuario !== est.eu.usuario) && !campo.value.startsWith("@" + usuario)) campo.value = "@" + usuario + " " + campo.value;
    campo.focus();
    campo.setSelectionRange(campo.value.length, campo.value.length);
  }
  async function enviarResposta(f, p) {
    const campo = f.querySelector("textarea"), botao = f.querySelector("button[type=submit]"), texto = campo.value.trim();
    if (!texto && !f._foto && !f._gif) { campo.focus(); return; }
    if (pareceVenda(texto)) { toast("Venda de animais não é permitida na Comunidade Abanô."); return; }
    botao.disabled = true;
    let anexo;
    try { anexo = await subirAnexo(f); }
    catch (err) { botao.disabled = false; toast(err.message || "Não deu para enviar a foto. Tente de novo."); return; }
    const dados = Object.assign({ post: p.id, autor: est.eu.id, texto: texto, resposta_a: f.dataset.pai }, anexo);
    const r = await sb.from("comentarios").insert(dados).select("*, perfil:perfis!comentarios_autor_fkey(id,usuario,nome,foto_url)").single();
    botao.disabled = false;
    if (r.error) {
      if (anexo.foto) C.apagarFoto(anexo.foto);
      const msg = r.error.message || "";
      toast(/resposta_a/.test(msg) ? "Responder comentários fica disponível em instantes." : erroAnexo(r, anexo) || erroMsg(r.error));
      return;
    }
    campo.value = ""; tirarFotoResposta(f);
    const lista = f.closest("[data-lista-c]").querySelector(`[data-respostas="${r.data.resposta_a || f.dataset.pai}"]`);
    lista.insertAdjacentHTML("beforeend", itemComentario(r.data, p, true));
    lista.lastElementChild.scrollIntoView({ block: "nearest" });
    f.remove();
    const olC = document.getElementById("lista-comentarios");
    if (olC && olC._comentarios && lista.closest("#lista-comentarios")) olC._comentarios.push(r.data);
    atualizarFio(lista.closest(".comentario"));
    p.total_comentarios = (p.total_comentarios || 0) + 1;
    atualizarNumComentarios(p);
    if (window.abanoApp) window.abanoApp.convidarAvisos();
  }

  const textoMembros = (n) => n ? plural(n, "membro", "membros") : "Seja o primeiro a participar";

  function cartaoClube(c) {
    const dentro = est.clubes.has(c.id);
    return `<article class="clube" data-clube="${esc(c.id)}">
      <a href="${linkClube(c.id)}" class="clube-link"><span class="clube-ico t-${esc(c.tipo)}${!fotoClube(c) && CLUBE_ARTE[c.id] && CLUBE_ARTE[c.id].logo ? " com-logo" : ""}" aria-hidden="true">${fotoClube(c) ? `<img src="${esc(c.foto_url)}" alt="">` : CLUBE_ARTE[c.id] && CLUBE_ARTE[c.id].logo ? `<img src="${esc(CLUBE_ARTE[c.id].logo)}" alt="" loading="lazy">` : esc(c.nome.charAt(0))}</span><span><b>${esc(c.nome)}</b><small class="membros">${textoMembros(c.total_membros)}</small></span></a>
      <p>${esc(c.descricao)}</p>
      <button type="button" class="btn${dentro ? " btn-sec" : ""}" data-acao="participar" data-id="${esc(c.id)}" aria-pressed="${dentro}">${dentro ? "Participando" : "Participar"}</button>
    </article>`;
  }

  async function telaClubes(meus) {
    definirMeta((meus ? "Minhas comunidades" : "Clubes") + " | Comunidade Abanô", "Clubes por raça, espécie e cidade: Huskies, Golden, Spitz, Shih Tzu, Border Collie, Pug, Bulldog Francês, Gatos, tutores do RJ e de SP.", "comunidade/?v=clubes");
    if (meus && !exigir({ tipo: "participar" })) { centro.innerHTML = voltar("comunidade/") + vazio("Suas comunidades", "Entre na sua conta para ver os clubes de que você participa."); return; }
    centro.innerHTML = `${voltar("comunidade/")}<header class="tela-topo"><h1>${meus ? "Minhas comunidades" : "Explorar clubes"}</h1><p>${meus ? "Os clubes de que você participa." : "Grupos por raça, espécie e cidade para se conectar com outros tutores, compartilhar experiências e trocar dicas do dia a dia."}</p></header><div class="grade-clubes" id="grade-clubes"><p class="carregando">Carregando…</p></div>`;
    const r = await sb.from("clubes").select("*").order("ordem");
    const g = document.getElementById("grade-clubes");
    if (r.error) { g.innerHTML = vazio("Não deu para carregar", erroMsg(r.error)); return; }
    const lista = meus ? r.data.filter((c) => est.clubes.has(c.id)) : r.data;
    g.innerHTML = lista.length ? lista.map(cartaoClube).join("") : vazio("Você ainda não participa de nenhum clube", "Escolha um clube da sua raça ou da sua cidade.", '<a class="btn" href="comunidade/?v=clubes">Explorar clubes</a>');
  }

  // Arte própria de cada clube na capa (opcional): foto recortada, logo, frase e fundo. Sem arte, a capa usa a foto do clube e o fundo de montanhas.
  const CLUBE_ARTE = {
    huskies: {
      foto: "imagens/clube-huskies-foto.webp", alt: "Husky Siberiano de olhos azuis sorrindo", logo: "imagens/clube-huskies-logo.webp",
      titulo: ["Clube dos", "Huskies"], frase: "A nossa matilha pelo Brasil!",
      texto: "Uma comunidade que conecta tutores de Huskies de todo o Brasil. Aqui você pode compartilhar histórias, fotos e experiências, trocar conhecimentos, tirar dúvidas, fazer amizades e participar de encontros.",
      regiao: "Huskies na sua região", crescendo: "A matilha está crescendo!"
    },
    golden: {
      foto: "imagens/clube-golden-foto.webp", fotoTam: [760, 773], alt: "Golden Retriever sorrindo com a língua de fora", logo: "imagens/clube-golden-logo.webp", logoTam: [334, 360],
      fundo: "imagens/clube-golden-fundo.webp",
      titulo: ["Clube dos", "Goldens"], frase: "Amor, parceria e muita alegria!",
      texto: "A comunidade para quem é apaixonado pelo Golden Retriever. Um espaço para compartilhar histórias, fotos, cuidados, trocar experiências, tirar dúvidas, fazer amizades e participar de encontros.",
      regiao: "Goldens na sua região", crescendo: "A turma está crescendo!"
    },
    "vira-latas": {
      foto: "imagens/clube-vira-latas-foto.webp", fotoTam: [760, 712], alt: "Vira-lata caramelo sorrindo com a língua de fora", logo: "imagens/clube-vira-latas-logo.webp", logoTam: [360, 329],
      fundo: "imagens/clube-vira-latas-fundo.webp",
      titulo: ["Clube dos", "Vira-latas"], frase: "Orgulho de ser único!",
      texto: "A comunidade para quem ama os nossos SRDs (vira-latas)! Um espaço para compartilhar histórias de superação, cuidados, dicas, fotos, adoção responsável e muito mais.",
      regiao: "Vira-latas na sua região", crescendo: "A turma está crescendo!"
    },
    gatos: {
      foto: "imagens/clube-gatos-foto.webp", fotoTam: [760, 692], alt: "Gato rajado feliz de boca aberta", logo: "imagens/clube-gatos-logo.webp", logoTam: [360, 310],
      fundo: "imagens/clube-gatos-fundo.webp",
      titulo: ["Clube dos", "Gatos"], frase: "Um espaço para amantes de gatos!",
      texto: "A comunidade para quem é apaixonado por gatos! Aqui você pode compartilhar fotos, histórias, cuidados, dicas de comportamento, saúde, enriquecimento ambiental e muito mais.",
      regiao: "Gatos na sua região", crescendo: "A turma está crescendo!"
    },
    spitz: {
      foto: "imagens/clube-spitz-foto.webp", fotoTam: [760, 668], alt: "Spitz Alemão sorrindo com a língua de fora", logo: "imagens/clube-spitz-logo.webp", logoTam: [360, 338],
      fundo: "imagens/clube-spitz-fundo.webp",
      titulo: ["Clube dos", "Spitz"], frase: "Fofo, leal e cheio de personalidade!",
      texto: "A comunidade para quem é apaixonado por Spitz! Um espaço para compartilhar fotos, dicas de cuidados, saúde, adestramento, rotina e muita fofura.",
      regiao: "Spitz na sua região", crescendo: "A turma está crescendo!"
    }
  };
  const ICO_LINHA = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICO_CAMERA = ICO_LINHA('<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.5-2.2h5.6L16.3 7h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="12.8" r="3.4"/>');
  const ICO_DICA = ICO_LINHA('<path d="M9 17.5h6M10 20.5h4M12 3.5a5.5 5.5 0 0 0-3.2 10c.7.5 1.2 1.3 1.2 2.2v.3h4v-.3c0-.9.5-1.7 1.2-2.2A5.5 5.5 0 0 0 12 3.5z"/><path d="M12 1v.01M4 4l.01.01M20 4l-.01.01M1.5 10h.01M22.5 10h-.01"/>');
  const ICO_DUVIDA = ICO_LINHA('<path d="M12 20.5a8.5 8.5 0 1 0-7.6-4.7L3.5 20.5l4.7-.9a8.5 8.5 0 0 0 3.8.9z"/><path d="M9.7 9.6a2.4 2.4 0 0 1 4.6.9c0 1.6-2.3 2-2.3 3.5"/><path d="M12 16.6v.01"/>');
  // Até 3 rostinhos dos membros (quem tem foto primeiro) e o "+N" do restante
  async function avataresClube(c) {
    const box = document.getElementById("cc-avs"); if (!box || !c.total_membros) return;
    const r = await sb.from("clube_membros").select("perfil:perfis!clube_membros_usuario_fkey(id,usuario,nome,foto_url)").eq("clube", c.id).order("criado_em", { ascending: false }).limit(24);
    if (r.error || !r.data) return;
    const gente = r.data.map((m) => m.perfil).filter((u) => u && !est.bloqueados.has(u.id));
    const com = gente.filter((u) => u.foto_url && String(u.foto_url).indexOf(PASTA_FOTOS) === 0);
    const tres = com.concat(gente.filter((u) => com.indexOf(u) < 0)).slice(0, 3);
    if (!tres.length) return;
    const resto = Math.max(0, (c.total_membros || 0) - tres.length);
    box.innerHTML = tres.map((u) => avatar(u)).join("") + (resto ? `<span class="cc-mais">+${resto > 999 ? "999" : resto}</span>` : "");
  }
  const fotoClube = (c) => c.foto_url && String(c.foto_url).indexOf(PASTA_FOTOS) === 0 ? c.foto_url : null;
  async function telaClube(id) {
    centro.innerHTML = '<p class="carregando">Carregando…</p>';
    const r = await sb.from("clubes").select("*").eq("id", id).maybeSingle();
    if (r.error || !r.data) { centro.innerHTML = voltar("comunidade/") + vazio("Clube não encontrado", "Veja a lista de clubes.", '<a class="btn" href="comunidade/?v=clubes">Explorar clubes</a>'); return; }
    const c = r.data;
    const aba = q.get("aba") === "perguntas" ? "perguntas" : "posts";
    definirMeta(c.nome + " | Clubes da Comunidade Abanô", c.descricao, linkClube(c.id));
    const dentro = est.clubes.has(c.id), logado = !!est.sessao, foto = fotoClube(c), arte = CLUBE_ARTE[c.id] || {};
    est.fixados.set(c.id, c.post_fixado || null);
    centro.innerHTML = `
      ${voltar("comunidade/?v=clubes")}
      <section class="clube-capa cc t-${esc(c.tipo)}${arte.foto ? " cc-com-arte" : ""}" data-clube="${esc(c.id)}"${arte.fundo ? ` style="--cc-fundo-img:url('${esc(arte.fundo)}')"` : ""}>
        <div class="cc-fundo" aria-hidden="true"></div>
        <div class="cc-heroi">
          <div class="cc-foto">${arte.foto ? `<img src="${esc(arte.foto)}" alt="${esc(arte.alt || "")}" width="${(arte.fotoTam || [760, 702])[0]}" height="${(arte.fotoTam || [760, 702])[1]}" decoding="async" fetchpriority="high">` : `<span class="clube-foto">${foto ? `<img src="${esc(foto)}" alt="">` : esc(c.nome.charAt(0))}</span>`}</div>
          <div class="cc-titulo">
            <span class="cc-abano" aria-hidden="true"></span>
            <div class="cc-marca">${arte.logo ? `<img class="cc-logo" src="${esc(arte.logo)}" alt="" width="${(arte.logoTam || [360, 351])[0]}" height="${(arte.logoTam || [360, 351])[1]}" decoding="async">` : ""}
              <h1>${arte.titulo ? `<span>${esc(arte.titulo[0])}</span> <b>${esc(arte.titulo[1])}</b>` : `<b>${esc(c.nome)}</b>`}</h1>
              <svg class="cc-brilho" viewBox="0 0 48 40" aria-hidden="true"><path d="M8 30 18 6M22 33 40 15M26 38h18" stroke="currentColor" stroke-width="5" stroke-linecap="round" fill="none"/></svg>
            </div>
            ${arte.frase ? `<p class="cc-frase"><span>${esc(arte.frase)}</span>${PATA}</p>` : ""}
          </div>
        </div>
        <p class="cc-desc">${esc(arte.texto || c.descricao)}</p>
        <ul class="cc-recursos">${[[ICO_CAMERA, "Fotos e histórias"], [ICO_DICA, "Dicas e cuidados"], [ICO_GRUPO, "Encontros e eventos"], [ICO_DUVIDA, "Dúvidas e trocas"], [ICO_LOCAL, arte.regiao || "Tutores na sua região"], [ICONE.curtir, "E muito mais!"]].map(([ico, t]) => `<li>${ico}<span>${esc(t)}</span></li>`).join("")}</ul>
        <div class="cc-membros">
          <span class="cc-avs" id="cc-avs" aria-hidden="true"></span>
          <span class="cc-num"><b class="membros">${textoMembros(c.total_membros)}</b>${c.total_membros ? `<small>${esc(arte.crescendo || "O clube está crescendo!")}${PATA}</small>` : ""}</span>
          <button type="button" class="cc-ver" data-acao="membros" data-id="${esc(c.id)}">Ver membros<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg></button>
        </div>
        <div class="cc-botoes"><button type="button" class="btn btn-convidar" data-acao="convidar" data-id="${esc(c.id)}">${ICONE.convidar}<span>Convidar para o clube</span></button><button type="button" class="btn${dentro ? " btn-sec" : ""} cc-participar" data-acao="participar" data-id="${esc(c.id)}" aria-pressed="${dentro}">${dentro ? "Participando" : "Participar"}</button></div>
        ${est.admin ? `<div class="clube-admin"><label class="clube-admin-btn">Trocar foto do clube<input type="file" id="foto-clube" accept="image/jpeg,image/png,image/webp,image/heic"></label>${foto ? '<button type="button" class="clube-admin-btn" id="tirar-foto-clube">Tirar foto</button>' : ""}<span>Só a administração vê estes botões.</span></div>` : ""}
      </section>
      ${!logado ? "" : dentro || est.admin ? caixaPublicar({ clube: c.id }) : `<p class="convite-clube">Participe do clube para publicar e perguntar aqui.</p>`}
      <nav class="abas-feed" aria-label="Seções do clube">
        <a href="${linkClube(c.id)}"${aba === "posts" ? ' aria-current="page"' : ""}>Publicações</a>
        <a href="${linkClube(c.id)}&aba=perguntas"${aba === "perguntas" ? ' aria-current="page"' : ""}>Perguntas e respostas</a>
      </nav>
      <div id="clube-fixado"></div>
      <div id="feed"></div>`;
    // Publicação fixada pela administração (regras do clube): aparece para todos, no topo das publicações
    if (c.post_fixado) {
      const fx = await sb.from("posts").select(SEL).eq("id", c.post_fixado).maybeSingle();
      if (fx.data && !fx.data.removido) {
        await carregarMeusEstados([fx.data]);
        est.fixado = fx.data.id;
        document.getElementById("clube-fixado").innerHTML = cartao(fx.data);
        previasComentarios([fx.data]);
      }
    }
    const logoTopo = document.querySelector(".topo-logo");
    const abanoCapa = centro.querySelector(".cc-abano");
    if (abanoCapa && logoTopo) abanoCapa.innerHTML = logoTopo.innerHTML;
    avataresClube(c);
    ligarAdminClube(c);
    const l = lista(document.getElementById("feed"), { tipo: "clube", clube: c.id, soPerguntas: aba === "perguntas", excluir: c.post_fixado || null },
      vazio(aba === "perguntas" ? "Nenhuma pergunta no clube ainda" : "O clube está começando", aba === "perguntas" ? "Faça a primeira pergunta para os tutores do clube." : "Ainda não há publicações aqui. Participe e seja o primeiro a publicar!"));
    ligarPublicar((p) => { if (p.clube === c.id && (aba === "posts" || p.tipo === "pergunta")) l.inserirNoTopo(p); });
  }
  // Administração: trocar a foto do clube
  function ligarAdminClube(c) {
    const inp = document.getElementById("foto-clube");
    if (inp) inp.addEventListener("change", async () => {
      const arq = inp.files[0]; inp.value = "";
      if (!arq) return;
      try {
        const cortada = await C.enquadrar(arq, { redondo: true });
        if (!cortada) return;
        toast("Enviando a foto do clube…");
        const url = await C.enviarFoto(est.eu.id, "clube", cortada);
        const r = await sb.rpc("foto_do_clube", { p_clube: c.id, p_foto: url });
        if (r.error) { C.apagarFoto(url); toast(/foto_do_clube/.test(r.error.message || "") ? "Falta ativar a foto dos clubes no banco de dados." : erroMsg(r.error)); return; }
        if (fotoClube(c)) C.apagarFoto(c.foto_url);
        toast("Foto do clube atualizada.");
        telaClube(c.id);
      } catch (e) { toast(e.message || "Não deu para trocar a foto."); }
    });
    const tirar = document.getElementById("tirar-foto-clube");
    if (tirar) tirar.addEventListener("click", async () => {
      if (!confirm("Tirar a foto do clube?")) return;
      const r = await sb.rpc("foto_do_clube", { p_clube: c.id, p_foto: null });
      if (r.error) { toast(erroMsg(r.error)); return; }
      C.apagarFoto(c.foto_url);
      telaClube(c.id);
    });
  }


  const ESPECIES = { cachorro: "Cachorro", gato: "Gato", ave: "Ave", pequeno_mamifero: "Pequeno mamífero", reptil: "Réptil", peixe: "Peixe", outro: "Outro" };
  const especieDe = (p) => (p.especie === "outro" && p.especie_nome) || ESPECIES[p.especie] || "";
  const SEXOS = { macho: "Macho", femea: "Fêmea" };

  // Ícones e arte do perfil
  const PATA = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><ellipse cx="6.2" cy="10" rx="2.1" ry="2.6"/><ellipse cx="10" cy="6.4" rx="2.1" ry="2.7"/><ellipse cx="14.4" cy="6.4" rx="2.1" ry="2.7"/><ellipse cx="18.1" cy="10" rx="2.1" ry="2.6"/><path d="M12.2 11.2c2.6 0 5.3 3.4 5.3 5.9 0 1.9-1.4 2.6-2.8 2.6-1 0-1.6-.6-2.5-.6s-1.6.6-2.6.6c-1.4 0-2.8-.7-2.8-2.6 0-2.5 2.8-5.9 5.4-5.9z"/></g></svg>';
  const MEDALHA = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 3h6l3 7h-6z" fill="#E5484D"/><path d="M23 3h-6l-3 7h6z" fill="#C2373C"/><circle cx="16" cy="19" r="10" fill="#F5B100"/><circle cx="16" cy="19" r="7.4" fill="#FFD25A"/><g fill="#B87A00" transform="translate(9.6 12.6) scale(.53)"><ellipse cx="6.2" cy="10" rx="2.1" ry="2.6"/><ellipse cx="10" cy="6.4" rx="2.1" ry="2.7"/><ellipse cx="14.4" cy="6.4" rx="2.1" ry="2.7"/><ellipse cx="18.1" cy="10" rx="2.1" ry="2.6"/><path d="M12.2 11.2c2.6 0 5.3 3.4 5.3 5.9 0 1.9-1.4 2.6-2.8 2.6-1 0-1.6-.6-2.5-.6s-1.6.6-2.6.6c-1.4 0-2.8-.7-2.8-2.6 0-2.5 2.8-5.9 5.4-5.9z"/></g></svg>';
  const ICO_TRACO = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICO_FOTOS = ICO_TRACO('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m20.5 16-4.6-4.6L8 19.5"/>');
  const ICO_GRUPO = ICO_TRACO('<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="16.5" cy="9.5" r="2.4"/><path d="M15.5 14.2c2.6-.3 4.6 1.4 5 4.3"/>');
  const ICO_TROFEU = ICO_TRACO('<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M16 5.5h3a3 3 0 0 1-3 4M8 5.5H5a3 3 0 0 0 3 4M12 13v3.5M8.5 20h7M9.5 20l.5-3.5h4l.5 3.5"/>');
  const ICO_INFO = ICO_TRACO('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><circle cx="12" cy="8" r=".6" fill="currentColor"/>');
  const ICO_LOCAL = ICO_TRACO('<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>');
  const ICO_PESSOAS = ICO_GRUPO;
  // Capa: onda e silhuetas de um cachorro e um gato em traço fino
  const ARTE_CAPA = '<svg viewBox="0 0 720 140" preserveAspectRatio="xMaxYMid slice" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M0 112c90-30 170 10 270-8s170-62 260-44 120 40 190 18" opacity=".55"/><path d="M560 128c-4-22 2-42 14-56l-6-24 18 14c8-3 17-3 25 0l18-14-6 24c12 14 18 34 14 56" opacity=".7"/><path d="M590 86h.01M626 86h.01M600 100c5 4 13 4 18 0" opacity=".7"/><path d="M660 128c0-18 4-30 12-38-4-10-2-22 4-30l6 12c6-2 12-2 18 0l6-12c6 8 8 20 4 30 8 8 12 20 12 38" opacity=".55"/><path d="M712 128c10-8 8-22-2-24" opacity=".55"/></svg>';
  async function telaPerfil(usuario) {
    if (usuario === "eu") {
      if (!exigir({ tipo: "perfil" })) { centro.innerHTML = voltar("comunidade/") + vazio("Seu perfil", "Entre na sua conta para ver e editar seu perfil."); return; }
      usuario = est.eu.usuario;
    }
    centro.innerHTML = '<p class="carregando">Carregando…</p>';
    let r = await sb.from("perfis").select("id,usuario,nome,bio,cidade,estado,foto_url,criado_em,instagram").eq("usuario", usuario.toLowerCase()).maybeSingle();
    if (r.error && /instagram/.test(r.error.message || "")) r = await sb.from("perfis").select("id,usuario,nome,bio,cidade,estado,foto_url,criado_em").eq("usuario", usuario.toLowerCase()).maybeSingle();
    if (r.error || !r.data) { centro.innerHTML = voltar("comunidade/") + vazio("Perfil não encontrado", "Esse tutor pode ter mudado o nome de usuário ou excluído a conta.", '<a class="btn" href="comunidade/">Voltar para a Comunidade</a>'); return; }
    const u = r.data;
    const ehEu = est.eu && est.eu.id === u.id;
    definirMeta(u.nome + " (@" + u.usuario + ") | Comunidade Abanô", u.bio || ("Perfil de " + u.nome + " na Comunidade Abanô."), linkPerfil(u.usuario));
    const [pets, clubes, seg1, seg2, orgR, dest, fund] = await Promise.all([
      sb.from("pets").select("*").eq("dono", u.id).order("criado_em"),
      sb.from("clube_membros").select("clube, clubes(id,nome)").eq("usuario", u.id),
      sb.from("seguidores").select("seguidor", { count: "exact", head: true }).eq("seguido", u.id),
      sb.from("seguidores").select("seguido", { count: "exact", head: true }).eq("seguidor", u.id),
      sb.from("organizacoes").select("id,nome,tipo,status").eq("dono", u.id).eq("status", "aprovada").maybeSingle(),
      destaquesSemOficial(null, 5),
      sb.from("clube_fundadores").select("numero, clubes(id,nome)").eq("usuario", u.id).order("criado_em")
    ]);
    // Selo só dos clubes em que a pessoa está hoje (o número fica guardado se ela voltar)
    const clubesAtuais = new Set((clubes.data || []).map((x) => x.clube));
    const fundados = fund && !fund.error && fund.data ? fund.data.filter((x) => x.clubes && clubesAtuais.has(x.clubes.id)) : [];
    const posDestaque = dest && !dest.error && dest.data ? dest.data.findIndex((m) => m.id === u.id) : -1;
    const seloDestaque = posDestaque >= 0 ? `<a class="selo-destaque" href="comunidade/?v=destaques">${ICONE.estrela}<span>Membro destaque · ${posDestaque + 1}º lugar</span></a>` : "";
    const seloFundador = fundados.length ? `<a class="selo-fundador-ouro" href="${linkClube(fundados[0].clubes.id)}" title="Um dos 100 primeiros membros de ${esc(fundados.map((x) => x.clubes.nome).join(", "))}">${MEDALHA}<span>Membro fundador</span></a>` : "";
    const numsFundador = fundados.map((x) => `<a class="selo-fundador" href="${linkClube(x.clubes.id)}" title="Fundador nº ${x.numero} do clube ${esc(x.clubes.nome)}">${PATA}<span>${esc(x.clubes.nome)} nº ${x.numero}</span></a>`).join("");
    const sigo = est.seguindo.has(u.id);
    const org = orgR && !orgR.error ? orgR.data : null;
    let pedidosNovos = 0;
    if (org && ehEu) {
      const pn = await sb.from("pedidos_adocao").select("id", { count: "exact", head: true }).eq("org", org.id).eq("status", "enviado");
      pedidosNovos = pn.count || 0;
    }
    const seloOrg = org && org.tipo !== "pessoa" ? `<a class="selo-ong" href="adocao.html" title="${esc(org.nome)}: verificada pela equipe do Abanô">${ICONE.verificado}<span>${org.tipo === "ong" ? "ONG verificada" : "Protetor verificado"}</span></a>` : "";
    const botoesEu = `<div class="perfil-botoes">${org ? `<a class="perfil-link" href="ong.html#pedidos"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>Pedidos de adoção${pedidosNovos ? ` <b class="menu-num">${pedidosNovos > 99 ? "99+" : pedidosNovos}</b>` : ""}</a>` : ""}<a class="perfil-link" href="conta.html"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/></svg>Editar perfil</a><a class="perfil-link" href="influencers.html?v=cadastro"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.5 2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4-3.9 5.6-.8z"/></svg>Sou Pet Influencer</a></div>`;
    const local = [u.cidade, u.estado].filter(Boolean).join(" / ");
    const listaPets = pets.data || [], listaClubes = (clubes.data || []).filter((x) => x.clubes);
    const doadorFamilia = listaPets.some((p) => p.doador_sangue) ? (listaPets.some((p) => p.doador_sangue === "doador") ? "Família doadora de sangue" : "Família que quer doar sangue") : "";
    const desde = u.criado_em ? new Date(u.criado_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", month: "long", year: "numeric" }) : "";
    const primeiro = esc(u.nome.split(" ")[0]);

    // Conquistas: só o que a pessoa já ganhou de verdade
    const conquistas = [
      ...fundados.map((x) => ({ ico: MEDALHA, cls: "ouro", t: "Membro fundador · " + x.clubes.nome, d: `Um dos 100 primeiros do clube. Número ${x.numero}.`, href: linkClube(x.clubes.id) })),
      posDestaque >= 0 ? { ico: ICONE.estrela, cls: "destaque", t: "Membro destaque", d: `${posDestaque + 1}º lugar na Comunidade nos últimos 10 dias.`, href: "comunidade/?v=destaques" } : null,
      doadorFamilia ? { ico: GOTA, cls: "sangue", t: doadorFamilia, d: "Ajuda a salvar a vida de outros pets.", href: "doador-de-sangue.html" } : null,
      org && org.tipo !== "pessoa" ? { ico: ICONE.verificado, cls: "ong", t: org.tipo === "ong" ? "ONG verificada" : "Protetor verificado", d: "Verificado pela equipe do Abanô.", href: "adocao.html" } : null
    ].filter(Boolean);

    // Aniversário dos pets: a data de nascimento é privada, então aparece só no meu próprio perfil
    const niver = {};
    if (ehEu && listaPets.length) {
      const fi = await sb.from("pet_ficha").select("pet,nascimento").in("pet", listaPets.map((p) => p.id));
      (fi.data || []).forEach((x) => { if (x.nascimento) niver[x.pet] = x.nascimento; });
    }
    const MESES_NIVER = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
    const dataNiver = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ""); return m ? Number(m[3]) + " de " + MESES_NIVER[Number(m[2]) - 1] : ""; };
    const ICO_PETS = {
      caderneta: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="M10.2 14.3c.5-.9 1.8-.9 1.8 0 0-.9 1.3-.9 1.8 0 .4.8-.6 1.8-1.8 2.6-1.2-.8-2.2-1.8-1.8-2.6z"/></svg>',
      card: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9.2" cy="10" r="1"/><circle cx="12" cy="8.8" r="1"/><circle cx="14.8" cy="10" r="1"/><path d="M12 11.8c-1.7 0-3 1.6-3 2.8 0 .9.8 1.3 1.6 1l1.4-.4 1.4.4c.8.3 1.6-.1 1.6-1 0-1.2-1.3-2.8-3-2.8z"/></svg>',
      rg: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2.5"/><circle cx="8.5" cy="11" r="2"/><path d="M5.8 15.5c.6-1.3 1.6-2 2.7-2s2.1.7 2.7 2M13.5 9.5h5M13.5 12.5h5M13.5 15.5h3"/></svg>',
      certidao: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="5.5"/><path d="m8.5 13.3-1.8 7.2 5.3-2.6 5.3 2.6-1.8-7.2"/></svg>',
      diario: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 6.5c2.8-1.5 5.7-1.5 8.5 0 2.8-1.5 5.7-1.5 8.5 0v12c-2.8-1.5-5.7-1.5-8.5 0-2.8-1.5-5.7-1.5-8.5 0z"/><path d="M12 6.5v12"/><path d="M6.6 12.6c.4-.7 1.4-.7 1.4 0 0-.7 1-.7 1.4 0 .3.6-.5 1.4-1.4 2-.9-.6-1.7-1.4-1.4-2zM14.6 12.6c.4-.7 1.4-.7 1.4 0 0-.7 1-.7 1.4 0 .3.6-.5 1.4-1.4 2-.9-.6-1.7-1.4-1.4-2z"/></svg>',
      rotina: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="m9 15 2 2 4-4"/></svg>',
      bolo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20.5h16M5 20.5v-6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6M5 16c1.2 1 2.3 1 3.5 0s2.3-1 3.5 0 2.3 1 3.5 0 2.3-1 3.5 0M8 12.5v-3M12 12.5v-3M16 12.5v-3"/><path d="M8 7.2c-.6-.5-.6-1.4 0-2.2.6.8.6 1.7 0 2.2zM12 7.2c-.6-.5-.6-1.4 0-2.2.6.8.6 1.7 0 2.2zM16 7.2c-.6-.5-.6-1.4 0-2.2.6.8.6 1.7 0 2.2z"/></svg>'
    };
    const linkPet = (tipo, id) => {
      const q = id ? "pet=" + encodeURIComponent(id) : "";
      return { caderneta: "caderneta.html" + (q ? "?" + q : ""), card: "card-pet.html" + (q ? "?" + q : ""), rg: "documentos-pet.html?" + (q ? q + "&" : "") + "doc=rg",
        certidao: "documentos-pet.html?" + (q ? q + "&" : "") + "doc=certidao", diario: "caderneta.html?" + (q ? q + "&" : "") + "aba=historia", rotina: "conta.html#rotina" }[tipo];
    };
    const NOME_FERR = { caderneta: "Caderneta do Pet", card: "Card para compartilhar", rg: "RG do Pet", certidao: "Certidão do Pet", diario: "Diário do Pet", rotina: "Rotina do Pet" };
    const atalhosPets = ehEu ? `<nav class="pets-atalhos" aria-label="Ferramentas dos pets">${["caderneta", "rg", "certidao", "diario", "rotina"].map((t) => {
      const [a, b] = NOME_FERR[t].split(" do ");
      return `<a href="${linkPet(t)}">${ICO_PETS[t]}<span>${a}<br>do ${b}</span></a>`;
    }).join("")}</nav>` : "";
    const cartaoPet = (p) => {
      const sexo = p.sexo === "macho" ? '<span class="pet2-sexo macho" title="Macho" aria-label="Macho">♂</span>' : p.sexo === "femea" ? '<span class="pet2-sexo femea" title="Fêmea" aria-label="Fêmea">♀</span>' : "";
      const raca = p.raca || especieDe(p);
      const nv = dataNiver(niver[p.id]);
      return `<li class="pet2${p.doador_sangue === "doador" ? " pet-doador" : ""}">
        <div class="pet2-topo">${avatar(p, "pet2-av")}
          <div class="pet2-info"><b class="pet2-nome"><span>${esc(p.nome)}</span>${sexo}</b>${raca ? `<small>${esc(raca)}</small>` : ""}</div>
        </div>
        ${p.personalidade ? `<p class="pet2-tag" title="${esc(p.personalidade)}">${esc(p.personalidade)}</p>` : ""}
        ${nv ? `<p class="pet2-niver" title="Aniversário">${ICO_PETS.bolo}<span><span class="sr">Aniversário: </span><b>${esc(nv)}</b></span></p>` : ""}
        ${p.descricao ? `<p class="pet2-desc">${esc(p.descricao)}</p>` : ""}
        ${seloDoador(p)}
        ${ehEu && p.id ? `<div class="pet2-ferr">${["caderneta", "card", "rg", "certidao", "diario"].map((t) => `<a href="${linkPet(t, p.id)}" title="${NOME_FERR[t]}" aria-label="${NOME_FERR[t]} de ${esc(p.nome)}">${ICO_PETS[t]}</a>`).join("")}</div>` : ""}
      </li>`;
    };

    const ABAS_PERFIL = [["pets", "Pets", PATA], ["publicacoes", "Publicações", ICO_FOTOS], ["clubes", "Clubes", ICO_GRUPO], ["conquistas", "Conquistas", ICO_TROFEU], ["sobre", "Sobre", ICO_INFO]];
    const inicial = ABAS_PERFIL.some(([v]) => "#" + v === location.hash) ? location.hash.slice(1) : "pets";

    centro.innerHTML = `
      ${voltar("comunidade/")}
      <section class="perfil-capa perfil-v2">
        <div class="perfil-banner" aria-hidden="true">${ARTE_CAPA}</div>
        <div class="perfil-corpo">
          <div class="perfil-foto">${u.foto_url && String(u.foto_url).indexOf(PASTA_FOTOS) === 0 ? `<button type="button" class="perfil-foto-ampliar" data-foto-c="${esc(u.foto_url)}" data-nome="${esc(u.nome)}" aria-label="Ampliar a foto de perfil de ${esc(u.nome)}">${avatar(u, "grande")}</button>` : avatar(u, "grande")}<span class="perfil-pata" aria-hidden="true">${PATA}</span></div>
          <div class="perfil-info">
            <h1>${esc(u.nome)}</h1>
            <p class="perfil-user">@${esc(u.usuario)}${local ? ` · <span class="perfil-local">${ICO_LOCAL}${esc(local)}</span>` : ""}</p>
            ${seloFundador || seloDestaque || seloOrg ? `<div class="perfil-selos">${seloFundador}${seloDestaque}${seloOrg}</div>` : ""}
            ${numsFundador ? `<div class="perfil-selos">${numsFundador}</div>` : ""}
            ${u.instagram ? `<p class="perfil-insta">${linkInsta(u.instagram)}</p>` : ""}
            ${u.bio ? `<p class="perfil-bio">${esc(u.bio)}</p>` : ""}
            ${doadorFamilia ? `<a class="perfil-doador" href="doador-de-sangue.html">${GOTA}<span>${doadorFamilia}</span></a>` : ""}
            <p class="perfil-num">${ICO_PESSOAS}<span><b id="num-seguidores">${num(seg1.count)}</b> ${seg1.count === 1 ? "seguidor" : "seguidores"} · <b>${num(seg2.count)}</b> seguindo</span></p>
          </div>
          ${ehEu ? botoesEu : `<div class="perfil-botoes">${est.bloqueados.has(u.id) ? "" : `<button type="button" class="btn${sigo ? " btn-sec" : ""}" data-acao="seguir" data-id="${esc(u.id)}" aria-pressed="${sigo}">${sigo ? "Seguindo" : "Seguir"}</button><button type="button" class="btn btn-sec btn-msg" data-acao="mensagem" data-id="${esc(u.id)}" data-usuario="${esc(u.usuario)}">${ICONE.mensagem}<span>Mensagem</span></button>`}<button type="button" class="post-mais" data-acao="opcoes-perfil" data-id="${esc(u.id)}" data-usuario="${esc(u.usuario)}" aria-label="Mais opções: denunciar ou bloquear">${ICONE.mais}</button></div>`}
        </div>
      </section>
      ${!ehEu && est.bloqueados.has(u.id) ? `<p class="convite-clube">Você bloqueou este perfil: as publicações e comentários dessa pessoa não aparecem para você. <button type="button" class="link-botao" data-acao="desbloquear" data-id="${esc(u.id)}">Desbloquear</button></p>` : ""}
      <nav class="perfil-abas" role="tablist" aria-label="Seções do perfil">
        ${ABAS_PERFIL.map(([v, t, ico]) => `<button type="button" role="tab" class="aba-${v}" data-aba="${v}" aria-selected="${v === inicial}" aria-controls="painel-${v}">${ico}<span>${t}</span></button>`).join("")}
      </nav>
      <section class="perfil-bloco perfil-painel" id="painel-pets" role="tabpanel"${inicial === "pets" ? "" : " hidden"}>
        <div class="pets-cab"><h2>${ehEu ? "Meus Pets" : "Pets"}${listaPets.length ? ` <span class="pets-qtd">(${listaPets.length})</span>` : ""}</h2>${ehEu ? '<a class="btn btn-peq pets-add" href="conta.html#pets">+ Adicionar pet</a>' : ""}</div>
        ${atalhosPets}
        ${listaPets.length ? `<ul class="pets-v2">${listaPets.map(cartaoPet).join("")}</ul>`
          : `<p class="sub">${ehEu ? 'Você ainda não cadastrou pets. <a href="conta.html#pets">Adicionar pet</a>' : "Nenhum pet cadastrado ainda."}</p>`}
      </section>
      <section class="perfil-bloco perfil-painel" id="painel-publicacoes" role="tabpanel"${inicial === "publicacoes" ? "" : " hidden"}><h2>Publicações</h2><div id="feed"></div></section>
      <section class="perfil-bloco perfil-painel" id="painel-clubes" role="tabpanel"${inicial === "clubes" ? "" : " hidden"}>
        <h2>Clubes</h2>
        ${listaClubes.length ? `<p class="chips-clubes">${listaClubes.map((x) => { const f = fundados.find((y) => y.clubes.id === x.clubes.id); return `<a href="${linkClube(x.clubes.id)}">${esc(x.clubes.nome)}${f ? `<small>fundador nº ${f.numero}</small>` : ""}</a>`; }).join("")}</p>`
          : `<p class="sub">${ehEu ? 'Você ainda não participa de clubes. <a href="comunidade/?v=clubes">Explorar clubes</a>' : primeiro + " ainda não participa de clubes."}</p>`}
      </section>
      <section class="perfil-bloco perfil-painel" id="painel-conquistas" role="tabpanel"${inicial === "conquistas" ? "" : " hidden"}>
        <h2>Conquistas</h2>
        ${conquistas.length ? `<ul class="grade-conquistas">${conquistas.map((c) => `<li><a class="conquista c-${c.cls}" href="${c.href}"><span class="conquista-ico">${c.ico}</span><span><b>${esc(c.t)}</b><small>${esc(c.d)}</small></span></a></li>`).join("")}</ul>`
          : `<p class="sub">${ehEu ? "Você ainda não tem conquistas." : primeiro + " ainda não tem conquistas."}</p>`}
        <p class="conquistas-nota">Novas conquistas chegam em breve.</p>
      </section>
      <section class="perfil-bloco perfil-painel" id="painel-sobre" role="tabpanel"${inicial === "sobre" ? "" : " hidden"}>
        <h2>Sobre</h2>
        <dl class="perfil-sobre">
          ${u.bio ? `<div><dt>Bio</dt><dd class="perfil-bio">${esc(u.bio)}</dd></div>` : ""}
          ${local ? `<div><dt>Cidade</dt><dd>${esc(local)}</dd></div>` : ""}
          ${u.instagram ? `<div><dt>Instagram</dt><dd>${linkInsta(u.instagram)}</dd></div>` : ""}
          ${desde ? `<div><dt>Na Comunidade desde</dt><dd>${esc(desde)}</dd></div>` : ""}
          <div><dt>Pets</dt><dd>${listaPets.length ? esc(listaPets.map((p) => p.nome).join(", ")) : "Nenhum cadastrado"}</dd></div>
          <div><dt>Clubes</dt><dd>${listaClubes.length ? esc(listaClubes.map((x) => x.clubes.nome).join(", ")) : "Nenhum ainda"}</dd></div>
        </dl>
        ${ehEu && (!u.bio || !local) ? `<p class="sub"><a href="conta.html">Complete seu perfil</a> com bio e cidade para outros tutores te encontrarem.</p>` : ""}
      </section>`;
    stories.noPerfil(u, centro.querySelector(".perfil-foto"));
    let feedCarregado = false;
    const abrirAba = (v, rolar) => {
      centro.querySelectorAll(".perfil-abas [data-aba]").forEach((b) => b.setAttribute("aria-selected", b.dataset.aba === v));
      const barra = centro.querySelector(".perfil-abas"), ativa = barra.querySelector(`[data-aba="${v}"]`);
      if (ativa) barra.scrollLeft = ativa.offsetLeft - (barra.clientWidth - ativa.offsetWidth) / 2;
      centro.querySelectorAll(".perfil-painel").forEach((p) => { p.hidden = p.id !== "painel-" + v; });
      if (v === "publicacoes" && !feedCarregado) {
        feedCarregado = true;
        lista(document.getElementById("feed"), { tipo: "autor", autor: u.id }, vazio(ehEu ? "Você ainda não publicou" : "Nenhuma publicação ainda", ehEu ? "Volte ao feed e compartilhe algo com a comunidade." : "Quando " + primeiro + " publicar, aparece aqui."));
      }
      if (rolar) centro.querySelector(".perfil-abas").scrollIntoView({ block: "start", behavior: "smooth" });
    };
    centro.querySelector(".perfil-abas").addEventListener("click", (e) => {
      const b = e.target.closest("[data-aba]"); if (!b) return;
      abrirAba(b.dataset.aba, false);
      history.replaceState(history.state, "", location.pathname + location.search + (b.dataset.aba === "pets" ? "" : "#" + b.dataset.aba));
    });
    abrirAba(inicial, inicial !== "pets");
  }

  // Selo de doador de sangue no cartão do pet (incentiva a comunidade a doar)
  const GOTA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8s6.6 7 6.6 11.7a6.6 6.6 0 0 1-13.2 0C5.4 9.8 12 2.8 12 2.8z" fill="currentColor"/><path d="M12 10.6v6.2M8.9 13.7h6.2" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>';
  const TIPO_SANGUE = { dea1_positivo: "DEA 1 positivo", dea1_negativo: "DEA 1 negativo", a: "Tipo A", b: "Tipo B", ab: "Tipo AB" };
  const seloDoador = (p) => !p.doador_sangue ? "" :
    `<span class="selo-doador${p.doador_sangue === "quer_ser" ? " quer" : ""}">${GOTA}${p.doador_sangue === "doador" ? "Doador de sangue" : "Quer ser doador"}</span>` +
    (p.tipo_sanguineo ? `<small class="tipo-sangue">${TIPO_SANGUE[p.tipo_sanguineo] || ""}</small>` : "");

  const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
  // Encontrar tutores: busca por nome ou @usuário (todo o Brasil) e lista por estado
  async function telaTutores() {
    const termo = (q.get("q") || "").slice(0, 60);
    const uf = (q.get("uf") || (termo ? "" : (est.eu && est.eu.estado)) || "").toUpperCase();
    definirMeta("Encontrar tutores | Comunidade Abanô", "Busque tutores de cães, gatos e outros pets pelo nome ou @usuário, em qualquer estado.", "comunidade/?v=tutores");
    centro.innerHTML = `${voltar("comunidade/")}<header class="tela-topo"><h1>Encontrar tutores</h1><p>Busque pelo nome ou @usuário, em qualquer estado, ou veja quem mora perto de você.</p>
      <form class="busca-pessoas" id="busca-pessoas" role="search" action="comunidade/" method="get"><input type="hidden" name="v" value="tutores">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.6-4.6"/></svg>
        <label class="sr" for="q-pessoas">Buscar pessoas</label>
        <input type="search" id="q-pessoas" name="q" value="${esc(termo)}" placeholder="Buscar por nome ou @usuário" autocomplete="off" enterkeyhint="search" maxlength="60">
      </form>
      <form class="filtro-uf" action="comunidade/" method="get"><input type="hidden" name="v" value="tutores"><label for="uf">Estado</label>
      <select id="uf" name="uf"><option value="">${termo ? "Todos os estados" : "Escolha o estado"}</option>${UFS.map((x) => `<option${x === uf ? " selected" : ""}>${x}</option>`).join("")}</select>
      <noscript><button class="btn">Ver</button></noscript></form></header><p class="sr" id="pessoas-status" aria-live="polite"></p><div id="tutores"></div>`;
    const box = document.getElementById("tutores"), campo = document.getElementById("q-pessoas"), sel = document.getElementById("uf");

    function linha(u) {
      const ehEu = est.eu && est.eu.id === u.id, sigo = est.seguindo.has(u.id);
      const local = [u.cidade, u.estado].filter(Boolean).join(" / ");
      return `<li><a class="pessoa" href="${linkPerfil(u.usuario)}">${avatar(u)}<span><b>${esc(u.nome)}</b><small>@${esc(u.usuario)}${local ? " · " + esc(local) : ""}</small></span></a>
        ${ehEu ? '<span class="pessoa-eu">Você</span>' : est.bloqueados.has(u.id) ? "" : `<button type="button" class="btn${sigo ? " btn-sec" : ""}" data-acao="seguir" data-id="${esc(u.id)}" aria-pressed="${sigo}">${sigo ? "Seguindo" : "Seguir"}</button>`}</li>`;
    }
    async function buscar(t, estado) {
      const r = await sb.rpc("buscar_pessoas", { p_termo: t, p_estado: estado || null });
      if (!r.error) return r;
      // Sem a função no banco ainda: busca simples (diferencia acentos)
      const limpo = t.replace(/^@/, "").replace(/[,()*%\\]/g, " ").trim();
      let consulta = sb.from("perfis").select("id,usuario,nome,cidade,estado,foto_url").or(`usuario.ilike.*${limpo}*,nome.ilike.*${limpo}*`).order("nome").limit(40);
      if (estado) consulta = consulta.eq("estado", estado);
      return consulta;
    }
    let vez = 0;
    async function mostrar() {
      const t = campo.value.trim(), estado = sel.value, minha = ++vez;
      const url = new URL(location.href);
      url.searchParams.set("v", "tutores");
      if (t) url.searchParams.set("q", t); else url.searchParams.delete("q");
      if (estado) url.searchParams.set("uf", estado); else url.searchParams.delete("uf");
      history.replaceState(history.state, "", url.pathname + url.search);
      sel.options[0].textContent = t ? "Todos os estados" : "Escolha o estado";
      if (t.replace(/^@/, "").length >= 2) {
        box.innerHTML = '<p class="carregando">Buscando…</p>';
        const r = await buscar(t, estado);
        if (minha !== vez) return;
        if (r.error) { box.innerHTML = vazio("Não deu para buscar", erroMsg(r.error)); return; }
        const lista = (r.data || []).filter((u) => !est.bloqueados.has(u.id));
        document.getElementById("pessoas-status").textContent = lista.length ? lista.length + (lista.length === 1 ? " pessoa encontrada" : " pessoas encontradas") : "Ninguém encontrado";
        box.innerHTML = lista.length ? `<ul class="lista-pessoas">${lista.map(linha).join("")}</ul>`
          : vazio("Ninguém encontrado com “" + esc(t) + "”", estado ? "Tente em todos os estados ou confira como se escreve o nome." : "Confira como se escreve o nome ou o @usuário. Só aparecem perfis públicos.");
        return;
      }
      if (t) { box.innerHTML = vazio("Digite pelo menos 2 letras", "Pode ser o nome ou o @usuário da pessoa."); return; }
      if (!UFS.includes(estado)) { box.innerHTML = vazio("Busque alguém ou escolha um estado", "Digite o nome ou o @usuário acima, ou escolha um estado para ver os tutores da região."); return; }
      box.innerHTML = '<p class="carregando">Carregando…</p>';
      const r = await sb.from("perfis").select("id,usuario,nome,cidade,estado,foto_url").eq("estado", estado).order("criado_em", { ascending: false }).limit(60);
      if (minha !== vez) return;
      if (r.error) { box.innerHTML = vazio("Não deu para carregar", erroMsg(r.error)); return; }
      box.innerHTML = r.data.length
        ? `<h2 class="pessoas-sub">Tutores de ${esc(estado)}</h2><ul class="grade-tutores">${r.data.map((u) => `<li><a href="${linkPerfil(u.usuario)}">${avatar(u)}<b>${esc(u.nome)}</b><small>${esc([u.cidade, u.estado].filter(Boolean).join(" / "))}</small></a></li>`).join("")}</ul>`
        : vazio("Ainda não há tutores de " + estado + " com perfil público", "Convide amigos tutores para a Comunidade Abanô!");
    }
    let espera;
    campo.addEventListener("input", () => { clearTimeout(espera); espera = setTimeout(mostrar, 300); });
    document.getElementById("busca-pessoas").addEventListener("submit", (e) => { e.preventDefault(); clearTimeout(espera); mostrar(); });
    sel.addEventListener("change", mostrar);
    mostrar();
    if (!termo && !uf) campo.focus();
  }

  // ---------- Notificações (o sininho) ----------
  const TEXTO_AVISO = {
    curtida: (n) => n > 1 ? "curtiram sua publicação" : "curtiu sua publicação",
    comentario: () => "comentou na sua publicação",
    resposta: () => "respondeu seu comentário",
    curtida_comentario: (n) => n > 1 ? "curtiram seu comentário" : "curtiu seu comentário",
    seguidor: (n) => n > 1 ? "começaram a seguir você" : "começou a seguir você",
    pedido_adocao: (n, g) => `enviou um pedido para adotar <b>${esc(g.pet_nome || "um dos seus pets")}</b>. Toque para ver as respostas`,
    pedido_aceito: (n, g) => `aceitou seu pedido para adotar <b>${esc(g.pet_nome || "o pet")}</b>! O WhatsApp está liberado`,
    convite_clube: (n, g) => `convidou você para participar do clube <b>${esc(g.clube_nome || "da Comunidade")}</b>`,
    boas_vindas: () => "deu as boas-vindas a você na Comunidade 🐾 Toque para ver",
    mencao: (n, g) => g.comentario ? "marcou você em um comentário" : "marcou você em uma publicação",
    adocao_concluida: (n, g) => `concluiu a adoção de <b>${esc(g.pet_nome || "seu novo pet")}</b> 🎉 Que tal compartilhar essa alegria com a Comunidade?`,
    parceria_pedido: () => "tem interesse em uma parceria com você. Toque para ver e responder",
    parceria_aceita: () => "aceitou sua solicitação de parceria. Toque para ver e começar a conversa",
    parceria_recusada: () => "recusou sua solicitação de parceria",
    parceria_confirmar: () => ": vocês fecharam uma parceria através da Abanô? Toque para responder",
    oportunidade_interesse: () => "tem interesse em uma oportunidade da sua empresa. Toque para ver os interessados",
    advertencia: () => "enviou um aviso da moderação sobre a sua conta. Toque para ler",
    embaixador: () => "respondeu a sua candidatura ao Programa de Embaixadores. Toque para ver",
    aviso_abano: () => "publicou um aviso importante para a Comunidade 📣"
  };
  const PARCERIA = /^(parceria_|oportunidade_)/;
  const ICONE_AVISO = {
    curtida: '<path d="M12 20.5s-8-4.9-8-10.6A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.9c0 5.7-8 10.6-8 10.6z"/>',
    curtida_comentario: '<path d="M12 20.5s-8-4.9-8-10.6A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.9c0 5.7-8 10.6-8 10.6z"/>',
    comentario: '<path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 17.5H9l-4.5 3.5v-3.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5z"/>',
    resposta: '<path d="M10 8 4 13l6 5v-3.5c5 0 8 1 10 4.5 0-6-3-10-10-10z"/>',
    seguidor: '<circle cx="10" cy="8" r="3.6"/><path d="M3.5 20a6.5 6.5 0 0 1 11.2-4.5M18.5 13v6M15.5 16h6"/>',
    pedido_adocao: '<path d="M3.5 11 12 4l8.5 7v8.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z"/>',
    pedido_aceito: '<path d="M3.5 11 12 4l8.5 7v8.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z"/>',
    convite_clube: '<circle cx="9" cy="8" r="3"/><path d="M3.5 20a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2a4.5 4.5 0 0 1 5 4.8"/>',
    adocao_concluida: '<path d="M12 20.5s-8-4.9-8-10.6A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.9c0 5.7-8 10.6-8 10.6z"/>',
    parceria_pedido: '<path d="M4 12.5 8 8.5l3 2 3-2.5 6 4.5-5.5 5a1.6 1.6 0 0 1-2.3 0L4 12.5z"/><path d="M2.5 11 6 7.5M21.5 11 18 7.5"/>',
    parceria_aceita: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    parceria_recusada: '<path d="M6 6l12 12M18 6 6 18"/>',
    parceria_confirmar: '<path d="M4 12.5 8 8.5l3 2 3-2.5 6 4.5-5.5 5a1.6 1.6 0 0 1-2.3 0L4 12.5z"/>',
    oportunidade_interesse: '<rect x="3" y="7.5" width="18" height="12.5" rx="2.5"/><path d="M8.5 7.5V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v1.5M3 12.5h18"/>',
    advertencia: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
    embaixador: '<path d="M3.5 8.5 7.5 12 12 5l4.5 7 4-3.5-1.8 9.5H5.3z"/><path d="M5.5 20.5h13"/>',
    lembrete: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    mencao: '<circle cx="12" cy="12" r="3.6"/><path d="M15.6 12v1.4a2.6 2.6 0 0 0 5.2 0V12a8.8 8.8 0 1 0-3.5 7"/>',
    aviso_abano: '<path d="M3.5 10v4a1 1 0 0 0 1 1H7l6 4.5v-15L7 9H4.5a1 1 0 0 0-1 1z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>',
    boas_vindas: '<circle cx="7.5" cy="9" r="1.8"/><circle cx="12" cy="6.8" r="1.8"/><circle cx="16.5" cy="9" r="1.8"/><path d="M12 12c-3 0-5.5 3.2-5.5 5.4 0 1.5 1.3 2.3 2.8 1.8l1.4-.5a4 4 0 0 1 2.6 0l1.4.5c1.5.5 2.8-.3 2.8-1.8C17.5 15.2 15 12 12 12z"/>'
  };
  // Período do aviso, como no Instagram: Hoje, Esta semana, Este mês e Antes
  const PERIODOS = [["hoje", "Hoje"], ["semana", "Esta semana"], ["mes", "Este mês"], ["antes", "Antes"]];
  function periodoAviso(iso) {
    const d = new Date(iso), agora = new Date();
    if (d.toDateString() === agora.toDateString()) return "hoje";
    const dias = (agora - d) / 864e5;
    return dias < 7 ? "semana" : dias < 30 ? "mes" : "antes";
  }
  const fotosAvisos = new Map();
  function agruparAvisos(lista) {
    // Curtidas no mesmo post (ou no mesmo comentário) viram um aviso só: "Fulana e mais 3 pessoas curtiram".
    // Novos seguidores do mesmo período também: "Fulana e mais 5 pessoas começaram a seguir você"
    const grupos = [], porChave = new Map();
    lista.forEach((n) => {
      const agrupa = n.tipo === "curtida" || n.tipo === "curtida_comentario";
      const chave = agrupa ? n.tipo + ":" + (n.comentario || n.post) : n.tipo === "seguidor" ? "seguidor:" + periodoAviso(n.criado_em) : "u" + n.id;
      let g = porChave.get(chave);
      if (!g) { g = { ...n, pessoas: [], lida: true }; porChave.set(chave, g); grupos.push(g); }
      if (!g.pessoas.some((x) => x.de === n.de)) g.pessoas.push(n);
      if (!n.lida) g.lida = false;
    });
    return grupos;
  }
  function itemAviso(g) {
    const quem = g.pessoas[0], outros = g.pessoas.length - 1;
    const daOng = g.tipo === "pedido_aceito" || g.tipo === "adocao_concluida";
    const ehParceria = PARCERIA.test(g.tipo);
    const nomes = `<b>${esc(ehParceria ? (g.pet_nome || quem.de_nome) : daOng ? (g.org_nome || quem.de_nome) : quem.de_nome)}</b>${outros ? ` e mais ${outros === 1 ? "1 pessoa" : outros + " pessoas"}` : ""}`;
    const link = g.tipo === "seguidor" ? (outros ? "comunidade/?u=eu" : linkPerfil(quem.de_usuario))
      : g.tipo === "oportunidade_interesse" ? "influencers.html?v=oportunidades"
      : g.tipo === "advertencia" ? "conta.html#avisos-moderacao"
      : g.tipo === "embaixador" ? "influencers.html?v=candidatura"
      : g.tipo === "lembrete" ? (/^🎂/.test(g.pet_nome || "") ? "caderneta.html" : "conta.html#rotina")
      : g.tipo === "care_vinculo" ? "conta.html#clinicas"
      : ehParceria ? "influencers.html?v=parcerias"
      : g.tipo === "convite_clube" ? linkClube(g.clube || "")
      : g.tipo === "pedido_adocao" ? "ong.html#pedidos"
      : g.tipo === "pedido_aceito" ? "adocao.html?v=pedidos"
      : g.tipo === "adocao_concluida" ? "adocao.html?v=pedidos&compartilhar=" + encodeURIComponent(g.pedido || "")
      : linkPost(g.post) + (g.tipo === "mencao" ? "&marcado=1" : "") + (g.comentario ? "#c-" + g.comentario : "");
    const trecho = g.tipo === "boas_vindas" ? "" : g.tipo === "aviso_abano" ? (/^(sua foto|seu vídeo|sua enquete|sua publicação)$/.test(g.trecho_post || "") ? "" : g.trecho_post) : g.tipo === "comentario" || g.tipo === "resposta" ? g.trecho_comentario : g.tipo === "curtida_comentario" ? g.trecho_comentario : g.tipo === "curtida" ? g.trecho_post : g.tipo === "mencao" ? (g.comentario ? g.trecho_comentario : g.trecho_post) : "";
    // À direita: "Seguir de volta" para um novo seguidor, ou a miniatura da foto do post
    const foto = g.post && fotosAvisos.get(g.post);
    const lado = g.tipo === "seguidor" && !outros && est.eu && quem.de !== est.eu.id && !est.bloqueados.has(quem.de)
      ? (est.seguindo.has(quem.de) ? `<button type="button" class="btn btn-peq btn-sec aviso-seguir" data-acao="seguir" data-id="${esc(quem.de)}" aria-pressed="true">Seguindo</button>` : `<button type="button" class="btn btn-peq aviso-seguir" data-acao="seguir" data-id="${esc(quem.de)}" aria-pressed="false">Seguir de volta</button>`)
      : foto ? `<a class="aviso-mini" href="${link}" tabindex="-1" aria-hidden="true"><img src="${esc(foto)}" alt="" loading="lazy"></a>` : "";
    return `<li class="aviso-li${lado ? " com-lado" : ""}"><a class="aviso${g.lida ? "" : " novo"}" href="${link}">
      <span class="aviso-av">${avatar(ehParceria ? { nome: g.pet_nome || quem.de_nome, foto_url: null } : { nome: quem.de_nome, foto_url: quem.de_foto })}<span class="aviso-ico t-${g.tipo}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONE_AVISO[g.tipo] || ICONE_AVISO.curtida}</svg></span></span>
      <span class="aviso-txt">${g.tipo === "care_vinculo" ? `<b>Abanô Care:</b> ${esc(g.pet_nome || "uma clínica quer conectar seus pets.")}<small>${tempo(g.criado_em)}</small></span>` : g.tipo === "lembrete" ? `${/^🎂/.test(g.pet_nome || "") ? esc(g.pet_nome) : `<b>Lembrete da rotina:</b> ${esc(g.pet_nome || "você tem um lembrete para hoje.")}`}<small>${tempo(g.criado_em)}</small></span>` : `${nomes} ${(TEXTO_AVISO[g.tipo] || (() => "mandou um aviso"))(g.pessoas.length, g)}${trecho ? `: <span class="aviso-trecho">“${esc(trecho)}”</span>` : g.tipo === "adocao_concluida" ? "" : "."}<small>${tempo(g.criado_em)}</small></span>`}
    </a>${lado}</li>`;
  }
  async function telaNotificacoes() {
    definirMeta("Notificações | Comunidade Abanô", null, "comunidade/?v=notificacoes");
    if (!exigir({ tipo: "notificacoes" })) { centro.innerHTML = voltar("comunidade/") + vazio("Suas notificações", "Entre na sua conta para ver quem curtiu, comentou e começou a seguir você."); return; }
    centro.innerHTML = `${voltar("comunidade/")}<header class="tela-topo"><h1>Notificações</h1><p>Curtidas, comentários, respostas e novos seguidores.</p></header><details class="app-caixa"><summary>Receber no celular</summary><div class="app-painel" id="app-painel"></div></details><ul class="avisos" id="avisos"><li class="carregando">Carregando…</li></ul>`;
    if (window.abanoApp) window.abanoApp.painel(document.getElementById("app-painel"));
    const r = await sb.rpc("minhas_notificacoes", { p_limite: 120 });
    const ul = document.getElementById("avisos");
    if (r.error) {
      ul.outerHTML = vazio("Notificações quase prontas", /minhas_notificacoes/.test(r.error.message || "") ? "Falta ativar as notificações no banco de dados do Abanô." : erroMsg(r.error));
      return;
    }
    const lista = (r.data || []).filter((n) => !est.bloqueados.has(n.de));
    const msgs = await sb.rpc("mensagens_nao_lidas");
    if (!msgs.error && msgs.data) ul.insertAdjacentHTML("beforebegin", `<a class="aviso-msgs" href="comunidade/?v=mensagens">${ICONE.mensagem}<span>Você tem <b>${msgs.data === 1 ? "1 mensagem nova" : num(msgs.data) + " mensagens novas"}</b></span></a>`);
    // Miniaturas: a primeira foto de cada post citado nos avisos
    const idsPosts = [...new Set(lista.map((n) => n.post).filter(Boolean))];
    if (idsPosts.length) {
      const fp = await sb.from("posts").select("id,fotos").in("id", idsPosts.slice(0, 150));
      if (!fp.error) (fp.data || []).forEach((x) => { if (x.fotos && x.fotos[0]) fotosAvisos.set(x.id, x.fotos[0]); });
    }
    const grupos = agruparAvisos(lista);
    ul.innerHTML = lista.length ? PERIODOS.map(([k, t]) => {
      const doPeriodo = grupos.filter((g) => periodoAviso(g.criado_em) === k);
      return doPeriodo.length ? `<li class="avisos-sec"><h2>${t}</h2></li>` + doPeriodo.map(itemAviso).join("") : "";
    }).join("")
      : `<li class="avisos-vazio">${vazio("Nada por aqui ainda", "Quando alguém curtir, comentar ou começar a seguir você, aparece aqui.", '<a class="btn" href="comunidade/">Ir para o feed</a>')}</li>`;
    if (lista.some((n) => !n.lida)) { await sb.rpc("marcar_notificacoes_lidas"); contarAvisos(); }
  }
  // Contador do sininho (no menu da Comunidade e no topo do site)
  function atualizarSino(n) {
    const item = document.querySelector('.com-menu [data-rota="notificacoes"]');
    if (item && !item.querySelector("[data-sino-num]")) item.insertAdjacentHTML("beforeend", '<b class="menu-num" data-sino-num hidden></b>');
    document.querySelectorAll("[data-sino-num]").forEach((el) => { el.textContent = n > 99 ? "99+" : String(n || ""); el.hidden = !n; });
  }
  async function contarAvisos() {
    if (!est.eu) return;
    const [r, m] = await Promise.all([sb.rpc("notificacoes_nao_lidas"), sb.rpc("mensagens_nao_lidas")]);
    if (!r.error) atualizarSino(r.data || 0);
    if (window.abanoIcone) window.abanoIcone((r.error ? 0 : r.data || 0) + (m.error ? 0 : m.data || 0));
    const item = document.querySelector('.com-menu [data-rota="mensagens"]');
    if (item && !m.error) {
      let b = item.querySelector("[data-msg-num]");
      if (!b) { item.insertAdjacentHTML("beforeend", '<b class="menu-num" data-msg-num hidden></b>'); b = item.querySelector("[data-msg-num]"); }
      b.textContent = m.data > 99 ? "99+" : String(m.data || ""); b.hidden = !m.data;
      const t = document.querySelector("[data-msg-topo]");
      if (t) { t.textContent = b.textContent; t.hidden = b.hidden; t.parentNode.setAttribute("aria-label", m.data ? "Mensagens: " + m.data + (m.data === 1 ? " nova" : " novas") : "Mensagens"); }
    }
  }

  // ---------- Mensagens: lista de conversas e a conversa ----------
  const horaMsg = (iso) => {
    const d = new Date(iso), hoje = new Date();
    const h = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    return d.toDateString() === hoje.toDateString() ? h : d.toLocaleDateString("pt-BR", { day: "numeric", month: "short" }) + " " + h;
  };
  // Horário curto da caixa de entrada: 12:55, Ontem, 10 nov.
  const quandoChat = (iso) => {
    const d = new Date(iso), hoje = new Date(), ontem = new Date(Date.now() - 864e5);
    if (d.toDateString() === hoje.toDateString()) return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    if (d.toDateString() === ontem.toDateString()) return "Ontem";
    return d.toLocaleDateString("pt-BR", { day: "numeric", month: "short" });
  };
  const ICO_CHAT = {
    lapis: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
    lupa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>',
    balao: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 10c-13 0-23 8.6-23 19.4 0 6 3.1 11.4 8 15l-2.4 8.6 9.6-5.2c2.5.7 5.1 1 7.8 1 13 0 23-8.6 23-19.4S45 10 32 10z" fill="#fff" stroke="currentColor" stroke-width="3.4" stroke-linejoin="round"/><g fill="currentColor"><ellipse cx="24.5" cy="25.5" rx="2.6" ry="3.2"/><ellipse cx="30" cy="21" rx="2.6" ry="3.2"/><ellipse cx="36" cy="21" rx="2.6" ry="3.2"/><ellipse cx="41.5" cy="25.5" rx="2.6" ry="3.2"/><path d="M33 27c-3.6 0-7 4.6-7 7.3 0 1.8 1.5 2.7 3.2 2.7 1.5 0 2.4-.8 3.8-.8s2.3.8 3.8.8c1.7 0 3.2-.9 3.2-2.7 0-2.7-3.4-7.3-7-7.3z"/></g></svg>',
    dica: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 9h18a7 7 0 0 1 7 7v7a7 7 0 0 1-7 7h-1v5l-6-5h-4"/><path d="M11 18h14a7 7 0 0 1 7 7v6a7 7 0 0 1-7 7h-9l-6 5v-5.4A7 7 0 0 1 4 31v-6a7 7 0 0 1 7-7z" fill="#fff"/><path d="M12 28h.01M18 28h.01M24 28h.01" stroke-width="3.4"/></svg>',
    seta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
    mais: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
    pata: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><ellipse cx="6" cy="10" rx="2.1" ry="2.6"/><ellipse cx="10" cy="5.8" rx="2.1" ry="2.6"/><ellipse cx="14" cy="5.8" rx="2.1" ry="2.6"/><ellipse cx="18" cy="10" rx="2.1" ry="2.6"/><path d="M12 11.5c-3 0-6 4.2-6 6.6 0 1.6 1.3 2.4 2.8 2.4 1.3 0 2.1-.7 3.2-.7s1.9.7 3.2.7c1.5 0 2.8-.8 2.8-2.4 0-2.4-3-6.6-6-6.6z"/></svg>',
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>',
    lixo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l1 13.5h9l1-13.5"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>',
    pausa: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><rect x="7" y="5" width="3.6" height="14" rx="1"/><rect x="13.4" y="5" width="3.6" height="14" rx="1"/></svg>',
    visto1: '<svg viewBox="0 0 24 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 8.5 3.5 3.5L16 4"/></svg>',
    visto2: '<svg viewBox="0 0 24 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 8.5 3.5 3.5L13 4"/><path d="m10.5 11.5.5.5L18.5 4"/></svg>'
  };
  const itemConversa = (c, parc, atual) => `<li><a class="conversa-item${c.nao_lidas ? " nova" : ""}${c.id === atual ? " atual" : ""}" href="comunidade/?v=mensagens&conversa=${encodeURIComponent(c.id)}"${c.id === atual ? ' aria-current="page"' : ""}>
        ${avatar({ nome: c.outro_nome, foto_url: c.outro_foto })}
        <span class="conversa-txt"><b>${esc(c.outro_nome)}${parc && parc.has(c.id) ? '<span class="etiqueta-parceria">Parceria</span>' : ""}${c.silenciada ? `<span class="mudo" title="Conversa silenciada">${ICONE.mudo}</span>` : ""}</b><small>${c.ultima_texto ? (c.ultima_minha ? "Você: " : "") + esc(previaMsg(c.ultima_texto)) : "Conversa iniciada"}</small></span>
        <span class="conversa-meta"><small>${quandoChat(c.ultima_em)}</small>${c.nao_lidas && c.id !== atual ? `<b class="menu-num" aria-label="${c.nao_lidas} ${c.nao_lidas === 1 ? "mensagem nova" : "mensagens novas"}">${c.nao_lidas}</b>` : ""}</span></a></li>`;
  // No computador, a lista de conversas fica ao lado da conversa aberta
  async function listaLateral(atual) {
    const el = document.getElementById("chat-lado"); if (!el) return;
    el.innerHTML = `${voltarFeed}<div class="chat-lado-topo"><h2>Mensagens</h2><button type="button" class="chat-lado-nova" id="chat-lado-nova" aria-label="Nova conversa" title="Nova conversa">${ICO_CHAT.lapis}</button></div>
      <label class="chats-busca">${ICO_CHAT.lupa}<span class="sr">Buscar conversas</span><input type="search" id="chat-lado-busca" placeholder="Buscar conversas" autocomplete="off"></label>
      <ul class="conversas" id="chat-lado-lista"><li class="carregando">Carregando…</li></ul>`;
    document.getElementById("chat-lado-nova").addEventListener("click", novaConversa);
    const r = await sb.rpc("minhas_conversas");
    const ul = document.getElementById("chat-lado-lista"); if (!ul) return;
    if (r.error) { ul.innerHTML = ""; return; }
    const lista = (r.data || []).filter((c) => !est.bloqueados.has(c.outro));
    const norm = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const desenhar = (t) => {
      const v = lista.filter((c) => !t || norm(c.outro_nome).includes(norm(t)) || norm(c.outro_usuario).includes(norm(t)));
      ul.innerHTML = v.length ? v.map((c) => itemConversa(c, null, atual)).join("") : '<li class="chats-nada">Nenhuma conversa.</li>';
    };
    desenhar("");
    document.getElementById("chat-lado-busca").addEventListener("input", (e) => desenhar(e.target.value));
  }
  async function telaMensagens() {
    definirMeta("Mensagens | Comunidade Abanô", null, "comunidade/?v=mensagens");
    if (!exigir({ tipo: "mensagens" })) { centro.innerHTML = voltar("comunidade/") + vazio("Suas mensagens", "Entre na sua conta para conversar com os tutores que você segue."); return; }
    if (q.get("conversa")) return telaConversa(q.get("conversa"));
    centro.innerHTML = `<div class="chat-duplo"><section class="chats">
      ${voltarFeed}
      <header class="chats-topo"><div><h1>Mensagens</h1><p>Converse com outros tutores, tire dúvidas e troque experiências.</p></div><span class="chats-arte">${ICO_CHAT.balao}</span></header>
      <button type="button" class="btn chats-nova" id="chats-nova">${ICO_CHAT.lapis}<span>Nova conversa</span></button>
      <label class="chats-busca">${ICO_CHAT.lupa}<span class="sr">Buscar conversas</span><input type="search" id="chats-busca" placeholder="Buscar conversas" autocomplete="off" enterkeyhint="search"></label>
      <div class="chats-filtros" id="chats-filtros" role="group" aria-label="Filtrar conversas"></div>
      <ul class="conversas" id="conversas"><li class="carregando">Carregando…</li></ul>
      <a class="chats-dica" href="comunidade/?v=tutores">${ICO_CHAT.dica}<span><b>Dica da Abanô</b>Você também pode mandar mensagem pelo perfil de um tutor. Toque aqui para encontrar tutores.</span>${ICO_CHAT.seta}</a>
    </section><div class="chat-escolha" aria-hidden="true"><span class="chats-arte">${ICO_CHAT.balao}</span><b>Suas conversas</b><p>Escolha uma conversa ao lado ou comece uma nova.</p></div></div>`;
    document.getElementById("chats-nova").addEventListener("click", novaConversa);
    const r = await sb.rpc("minhas_conversas");
    const ul = document.getElementById("conversas");
    if (r.error) { ul.outerHTML = vazio("Mensagens quase prontas", /minhas_conversas/.test(r.error.message || "") ? "Falta ativar as mensagens no banco de dados do Abanô." : erroMsg(r.error)); return; }
    const lista = (r.data || []).filter((c) => !est.bloqueados.has(c.outro));
    // Conversas que nasceram de uma parceria ganham uma etiqueta
    const parc = new Set();
    if (lista.length) {
      const pr = await sb.from("parcerias").select("conversa").in("conversa", lista.map((c) => c.id));
      if (!pr.error) (pr.data || []).forEach((x) => parc.add(x.conversa));
    }
    let filtro = "todas", termo = "";
    const naoLidas = lista.filter((c) => c.nao_lidas).length;
    const filtros = [["todas", "Todas", 0], ["nao-lidas", "Não lidas", naoLidas]].concat(parc.size ? [["parcerias", "Parcerias", 0]] : []);
    const fbox = document.getElementById("chats-filtros");
    const desenharFiltros = () => {
      fbox.innerHTML = filtros.map(([k, t, n]) => `<button type="button" class="chats-filtro" data-filtro="${k}" aria-pressed="${filtro === k}">${t}${n ? `<b>${n}</b>` : ""}</button>`).join("");
    };
    const semAcento = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const desenhar = () => {
      const t = semAcento(termo.trim());
      const vis = lista.filter((c) => (filtro !== "nao-lidas" || c.nao_lidas) && (filtro !== "parcerias" || parc.has(c.id)) && (!t || semAcento(c.outro_nome).includes(t) || semAcento(c.outro_usuario).includes(t)));
      if (!lista.length) { ul.innerHTML = `<li class="avisos-vazio">${vazio("Nenhuma conversa ainda", "Toque em Nova conversa ou abra o perfil de um tutor e toque em Mensagem.", '<a class="btn" href="comunidade/?v=tutores">Encontrar tutores</a>')}</li>`; return; }
      if (!vis.length) { ul.innerHTML = `<li class="chats-nada">${t ? "Nenhuma conversa com esse nome." : "Nenhuma conversa não lida. Tudo em dia!"}</li>`; return; }
      ul.innerHTML = vis.map((c) => itemConversa(c, parc)).join("");
    };
    desenharFiltros(); desenhar();
    fbox.addEventListener("click", (e) => { const b = e.target.closest("[data-filtro]"); if (!b) return; filtro = b.dataset.filtro; desenharFiltros(); desenhar(); });
    document.getElementById("chats-busca").addEventListener("input", (e) => { termo = e.target.value; desenhar(); });
  }
  function verFoto(url) {
    const d = document.createElement("dialog");
    d.className = "visor-foto";
    d.setAttribute("aria-label", "Foto");
    d.innerHTML = `<button type="button" class="visor-fechar" aria-label="Fechar foto">&times;</button><img src="${esc(url)}" alt="Foto enviada na conversa">`;
    document.body.appendChild(d);
    const fechar = () => { d.close(); d.remove(); document.documentElement.classList.remove("sem-rolar"); };
    d.querySelector(".visor-fechar").addEventListener("click", fechar);
    d.addEventListener("click", (e) => { if (e.target === d) fechar(); });
    d.addEventListener("cancel", (e) => { e.preventDefault(); fechar(); });
    d.showModal();
    document.documentElement.classList.add("sem-rolar");
  }
  // Prévia da última mensagem: pet compartilhado vira texto curto
  const RE_PET_MSG = /https:\/\/abano\.com\.br\/comunidade\/\?u=([A-Za-z0-9_.]+)#pet-([0-9a-f-]{36})/;
  const previaMsg = (t) => RE_PET_MSG.test(t) ? "🐾 Compartilhou um pet" : t;
  // Nova conversa: escolhe entre quem você segue e quem segue você
  async function novaConversa() {
    const j = janelaSimples("Nova conversa");
    const [seg, segMe] = await Promise.all([
      sb.from("seguidores").select("perfil:perfis!seguidores_seguido_fkey(id,usuario,nome,foto_url)").eq("seguidor", est.eu.id).limit(300),
      sb.from("seguidores").select("perfil:perfis!seguidores_seguidor_fkey(id,usuario,nome,foto_url)").eq("seguido", est.eu.id).limit(300)
    ]);
    if (!j.aberta()) return;
    const mapa = new Map();
    [...(seg.data || []), ...(segMe.data || [])].forEach((x) => { if (x.perfil && x.perfil.id !== est.eu.id && !est.bloqueados.has(x.perfil.id)) mapa.set(x.perfil.id, x.perfil); });
    const lista = [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    j.corpo.innerHTML = lista.length ? `<label class="chats-busca">${ICO_CHAT.lupa}<span class="sr">Buscar tutor</span><input type="search" id="nova-busca" placeholder="Buscar por nome ou @usuário" autocomplete="off"></label>
      <ul class="nova-lista" id="nova-lista"></ul><p class="convite-nota">Aparecem aqui quem você segue e quem segue você. Para falar com outra pessoa, siga o perfil dela primeiro.</p>`
      : `<p class="convite-nota">Você ainda não segue nenhum tutor. Siga alguém na Comunidade para começar uma conversa.</p><a class="btn" href="comunidade/?v=tutores">Encontrar tutores</a>`;
    if (!lista.length) return;
    const ul = j.corpo.querySelector("#nova-lista");
    const norm = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const desenhar = (t) => {
      const v = lista.filter((u) => !t || norm(u.nome).includes(norm(t)) || norm(u.usuario).includes(norm(t)));
      ul.innerHTML = v.length ? v.map((u) => `<li><button type="button" class="nova-pessoa" data-conversar="${esc(u.id)}">${avatar(u)}<span><b>${esc(u.nome)}</b><small>@${esc(u.usuario)}</small></span></button></li>`).join("") : '<li class="chats-nada">Ninguém com esse nome.</li>';
    };
    desenhar("");
    j.corpo.querySelector("#nova-busca").addEventListener("input", (e) => desenhar(e.target.value));
    ul.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-conversar]"); if (!b) return;
      b.disabled = true; b.classList.add("abrindo");
      const r = await sb.rpc("abrir_conversa", { p_com: b.dataset.conversar });
      b.disabled = false; b.classList.remove("abrindo");
      if (r.error) { toast(/Siga este perfil/i.test(r.error.message || "") ? "Para conversar, siga esse perfil primeiro." : erroMsg(r.error)); return; }
      location.href = "comunidade/?v=mensagens&conversa=" + encodeURIComponent(r.data);
    });
  }
  async function telaConversa(id) {
    centro.innerHTML = '<p class="carregando">Carregando…</p>';
    const c = await sb.from("conversas").select("*").eq("id", id).maybeSingle();
    if (c.error || !c.data) { centro.innerHTML = voltar("comunidade/") + vazio("Conversa não encontrada", "Ela pode ter sido apagada.", '<a class="btn" href="comunidade/?v=mensagens">Ver mensagens</a>'); return; }
    const outroId = c.data.pessoa_a === est.eu.id ? c.data.pessoa_b : c.data.pessoa_a;
    const o = (await sb.from("perfis").select("id,usuario,nome,foto_url").eq("id", outroId).maybeSingle()).data;
    if (!o) { centro.innerHTML = voltar("comunidade/") + vazio("Perfil indisponível", "Esse tutor excluiu a conta ou o perfil não está disponível.", '<a class="btn" href="comunidade/?v=mensagens">Ver mensagens</a>'); return; }
    definirMeta("Conversa com " + o.nome + " | Comunidade Abanô", null, "comunidade/?v=mensagens");
    const bloqueado = est.bloqueados.has(o.id);
    centro.innerHTML = `<div class="chat-duplo"><aside class="chat-lado" id="chat-lado" aria-label="Suas conversas"></aside><section class="chat">
      <header class="chat-topo"><a class="chat-voltar" href="comunidade/?v=mensagens" aria-label="Voltar para as mensagens"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></a>
        <a class="chat-quem" href="${linkPerfil(o.usuario)}">${avatar(o)}<span><b>${esc(o.nome)}</b><small>@${esc(o.usuario)}<span id="chat-mudo"></span></small></span></a>
        <button type="button" class="post-mais chat-mais" id="chat-mais" aria-label="Opções da conversa: silenciar, marcar como não lida, bloquear ou denunciar">${ICONE.mais}</button></header>
      <div class="chat-perfil">${avatar(o)}<span><b>${esc(o.nome)}</b><small id="chat-pets"></small></span><a class="btn btn-sec btn-peq" href="${linkPerfil(o.usuario)}">Ver perfil</a></div>
      <div id="chat-parceria"></div>
      <div class="chat-corpo" id="chat-corpo"><button type="button" class="link-botao chat-antigas" id="chat-antigas" hidden>Carregar mensagens anteriores</button><ol class="chat-lista" id="chat-lista" aria-live="polite"></ol></div>
      ${bloqueado ? '<p class="convite-clube">Você bloqueou este perfil. Desbloqueie para voltar a conversar.</p>' : `<form class="chat-form" id="chat-form">
        <label class="sr" for="chat-texto">Mensagem para ${esc(o.nome)}</label>
        <button type="button" class="chat-anexar" id="chat-anexar" aria-label="Enviar foto ou compartilhar um pet" title="Foto ou pet">${ICO_CHAT.mais}</button><input type="file" id="chat-foto" class="sr" accept="image/jpeg,image/png,image/webp,image/heic" tabindex="-1" aria-hidden="true"><div class="chat-campo">${botaoEmoji("chat-texto")}<textarea id="chat-texto" rows="1" maxlength="2000" placeholder="Escreva uma mensagem…" enterkeyhint="send"></textarea></div>
        <button type="submit" class="btn" disabled aria-label="Enviar">${'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12 20 4l-5 16-3.5-6.5z"/></svg>'}</button><button type="button" class="btn chat-mic" id="chat-mic" aria-label="Gravar áudio" title="Gravar áudio" hidden>${ICO_CHAT.mic}</button>
        <div class="chat-gravando" id="chat-gravando" hidden><button type="button" class="grav-cancelar" id="grav-cancelar" aria-label="Cancelar áudio">${ICO_CHAT.lixo}</button><span class="grav-ponto" aria-hidden="true"></span><span class="grav-tempo" id="grav-tempo" aria-live="off">0:00</span><span class="grav-dica">Gravando… até 2 min</span><button type="button" class="btn grav-enviar" id="grav-enviar" aria-label="Enviar áudio">${'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12 20 4l-5 16-3.5-6.5z"/></svg>'}</button></div>
      </form>`}

    </section></div>`;
    const ol = document.getElementById("chat-lista"), corpo = document.getElementById("chat-corpo");
    const medirTela = () => {
      const topo = document.querySelector("header.topo"), abas = document.querySelector(".abas");
      const t = topo ? Math.max(0, topo.getBoundingClientRect().bottom) : 0;
      const b = abas && getComputedStyle(abas).position === "fixed" ? abas.getBoundingClientRect().height : 0;
      document.documentElement.style.setProperty("--chat-topo", t + "px");
      document.documentElement.style.setProperty("--chat-baixo", b + "px");
    };
    window.scrollTo(0, 0); medirTela();
    if (window.matchMedia("(min-width: 901px)").matches) listaLateral(id);
    window.addEventListener("resize", medirTela);
    if (window.visualViewport) window.visualViewport.addEventListener("resize", medirTela);
    // Pets de quem está do outro lado, embaixo do nome
    sb.from("pets").select("nome").eq("dono", o.id).order("criado_em").limit(20).then((pr) => {
      const ns = (!pr.error && pr.data || []).map((x) => x.nome);
      const el = document.getElementById("chat-pets");
      if (el && ns.length) el.innerHTML = `${ICO_CHAT.pata}<span>${esc(ns.length <= 2 ? ns.join(" e ") : ns.slice(0, 2).join(", ") + " e mais " + (ns.length - 2))}</span>`;
    }, () => {});
    // Conversa aberta por uma solicitação de parceria (empresa ↔ Pet Influencer)
    sb.from("parcerias").select("id,codigo,status").eq("conversa", id).order("criado_em", { ascending: false }).limit(1).then((pr) => {
      const x = !pr.error && pr.data && pr.data[0]; if (!x) return;
      const ST = { aceita: "Aceito", negociando: "Em negociação", fechada: "Parceria confirmada", nao_concretizada: "Não concretizada" };
      document.getElementById("chat-parceria").innerHTML = `<a class="chat-parceria" href="influencers.html?v=parcerias&p=${encodeURIComponent(x.id)}"><b>Parceria ${esc(x.codigo)}</b><span>${esc(ST[x.status] || "")}</span><small>A negociação é livre entre vocês. A Abanô não intermedeia pagamentos nem contratos.</small></a>`;
    }, () => {});
    // Opções da conversa
    let silenciada = false;
    const sil = await sb.from("conversas_silenciadas").select("conversa").eq("conversa", id).eq("usuario", est.eu.id).maybeSingle();
    silenciada = !sil.error && !!sil.data;
    const mostrarMudo = () => { document.getElementById("chat-mudo").innerHTML = silenciada ? ` · ${ICONE.mudo}<span>silenciada</span>` : ""; };
    mostrarMudo();
    document.getElementById("chat-mais").addEventListener("click", () => {
      abrirOpcoes([
        ["Marcar como não lida", async () => {
          const r = await sb.rpc("marcar_conversa_nao_lida", { p_conversa: id });
          if (r.error) { toast(/marcar_conversa/.test(r.error.message || "") ? "Essa opção ainda está sendo ativada no Abanô." : erroMsg(r.error)); return; }
          clearInterval(timer); location.href = "comunidade/?v=mensagens";
        }],
        [silenciada ? "Reativar notificações desta conversa" : "Silenciar conversa", async () => {
          const r = await sb.rpc("silenciar_conversa", { p_conversa: id, p_silenciar: !silenciada });
          if (r.error) { toast(/silenciar_conversa/.test(r.error.message || "") ? "Essa opção ainda está sendo ativada no Abanô." : erroMsg(r.error)); return; }
          silenciada = !silenciada; mostrarMudo(); contarAvisos();
          toast(silenciada ? "Conversa silenciada. As mensagens chegam, mas não contam no sininho." : "Notificações reativadas.");
        }],
        ["Denunciar @" + o.usuario, () => {
          abrirDenuncia({ tipo: "perfil", id: o.id });
          const f = document.getElementById("form-denuncia");
          if (f && f.detalhe && !f.detalhe.value) f.detalhe.value = "Mensagens na conversa privada: ";
        }, true],
        [est.bloqueados.has(o.id) ? "Desbloquear @" + o.usuario : "Bloquear @" + o.usuario, async () => {
          if (est.bloqueados.has(o.id)) { await desbloquear(o.id); return; }
          await bloquear(o.id, o.usuario);
          if (est.bloqueados.has(o.id)) telaConversa(id);
        }, !est.bloqueados.has(o.id)]
      ]);
    });
    let primeiro = null, ultimo = 0, timer = null;
    const visto = (m) => m.autor !== est.eu.id ? "" : m.lida ? `<span class="msg-visto lida" title="Lida" aria-label="Lida">${ICO_CHAT.visto2}</span>` : `<span class="msg-visto" title="Enviada" aria-label="Enviada">${ICO_CHAT.visto1}</span>`;
    const hora = (iso) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    const corpoMsg = (t) => {
      const mp = RE_PET_MSG.exec(t);
      if (!mp) return `<p>${fmt(t)}</p>`;
      const resto = t.replace(mp[0], "").trim();
      return `${resto ? `<p>${fmt(resto)}</p>` : ""}<a class="msg-pet" href="${linkPerfil(mp[1])}" data-pet="${esc(mp[2])}"><span class="msg-pet-foto"></span><span class="msg-pet-txt"><b>Pet</b><small>Ver no perfil</small></span></a>`;
    };
    const tempoAudio = (n) => Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
    const audioMsg = (m) => m.audio_url ? `<div class="msg-audio" data-audio="${esc(m.audio_url)}" data-seg="${Number(m.audio_seg) || 0}"><button type="button" class="aud-play" aria-label="Ouvir áudio">${ICO_CHAT.play}</button><span class="aud-barra"><span class="aud-cheio"></span></span><span class="aud-tempo">${tempoAudio(Number(m.audio_seg) || 0)}</span></div>` : "";
    const fotoMsg = (m) => m.foto_url ? `<a class="msg-foto" href="${esc(m.foto_url)}" target="_blank" rel="noopener"><img src="${esc(m.foto_url)}" alt="Foto enviada na conversa" loading="lazy"></a>` : "";
    // Resposta a um burburinho: fotinho dele em cima da mensagem (depois de 24 horas, só o aviso)
    const storyMsg = (m) => {
      if (!m.story_id) return "";
      const eu = m.autor === est.eu.id;
      const rotulo = eu ? "Você respondeu ao burburinho de " + esc(o.nome.split(" ")[0]) : "Respondeu ao seu burburinho";
      const noAr = m.story_expira && new Date(m.story_expira) > new Date() && m.story_foto && String(m.story_foto).indexOf(PASTA_FOTOS) === 0;
      return `<span class="msg-story"><small>${rotulo}</small>${noAr ? `<img src="${esc(m.story_foto)}" alt="Burburinho respondido" loading="lazy">` : '<span class="msg-story-fim">Este burburinho não está mais disponível</span>'}</span>`;
    };
    let semCoracao = false;
    const coracao = (m) => semCoracao ? "" : m.autor === est.eu.id
      ? '<span class="msg-coracao" hidden aria-label="Curtida">♥</span>'
      : `<button type="button" class="msg-curtir" data-curtir="${m.id}" aria-pressed="false" aria-label="Curtir mensagem"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/></svg></button>`;
    const avOutro = avatar(o, "msg-av");
    const item = (m) => `<li class="msg${m.autor === est.eu.id ? " minha" : ""}${RE_PET_MSG.test(m.texto) ? " com-pet" : ""}${m.foto_url ? " com-foto" : ""}${m.audio_url ? " com-audio" : ""}${m.story_id ? " com-story" : ""}" data-id="${m.id}" data-dia="${new Date(m.criado_em).toDateString()}"${m.autor === est.eu.id && !m.lida ? ' data-pendente="1"' : ""}>${m.autor === est.eu.id ? "" : avOutro}${storyMsg(m)}${fotoMsg(m)}${audioMsg(m)}${(m.foto_url && m.texto === "📷 Foto") || (m.audio_url && m.texto === "🎤 Áudio") ? "" : corpoMsg(m.texto)}<span class="msg-rodape"><time datetime="${esc(m.criado_em)}" title="${esc(horaMsg(m.criado_em))}">${hora(m.criado_em)}</time>${visto(m)}</span>${coracao(m)}${m.autor === est.eu.id ? `<button type="button" class="msg-apagar" data-apagar="${m.id}"${m.foto_url ? ` data-foto="${esc(m.foto_url)}"` : ""} aria-label="Apagar mensagem" title="Apagar mensagem"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10.2 10.8v5M13.8 10.8v5"/></svg></button>` : ""}</li>`;
    // Apagar: só as mensagens que a própria pessoa enviou; somem para os dois
    async function tirarDaTela(ids) {
      ids.forEach((mid) => { const li = ol.querySelector(`.msg[data-id="${mid}"]`); if (li) li.remove(); });
      if (ol.querySelector(".msg")) depois(); else { ol.innerHTML = ""; await carregar(); }
    }
    ol.addEventListener("click", async (e) => {
      const b = e.target.closest(".msg-apagar"); if (!b || b.disabled) return;
      if (!confirm("Apagar esta mensagem?\n\nEla some para você e para " + o.nome.split(" ")[0] + ". Isso não pode ser desfeito.")) return;
      b.disabled = true;
      const li = b.closest(".msg"), audio = li.querySelector(".msg-audio");
      const r = await sb.rpc("apagar_mensagem", { p_mensagem: Number(b.dataset.apagar) });
      if (r.error) { b.disabled = false; toast(/function public\.apagar_mensagem/.test(r.error.message || "") ? "Apagar mensagens fica disponível em instantes." : erroMsg(r.error)); return; }
      if (audio) {
        if (audio._el) audio._el.pause();
        const pasta = "/object/public/audios/", url = audio.dataset.audio, k = url.indexOf(pasta);
        if (k > 0) sb.storage.from("audios").remove([url.slice(k + pasta.length)]).catch(() => {});
      }
      if (b.dataset.foto) C.apagarFoto(b.dataset.foto);
      await tirarDaTela([b.dataset.apagar]);
      toast("Mensagem apagada.");
    });
    // A outra pessoa apagou uma mensagem: some daqui também
    async function conferirApagadas() {
      const ids = [...ol.querySelectorAll(".msg")].slice(-80).map((li) => Number(li.dataset.id));
      if (!ids.length) return;
      const r = await sb.from("mensagens").select("id").eq("conversa", id).in("id", ids);
      if (r.error || !r.data) return;
      const ficaram = new Set(r.data.map((x) => Number(x.id)));
      const sairam = ids.filter((x) => !ficaram.has(x));
      if (sairam.length) await tirarDaTela(sairam);
    }
    // Corações: quem curtiu cada mensagem (as duas pessoas veem)
    async function atualizarCoracoes() {
      if (semCoracao) return;
      const ids = [...ol.querySelectorAll(".msg")].slice(-80).map((li) => Number(li.dataset.id));
      if (!ids.length) return;
      const r = await sb.from("mensagens_curtidas").select("mensagem,usuario").in("mensagem", ids);
      if (r.error) { semCoracao = true; ol.querySelectorAll(".msg-curtir,.msg-coracao").forEach((x) => x.remove()); return; }
      const curtidas = new Set((r.data || []).map((x) => x.mensagem + ":" + x.usuario));
      ids.forEach((mid) => {
        const li = ol.querySelector(`[data-id="${mid}"]`); if (!li) return;
        const b = li.querySelector(".msg-curtir");
        if (b) { const on = curtidas.has(mid + ":" + est.eu.id); b.setAttribute("aria-pressed", on); b.classList.toggle("ativa", on); }
        const c = li.querySelector(".msg-coracao");
        if (c) c.hidden = !curtidas.has(mid + ":" + o.id);
      });
    }
    ol.addEventListener("click", async (e) => {
      const b = e.target.closest(".msg-curtir"); if (!b) return;
      const on = b.getAttribute("aria-pressed") !== "true";
      b.setAttribute("aria-pressed", on); b.classList.toggle("ativa", on);
      if (on) { b.classList.remove("pulso"); void b.offsetWidth; b.classList.add("pulso"); }
      const r = await sb.rpc("curtir_mensagem", { p_mensagem: Number(b.dataset.curtir), p_curtir: on });
      if (r.error) { b.setAttribute("aria-pressed", !on); b.classList.toggle("ativa", !on); toast(/curtir_mensagem/.test(r.error.message || "") ? "Curtir mensagens fica disponível em instantes." : erroMsg(r.error)); }
    });
    // Áudio: um toca por vez, com barra de progresso
    let tocando = null;
    ol.addEventListener("click", (e) => {
      const b = e.target.closest(".aud-play"); if (!b) return;
      const caixa = b.closest(".msg-audio");
      if (tocando && tocando.caixa !== caixa) { tocando.el.pause(); }
      if (!caixa._el) {
        const el = new Audio(caixa.dataset.audio); el.preload = "auto"; caixa._el = el;
        const cheio = caixa.querySelector(".aud-cheio"), t = caixa.querySelector(".aud-tempo"), total = Number(caixa.dataset.seg) || 0;
        el.addEventListener("timeupdate", () => { const d = isFinite(el.duration) && el.duration > 0 ? el.duration : total || 1; cheio.style.width = Math.min(100, el.currentTime / d * 100) + "%"; t.textContent = tempoAudio(el.currentTime); });
        el.addEventListener("play", () => { b.innerHTML = ICO_CHAT.pausa; b.setAttribute("aria-label", "Pausar áudio"); caixa.classList.add("tocando"); });
        el.addEventListener("pause", () => { b.innerHTML = ICO_CHAT.play; b.setAttribute("aria-label", "Ouvir áudio"); caixa.classList.remove("tocando"); });
        el.addEventListener("ended", () => { cheio.style.width = "0%"; t.textContent = tempoAudio(total); el.currentTime = 0; });
        el.addEventListener("error", () => toast("Não deu para tocar esse áudio neste aparelho."));
        caixa.querySelector(".aud-barra").addEventListener("click", (ev) => {
          const r = ev.currentTarget.getBoundingClientRect(), d = isFinite(el.duration) && el.duration > 0 ? el.duration : total;
          if (d) el.currentTime = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * d;
        });
      }
      tocando = { caixa, el: caixa._el };
      if (caixa._el.paused) caixa._el.play().catch(() => toast("Não deu para tocar esse áudio neste aparelho.")); else caixa._el.pause();
    });
    window.addEventListener("pagehide", () => { if (tocando) tocando.el.pause(); });
    // Foto da conversa abre por cima da página, com botão de fechar
    ol.addEventListener("click", (e) => {
      const a = e.target.closest(".msg-foto"); if (!a) return;
      e.preventDefault(); verFoto(a.getAttribute("href"));
    });
    // Toque duplo na mensagem da outra pessoa também curte
    ol.addEventListener("dblclick", (e) => {
      const li = e.target.closest(".msg:not(.minha)"); if (!li || e.target.closest("a")) return;
      const b = li.querySelector(".msg-curtir"); if (b && b.getAttribute("aria-pressed") !== "true") b.click();
    });
    // Separadores de data (Hoje, Ontem, 12 de nov. de 2026)
    function nomeDia(ds) {
      const d = new Date(ds), hoje = new Date(), ontem = new Date(Date.now() - 864e5);
      if (d.toDateString() === hoje.toDateString()) return "Hoje";
      if (d.toDateString() === ontem.toDateString()) return "Ontem";
      return d.toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" });
    }
    function separar() {
      ol.querySelectorAll(".chat-dia").forEach((x) => x.remove());
      let antes = "";
      ol.querySelectorAll(".msg").forEach((li) => {
        if (li.dataset.dia !== antes) li.insertAdjacentHTML("beforebegin", `<li class="chat-dia" aria-hidden="true"><span>${nomeDia(li.dataset.dia)}</span></li>`);
        antes = li.dataset.dia;
      });
    }
    // Cartão dos pets compartilhados
    const petsVistos = new Map();
    async function cartoesPet() {
      const els = [...ol.querySelectorAll(".msg-pet:not([data-ok])")]; if (!els.length) return;
      const falta = [...new Set(els.map((a) => a.dataset.pet).filter((x) => !petsVistos.has(x)))];
      if (falta.length) {
        const r = await sb.from("pets").select("id,nome,raca,foto_url").in("id", falta);
        (r.data || []).forEach((x) => petsVistos.set(x.id, x));
        falta.forEach((x) => { if (!petsVistos.has(x)) petsVistos.set(x, null); });
      }
      els.forEach((a) => {
        const pt = petsVistos.get(a.dataset.pet); a.dataset.ok = "1";
        if (!pt) { a.querySelector("b").textContent = "Pet indisponível"; return; }
        a.querySelector(".msg-pet-foto").innerHTML = pt.foto_url ? `<img src="${esc(pt.foto_url)}" alt="" loading="lazy">` : ICO_CHAT.pata;
        a.querySelector("b").textContent = pt.nome;
        a.querySelector("small").textContent = (pt.raca ? pt.raca + " · " : "") + "Ver no perfil";
      });
    }
    function depois() { separar(); cartoesPet(); atualizarCoracoes(); }
    function noFim() { corpo.scrollTop = corpo.scrollHeight; }
    // Fotos carregam depois: se a pessoa está no fim da conversa, continua no fim
    let colado = true;
    corpo.addEventListener("scroll", () => { colado = corpo.scrollHeight - corpo.scrollTop - corpo.clientHeight < 80; }, { passive: true });
    ol.addEventListener("load", (e) => { if (e.target.tagName === "IMG" && colado) noFim(); }, true);
    async function carregar(antes) {
      let qy = sb.from("mensagens").select("*").eq("conversa", id).order("id", { ascending: false }).limit(50);
      if (antes) qy = qy.lt("id", antes);
      const r = await qy;
      if (r.error) { toast(erroMsg(r.error)); return; }
      const msgs = (r.data || []).reverse();
      if (!msgs.length) { if (!antes) ol.innerHTML = `<li class="chat-vazio">Diga olá para ${esc(o.nome.split(" ")[0])}! 👋<small>Nunca envie senhas nem pague nada a quem você não conhece. Viu algo estranho? Toque em ⋯ para bloquear ou denunciar.</small></li>`; return; }
      const altura = corpo.scrollHeight;
      ol.insertAdjacentHTML(antes ? "afterbegin" : "beforeend", msgs.map(item).join(""));
      primeiro = msgs[0].id;
      depois();
      if (!antes) { ultimo = msgs[msgs.length - 1].id; noFim(); } else corpo.scrollTop = corpo.scrollHeight - altura;
      document.getElementById("chat-antigas").hidden = (r.data || []).length < 50;
    }
    // Minhas mensagens que a pessoa já leu ganham os dois vistos
    async function atualizarVistos() {
      const pend = [...ol.querySelectorAll(".msg[data-pendente]")].map((li) => Number(li.dataset.id));
      if (!pend.length) return;
      const r = await sb.from("mensagens").select("id").in("id", pend.slice(-60)).eq("lida", true);
      (r.data || []).forEach((x) => {
        const li = ol.querySelector(`[data-id="${x.id}"]`); if (!li) return;
        li.removeAttribute("data-pendente");
        const v = li.querySelector(".msg-visto"); if (v) v.outerHTML = `<span class="msg-visto lida" title="Lida" aria-label="Lida">${ICO_CHAT.visto2}</span>`;
      });
    }
    let voltas = 0;
    async function novas() {
      if (document.hidden) return;
      atualizarVistos();
      if (++voltas % 2 === 0) { atualizarCoracoes(); await conferirApagadas(); }
      const r = await sb.from("mensagens").select("*").eq("conversa", id).gt("id", ultimo).order("id").limit(50);
      if (r.error || !r.data || !r.data.length) return;
      const v = ol.querySelector(".chat-vazio"); if (v) v.remove();
      const perto = corpo.scrollHeight - corpo.scrollTop - corpo.clientHeight < 120;
      r.data.filter((m) => !ol.querySelector(`[data-id="${m.id}"]`)).forEach((m) => ol.insertAdjacentHTML("beforeend", item(m)));
      depois();
      ultimo = r.data[r.data.length - 1].id;
      if (perto) noFim();
      if (r.data.some((m) => m.autor !== est.eu.id)) { await sb.rpc("ler_conversa", { p_conversa: id }); contarAvisos(); }
    }
    await carregar();
    await sb.rpc("ler_conversa", { p_conversa: id }); contarAvisos();
    document.getElementById("chat-antigas").addEventListener("click", () => carregar(primeiro));
    clearInterval(window.__chatTimer); timer = window.__chatTimer = setInterval(novas, 4000);
    window.addEventListener("pagehide", () => clearInterval(timer));
    const f = document.getElementById("chat-form");
    if (!f) return;
    const ta = f.querySelector("textarea"), bt = f.querySelector("button[type=submit]");
    const mic = document.getElementById("chat-mic");
    const podeGravar = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
    const ajustar = () => {
      ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 140) + "px";
      const tem = !!ta.value.trim(); bt.disabled = !tem;
      if (podeGravar) { bt.hidden = !tem; mic.hidden = tem; }
    };
    ajustar();
    ta.addEventListener("input", ajustar);
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(hover: hover)").matches) { e.preventDefault(); f.requestSubmit(); } });
    async function enviar(texto, foto, audio) {
      const args = { p_conversa: id, p_texto: texto };
      if (foto) args.p_foto = foto;
      if (audio) { args.p_audio = audio.url; args.p_audio_seg = audio.seg; }
      const r = await sb.rpc("enviar_mensagem", args);
      if (r.error) {
        const semFuncao = /p_foto|p_audio|enviar_mensagem|function/i.test(r.error.message || "");
        toast(audio && semFuncao ? "Áudio no chat fica disponível em instantes." : foto && semFuncao ? "Enviar fotos no chat fica disponível em instantes." : erroMsg(r.error));
        return false;
      }
      const v = ol.querySelector(".chat-vazio"); if (v) v.remove();
      const m = Array.isArray(r.data) ? r.data[0] : r.data;
      if (m && !ol.querySelector(`[data-id="${m.id}"]`)) { ol.insertAdjacentHTML("beforeend", item(m)); ultimo = Math.max(ultimo, m.id); depois(); }
      noFim();
      return true;
    }
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const texto = ta.value.trim(); if (!texto) return;
      bt.disabled = true;
      if (!(await enviar(texto))) { bt.disabled = false; return; }
      ta.value = ""; ajustar(); ta.focus();
    });
    // ---------- Gravar áudio (toque para gravar, toque na setinha para enviar) ----------
    const barraGrav = document.getElementById("chat-gravando"), tempoGrav = document.getElementById("grav-tempo");
    let grav = null;
    function tipoAudio() {
      const op = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
      return op.find((t) => { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } }) || "";
    }
    function mostrarGravando(sim) {
      barraGrav.hidden = !sim;
      f.classList.toggle("gravando", sim);
    }
    async function comecarGravacao() {
      if (grav) return;
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
      catch (e) { toast("Libere o microfone para o Abanô nas configurações do navegador para gravar áudio."); return; }
      const tipo = tipoAudio();
      let rec;
      try { rec = new MediaRecorder(stream, Object.assign({ audioBitsPerSecond: 32000 }, tipo ? { mimeType: tipo } : {})); }
      catch (e) { stream.getTracks().forEach((t) => t.stop()); toast("Este navegador não consegue gravar áudio."); return; }
      const partes = [];
      grav = { rec, stream, partes, inicio: Date.now(), cancelado: false, timer: null };
      rec.addEventListener("dataavailable", (e) => { if (e.data && e.data.size) partes.push(e.data); });
      rec.start(1000);
      mostrarGravando(true);
      tempoGrav.textContent = "0:00";
      grav.timer = setInterval(() => {
        const s = Math.floor((Date.now() - grav.inicio) / 1000);
        tempoGrav.textContent = tempoAudio(s);
        if (s >= 120) terminarGravacao(true);
      }, 250);
    }
    function pararGravacao() {
      return new Promise((ok) => {
        const g = grav; if (!g) return ok(null);
        clearInterval(g.timer);
        g.rec.addEventListener("stop", () => { g.stream.getTracks().forEach((t) => t.stop()); ok(g); }, { once: true });
        try { g.rec.stop(); } catch (e) { g.stream.getTracks().forEach((t) => t.stop()); ok(g); }
      });
    }
    async function terminarGravacao(enviarAudio) {
      const g = await pararGravacao(); grav = null; mostrarGravando(false);
      if (!g || !enviarAudio) return;
      const seg = Math.max(1, Math.round((Date.now() - g.inicio) / 1000));
      if (seg < 1 || !g.partes.length) { toast("Áudio muito curto."); return; }
      const tipo = (g.rec.mimeType || g.partes[0].type || "audio/webm").split(";")[0];
      const blob = new Blob(g.partes, { type: tipo });
      if (blob.size > 2 * 1024 * 1024) { toast("Esse áudio ficou grande demais. Tente um mais curto."); return; }
      const ext = /mp4|aac/.test(tipo) ? "m4a" : /ogg/.test(tipo) ? "ogg" : "webm";
      const caminho = est.eu.id + "/conversa-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + "." + ext;
      mic.disabled = true; toast("Enviando o áudio…");
      const up = await sb.storage.from("audios").upload(caminho, blob, { contentType: tipo, cacheControl: "31536000", upsert: false });
      if (up.error) { mic.disabled = false; toast(/bucket|not found|mime|type/i.test(up.error.message || "") ? "Áudio no chat fica disponível em instantes." : "Não deu para enviar o áudio. Tente de novo."); return; }
      const url = SUPABASE_URL + "/storage/v1/object/public/audios/" + caminho;
      const ok = await enviar("", null, { url, seg: Math.min(seg, 120) });
      mic.disabled = false;
      if (!ok) sb.storage.from("audios").remove([caminho]).catch(() => {});
    }
    if (podeGravar) {
      mic.addEventListener("click", comecarGravacao);
      document.getElementById("grav-enviar").addEventListener("click", () => terminarGravacao(true));
      document.getElementById("grav-cancelar").addEventListener("click", () => terminarGravacao(false));
      window.addEventListener("pagehide", () => { if (grav) terminarGravacao(false); });
    }
    // "+": enviar foto ou compartilhar um dos seus pets
    const inFoto = document.getElementById("chat-foto");
    inFoto.addEventListener("change", async () => {
      const arq = inFoto.files[0]; inFoto.value = ""; if (!arq) return;
      if (!/^image\//.test(arq.type) && !/\.heic$/i.test(arq.name)) { toast("Escolha uma foto."); return; }
      const ab = document.getElementById("chat-anexar"); ab.disabled = true;
      toast("Enviando a foto…");
      let url = null;
      try { url = await C.enviarFoto(est.eu.id, "conversa", arq); } catch (err) { ab.disabled = false; toast(err.message || "Não deu para enviar a foto."); return; }
      const ok = await enviar("", url);
      ab.disabled = false;
      if (!ok && C.apagarFoto) C.apagarFoto(url);
    });
    document.getElementById("chat-anexar").addEventListener("click", () => {
      abrirOpcoes([["📷 Enviar uma foto", () => inFoto.click()], ["🐾 Compartilhar um pet", compartilharPet]]);
    });
    async function compartilharPet() {
      const j = janelaSimples("Compartilhar um pet");
      const r = await sb.from("pets").select("id,nome,raca,foto_url").eq("dono", est.eu.id).order("criado_em");
      if (!j.aberta()) return;
      const ps = r.data || [];
      j.corpo.innerHTML = ps.length ? `<p class="convite-nota">Escolha um pet para mostrar para ${esc(o.nome.split(" ")[0])}. A pessoa vê a foto e abre o seu perfil.</p><ul class="lista-pessoas">${ps.map((pt) => `<li><span class="pessoa">${avatar({ nome: pt.nome, foto_url: pt.foto_url })}<span><b>${esc(pt.nome)}</b><small>${esc(pt.raca || "")}</small></span></span><button type="button" class="btn btn-peq" data-partilhar-pet="${esc(pt.id)}">Enviar</button></li>`).join("")}</ul>`
        : `<p class="convite-nota">Você ainda não cadastrou nenhum pet.</p><a class="btn" href="conta.html#pets">Cadastrar pet</a>`;
      j.corpo.addEventListener("click", async (e) => {
        const b = e.target.closest("[data-partilhar-pet]"); if (!b) return;
        const pt = ps.find((x) => x.id === b.dataset.partilharPet); if (!pt) return;
        b.disabled = true;
        const ok = await enviar(`🐾 Conheça ${pt.nome}! https://abano.com.br/comunidade/?u=${est.eu.usuario}#pet-${pt.id}`);
        if (ok) j.fechar(); else b.disabled = false;
      });
    }
    if (window.matchMedia("(hover: hover)").matches) ta.focus();
  }

  // ---------- Membros destaque (mural) ----------
  const linkInsta = (h) => h ? `<a class="destaque-insta" href="https://www.instagram.com/${encodeURIComponent(h)}/" target="_blank" rel="noopener nofollow">${ICONE.insta}<span>@${esc(h)}</span></a>` : "";
  const COMO_DESTAQUE = `<ul class="como-destaque">
      <li><b>Publique</b> fotos, dicas e histórias do seu pet</li>
      <li><b>Responda perguntas</b> de outros tutores com a sua experiência</li>
      <li><b>Comente e incentive</b> as publicações da comunidade</li>
      <li><b>Receba curtidas</b> pelo que você compartilha</li></ul>
    <p class="destaque-nota">O ranking soma a participação dos últimos 10 dias e é atualizado o tempo todo. Coloque seu Instagram em <a href="conta.html">Minha conta</a> para ele aparecer embaixo da sua foto no mural.</p>`;
  function cartaoDestaque(m, i) {
    const local = [m.cidade, m.estado].filter(Boolean).join(" / ");
    const numeros = [[m.publicacoes, "publicação", "publicações"], [m.respostas, "resposta", "respostas"], [m.comentarios, "comentário", "comentários"]]
      .filter((x) => x[0]).map((x) => plural(x[0], x[1], x[2])).join(" · ");
    return `<li class="destaque${i < 3 ? " top" + (i + 1) : ""}">
      <span class="destaque-pos" aria-label="${i + 1}º lugar">${i + 1}º</span>
      <a href="${linkPerfil(m.usuario)}" class="destaque-quem">${avatar(m, "grande")}<b>${esc(m.nome)}</b><small>@${esc(m.usuario)}${local ? " · " + esc(local) : ""}</small></a>
      ${linkInsta(m.instagram)}
      <span class="destaque-num">${numeros || plural(m.curtidas, "curtida recebida", "curtidas recebidas")}</span>
    </li>`;
  }
  async function telaDestaques() {
    definirMeta("Membros destaque | Comunidade Abanô", "Os tutores que mais participam da Comunidade Abanô: publicam, respondem, comentam e ajudam outros tutores.", "comunidade/?v=destaques");
    centro.innerHTML = `${voltar("comunidade/")}<header class="tela-topo destaque-topo"><span class="destaque-ico" aria-hidden="true">${ICONE.estrela}</span><h1>Membros destaque</h1><p>Os tutores que mais participaram da Comunidade nos últimos 10 dias: publicando, respondendo, comentando e ajudando outros tutores.</p></header>
      <ol class="mural-destaques" id="mural"><li class="carregando">Carregando…</li></ol>
      <section class="caixa-destaque"><h2>Como virar destaque</h2>${COMO_DESTAQUE}</section>`;
    const r = await destaquesSemOficial(null, 5);
    const ol = document.getElementById("mural");
    if (r.error) { ol.outerHTML = vazio("Mural quase pronto", /membros_destaque/.test(r.error.message || "") ? "Falta ativar os destaques no banco de dados do Abanô." : erroMsg(r.error)); return; }
    const lista = (r.data || []).filter((m) => !est.bloqueados.has(m.id));
    ol.innerHTML = lista.length ? lista.map(cartaoDestaque).join("")
      : `<li class="avisos-vazio">${vazio("O mural está esperando você", "Ainda ninguém somou pontos suficientes este mês. Publique, comente e responda para aparecer aqui primeiro!", '<a class="btn" href="comunidade/">Ir para o feed</a>')}</li>`;
  }
  // Caixa no clube: chama para virar destaque e mostra os 3 que mais participam ali
  function telaSalvos() {
    definirMeta("Salvos | Comunidade Abanô", null, "comunidade/?v=salvos");
    if (!exigir({ tipo: "salvos" })) { centro.innerHTML = voltar("comunidade/") + vazio("Suas publicações salvas", "Entre na sua conta para ver o que você salvou."); return; }
    centro.innerHTML = voltar("comunidade/") + '<header class="tela-topo"><h1>Salvos</h1><p>Só você vê o que salvou.</p></header><div id="feed"></div>';
    lista(document.getElementById("feed"), { tipo: "salvos" }, vazio("Nada salvo ainda", "Toque no marcador de uma publicação para guardar e ler depois."));
  }

  // ---------- Coluna lateral ----------
  async function lateral() {
    const ev = document.getElementById("lado-eventos"), cl = document.getElementById("lado-clubes");
    const [e, c] = await Promise.all([
      Promise.resolve(null),
      sb.from("clubes").select("*").order("total_membros", { ascending: false }).order("ordem").limit(7)
    ]);
    if (ev) calendarioLado(ev);
    if (cl) cl.innerHTML = (c.data || []).length
      ? `<ul class="lado-lista">${c.data.map((x) => `<li data-clube="${esc(x.id)}"><a href="${linkClube(x.id)}"><b>${esc(x.nome)}</b></a><small class="membros">${textoMembros(x.total_membros)}</small></li>`).join("")}</ul><a class="ver-todos" href="comunidade/?v=clubes">Ver todos os clubes</a>`
      : '<p class="sub">Não deu para carregar os clubes.</p>';
    alertasPerto();
    destaquesLado();
    botaoLado();
  }
  // Telas menores: a coluna da direita fica no fim da página. Um botão fixo abre
  // a agenda, os destaques e os clubes por cima, sem precisar passar por todo o feed.
  function botaoLado() {
    const lado = document.querySelector(".com-lado");
    if (!lado || document.querySelector(".btn-lado") || q.get("v") === "mensagens") return;
    const b = document.createElement("button");
    b.type = "button"; b.className = "btn-lado";
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/></svg><span>Agenda e destaques</span>';
    b.title = "Arraste para mudar de lugar";
    document.body.appendChild(b);
    // Dá para arrastar o botão para qualquer canto da tela; o lugar fica guardado neste aparelho
    const CHAVE_POS = "abano-btn-lado";
    const colocar = (x, y) => {
      const m = 8, w = b.offsetWidth, h = b.offsetHeight;
      x = Math.max(m, Math.min(innerWidth - w - m, x)); y = Math.max(m + 56, Math.min(innerHeight - h - m, y));
      b.style.left = x + "px"; b.style.top = y + "px"; b.style.right = "auto"; b.style.bottom = "auto";
      return { x, y };
    };
    try { const p = JSON.parse(localStorage.getItem(CHAVE_POS) || "null"); if (p) requestAnimationFrame(() => colocar(p.x * innerWidth, p.y * innerHeight)); } catch (e) {}
    addEventListener("resize", () => { if (b.style.left) colocar(parseFloat(b.style.left), parseFloat(b.style.top)); });
    let arr = null, arrastou = false;
    b.addEventListener("pointerdown", (e) => {
      const r = b.getBoundingClientRect();
      arr = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY };
      arrastou = false;
    });
    b.addEventListener("pointermove", (e) => {
      if (!arr || e.pointerId !== arr.id) return;
      if (!arrastou && Math.hypot(e.clientX - arr.x0, e.clientY - arr.y0) < 8) return;
      if (!arrastou) { arrastou = true; b.classList.add("arrastando"); try { b.setPointerCapture(e.pointerId); } catch (er) {} }
      colocar(e.clientX - arr.dx, e.clientY - arr.dy);
    });
    const soltar = () => {
      if (!arr) return;
      arr = null; b.classList.remove("arrastando");
      if (arrastou) try { localStorage.setItem(CHAVE_POS, JSON.stringify({ x: parseFloat(b.style.left) / innerWidth, y: parseFloat(b.style.top) / innerHeight })); } catch (e) {}
    };
    b.addEventListener("pointerup", soltar); b.addEventListener("pointercancel", soltar);
    b.addEventListener("click", (e) => { if (arrastou) { e.preventDefault(); e.stopImmediatePropagation(); arrastou = false; } }, true);
    b.addEventListener("click", () => {
      const filhos = [...lado.children];
      const j = janelaSimples("Agenda e destaques", () => { filhos.forEach((f) => lado.appendChild(f)); });
      j.d.classList.add("janela-lado");
      j.corpo.innerHTML = "";
      // A agenda vem primeiro; ao fechar, tudo volta para a ordem original da coluna
      [...filhos].sort((x, y) => (y.classList.contains("lado-cal") ? 1 : 0) - (x.classList.contains("lado-cal") ? 1 : 0)).forEach((f) => j.corpo.appendChild(f));
      // Tocar num link leva para outra página: fecha a janela antes
      j.corpo.addEventListener("click", (e) => { if (e.target.closest("a[href]")) j.fechar(); });
    });
  }
  // ---------- Calendário da Agenda Pet (lateral) ----------
  // Os dias com evento ficam marcados; tocar no dia abre a Agenda Pet do site naquele dia.
  const diaBR = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
  const MESES_CAL = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  async function calendarioLado(caixa) {
    const hoje = diaBR(new Date().toISOString());
    let ano = +hoje.slice(0, 4), mes = +hoje.slice(5, 7) - 1;
    const primeiro = `${ano}-${String(mes + 1).padStart(2, "0")}-01T03:00:00Z`;
    const r = await sb.from("eventos").select("id,titulo,inicio,fim,cidade,estado,profissional").or(`inicio.gte.${primeiro},fim.gte.${primeiro}`).order("inicio").limit(500);
    const porDia = new Map();
    (r.data || []).forEach((e) => {
      const ini = diaBR(e.inicio), fim = e.fim ? diaBR(e.fim) : ini;
      for (let d = new Date(ini + "T12:00:00Z"); d.toISOString().slice(0, 10) <= fim; d.setUTCDate(d.getUTCDate() + 1)) {
        const k = d.toISOString().slice(0, 10);
        if (!porDia.has(k)) porDia.set(k, []);
        porDia.get(k).push(e);
      }
    });
    const proximos = (r.data || []).filter((e) => !e.profissional && (e.fim ? diaBR(e.fim) : diaBR(e.inicio)) >= hoje);
    function desenhar() {
      const inicioMes = new Date(Date.UTC(ano, mes, 1)), dias = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
      const vazios = inicioMes.getUTCDay();
      const ehMesAtual = ano === +hoje.slice(0, 4) && mes === +hoje.slice(5, 7) - 1;
      let celulas = "";
      for (let i = 0; i < vazios; i++) celulas += '<span class="cal-vazio"></span>';
      for (let d = 1; d <= dias; d++) {
        const k = `${ano}-${String(mes + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        const evs = porDia.get(k) || [], passado = k < hoje;
        const cls = ["cal-dia", evs.length ? "tem" : "", k === hoje ? "hoje" : "", passado ? "passado" : ""].filter(Boolean).join(" ");
        const nomes = evs.map((e) => e.titulo + (e.cidade ? " (" + e.cidade + (e.estado ? "/" + e.estado : "") + ")" : "")).join(" · ");
        celulas += evs.length
          ? `<a class="${cls}" href="eventos.html?d=${k}" title="${esc(nomes)}" aria-label="${d} de ${MESES_CAL[mes]}: ${evs.length === 1 ? "1 evento" : evs.length + " eventos"}. ${esc(nomes)}"><span>${d}</span><i aria-hidden="true">${evs.length > 1 ? evs.length : ""}</i></a>`
          : `<span class="${cls}">${d}</span>`;
      }
      const prox = proximos[0];
      caixa.innerHTML = `<div class="cal">
          <div class="cal-topo"><button type="button" class="cal-seta" data-cal="-1" aria-label="Mês anterior"${ehMesAtual ? " disabled" : ""}>‹</button><b>${MESES_CAL[mes]} ${ano}</b><button type="button" class="cal-seta" data-cal="1" aria-label="Próximo mês">›</button></div>
          <div class="cal-sem" aria-hidden="true"><span>D</span><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span></div>
          <div class="cal-grade">${celulas}</div>
        </div>
        ${prox ? `<p class="cal-prox"><small>Próximo evento</small><a href="eventos.html?e=${esc(prox.id)}"><b>${esc(prox.titulo)}</b></a><small>${new Date(prox.inicio).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "numeric", month: "short" })}${prox.cidade ? " · " + esc(prox.cidade) + (prox.estado ? "/" + esc(prox.estado) : "") : ""}</small></p>` : ""}
        <a class="ver-todos" href="eventos.html">Ver a Agenda Pet</a>`;
      caixa.querySelectorAll("[data-cal]").forEach((b) => b.addEventListener("click", () => {
        mes += +b.dataset.cal;
        if (mes < 0) { mes = 11; ano--; } else if (mes > 11) { mes = 0; ano++; }
        desenhar();
      }));
    }
    desenhar();
  }

  async function destaquesLado() {
    const lado = document.querySelector(".com-lado");
    if (!lado || document.getElementById("lado-destaques")) return;
    const r = await destaquesSemOficial(null, 3);
    if (r.error || !r.data || !r.data.length) return;
    const caixa = document.createElement("section");
    caixa.className = "lado-caixa lado-destaques"; caixa.id = "lado-destaques";
    caixa.innerHTML = `<h2>${ICONE.estrela}Membros destaque</h2><ul class="lado-lista">${r.data.map((m, i) => `<li><a href="${linkPerfil(m.usuario)}" class="lado-pessoa">${avatar(m)}<span><b>${i + 1}º ${esc(m.nome)}</b>${m.instagram ? `<small>@${esc(m.instagram)}</small>` : `<small>@${esc(m.usuario)}</small>`}</span><svg class="lado-coroa c${i + 1}" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.5 7.6 11 12 4.5l4.4 6.5L21 7.5l-1.8 9H4.8zM5 18h14v2H5z"/></svg></a></li>`).join("")}</ul><a class="ver-todos" href="comunidade/?v=destaques">Ver o mural</a>`;
    const ref = document.getElementById("lado-perdidos") || lado.querySelector(".vitrine-ach");
    lado.insertBefore(caixa, ref ? ref.nextSibling : lado.firstChild);
  }

  // Pets desaparecidos no estado de quem está vendo (ou no Brasil todo, para visitantes)
  async function alertasPerto() {
    const lado = document.querySelector(".com-lado");
    if (!lado || document.getElementById("lado-perdidos")) return;
    const uf = est.eu && est.eu.estado;
    const r = await sb.rpc("alertas_lista", { p_estado: uf || null, p_tipo: null, p_status: "ativo" });
    if (r.error || !r.data || !r.data.length) return;
    const pasta = SUPABASE_URL + "/storage/v1/object/public/fotos/";
    const caixa = document.createElement("section");
    caixa.className = "lado-caixa lado-perdidos";
    caixa.id = "lado-perdidos";
    caixa.innerHTML = `<h2>Pets desaparecidos${uf ? " em " + esc(uf) : ""}</h2><ul class="lado-alertas">${r.data.slice(0, 3).map((x) =>
      `<li><a href="perdidos.html?a=${esc(x.id)}">${String(x.foto_url || "").indexOf(pasta) === 0 ? `<img src="${esc(x.foto_url)}" alt="" loading="lazy">` : "<span></span>"}<span><b>${esc(x.nome || (x.tipo === "encontrado" ? "Procura-se o dono" : "Pet"))}</b><small><em class="${x.tipo}">${x.tipo === "perdido" ? "Perdido" : "Procura o dono"}</em> · ${esc(x.bairro)}, ${esc(x.cidade)}</small></span></a></li>`).join("")}</ul>
      <a class="ver-todos" href="perdidos.html">Ver todos os alertas</a>`;
    const ach = lado.querySelector(".vitrine-ach");
    lado.insertBefore(caixa, ach ? ach.nextSibling : lado.firstChild);
  }

  function marcarMenu() {
    let rotaAtual = "feed";
    if (q.get("f") === "perguntas") rotaAtual = "perguntas";
    else if (q.get("v") === "clubes") rotaAtual = q.get("meus") ? "meus-clubes" : "clubes";
    else if (q.get("v")) rotaAtual = q.get("v");
    else if (q.get("u") === "eu" || (est.eu && q.get("u") === est.eu.usuario)) rotaAtual = location.hash === "#publicacoes" ? "publicacoes" : "perfil";
    else if (q.get("c")) rotaAtual = "clubes";
    document.querySelectorAll(".com-menu [data-rota]").forEach((a) => {
      if (a.dataset.rota === rotaAtual) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
  }

  function rota() {
    // Mensagens ocupam a tela sozinhas (sem menu, destaques e rodapé)
    const raiz = document.documentElement;
    raiz.classList.toggle("tela-chat", !q.get("p") && !q.get("c") && !q.get("u") && q.get("v") === "mensagens");
    raiz.classList.toggle("tela-conversa", raiz.classList.contains("tela-chat") && !!q.get("conversa"));
    if (raiz.classList.contains("tela-chat")) {
      const topo = document.querySelector("header.topo");
      raiz.style.setProperty("--chat-topo", (topo ? Math.max(0, topo.getBoundingClientRect().bottom) : 0) + "px");
    }
    if (q.get("p")) return telaPost(q.get("p"));
    if (q.get("c")) return telaClube(q.get("c"));
    if (q.get("u")) return telaPerfil(q.get("u"));
    const v = q.get("v");
    if (v === "clubes") return telaClubes(!!q.get("meus"));
    if (v === "tutores") return telaTutores();
    if (v === "salvos") return telaSalvos();
    if (v === "notificacoes") return telaNotificacoes();
    if (v === "mensagens") return telaMensagens();
    if (v === "destaques") return telaDestaques();
    if (v === "agenda") { location.replace("eventos.html"); return; }
    return telaFeed();
  }

  document.addEventListener("visibilitychange", () => { if (!document.hidden) contarAvisos(); });
  setTimeout(contarAvisos, 1500);
  (async function iniciar() {
    const [, nomes] = await Promise.all([carregarEu(), sb.from("clubes").select("id,nome")]);
    (nomes.data || []).forEach((x) => { nomesClubes[x.id] = x.nome; });
    if (est.eu && est.eu.suspenso) {
      const aviso = document.getElementById("com-aviso-suspenso");
      if (aviso) aviso.hidden = false;
    }
    // Quem entrou na conta precisa aceitar a política antes de usar a Comunidade
    if (est.eu && !est.eu.aceitou) { location.replace("conta.html?volta=" + encodeURIComponent(aqui())); return; }
    if (est.eu && (!est.eu.aceitou || !est.eu.estado)) {
      const aviso = document.getElementById("com-aviso-conta");
      if (aviso) {
        aviso.hidden = false;
        const link = aviso.querySelector("a");
        link.href = "conta.html?volta=" + encodeURIComponent(aqui());
        if (est.eu.aceitou) link.textContent = "informe o estado onde você mora";
      }
    }
    marcarMenu();
    await Promise.all([lateral(), rota()]);
    executarPendente();
  })();
})();
