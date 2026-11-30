/* Abanô — parte do aplicativo que fica no aparelho: recebe os avisos com o site
   fechado e mostra uma tela amigável sem internet. As páginas do site NÃO ficam
   guardadas: sempre vêm da internet, então toda atualização aparece na hora. */
var CACHE = "abano-sem-internet-1";
var PAGINA = "/sem-internet.html";

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.add(new Request(PAGINA, { cache: "reload" })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (l) {
    return Promise.all(l.filter(function (k) { return k.indexOf("abano-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  if (e.request.mode !== "navigate" || e.request.method !== "GET") return;
  e.respondWith(fetch(e.request).catch(function () {
    return caches.match(PAGINA).then(function (r) { return r || Response.error(); });
  }));
});

// Só abre endereços do próprio Abanô
function endereco(u) {
  try {
    var x = new URL(u || "/comunidade/?v=notificacoes", self.location.origin);
    if (x.origin === self.location.origin) return x.href;
  } catch (err) {}
  return self.location.origin + "/comunidade/?v=notificacoes";
}
self.addEventListener("push", function (e) {
  var d = {};
  try { d = e.data.json() || {}; } catch (err) {}
  e.waitUntil(self.registration.showNotification(String(d.titulo || "Abanô"), {
    body: String(d.corpo || "Você tem um aviso novo na Comunidade."),
    icon: "/icone-192.png",
    badge: "/icone-aviso.png",
    lang: "pt-BR",
    tag: String(d.tag || "abano"),
    renotify: true,
    data: { url: endereco(d.url) }
  }));
});
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var url = endereco(e.notification.data && e.notification.data.url);
  e.waitUntil(self.clients.matchAll({ type: "window" }).then(function (l) {
    // Com o Abanô já aberto, usa a mesma janela; senão, abre uma nova
    var c = l[0];
    if (!c) return self.clients.openWindow(url);
    return c.focus().then(function (w) { return w.navigate(url); }).catch(function () { return self.clients.openWindow(url); });
  }));
});
