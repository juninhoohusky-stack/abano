/* Abanô — comportamento compartilhado do topo */

// Segurança: o Abanô não pode ser aberto escondido dentro de outro site (golpe de "clique falso")
(function () {
  if (window.top === window.self) return;
  var mesmoSite = false;
  try { mesmoSite = window.top.location.origin === window.location.origin; } catch (e) { mesmoSite = false; }
  if (!mesmoSite) {
    document.documentElement.style.visibility = "hidden";
    try { window.top.location.href = window.location.href; } catch (e) {}
  }
})();

(function () {
  var topo = document.querySelector('.topo');
  var nav = document.querySelector('.abas');
  if (!topo || !nav) return;

  // Sombra no topo só depois que a página rola
  function aoRolar() { topo.classList.toggle('rolou', window.scrollY > 4); }
  window.addEventListener('scroll', aoRolar, { passive: true });
  aoRolar();

  // ---------- Submenus "Serviços" e "Mais" ----------
  var grupos = Array.prototype.slice.call(nav.querySelectorAll('.grupo-menu'));
  function fecharTodos(exceto) {
    grupos.forEach(function (g) {
      if (g === exceto) return;
      g.classList.remove('aberto');
      var b = g.querySelector('.aba-menu');
      if (b) b.setAttribute('aria-expanded', 'false');
    });
  }
  grupos.forEach(function (g) {
    var botao = g.querySelector('.aba-menu');
    if (!botao) return;
    botao.addEventListener('click', function (e) {
      e.stopPropagation();
      var abrir = !g.classList.contains('aberto');
      fecharTodos(g);
      g.classList.toggle('aberto', abrir);
      botao.setAttribute('aria-expanded', String(abrir));
    });
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('.grupo-menu')) fecharTodos();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') fecharTodos();
  });

  // ---------- Pílula que desliza da aba anterior até a aba atual ----------
  var abas = Array.prototype.slice.call(nav.querySelectorAll('.aba'));
  var pilula = nav.querySelector('.aba-pilula');
  // Se a página está marcada em mais de uma aba (ex.: Pet Influencers no menu Recursos e
  // na aba própria do computador), fica a que está visível nesta tela
  var marcadas = abas.filter(function (a) { return a.getAttribute('aria-current') === 'page'; });
  var vis = marcadas.filter(function (a) { return a.offsetWidth; });
  var visivel = vis.filter(function (a) { return !a.classList.contains('aba-menu'); })[0] || vis[0] || marcadas[0];
  marcadas.forEach(function (a) { if (a !== visivel) a.removeAttribute('aria-current'); });
  var atual = abas.indexOf(visivel);

  Array.prototype.forEach.call(nav.querySelectorAll('a'), function (a) {
    a.addEventListener('click', function () {
      try { sessionStorage.setItem('abano-aba', String(atual)); } catch (e) {}
    });
  });

  if (!pilula || atual < 0) return;

  function colocar(i, semAnimar) {
    var a = abas[i];
    if (!a.offsetWidth) return;                       // aba escondida nesta tela
    var x = a.getBoundingClientRect().left - nav.getBoundingClientRect().left;
    if (semAnimar) pilula.style.transition = 'none';
    pilula.style.transform = 'translateX(' + x + 'px)';
    pilula.style.width = a.offsetWidth + 'px';
    if (semAnimar) { pilula.getBoundingClientRect(); pilula.style.transition = ''; }
  }

  var anterior = -1;
  try {
    anterior = parseInt(sessionStorage.getItem('abano-aba') || '-1', 10);
    sessionStorage.removeItem('abano-aba');
  } catch (e) {}

  var poucoMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  nav.classList.add('com-pilula');

  if (anterior >= 0 && anterior < abas.length && anterior !== atual && abas[anterior].offsetWidth && !poucoMovimento) {
    colocar(anterior, true);
    requestAnimationFrame(function () { requestAnimationFrame(function () { colocar(atual); }); });
  } else {
    colocar(atual, true);
  }

  // Reajusta quando as fontes carregam ou a tela muda de tamanho
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { colocar(atual); });
  window.addEventListener('resize', function () { colocar(atual, true); });
})();

/* ---------- Páginas internas: movimento com GSAP + neurodesign ----------
   Usa o GSAP (window.gsap, com ScrollTrigger e SplitText, carregados antes deste
   arquivo). Os blocos do <main> entram com mola quando aparecem na tela; o título
   entra palavra por palavra; listas e ícones entram em sequência. Também liga a
   aura, a luz nos cartões e o brilho no botão principal.
   Fica de fora: a página inicial (tem a própria animação), páginas sem GSAP
   e quem pediu menos movimento no aparelho. */
