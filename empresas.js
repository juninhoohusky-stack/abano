/* Abanô Empresas: formulários "Quero saber quando lançar" (Abanô Care) e "Vamos conversar".
   Os dois gravam em public.contatos_empresas (supabase/empresas_contatos.sql).
   Usa SUPABASE_URL, SUPABASE_CHAVE e VERSAO_POLITICA de lista.js. */
(function () {
  var formContato = document.getElementById("form-contato");

  // Botões "Quero anunciar" e "Quero fazer parte": já escolhem o assunto no formulário de contato
  document.querySelectorAll("a[data-interesse]").forEach(function (a) {
    a.addEventListener("click", function () {
      if (formContato && formContato.interesse) formContato.interesse.value = a.getAttribute("data-interesse");
    });
  });

  // Link com ?assunto=parceria (ou care, publicidade, profissional) já escolhe o assunto
  var assunto = (new URLSearchParams(location.search).get("assunto") || "").replace(/[^a-z]/g, "");
  if (assunto && formContato && formContato.interesse.querySelector('option[value="' + assunto + '"]')) {
    formContato.interesse.value = assunto;
  }

  function limpar(v) { return String(v || "").trim(); }

  function ligar(form) {
    if (!form) return;
    var bloco = form.closest(".form-bloco");
    var ok = bloco.nextElementSibling;
    var aviso = form.querySelector(".form-aviso");
    var botao = form.querySelector("button[type=submit]");
    var textoBotao = botao.textContent;

    function mostrarErro(msg, campo) {
      aviso.textContent = msg;
      aviso.hidden = false;
      botao.disabled = false;
      botao.textContent = textoBotao;
      if (campo) { campo.setAttribute("aria-invalid", "true"); campo.focus(); }
    }
    function concluir() {
      bloco.hidden = true;
      ok.hidden = false;
      ok.focus();
    }

    form.addEventListener("input", function (e) { e.target.removeAttribute("aria-invalid"); });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      aviso.hidden = true;
      var d = new FormData(form);

      // Campo-armadilha: se um robô preencheu, finge que deu certo
      if (d.get("campo-robo")) { concluir(); return; }

      // Primeiro campo obrigatório vazio ou inválido
      var faltando = Array.prototype.find.call(form.querySelectorAll("[required]"), function (c) {
        return c.type === "checkbox" ? false : !c.checkValidity();
      });
      if (faltando) {
        var rotulo = form.querySelector('label[for="' + faltando.id + '"]');
        var nomeCampo = rotulo ? rotulo.firstChild.textContent.trim() : "o campo";
        mostrarErro(faltando.type === "email" && faltando.value ? "Confira o e-mail: parece que falta alguma parte." : "Preencha: " + nomeCampo + ".", faltando);
        return;
      }
      if (!d.get("ciente")) {
        mostrarErro("Para enviar, marque que leu a Política de privacidade.");
        return;
      }

      botao.disabled = true;
      botao.textContent = "Enviando…";

      var corpo = {
        interesse: form.getAttribute("data-interesse") || limpar(d.get("interesse")),
        tipo_empresa: limpar(d.get("tipo_empresa")),
        empresa: limpar(d.get("empresa")),
        cidade: limpar(d.get("cidade")),
        nome: limpar(d.get("nome")),
        email: limpar(d.get("email")).toLowerCase(),
        whatsapp: limpar(d.get("whatsapp")) || null,
        profissionais: limpar(d.get("profissionais")) || null,
        sistema_atual: limpar(d.get("sistema_atual")) || null,
        mensagem: limpar(d.get("mensagem")) || null,
        versao_politica: VERSAO_POLITICA
      };

      fetch(SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/contatos_empresas", {
        method: "POST",
        headers: {
          "apikey": SUPABASE_CHAVE,
          "Content-Type": "application/json",
          "Prefer": "return=minimal"
        },
        body: JSON.stringify(corpo)
      }).then(function (r) {
        if (r.ok) { concluir(); return; }
        mostrarErro("Não conseguimos enviar agora. Confira os dados ou escreva para contato@abano.com.br.");
      }).catch(function () {
        mostrarErro("Sem conexão no momento. Tente de novo ou escreva para contato@abano.com.br.");
      });
    });
  }

  ligar(document.getElementById("form-care"));
  ligar(formContato);
})();
