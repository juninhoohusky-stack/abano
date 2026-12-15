/* Abanô — Documentos do pet: carteirinha de identidade e certidão de nascimento.
   O tutor escolhe um pet da conta, completa alguns dados (nascimento, pelagem, pais)
   e baixa, compartilha ou imprime. São documentos simbólicos, sem valor legal.
   Os dados extras ficam guardados só neste aparelho (localStorage).
   Depende de supabase-js, lista.js e conta.js. */
(() => {
  "use strict";
  const app = document.getElementById("doc-centro");
  const C = window.abanoConta;
  if (!app || !C) return;
  const sb = C.sb;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PASTA = SUPABASE_URL + "/storage/v1/object/public/fotos/";
  const fotoOk = (u) => String(u || "").indexOf(PASTA) === 0;
  const COR = { creme: "#FFF8F1", papel: "#FFFDF9", vinho: "#4A1028", magenta: "#C8135F", rosa: "#F06A9A", laranja: "#FF8A1E", suave: "#8A6B78", linha: "#EBD9DF" };
  const DOCS = {
    rg: { nome: "Carteirinha", w: 1600, h: 1000 },
    vacinas: { nome: "Verso: vacinas", w: 1600, h: 1000 },
    certidao: { nome: "Certidão de nascimento", w: 1240, h: 1754 }
  };
  const ESPECIE = { cachorro: "Cachorro", gato: "Gato", ave: "Ave", pequeno_mamifero: "Pequeno mamífero", reptil: "Réptil", peixe: "Peixe", outro: "Pet" };
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  let eu = null, pets = [], pet = null, doc = "rg", fotoCache = {}, rotina = { lembretes: [], registros: [] };
  const TIPO_VAC = { vacina: "Vacina", vermifugo: "Vermífugo", antipulgas: "Antipulgas" };

  // Nome bonito: tira ponto no fim e, se veio TODO EM MAIÚSCULAS, deixa só as iniciais maiúsculas
  const nomeBonito = (n) => {
    let s = String(n || "").replace(/\s+/g, " ").trim().replace(/[.,;:!]+$/, "");
    if (s.length > 3 && s === s.toUpperCase() && s !== s.toLowerCase())
      s = s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/ (De|Da|Do|Das|Dos|E) /g, (m) => m.toLowerCase());
    return s;
  };
  let tt;
  function toast(m) { const t = $("toast-doc"); t.textContent = m; t.classList.add("ver"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("ver"), 3400); }

  // Dados extras guardados só neste aparelho
  const chaveExtra = (id) => "abano-doc-" + id;
  function lerExtra(p) {
    let x = {};
    try { x = JSON.parse(localStorage.getItem(chaveExtra(p.id)) || "{}"); } catch (e) {}
    return Object.assign({ nome: p.nome, raca: p.raca || "", sexo: p.sexo || "", nascimento: "", natural: "", cor: "", pelagem: "", mae: "", pai: "", tutor: (eu && eu.nome) || "", cidade: eu ? [eu.cidade, eu.estado].filter(Boolean).join(" / ") : "" }, x);
  }
  function guardarExtra(p, x) { try { localStorage.setItem(chaveExtra(p.id), JSON.stringify(x)); } catch (e) {} }
  const registro = (p) => "ABN-" + String(p.id).replace(/-/g, "").slice(0, 8).toUpperCase();
  function dataLonga(iso) { const [a, m, d] = iso.split("-").map(Number); return d + " de " + MESES[m - 1] + " de " + a; }
  function dataCurta(iso) { const [a, m, d] = iso.split("-"); return d + "/" + m + "/" + a; }
  function hojeCurta() { const d = new Date(); return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear(); }
  const sexoTxt = (s) => s === "macho" ? "Macho" : s === "femea" ? "Fêmea" : "";

  // ---------- Desenho ----------
  function carregarImg(src) {
    return new Promise((ok, falha) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = falha; i.src = src; });
  }
  async function fotoDe(p) {
    if (!fotoOk(p.foto_url)) return null;
    if (!fotoCache[p.foto_url]) fotoCache[p.foto_url] = carregarImg(p.foto_url).catch(() => null);
    return fotoCache[p.foto_url];
  }
  function retRed(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function cobrir(ctx, img, x, y, w, h) {
    const k = Math.max(w / img.width, h / img.height), iw = img.width * k, ih = img.height * k;
    const sobra = ih - h;
    ctx.drawImage(img, x + (w - iw) / 2, y - (img.height > img.width * 1.05 ? sobra * 0.28 : sobra / 2), iw, ih);
  }
  function semFoto(ctx, x, y, w, h, nome) {
    const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, COR.magenta); g.addColorStop(1, COR.laranja);
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "900 " + Math.round(h * 0.42) + "px Nunito";
    ctx.fillText(String(nome).charAt(0).toUpperCase(), x + w / 2, y + h / 2);
  }
  function pata(ctx, cx, cy, r, cor) {
    ctx.save(); ctx.fillStyle = cor;
    ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.35, r * 0.62, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    [[-0.62, -0.25], [-0.22, -0.62], [0.22, -0.62], [0.62, -0.25]].forEach(([dx, dy]) => { ctx.beginPath(); ctx.ellipse(cx + dx * r, cy + dy * r, r * 0.2, r * 0.26, dx * 0.5, 0, Math.PI * 2); ctx.fill(); });
    ctx.restore();
  }
  function caber(ctx, texto, peso, max, larg, familia) {
    let t = max;
    do { ctx.font = peso + " " + t + "px " + (familia || "Nunito"); t -= 2; } while (ctx.measureText(texto).width > larg && t > 18);
    return t + 2;
  }
  function quebrar(ctx, texto, larg) {
    const linhas = []; let atual = "";
    texto.split(" ").forEach((p) => { const t = atual ? atual + " " + p : p; if (ctx.measureText(t).width > larg && atual) { linhas.push(atual); atual = p; } else atual = t; });
    if (atual) linhas.push(atual);
    return linhas;
  }
  function marcaAbano(ctx, x, y, tam, cor, alinhar) {
    ctx.textAlign = alinhar || "left"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = cor;
    ctx.font = "900 " + tam + "px Nunito";
    ctx.fillText("abanô", x, y);
  }
  async function fontes() {
    if (!document.fonts) return;
    try { await Promise.all([document.fonts.load('700 100px "Dancing Script"'), document.fonts.load('600 100px Fredoka'), document.fonts.load("900 40px Nunito"), document.fonts.load("700 30px Nunito")]); } catch (e) {}
  }

  async function desenharRG(p, x) {
    const { w: W, h: H } = DOCS.rg;
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const ctx = c.getContext("2d");
    // Cartão
    ctx.fillStyle = COR.creme; ctx.fillRect(0, 0, W, H);
    ctx.save(); retRed(ctx, 0, 0, W, H, 56); ctx.clip();
    ctx.fillStyle = COR.papel; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 9; i++) pata(ctx, 1000 + (i % 3) * 210, 330 + Math.floor(i / 3) * 210, 70, "rgba(200,19,95,0.035)");
    const g = ctx.createLinearGradient(0, 0, W, 0); g.addColorStop(0, COR.magenta); g.addColorStop(1, COR.laranja);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 170);
    ctx.fillRect(0, H - 70, W, 70);
    ctx.restore();
    // Topo
    marcaAbano(ctx, 70, 112, 74, "#fff");
    ctx.textAlign = "right"; ctx.fillStyle = "#fff";
    ctx.font = "900 50px Nunito"; ctx.fillText("Carteira de Identidade Pet", W - 70, 96);
    ctx.font = "700 28px Nunito"; ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.fillText("Registro " + registro(p), W - 70, 138);
    // Foto
    const fx = 70, fy = 230, fw = 430, fh = 540;
    ctx.save(); retRed(ctx, fx, fy, fw, fh, 36); ctx.clip();
    const img = await fotoDe(p);
    if (img) cobrir(ctx, img, fx, fy, fw, fh); else semFoto(ctx, fx, fy, fw, fh, x.nome);
    ctx.restore();
    ctx.lineWidth = 8; ctx.strokeStyle = "#fff"; retRed(ctx, fx, fy, fw, fh, 36); ctx.stroke();
    // Campos
    const col1 = 580, col2 = 1100, larg1 = 480, larg2 = 430;
    function campo(rot, val, cx, cy, larg, grande) {
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      ctx.fillStyle = COR.suave; ctx.font = "700 26px Nunito"; ctx.fillText(rot, cx, cy);
      ctx.fillStyle = COR.vinho;
      const t = caber(ctx, val || "—", "900", grande ? 76 : 40, larg);
      ctx.font = "900 " + t + "px Nunito"; ctx.fillText(val || "—", cx, cy + (grande ? 78 : 48));
    }
    campo("Nome", nomeBonito(x.nome), col1, 270, 950, true);
    campo("Espécie", ESPECIE[p.especie] || "Pet", col1, 420, larg1);
    campo("Raça", x.raca || "Sem raça definida", col2, 420, larg2);
    campo("Sexo", sexoTxt(x.sexo), col1, 530, larg1);
    campo("Nascimento", x.nascimento ? dataCurta(x.nascimento) : (p.idade || ""), col2, 530, larg2);
    campo("Cor", x.cor || x.pelagem, col1, 640, larg1);
    campo("Cidade", x.cidade, col2, 640, larg2);
    campo("Tutor(a) responsável", x.tutor, col1, 750, 950);
    // Linha de assinatura com a pata
    ctx.strokeStyle = COR.linha; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(fx, 860); ctx.lineTo(fx + fw, 860); ctx.stroke();
    pata(ctx, fx + fw / 2, 828, 30, "rgba(74,16,40,0.55)");
    ctx.textAlign = "center"; ctx.fillStyle = COR.suave; ctx.font = "700 22px Nunito"; ctx.fillText("Assinatura do pet", fx + fw / 2, 898);
    ctx.textAlign = "right"; ctx.fillStyle = COR.suave; ctx.font = "700 24px Nunito"; ctx.fillText("Emitida em " + hojeCurta(), W - 70, 898);
    // Rodapé
    ctx.textAlign = "center"; ctx.fillStyle = "#fff"; ctx.font = "800 26px Nunito";
    ctx.fillText("Documento simbólico do Abanô, sem valor legal · abano.com.br", W / 2, H - 25);
    return c;
  }

  async function desenharCertidao(p, x) {
    const { w: W, h: H } = DOCS.certidao;
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const ctx = c.getContext("2d");
    ctx.fillStyle = COR.papel; ctx.fillRect(0, 0, W, H);
    // Moldura dupla
    ctx.strokeStyle = COR.magenta; ctx.lineWidth = 10; retRed(ctx, 50, 50, W - 100, H - 100, 30); ctx.stroke();
    ctx.strokeStyle = COR.laranja; ctx.lineWidth = 3; retRed(ctx, 78, 78, W - 156, H - 156, 20); ctx.stroke();
    [[130, 130], [W - 130, 130], [130, H - 130], [W - 130, H - 130]].forEach(([px, py]) => pata(ctx, px, py, 34, "rgba(200,19,95,0.28)"));
    // Título
    marcaAbano(ctx, W / 2, 200, 52, COR.magenta, "center");
    ctx.textAlign = "center"; ctx.fillStyle = COR.vinho;
    ctx.font = '600 96px Fredoka, Nunito, sans-serif'; ctx.fillText("Certidão de Nascimento", W / 2, 340);
    ctx.font = "800 34px Nunito"; ctx.fillStyle = COR.suave; ctx.fillText("Registro " + registro(p), W / 2, 405);
    // Foto redonda
    const cx = W / 2, cy = 680, r = 220;
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    const img = await fotoDe(p);
    if (img) cobrir(ctx, img, cx - r, cy - r, r * 2, r * 2); else semFoto(ctx, cx - r, cy - r, r * 2, r * 2, x.nome);
    ctx.restore();
    const gr = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r); gr.addColorStop(0, COR.magenta); gr.addColorStop(1, COR.laranja);
    ctx.lineWidth = 14; ctx.strokeStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, r + 7, 0, Math.PI * 2); ctx.stroke();
    // Nome
    ctx.fillStyle = COR.magenta; ctx.textAlign = "center";
    const nome = nomeBonito(x.nome);
    const tn = caber(ctx, nome, "600", 110, W - 260, "Fredoka, Nunito");
    ctx.font = "600 " + tn + "px Fredoka, Nunito"; ctx.fillText(nome, W / 2, 1035);
    // Texto
    const fem = x.sexo === "femea";
    const partes = [];
    const nasc = x.nascimento ? "Nasceu em " + dataLonga(x.nascimento) : (p.idade ? "Tem " + p.idade : "");
    partes.push(nasc ? nasc + (x.natural ? ", em " + x.natural : "") + (x.cidade ? ", e mora em " + x.cidade + "." : ".") : (x.natural ? "Natural de " + x.natural + "." : (x.cidade ? "Mora em " + x.cidade + "." : "")));
    const esp = (ESPECIE[p.especie] || "Pet").toLowerCase();
    partes.push((fem ? "É uma " : "É um ") + (p.especie === "outro" ? "pet" : esp) + (x.raca ? " da raça " + x.raca : " sem raça definida") + (x.sexo ? ", " + (fem ? "fêmea" : "macho") : "") + (x.cor ? ", de cor " + x.cor : "") + (x.pelagem ? ", pelagem " + x.pelagem : "") + ".");
    if (x.mae || x.pai) partes.push((fem ? "Filha de " : "Filho de ") + [x.mae, x.pai].filter(Boolean).join(" e ") + ".");
    if (x.tutor) partes.push((fem ? "Filha" : "Filho") + " de coração de " + x.tutor + ".");
    ctx.fillStyle = COR.vinho; ctx.font = "600 40px Nunito";
    const linhas = quebrar(ctx, partes.filter(Boolean).join(" "), W - 300);
    linhas.slice(0, 7).forEach((l, i) => ctx.fillText(l, W / 2, 1125 + i * 58));
    // Assinaturas
    const ya = 1530;
    ctx.strokeStyle = COR.linha; ctx.lineWidth = 3;
    [[W * 0.29], [W * 0.71]].forEach(([sx]) => { ctx.beginPath(); ctx.moveTo(sx - 220, ya); ctx.lineTo(sx + 220, ya); ctx.stroke(); });
    ctx.fillStyle = COR.vinho; ctx.font = '700 56px "Dancing Script"';
    const ts = caber(ctx, x.tutor || " ", "700", 56, 420, '"Dancing Script"');
    ctx.font = '700 ' + ts + 'px "Dancing Script"'; ctx.fillText(x.tutor || "", W * 0.29, ya - 16);
    pata(ctx, W * 0.71, ya - 40, 34, "rgba(74,16,40,0.6)");
    ctx.fillStyle = COR.suave; ctx.font = "700 26px Nunito";
    ctx.fillText("Tutor(a) responsável", W * 0.29, ya + 40);
    ctx.fillText("Assinatura do pet", W * 0.71, ya + 40);
    ctx.font = "700 24px Nunito";
    ctx.fillText("Emitida em " + hojeCurta() + " em abano.com.br", W / 2, H - 160);
    ctx.fillText("Documento simbólico e afetivo, sem valor legal", W / 2, H - 124);
    return c;
  }

  // Verso da carteirinha: vacinas, vermífugos e antipulgas anotados na Rotina do pet
  const somarDias = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  function linhasVacina(p) {
    const doPet = (l) => l.pet ? l.pet === p.id : !((l.preferencias || {}).pets || []).length || l.preferencias.pets.indexOf(p.id) >= 0;
    const meus = rotina.lembretes.filter((l) => TIPO_VAC[l.tipo] && doPet(l));
    const linhas = [];
    meus.forEach((l) => {
      const feitos = rotina.registros.filter((r) => r.lembrete === l.id).map((r) => String(r.feito_em).slice(0, 10)).sort().reverse();
      const nome = l.titulo + (l.produto && l.produto.toLowerCase() !== String(l.titulo).toLowerCase() ? " (" + l.produto + ")" : "");
      feitos.forEach((f, i) => linhas.push({ data: f, nome, tipo: TIPO_VAC[l.tipo], proxima: i === 0 && l.ativo ? l.proxima : l.repetir_dias ? somarDias(f, l.repetir_dias) : "" }));
      if (!feitos.length && l.ativo) linhas.push({ data: "", nome, tipo: TIPO_VAC[l.tipo], proxima: l.proxima });
    });
    return linhas.sort((a, b) => (b.data || "9").localeCompare(a.data || "9"));
  }
  async function desenharVacinas(p, x) {
    const { w: W, h: H } = DOCS.vacinas;
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const ctx = c.getContext("2d");
    ctx.fillStyle = COR.creme; ctx.fillRect(0, 0, W, H);
    ctx.save(); retRed(ctx, 0, 0, W, H, 56); ctx.clip();
    ctx.fillStyle = COR.papel; ctx.fillRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, W, 0); g.addColorStop(0, COR.magenta); g.addColorStop(1, COR.laranja);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 170); ctx.fillRect(0, H - 70, W, 70);
    ctx.restore();
    // Topo
    marcaAbano(ctx, 70, 112, 74, "#fff");
    ctx.textAlign = "right"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = "#fff";
    ctx.font = "900 50px Nunito"; ctx.fillText("Carteira de Vacinação", W - 70, 96);
    ctx.font = "700 28px Nunito"; ctx.fillStyle = "rgba(255,255,255,0.9)";
    const sub = x.nome + " · Registro " + registro(p);
    ctx.font = "700 " + caber(ctx, sub, "700", 28, 800) + "px Nunito";
    ctx.fillText(sub, W - 70, 138);
    // Tabela
    const COLS = [{ t: "Data", x: 70 }, { t: "Vacina ou remédio", x: 330 }, { t: "Tipo", x: 1010 }, { t: "Próxima dose", x: 1260 }];
    const topo = 225, alt = 66, n = 9, fim = topo + 56 + alt * n;
    ctx.fillStyle = "rgba(200,19,95,0.07)"; retRed(ctx, 50, topo, W - 100, 56, 16); ctx.fill();
    ctx.textAlign = "left"; ctx.fillStyle = COR.magenta; ctx.font = "900 26px Nunito";
    COLS.forEach((k) => ctx.fillText(k.t, k.x, topo + 38));
    const linhas = linhasVacina(p);
    for (let i = 0; i < n; i++) {
      const y = topo + 56 + alt * (i + 1);
      ctx.strokeStyle = COR.linha; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(60, y); ctx.lineTo(W - 60, y); ctx.stroke();
      const l = linhas[i]; if (!l) continue;
      const base = y - 22;
      ctx.fillStyle = COR.vinho; ctx.font = "800 30px Nunito";
      ctx.fillText(l.data ? dataCurta(l.data) : "A fazer", COLS[0].x, base);
      ctx.font = "900 " + caber(ctx, l.nome, "900", 30, 640) + "px Nunito"; ctx.fillText(l.nome, COLS[1].x, base);
      ctx.fillStyle = COR.suave; ctx.font = "700 28px Nunito"; ctx.fillText(l.tipo, COLS[2].x, base);
      ctx.fillStyle = l.proxima ? COR.magenta : COR.suave; ctx.font = "900 30px Nunito";
      ctx.fillText(l.proxima ? dataCurta(l.proxima) : "—", COLS[3].x, base);
    }
    // Colunas verticais leves, para quem anota à mão
    ctx.strokeStyle = COR.linha; ctx.lineWidth = 2;
    COLS.slice(1).forEach((k) => { ctx.beginPath(); ctx.moveTo(k.x - 24, topo + 56); ctx.lineTo(k.x - 24, fim); ctx.stroke(); });
    ctx.textAlign = "left"; ctx.fillStyle = COR.suave; ctx.font = "700 22px Nunito";
    ctx.fillText(linhas.length ? "Anotado pelo tutor na Rotina do pet do Abanô." : "Anote aqui as vacinas e os remédios, ou use a Rotina do pet no Abanô.", 70, fim + 40);
    if (linhas.length > n) { ctx.textAlign = "right"; ctx.fillText("+ " + (linhas.length - n) + " registros mais antigos no Abanô", W - 70, fim + 40); }
    ctx.textAlign = "center"; ctx.fillStyle = "#fff"; ctx.font = "800 26px Nunito";
    ctx.fillText("Não substitui a carteira de vacinação do veterinário · abano.com.br", W / 2, H - 25);
    return c;
  }

  const desenhar = (p, x, d) => d === "certidao" ? desenharCertidao(p, x) : d === "vacinas" ? desenharVacinas(p, x) : desenharRG(p, x);
  const nomeArquivo = (p, d) => "abano-" + (d === "certidao" ? "certidao" : d === "vacinas" ? "vacinas" : "carteirinha") + "-" + String(p.nome).toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + ".png";
  const paraArquivo = (canvas, nome) => new Promise((ok, falha) => canvas.toBlob((b) => b ? ok(new File([b], nome, { type: "image/png" })) : falha(new Error("Não deu para gerar a imagem.")), "image/png"));

  // ---------- Telas ----------
  function telaEscolha() {
    const fotoMini = (p) => fotoOk(p.foto_url) ? `<img src="${esc(p.foto_url)}" alt="" loading="lazy">` : `<span class="card-sem-foto">${esc(String(p.nome).charAt(0).toUpperCase())}</span>`;
    app.innerHTML = `<section class="card-escolha" aria-labelledby="doc-t">
      <h1 id="doc-t">Documentos do pet</h1>
      <p class="card-sub">A carteirinha de identidade com o verso de vacinas e a certidão de nascimento do seu pet, com foto. Para baixar, imprimir e mostrar para todo mundo.</p>
      <div class="card-grade">${pets.map((p) => `
        <button type="button" class="card-pet doc-pet" data-pet="${esc(p.id)}">
          <span class="card-pet-foto">${fotoMini(p)}</span>
          <b>${esc(p.nome)}</b>
          ${fotoOk(p.foto_url) ? "" : "<small>Sem foto ainda</small>"}
        </button>`).join("")}
      </div>
    </section>`;
    app.querySelectorAll("[data-pet]").forEach((b) => b.addEventListener("click", () => { pet = pets.find((p) => p.id === b.dataset.pet); telaDoc(); window.scrollTo(0, 0); }));
  }

  function telaDoc() {
    const x = lerExtra(pet);
    history.replaceState(null, "", "documentos-pet.html?pet=" + encodeURIComponent(pet.id) + "&doc=" + doc);
    app.innerHTML = `<section class="doc-tela" aria-labelledby="doc-pt">
      ${pets.length > 1 ? '<button type="button" class="card-voltar" id="doc-voltar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg><span>Escolher outro pet</span></button>' : ""}
      <h1 id="doc-pt">Documentos de ${esc(pet.nome)}</h1>
      <div class="card-formatos" role="group" aria-label="Qual documento">
        ${Object.keys(DOCS).map((k) => `<button type="button" data-doc="${k}" aria-pressed="${k === doc}">${DOCS[k].nome}</button>`).join("")}
      </div>
      <div class="doc-grade">
        <form class="fc doc-form" id="doc-form" novalidate>
          <h2>Dados do documento</h2>
          <p class="ajuda">Ficam guardados só neste aparelho. Nada aparece no seu perfil. Na certidão, os campos sem “(opcional)” são obrigatórios: ela vale como registro de que o pet é seu desde a data em que foi emitida.</p>
          <label class="rot" for="d-nome">Nome do pet</label>
          <input id="d-nome" name="nome" type="text" maxlength="40" value="${esc(x.nome)}">
          <div class="duas">
            <div><label class="rot" for="d-nasc">Data de nascimento</label><input id="d-nasc" name="nascimento" type="date" value="${esc(x.nascimento)}"></div>
            <div><label class="rot" for="d-sexo">Sexo</label><select id="d-sexo" name="sexo"><option value="">Não informar</option><option value="macho"${x.sexo === "macho" ? " selected" : ""}>Macho</option><option value="femea"${x.sexo === "femea" ? " selected" : ""}>Fêmea</option></select></div>
            <div><label class="rot" for="d-raca">Raça</label><input id="d-raca" name="raca" type="text" maxlength="40" value="${esc(x.raca)}" placeholder="Ex.: Husky ou Sem raça definida"></div>
            <div><label class="rot" for="d-cor">Cor</label><input id="d-cor" name="cor" type="text" maxlength="40" value="${esc(x.cor)}" placeholder="Ex.: cinza e branca"></div>
            <div><label class="rot" for="d-natural">Natural de</label><input id="d-natural" name="natural" type="text" maxlength="50" value="${esc(x.natural)}" placeholder="Cidade onde nasceu, ex.: Niterói / RJ"></div>
            <div><label class="rot" for="d-pelagem">Pelagem <span class="opcional">(opcional)</span></label><input id="d-pelagem" name="pelagem" type="text" maxlength="40" value="${esc(x.pelagem)}" placeholder="Ex.: curta, longa, dupla"></div>
            <div><label class="rot" for="d-mae">Mãe <span class="opcional">(opcional)</span></label><input id="d-mae" name="mae" type="text" maxlength="30" value="${esc(x.mae)}"></div>
            <div><label class="rot" for="d-pai">Pai <span class="opcional">(opcional)</span></label><input id="d-pai" name="pai" type="text" maxlength="30" value="${esc(x.pai)}"></div>
          </div>
          <label class="rot" for="d-tutor">Tutor(a) responsável, com sobrenome</label>
          <input id="d-tutor" name="tutor" type="text" maxlength="50" value="${esc(x.tutor)}">
          <label class="rot" for="d-cidade">Cidade onde mora <span class="opcional">(opcional)</span></label>
          <input id="d-cidade" name="cidade" type="text" maxlength="50" value="${esc(x.cidade)}" placeholder="Ex.: Niterói / RJ">
          <p class="aviso-conta doc-dica-vac" id="doc-dica-vac"${doc === "vacinas" ? "" : " hidden"}>As vacinas, vermífugos e antipulgas vêm da Rotina do pet: cada vez que você marca “Feito”, entra uma linha aqui. <a href="conta.html#rotina">Abrir a Rotina do pet</a></p>
          <p class="aviso-conta" id="doc-falta" role="alert" hidden></p>
          ${fotoOk(pet.foto_url) ? "" : '<p class="aviso-conta">Sem foto, o documento sai com a inicial do nome. <a href="conta.html#pets">Adicione uma foto em Meus pets</a>.</p>'}
        </form>
        <div class="doc-lado">
          <div class="card-palco doc-palco ${doc}" id="doc-palco"><p class="card-gerando">Criando o documento…</p></div>
          <div class="card-acoes">
            <button type="button" class="btn" id="doc-baixar" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14"/></svg>Baixar imagem</button>
            <button type="button" class="btn btn-sec" id="doc-partilhar" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M5 12.5v6A2 2 0 0 0 7 20.5h10a2 2 0 0 0 2-2v-6"/></svg>Compartilhar</button>
            <button type="button" class="btn btn-sec" id="doc-imprimir" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V3.5h10V9M7 17H4.5V10a1 1 0 0 1 1-1h13a1 1 0 0 1 1 1v7H17M7 14h10v6.5H7z"/></svg>Imprimir</button>
          </div>
          <p class="card-nota">Documento simbólico e afetivo, sem valor legal. Para documentos oficiais, procure a prefeitura da sua cidade ou o veterinário.</p>
        </div>
      </div>
    </section>`;
    if ($("doc-voltar")) $("doc-voltar").addEventListener("click", () => { history.replaceState(null, "", "documentos-pet.html"); telaEscolha(); window.scrollTo(0, 0); });
    const form = $("doc-form"), botoes = ["doc-baixar", "doc-partilhar", "doc-imprimir"].map($);
    let gerado = null, vez = 0, espera;
    const dados = () => {
      const f = form.elements, y = {};
      ["nome", "nascimento", "natural", "sexo", "raca", "cor", "pelagem", "mae", "pai", "tutor", "cidade"].forEach((k) => { y[k] = f[k].value.trim(); });
      if (!y.nome) y.nome = pet.nome;
      return y;
    };
    // Certidão: nome, nascimento, sexo, raça, cor, natural de e tutor com sobrenome são obrigatórios
    const OBRIG = [["nome", "o nome do pet"], ["nascimento", "a data de nascimento"], ["sexo", "o sexo"], ["raca", "a raça"], ["cor", "a cor"], ["natural", "a cidade onde nasceu (natural de)"], ["tutor", "o nome do tutor com sobrenome"]];
    function faltando() {
      if (doc !== "certidao") return [];
      const f = form.elements, y = dados(), falta = [];
      OBRIG.forEach(([k, t]) => {
        const ruim = k === "tutor" ? y.tutor.split(/\s+/).filter((w) => w.length > 1).length < 2 : !f[k].value.trim();
        f[k].setAttribute("aria-invalid", ruim ? "true" : "false");
        if (ruim) falta.push([f[k], t]);
      });
      return falta;
    }
    function conferir() {
      const falta = faltando(), av = $("doc-falta");
      if (!falta.length) { av.hidden = true; return true; }
      av.textContent = "Para emitir a certidão, preencha " + falta.map((z) => z[1]).join(", ").replace(/, ([^,]*)$/, " e $1") + ".";
      av.hidden = false; falta[0][0].focus(); toast("Faltam dados obrigatórios da certidão.");
      return false;
    }
    async function atualizar() {
      const minha = ++vez, y = dados();
      guardarExtra(pet, y);
      const palco = $("doc-palco");
      palco.className = "card-palco doc-palco " + doc;
      $("doc-dica-vac").hidden = doc !== "vacinas";
      if (doc !== "certidao") { $("doc-falta").hidden = true; form.querySelectorAll("[aria-invalid]").forEach((e) => e.removeAttribute("aria-invalid")); }
      else if (!$("doc-falta").hidden) conferir();
      botoes.forEach((b) => { b.disabled = true; });
      try {
        const c = await desenhar(pet, y, doc);
        if (minha !== vez) return;
        gerado = c;
        const img = new Image();
        img.alt = DOCS[doc].nome + " de " + y.nome;
        img.src = c.toDataURL("image/png");
        palco.innerHTML = ""; palco.appendChild(img);
        botoes.forEach((b) => { b.disabled = false; });
      } catch (e) {
        palco.innerHTML = '<p class="card-gerando">Não deu para criar o documento agora. Confira a conexão e tente de novo.</p>';
      }
    }
    form.addEventListener("input", () => { clearTimeout(espera); espera = setTimeout(atualizar, 350); });
    form.addEventListener("submit", (e) => e.preventDefault());
    app.querySelectorAll("[data-doc]").forEach((b) => b.addEventListener("click", () => {
      doc = b.dataset.doc;
      app.querySelectorAll("[data-doc]").forEach((z) => z.setAttribute("aria-pressed", z === b));
      history.replaceState(null, "", "documentos-pet.html?pet=" + encodeURIComponent(pet.id) + "&doc=" + doc);
      atualizar();
    }));
    $("doc-baixar").addEventListener("click", async () => {
      if (!conferir()) return;
      const arq = await paraArquivo(gerado, nomeArquivo(pet, doc));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(arq); a.download = arq.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast("Documento baixado!");
    });
    $("doc-partilhar").addEventListener("click", async () => {
      if (!conferir()) return;
      const arq = await paraArquivo(gerado, nomeArquivo(pet, doc));
      const texto = `${doc === "certidao" ? "A certidão de nascimento" : doc === "vacinas" ? "A carteira de vacinação" : "A carteirinha"} de ${dados().nome} 🐾 Faça a do seu pet em abano.com.br`;
      if (navigator.canShare && navigator.canShare({ files: [arq] })) {
        try { await navigator.share({ files: [arq], text: texto }); } catch (e) {}
        return;
      }
      $("doc-baixar").click();
      window.open("https://wa.me/?text=" + encodeURIComponent(texto), "_blank", "noopener");
    });
    $("doc-imprimir").addEventListener("click", () => {
      if (!conferir()) return; document.body.classList.add("imprimindo-" + doc); window.print(); });
    window.addEventListener("afterprint", () => { document.body.classList.remove("imprimindo-rg", "imprimindo-vacinas", "imprimindo-certidao"); });
    atualizar();
  }

  // ---------- Início ----------
  (async function iniciar() {
    await fontes();
    const s = await sb.auth.getSession();
    const volta = encodeURIComponent("/documentos-pet.html");
    if (!s.data.session) {
      app.innerHTML = `<div class="card-vazio"><h1>Documentos do pet</h1><p>Crie de graça a carteirinha e a certidão de nascimento do seu pet. Entre na sua conta para começar.</p><a class="btn" href="entrar.html?volta=${volta}">Entrar</a> <a class="btn btn-sec" href="cadastro.html?volta=${volta}">Criar conta grátis</a></div>`;
      return;
    }
    const r = await sb.rpc("minha_conta");
    if (r.error) { app.innerHTML = `<p class="aviso-conta">${esc(C.traduzir(r.error))}</p>`; return; }
    eu = r.data;
    if (!eu.aceitou) { location.replace("conta.html?volta=" + volta); return; }
    const p = await sb.from("pets").select("id,nome,especie,raca,idade,sexo,foto_url,criado_em").eq("dono", eu.id).order("criado_em");
    pets = p.data || [];
    const [rl, rr] = await Promise.all([
      sb.from("rotina_lembretes").select("*").eq("dono", eu.id).in("tipo", Object.keys(TIPO_VAC)),
      sb.from("rotina_registros").select("lembrete,feito_em").eq("dono", eu.id).order("feito_em", { ascending: false }).limit(300)
    ]);
    rotina = { lembretes: (!rl.error && rl.data) || [], registros: (!rr.error && rr.data) || [] };
    if (!pets.length) {
      app.innerHTML = `<div class="card-vazio"><h1>Documentos do pet</h1><p>Você ainda não cadastrou nenhum pet. Cadastre o primeiro, com uma foto bonita, e volte aqui para criar os documentos dele.</p><a class="btn" href="conta.html#pets">Cadastrar meu pet</a></div>`;
      return;
    }
    const q = new URLSearchParams(location.search);
    if (DOCS[q.get("doc")]) doc = q.get("doc");
    pet = pets.find((x) => x.id === q.get("pet")) || (pets.length === 1 ? pets[0] : null);
    if (pet) telaDoc(); else telaEscolha();
  })();
})();