(function () {
  var main = document.querySelector('main');
  var G = window.gsap;
  if (!main || !G || document.querySelector('[data-revelar]')) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var ST = window.ScrollTrigger, Split = window.SplitText;
  if (ST) G.registerPlugin(ST);
  if (Split) G.registerPlugin(Split);

  // Tempos e curvas num lugar só (o movimento do site inteiro fala a mesma língua)
  var DURACAO = 0.8, MOLA = 'back.out(1.4)', SALTO = 'back.out(2.2)', SUAVE = 'power3.out';
  var PASSO_PALAVRA = 0.06, PASSO_ITEM = 0.07, PASSO_BLOCO = 0.08;

  var alturaTela = window.innerHeight || 800;
  // Se a página já foi desenhada, o que está na tela fica como está (sem piscar)
  var jaPintou = performance.getEntriesByType && performance.getEntriesByType('paint').length > 0;
  var lista = function (x) { return Array.prototype.slice.call(x); };

  // ---------- Neurodesign ----------
  // Aura: brilhos que "respiram" atrás do topo
  var aura = document.createElement('div');
  aura.className = 'aura';
  aura.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(aura, document.body.firstChild);

  // Cartões com luz que segue o cursor
  // Só cartões soltos na página (na calculadora, ".bloco" é parte do formulário)
  lista(main.querySelectorAll('main > .bloco, main > .avise, main > .faixa-cta, .pet, .atalhos > *')).forEach(function (c) { c.classList.add('luz'); });
  document.addEventListener('pointermove', function (e) {
    var c = e.target.closest && e.target.closest('.luz');
    if (!c) return;
    var r = c.getBoundingClientRect();
    c.style.setProperty('--x', (e.clientX - r.left) + 'px');
    c.style.setProperty('--y', (e.clientY - r.top) + 'px');
  }, { passive: true });

  // Botão principal com reflexo
  lista(main.querySelectorAll('.btn:not(.btn-sec)')).forEach(function (b) { b.classList.add('brilha'); });

  // ---------- Quais blocos animar ----------
  // Antes do primeiro desenho, as entradas antigas (.surge) passam para o GSAP
  if (!jaPintou) lista(main.querySelectorAll('.surge')).forEach(function (el) { el.classList.remove('surge'); });

  var blocos = [];
  function pular(el) {
    return el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.hidden ||
      el.classList.contains('surge') || el.offsetParent === null && getComputedStyle(el).position !== 'fixed';
  }
  function juntar(pai, nivel) {
    var filhos = lista(pai.children).filter(function (el) { return !pular(el); });
    // Embrulho com um filho só (section > .wrap > div): desce um nível
    if (filhos.length === 1 && filhos[0].children.length && nivel < 4) return juntar(filhos[0], nivel + 1);
    filhos.forEach(function (el) {
      var temSurge = el.querySelector('.surge');
      var muitoAlto = el.offsetHeight > alturaTela * 1.2 && el.children.length > 1;
      // Bloco com entrada própria por dentro, ou texto longo: anima parte por parte
      if ((temSurge || muitoAlto) && nivel < 4) juntar(el, nivel + 1);
      else if (!temSurge) blocos.push(el);
    });
  }
  var paginaInicial = !!document.querySelector('.titulo-hero');
  juntar(main, 0);
  if (!blocos.length) return;

  // ---------- Estado inicial (escondido) ----------
  var pendentes = [];
  blocos.forEach(function (el) {
    if (jaPintou && el.getBoundingClientRect().top < alturaTela) return;
    // Fora da página inicial, só o que aparece ao abrir tem entrada; o resto já está lá
    if (!paginaInicial && el.getBoundingClientRect().top > alturaTela * 0.95) return;
    var info = { el: el, split: null, palavras: null, itens: [], icones: [], pop: [] };
    if (el.tagName === 'H1' && Split) {
      // Título palavra por palavra; o texto original volta inteiro no fim (leitor de tela e Google)
      info.split = new Split(el, { type: 'words', wordsClass: 'palavra' });
      info.palavras = info.split.words;
      G.set(info.palavras, { opacity: 0, y: 24 });
    } else {
      G.set(el, { opacity: 0, y: 28 });
    }
    // Itens de lista e cartões lado a lado entram em sequência
    var itens = el.matches('.familia, .atalhos') ? el.children
      : el.querySelectorAll(':scope > li, :scope ul > li, :scope .familia > *, :scope .atalhos > *');
    // Listas com animação própria (ex.: resultado da calculadora) ficam de fora
    info.itens = lista(itens).filter(function (it) { return !it.closest('[data-motion-proprio]'); });
    if (info.itens.length) G.set(info.itens, { opacity: 0, y: 14 });
    // O "check" de cada item aparece com um pulinho (sensação de conquista)
    info.icones = info.itens.map(function (li) { return li.querySelector(':scope > svg'); }).filter(Boolean);
    if (info.icones.length) G.set(info.icones, { opacity: 0, scale: 0 });
    // Ícone do serviço entra girando de leve
    info.pop = lista(el.querySelectorAll('.ico'));
    if (info.pop.length) G.set(info.pop, { opacity: 0, scale: 0.4, rotation: -14 });
    el.__neuro = info;
    pendentes.push(info);
  });
  if (!pendentes.length) return;

  // ---------- Entrada ----------
  function terminar(info) {
    var todos = (info.palavras || [info.el]).concat(info.itens, info.icones, info.pop);
    G.set(todos, { clearProps: 'opacity,transform' });
    if (info.split) { info.split.revert(); info.split = null; }
  }

  function mostrar(info, ordem, semAnimar) {
    var k = pendentes.indexOf(info);
    if (k < 0) return;
    pendentes.splice(k, 1);
    if (semAnimar) { terminar(info); return; }

    var tl = G.timeline({ delay: ordem * PASSO_BLOCO, defaults: { duration: DURACAO, ease: MOLA }, onComplete: function () { terminar(info); } });
    tl.to(info.palavras || info.el, { opacity: 1, y: 0, stagger: info.palavras ? PASSO_PALAVRA : 0, ease: info.palavras ? SUAVE : MOLA });
    if (info.pop.length) tl.to(info.pop, { opacity: 1, scale: 1, rotation: 0, ease: SALTO, duration: 0.7 }, 0.12);
    if (info.itens.length) tl.to(info.itens, { opacity: 1, y: 0, stagger: PASSO_ITEM }, 0.18);
    if (info.icones.length) tl.to(info.icones, { opacity: 1, scale: 1, ease: SALTO, duration: 0.6, stagger: PASSO_ITEM }, 0.32);
  }

  // Garantia: se a animação não rodar (aba aberta em segundo plano, conexão lenta),
  // o que está na tela aparece mesmo assim — o texto nunca fica invisível
  setTimeout(function () {
    pendentes.slice().forEach(function (info) {
      if (info.el.getBoundingClientRect().top < window.innerHeight) mostrar(info, 0, true);
    });
  }, 2500);

  // Revela em grupos quando entram na tela; ao pular a página (link, vídeo que
  // empurra o texto), os blocos que ficaram para trás aparecem sem animar
  if (ST) {
    ST.batch(pendentes.map(function (i) { return i.el; }), {
      start: 'top 92%',
      once: true,
      onEnter: function (els) { els.forEach(function (el, i) { mostrar(el.__neuro, i); }); },
      onEnterBack: function (els) { els.forEach(function (el) { mostrar(el.__neuro, 0, true); }); }
    });
    window.addEventListener('load', function () { ST.refresh(); });
  } else {
    pendentes.slice().forEach(function (info, i) { mostrar(info, i); });
  }
})();

/* ---------- Conta no topo: "Entrar" para visitantes, "Minha conta" para quem está conectado ----------
   Só olha se há sessão salva neste navegador; não carrega o login em todas as páginas. */
