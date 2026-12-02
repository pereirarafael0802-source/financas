/*
 * SEGURANCA.JS - PIN de 4 números (por aparelho) e backup automático semanal.
 * O PIN fica só neste aparelho (guardado com hash, nunca em texto) e trava o app ao abrir
 * e depois de 1 minuto fora. Quem entra pela conta (e-mail e senha) em outro aparelho cria o PIN daquele aparelho.
 */
window.Seguranca = function (ctx) {
  'use strict';

  var U = ctx.U;
  var esc = U.esc;
  var CH_PIN = 'financas-pin';
  var CH_TENT = 'financas-pin-tentativas';
  var CH_AUTO = 'financas-backup-auto';
  var CH_ULT = 'financas-ultimo-backup';
  var TAM = 4;
  var aberto = null; // promessa do bloqueio em andamento

  /* ---------- armazenamento ---------- */

  function ler(ch) { try { return localStorage.getItem(ch); } catch (e) { return null; } }
  function gravar(ch, v) { try { localStorage.setItem(ch, v); return true; } catch (e) { return false; } }
  function apagar(ch) { try { localStorage.removeItem(ch); } catch (e) { /* tudo bem */ } }

  function temPin() {
    var v = ler(CH_PIN);
    if (!v) return false;
    try { var o = JSON.parse(v); return !!(o && o.s && o.h); } catch (e) { return false; }
  }

  /* ---------- hash do PIN ---------- */

  function paraHex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function deHex(h) { var a = new Uint8Array(h.length / 2); for (var i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; }

  async function derivar(pin, saltHex) {
    var chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    var bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: deHex(saltHex), iterations: 100000, hash: 'SHA-256' }, chave, 256);
    return paraHex(bits);
  }

  async function guardarPin(pin) {
    var salt = paraHex(crypto.getRandomValues(new Uint8Array(16)));
    var h = await derivar(pin, salt);
    if (!gravar(CH_PIN, JSON.stringify({ s: salt, h: h }))) throw new Error('Este navegador não deixa guardar o PIN.');
    apagar(CH_TENT);
  }

  // Confere o PIN, com espera depois de muitos erros (5 erros: 30 s; 10 erros: 5 min).
  async function validarAtual(pin) {
    var t = {};
    try { t = JSON.parse(ler(CH_TENT) || '{}') || {}; } catch (e) { t = {}; }
    var agora = Date.now();
    if (t.ate && t.ate > agora) return { ok: false, msg: 'Muitas tentativas. Espere ' + Math.ceil((t.ate - agora) / 1000) + ' segundos.' };
    var o = JSON.parse(ler(CH_PIN));
    var h = await derivar(pin, o.s);
    if (h === o.h) { apagar(CH_TENT); return { ok: true }; }
    t.n = (t.n || 0) + 1;
    if (t.n >= 5) t.ate = agora + (t.n >= 10 ? 300000 : 30000);
    gravar(CH_TENT, JSON.stringify(t));
    return { ok: false, msg: t.ate ? 'PIN errado. Espere ' + Math.ceil((t.ate - agora) / 1000) + ' segundos.' : 'PIN errado. Tente de novo.' };
  }

  /* ---------- tela do teclado ---------- */

  // Mostra o teclado e devolve o PIN digitado (ou null se cancelou). validar(pin) -> {ok, msg}.
  function pedirPin(op) {
    return new Promise(function (resolve) {
      var el = document.createElement('div');
      el.className = 'bloqueio';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', op.titulo);
      var digitos = '';
      var ocupado = false;
      var app = document.getElementById('app');

      function pontos() {
        var h = '';
        for (var i = 0; i < TAM; i++) h += '<span class="ponto' + (i < digitos.length ? ' cheio' : '') + '"></span>';
        return h;
      }
      function tecla(d) { return '<button type="button" class="tecla" data-k="' + d + '">' + d + '</button>'; }

      function desenhar(msg) {
        el.innerHTML =
          '<div class="bloqueio-caixa">' +
          (op.cancelavel ? '<button type="button" class="redondo bloqueio-x" data-k="cancelar" aria-label="Cancelar">' + ctx.ICO.fechar + '</button>' : '') +
          '<h1 class="bloqueio-titulo">' + esc(op.titulo) + '</h1>' +
          '<p class="suave">' + esc(op.sub || '') + '</p>' +
          '<div class="pontos" role="img" aria-label="' + digitos.length + ' de ' + TAM + ' números">' + pontos() + '</div>' +
          '<p class="erro bloqueio-msg" role="alert">' + esc(msg || '') + '</p>' +
          '<div class="teclado">' + '123456789'.split('').map(tecla).join('') +
          '<span></span>' + tecla('0') + '<button type="button" class="tecla tecla-apagar" data-k="apagar" aria-label="Apagar">⌫</button></div>' +
          (op.esqueci ? '<button type="button" class="link" data-k="esqueci">Esqueci o PIN</button>' : '') + '</div>';
      }

      function esqueciTela() {
        el.innerHTML = '<div class="bloqueio-caixa"><h1 class="bloqueio-titulo">Esqueci o PIN</h1>' +
          '<p>Para continuar, vamos sair da sua conta neste aparelho. Você entra de novo com e-mail e senha e pode criar outro PIN. Seus dados não são apagados.</p>' +
          '<button type="button" class="botao perigo" data-k="esqueci-sim">Sair da conta</button>' +
          '<button type="button" class="botao secundario" data-k="esqueci-nao">Voltar</button></div>';
      }

      function fechar(valor) {
        document.removeEventListener('keydown', teclado, true);
        el.remove();
        if (app) app.inert = false;
        document.body.classList.remove('bloqueado');
        resolve(valor);
      }

      async function entrada(d) {
        if (ocupado || digitos.length >= TAM) return;
        digitos += d;
        desenhar();
        if (digitos.length < TAM) return;
        ocupado = true;
        var pin = digitos;
        var r = op.validar ? await op.validar(pin) : { ok: true };
        ocupado = false;
        if (r.ok) { fechar(pin); return; }
        digitos = '';
        desenhar(r.msg);
        el.querySelector('.pontos').classList.add('tremer');
      }

      function clique(ev) {
        var b = ev.target.closest('[data-k]');
        if (!b) return;
        var k = b.getAttribute('data-k');
        if (k === 'apagar') { digitos = digitos.slice(0, -1); desenhar(); }
        else if (k === 'cancelar') fechar(null);
        else if (k === 'esqueci') esqueciTela();
        else if (k === 'esqueci-nao') desenhar();
        else if (k === 'esqueci-sim') { op.esqueci().then(function () { fechar(null); }); }
        else entrada(k);
      }

      function teclado(ev) {
        if (/^[0-9]$/.test(ev.key)) { entrada(ev.key); ev.preventDefault(); }
        else if (ev.key === 'Backspace') { digitos = digitos.slice(0, -1); desenhar(); ev.preventDefault(); }
        else if (ev.key === 'Escape' && op.cancelavel) { fechar(null); ev.preventDefault(); }
      }

      el.addEventListener('click', clique);
      document.addEventListener('keydown', teclado, true);
      desenhar();
      document.body.appendChild(el);
      document.body.classList.add('bloqueado');
      if (app) app.inert = true;
      var primeira = el.querySelector('.tecla');
      if (primeira) primeira.focus();
    });
  }

  /* ---------- bloqueio, criar, alterar, remover ---------- */

  // Devolve true quando o app pode abrir (sem PIN, ou PIN certo) e false se a pessoa saiu da conta.
  async function bloquear() {
    if (!temPin()) return true;
    if (aberto) return aberto;
    aberto = (async function () {
      var pin = await pedirPin({
        titulo: 'Digite o PIN', sub: 'Finanças', cancelavel: false, validar: validarAtual,
        esqueci: async function () { apagar(CH_PIN); apagar(CH_TENT); await ctx.sair(); }
      });
      return pin !== null;
    })();
    var r = await aberto;
    aberto = null;
    return r;
  }

  async function criarPin() {
    if (!(window.crypto && crypto.subtle)) { ctx.aviso('Este navegador não permite criar PIN.'); return; }
    var p1 = await pedirPin({ titulo: 'Crie um PIN', sub: TAM + ' números, só para este aparelho', cancelavel: true });
    if (p1 === null) return;
    var p2 = await pedirPin({
      titulo: 'Repita o PIN', sub: 'Para confirmar', cancelavel: true,
      validar: async function (p) { return { ok: p === p1, msg: 'Os PINs não são iguais. Tente de novo.' }; }
    });
    if (p2 === null) return;
    try {
      await guardarPin(p1);
      ctx.aviso('PIN ativado neste aparelho');
    } catch (e) {
      ctx.aviso(e.message);
    }
    ctx.desenharTela();
  }

  async function confirmarAtual(titulo) {
    return pedirPin({ titulo: titulo, sub: 'PIN atual', cancelavel: true, validar: validarAtual });
  }

  async function alterarPin() {
    if ((await confirmarAtual('Alterar PIN')) === null) return;
    await criarPin();
  }

  async function removerPin() {
    if ((await confirmarAtual('Remover PIN')) === null) return;
    apagar(CH_PIN);
    apagar(CH_TENT);
    ctx.aviso('PIN removido deste aparelho');
    ctx.desenharTela();
  }

  // Trava de novo se o app ficou mais de 1 minuto em segundo plano.
  function vigiar() {
    var saiu = 0;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { saiu = Date.now(); return; }
      if (saiu && Date.now() - saiu > 60000 && temPin() && ctx.estado.usuario) bloquear();
      saiu = 0;
    });
  }

  /* ---------- backup automático ---------- */

  function autoLigado() { return ler(CH_AUTO) !== '0'; }

  // Se passaram 7 dias desde o último backup, baixa outro sozinho ao abrir o app.
  async function backupAutomatico() {
    if (!autoLigado()) return false;
    var e = ctx.estado;
    if (!e.lancs.length && !e.relac.length) return false;
    var ultimo = ler(CH_ULT);
    if (ultimo && (Date.now() - new Date(ultimo).getTime()) / 86400000 < 7) return false;
    await ctx.fazerBackup(true);
    return true;
  }

  /* ---------- parte da tela Conta ---------- */

  function secaoHtml() {
    var pin = temPin();
    return '<section class="cartao pilha"><h2 class="sub">Segurança</h2>' +
      '<p class="suave">' + (pin ? 'PIN ligado neste aparelho. O app pede o PIN ao abrir e depois de 1 minuto fora.' : 'Crie um PIN de ' + TAM + ' números para proteger o app neste aparelho.') + '</p>' +
      (pin
        ? '<div class="botoes-duplos"><button type="button" class="botao secundario pequeno" data-acao="pin-alterar">Alterar PIN</button>' +
          '<button type="button" class="botao secundario pequeno" data-acao="pin-remover">Remover PIN</button></div>'
        : '<button type="button" class="botao" data-acao="pin-criar">Criar PIN</button>') +
      '<p class="suave mini">Cada aparelho tem o seu PIN. Ele não substitui a senha da conta.</p></section>' +
      '<section class="cartao pilha"><h2 class="sub">Backup automático</h2>' +
      '<p class="suave">' + (autoLigado() ? 'Ligado: ao abrir o app, se já fazem 7 dias do último backup, um arquivo é baixado sozinho.' : 'Desligado.') + '</p>' +
      '<button type="button" class="botao secundario" data-acao="backup-auto">' + (autoLigado() ? 'Desligar backup automático' : 'Ligar backup automático') + '</button></section>';
  }

  function acao(nome) {
    if (nome === 'pin-criar') { criarPin(); return true; }
    if (nome === 'pin-alterar') { alterarPin(); return true; }
    if (nome === 'pin-remover') { removerPin(); return true; }
    if (nome === 'backup-auto') { gravar(CH_AUTO, autoLigado() ? '0' : '1'); ctx.desenharTela(); return true; }
    return false;
  }

  return { temPin: temPin, bloquear: bloquear, vigiar: vigiar, backupAutomatico: backupAutomatico, secaoHtml: secaoHtml, acao: acao };
};
