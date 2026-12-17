/* =========================================================
   Abanô — Editor do Burburinho (os stories da Comunidade)
   Tudo acontece no aparelho da pessoa: fotos com gestos (arrastar,
   aproximar, afastar e girar com os dedos), texto livre, figurinhas,
   música, ajustes, filtros, grade de 2 a 6 fotos e camadas.
   Ao publicar, o que está na tela vira UMA imagem (1080 x 1920),
   que é a que vai para a Comunidade. Nada fica guardado (sem rascunho).
   Uso: window.abanoBurburinho.abrir({ aoPublicar: async (blob, musica, { link, area }) => mensagemDeErroOuNada })
   ========================================================= */
(function () {
  "use strict";
  var W = 1080, H = 1920, MAX_FOTOS = 6, MAX_CAMADAS_FOTO = 4;

  // ---------- Fontes do texto (carregadas só quando o editor abre) ----------
  var FONTES = [
    { id: "nunito", nome: "Clássica", fam: "Nunito", peso: 900, tam: 84 },
    { id: "fredoka", nome: "Redonda", fam: "Fredoka", peso: 600, tam: 86 },
    { id: "marker", nome: "Marcador", fam: "Permanent Marker", peso: 400, tam: 82 },
    { id: "anton", nome: "Forte", fam: "Anton", peso: 400, tam: 96 },
    { id: "caveat", nome: "Escrita", fam: "Caveat", peso: 700, tam: 104 }
  ];
  var URL_FONTES = "https://fonts.googleapis.com/css2?family=Fredoka:wght@600&family=Permanent+Marker&family=Anton&family=Caveat:wght@700&display=swap";
  var CORES = ["#FFFFFF", "#1E1016", "#FF5C97", "#D10F5E", "#FF8A1E", "#FFD43B", "#9BD13B", "#4FD8E8", "#C64BF5", "#7B4A2E"];
  var FUNDOS = [
    ["#FF8A1E", "#D10F5E"], ["#D10F5E", "#6A1B9A"], ["#4FD8E8", "#2F6FED"], ["#9BD13B", "#1F9D6B"],
    ["#FFD43B", "#FF8A1E"], ["#FFFFFF", "#FDEAF2"], ["#2B1622", "#1E1016"]
  ];
  var ESTILOS = ["simples", "fundo", "claro", "contorno"];

  // ---------- Figurinhas da Abanô (desenhos em SVG) ----------
  var PATA = '<ellipse cx="52" cy="92" rx="20" ry="25"/><ellipse cx="86" cy="54" rx="20" ry="26"/><ellipse cx="124" cy="54" rx="20" ry="26"/><ellipse cx="158" cy="92" rx="20" ry="25"/><path d="M105 106c-32 0-60 33-60 58 0 16 14 25 30 20l16-5a45 45 0 0 1 28 0l16 5c16 5 30-4 30-20 0-25-28-58-60-58z"/>';
  var CORACAO = 'M100 172s-74-44-74-98a40 40 0 0 1 74-21 40 40 0 0 1 74 21c0 54-74 98-74 98z';
  var FIGURINHAS = {
    "pata-rosa": '<g fill="#E8186B" stroke="#fff" stroke-width="9" paint-order="stroke">' + PATA + '</g>',
    "pata-laranja": '<g fill="#FF8A1E" stroke="#fff" stroke-width="9" paint-order="stroke">' + PATA + '</g>',
    "coracao": '<path d="' + CORACAO + '" fill="#FF5C97" stroke="#fff" stroke-width="9"/><path d="M62 64a20 20 0 0 1 24-10" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".8"/>',
    "coracao-linha": '<path d="' + CORACAO + '" fill="none" stroke="#fff" stroke-width="11" stroke-linejoin="round"/><path d="M100 140s-38-22-38-48a20 20 0 0 1 38-10 20 20 0 0 1 38 10c0 26-38 48-38 48z" fill="none" stroke="#fff" stroke-width="8" stroke-linejoin="round"/>',
    "coroa": '<path d="M28 150 18 60l50 40 32-62 32 62 50-40-10 90z" fill="#FFD43B" stroke="#7A4A00" stroke-width="8" stroke-linejoin="round"/><path d="M34 170h132" stroke="#7A4A00" stroke-width="10" stroke-linecap="round"/><circle cx="100" cy="112" r="10" fill="#FF5C97"/>',
    "osso": '<path d="M58 74a22 22 0 1 1 30-28l40 40a22 22 0 1 1 28 30 22 22 0 1 1-28 30l-40-40a22 22 0 1 1-30-32z" fill="#fff" stroke="#7B4A2E" stroke-width="9" stroke-linejoin="round" transform="rotate(8 100 100)"/>',
    "brilhos": '<g fill="#FFD43B" stroke="#fff" stroke-width="6" paint-order="stroke" stroke-linejoin="round"><path d="M80 20c6 34 14 42 48 48-34 6-42 14-48 48-6-34-14-42-48-48 34-6 42-14 48-48z"/><path d="M150 104c4 20 8 24 28 28-20 4-24 8-28 28-4-20-8-24-28-28 20-4 24-8 28-28z"/><path d="M56 132c3 14 6 17 20 20-14 3-17 6-20 20-3-14-6-17-20-20 14-3 17-6 20-20z"/></g>',
    "zzz": '<g fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"><path d="M30 120h44l-44 44h44"/><path d="M96 70h36l-36 36h36"/><path d="M150 26h28l-28 28h28"/></g><g fill="none" stroke="#7FB2FF" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M30 120h44l-44 44h44"/><path d="M96 70h36l-36 36h36"/><path d="M150 26h28l-28 28h28"/></g>',
    "balao": '<path d="M30 46h140a16 16 0 0 1 16 16v66a16 16 0 0 1-16 16H92l-40 34 6-34H30a16 16 0 0 1-16-16V62a16 16 0 0 1 16-16z" fill="#fff" stroke="#D10F5E" stroke-width="8" stroke-linejoin="round"/><circle cx="66" cy="96" r="11" fill="#D10F5E"/><circle cx="100" cy="96" r="11" fill="#FF8A1E"/><circle cx="134" cy="96" r="11" fill="#D10F5E"/>',
    "estrela": '<path d="m100 18 24 52 56 6-42 38 12 56-50-29-50 29 12-56-42-38 56-6z" fill="#FFD43B" stroke="#fff" stroke-width="9" stroke-linejoin="round"/>',
    "sol": '<g stroke="#FF8A1E" stroke-width="12" stroke-linecap="round"><path d="M100 14v24M100 162v24M14 100h24M162 100h24M39 39l17 17M144 144l17 17M161 39l-17 17M56 144l-17 17"/></g><circle cx="100" cy="100" r="44" fill="#FFD43B" stroke="#FF8A1E" stroke-width="8"/>',
    "bolinha": '<circle cx="100" cy="100" r="74" fill="#C6E33B" stroke="#fff" stroke-width="9"/><path d="M42 60c34 18 34 62 0 80M158 60c-34 18-34 62 0 80" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/>',
    "peixe": '<path d="M30 100c30-46 92-52 124 0-32 52-94 46-124 0z" fill="#4FD8E8" stroke="#fff" stroke-width="9" stroke-linejoin="round"/><path d="M150 100l34-30v60z" fill="#4FD8E8" stroke="#fff" stroke-width="9" stroke-linejoin="round"/><circle cx="70" cy="92" r="8" fill="#1E1016"/>',
    "acao": '<g stroke="#fff" stroke-width="14" stroke-linecap="round"><path d="M40 70l60 14"/><path d="M60 118l70-4"/><path d="M48 160l44-14"/></g>',
    "logo": null   // a patinha oficial (logo-pata.svg do site)
  };
  var EMOJIS = ["🐶", "🐱", "🐾", "❤️", "😍", "🥰", "😂", "😴", "🎉", "✨", "🦴", "🍖", "🎾", "🛁", "🌞", "🎂", "👑", "💛", "🐕", "🐈", "🐰", "🐦", "🐠", "🐢"];
  var FRASES = [
    { t: "Vida de pet!", fonte: "anton", cor: "#FF8A1E", estilo: "fundo", r: -0.14, rabisco: true },
    { t: "Modo descanso\nATIVADO! 😴", fonte: "marker", cor: "#D10F5E", estilo: "claro", r: -0.07 },
    { t: "Au au!", fonte: "fredoka", cor: "#FFD43B", estilo: "contorno", r: 0.08 },
    { t: "Miau!", fonte: "fredoka", cor: "#C64BF5", estilo: "claro", r: -0.08 },
    { t: "Amo meu pet 💛", fonte: "caveat", cor: "#FFFFFF", estilo: "simples", r: 0 },
    { t: "Hora do passeio!", fonte: "anton", cor: "#1F9D6B", estilo: "claro", r: -0.05 },
    { t: "Banho tomado ✨", fonte: "nunito", cor: "#4FD8E8", estilo: "fundo", r: 0.05 },
    { t: "Cadê o petisco?", fonte: "marker", cor: "#FFFFFF", estilo: "simples", r: -0.06 },
    { t: "Gangue dos huskies", fonte: "anton", cor: "#D10F5E", estilo: "fundo", r: -0.1, rabisco: true },
    { t: "Bom dia! ☀️", fonte: "fredoka", cor: "#FF8A1E", estilo: "claro", r: 0 }
  ];

  // ---------- Filtros (somados aos ajustes da pessoa) ----------
  var FILTROS = [
    { id: "original", nome: "Original", p: {} },
    { id: "vivo", nome: "Vivo", p: { c: 14, s: 35 } },
    { id: "quente", nome: "Quente", p: { w: 28, s: 8 } },
    { id: "frio", nome: "Frio", p: { w: -28, s: 4 } },
    { id: "pb", nome: "P&B", p: { s: -100, c: 14 } },
    { id: "vintage", nome: "Vintage", p: { sep: 0.35, f: 0.45, c: -8, w: 14 } },
    { id: "suave", nome: "Suave", p: { f: 0.55, c: -14, b: 6 } },
    { id: "drama", nome: "Drama", p: { c: 38, s: -18, b: -6 } }
  ];
  var AJUSTES = [["b", "Brilho"], ["c", "Contraste"], ["s", "Saturação"], ["w", "Temperatura"]];
  var GRADES = { 2: ["2v", "2h"], 3: ["3v", "3a"], 4: ["4", "4b"], 5: ["5"], 6: ["6", "6c"] };

  // ---------- Utilidades ----------
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function uid() { return Math.random().toString(36).slice(2, 9); }
  function lum(hex) { var n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; }
  function fonteDe(id) { return FONTES.find(function (f) { return f.id === id; }) || FONTES[0]; }
  function cssFonte(f, tam) { return f.peso + " " + tam + "px \"" + f.fam + "\", Nunito, system-ui, sans-serif"; }
  function novoCanvas(w, h) { var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function rrect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // ---------- Fotos: tratamento de luz e cor, pixel a pixel (igual na tela e na imagem final) ----------
  function paramsDe(doc) {
    var f = (FILTROS.find(function (x) { return x.id === doc.filtro; }) || FILTROS[0]).p, a = doc.ajuste;
    return { b: (f.b || 0) + a.b, c: (f.c || 0) + a.c, s: (f.s || 0) + a.s, w: (f.w || 0) + a.w, f: f.f || 0, sep: f.sep || 0 };
  }
  function neutro(p) { return !p.b && !p.c && !p.s && !p.w && !p.f && !p.sep; }
  function tratar(fonte, p, maxLado) {
    var esc0 = Math.min(1, (maxLado || 99999) / Math.max(fonte.width, fonte.height));
    var c = novoCanvas(fonte.width * esc0, fonte.height * esc0), ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(fonte, 0, 0, c.width, c.height);
    if (neutro(p)) return c;
    var img = ctx.getImageData(0, 0, c.width, c.height), d = img.data;
    var cc = clamp(p.c, -100, 100) * 1.28, fc = (259 * (cc + 255)) / (255 * (259 - cc));
    var lut = new Uint8ClampedArray(256), bb = clamp(p.b, -100, 100) * 0.9, fade = clamp(p.f, 0, 1) * 0.14;
    for (var i = 0; i < 256; i++) { var v = fc * (i - 128) + 128 + bb; v = v * (1 - fade) + 255 * fade; lut[i] = v; }
    var sat = 1 + clamp(p.s, -100, 100) / 100, wr = clamp(p.w, -100, 100) * 0.35, sep = clamp(p.sep, 0, 1);
    for (var k = 0; k < d.length; k += 4) {
      var r = d[k], g = d[k + 1], b = d[k + 2], l = 0.299 * r + 0.587 * g + 0.114 * b;
      if (sat !== 1) { r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat; }
      if (sep) { var sr = l * 1.07 + 18, sg = l * 0.95 + 8, sb = l * 0.78; r += (sr - r) * sep; g += (sg - g) * sep; b += (sb - b) * sep; }
      if (wr) { r += wr; b -= wr; g += wr * 0.15; }
      d[k] = lut[r < 0 ? 0 : r > 255 ? 255 : r | 0]; d[k + 1] = lut[g < 0 ? 0 : g > 255 ? 255 : g | 0]; d[k + 2] = lut[b < 0 ? 0 : b > 255 ? 255 : b | 0];
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }
  function lerFoto(arquivo) {
    return new Promise(function (ok, falha) {
      if (!arquivo || !/^image\//.test(arquivo.type)) { falha(new Error("Escolha fotos em JPG, PNG ou WebP.")); return; }
      if (arquivo.size > 25 * 1024 * 1024) { falha(new Error("Uma das fotos é muito grande (o limite é 25 MB).")); return; }
      var url = URL.createObjectURL(arquivo), img = new Image();
      img.onload = function () {
        var e = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = novoCanvas(img.naturalWidth * e, img.naturalHeight * e);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        // Cor média, para o fundo atrás da foto
        var m = novoCanvas(8, 8), mc = m.getContext("2d"); mc.drawImage(c, 0, 0, 8, 8);
        var px = mc.getImageData(0, 0, 8, 8).data, s = [0, 0, 0];
        for (var i = 0; i < px.length; i += 4) { s[0] += px[i]; s[1] += px[i + 1]; s[2] += px[i + 2]; }
        var media = s.map(function (v) { return Math.round(v / 64); });
        ok({ id: uid(), orig: c, w: c.width, h: c.height, media: media, prev: null, prevChave: "" });
      };
      img.onerror = function () { URL.revokeObjectURL(url); falha(new Error("Não deu para abrir uma das fotos. Tente outra em JPG ou PNG.")); };
      img.src = url;
    });
  }

  // ---------- Grade: onde fica cada foto (em pontos de 1080 x 1920) ----------
  function celulas(tipo) {
    var m = 36, g = 18, L = W - 2 * m, A = H - 2 * m, out = [];
    function linhas(qtds, alturas) {
      var y = m, tot = alturas ? alturas.reduce(function (a, b) { return a + b; }, 0) : qtds.length;
      qtds.forEach(function (q, li) {
        var h = (A - g * (qtds.length - 1)) * ((alturas ? alturas[li] : 1) / tot), w = (L - g * (q - 1)) / q;
        for (var k = 0; k < q; k++) out.push({ x: m + k * (w + g), y: y, w: w, h: h });
        y += h + g;
      });
    }
    switch (tipo) {
      case "2v": linhas([1, 1]); break;
      case "2h": linhas([2]); break;
      case "3v": linhas([1, 1, 1]); break;
      case "3a": linhas([1, 2], [1.4, 1]); break;
      case "4": linhas([2, 2]); break;
      case "4b": linhas([1, 3], [1.6, 1]); break;
      case "5": linhas([2, 3]); break;
      case "6": linhas([2, 2, 2]); break;
      case "6c": linhas([3, 3]); break;
      default: linhas([1]);
    }
    return out;
  }

  // ---------- Música (prévias de 30 segundos da Apple Music) ----------
  // Usada no burburinho e nas publicações do feed.
  var RE_PREVIA = /^https:\/\/audio-ssl\.itunes\.apple\.com\//, RE_CAPA = /^https:\/\/is[0-9]+-ssl\.mzstatic\.com\//, RE_LINK_M = /^https:\/\/music\.apple\.com\//;
  // Busca direto na Apple. No iPhone a Apple não responde ao site (manda abrir o app Música),
  // então, se falhar, a busca passa pela função buscar-musica do Supabase.
  var usarFuncao = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  function limparMusicas(lista) {
    return (lista || []).filter(function (x) { return x && RE_PREVIA.test(x.previa || "") && RE_CAPA.test(x.capa || ""); })
      .map(function (x) { return { titulo: String(x.titulo || "").slice(0, 150), artista: String(x.artista || "").slice(0, 150), capa: x.capa, previa: x.previa, link: RE_LINK_M.test(x.link || "") ? x.link : null }; });
  }
  async function pelaFuncao(t) {
    var base = typeof SUPABASE_URL !== "undefined" ? SUPABASE_URL : "https://igpwzidpiypzukmnskdb.supabase.co";
    var r = await fetch(base + "/functions/v1/buscar-musica?q=" + encodeURIComponent(t));
    if (!r.ok) throw new Error("busca");
    return limparMusicas((await r.json()).musicas);
  }
  async function direto(t) {
    var r = await fetch("https://itunes.apple.com/search?media=music&entity=song&country=BR&limit=25&term=" + encodeURIComponent(t));
    var j = await r.json();
    return (j.results || []).filter(function (x) { return x.trackExplicitness !== "explicit" && RE_PREVIA.test(x.previewUrl || "") && RE_CAPA.test(x.artworkUrl100 || ""); })
      .slice(0, 12).map(function (x) { return { titulo: String(x.trackName || "").slice(0, 150), artista: String(x.artistName || "").slice(0, 150), capa: x.artworkUrl100.replace("100x100bb", "300x300bb"), previa: x.previewUrl, link: RE_LINK_M.test(x.trackViewUrl || "") ? x.trackViewUrl : null }; });
  }
  async function buscarMusicas(t) {
    if (usarFuncao) { try { return await pelaFuncao(t); } catch (e) { return await direto(t); } }
    try { return await direto(t); } catch (e) { usarFuncao = true; return await pelaFuncao(t); }
  }
  // Monta a busca de música dentro de "p". o = { atual, ouvir (Audio), dica, aoUsar(m), aoTirar() }
  function montarBuscaMusica(p, o) {
    var dica = '<li class="bbe-mus-dica">Digite o nome da música ou do cantor. Toque na capa para ouvir e em <b>Usar</b> para ' + esc(o.dica) + ".</li>";
    var resultados = [];
    p.innerHTML = (o.atual ? '<div class="bbe-mus-escolhida"><img src="' + esc(o.atual.capa) + '" alt="" referrerpolicy="no-referrer"><span><b>' + esc(o.atual.titulo) + "</b><small>" + esc(o.atual.artista) + '</small></span><button type="button" class="bbe-mus-tirar">Tirar</button></div>' : "") +
      '<input type="search" class="bbe-mus-q" placeholder="Buscar música ou artista" aria-label="Buscar música" autocomplete="off"><ul class="bbe-mus-res">' + (o.atual ? "" : dica) + '</ul><p class="bbe-fonte">Prévias de 30 segundos da Apple Music.</p>';
    var q = p.querySelector(".bbe-mus-q"), ul = p.querySelector(".bbe-mus-res"), espera;
    q.addEventListener("input", function () { clearTimeout(espera); var t = q.value.trim(); espera = setTimeout(function () { buscar(t); }, 400); });
    var tirar = p.querySelector(".bbe-mus-tirar"); if (tirar) tirar.addEventListener("click", function () { o.ouvir.pause(); o.aoTirar(); });
    async function buscar(t) {
      if (t.length < 2) { ul.innerHTML = o.atual ? "" : dica; return; }
      ul.innerHTML = '<li class="bbe-info">Buscando…</li>';
      try { resultados = await buscarMusicas(t); }
      catch (err) { ul.innerHTML = '<li class="bbe-info">Não deu para buscar agora. Tente de novo em instantes.</li>'; return; }
      if (q.value.trim() !== t) return;
      if (!resultados.length) { ul.innerHTML = '<li class="bbe-info">Nenhuma música encontrada. Tente outro nome.</li>'; return; }
      ul.innerHTML = resultados.map(function (m, i) {
        return '<li><button type="button" class="bbe-ouvir" data-k="' + i + '" aria-label="Ouvir a prévia de ' + esc(m.titulo) + '"><img src="' + esc(m.capa) + '" alt="" referrerpolicy="no-referrer"><span class="bbe-play"></span></button><span class="bbe-mus"><b>' + esc(m.titulo) + "</b><small>" + esc(m.artista) + '</small></span><button type="button" class="bbe-usar" data-k="' + i + '">Usar</button></li>';
      }).join("");
      ul.querySelectorAll(".bbe-ouvir").forEach(function (b) {
        b.addEventListener("click", function () {
          var m = resultados[b.dataset.k], tocando = b.classList.contains("tocando");
          ul.querySelectorAll(".tocando").forEach(function (x) { x.classList.remove("tocando"); });
          if (tocando) { o.ouvir.pause(); return; }
          o.ouvir.src = m.previa; o.ouvir.play().catch(function () {}); b.classList.add("tocando");
          o.ouvir.onended = function () { b.classList.remove("tocando"); };
        });
      });
      ul.querySelectorAll(".bbe-usar").forEach(function (b) {
        b.addEventListener("click", function () { o.ouvir.pause(); o.aoUsar(resultados[b.dataset.k]); });
      });
    }
    return q;
  }

  // =========================================================
  var E = null;   // o editor aberto

  function abrir(opcoes) {
    if (E) return;
    if (!document.getElementById("bbe-fontes")) {
      var l = document.createElement("link"); l.id = "bbe-fontes"; l.rel = "stylesheet"; l.href = URL_FONTES; document.head.appendChild(l);
    }
    E = criarEditor(opcoes || {});
  }

  function criarEditor(opcoes) {
    var fotos = new Map();          // id -> foto lida (as fotos ficam só na memória do navegador)
    var figImgs = {};               // figurinha -> imagem
    var doc = docVazio();
    var hist = [], pos = -1;
    var sel = null, editando = null, painel = null, publicando = false;
    var musica = null, ouvir = new Audio();
    var cache = new Map();          // desenho pronto de cada texto/figurinha

    function docVazio() {
      return { modo: "vazio", grade: "", fundo: FUNDOS[0], fundoGrade: "#FFFFFF", base: null, celulas: [], itens: [], ajuste: { b: 0, c: 0, s: 0, w: 0 }, filtro: "original" };
    }

    // ---------- Montagem da tela ----------
    var d = document.createElement("dialog");
    d.className = "bbe";
    d.setAttribute("aria-labelledby", "bbe-titulo");
    d.innerHTML =
      '<div class="bbe-topo"><button type="button" class="bbe-fechar" aria-label="Fechar"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button><h2 id="bbe-titulo">Novo Burburinho</h2><span></span></div>' +
      '<div class="bbe-area"><div class="bbe-palco">' +
        '<canvas class="bbe-tela" aria-label="Seu burburinho. Arraste para mover, use dois dedos para aproximar, afastar e girar."></canvas>' +
        '<div class="bbe-guia bbe-guia-v" hidden></div><div class="bbe-guia bbe-guia-h" hidden></div>' +
        '<div class="bbe-sel" hidden><button type="button" class="bbe-h bbe-h-x" aria-label="Tirar"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg></button><span class="bbe-h bbe-h-gira" aria-label="Girar" role="button"><svg viewBox="0 0 24 24"><path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4v4.5H9"/></svg></span><span class="bbe-h bbe-h-tam" aria-label="Aumentar ou diminuir" role="button"><svg viewBox="0 0 24 24"><path d="M14 5h5v5M10 19H5v-5M19 5l-6 6M5 19l6-6"/></svg></span></div>' +
        '<div class="bbe-musica-chip" hidden></div>' +
        '<div class="bbe-inicio">' +
          '<label class="bbe-escolher"><input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple class="bbe-arq-inicio">' +
            '<span class="bbe-escolher-ico"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="15" rx="3"/><circle cx="9" cy="11" r="2"/><path d="m21 17-5-5-8 8"/></svg></span>' +
            '<b>Escolher fotos</b><span>1 foto, ou de 2 a 6 para montar uma grade</span></label>' +
          '<button type="button" class="bbe-so-texto">ou comece só com texto</button>' +
          '<p class="bbe-inicio-aviso">O burburinho fica no ar por 24 horas e depois some sozinho.</p>' +
        '</div>' +
        '<div class="bbe-flut"><div class="bbe-desfaz"><button type="button" class="bbe-undo" aria-label="Desfazer"><svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg></button><button type="button" class="bbe-redo" aria-label="Refazer"><svg viewBox="0 0 24 24"><path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg></button></div>' +
        '<button type="button" class="bbe-camadas-btn" aria-label="Camadas"><svg viewBox="0 0 24 24"><path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/></svg></button></div>' +
        '<div class="bbe-editar" hidden><button type="button" class="bbe-pronto">Pronto</button><textarea class="bbe-campo" rows="1" maxlength="160" aria-label="Texto" placeholder="Escreva aqui…"></textarea></div>' +
      '</div></div>' +
      '<div class="bbe-baixo">' +
        '<div class="bbe-ferr" role="toolbar" aria-label="Ferramentas">' +
          botaoFerr("texto", "Texto", '<path d="M5 6V4.5h14V6M12 4.5v15M9 19.5h6"/>') +
          botaoFerr("figurinha", "Figurinha", '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.2a4.5 4.5 0 0 0 7 0"/><path d="M9.2 9.8h.01M14.8 9.8h.01"/>') +
          botaoFerr("musica", "Música", '<path d="M9 18.5V6l11-2.5V16"/><circle cx="6.5" cy="18.5" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>') +
          botaoFerr("link", "Link", '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/>') +
          botaoFerr("ajustar", "Ajustar", '<path d="M4 7h10M18 7h2M4 17h4M12 17h8M4 12h3M11 12h9"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/><circle cx="9" cy="12" r="2"/>') +
          botaoFerr("filtros", "Filtros", '<circle cx="9" cy="10" r="5"/><circle cx="15" cy="10" r="5"/><circle cx="12" cy="15" r="5"/>') +
          botaoFerr("grade", "Grade", '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>') +
        '</div>' +
        '<div class="bbe-painel" aria-live="polite"></div>' +
        '<div class="bbe-acoes"><p class="bbe-aviso" role="alert" hidden></p><button type="button" class="bbe-publicar"><svg viewBox="0 0 24 24"><path d="M21 3 3 10.5l7 2.5 2.5 7z"/><path d="m10 13 4.5-4.5"/></svg>Publicar Burburinho</button></div>' +
      '</div>' +
      '<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple class="bbe-arq-grade" hidden>' +
      '<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" class="bbe-arq-camada" hidden>';
    document.body.appendChild(d);
    function $(s) { return d.querySelector(s); }
    function botaoFerr(id, nome, ico) {
      return '<button type="button" class="bbe-f" data-f="' + id + '" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true">' + ico + '</svg><span>' + nome + "</span></button>";
    }

    var tela = $(".bbe-tela"), ctx = tela.getContext("2d"), palco = $(".bbe-palco"), area = $(".bbe-area");
    var k = 0.3, dpr = Math.min(2, window.devicePixelRatio || 1);   // k = pixels de tela por ponto do burburinho

    // Figurinhas viram imagens uma vez só
    Object.keys(FIGURINHAS).forEach(function (n) {
      var img = new Image();
      img.onload = function () { pedirDesenho(); };
      img.src = n === "logo" ? "logo-pata.svg" : "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="400" height="400">' + FIGURINHAS[n] + "</svg>");
      figImgs[n] = img;
    });
    if (document.fonts) FONTES.forEach(function (f) { document.fonts.load(cssFonte(f, 60), "Aa").then(function () { cache.clear(); pedirDesenho(); }, function () {}); });

    // ---------- Tamanho do palco (9:16, cabendo na tela) ----------
    function medir() {
      var r = area.getBoundingClientRect(), h = r.height - 12, w = r.width - 24;
      if (w / h > 9 / 16) w = h * 9 / 16; else h = w * 16 / 9;
      palco.style.width = Math.floor(w) + "px"; palco.style.height = Math.floor(h) + "px";
      k = w / W;
      tela.width = Math.round(w * dpr); tela.height = Math.round(h * dpr);
      tela.style.width = Math.floor(w) + "px"; tela.style.height = Math.floor(h) + "px";
      pedirDesenho();
    }
    var ro = new ResizeObserver(medir); ro.observe(area);

    // ---------- Histórico (desfazer e refazer) ----------
    function salvar() {
      hist = hist.slice(0, pos + 1);
      hist.push(JSON.stringify(doc));
      if (hist.length > 60) hist.shift();
      pos = hist.length - 1;
      botoesHist();
    }
    function irPara(p) {
      if (p < 0 || p >= hist.length) return;
      pos = p; doc = JSON.parse(hist[pos]);
      if (sel && !acharItem(sel)) sel = null;
      botoesHist(); atualizarTudo();
    }
    function botoesHist() { $(".bbe-undo").disabled = pos <= 0; $(".bbe-redo").disabled = pos >= hist.length - 1; }
    $(".bbe-undo").addEventListener("click", function () { irPara(pos - 1); });
    $(".bbe-redo").addEventListener("click", function () { irPara(pos + 1); });

    function acharItem(id) { return doc.itens.find(function (i) { return i.id === id; }) || null; }
    function temConteudo() { return doc.modo !== "vazio"; }

    // ---------- Começar ----------
    $(".bbe-arq-inicio").addEventListener("change", function (e) { comecarComFotos(e.target.files); e.target.value = ""; });
    $(".bbe-so-texto").addEventListener("click", function () {
      doc.modo = "cor"; salvar(); atualizarTudo();
      novoTexto();
    });
    async function lerVarias(lista, limite) {
      var arr = Array.prototype.slice.call(lista || [], 0, limite), lidas = [];
      if ((lista || []).length > limite) avisar("Dá para usar até " + MAX_FOTOS + " fotos na grade. Pegamos as primeiras.");
      for (var i = 0; i < arr.length; i++) {
        try { var f = await lerFoto(arr[i]); fotos.set(f.id, f); lidas.push(f); }
        catch (err) { avisar(err.message); }
      }
      return lidas;
    }
    async function comecarComFotos(lista) {
      var lidas = await lerVarias(lista, MAX_FOTOS);
      if (!lidas.length) return;
      montarFotos(lidas.map(function (f) { return f.id; }));
      salvar(); atualizarTudo();
    }
    function baseCobrindo(f) {
      var s = Math.max(W / f.w, H / f.h);
      return { f: f.id, x: W / 2, y: H / 2, s: s, r: 0 };
    }
    function montarFotos(ids) {
      if (ids.length === 1) {
        var f = fotos.get(ids[0]);
        doc.modo = "uma"; doc.base = baseCobrindo(f); doc.celulas = [];
        doc.fundo = [cor(f.media, 0.75), cor(f.media, 0.4)];
      } else {
        doc.modo = "grade";
        if (!GRADES[ids.length] || GRADES[ids.length].indexOf(doc.grade) < 0) doc.grade = GRADES[ids.length][0];
        doc.celulas = ids.map(function (id) { return { f: id, x: 0, y: 0, s: 1 }; });
        doc.base = null;
      }
    }
    function cor(m, fator) { return "#" + m.map(function (v) { return clamp(Math.round(v * fator), 0, 255).toString(16).padStart(2, "0"); }).join(""); }
    function idsFotosBase() { return doc.modo === "uma" ? [doc.base.f] : doc.modo === "grade" ? doc.celulas.map(function (c) { return c.f; }) : []; }

    // ---------- Desenho ----------
    var pedido = 0;
    function pedirDesenho() { if (!pedido) pedido = requestAnimationFrame(function () { pedido = 0; desenharTela(); }); }
    function chaveAjuste() { return doc.filtro + "|" + doc.ajuste.b + "|" + doc.ajuste.c + "|" + doc.ajuste.s + "|" + doc.ajuste.w; }
    function fotoPrevia(f) {
      var ch = chaveAjuste();
      if (f.prevChave !== ch) { f.prev = tratar(f.orig, paramsDe(doc), 1100); f.prevChave = ch; }
      return f.prev;
    }
    function desenharTela() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, tela.width, tela.height);
      if (!temConteudo()) return;
      var e = k * dpr;
      ctx.setTransform(e, 0, 0, e, 0, 0);
      compor(ctx, false, e);
      posicionarSelecao();
    }
    // Desenha o burburinho inteiro. final = true usa as fotos em qualidade máxima (na hora de publicar).
    function compor(c, final, escalaTela) {
      var fundo = doc.modo === "grade" ? null : doc.fundo;
      if (fundo) {
        var gr = c.createLinearGradient(0, 0, W * 0.3, H); gr.addColorStop(0, fundo[0]); gr.addColorStop(1, fundo[1]);
        c.fillStyle = gr; c.fillRect(0, 0, W, H);
      } else { c.fillStyle = doc.fundoGrade; c.fillRect(0, 0, W, H); }
      var p = paramsDe(doc);
      function src(f) { return final ? tratar(f.orig, p) : fotoPrevia(f); }
      if (doc.modo === "uma" && doc.base) {
        var f = fotos.get(doc.base.f); if (f) {
          c.save(); c.translate(doc.base.x, doc.base.y); c.rotate(doc.base.r); c.scale(doc.base.s, doc.base.s);
          c.drawImage(src(f), -f.w / 2, -f.h / 2, f.w, f.h); c.restore();
        }
      } else if (doc.modo === "grade") {
        var cs = celulas(doc.grade);
        doc.celulas.forEach(function (ce, i) {
          var r = cs[i], f = fotos.get(ce.f); if (!r || !f) return;
          var cobre = Math.max(r.w / f.w, r.h / f.h) * ce.s;
          c.save(); rrect(c, r.x, r.y, r.w, r.h, 28); c.clip();
          c.translate(r.x + r.w / 2 + ce.x, r.y + r.h / 2 + ce.y); c.scale(cobre, cobre);
          c.drawImage(src(f), -f.w / 2, -f.h / 2, f.w, f.h); c.restore();
        });
      }
      doc.itens.forEach(function (it) {
        if (!final && editando && editando.id === it.id) return;   // o texto sendo escrito aparece só no campo
        var res = final ? clamp(it.s, 1, 4) : clamp(it.s * escalaTela, 0.5, 3);
        var dz = desenhoItem(it, res, final, p); if (!dz) return;
        c.save(); c.translate(it.x, it.y); c.rotate(it.r); c.scale(it.s, it.s);
        c.drawImage(dz.c, -dz.w / 2, -dz.h / 2, dz.w, dz.h); c.restore();
      });
    }

    // Cada texto/figurinha/foto em camada vira um desenhinho próprio (guardado até mudar)
    function tamItem(it) { var dz = desenhoItem(it, 1, false, paramsDe(doc)); return dz ? { w: dz.w, h: dz.h } : { w: 100, h: 100 }; }
    function desenhoItem(it, res, final, p) {
      res = Math.round(res * 2) / 2 || 0.5;
      var chave = it.id + "|" + res + "|" + (it.tipo === "texto" ? JSON.stringify(it.texto) : it.tipo === "foto" ? chaveAjuste() + (final ? "F" : "") : it.tipo === "link" ? it.url : it.fig || it.emoji);
      if (cache.has(chave)) return cache.get(chave);
      var dz = null;
      if (it.tipo === "texto") dz = desenharTexto(it.texto, res);
      else if (it.tipo === "fig") {
        var img = figImgs[it.fig]; if (!img || !img.complete || !img.naturalWidth) return null;
        var lado = 360; var cv = novoCanvas(lado * res, lado * res); cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        dz = { c: cv, w: lado, h: lado };
      } else if (it.tipo === "emoji") {
        var t = 220, ce = novoCanvas(t * 1.2 * res, t * 1.2 * res), cx = ce.getContext("2d");
        cx.font = (t * res) + "px \"Apple Color Emoji\",\"Segoe UI Emoji\",\"Noto Color Emoji\",sans-serif"; cx.textAlign = "center"; cx.textBaseline = "middle";
        cx.fillText(it.emoji, ce.width / 2, ce.height / 2 + t * res * 0.06);
        dz = { c: ce, w: t * 1.2, h: t * 1.2 };
      } else if (it.tipo === "link") dz = desenharLink(it.url, res);
      else if (it.tipo === "foto") {
        var f = fotos.get(it.foto); if (!f) return null;
        var fonte = final ? tratar(f.orig, p) : fotoPrevia(f);
        var max = 640, e2 = max / Math.max(f.w, f.h), w = f.w * e2, h = f.h * e2, borda = 14;
        var cf = novoCanvas((w + borda * 2) * res, (h + borda * 2) * res), fx = cf.getContext("2d");
        fx.scale(res, res);
        fx.shadowColor = "rgba(0,0,0,.25)"; fx.shadowBlur = 0;
        fx.fillStyle = "#fff"; rrect(fx, 0, 0, w + borda * 2, h + borda * 2, 26); fx.fill();
        fx.save(); rrect(fx, borda, borda, w, h, 16); fx.clip(); fx.drawImage(fonte, borda, borda, w, h); fx.restore();
        dz = { c: cf, w: w + borda * 2, h: h + borda * 2 };
      }
      if (dz) { if (cache.size > 200) cache.clear(); cache.set(chave, dz); }
      return dz;
    }
    // Link: um botão branco com o ícone de corrente e o nome do site (vira parte da imagem;
    // ao assistir, o mesmo lugar fica clicável)
    function desenharLink(url, res) {
      var nome = dominioDe(url), tam = 46, med = novoCanvas(10, 10).getContext("2d");
      var fonte = "800 " + tam + "px Nunito, system-ui, sans-serif";
      med.font = fonte;
      while (nome.length > 4 && med.measureText(nome).width > 620) nome = nome.slice(0, -2);
      if (nome !== dominioDe(url)) nome = nome.replace(/.$/, "…");
      var ico = 50, gap = 16, px = 34, h = 104, w = px + ico + gap + med.measureText(nome).width + px;
      var c = novoCanvas(w * res, (h + 16) * res), cx = c.getContext("2d");
      cx.scale(res, res);
      cx.shadowColor = "rgba(0,0,0,.28)"; cx.shadowBlur = 18; cx.shadowOffsetY = 6;
      cx.fillStyle = "#FFFFFF"; rrect(cx, 0, 4, w, h, h / 2); cx.fill();
      cx.shadowColor = "transparent";
      // ícone de corrente
      cx.save(); cx.translate(px, 4 + (h - ico) / 2); cx.scale(ico / 24, ico / 24);
      cx.strokeStyle = "#D10F5E"; cx.lineWidth = 2.4; cx.lineCap = "round"; cx.lineJoin = "round";
      cx.stroke(new Path2D("M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2"));
      cx.stroke(new Path2D("M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"));
      cx.restore();
      cx.font = fonte; cx.fillStyle = "#2B1622"; cx.textBaseline = "middle";
      cx.fillText(nome, px + ico + gap, 4 + h / 2 + 2);
      return { c: c, w: w, h: h + 16 };
    }
    function quebrar(cx, txt, max) {
      var linhas = [];
      String(txt || "").split("\n").forEach(function (par) {
        var palavras = par.split(/\s+/), atual = "";
        palavras.forEach(function (p) {
          var teste = atual ? atual + " " + p : p;
          if (cx.measureText(teste).width > max && atual) { linhas.push(atual); atual = p; } else atual = teste;
        });
        linhas.push(atual);
      });
      return linhas;
    }
    function desenharTexto(t, res) {
      var f = fonteDe(t.fonte), tam = f.tam, med = novoCanvas(10, 10).getContext("2d");
      med.font = cssFonte(f, tam);
      var linhas = quebrar(med, f.id === "anton" ? String(t.t).toUpperCase() : t.t, 860);
      var lh = tam * 1.18, larg = linhas.map(function (l) { return med.measureText(l).width; }), maxL = Math.max.apply(null, larg.concat([10]));
      var px = t.estilo === "simples" || t.estilo === "contorno" ? tam * 0.25 : tam * 0.42, py = tam * 0.22;
      var w = maxL + px * 2, h = linhas.length * lh + py * 2 + (t.rabisco ? tam * 0.45 : 0);
      var c = novoCanvas(w * res, h * res), cx = c.getContext("2d");
      cx.scale(res, res); cx.font = cssFonte(f, tam); cx.textBaseline = "middle"; cx.lineJoin = "round";
      var fundoCor = t.estilo === "fundo" ? t.cor : t.estilo === "claro" ? (lum(t.cor) > 0.8 ? "#1E1016" : "#FFF7EE") : null;
      var letra = t.estilo === "fundo" ? (lum(t.cor) > 0.62 ? "#1E1016" : "#FFFFFF") : t.cor;
      linhas.forEach(function (l, i) {
        var lw = larg[i], x0 = t.alinhar === "left" ? px : t.alinhar === "right" ? w - px - lw : (w - lw) / 2, ym = py + lh * i + lh / 2;
        if (fundoCor && l) {
          cx.fillStyle = fundoCor;
          rrect(cx, x0 - px * 0.75, ym - lh / 2 - py * 0.35, lw + px * 1.5, lh + py * 0.7, tam * 0.34); cx.fill();
        }
      });
      if (t.rabisco) {
        var yb = py + linhas.length * lh + tam * 0.05;
        cx.strokeStyle = "#C6E33B"; cx.lineWidth = tam * 0.16; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(w * 0.12, yb + tam * 0.12); cx.quadraticCurveTo(w * 0.5, yb - tam * 0.06, w * 0.88, yb + tam * 0.04); cx.stroke();
      }
      linhas.forEach(function (l, i) {
        var lw = larg[i], x0 = t.alinhar === "left" ? px : t.alinhar === "right" ? w - px - lw : (w - lw) / 2, ym = py + lh * i + lh / 2 + tam * 0.04;
        if (t.estilo === "contorno") { cx.strokeStyle = lum(t.cor) > 0.7 ? "#1E1016" : "#FFFFFF"; cx.lineWidth = tam * 0.16; cx.strokeText(l, x0, ym); }
        if (t.estilo === "simples") { cx.shadowColor = "rgba(0,0,0,.45)"; cx.shadowBlur = tam * 0.12; cx.shadowOffsetY = tam * 0.03; }
        cx.fillStyle = letra; cx.fillText(l, x0, ym);
        cx.shadowColor = "transparent";
      });
      return { c: c, w: w, h: h };
    }

    // ---------- Seleção (moldura tracejada com Tirar, Girar e Tamanho) ----------
    function posicionarSelecao() {
      var caixa = $(".bbe-sel"), it = sel && acharItem(sel);
      if (!it || editando) { caixa.hidden = true; return; }
      var t = tamItem(it), pad = 18 / k;
      caixa.hidden = false;
      caixa.style.left = it.x * k + "px"; caixa.style.top = it.y * k + "px";
      caixa.style.width = (t.w * it.s + pad) * k + "px"; caixa.style.height = (t.h * it.s + pad) * k + "px";
      caixa.style.transform = "translate(-50%,-50%) rotate(" + it.r + "rad)";
    }
    $(".bbe-h-x").addEventListener("click", function () { tirarItem(sel); });
    function tirarItem(id) {
      if (!id) return;
      doc.itens = doc.itens.filter(function (i) { return i.id !== id; });
      if (sel === id) sel = null;
      salvar(); atualizarTudo();
    }

    // ---------- Gestos (um dedo arrasta; dois dedos aproximam, afastam e giram) ----------
    var dedos = new Map(), gesto = null;
    function ponto(e) { var r = tela.getBoundingClientRect(); return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; }
    function itemEm(pt) {
      for (var i = doc.itens.length - 1; i >= 0; i--) {
        var it = doc.itens[i], t = tamItem(it), dx = pt.x - it.x, dy = pt.y - it.y;
        var c = Math.cos(-it.r), s = Math.sin(-it.r), lx = (dx * c - dy * s) / it.s, ly = (dx * s + dy * c) / it.s, folga = 24 / it.s;
        if (Math.abs(lx) <= t.w / 2 + folga && Math.abs(ly) <= t.h / 2 + folga) return it;
      }
      return null;
    }
    function alvoEm(pt) {
      var it = itemEm(pt);
      if (it) return { tipo: "item", obj: it };
      if (doc.modo === "uma") return { tipo: "base", obj: doc.base };
      if (doc.modo === "grade") {
        var cs = celulas(doc.grade);
        for (var i = 0; i < cs.length; i++) { var r = cs[i]; if (pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h && doc.celulas[i]) return { tipo: "celula", obj: doc.celulas[i], ret: r }; }
      }
      return null;
    }
    function iniciarBase() {
      var pts = Array.from(dedos.values());
      gesto.p0 = pts.map(function (p) { return { x: p.x, y: p.y }; });
      var o = gesto.obj; gesto.o0 = { x: o.x, y: o.y, s: o.s, r: o.r || 0 };
    }
    var tocouEm = 0, moveu = false;
    tela.addEventListener("pointerdown", function (e) {
      if (!temConteudo() || editando) return;
      try { tela.setPointerCapture(e.pointerId); } catch (err) { /* segue sem capturar */ }
      var pt = ponto(e); dedos.set(e.pointerId, pt);
      if (!gesto) {
        var a = alvoEm(pt); if (!a) return;
        var jaSel = a.tipo === "item" && sel === a.obj.id;
        sel = a.tipo === "item" ? a.obj.id : null;
        if (a.tipo === "item") { doc.itens = doc.itens.filter(function (i) { return i !== a.obj; }); doc.itens.push(a.obj); }   // tocado vem para a frente
        gesto = { tipo: a.tipo, obj: a.obj, ret: a.ret, jaSel: jaSel };
        tocouEm = Date.now(); moveu = false;
      }
      iniciarBase(); pedirDesenho();
    });
    tela.addEventListener("pointermove", function (e) {
      if (!dedos.has(e.pointerId) || !gesto) return;
      dedos.set(e.pointerId, ponto(e));
      var pts = Array.from(dedos.values()), o = gesto.obj, o0 = gesto.o0, p0 = gesto.p0;
      if (pts.length !== p0.length) { iniciarBase(); return; }
      var dx, dy, s = 1, rot = 0;
      if (pts.length === 1) { dx = pts[0].x - p0[0].x; dy = pts[0].y - p0[0].y; }
      else {
        var c0 = { x: (p0[0].x + p0[1].x) / 2, y: (p0[0].y + p0[1].y) / 2 }, c1 = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        var d0 = Math.hypot(p0[1].x - p0[0].x, p0[1].y - p0[0].y) || 1, d1 = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        s = d1 / d0; rot = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) - Math.atan2(p0[1].y - p0[0].y, p0[1].x - p0[0].x);
        dx = c1.x - c0.x; dy = c1.y - c0.y;
      }
      if (Math.abs(dx) + Math.abs(dy) > 6 || s !== 1) moveu = true;
      if (gesto.tipo === "celula") {
        var f = fotos.get(o.f), r = gesto.ret, cobre = Math.max(r.w / f.w, r.h / f.h);
        o.s = clamp(o0.s * s, 1, 6);
        var mx = Math.max(0, (f.w * cobre * o.s - r.w) / 2), my = Math.max(0, (f.h * cobre * o.s - r.h) / 2);
        o.x = clamp(o0.x + dx, -mx, mx); o.y = clamp(o0.y + dy, -my, my);
      } else {
        o.x = o0.x + dx; o.y = o0.y + dy;
        o.s = clamp(o0.s * s, gesto.tipo === "base" ? 0.08 : 0.15, gesto.tipo === "base" ? 12 : 8);
        o.r = o0.r + rot;
        imas(o);
      }
      pedirDesenho();
    });
    function soltar(e) {
      if (!dedos.has(e.pointerId)) return;
      dedos.delete(e.pointerId);
      if (dedos.size) { if (gesto) iniciarBase(); return; }
      esconderGuias();
      var g = gesto; gesto = null;
      if (!g) return;
      if (moveu) salvar();
      else if (g.tipo === "item" && g.jaSel && g.obj.tipo === "texto" && Date.now() - tocouEm < 400) editarTexto(g.obj);
      else if (g.tipo === "item" && g.jaSel && g.obj.tipo === "link" && Date.now() - tocouEm < 400) { abrirPainel("link"); return; }
      else if (g.tipo !== "item" && !moveu) { sel = null; }
      pedirDesenho(); atualizarPainel();
    }
    tela.addEventListener("pointerup", soltar);
    tela.addEventListener("pointercancel", soltar);
    // No computador: rodinha do mouse aproxima e afasta (com Shift, gira)
    tela.addEventListener("wheel", function (e) {
      if (!temConteudo() || editando) return;
      e.preventDefault();
      var a = sel ? { tipo: "item", obj: acharItem(sel) } : alvoEm(ponto(e)); if (!a || !a.obj) return;
      var o = a.obj;
      if (e.shiftKey && a.tipo !== "celula") o.r += (e.deltaY > 0 ? 1 : -1) * 0.05;
      else o.s = clamp(o.s * (e.deltaY > 0 ? 0.94 : 1.06), a.tipo === "celula" ? 1 : 0.08, 12);
      pedirDesenho(); clearTimeout(tela._t); tela._t = setTimeout(salvar, 400);
    }, { passive: false });

    // Ímã no centro e no reto, com linhas-guia
    function imas(o) {
      var gv = $(".bbe-guia-v"), gh = $(".bbe-guia-h"), lim = 14;
      gv.hidden = Math.abs(o.x - W / 2) > lim; if (!gv.hidden) o.x = W / 2;
      gh.hidden = Math.abs(o.y - H / 2) > lim; if (!gh.hidden) o.y = H / 2;
      var giro = ((o.r % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      if (Math.abs(giro) < 0.05) o.r -= giro;
    }
    function esconderGuias() { $(".bbe-guia-v").hidden = true; $(".bbe-guia-h").hidden = true; }

    // Alças da moldura: girar e mudar o tamanho arrastando
    ["gira", "tam"].forEach(function (qual) {
      var h = $(".bbe-h-" + qual), ini = null;
      h.addEventListener("pointerdown", function (e) {
        var it = acharItem(sel); if (!it) return;
        e.preventDefault(); e.stopPropagation(); try { h.setPointerCapture(e.pointerId); } catch (err) { /* segue */ }
        var p = ponto(e);
        ini = { it: it, ang: Math.atan2(p.y - it.y, p.x - it.x), dist: Math.hypot(p.x - it.x, p.y - it.y) || 1, r: it.r, s: it.s };
      });
      h.addEventListener("pointermove", function (e) {
        if (!ini) return;
        var p = ponto(e), it = ini.it;
        if (qual === "gira") it.r = ini.r + Math.atan2(p.y - it.y, p.x - it.x) - ini.ang;
        else it.s = clamp(ini.s * Math.hypot(p.x - it.x, p.y - it.y) / ini.dist, 0.15, 8);
        pedirDesenho();
      });
      function fim() { if (ini) { ini = null; salvar(); } }
      h.addEventListener("pointerup", fim); h.addEventListener("pointercancel", fim);
    });

    // Teclado (computador): setas movem, Delete tira, Ctrl+Z / Ctrl+Y desfazem e refazem
    d.addEventListener("keydown", function (e) {
      if (editando || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); irPara(e.shiftKey ? pos + 1 : pos - 1); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); irPara(pos + 1); return; }
      var it = acharItem(sel); if (!it) return;
      var passo = e.shiftKey ? 40 : 10;
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); tirarItem(it.id); return; }
      var mv = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] }[e.key];
      if (mv) { e.preventDefault(); it.x += mv[0]; it.y += mv[1]; pedirDesenho(); clearTimeout(d._t); d._t = setTimeout(salvar, 400); }
    });

    // ---------- Texto ----------
    var ultimoEstilo = { fonte: "nunito", cor: "#FFFFFF", estilo: "fundo", alinhar: "center" };
    function novoTexto(preset) {
      var t = preset ? { t: preset.t, fonte: preset.fonte, cor: preset.cor, estilo: preset.estilo, alinhar: "center", rabisco: !!preset.rabisco }
        : { t: "", fonte: ultimoEstilo.fonte, cor: ultimoEstilo.cor, estilo: ultimoEstilo.estilo, alinhar: ultimoEstilo.alinhar };
      var it = { id: uid(), tipo: "texto", x: W / 2, y: H * (preset ? 0.4 : 0.45), s: 1, r: preset ? preset.r : 0, texto: t };
      doc.itens.push(it); sel = it.id;
      if (preset) { salvar(); atualizarTudo(); } else editarTexto(it, true);
    }
    function editarTexto(it, novo) {
      editando = { id: it.id, novo: !!novo, antes: JSON.stringify(it.texto) };
      sel = it.id;
      var cx = $(".bbe-editar"), campo = $(".bbe-campo");
      cx.hidden = false; campo.value = it.texto.t;
      estiloCampo(it.texto);
      abrirPainel("texto");
      pedirDesenho(); posicionarSelecao();
      setTimeout(function () { campo.focus(); campo.setSelectionRange(campo.value.length, campo.value.length); }, 30);
    }
    function estiloCampo(t) {
      var campo = $(".bbe-campo"), f = fonteDe(t.fonte);
      campo.style.fontFamily = "\"" + f.fam + "\", Nunito, sans-serif"; campo.style.fontWeight = f.peso;
      campo.style.fontSize = Math.max(22, f.tam * Math.max(k, 0.34)) + "px";
      campo.style.textAlign = t.alinhar; campo.style.textTransform = f.id === "anton" ? "uppercase" : "none";
      var bg = t.estilo === "fundo" ? t.cor : t.estilo === "claro" ? (lum(t.cor) > 0.8 ? "#1E1016" : "#FFF7EE") : "transparent";
      campo.style.background = bg;
      campo.style.color = t.estilo === "fundo" ? (lum(t.cor) > 0.62 ? "#1E1016" : "#FFFFFF") : t.cor;
      campo.style.webkitTextStroke = t.estilo === "contorno" ? "1px " + (lum(t.cor) > 0.7 ? "#1E1016" : "#FFFFFF") : "0";
      campo.style.textShadow = t.estilo === "simples" ? "0 2px 6px rgba(0,0,0,.45)" : "none";
      campo.style.height = "auto"; campo.style.height = Math.min(campo.scrollHeight, 260) + "px";
    }
    $(".bbe-campo").addEventListener("input", function (e) {
      var it = editando && acharItem(editando.id); if (!it) return;
      it.texto.t = e.target.value; estiloCampo(it.texto); pedirDesenho();
    });
    function terminarTexto() {
      if (!editando) return;
      var it = acharItem(editando.id), ed = editando; editando = null;
      $(".bbe-editar").hidden = true; $(".bbe-campo").blur();
      if (it && !it.texto.t.trim()) { doc.itens = doc.itens.filter(function (i) { return i !== it; }); sel = null; if (!ed.novo) salvar(); }
      else if (it && (ed.novo || JSON.stringify(it.texto) !== ed.antes)) {
        ultimoEstilo = { fonte: it.texto.fonte, cor: it.texto.cor, estilo: it.texto.estilo, alinhar: it.texto.alinhar };
        salvar();
      }
      abrirPainel(null); atualizarTudo();
    }
    $(".bbe-pronto").addEventListener("click", terminarTexto);
    $(".bbe-editar").addEventListener("pointerdown", function (e) { if (e.target === e.currentTarget) terminarTexto(); });

    // ---------- Painéis das ferramentas ----------
    d.querySelectorAll(".bbe-f").forEach(function (b) {
      b.addEventListener("click", function () {
        var f = b.dataset.f;
        if (!temConteudo() && f !== "musica") { avisar("Escolha uma foto ou comece só com texto."); return; }
        if (editando && f !== "texto") terminarTexto();
        if (f === "texto") { if (editando) return; var it = acharItem(sel); if (it && it.tipo === "texto") editarTexto(it); else novoTexto(); return; }
        abrirPainel(painel === f ? null : f);
      });
    });
    function abrirPainel(f) {
      painel = f;
      d.querySelectorAll(".bbe-f").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.f === f)); });
      atualizarPainel();
    }
    function atualizarPainel() {
      var p = $(".bbe-painel");
      p.className = "bbe-painel" + (painel ? " p-" + painel : "");
      if (painel === "musica") return painelMusica(p);
      if (!temConteudo()) { p.innerHTML = ""; return; }
      if (painel === "texto") return painelTexto(p);
      if (painel === "figurinha") return painelFigurinha(p);
      if (painel === "link") return painelLink(p);
      if (painel === "musica") return painelMusica(p);
      if (painel === "ajustar") return painelAjustar(p);
      if (painel === "filtros") return painelFiltros(p);
      if (painel === "grade") return painelGrade(p);
      if (painel === "camadas") return painelCamadas(p);
      p.innerHTML = '<p class="bbe-dica">' + (doc.modo === "cor" ? "Toque em <b>Texto</b> para escrever, ou em <b>Figurinha</b> para enfeitar." :
        "Arraste com um dedo para mover. Use dois dedos para aproximar, afastar e girar." + (sel ? " Toque de novo no texto para editar." : "")) + "</p>";
    }
    function painelTexto(p) {
      var it = editando ? acharItem(editando.id) : acharItem(sel); if (!it || it.tipo !== "texto") { p.innerHTML = ""; return; }
      var t = it.texto;
      p.innerHTML = '<div class="bbe-linha bbe-fontes">' + FONTES.map(function (f) {
        return '<button type="button" data-fonte="' + f.id + '" aria-pressed="' + (t.fonte === f.id) + '" style="font-family:\'' + f.fam + '\',Nunito,sans-serif;font-weight:' + f.peso + '" aria-label="Fonte ' + f.nome + '">Aa</button>';
      }).join("") + "</div>" +
        '<div class="bbe-linha bbe-cores"><button type="button" class="bbe-estilo" aria-label="Estilo do texto: ' + t.estilo + '"><span class="e-' + t.estilo + '">A</span></button><button type="button" class="bbe-alinhar" aria-label="Alinhar"><svg viewBox="0 0 24 24">' +
        (t.alinhar === "left" ? '<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>' : t.alinhar === "right" ? '<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>' : '<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>') + "</svg></button>" +
        CORES.map(function (c) { return '<button type="button" class="bbe-cor" data-cor="' + c + '" style="--c:' + c + '" aria-label="Cor ' + c + '" aria-pressed="' + (t.cor.toLowerCase() === c.toLowerCase()) + '"></button>'; }).join("") +
        '<label class="bbe-cor bbe-cor-livre" aria-label="Outra cor"><input type="color" value="' + esc(t.cor) + '"><svg viewBox="0 0 24 24"><path d="m14 6 4 4M4 20l2-5 9-9 3 3-9 9z"/></svg></label></div>';
      function mudar(fn) { fn(t); estiloCampo(t); pedirDesenho(); if (!editando) salvar(); painelTexto(p); }
      p.querySelectorAll("[data-fonte]").forEach(function (b) { b.addEventListener("click", function () { mudar(function (x) { x.fonte = b.dataset.fonte; }); }); });
      p.querySelectorAll("[data-cor]").forEach(function (b) { b.addEventListener("click", function () { mudar(function (x) { x.cor = b.dataset.cor; }); }); });
      p.querySelector(".bbe-estilo").addEventListener("click", function () { mudar(function (x) { x.estilo = ESTILOS[(ESTILOS.indexOf(x.estilo) + 1) % ESTILOS.length]; }); });
      p.querySelector(".bbe-alinhar").addEventListener("click", function () { mudar(function (x) { x.alinhar = x.alinhar === "center" ? "left" : x.alinhar === "left" ? "right" : "center"; }); });
      p.querySelector(".bbe-cor-livre input").addEventListener("input", function (e) { t.cor = e.target.value; estiloCampo(t); pedirDesenho(); });
      p.querySelector(".bbe-cor-livre input").addEventListener("change", function () { if (!editando) salvar(); painelTexto(p); });
      p.querySelectorAll("button").forEach(function (b) { b.addEventListener("pointerdown", function (e) { e.preventDefault(); }); });   // não fecha o teclado
    }
    function painelFigurinha(p) {
      p.innerHTML = '<div class="bbe-sub">Figurinhas da Abanô</div><div class="bbe-figs">' + Object.keys(FIGURINHAS).map(function (n) {
        return '<button type="button" data-fig="' + n + '" aria-label="Figurinha ' + n.replace("-", " ") + '"><img src="' + esc(figImgs[n].src) + '" alt=""></button>';
      }).join("") + '</div><div class="bbe-sub">Frases</div><div class="bbe-frases">' + FRASES.map(function (fr, i) {
        var f = fonteDe(fr.fonte), bg = fr.estilo === "fundo" ? fr.cor : fr.estilo === "claro" ? "#FFF7EE" : "transparent", cor = fr.estilo === "fundo" ? (lum(fr.cor) > 0.62 ? "#1E1016" : "#fff") : fr.cor;
        return '<button type="button" data-frase="' + i + '" style="font-family:\'' + f.fam + '\',Nunito,sans-serif;font-weight:' + f.peso + ";background:" + bg + ";color:" + cor + (f.id === "anton" ? ";text-transform:uppercase" : "") + (fr.estilo === "simples" || fr.estilo === "contorno" ? ";text-shadow:0 1px 3px rgba(0,0,0,.6)" : "") + '">' + esc(fr.t.replace("\n", " ")) + "</button>";
      }).join("") + '</div><div class="bbe-sub">Emojis</div><div class="bbe-emojis">' + EMOJIS.map(function (em) { return '<button type="button" data-emoji="' + em + '">' + em + "</button>"; }).join("") + "</div>";
      function por(it) { it.id = uid(); it.x = W / 2 + (Math.random() - 0.5) * 120; it.y = H * 0.42 + (Math.random() - 0.5) * 160; it.s = it.s || 1; it.r = it.r || 0; doc.itens.push(it); sel = it.id; salvar(); abrirPainel(null); atualizarTudo(); }
      p.querySelectorAll("[data-fig]").forEach(function (b) { b.addEventListener("click", function () { por({ tipo: "fig", fig: b.dataset.fig, s: 0.9 }); }); });
      p.querySelectorAll("[data-emoji]").forEach(function (b) { b.addEventListener("click", function () { por({ tipo: "emoji", emoji: b.dataset.emoji, s: 1 }); }); });
      p.querySelectorAll("[data-frase]").forEach(function (b) { b.addEventListener("click", function () { abrirPainel(null); novoTexto(FRASES[b.dataset.frase]); }); });
    }
    function painelAjustar(p) {
      p.innerHTML = '<div class="bbe-ajustes">' + AJUSTES.map(function (a) {
        return '<label><span>' + a[1] + '</span><input type="range" min="-100" max="100" step="1" value="' + doc.ajuste[a[0]] + '" data-aj="' + a[0] + '"><output>' + doc.ajuste[a[0]] + "</output></label>";
      }).join("") + '</div><button type="button" class="bbe-zerar">Voltar ao original</button>';
      if (doc.modo === "cor") p.insertAdjacentHTML("afterbegin", '<p class="bbe-dica">Os ajustes valem para as fotos. Escolha o fundo abaixo.</p>' + linhaFundos());
      p.querySelectorAll("[data-aj]").forEach(function (r) {
        r.addEventListener("input", function () { doc.ajuste[r.dataset.aj] = Number(r.value); r.nextElementSibling.textContent = r.value; pedirDesenho(); });
        r.addEventListener("change", salvar);
        r.addEventListener("dblclick", function () { r.value = 0; doc.ajuste[r.dataset.aj] = 0; r.nextElementSibling.textContent = 0; pedirDesenho(); salvar(); });
      });
      p.querySelector(".bbe-zerar").addEventListener("click", function () { doc.ajuste = { b: 0, c: 0, s: 0, w: 0 }; salvar(); painelAjustar(p); pedirDesenho(); });
      ligarFundos(p);
    }
    function linhaFundos() {
      return '<div class="bbe-linha bbe-fundos">' + FUNDOS.map(function (f, i) { return '<button type="button" data-fundo="' + i + '" style="background:linear-gradient(135deg,' + f[0] + "," + f[1] + ')" aria-label="Fundo ' + (i + 1) + '"></button>'; }).join("") + "</div>";
    }
    function ligarFundos(p) {
      p.querySelectorAll("[data-fundo]").forEach(function (b) { b.addEventListener("click", function () { doc.fundo = FUNDOS[b.dataset.fundo].slice(); salvar(); pedirDesenho(); }); });
    }
    function painelFiltros(p) {
      var ids = idsFotosBase().concat(doc.itens.filter(function (i) { return i.tipo === "foto"; }).map(function (i) { return i.foto; }));
      var f0 = ids.length && fotos.get(ids[0]);
      if (!f0) { p.innerHTML = '<p class="bbe-dica">Os filtros aparecem quando o burburinho tem foto.</p>' + linhaFundos(); ligarFundos(p); return; }
      var mini = tratar(f0.orig, { b: 0, c: 0, s: 0, w: 0 }, 140);
      p.innerHTML = '<div class="bbe-filtros">' + FILTROS.map(function (fl) {
        return '<button type="button" data-filtro="' + fl.id + '" aria-pressed="' + (doc.filtro === fl.id) + '"><canvas width="1" height="1"></canvas><span>' + fl.nome + "</span></button>";
      }).join("") + "</div>";
      p.querySelectorAll("[data-filtro]").forEach(function (b) {
        var fl = FILTROS.find(function (x) { return x.id === b.dataset.filtro; });
        var c = tratar(mini, Object.assign({ b: 0, c: 0, s: 0, w: 0, f: 0, sep: 0 }, fl.p)), alvo = b.querySelector("canvas");
        alvo.width = c.width; alvo.height = c.height; alvo.getContext("2d").drawImage(c, 0, 0);
        b.addEventListener("click", function () { doc.filtro = fl.id; salvar(); pedirDesenho(); painelFiltros(p); });
      });
    }
    function painelGrade(p) {
      var ids = idsFotosBase(), n = ids.length;
      var mini = function (id) { var f = fotos.get(id); var c = tratar(f.orig, { b: 0, c: 0, s: 0, w: 0 }, 120); return c.toDataURL("image/jpeg", 0.7); };
      var opcoes = GRADES[n] || [];
      p.innerHTML = '<div class="bbe-sub">Fotos da grade <small>(' + n + " de " + MAX_FOTOS + ")</small></div>" +
        '<div class="bbe-linha bbe-grade-fotos">' + ids.map(function (id, i) {
          return '<span class="bbe-gf"><img src="' + mini(id) + '" alt="Foto ' + (i + 1) + '">' + (n > 1 ? '<button type="button" data-tirar-foto="' + i + '" aria-label="Tirar a foto ' + (i + 1) + '">×</button>' : "") + "</span>";
        }).join("") + (n < MAX_FOTOS ? '<button type="button" class="bbe-gf-mais" aria-label="Adicionar fotos">+</button>' : "") + "</div>" +
        (opcoes.length ? '<div class="bbe-sub">Formato</div><div class="bbe-linha bbe-formatos">' + opcoes.map(function (g) {
          return '<button type="button" data-grade="' + g + '" aria-pressed="' + (doc.grade === g) + '" aria-label="Formato ' + g + '">' + desenhoGrade(g) + "</button>";
        }).join("") + "</div>" : "") +
        (doc.modo === "grade" ? '<div class="bbe-sub">Cor entre as fotos</div><div class="bbe-linha bbe-cores">' + ["#FFFFFF", "#1E1016", "#FDEAF2", "#FFD43B", "#D10F5E", "#FF8A1E"].map(function (c) {
          return '<button type="button" class="bbe-cor" data-fg="' + c + '" style="--c:' + c + '" aria-pressed="' + (doc.fundoGrade === c) + '" aria-label="Cor ' + c + '"></button>';
        }).join("") + "</div>" : "") +
        (n === 0 ? '<p class="bbe-dica">Toque em + para colocar fotos (2 a 6 viram uma grade).</p>' + linhaFundos() : "");
      p.querySelectorAll("[data-tirar-foto]").forEach(function (b) {
        b.addEventListener("click", function () { var lista = ids.slice(); lista.splice(Number(b.dataset.tirarFoto), 1); montarFotos(lista); salvar(); atualizarTudo(); });
      });
      var mais = p.querySelector(".bbe-gf-mais"); if (mais) mais.addEventListener("click", function () { $(".bbe-arq-grade").click(); });
      p.querySelectorAll("[data-grade]").forEach(function (b) { b.addEventListener("click", function () { doc.grade = b.dataset.grade; salvar(); atualizarTudo(); }); });
      p.querySelectorAll("[data-fg]").forEach(function (b) { b.addEventListener("click", function () { doc.fundoGrade = b.dataset.fg; salvar(); atualizarTudo(); }); });
      ligarFundos(p);
    }
    function desenhoGrade(g) {
      return '<svg viewBox="0 0 36 64">' + celulas(g).map(function (r) { return '<rect x="' + (r.x / 30) + '" y="' + (r.y / 30) + '" width="' + (r.w / 30) + '" height="' + (r.h / 30) + '" rx="2"/>'; }).join("") + "</svg>";
    }
    $(".bbe-arq-grade").addEventListener("change", async function (e) {
      var ids = idsFotosBase(), lidas = await lerVarias(e.target.files, MAX_FOTOS - ids.length); e.target.value = "";
      if (!lidas.length) return;
      montarFotos(ids.concat(lidas.map(function (f) { return f.id; })));
      salvar(); atualizarTudo();
    });
    function painelCamadas(p) {
      var lista = doc.itens.slice().reverse();
      var nome = function (it) { return it.tipo === "texto" ? "Texto: " + it.texto.t.split("\n")[0].slice(0, 24) : it.tipo === "fig" ? "Figurinha" : it.tipo === "emoji" ? "Emoji " + it.emoji : it.tipo === "link" ? "Link: " + dominioDe(it.url) : "Foto"; };
      var fotosPorCima = doc.itens.filter(function (i) { return i.tipo === "foto"; }).length;
      p.innerHTML = '<div class="bbe-sub">Camadas <small>(a de cima fica na frente)</small></div>' +
        (lista.length ? '<ul class="bbe-camadas">' + lista.map(function (it) {
          var i = doc.itens.indexOf(it);
          return '<li class="' + (sel === it.id ? "ativa" : "") + '"><button type="button" class="bbe-cam-nome" data-cam="' + it.id + '">' + esc(nome(it)) + '</button>' +
            '<button type="button" data-frente="' + it.id + '" aria-label="Trazer para a frente"' + (i === doc.itens.length - 1 ? " disabled" : "") + '><svg viewBox="0 0 24 24"><path d="m6 14 6-6 6 6"/></svg></button>' +
            '<button type="button" data-tras="' + it.id + '" aria-label="Mandar para trás"' + (i === 0 ? " disabled" : "") + '><svg viewBox="0 0 24 24"><path d="m6 10 6 6 6-6"/></svg></button>' +
            '<button type="button" data-apagar="' + it.id + '" aria-label="Tirar"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg></button></li>';
        }).join("") + "</ul>" : '<p class="bbe-dica">Ainda não há nada por cima. Coloque textos, figurinhas ou outra foto.</p>') +
        '<p class="bbe-dica bbe-dica-base">' + (doc.modo === "grade" ? "A grade de fotos fica sempre no fundo." : doc.modo === "uma" ? "A foto principal fica sempre no fundo." : "O fundo colorido fica sempre atrás.") + "</p>" +
        (fotosPorCima < MAX_CAMADAS_FOTO ? '<button type="button" class="bbe-btn-linha bbe-foto-cima"><svg viewBox="0 0 24 24"><rect x="7" y="7" width="13" height="13" rx="2"/><path d="M4 16V5a1 1 0 0 1 1-1h11"/></svg>Colocar uma foto por cima</button>' : "");
      function mover(id, para) {
        var i = doc.itens.findIndex(function (x) { return x.id === id; }), j = i + para; if (i < 0 || j < 0 || j >= doc.itens.length) return;
        var t = doc.itens[i]; doc.itens[i] = doc.itens[j]; doc.itens[j] = t; salvar(); pedirDesenho(); painelCamadas(p);
      }
      p.querySelectorAll("[data-cam]").forEach(function (b) { b.addEventListener("click", function () { sel = b.dataset.cam; pedirDesenho(); painelCamadas(p); }); });
      p.querySelectorAll("[data-frente]").forEach(function (b) { b.addEventListener("click", function () { mover(b.dataset.frente, 1); }); });
      p.querySelectorAll("[data-tras]").forEach(function (b) { b.addEventListener("click", function () { mover(b.dataset.tras, -1); }); });
      p.querySelectorAll("[data-apagar]").forEach(function (b) { b.addEventListener("click", function () { tirarItem(b.dataset.apagar); }); });
      var fc = p.querySelector(".bbe-foto-cima"); if (fc) fc.addEventListener("click", function () { $(".bbe-arq-camada").click(); });
    }
    $(".bbe-camadas-btn").addEventListener("click", function () { if (editando) terminarTexto(); abrirPainel(painel === "camadas" ? null : "camadas"); });
    $(".bbe-arq-camada").addEventListener("change", async function (e) {
      var lidas = await lerVarias(e.target.files, 1); e.target.value = "";
      if (!lidas.length) return;
      var it = { id: uid(), tipo: "foto", foto: lidas[0].id, x: W / 2, y: H * 0.42, s: 1, r: -0.05 };
      doc.itens.push(it); sel = it.id; salvar(); atualizarTudo();
    });

    // ---------- Música (prévias de 30 segundos da Apple Music) ----------
    function painelMusica(p) {
      montarBuscaMusica(p, {
        atual: musica, ouvir: ouvir, dica: "colocar no seu burburinho",
        aoUsar: function (m) { musica = m; chipMusica(); abrirPainel(null); },
        aoTirar: function () { musica = null; chipMusica(); painelMusica(p); }
      });
    }
    function chipMusica() {
      var c = $(".bbe-musica-chip");
      c.hidden = !musica;
      if (musica) c.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 18.5V6l11-2.5V16"/><circle cx="6.5" cy="18.5" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/></svg><span>' + esc(musica.titulo) + " · " + esc(musica.artista) + "</span>";
    }
    $(".bbe-musica-chip").addEventListener("click", function () { abrirPainel("musica"); });

    // ---------- Link: um item como a figurinha (arrastar, aumentar, diminuir e girar) ----------
    var RE_LINK = /^https?:\/\/[a-z0-9.-]+\.[a-z]{2,}([/?#]\S*)?$/i;
    function dominioDe(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return u; } }
    function itemLink() { return doc.itens.find(function (i) { return i.tipo === "link"; }) || null; }
    function painelLink(p) {
      var it = itemLink();
      p.innerHTML = '<div class="bbe-link">' +
        '<label class="bbe-link-rot" for="bbe-link-campo">' + (it ? "Trocar o link" : "Coloque um link no seu burburinho") + '</label>' +
        '<div class="bbe-link-linha"><input id="bbe-link-campo" class="bbe-link-campo" type="url" inputmode="url" autocapitalize="none" spellcheck="false" maxlength="500" placeholder="ex.: abano.com.br/eventos" enterkeyhint="done">' +
        '<button type="button" class="bbe-link-usar">Usar</button></div>' +
        (it ? '<button type="button" class="bbe-link-tirar">Tirar o link</button>' : "") +
        '<p class="bbe-dica">' + (it ? "Arraste o link para onde quiser. Use dois dedos ou o canto da moldura para aumentar, diminuir e girar." : "Vira um botão com o nome do site. Depois é só arrastar para onde quiser.") + '</p></div>';
      var campo = p.querySelector(".bbe-link-campo");
      campo.value = it ? it.url : "";
      function usar() {
        var v = campo.value.trim(), atual = itemLink();
        if (!v) { if (atual) tirarItem(atual.id); abrirPainel(null); return; }
        if (!/^https?:\/\//i.test(v)) v = "https://" + v;
        if (!RE_LINK.test(v) || v.length > 500) { avisar("Esse link não parece certo. Confira o endereço (ex.: abano.com.br)."); campo.focus(); return; }
        avisar("");
        if (atual) { atual.url = v; sel = atual.id; }
        else { var novo = { id: uid(), tipo: "link", url: v, x: W / 2, y: H * 0.74, s: 1, r: 0 }; doc.itens.push(novo); sel = novo.id; }
        salvar(); abrirPainel(null); atualizarTudo();
      }
      p.querySelector(".bbe-link-usar").addEventListener("click", usar);
      campo.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); usar(); } });
      var tirar = p.querySelector(".bbe-link-tirar");
      if (tirar) tirar.addEventListener("click", function () { var a = itemLink(); if (a) tirarItem(a.id); abrirPainel(null); });
      if (!it) setTimeout(function () { campo.focus(); }, 50);
    }
    // Onde o link ficou, em frações da tela (0 a 1), para deixar esse lugar clicável ao assistir
    function areaLink() {
      var it = itemLink(); if (!it) return null;
      var t = tamItem(it), r4 = function (v) { return Math.round(v * 10000) / 10000; };
      return { x: r4(it.x / W), y: r4(it.y / H), w: r4(t.w * it.s / W), h: r4(t.h * it.s / H), r: r4(it.r) };
    }

    // ---------- Avisos, fechar e publicar ----------
    function avisar(t) { var a = $(".bbe-aviso"); a.textContent = t || ""; a.hidden = !t; clearTimeout(a._t); if (t) a._t = setTimeout(function () { a.hidden = true; }, 6000); }
    function atualizarTudo() {
      var vazio = !temConteudo();
      $(".bbe-inicio").hidden = !vazio; $(".bbe-flut").hidden = vazio;
      $(".bbe-publicar").disabled = vazio || publicando;
      d.classList.toggle("bbe-vazio", vazio);
      var bl = d.querySelector('.bbe-f[data-f="link"]'); if (bl) bl.classList.toggle("tem", !!itemLink());
      atualizarPainel(); pedirDesenho();
    }
    function fechar(forcar) {
      if (!forcar && temConteudo() && !publicando && !confirm("Descartar este burburinho? O que você montou não fica guardado.")) return;
      ouvir.pause(); ro.disconnect();
      if (d.open) d.close();
      d.remove();
      document.documentElement.classList.remove("sem-rolar");
      fotos.clear(); cache.clear();
      E = null;
    }
    $(".bbe-fechar").addEventListener("click", function () { if (editando) { terminarTexto(); return; } fechar(false); });
    d.addEventListener("cancel", function (e) { e.preventDefault(); if (editando) { terminarTexto(); return; } fechar(false); });

    $(".bbe-publicar").addEventListener("click", async function () {
      if (!temConteudo() || publicando) return;
      if (editando) terminarTexto();
      if (doc.modo === "cor" && !doc.itens.length) { avisar("Escreva um texto ou coloque uma figurinha antes de publicar."); return; }
      var b = this; publicando = true; b.disabled = true; b.classList.add("enviando"); b.lastChild.textContent = "Publicando…"; avisar("");
      ouvir.pause();
      try {
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
        var c = novoCanvas(W, H), cx = c.getContext("2d");
        cache.clear(); compor(cx, true, 1); cache.clear();
        var blob = await new Promise(function (ok) { c.toBlob(ok, "image/jpeg", 0.92); });
        if (!blob) throw new Error("Não deu para montar a imagem. Tente de novo.");
        var li = itemLink();
        var erro = opcoes.aoPublicar ? await opcoes.aoPublicar(blob, musica, li ? { link: li.url, area: areaLink() } : {}) : null;
        if (erro) { avisar(erro); return; }
        fechar(true);
      } catch (err) { avisar(err.message || "Não deu para publicar. Tente de novo."); }
      finally { publicando = false; if (b.isConnected) { b.disabled = false; b.classList.remove("enviando"); b.lastChild.textContent = "Publicar Burburinho"; } }
    });

    // ---------- Abrir ----------
    d.showModal();
    document.documentElement.classList.add("sem-rolar");
    salvar(); atualizarTudo(); medir();
    window.__bbe = { doc: function () { return doc; }, fotos: fotos };   // só para testes
    return { fechar: fechar };
  }

  // =========================================================
  // Editor de foto das publicações do feed: cortar arrastando (com formato),
  // girar, ajustes (brilho, contraste, saturação, temperatura) e filtros.
  // Uso: abanoBurburinho.editarFoto(arquivo, estadoAnterior) -> Promise<{ arquivo: File, estado } | null>
  // =========================================================
  var FORMATOS = [
    { id: "original", nome: "Original", r: null },
    { id: "quadrada", nome: "Quadrada", r: 1 },
    { id: "retrato", nome: "Em pé 4:5", r: 0.8 },
    { id: "paisagem", nome: "Deitada 16:9", r: 16 / 9 }
  ];
  var FOTO_ABERTA = false;

  function editarFoto(arquivo, anterior) {
    if (FOTO_ABERTA) return Promise.resolve(null);
    FOTO_ABERTA = true;
    return new Promise(function (resolver) {
      lerFoto(arquivo).then(function (f) { montarEditorFoto(f, anterior, arquivo, resolver); },
        function (err) { FOTO_ABERTA = false; alert(err.message); resolver(null); });
    });
  }

  function montarEditorFoto(foto, anterior, arquivo, resolver) {
    var st = anterior ? JSON.parse(JSON.stringify(anterior)) : { formato: "original", giro: 0, x: 0, y: 0, s: 1, filtro: "original", ajuste: { b: 0, c: 0, s: 0, w: 0 } };
    var hist = [JSON.stringify(st)], pos = 0, painel = "cortar";
    var d = document.createElement("dialog");
    d.className = "bbe bbe-foto";
    d.setAttribute("aria-labelledby", "bbef-titulo");
    d.innerHTML =
      '<div class="bbe-topo"><button type="button" class="bbe-fechar" aria-label="Cancelar"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button><h2 id="bbef-titulo">Editar foto</h2><span></span></div>' +
      '<div class="bbe-area"><div class="bbe-palco bbef-palco"><canvas class="bbe-tela" aria-label="Sua foto. Arraste para ajustar o corte e use dois dedos para aproximar ou afastar."></canvas><div class="bbef-grade" aria-hidden="true"></div>' +
        '<div class="bbe-flut"><div class="bbe-desfaz"><button type="button" class="bbe-undo" aria-label="Desfazer"><svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg></button><button type="button" class="bbe-redo" aria-label="Refazer"><svg viewBox="0 0 24 24"><path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg></button></div>' +
        '<button type="button" class="bbe-camadas-btn bbef-girar" aria-label="Girar a foto"><svg viewBox="0 0 24 24"><path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4v4.5H9"/></svg></button></div></div></div>' +
      '<div class="bbe-baixo"><div class="bbe-ferr" role="toolbar" aria-label="Ferramentas">' +
        '<button type="button" class="bbe-f" data-f="cortar" aria-pressed="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></svg><span>Cortar</span></button>' +
        '<button type="button" class="bbe-f" data-f="ajustar" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8M4 12h3M11 12h9"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/><circle cx="9" cy="12" r="2"/></svg><span>Ajustar</span></button>' +
        '<button type="button" class="bbe-f" data-f="filtros" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="10" r="5"/><circle cx="15" cy="10" r="5"/><circle cx="12" cy="15" r="5"/></svg><span>Filtros</span></button>' +
      '</div><div class="bbe-painel"></div>' +
      '<div class="bbe-acoes"><button type="button" class="bbe-publicar bbef-usar"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7"/></svg>Usar esta foto</button></div></div>';
    document.body.appendChild(d);
    function $(s) { return d.querySelector(s); }
    var tela = $(".bbe-tela"), ctx = tela.getContext("2d"), palco = $(".bbe-palco"), area = $(".bbe-area");
    var dpr = Math.min(2, window.devicePixelRatio || 1), FW = 1000, k = 0.3, prev = null, prevChave = "";

    function proporcao() {
      var f = FORMATOS.find(function (x) { return x.id === st.formato; }) || FORMATOS[0];
      if (f.r) return f.r;
      var w = st.giro % 180 ? foto.h : foto.w, h = st.giro % 180 ? foto.w : foto.h;
      return clamp(w / h, 0.8, 16 / 9);   // como no Instagram: nem mais alta que 4:5, nem mais larga que 16:9
    }
    function FH() { return FW / proporcao(); }
    function medidas() {
      var pw = st.giro % 180 ? foto.h : foto.w, ph = st.giro % 180 ? foto.w : foto.h;
      var cobre = Math.max(FW / pw, FH() / ph), e = cobre * st.s;
      return { pw: pw, ph: ph, e: e, mx: Math.max(0, (pw * e - FW) / 2), my: Math.max(0, (ph * e - FH()) / 2) };
    }
    function prender() { var m = medidas(); st.s = clamp(st.s, 1, 6); st.x = clamp(st.x, -m.mx, m.mx); st.y = clamp(st.y, -m.my, m.my); }
    function medir() {
      var r = area.getBoundingClientRect(), maxW = r.width - 24, maxH = r.height - 12, rr = proporcao(), w = maxW, h = w / rr;
      if (h > maxH) { h = maxH; w = h * rr; }
      palco.style.width = Math.floor(w) + "px"; palco.style.height = Math.floor(h) + "px";
      tela.style.width = Math.floor(w) + "px"; tela.style.height = Math.floor(h) + "px";
      tela.width = Math.round(w * dpr); tela.height = Math.round(h * dpr); k = w / FW;
      desenhar();
    }
    var ro = new ResizeObserver(medir); ro.observe(area);
    function compor(c, fonte) {
      var m = medidas();
      c.fillStyle = "#fff"; c.fillRect(0, 0, FW, FH());   // fundo branco para fotos com partes transparentes
      c.save(); c.translate(FW / 2 + st.x, FH() / 2 + st.y); c.rotate(st.giro * Math.PI / 180); c.scale(m.e, m.e);
      c.drawImage(fonte, -foto.w / 2, -foto.h / 2, foto.w, foto.h); c.restore();
    }
    var pedido = 0;
    function desenhar() {
      if (pedido) return;
      pedido = requestAnimationFrame(function () {
        pedido = 0;
        var ch = st.filtro + "|" + st.ajuste.b + "|" + st.ajuste.c + "|" + st.ajuste.s + "|" + st.ajuste.w;
        if (ch !== prevChave) { prev = tratar(foto.orig, paramsDe(st), 1200); prevChave = ch; }
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, tela.width, tela.height);
        var e = k * dpr; ctx.setTransform(e, 0, 0, e, 0, 0); compor(ctx, prev);
      });
    }
    function salvar() { hist = hist.slice(0, pos + 1); hist.push(JSON.stringify(st)); if (hist.length > 50) hist.shift(); pos = hist.length - 1; botoes(); }
    function irPara(p) { if (p < 0 || p >= hist.length) return; pos = p; st = JSON.parse(hist[pos]); botoes(); medir(); montarPainel(); }
    function botoes() { $(".bbe-undo").disabled = pos <= 0; $(".bbe-redo").disabled = pos >= hist.length - 1; }
    $(".bbe-undo").addEventListener("click", function () { irPara(pos - 1); });
    $(".bbe-redo").addEventListener("click", function () { irPara(pos + 1); });
    $(".bbef-girar").addEventListener("click", function () { st.giro = (st.giro + 90) % 360; st.x = 0; st.y = 0; st.s = 1; salvar(); medir(); });

    // Gestos: um dedo arrasta o corte, dois dedos aproximam ou afastam
    var dedos = new Map(), ini = null, mexeu = false;
    function pt(e) { var r = tela.getBoundingClientRect(); return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; }
    function base() { ini = { p: Array.from(dedos.values()).map(function (q) { return { x: q.x, y: q.y }; }), x: st.x, y: st.y, s: st.s }; }
    tela.addEventListener("pointerdown", function (e) { try { tela.setPointerCapture(e.pointerId); } catch (er) { /* segue */ } dedos.set(e.pointerId, pt(e)); base(); palco.classList.add("mexendo"); });
    tela.addEventListener("pointermove", function (e) {
      if (!dedos.has(e.pointerId) || !ini) return;
      dedos.set(e.pointerId, pt(e));
      var a = Array.from(dedos.values()), p0 = ini.p;
      if (a.length !== p0.length) { base(); return; }
      if (a.length === 1) { st.x = ini.x + a[0].x - p0[0].x; st.y = ini.y + a[0].y - p0[0].y; }
      else {
        var d0 = Math.hypot(p0[1].x - p0[0].x, p0[1].y - p0[0].y) || 1, d1 = Math.hypot(a[1].x - a[0].x, a[1].y - a[0].y);
        st.s = ini.s * d1 / d0;
        st.x = ini.x + (a[0].x + a[1].x - p0[0].x - p0[1].x) / 2; st.y = ini.y + (a[0].y + a[1].y - p0[0].y - p0[1].y) / 2;
      }
      mexeu = true; prender(); desenhar();
    });
    function solta(e) { if (!dedos.delete(e.pointerId)) return; if (dedos.size) { base(); return; } ini = null; palco.classList.remove("mexendo"); if (mexeu) { mexeu = false; salvar(); } }
    tela.addEventListener("pointerup", solta); tela.addEventListener("pointercancel", solta);
    tela.addEventListener("wheel", function (e) { e.preventDefault(); st.s *= e.deltaY > 0 ? 0.94 : 1.06; prender(); desenhar(); clearTimeout(tela._t); tela._t = setTimeout(salvar, 400); }, { passive: false });

    // Painéis
    d.querySelectorAll(".bbe-f").forEach(function (b) { b.addEventListener("click", function () { painel = b.dataset.f; montarPainel(); }); });
    function montarPainel() {
      d.querySelectorAll(".bbe-f").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.f === painel)); });
      var p = $(".bbe-painel");
      if (painel === "cortar") {
        p.innerHTML = '<div class="bbe-linha bbef-formatos">' + FORMATOS.map(function (f) {
          var r = f.r || clamp(foto.w / foto.h, 0.8, 16 / 9), w = r >= 1 ? 30 : 30 * r, h = r >= 1 ? 30 / r : 30;
          return '<button type="button" data-formato="' + f.id + '" aria-pressed="' + (st.formato === f.id) + '"><i style="width:' + w + "px;height:" + h + 'px"></i><span>' + f.nome + "</span></button>";
        }).join("") + '</div><p class="bbe-dica">Arraste a foto para escolher o que aparece. Use dois dedos para aproximar ou afastar.</p>';
        p.querySelectorAll("[data-formato]").forEach(function (b) { b.addEventListener("click", function () { st.formato = b.dataset.formato; st.x = 0; st.y = 0; st.s = 1; salvar(); medir(); montarPainel(); }); });
      } else if (painel === "ajustar") {
        p.innerHTML = '<div class="bbe-ajustes">' + AJUSTES.map(function (a) {
          return '<label><span>' + a[1] + '</span><input type="range" min="-100" max="100" step="1" value="' + st.ajuste[a[0]] + '" data-aj="' + a[0] + '"><output>' + st.ajuste[a[0]] + "</output></label>";
        }).join("") + '</div><button type="button" class="bbe-zerar">Voltar ao original</button>';
        p.querySelectorAll("[data-aj]").forEach(function (r) {
          r.addEventListener("input", function () { st.ajuste[r.dataset.aj] = Number(r.value); r.nextElementSibling.textContent = r.value; desenhar(); });
          r.addEventListener("change", salvar);
        });
        p.querySelector(".bbe-zerar").addEventListener("click", function () { st.ajuste = { b: 0, c: 0, s: 0, w: 0 }; salvar(); desenhar(); montarPainel(); });
      } else {
        var mini = tratar(foto.orig, { b: 0, c: 0, s: 0, w: 0 }, 140);
        p.innerHTML = '<div class="bbe-filtros">' + FILTROS.map(function (fl) {
          return '<button type="button" data-filtro="' + fl.id + '" aria-pressed="' + (st.filtro === fl.id) + '"><canvas width="1" height="1"></canvas><span>' + fl.nome + "</span></button>";
        }).join("") + "</div>";
        p.querySelectorAll("[data-filtro]").forEach(function (b) {
          var fl = FILTROS.find(function (x) { return x.id === b.dataset.filtro; });
          var c = tratar(mini, Object.assign({ b: 0, c: 0, s: 0, w: 0, f: 0, sep: 0 }, fl.p)), alvo = b.querySelector("canvas");
          alvo.width = c.width; alvo.height = c.height; alvo.getContext("2d").drawImage(c, 0, 0);
          b.addEventListener("click", function () { st.filtro = fl.id; salvar(); desenhar(); montarPainel(); });
        });
      }
    }

    function fechar(resultado) {
      ro.disconnect(); if (d.open) d.close(); d.remove();
      document.documentElement.classList.remove("sem-rolar");
      FOTO_ABERTA = false; resolver(resultado);
    }
    $(".bbe-fechar").addEventListener("click", function () { fechar(null); });
    d.addEventListener("cancel", function (e) { e.preventDefault(); fechar(null); });
    $(".bbef-usar").addEventListener("click", function () {
      var b = this; b.disabled = true;
      setTimeout(function () {
        // Sem nenhuma mudança: devolve a própria foto, sem perder qualidade
        var nada = st.formato === "original" && !st.giro && st.s === 1 && !st.x && !st.y && st.filtro === "original" && !st.ajuste.b && !st.ajuste.c && !st.ajuste.s && !st.ajuste.w;
        if (nada && clamp(foto.w / foto.h, 0.8, 16 / 9) === foto.w / foto.h) { fechar({ arquivo: arquivo, estado: null }); return; }
        var lado = 1600, ow = proporcao() >= 1 ? lado : lado * proporcao(), oh = ow / proporcao();
        var c = novoCanvas(ow, oh), cx = c.getContext("2d"), e = ow / FW;
        cx.scale(e, e); compor(cx, tratar(foto.orig, paramsDe(st)));
        c.toBlob(function (blob) {
          if (!blob) { b.disabled = false; return; }
          var nome = String(arquivo.name || "foto").replace(/\.[^.]+$/, "") + "-editada.jpg";
          var novo; try { novo = new File([blob], nome, { type: "image/jpeg" }); } catch (er) { novo = blob; }
          fechar({ arquivo: novo, estado: st });
        }, "image/jpeg", 0.92);
      }, 30);
    });

    d.showModal();
    document.documentElement.classList.add("sem-rolar");
    botoes(); montarPainel(); medir();
  }

  // Escolher uma música (para as publicações do feed). Devolve a música ou null.
  function escolherMusica(atual) {
    return new Promise(function (resolver) {
      var ouvir = new Audio(), d = document.createElement("dialog");
      d.className = "bbe bbe-musica-so";
      d.setAttribute("aria-labelledby", "bbem-titulo");
      d.innerHTML = '<div class="bbe-topo"><button type="button" class="bbe-fechar" aria-label="Fechar"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button><h2 id="bbem-titulo">Música da publicação</h2><span></span></div><div class="bbe-painel p-musica"></div>';
      document.body.appendChild(d);
      function fim(v) { ouvir.pause(); if (d.open) d.close(); d.remove(); document.documentElement.classList.remove("sem-rolar"); resolver(v); }
      d.querySelector(".bbe-fechar").addEventListener("click", function () { fim(undefined); });
      d.addEventListener("cancel", function (e) { e.preventDefault(); fim(undefined); });
      var q = montarBuscaMusica(d.querySelector(".bbe-painel"), {
        atual: atual, ouvir: ouvir, dica: "colocar na sua publicação",
        aoUsar: function (m) { fim(m); }, aoTirar: function () { fim(null); }
      });
      d.showModal(); document.documentElement.classList.add("sem-rolar");
      setTimeout(function () { q.focus(); }, 50);
    });
  }

  window.abanoBurburinho = { abrir: abrir, editarFoto: editarFoto, escolherMusica: escolherMusica };
})();