(function () {
  var cta = document.querySelector(".topo-cta");
  if (!cta) return;
  var conectado = false;
  try { conectado = !!localStorage.getItem("sb-igpwzidpiypzukmnskdb-auth-token"); } catch (e) {}
  var pagina = location.pathname.split("/").pop();
  if (conectado) {
    cta.textContent = "Minha conta";
    cta.href = "conta.html";
    if (pagina === "conta.html") cta.setAttribute("aria-current", "page"); else cta.removeAttribute("aria-current");
    // Atalho para a área de administração: só aparece para quem o site já confirmou como admin
    // (a marca é gravada por Minha conta, Comunidade e painel admin após checar eh_admin no Supabase;
    //  as páginas de admin continuam protegidas no servidor).
    var admin = false;
    try { admin = localStorage.getItem("abano-admin") === "1"; } catch (e) {}
    if (admin && !document.querySelector(".topo-admin-link")) {
      var adm = document.createElement("a");
      adm.href = "/admin/moderacao.html";
      adm.className = "topo-entrar topo-admin-link";
      adm.textContent = "Admin";
      adm.title = "Área de administração";
      if (/^\/admin\//.test(location.pathname)) adm.setAttribute("aria-current", "page");
      cta.parentNode.insertBefore(adm, cta);
    }
    return;
  }
  if (pagina === "entrar.html") return;
  var entrar = document.createElement("a");
  entrar.href = "entrar.html";
  entrar.className = "topo-entrar";
  entrar.textContent = "Entrar";
  cta.parentNode.insertBefore(entrar, cta);
})();

/* ---------- Faixa "Abanô Empresas": botão de acesso no alto de todas as páginas ---------- */
(function () {
  var topo = document.querySelector("header.topo");
  if (!topo || document.querySelector(".faixa-empresas")) return;
  var naEmpresas = /^\/empresas(\/|$)/.test(location.pathname);
  var seta = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg>';
  var faixa = document.createElement("div");
  faixa.className = "faixa-empresas";
  faixa.setAttribute("role", "region");
  faixa.setAttribute("aria-label", naEmpresas ? "Abanô para tutores" : "Abanô Empresas");
  faixa.innerHTML = '<div class="faixa-empresas-in">' + (naEmpresas
    ? '<p>Abanô Empresas</p><a href="/">Abanô para tutores' + seta + '</a>'
    : '<p>Tem um negócio pet?</p><a href="/empresas/">Abanô Empresas' + seta + '</a>') + '</div>';
  topo.parentNode.insertBefore(faixa, topo);
})();

/* ---------- Atalho "Pular para o conteúdo" (teclado e leitores de tela) ---------- */
(function () {
  var main = document.querySelector("main");
  if (!main || document.querySelector(".pular")) return;
  if (!main.id) main.id = "conteudo";
  if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
  var a = document.createElement("a");
  a.className = "pular";
  a.href = "#" + main.id;
  a.textContent = "Pular para o conteúdo";
  a.addEventListener("click", function (e) { e.preventDefault(); main.focus(); main.scrollIntoView(); });
  document.body.insertBefore(a, document.body.firstChild);
})();

/* ---------- Busca do site (lupa no topo) ----------
   A pessoa digita uma palavra ("vacina", "fugiu", "hotel") e vê as páginas ligadas a ela.
   Tudo roda no navegador, a partir da lista abaixo: nenhuma busca sai do site.
   Ao criar uma página nova, acrescente-a aqui com as palavras que alguém usaria para achá-la. */
(function () {
  var topo = document.querySelector(".topo-in");
  if (!topo || document.querySelector(".topo-busca")) return;

  var ICO = {
    lupa: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.6-4.6"/>',
    casa: '<path d="M4 10.5 12 4l8 6.5"/><path d="M6 9v11h12V9"/>',
    pessoas: '<circle cx="12" cy="8" r="3"/><circle cx="5.5" cy="10" r="2.2"/><circle cx="18.5" cy="10" r="2.2"/><path d="M6.5 19.5a5.5 5.5 0 0 1 11 0zM2.5 17.5a3.5 3.5 0 0 1 3.8-3.4M21.5 17.5a3.5 3.5 0 0 0-3.8-3.4"/>',
    calc: '<rect x="4.5" y="3" width="15" height="18" rx="3.5"/><path d="M8 7.5h8M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>',
    livro: '<path d="M12 6.5C10.3 5 7.6 4.5 3.5 4.8v13.4c4.1-.3 6.8.2 8.5 1.7 1.7-1.5 4.4-2 8.5-1.7V4.8c-4.1-.3-6.8.2-8.5 1.7z"/><path d="M12 6.5v13.4"/>',
    agenda: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/>',
    cama: '<path d="M3 6v13M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6"/>',
    vet: '<path d="M6 3.5H4.5v5a4.5 4.5 0 0 0 9 0v-5H12"/><path d="M9 13v1.5a5 5 0 0 0 10 0V12"/><circle cx="19" cy="10" r="2"/>',
    coracao: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
    qr: '<rect x="4" y="4" width="6" height="6" rx="1.3"/><rect x="14" y="4" width="6" height="6" rx="1.3"/><rect x="4" y="14" width="6" height="6" rx="1.3"/><path d="M14 14h2.5v2.5H14zM18.5 18.5H20V20h-1.5z"/>',
    gota: '<path d="M12 3.5s6 6.4 6 10.7a6 6 0 0 1-12 0C6 9.9 12 3.5 12 3.5z"/><path d="M12 11v5M9.5 13.5h5"/>',
    sino: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.6 2.4H4.4z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/>',
    mapa: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
    alto: '<path d="M3.5 10.2v3.6a1 1 0 0 0 1 1H7l7 4.4V4.8L7 9.2H4.5a1 1 0 0 0-1 1z"/><path d="M17.6 9.3a3.9 3.9 0 0 1 0 5.4"/>',
    perfil: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
    escudo: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6z"/>',
    tesoura: '<circle cx="6" cy="6.5" r="2.5"/><circle cx="6" cy="17.5" r="2.5"/><path d="M8.2 7.8 20 17M8.2 16.2 20 7"/>',
    sacola: '<path d="M5 8h14l-1.2 11.2a1.5 1.5 0 0 1-1.5 1.3H7.7a1.5 1.5 0 0 1-1.5-1.3z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
    medalha: '<circle cx="12" cy="9" r="5.5"/><path d="M8.6 13.4 7 21l5-2.5 5 2.5-1.6-7.6"/>'
  };

  // url, título, descrição, ícone, situação ("" = no ar), palavras que alguém usaria
  var PAGINAS = [
    ["comunidade/", "Comunidade Abanô", "Publique, tire dúvidas e entre nos clubes da sua raça e do seu estado.", "pessoas", "",
      "comunidade forum fórum grupo clube clubes rede social postar publicar post foto fotos dúvida duvida pergunta perguntar conversar amigos tutores tutor raça estado conselho dica dicas"],
    ["comunidade/?v=tutores", "Encontrar tutores", "Busque pessoas pelo nome ou @usuário, em qualquer estado.", "pessoas", "",
      "pessoa pessoas buscar pessoa encontrar tutor tutores perfil seguir amigo amiga usuário usuario nome procurar alguém alguem"],
    ["calculadora.html", "Calculadora de custos", "Quanto custa manter um cachorro ou um gato por mês e por ano.", "calc", "",
      "calculadora custo custos gasto gastos quanto custa preço preços valor dinheiro orçamento mensal anual ração racao petisco antipulgas vermífugo vacina veterinário areia banho conta economizar"],
    ["guia/", "Guia pet", "Guias de cuidado para cães, gatos, aves, roedores, peixes e répteis.", "livro", "Novo",
      "guia guias dicas cuidado cuidados gato gatos cachorro cão cao ave aves passaro pássaro calopsita periquito hamster porquinho coelho roedor peixe aquario aquário betta jabuti tartaruga reptil réptil exotico exótico caixa de areia arranha sofá xixi miando bola de pelo castração água ração plantas tóxicas convivência"],
    ["husky-solta-muito-pelo.html", "Guia pet: husky solta muito pelo?", "O que fazer com a queda de pelo do husky, de quem tem quatro.", "livro", "",
      "guia artigo dica dicas husky pelo pelos queda troca muda escovar escova escovação rasqueadeira soprador banho tosa calor alimentação cuidado cuidados raça siberiano"],
    ["guia/alimentos-proibidos-para-aves.html", "Alimentos proibidos para aves", "Abacate, chocolate, café, cebola, sementes de frutas e comida temperada: veja o que é perigoso para…", "livro", "", "guia ave aves passaro pássaro calopsita periquito papagaio comida proibida toxico tóxico abacate chocolate alimentos proibidos para"],
    ["guia/bola-de-pelo-em-gato.html", "Bola de pelo em gato: é normal vomitar?", "Por que o gato vomita bola de pelo, quando é normal, quando é sinal de problema e como prevenir com…", "livro", "", "guia bola de pelo em gato é normal vomitar"],
    ["guia/cachorro-e-gato-na-mesma-casa.html", "Como ter cachorro e gato na mesma casa sem briga", "Dicas práticas para cães e gatos viverem em paz: espaços altos, comida e caixa de areia longe do cachorro,…", "livro", "", "guia cachorro e gato na mesma casa como ter sem briga"],
    ["guia/caixa-de-areia-para-gatos.html", "Caixa de areia: qual areia escolher e quantas caixas ter", "Granulada, sílica ou biodegradável? Veja as diferenças entre os tipos de areia para gatos, quantas caixas…", "livro", "", "guia caixa de areia para gatos qual escolher e quantas caixas ter"],
    ["guia/calopsita-cuidados.html", "Calopsita: cuidados para iniciantes", "Como cuidar de uma calopsita: ração extrusada x sementes, frutas permitidas, alimentos proibidos, gaiola,…", "livro", "", "guia calopsita ave aves passaro pássaro papagaio gaiola cuidados para iniciantes"],
    ["guia/castracao-de-gato.html", "Castração de gato: quando fazer e como cuidar depois", "Tudo sobre a castração de gatos e gatas: idade indicada, benefícios para a saúde, mitos e o passo a passo dos…", "livro", "", "guia castracao de gato castração quando fazer e como cuidar depois"],
    ["guia/coelho-em-casa.html", "Coelho em casa: dá certo?", "Tudo sobre ter coelho em casa ou apartamento: feno como base da dieta, por que cenoura não é o principal,…", "livro", "", "guia coelho coelhinho feno dentes em casa dá certo"],
    ["guia/gatificacao-da-casa.html", "Como “gatificar” a casa: arranhador, prateleira e nicho", "Arranhadores, prateleiras, nichos, esconderijos e janelas seguras: aprenda a gatificar a casa e deixe seu…", "livro", "", "guia gatificacao da casa como gatificar a arranhador prateleira e nicho"],
    ["guia/gato-bebe-pouca-agua.html", "Gato bebe pouca água? Como fazer o gato beber mais", "Gatos bebem pouca água por natureza, e isso aumenta o risco de problemas urinários e renais. Veja dicas…", "livro", "", "guia gato bebe pouca agua água como fazer o beber mais"],
    ["guia/gato-e-husky-convivem.html", "Gato e husky convivem? Como apresentar os dois", "Husky e gato podem conviver, mas o husky tem forte instinto de caça. Veja o passo a passo para apresentar os…", "livro", "", "guia gato e husky convivem como apresentar os dois"],
    ["guia/gato-fazendo-xixi-fora-da-caixa.html", "Gato fazendo xixi fora da caixa: o que pode ser", "Xixi fora da caixa pode ser problema de saúde, caixa suja, areia errada ou estresse. Saiba as causas, quando…", "livro", "", "guia gato fazendo xixi fora da caixa o que pode ser"],
    ["guia/gato-miando-a-noite.html", "Gato miando à noite: o que fazer", "Seu gato mia de madrugada? Entenda as causas (fome, tédio, atenção, cio ou saúde) e veja uma rotina simples…", "livro", "", "guia gato miando a noite à o que fazer"],
    ["guia/gato-traz-presentes-amassa-pao-ronrona.html", "Por que o gato traz “presentes”, amassa pãozinho e ronrona?", "Os comportamentos mais fofos (e esquisitos) dos gatos explicados: por que trazem bichos, por que amassam…", "livro", "", "guia gato traz presentes amassa pao ronrona por que o pãozinho e"],
    ["guia/hamster-como-cuidar.html", "Hamster: como cuidar", "Guia de cuidados com hamster: tamanho e tipo de gaiola, roda certa, substrato, alimentação, temperatura e por…", "livro", "", "guia hamster roedor gaiola roda como cuidar"],
    ["guia/jabuti-cuidados-e-legalizacao.html", "Jabuti: cuidados e legalização", "Jabuti é animal silvestre: veja como comprar legalmente (criadouro autorizado, nota fiscal e microchip),…", "livro", "", "guia jabuti tartaruga reptil réptil ibama legal terrario terrário cuidados e legalizacao legalização"],
    ["guia/peixe-betta-cuidados.html", "Peixe betta: como cuidar", "Guia do peixe betta: tamanho do aquário, aquecedor e temperatura, filtro suave, por que ele vive sozinho,…", "livro", "", "guia peixe peixes betta aquario aquário cuidados como cuidar"],
    ["guia/periquito-australiano-cuidados.html", "Periquito-australiano: tudo o que você precisa saber", "Como cuidar de periquito-australiano: tamanho mínimo da gaiola, itens essenciais, alimentação, companhia,…", "livro", "", "guia periquito australiano ave aves passaro pássaro gaiola cuidados tudo o que você precisa saber"],
    ["guia/pet-exotico-ou-silvestre.html", "Exótico ou silvestre: o que pode ter em casa?", "Entenda a diferença entre fauna doméstica, silvestre e exótica, quais animais o Ibama considera domésticos,…", "livro", "", "guia exotico exótico silvestre ibama legal iguana reptil papagaio trafico tráfico pet ou o que pode ter em casa"],
    ["guia/plantas-e-alimentos-toxicos-para-gatos.html", "Plantas e alimentos tóxicos para gatos", "Lírio, comigo-ninguém-pode, cebola, chocolate, paracetamol e antipulgas de cachorro: veja o que é perigoso…", "livro", "", "guia plantas e alimentos toxicos para gatos tóxicos"],
    ["guia/por-que-o-gato-arranha-o-sofa.html", "Por que o gato arranha o sofá, e como evitar", "Arranhar é natural para o gato: cuida das unhas, marca território e alonga o corpo. Veja como proteger o sofá…", "livro", "", "guia por que o gato arranha sofa sofá e como evitar"],
    ["guia/porquinho-da-india-cuidados.html", "Porquinho-da-índia: cuidados básicos", "Como cuidar de porquinho-da-índia: feno à vontade, vitamina C todos os dias, alimentação, temperatura, vida…", "livro", "", "guia porquinho da india índia cobaia roedor vitamina c feno cuidados básicos"],
    ["guia/primeiro-aquario-passo-a-passo.html", "Primeiro aquário: o passo a passo", "Como montar o primeiro aquário: equipamentos, escolha dos peixes, ciclagem (ciclo do nitrogênio), quando…", "livro", "", "guia aquario aquário peixe peixes ciclagem filtro primeiro passo a o"],
    ["guia/qual-pet-pequeno-combina-com-voce.html", "Qual pet pequeno combina com você?", "Compare hamster, porquinho-da-índia, coelho e chinchila: horário de atividade, convivência, tempo de vida,…", "livro", "", "guia pet pequeno roedor hamster porquinho coelho chinchila escolher apartamento qual combina com voce você"],
    ["guia/racao-de-gato-x-racao-de-cachorro.html", "Ração de gato x ração de cachorro: um pode comer a do outro?", "Gato pode comer ração de cachorro? E cachorro pode comer ração de gato? Entenda as diferenças, os riscos e…", "livro", "", "guia racao de gato x cachorro ração um pode comer a do outro"],
    ["guia/tartaruga-tigre-dagua-cuidados.html", "Tartaruga tigre-d'água: como cuidar", "Como cuidar da tartaruga tigre-d'água: aquaterrário com área seca, sol direto ou lâmpada UVB, temperatura,…", "livro", "", "guia tartaruga tigre dagua d água cágado cagado reptil réptil aquaterrario cuidados como cuidar"],
    ["loja.html", "Achadinhos", "Ofertas da Shopee e do Mercado Livre para cães, gatos, aves, hamsters, peixes e répteis, e para a casa e a rotina de quem ama pets.", "sacola", "Novo",
      "achadinhos achadinho achados pet store petstore loja comprar compra produto produtos ração racao premium super premium petisco cama casinha arranhador brinquedo coleira peitoral guia areia shampoo escova antipulgas simparic bravecto bebedouro fonte comedouro gaiola aquário aquario terrário terrario aspirador robô robo tira pelos sofá sofa mop organizador caneca pantufa manta tutor bolsa caixa de transporte hamster calopsita shopee mercado livre oferta ofertas oferta do dia promoção promocao desconto descontos barato cupom cupons preço preco"],
    ["card-pet.html", "Card do meu pet", "Monte um card bonito do seu pet para Instagram e WhatsApp.", "perfil", "",
      "card cartão cartao foto do pet compartilhar instagram whatsapp story stories montar imagem"],
    ["adocao.html", "Adoção", "Cães, gatos e outros pets de ONGs e protetores verificados.", "coracao", "Novo",
      "adoção adocao adotar adote filhote filhotes cachorro cão cao gato gatinho resgate resgatado ong ongs protetor protetora abrigo lar doação doar ganhar pet"],
    ["ong.html", "Painel da ONG ou protetor", "Cadastre sua ONG, anuncie pets para adoção e veja os pedidos.", "coracao", "",
      "ong ongs protetor protetora anunciar adoção cadastrar ong painel pedidos de adoção abrigo resgate"],
    ["veterinarios.html", "Veterinários perto de você", "Clínicas, hospitais e veterinários 24 horas no mapa, e parceiros avaliados.", "vet", "",
      "cachorro cão gato veterinário veterinario vet clínica clinica hospital emergência emergencia urgência 24h 24 horas plantão madrugada doente passou mal vacina consulta perto de mim mapa"],
    ["banho-e-tosa.html", "Banho e tosa perto de você", "Banho, tosa higiênica, tosa da raça e leva e traz no mapa.", "tesoura", "",
      "banho e tosa banho tosa tosador tosadora higiênica higienica leva e traz pet shop perto de mim cachorro gato pelo cheiroso"],
    ["pet-shop.html", "Pet shops perto de você", "Ração, petiscos, acessórios e farmácia veterinária no mapa.", "sacola", "",
      "pet shop petshop loja ração racao casa de ração petisco acessório brinquedo coleira caminha areia farmácia veterinária remédio comprar perto de mim"],
    ["adestramento.html", "Adestradores perto de você", "Filhotes, comportamento e agility no mapa.", "medalha", "",
      "adestrador adestradora adestramento adestrar treinar treinamento obediência comportamento late muito puxa a guia morde agressivo filhote agility perto de mim"],
    ["eventos.html", "Agenda Pet", "Encontros, feiras de adoção e cãominhadas em todo o Brasil.", "agenda", "Novo",
      "evento eventos encontro encontros feira feiras passeio passeios cãominhada caominhada agenda programação fim de semana husky experience"],
    ["hospedagem.html", "Hospedagem pet perto de você", "Hotéis, creches e pet sitters no mapa.", "cama", "",
      "hospedagem hotel hotelzinho cachorro cão cao gato gatos pet creche daycare anfitrião pet sitter babá baba cuidador viagem viajar férias ferias feriado deixar o pet"],
    ["perdidos.html", "Pet desaparecido", "Alertas de pets perdidos e encontrados, com cartaz pronto.", "lupa", "Novo",
      "cachorro cão gato pet perdido perdida perdidos desaparecido encontrei encontrado achado na rua fugiu do portão desaparecida sumiu fugiu fuga fugir achado achei encontrei cartaz alerta procurar procura"],
    ["perfil-qr.html", "Perfil do pet com QR", "Plaquinha com QR Code: quem encontrar o seu pet avisa você na hora.", "qr", "Novo",
      "qr qrcode qr code tag de coleira gravar imprimir plaquinha plaqueta coleira identificação identificacao tag pingente contato perfil do pet"],
    ["doador-de-sangue.html", "Doador de sangue", "Cães e gatos doadores perto de você. Cadastre o seu pet para ajudar.", "gota", "Novo",
      "sangue doador doadora doadores doação doar transfusão transfusao cirurgia anemia tipo sanguíneo dea banco de sangue emergência herói"],
    ["pesquisa-huskies/", "Onde estão os Huskies do Brasil?", "Pesquisa nacional dos tutores de husky. Leva 2 minutos.", "mapa", "",
      "pesquisa questionário mapa husky huskies brasil tutores encontro husky experience"],
    ["novidades.html", "Novidades", "O que há de novo no Abanô.", "alto", "",
      "novidades novidade notícias noticias atualização lançamento lançamentos o que mudou"],
    ["sobre.html", "Nossa história", "Como o Abanô nasceu, numa casa com quatro huskies e dois gatos.", "coracao", "",
      "história historia sobre quem somos juninho família familia fundador abanô abano"],
    ["anuncie.html", "Divulgue no Abanô", "Seja parceiro em destaque ou divulgue o seu evento.", "alto", "",
      "parceiro parceria destaque anunciar anuncie divulgar divulgue propaganda publicidade negócio negocio empresa loja pet shop parceiro parceria marca evento"],
    ["cadastro.html?volta=%2Fcomunidade%2F", "Criar conta", "Grátis: libera a Comunidade e o perfil dos seus pets.", "perfil", "",
      "criar conta cadastro cadastrar cadastre inscrever registrar participar entrar na comunidade grátis gratis"],
    ["entrar.html", "Entrar", "Acesse a sua conta com e-mail ou Google.", "perfil", "",
      "entrar login logar acessar acesso conta senha google"],
    ["conta.html", "Minha conta e meus pets", "Seu perfil, o perfil dos seus pets e a sua senha.", "perfil", "",
      "minha conta perfil meus pets meu pet foto senha trocar senha configurações configuracoes dados editar"],
    ["adocao.html?v=pedidos", "Meus pedidos de adoção", "Acompanhe os pedidos de adoção que você fez.", "coracao", "",
      "meus pedidos pedido de adoção acompanhar adoção status"],
    ["privacidade.html", "Política de privacidade", "Como o Abanô cuida dos seus dados.", "escudo", "",
      "privacidade política lgpd dados cookies segurança termos"],
    ["seus-dados.html", "Seus dados (LGPD)", "Veja, baixe ou peça a exclusão dos seus dados.", "escudo", "",
      "meus dados seus dados lgpd excluir apagar deletar conta exclusão descadastrar cancelar e-mail email"],
    ["index.html", "Página inicial", "Tudo o que o seu pet precisa em um só lugar.", "casa", "",
      "início inicio home página inicial começo abanô abano abano pet site"]
  ];
  var SUGESTOES = [0, 1, 2, 3, 5];
  var VAZIAS = { de: 1, do: 1, da: 1, dos: 1, das: 1, o: 1, a: 1, os: 1, as: 1, e: 1, um: 1, uma: 1, para: 1, pra: 1, pro: 1, com: 1, no: 1, na: 1, em: 1, meu: 1, minha: 1, que: 1, como: 1, quero: 1, onde: 1, se: 1 };

  function norm(t) { return String(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function raiz(t) { return t.length > 4 ? t.replace(/(oes|aes|ais|eis|es|s)$/, "") : t; }
  var BASE = PAGINAS.map(function (p) {
    var titulo = norm(p[1]), palavras = norm(p[1] + " " + p[5]).split(/[^a-z0-9]+/).filter(Boolean).map(raiz);
    return { titulo: titulo, palavras: palavras, frase: norm(p[5]), desc: norm(p[2]) };
  });

  function pontuar(i, termos, consulta) {
    var b = BASE[i], total = 0, acertos = 0;
    for (var k = 0; k < termos.length; k++) {
      var t = termos[k], melhor = 0;
      if (b.titulo.indexOf(t) >= 0) melhor = 6;
      for (var j = 0; j < b.palavras.length && melhor < 4; j++) {
        var w = b.palavras[j];
        if (w === t) melhor = Math.max(melhor, 4);
        else if (t.length >= 3 && w.indexOf(t) === 0) melhor = Math.max(melhor, 3);
        else if (w.length >= 4 && t.indexOf(w) === 0) melhor = Math.max(melhor, 2);
      }
      if (!melhor && b.desc.indexOf(t) >= 0) melhor = 1;
      if (melhor) { total += melhor; acertos++; }
    }
    if (termos.length > 1 && b.frase.indexOf(consulta) >= 0) total += 4;   // frase inteira, ex.: "banho e tosa"
    return { n: total, acertos: acertos };
  }

  function buscar(q) {
    var consulta = norm(q).trim();
    var termos = consulta.split(/[^a-z0-9]+/).filter(function (t) { return t && !VAZIAS[t]; }).map(raiz);
    if (!termos.length) return null;
    var notas = PAGINAS.map(function (p, i) { var r = pontuar(i, termos, consulta); r.i = i; return r; });
    // Primeiro, as páginas que combinam com todas as palavras; se nenhuma, as que combinam com a maioria
    var todas = notas.filter(function (r) { return r.acertos === termos.length; });
    var achados = todas.length ? todas : notas.filter(function (r) { return r.acertos > 0 && r.acertos >= Math.ceil(termos.length / 2); });
    return achados.sort(function (a, b) { return b.acertos - a.acertos || b.n - a.n; })
      .slice(0, 7).map(function (r) { return r.i; });
  }

  function svg(nome, classe) {
    return '<svg' + (classe ? ' class="' + classe + '"' : "") + ' viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICO[nome] + "</svg>";
  }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  // Botão da lupa no topo, antes de "Entrar"/"Participar"
  var botao = document.createElement("button");
  botao.type = "button";
  botao.className = "topo-busca";
  botao.setAttribute("aria-label", "Buscar no Abanô");
  botao.setAttribute("aria-haspopup", "dialog");
  botao.innerHTML = svg("lupa") + '<span class="topo-busca-txt">Buscar</span>';
  var antes = topo.querySelector(".topo-sino") || topo.querySelector(".topo-entrar") || topo.querySelector(".topo-cta");
  topo.insertBefore(botao, antes);

  var dlg = document.createElement("dialog");
  dlg.className = "busca";
  dlg.setAttribute("aria-label", "Buscar no Abanô");
  dlg.innerHTML =
    '<div class="busca-caixa">' +
      '<form class="busca-campo" role="search">' + svg("lupa") +
        '<input type="search" id="busca-q" placeholder="O que você procura? Ex.: vacina, hotel, adoção" autocomplete="off" enterkeyhint="search" aria-label="O que você procura?" aria-controls="busca-lista">' +
        '<button type="button" class="busca-fechar" aria-label="Fechar a busca">Esc</button>' +
      "</form>" +
      '<p class="busca-status" id="busca-status" aria-live="polite"></p>' +
      '<ul class="busca-lista" id="busca-lista"></ul>' +
    "</div>";
  document.body.appendChild(dlg);
  var campo = dlg.querySelector("#busca-q"), lista = dlg.querySelector("#busca-lista"), status = dlg.querySelector("#busca-status");

  function mostrar(q) {
    var achados = buscar(q);
    var ids = achados || SUGESTOES;
    if (achados && !achados.length) {
      status.textContent = "Nada encontrado para “" + q.trim() + "”. Que tal perguntar na Comunidade?";
      ids = [0, 3, 1];
    } else {
      status.textContent = achados ? (achados.length === 1 ? "1 resultado" : achados.length + " resultados") : "Mais procurados";
    }
    lista.innerHTML = ids.map(function (i) {
      var p = PAGINAS[i];
      return '<li><a href="' + p[0] + '"><span class="busca-ico">' + svg(p[3]) + '</span><span class="busca-txt"><b>' + esc(p[1]) + "</b><small>" + esc(p[2]) + "</small></span>" +
        (p[4] ? '<span class="chip' + (p[4] === "Novo" ? " no-ar" : "") + '">' + p[4] + "</span>" : "") + "</a></li>";
    }).join("");
  }

  function abrir() {
    if (dlg.open) return;
    mostrar(campo.value);
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    campo.focus();
    campo.select();
  }
  function fechar() { if (dlg.open) { dlg.close ? dlg.close() : dlg.removeAttribute("open"); } }

  botao.addEventListener("click", abrir);
  dlg.querySelector(".busca-fechar").addEventListener("click", fechar);
  dlg.addEventListener("close", function () { botao.focus(); });
  dlg.addEventListener("click", function (e) { if (e.target === dlg) fechar(); });   // clique fora da caixa
  campo.addEventListener("input", function () { mostrar(campo.value); });
  dlg.querySelector("form").addEventListener("submit", function (e) {
    e.preventDefault();
    var primeiro = lista.querySelector("a");
    if (primeiro && campo.value.trim()) location.href = primeiro.href;
  });
  // Setas para cima e para baixo andam pelos resultados
  dlg.addEventListener("keydown", function (e) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    var links = Array.prototype.slice.call(lista.querySelectorAll("a"));
    if (!links.length) return;
    var i = links.indexOf(document.activeElement);
    e.preventDefault();
    if (e.key === "ArrowDown") (links[i + 1] || links[0]).focus();
    else if (i <= 0) campo.focus();
    else links[i - 1].focus();
  });
  // Atalhos: "/" ou Ctrl+K abrem a busca
  document.addEventListener("keydown", function (e) {
    var digitando = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !digitando)) { e.preventDefault(); abrir(); }
  });
})();

