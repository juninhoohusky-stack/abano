/* Abanô — pets animados da página inicial.
   O vídeo guarda a imagem em cima e o recorte (transparência) embaixo; o WebGL junta
   os dois num canvas. Assim um arquivo só funciona no Chrome, Safari, iPhone e Android.
   Se algo falhar (ou a pessoa pedir menos movimento), fica a foto parada do HTML. */
(function () {
  "use strict";
  var caixa = document.querySelector("[data-pets-animados]");
  if (!caixa) return;
  var rede = navigator.connection || {};
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || rede.saveData || /2g/.test(rede.effectiveType || "")) return;

  function comecar() {
    var tela = document.createElement("canvas");
    var gl = tela.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) return;
    var video = document.createElement("video");
    var pequeno = caixa.clientWidth <= 430 || caixa.clientWidth * Math.min(window.devicePixelRatio || 1, 2) <= 560;
    video.muted = true; video.loop = true; video.playsInline = true; video.preload = "auto";
    video.setAttribute("muted", ""); video.setAttribute("playsinline", ""); video.setAttribute("aria-hidden", "true");
    video.disablePictureInPicture = true; video.tabIndex = -1;
    video.className = "pets-video";
    tela.className = "pets-tela"; tela.setAttribute("aria-hidden", "true");
    tela.width = pequeno ? 540 : 720; tela.height = pequeno ? 645 : 860;
    gl.viewport(0, 0, tela.width, tela.height);

    // No modo escuro o recorte aperta um pouco, para não sobrar contorno claro
    var corte = window.matchMedia("(prefers-color-scheme: dark)").matches ? ".45" : ".04";
    var afina = corte === ".04" ? "" : "vec2 d=vec2(.004,.0017);for(int i=0;i<8;i++){float g=float(i)*.7854;vec2 q=vec2(cos(g),sin(g))*d;a=min(a,texture2D(t,vec2(v.x+q.x,min(y+q.y,.4985)+.5)).r);}";
    var prog = gl.createProgram();
    [[gl.VERTEX_SHADER, "attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}"],
     [gl.FRAGMENT_SHADER, "precision mediump float;uniform sampler2D t;varying vec2 v;void main(){float y=clamp(v.y,.003,.997)*.5;vec3 c=texture2D(t,vec2(v.x,y)).rgb;float a=texture2D(t,vec2(v.x,y+.5)).r;" + afina + "a=smoothstep(" + corte + ",.97,a);gl_FragColor=vec4(c*a,a);}"]
    ].forEach(function (s) { var o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o); gl.attachShader(prog, o); });
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var p = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]
      .forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); });

    var visivel = true, ultimo = -1, laco = 0, parado = false, perdido = false;
    tela.addEventListener("webglcontextlost", function () { perdido = true; caixa.classList.remove("animado"); video.pause(); });
    function pintar() {
      laco = 0;
      if (perdido || video.paused) return;
      if (video.readyState >= 2 && video.currentTime !== ultimo) {
        ultimo = video.currentTime;
        try {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          caixa.classList.add("animado");
        } catch (e) { perdido = true; caixa.classList.remove("animado"); video.pause(); return; }
      }
      laco = requestAnimationFrame(pintar);
    }
    video.addEventListener("playing", function () { if (!laco) laco = requestAnimationFrame(pintar); });
    function ajustar() {
      if (perdido) return;
      if (visivel && !document.hidden && !parado) { var r = video.play(); if (r && r.catch) r.catch(function () {}); } else video.pause();
    }

    // Botão de pausa: movimento contínuo precisa poder ser parado
    var b = document.createElement("button");
    b.type = "button"; b.className = "pets-pausa";
    function rotulo() {
      b.setAttribute("aria-label", parado ? "Continuar a animação dos pets" : "Pausar a animação dos pets");
      b.innerHTML = parado ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 6h3v12h-3zM13.5 6h3v12h-3z"/></svg>';
    }
    b.addEventListener("click", function () { parado = !parado; rotulo(); ajustar(); });
    rotulo();

    video.src = "imagens/hero-pets-animado" + (pequeno ? "-p" : "") + ".mp4?v=1";
    caixa.appendChild(video); caixa.appendChild(tela); caixa.appendChild(b);
    if ("IntersectionObserver" in window) new IntersectionObserver(function (l) { visivel = l[l.length - 1].isIntersecting; ajustar(); }).observe(caixa);
    document.addEventListener("visibilitychange", ajustar);
    ajustar();
  }
  if (document.readyState === "complete") comecar(); else window.addEventListener("load", comecar);
})();
