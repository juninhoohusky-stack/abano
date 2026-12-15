/* Abanô — Histórico de saúde do pet para o veterinário (caderneta-vet.html).
   ?t=TOKEN  → link temporário criado pelo tutor (sem login, só leitura, vale 7 dias)
   ?pet=ID   → o próprio tutor, para imprimir ou salvar em PDF
   Momentos e fotos pessoais não entram aqui: só saúde, peso e alimentação.
   Depende de supabase-js, lista.js e conta.js. */
(() => {
  "use strict";
  const app = document.getElementById("vet-centro");
  const C = window.abanoConta;
  if (!app || !C) return;
  const sb = C.sb;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PASTA = SUPABASE_URL + "/storage/v1/object/public/fotos/";
  const fotoOk = (u) => String(u || "").indexOf(PASTA) === 0;
  const ESPECIE = { cachorro: "Cachorro", gato: "Gato", ave: "Ave", pequeno_mamifero: "Pequeno mamífero", reptil: "Réptil", peixe: "Peixe", outro: "Outro" };
  const especieDe = (p) => (p.especie === "outro" && p.especie_nome) || ESPECIE[p.especie] || "";
  const TIPO = { vacina: "Vacina", vermifugo: "Vermífugo", antipulgas: "Antipulgas", consulta: "Consulta", exame: "Exame", doenca: "Doença ou sintoma",
    remedio: "Remédio", alergia: "Alergia", peso: "Peso", alimentacao: "Alimentação", nascimento: "Nascimento", adocao: "Adoção" };
  const dataCurta = (iso) => { const [a, m, d] = String(iso).slice(0, 10).split("-"); return d + "/" + m + "/" + a; };
  const hoje = () => { const d = new Date(); return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear(); };
  const hojeISO = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const kg = (n) => Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " kg";

  function idade(nasc, texto) {
    if (!nasc) return texto || "";
    const n = new Date(nasc + "T12:00:00"), h = new Date(hojeISO() + "T12:00:00");
    let meses = (h.getFullYear() - n.getFullYear()) * 12 + h.getMonth() - n.getMonth();
    if (h.getDate() < n.getDate()) meses--;
    if (meses < 1) { const d = Math.max(0, Math.round((h - n) / 864e5)); return d + (d === 1 ? " dia" : " dias"); }
    const a = Math.floor(meses / 12), m = meses % 12;
    return [a ? a + (a === 1 ? " ano" : " anos") : "", m ? m + (m === 1 ? " mês" : " meses") : ""].filter(Boolean).join(" e ");
  }

  function grafico(pontos, nome) {
    const W = 640, H = 200, ml = 56, mr = 16, mt = 14, mb = 30;
    const xs = pontos.map((p) => new Date(p.data + "T12:00:00").getTime()), ys = pontos.map((p) => Number(p.peso_kg));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), lo = Math.min(...ys), hi = Math.max(...ys);
    const folga = Math.max((hi - lo) * 0.15, hi * 0.05, 0.2), y0 = Math.max(0, lo - folga), y1 = hi + folga;
    const X = (t) => ml + (x1 === x0 ? (W - ml - mr) / 2 : (t - x0) / (x1 - x0) * (W - ml - mr));
    const Y = (v) => mt + (1 - (v - y0) / (y1 - y0)) * (H - mt - mb);
    const grade = [0, 0.5, 1].map((f) => { const v = y0 + (y1 - y0) * f; return `<line x1="${ml}" x2="${W - mr}" y1="${Y(v)}" y2="${Y(v)}" class="g-grade"/><text x="${ml - 8}" y="${Y(v) + 4}" text-anchor="end" class="g-eixo">${kg(v.toFixed(1))}</text>`; }).join("");
    const linha = pontos.map((p, i) => (i ? "L" : "M") + X(xs[i]).toFixed(1) + " " + Y(ys[i]).toFixed(1)).join(" ");
    return `<svg class="vet-grafico" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução do peso de ${esc(nome)}">${grade}<path d="${linha}" class="g-linha"/>
      ${pontos.map((p, i) => `<circle cx="${X(xs[i]).toFixed(1)}" cy="${Y(ys[i]).toFixed(1)}" r="4.5" class="g-ponto"/>`).join("")}
      <text x="${ml}" y="${H - 8}" class="g-eixo">${dataCurta(pontos[0].data)}</text><text x="${W - mr}" y="${H - 8}" text-anchor="end" class="g-eixo">${dataCurta(pontos[pontos.length - 1].data)}</text></svg>`;
  }

  function tabela(linhas, colunas) {
    if (!linhas.length) return '<p class="vet-nada">Nada registrado.</p>';
    return `<table class="vet-tab"><thead><tr>${colunas.map((c) => `<th scope="col">${c[0]}</th>`).join("")}</tr></thead><tbody>${
      linhas.map((l) => `<tr>${colunas.map((c) => `<td>${c[1](l)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  }

  // d = { tutor, expira_em, pet, ficha, eventos, rotina, dono }
  function desenhar(d) {
    const p = d.pet, f = d.ficha || {};
    const eventos = (d.eventos || []).concat((d.rotina || []).map((r) => Object.assign({ pelaRotina: true }, r)))
      .map((e) => Object.assign({}, e, { data: String(e.data).slice(0, 10) }))
      .sort((a, b) => b.data.localeCompare(a.data));
    const de = (tipos) => eventos.filter((e) => tipos.indexOf(e.tipo) >= 0);
    const pesos = de(["peso"]).filter((e) => e.peso_kg != null).slice().sort((a, b) => a.data.localeCompare(b.data));
    const ultPeso = pesos[pesos.length - 1];
    const nasc = f.nascimento || (de(["nascimento"])[0] || {}).data;
    const fem = p.sexo === "femea";
    const ident = [
      ["Espécie", especieDe(p)], ["Raça", p.raca || "Sem raça definida"], ["Sexo", p.sexo === "macho" ? "Macho" : fem ? "Fêmea" : ""],
      ["Nascimento", nasc ? dataCurta(nasc) + " (" + idade(nasc) + ")" : p.idade || ""], ["Peso atual", ultPeso ? kg(ultPeso.peso_kg) + " em " + dataCurta(ultPeso.data) : ""]
    ].filter((x) => x[1]);
    const det = (e) => esc(e.titulo) + (e.detalhes ? `<span class="vet-det">${esc(e.detalhes)}</span>` : "") + (e.pelaRotina ? ' <span class="vet-selo">Rotina</span>' : "");
    const colsSimples = [["Data", (e) => dataCurta(e.data)], ["Registro", det]];
    const foto = fotoOk(p.foto_url) ? `<img src="${esc(p.foto_url)}" alt="Foto de ${esc(p.nome)}">` : `<span>${esc(String(p.nome).charAt(0).toUpperCase())}</span>`;
    const alerta = f.alergias ? `<div class="vet-alerta" role="note"><b>Alergias:</b> ${esc(f.alergias)}</div>` : "";

    app.innerHTML = `
      <header class="vet-cab">
        <div class="vet-marca" aria-label="Abanô"><img src="logo-pata.svg" alt="" width="32" height="32"><span class="logo-nome" aria-hidden="true">aban<span class="logo-o">o<svg viewBox="0 0 26 13" aria-hidden="true"><ellipse cx="4.6" cy="8.2" rx="3.6" ry="3.9"/><ellipse cx="13" cy="4.4" rx="3.7" ry="4.1"/><ellipse cx="21.4" cy="8.2" rx="3.6" ry="3.9"/></svg></span></span></div>
        <div class="vet-acoes nao-imprime"><button type="button" class="btn" id="vet-imprimir">Imprimir ou salvar PDF</button></div>
      </header>
      <section class="vet-id">
        <div class="vet-foto">${foto}</div>
        <div>
          <p class="vet-rotulo">Histórico de saúde</p>
          <h1>${esc(p.nome)}</h1>
          <p class="vet-sub">Tutor(a): <b>${esc(d.tutor || "")}</b>${d.expira_em ? ` · link válido até ${dataCurta(d.expira_em)}` : ""}</p>
        </div>
      </section>
      ${alerta}
      <section class="vet-sec">
        <h2>Identificação</h2>
        <dl class="vet-dl">${ident.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
      </section>
      <section class="vet-sec">
        <h2>Ficha rápida</h2>
        <dl class="vet-dl">${[["Alergias", f.alergias], ["Doenças crônicas", f.cronicas], ["Remédios em uso", f.remedios], ["Ração atual", f.racao], ["Observações", f.observacoes]]
          .map(([k, v]) => `<div${k === "Observações" ? ' class="larga"' : ""}><dt>${k}</dt><dd>${v ? esc(v) : '<span class="vet-nada">Não informado</span>'}</dd></div>`).join("")}</dl>
      </section>
      <section class="vet-sec">
        <h2>Vacinas, vermífugos e antipulgas</h2>
        ${tabela(de(["vacina", "vermifugo", "antipulgas"]), [["Data", (e) => dataCurta(e.data)], ["Tipo", (e) => TIPO[e.tipo]], ["Produto ou dose", det]])}
      </section>
      <section class="vet-sec">
        <h2>Peso</h2>
        ${pesos.length >= 2 ? grafico(pesos, p.nome) : ""}
        ${tabela(pesos.slice().reverse(), [["Data", (e) => dataCurta(e.data)], ["Peso", (e) => kg(e.peso_kg)], ["Observação", (e) => e.detalhes ? esc(e.detalhes) : ""]])}
      </section>
      <section class="vet-sec"><h2>Consultas e exames</h2>${tabela(de(["consulta", "exame"]), [["Data", (e) => dataCurta(e.data)], ["Tipo", (e) => TIPO[e.tipo]], ["Registro", det]])}</section>
      <section class="vet-sec"><h2>Doenças e sintomas</h2>${tabela(de(["doenca"]), colsSimples)}</section>
      <section class="vet-sec"><h2>Remédios</h2>${tabela(de(["remedio"]), colsSimples)}</section>
      <section class="vet-sec"><h2>Alergias registradas</h2>${tabela(de(["alergia"]), colsSimples)}</section>
      <section class="vet-sec"><h2>Alimentação</h2>${tabela(de(["alimentacao"]), colsSimples)}</section>
      ${de(["adocao"]).length ? `<section class="vet-sec"><h2>Adoção</h2>${tabela(de(["adocao"]), colsSimples)}</section>` : ""}
      <footer class="vet-rodape">Gerado em ${hoje()} em abano.com.br. Histórico anotado pelo tutor na Caderneta do pet do Abanô; não substitui o prontuário veterinário.</footer>`;
    document.getElementById("vet-imprimir").addEventListener("click", () => window.print());
    document.title = "Histórico de saúde de " + p.nome + " | Abanô";
  }

  function vazio(titulo, texto) {
    app.innerHTML = `<div class="vet-vazio"><img src="logo-pata.svg" alt="" width="48" height="48"><h1>${titulo}</h1><p>${texto}</p><a class="btn" href="index.html">Conhecer o Abanô</a></div>`;
  }

  (async function iniciar() {
    const q = new URLSearchParams(location.search);
    const token = q.get("t");
    if (token) {
      const r = await sb.rpc("caderneta_publica", { p_token: token });
      if (r.error || !r.data) { vazio("Este link não está mais ativo", "O link do histórico vale 7 dias e o tutor pode desativá-lo quando quiser. Peça um link novo para o tutor do pet."); return; }
      desenhar(r.data);
      return;
    }
    // Modo do tutor: imprimir ou salvar em PDF a partir da própria conta
    const petId = q.get("pet");
    const s = await sb.auth.getSession();
    if (!s.data.session || !petId) { vazio("Histórico de saúde do pet", "Para ver um histórico, use o link que o tutor compartilhou com você."); return; }
    const conta = await sb.rpc("minha_conta");
    if (conta.error || !conta.data) { vazio("Não deu para abrir agora", "Tente de novo em instantes."); return; }
    const eu = conta.data;
    const [rp, re, rf, rl, rr] = await Promise.all([
      sb.from("pets").select("*").eq("id", petId).eq("dono", eu.id).maybeSingle(),
      sb.from("pet_eventos").select("tipo,data,titulo,detalhes,peso_kg").eq("pet", petId).neq("tipo", "momento").order("data", { ascending: false }).limit(1000),
      sb.from("pet_ficha").select("*").eq("pet", petId).maybeSingle(),
      sb.from("rotina_lembretes").select("*").eq("dono", eu.id).in("tipo", ["vacina", "vermifugo", "antipulgas", "remedio"]),
      sb.from("rotina_registros").select("lembrete,feito_em").eq("dono", eu.id).limit(500)
    ]);
    if (!rp.data) { vazio("Pet não encontrado", "Abra a caderneta pelo Meus pets e tente de novo."); return; }
    const doPet = (l) => l.pet ? l.pet === petId : !((l.preferencias || {}).pets || []).length || l.preferencias.pets.indexOf(petId) >= 0;
    const rotina = [];
    ((!rl.error && rl.data) || []).filter(doPet).forEach((l) => {
      const nome = l.titulo + (l.produto && l.produto.toLowerCase() !== String(l.titulo).toLowerCase() ? " (" + l.produto + ")" : "");
      ((!rr.error && rr.data) || []).filter((r) => r.lembrete === l.id).forEach((r) => rotina.push({ tipo: l.tipo, data: r.feito_em, titulo: nome }));
    });
    desenhar({ tutor: eu.nome || eu.usuario, expira_em: null, pet: rp.data, ficha: (!rf.error && rf.data) || {}, eventos: (!re.error && re.data) || [], rotina });
  })();
})();