/* ---------- Número no ícone do app ----------
   Quem adicionou o Abanô na tela inicial (celular ou computador) vê no ícone
   quantos avisos e mensagens novas tem, como nos apps. */
window.abanoIcone = function (n) {
  try {
    if (!("setAppBadge" in navigator)) return;
    if (n > 0) navigator.setAppBadge(n).catch(function () {}); else navigator.clearAppBadge().catch(function () {});
  } catch (e) {}
};

/* ---------- Sininho de notificações (só para quem está logado) ----------
   Mostra quantos avisos novos a pessoa tem na Comunidade (curtidas, comentários,
   respostas e seguidores). A lista fica em comunidade/?v=notificacoes. */
(function () {
  var topo = document.querySelector(".topo-in");
  if (!topo || document.querySelector(".topo-sino")) return;
  var sessao = null;
  try { sessao = JSON.parse(localStorage.getItem("sb-igpwzidpiypzukmnskdb-auth-token") || "null"); } catch (e) {}
  if (!sessao || !sessao.access_token) return;
  var a = document.createElement("a");
  a.className = "topo-sino";
  a.href = "comunidade/?v=notificacoes";
  a.setAttribute("aria-label", "Notificações");
  a.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.6 2.4H4.4z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/></svg><b data-sino-num hidden></b>';
  if (/[?&]v=notificacoes/.test(location.search)) a.setAttribute("aria-current", "page");
  var antes = topo.querySelector(".topo-busca") || topo.querySelector(".topo-entrar") || topo.querySelector(".topo-cta");
  topo.insertBefore(a, antes ? antes.nextSibling : null);
  // Mensagens ao lado do sininho (no computador, a Comunidade já tem o próprio ícone no topo)
  var m = document.createElement("a");
  m.className = "topo-sino topo-msg";
  m.href = "comunidade/?v=mensagens";
  m.setAttribute("aria-label", "Mensagens");
  m.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 11.5a8.5 8.5 0 0 1-12.4 7.6L3.5 20.5l1.4-4.4A8.5 8.5 0 1 1 20.5 11.5z"/><path d="M8.2 11.8h.01M12 11.8h.01M15.8 11.8h.01" stroke-width="2.6"/></svg><b data-msg-site hidden></b>';
  if (/[?&]v=mensagens/.test(location.search)) m.setAttribute("aria-current", "page");
  topo.insertBefore(m, a.nextSibling);
  // Conta os avisos novos (chave pública do site, a mesma do lista.js)
  function contar() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem("sb-igpwzidpiypzukmnskdb-auth-token") || "null"); } catch (e) {}
    if (!s || !s.access_token || (s.expires_at && s.expires_at * 1000 < Date.now() + 30000)) return;
    var pedir = function (rpc) {
      return fetch("https://igpwzidpiypzukmnskdb.supabase.co/rest/v1/rpc/" + rpc, {
        method: "POST",
        headers: { "apikey": "sb_publishable_PRC9f8FexEHaH6ZGNCaGig_EVXz8JcY", "Authorization": "Bearer " + s.access_token, "Content-Type": "application/json" },
        body: "{}"
      }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    };
    Promise.all([pedir("notificacoes_nao_lidas"), pedir("mensagens_nao_lidas")]).then(function (res) {
      var n = res[0], msgs = res[1];
      if (typeof n !== "number") return;
      window.abanoIcone(n + (typeof msgs === "number" ? msgs : 0));
      document.querySelectorAll("[data-sino-num]").forEach(function (el) { el.textContent = n > 99 ? "99+" : String(n || ""); el.hidden = !n; });
      a.setAttribute("aria-label", n ? "Notificações: " + n + (n === 1 ? " nova" : " novas") : "Notificações");
      if (typeof msgs === "number") {
        var bm = m.querySelector("[data-msg-site]");
        bm.textContent = msgs > 99 ? "99+" : String(msgs || ""); bm.hidden = !msgs;
        m.setAttribute("aria-label", msgs ? "Mensagens: " + msgs + (msgs === 1 ? " nova" : " novas") : "Mensagens");
      }
    }).catch(function () {});
  }
  contar();
  document.addEventListener("visibilitychange", function () { if (!document.hidden) contar(); });
  setInterval(function () { if (!document.hidden) contar(); }, 120000);
})();

