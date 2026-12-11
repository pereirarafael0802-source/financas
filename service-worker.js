/*
 * SERVICE-WORKER.JS - guarda uma cópia dos arquivos do app para abrir mais rápido.
 * Estratégia: tenta a internet primeiro (assim você sempre recebe a versão mais nova)
 * e só usa a cópia guardada se estiver sem conexão.
 * Os dados do Supabase NUNCA são guardados aqui: sempre vêm direto da nuvem.
 */
var VERSAO = 'financas-v26';
var ARQUIVOS = [
  './', './index.html', './css/estilo.css',
  './js/config.js', './js/util.js', './js/banco.js', './js/telas-fin.js', './js/telas-rec.js', './js/telas-imp.js', './js/telas-ana.js', './js/telas-cad.js', './js/pdf-texto.js', './js/telas-conta.js', './js/telas-meta.js', './js/seguranca.js', './js/app.js',
  './manifest.json', './icons/icon-192.png', './icons/icon-512.png'
];

self.addEventListener('install', function (ev) {
  ev.waitUntil(caches.open(VERSAO).then(function (c) { return c.addAll(ARQUIVOS); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (ev) {
  ev.waitUntil(
    caches.keys().then(function (nomes) {
      return Promise.all(nomes.filter(function (n) { return n !== VERSAO; }).map(function (n) { return caches.delete(n); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (ev) {
  var req = ev.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var mesmoSite = url.origin === self.location.origin;
  var biblioteca = url.hostname === 'cdn.jsdelivr.net';
  if (!mesmoSite && !biblioteca) return; // Supabase e o resto passam direto

  ev.respondWith(
    fetch(req).then(function (resp) {
      if (resp && resp.ok) {
        var copia = resp.clone();
        caches.open(VERSAO).then(function (c) { c.put(req, copia); });
      }
      return resp;
    }).catch(function () {
      return caches.match(req).then(function (guardado) { return guardado || caches.match('./index.html'); });
    })
  );
});
