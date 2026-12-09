/*
 * PDF-TEXTO.JS - lê o texto de um PDF direto no celular/computador (sem enviar nada para fora).
 * Usa a biblioteca pdf.js, baixada só na hora em que você escolhe um PDF.
 */
(function (global) {
  'use strict';

  var VERSAO = '3.11.174';
  var BASE = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/' + VERSAO + '/';
  var carregando = null;

  function carregar() {
    if (global.pdfjsLib) return Promise.resolve(global.pdfjsLib);
    if (carregando) return carregando;
    carregando = new Promise(function (ok, erro) {
      var s = document.createElement('script');
      s.src = BASE + 'pdf.min.js';
      s.onload = function () {
        if (!global.pdfjsLib) { erro(new Error('pdfjs')); return; }
        global.pdfjsLib.GlobalWorkerOptions.workerSrc = BASE + 'pdf.worker.min.js';
        ok(global.pdfjsLib);
      };
      s.onerror = function () { carregando = null; erro(new Error('sem-internet')); };
      document.head.appendChild(s);
    });
    return carregando;
  }

  // Junta os pedaços de texto de uma página em linhas (mesma altura = mesma linha); colunas distantes ficam separadas por 2 espaços.
  function linhasDaPagina(itens) {
    var lista = itens.filter(function (i) { return i.str !== undefined && i.transform; }).map(function (i) {
      return { s: i.str, x: i.transform[4], y: i.transform[5], w: i.width || 0 };
    });
    lista.sort(function (a, b) { return b.y - a.y || a.x - b.x; });
    var linhas = [], atual = null;
    lista.forEach(function (i) {
      if (!atual || Math.abs(atual.y - i.y) > 2.5) { atual = { y: i.y, itens: [] }; linhas.push(atual); }
      atual.itens.push(i);
    });
    return linhas.map(function (l) {
      l.itens.sort(function (a, b) { return a.x - b.x; });
      var t = '', fim = null;
      l.itens.forEach(function (i) {
        if (fim !== null && i.s) {
          var gap = i.x - fim;
          if (gap > 14) t += '  ';
          else if (gap > 1.2 && !/\s$/.test(t) && !/^\s/.test(i.s)) t += ' ';
        }
        t += i.s;
        if (i.s) fim = i.x + i.w;
      });
      return t.replace(/\s+$/, '');
    });
  }

  async function extrair(lib, buffer) {
    var doc = await lib.getDocument({ data: new Uint8Array(buffer) }).promise;
    var saida = [];
    for (var n = 1; n <= doc.numPages; n++) {
      var pag = await doc.getPage(n);
      var conteudo = await pag.getTextContent();
      saida = saida.concat(linhasDaPagina(conteudo.items));
    }
    return saida.join('\n');
  }

  async function lerPDF(buffer) {
    return extrair(await carregar(), buffer);
  }

  var api = { lerPDF: lerPDF, extrair: extrair, linhasDaPagina: linhasDaPagina };
  global.PdfTexto = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