/* ---------- Marca do Abanô em imagens geradas (cards e plaquinha QR) ----------
   abanoMarca.desenhar(ctx, x, y, altura, { claro, alinhar: "centro" | "direita" })
   desenha a patinha e o nome "abanô" (com o ô laranja). Devolve a largura usada. */
window.abanoMarca = (function () {
  var pata = null;
  function carregarPata() {
    if (!pata) pata = new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = "/logo-pata.svg"; });
    return pata;
  }
  function desenhar(ctx, x, y, h, op) {
    op = op || {};
    return carregarPata().then(function (img) {
      ctx.save();
      ctx.font = "900 " + Math.round(h * 0.84) + "px Nunito, Arial, sans-serif";
      ctx.textBaseline = "middle"; ctx.textAlign = "left";
      var w1 = ctx.measureText("aban").width, w2 = ctx.measureText("ô").width, gap = h * 0.2, total = h + gap + w1 + w2;
      var x0 = op.alinhar === "centro" ? x - total / 2 : op.alinhar === "direita" ? x - total : x;
      if (op.claro) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x0 + h / 2, y + h / 2, h / 2, 0, Math.PI * 2); ctx.fill(); }
      if (img) { var m = op.claro ? h * 0.14 : 0; ctx.drawImage(img, x0 + m, y + m, h - 2 * m, h - 2 * m); }
      var ty = y + h * 0.5;
      ctx.fillStyle = op.claro ? "#fff" : "#D10F5E"; ctx.fillText("aban", x0 + h + gap, ty);
      ctx.fillStyle = op.claro ? "#FFD7A8" : "#FF8A1E"; ctx.fillText("ô", x0 + h + gap + w1, ty);
      ctx.restore();
      return total;
    });
  }
  return { desenhar: desenhar };
})();

/* ---------- Aviso antes de ir para uma loja (links de afiliado) ----------
   Todo link com rel="sponsored" abre primeiro esta janela: a pessoa só vai para a loja
   depois de marcar que leu e está ciente de que a Abanô não vende o produto. */
(function () {
  var janela = null, marca, ir, nomeLoja;
  function plataforma(url) {
    var h = "";
    try { h = new URL(url, location.href).hostname; } catch (e) {}
    if (/shopee|shp\.ee/.test(h)) return "Shopee";
    if (/mercadoli[vb]re|mlb|meli/.test(h)) return "Mercado Livre";
    if (/amazon|amzn/.test(h)) return "Amazon";
    return "";
  }
  function criar() {
    janela = document.createElement("dialog");
    janela.className = "ciente";
    janela.setAttribute("aria-labelledby", "ciente-titulo");
    janela.innerHTML =
      '<form method="dialog" class="ciente-caixa">' +
        '<h2 id="ciente-titulo">Antes de ir para a loja</h2>' +
        '<ul class="ciente-lista">' +
          '<li><strong>Este produto não é vendido pela Abanô.</strong> Ele é vendido por <span data-loja></span>.</li>' +
          "<li>A compra, o pagamento, a entrega, a troca e a garantia são feitos direto com a loja. <strong>A Abanô não tem nenhuma responsabilidade sobre qualquer problema ocorrido durante ou depois da compra.</strong></li>" +
          "<li>A Abanô ganha apenas uma comissão de afiliado pela venda, de acordo com a legislação, sem custo extra para você.</li>" +
          "<li>Preço, frete e estoque podem mudar: confira tudo no anúncio antes de pagar.</li>" +
        "</ul>" +
        '<label class="ciente-marca"><input type="checkbox" id="ciente-ok"> <span>Li e estou ciente de que o produto é vendido por uma loja parceira, e não pela Abanô.</span></label>' +
        '<div class="ciente-botoes">' +
          '<a class="btn" id="ciente-ir" target="_blank" rel="sponsored nofollow noopener" aria-disabled="true" data-ciente>Ir para a loja</a>' +
          '<button class="btn btn-sec" value="voltar">Voltar</button>' +
        "</div>" +
      "</form>";
    document.body.appendChild(janela);
    marca = janela.querySelector("#ciente-ok");
    ir = janela.querySelector("#ciente-ir");
    nomeLoja = janela.querySelector("[data-loja]");
    marca.addEventListener("change", function () { ir.setAttribute("aria-disabled", marca.checked ? "false" : "true"); });
    ir.addEventListener("click", function (e) {
      if (!marca.checked) { e.preventDefault(); marca.focus(); janela.classList.add("ciente-falta"); return; }
      setTimeout(function () { janela.close(); }, 0);   // deixa o link abrir e fecha a janela
    });
    janela.addEventListener("click", function (e) { if (e.target === janela) janela.close(); });  // clique fora fecha
  }
  function abrir(url) {
    if (!janela) criar();
    var p = plataforma(url);
    var o = p === "Mercado Livre";   // "o" Mercado Livre, "a" Shopee e "a" Amazon
    nomeLoja.textContent = p ? "uma loja que vende " + (o ? "pelo " : "pela ") + p : "uma loja parceira";
    ir.textContent = p ? "Ir para " + (o ? "o " : "a ") + p : "Ir para a loja";
    ir.href = url;
    marca.checked = false;
    ir.setAttribute("aria-disabled", "true");
    janela.classList.remove("ciente-falta");
    if (typeof janela.showModal === "function") janela.showModal(); else janela.setAttribute("open", "");
    marca.focus();
  }
  function pegar(e) {
    if (e.type === "auxclick" && e.button !== 1) return;
    var a = e.target.closest && e.target.closest('a[rel~="sponsored"]');
    if (!a || a.hasAttribute("data-ciente") || !a.href) return;
    e.preventDefault();
    abrir(a.href);
  }
  document.addEventListener("click", pegar, true);
  document.addEventListener("auxclick", pegar, true);
})();

/* ---------- Pixel da Meta (anúncios), só com consentimento ----------
   O pixel mede visitas e cliques em ofertas vindos dos anúncios. Ele só é
   carregado depois que a pessoa aceita no aviso de cookies (LGPD).
   Outras páginas registram eventos com window.abanoMeta("track", "ViewContent"). */
(function () {
  var PIXEL = "1681492520191471";
  var CHAVE = "abano-cookies";            // "sim" | "nao"
  var producao = /(^|\.)abano\.com\.br$/.test(location.hostname);
  var fila = [];

  function escolha() { try { return localStorage.getItem(CHAVE); } catch (e) { return null; } }
  function guardar(v) { try { localStorage.setItem(CHAVE, v); } catch (e) {} }

  window.abanoMeta = function () {
    if (window.fbq) window.fbq.apply(window, arguments); else fila.push(arguments);
  };

  function ligarPixel() {
    if (!producao || window.fbq) return;
    // Aparelho da equipe (marcado nos Achadinhos): o pixel não mede as visitas da própria equipe
    try { if (localStorage.getItem("abano-equipe") === "1") return; } catch (e) {}
    var n = window.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!window._fbq) window._fbq = n;
    n.push = n; n.loaded = true; n.version = "2.0"; n.queue = [];
    var s = document.createElement("script");
    s.async = true; s.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(s);
    window.fbq("init", PIXEL);
    window.fbq("track", "PageView");
    fila.splice(0).forEach(function (a) { window.fbq.apply(window, a); });
  }

  function aviso() {
    if (document.getElementById("aviso-cookies")) return;
    var st = document.createElement("style");
    st.textContent =
      "#aviso-cookies{position:fixed;left:16px;right:16px;bottom:16px;z-index:2147483000;max-width:560px;margin:0 auto;" +
      "background:var(--superficie,#fff);color:var(--tinta,#2B1622);border:1px solid var(--linha,rgba(120,30,70,.13));" +
      "border-radius:18px;box-shadow:0 12px 40px rgba(80,10,40,.18);padding:16px 18px;font:15px/1.45 inherit;display:grid;gap:12px}" +
      "#aviso-cookies p{margin:0}#aviso-cookies a{color:var(--marca,#D10F5E);font-weight:600}" +
      "#aviso-cookies .ac-botoes{display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end}" +
      "#aviso-cookies button{font:inherit;font-weight:700;border-radius:999px;padding:9px 18px;cursor:pointer;border:1.5px solid var(--marca,#D10F5E)}" +
      "#aviso-cookies .ac-sim{background:var(--marca,#D10F5E);color:var(--sobre-marca,#fff)}" +
      "#aviso-cookies .ac-nao{background:transparent;color:var(--marca,#D10F5E)}";
    // Se houver a barra de abas fixa no rodapé (celular), o aviso fica acima dela
    var abas = document.querySelector(".abas");
    var alturaAbas = abas && getComputedStyle(abas).position === "fixed" ? abas.getBoundingClientRect().height : 0;
    document.head.appendChild(st);
    var box = document.createElement("div");
    box.id = "aviso-cookies";
    box.setAttribute("role", "region");
    box.setAttribute("aria-label", "Aviso de cookies");
    box.innerHTML =
      '<p>🐾 Usamos cookies para melhorar a sua experiência no Abanô. <a href="privacidade.html#cookies">Saiba mais</a></p>' +
      '<div class="ac-botoes"><button type="button" class="ac-nao">Recusar</button><button type="button" class="ac-sim">Aceitar</button></div>';
    box.querySelector(".ac-sim").addEventListener("click", function () { guardar("sim"); box.remove(); ligarPixel(); });
    box.querySelector(".ac-nao").addEventListener("click", function () { guardar("nao"); box.remove(); });
    if (alturaAbas) box.style.bottom = (alturaAbas + 12) + "px";
    document.body.appendChild(box);
  }

  function iniciar() {
    var e = escolha();
    if (e === "sim") ligarPixel();
    else if (e !== "nao") aviso();
    // Botão "Preferências de cookies" (na Política de privacidade): mostra o aviso de novo
    document.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest("[data-preferencias-cookies]");
      if (!b) return;
      ev.preventDefault();
      try { localStorage.removeItem(CHAVE); } catch (er) {}
      aviso();
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
