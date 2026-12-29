/*
 * APP.JS - desenha as telas e liga tudo (Util + Banco).
 * Etapa 3a: login, resumo do mês, lista de lançamentos, novo lançamento, backup.
 */
(function () {
  'use strict';

  var U = window.Util;
  var B = window.Banco;
  var raiz = document.getElementById('app');

  var estado = {
    usuario: null,
    contas: [],
    lancsConta: [],
    movs: [],
    movsOk: false,
    erroContas: '',
    aba: 'inicio',
    mes: U.primeiroDiaDoMes(U.hojeISO()),
    cats: [],
    regras: [],
    lancs: [],
    anterior: [],
    busca: '',
    selecao: null,
    faturasAbertas: {},
    carregando: false,
    erro: '',
    ocultarLembrete: false,
    form: null,
    pessoas: [],
    cartoes: [],
    acertos: [],
    relac: [],
    recs: [],
    lancsRec: [],
    imp: null
  };
  var T = null;
  var R = null;
  var AN = null;
  var S = null;
  var M = null;
  var CT = null;
  var CD = null;
  var I = null;
  var tokenCarga = 0;
  var avisoTimer = null;

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return U.esc(s); }
  function capitalizar(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /* ---------- ícones ---------- */
  function svg(corpo, tam) {
    tam = tam || 24;
    return '<svg width="' + tam + '" height="' + tam + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + corpo + '</svg>';
  }
  var ICO = {
    casa: svg('<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>'),
    lista: svg('<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>'),
    mais: svg('<path d="M12 5v14M5 12h14"/>', 26),
    menu: svg('<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>'),
    esq: svg('<path d="M14.5 6l-6 6 6 6"/>', 20),
    dir: svg('<path d="M9.5 6l6 6-6 6"/>', 20),
    fechar: svg('<path d="M6 6l12 12M18 6L6 18"/>', 20),
    cartao: svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M7 15h3"/>'),
    pessoas: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 5.3a3 3 0 0 1 0 5.4M18 14c1.8.6 3 2.2 3 5"/>')
  };

  /* ---------- mensagens ---------- */

  function mensagemErro(e) {
    var m = (e && e.message) || String(e);
    if (/failed to fetch|networkerror|load failed/i.test(m)) return 'Sem conexão com a internet. Tente de novo.';
    if (/invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/already registered|already been registered/i.test(m)) return 'Esse e-mail já tem conta. Volte e toque em Entrar.';
    if (/at least 6|weak password|should be at least/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.';
    if (/signups? (not allowed|disabled)|signup is disabled/i.test(m)) return 'O cadastro está desativado no momento. Peça ao Rafael para criar sua conta.';
    if (/rate limit|too many requests|over_email_send_rate_limit/i.test(m)) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
    if (/invalid.*email|unable to validate email/i.test(m)) return 'Esse e-mail não parece válido. Confira e tente de novo.';
    if (/same password|different from the old/i.test(m)) return 'Escolha uma senha diferente da anterior.';
    if (/email not confirmed/i.test(m)) return 'Falta confirmar seu e-mail. Abra o e-mail que enviamos e toque no link de confirmação.';
    if (/duplicate key/i.test(m)) return 'Já existe uma pessoa com esse nome.';
    if (/supabase-indisponivel/.test(m)) return 'Não consegui carregar o serviço de dados. Verifique a internet e recarregue a página.';
    return m;
  }

  function aviso(texto) {
    var el = $('#aviso');
    if (!el) return;
    el.textContent = texto;
    el.className = 'aviso visivel';
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(function () { el.className = 'aviso'; }, 3200);
  }

  function perguntar(titulo, texto, botoes) {
    return new Promise(function (resolve) {
      var d = $('#dlg');
      d.innerHTML = '<form method="dialog"><h2>' + esc(titulo) + '</h2><p>' + esc(texto) + '</p><div class="dlg-botoes">' +
        botoes.map(function (b) {
          return '<button value="' + esc(b.valor) + '" class="botao ' + (b.classe || 'secundario') + '">' + esc(b.rotulo) + '</button>';
        }).join('') + '</div></form>';
      d.returnValue = '';
      d.onclose = function () { resolve(d.returnValue || 'cancelar'); };
      d.showModal();
    });
  }

  function pedirTexto(titulo, rotulo) {
    return new Promise(function (resolve) {
      var d = $('#dlg');
      d.innerHTML = '<form method="dialog"><h2>' + esc(titulo) + '</h2><label for="dlg-texto">' + esc(rotulo) + '</label>' +
        '<input id="dlg-texto" type="text" autocomplete="off"><div class="dlg-botoes">' +
        '<button value="ok" class="botao">Salvar</button><button value="cancelar" class="botao secundario" formnovalidate>Cancelar</button></div></form>';
      d.returnValue = '';
      d.onclose = function () {
        var v = $('#dlg-texto') ? $('#dlg-texto').value.trim() : '';
        resolve(d.returnValue === 'ok' && v ? v : null);
      };
      d.showModal();
      $('#dlg-texto').focus();
    });
  }

  /* ---------- login ---------- */

  function telaEsqueci() {
    raiz.innerHTML =
      '<main class="login"><div class="login-caixa">' +
      '<h1>Finanças</h1><p class="suave">Digite o e-mail da sua conta. Vamos enviar um link para você criar uma senha nova.</p>' +
      '<form id="form-esqueci" novalidate>' +
      '<label for="login-email">E-mail</label>' +
      '<input id="login-email" type="email" autocomplete="username" inputmode="email" required>' +
      '<p id="login-erro" class="erro" role="alert"></p><p id="login-ok" class="suave" role="status"></p>' +
      '<button type="submit" class="botao">Enviar link</button></form>' +
      '<p class="centro margem-sup"><button type="button" class="link" id="login-voltar">Voltar para entrar</button></p>' +
      '</div></main><div id="aviso" class="aviso" role="status" aria-live="polite"></div>';
    $('#login-voltar').addEventListener('click', function () { telaLogin(false); });
    $('#form-esqueci').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var email = $('#login-email').value.trim(), erro = $('#login-erro'), botao = $('#form-esqueci button');
      erro.textContent = '';
      if (!email) { erro.textContent = 'Digite o seu e-mail.'; return; }
      botao.disabled = true; botao.textContent = 'Enviando…';
      try {
        await B.esqueciSenha(email);
        $('#login-ok').textContent = 'Pronto! Se esse e-mail tiver conta, o link chegou na caixa de entrada (olhe também o spam). Ele vale por 1 hora.';
        botao.textContent = 'Enviar de novo'; botao.disabled = false;
      } catch (e) {
        erro.textContent = mensagemErro(e); botao.disabled = false; botao.textContent = 'Enviar link';
      }
    });
  }

  function telaNovaSenha() {
    raiz.innerHTML =
      '<main class="login"><div class="login-caixa">' +
      '<h1>Finanças</h1><p class="suave">Crie a sua senha nova (mínimo 6 caracteres).</p>' +
      '<form id="form-nova" novalidate>' +
      '<label for="nova-senha">Senha nova</label><input id="nova-senha" type="password" autocomplete="new-password" required>' +
      '<label for="nova-senha2">Repita a senha</label><input id="nova-senha2" type="password" autocomplete="new-password" required>' +
      '<p id="login-erro" class="erro" role="alert"></p>' +
      '<button type="submit" class="botao">Salvar senha</button></form></div></main><div id="aviso" class="aviso" role="status" aria-live="polite"></div>';
    $('#form-nova').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var a = $('#nova-senha').value, b = $('#nova-senha2').value, erro = $('#login-erro'), botao = $('#form-nova button');
      erro.textContent = '';
      if (a.length < 6) { erro.textContent = 'A senha precisa ter pelo menos 6 caracteres.'; return; }
      if (a !== b) { erro.textContent = 'As duas senhas não são iguais.'; return; }
      botao.disabled = true; botao.textContent = 'Salvando…';
      try {
        try { await B.novaSenha(a); }
        catch (e1) { if (!/same password|different from the old/i.test((e1 && e1.message) || '')) throw e1; /* é a senha que ela já tem: serve */ }
        try { history.replaceState(null, '', location.pathname); } catch (e2) { /* sem problema */ }
        if (await S.bloquear()) await abrirApp();
      } catch (e) {
        erro.textContent = mensagemErro(e); botao.disabled = false; botao.textContent = 'Salvar senha';
      }
    });
  }

  function telaLogin(criar, aviso0) {
    raiz.innerHTML =
      '<main class="login"><div class="login-caixa">' +
      '<h1>Finanças</h1><p class="suave">' + (criar ? 'Crie sua conta com um e-mail e uma senha (mínimo 6 caracteres). Seus dados ficam só seus.' : 'Entre com o e-mail e a senha que você criou.') + '</p>' +
      (aviso0 ? '<p class="suave" role="status"><strong>' + esc(aviso0) + '</strong></p>' : '') +
      '<form id="form-login" novalidate>' +
      '<label for="login-email">E-mail</label>' +
      '<input id="login-email" type="email" autocomplete="username" inputmode="email" required>' +
      '<label for="login-senha">Senha</label>' +
      '<input id="login-senha" type="password" autocomplete="' + (criar ? 'new-password' : 'current-password') + '" required>' +
      (criar ? '<label for="login-senha2">Repita a senha</label><input id="login-senha2" type="password" autocomplete="new-password" required>' : '') +
      '<p id="login-erro" class="erro" role="alert"></p>' +
      '<button type="submit" class="botao">' + (criar ? 'Criar conta' : 'Entrar') + '</button>' +
      '</form>' +
      (criar ? '' : '<p class="centro"><button type="button" class="link" id="login-esqueci">Esqueci minha senha</button></p>') +
      '<p class="centro margem-sup"><button type="button" class="link" id="login-trocar">' + (criar ? 'Já tenho conta · Entrar' : 'Não tenho conta · Criar conta') + '</button></p>' +
      '</div></main><div id="aviso" class="aviso" role="status" aria-live="polite"></div>';

    $('#login-trocar').addEventListener('click', function () { telaLogin(!criar); });
    if ($('#login-esqueci')) $('#login-esqueci').addEventListener('click', function () { telaEsqueci(); });
    $('#form-login').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var email = $('#login-email').value.trim();
      var senha = $('#login-senha').value;
      var erro = $('#login-erro');
      var botao = $('#form-login button');
      erro.textContent = '';
      if (!email || !senha) { erro.textContent = 'Preencha o e-mail e a senha.'; return; }
      if (criar) {
        if (senha.length < 6) { erro.textContent = 'A senha precisa ter pelo menos 6 caracteres.'; return; }
        if (senha !== $('#login-senha2').value) { erro.textContent = 'As duas senhas não são iguais.'; return; }
      }
      botao.disabled = true;
      botao.textContent = criar ? 'Criando…' : 'Entrando…';
      try {
        var sessao;
        if (criar) {
          sessao = await B.criarConta(email, senha);
          if (!sessao) { telaLogin(false, 'Conta criada! Enviamos um e-mail de confirmação para ' + email + '. Toque no link dele e depois entre aqui.'); return; }
        } else {
          sessao = await B.entrar(email, senha);
        }
        estado.usuario = sessao.user;
        await abrirApp();
      } catch (e) {
        erro.textContent = mensagemErro(e);
        botao.disabled = false;
        botao.textContent = criar ? 'Criar conta' : 'Entrar';
      }
    });
  }

  /* ---------- estrutura principal ---------- */

  function desenharShell() {
    raiz.innerHTML =
      '<div class="app"><main id="tela"></main>' +
      '<nav class="nav" aria-label="Navegação principal">' +
      '<button type="button" class="nav-item" data-acao="aba" data-aba="inicio">' + ICO.casa + 'Início</button>' +
      '<button type="button" class="nav-item" data-acao="aba" data-aba="lancamentos">' + ICO.lista + 'Lançamentos</button>' +
      '<button type="button" class="fab" data-acao="novo" aria-label="Novo lançamento">' + ICO.mais + '</button>' +
      '<button type="button" class="nav-item" data-acao="aba" data-aba="cartoes">' + ICO.cartao + 'Cartões</button>' +
      '<button type="button" class="nav-item" data-acao="aba" data-aba="acertos">' + ICO.pessoas + 'Acertos</button>' +
      '</nav></div><div id="folha"></div><dialog id="dlg"></dialog>' +
      '<div id="aviso" class="aviso" role="status" aria-live="polite"></div>';
  }

  /* ---------- uso sem internet: cópia dos últimos dados vistos ---------- */

  var CH_COPIA = 'financas-copia';
  var CAMPOS_COPIA = ['contas', 'lancsConta', 'movs', 'movsOk', 'cats', 'regras', 'pessoas', 'cartoes', 'acertos', 'recs', 'relac', 'lancsRec', 'lancs', 'anterior', 'mes'];

  function semInternet(e) {
    var m = (e && e.message) || String(e);
    return /failed to fetch|networkerror|load failed|network request failed|sem conexão/i.test(m);
  }

  function salvarCopia() {
    try {
      var c = { quando: new Date().toISOString(), usuario: estado.usuario ? { id: estado.usuario.id, email: estado.usuario.email } : null };
      CAMPOS_COPIA.forEach(function (k) { c[k] = estado[k]; });
      localStorage.setItem(CH_COPIA, JSON.stringify(c));
    } catch (e) { /* sem espaço ou sem armazenamento: o app segue normal, só não abre offline */ }
  }

  function lerCopia() {
    try { var c = JSON.parse(localStorage.getItem(CH_COPIA) || 'null'); return c && c.quando ? c : null; } catch (e) { return null; }
  }

  function apagarCopia() { try { localStorage.removeItem(CH_COPIA); } catch (e) { /* tudo bem */ } }

  // Troca os dados da tela pela última cópia. Devolve false se não existe cópia.
  function usarCopia() {
    var c = lerCopia();
    if (!c) return false;
    CAMPOS_COPIA.forEach(function (k) { if (c[k] !== undefined) estado[k] = c[k]; });
    if (!estado.usuario && c.usuario) estado.usuario = c.usuario;
    estado.offline = c.quando;
    return true;
  }

  function faixaOffline() {
    var q = new Date(estado.offline);
    var quando = q.toLocaleDateString('pt-BR') + ' às ' + q.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return '<div class="nota nota-offline" role="status">Sem internet. Você está vendo os dados de ' + esc(quando) + '. Para lançar ou alterar algo, espere a conexão voltar.</div>';
  }

  async function abrirApp() {
    desenharShell();
    estado.carregando = true;
    estado.erro = '';
    desenharTela();
    try {
      estado.cats = await B.categorias();
      estado.regras = await B.regras();
      estado.pessoas = await B.pessoas();
      estado.cartoes = await B.cartoes();
      estado.acertos = await B.acertos();
      estado.recs = await B.recorrentes();
      await carregarRelacionados();
      await carregarContas();
      estado.offline = '';
      var ajustados = 0;
      try { ajustados = await ajustarCompetencias(); } catch (e) { /* ajuste é um extra: tenta de novo na próxima abertura */ }
      try { await R.gerar(); } catch (e) { /* lançar contas fixas é um extra: o app abre mesmo assim */ }
      await carregarMes();
      salvarCopia();
      try { await S.backupAutomatico(); } catch (e) { /* o aviso de backup na tela Início continua valendo */ }
      if (ajustados) aviso('Ajustei o mês de ' + ajustados + (ajustados === 1 ? ' compra' : ' compras') + ' de cartão para o mês do vencimento da fatura');
    } catch (e) {
      if (semInternet(e) && usarCopia()) { aviso('Sem internet: mostrando os últimos dados'); }
      else estado.erro = mensagemErro(e);
    }
    estado.carregando = false;
    desenharTela();
  }

  async function carregarMes() {
    var meu = ++tokenCarga;
    var ant = U.somarMeses(estado.mes, -1);
    var dados = await B.lancamentos([estado.mes, ant]);
    if (meu !== tokenCarga) return; // chegou resposta velha: ignora
    estado.lancs = dados.filter(function (l) { return l.mes_competencia === estado.mes; });
    estado.anterior = dados.filter(function (l) { return l.mes_competencia === ant; });
  }

  // Contas e lançamentos por conta: se a tabela ainda não existe, o app segue sem a parte de saldo.
  async function carregarContas() {
    try {
      estado.contas = await B.contas();
      estado.lancsConta = estado.contas.length ? await B.lancamentosDeContas() : [];
      estado.erroContas = '';
      try { estado.movs = await B.movimentos(); estado.movsOk = true; }
      catch (e2) { if (semInternet(e2)) throw e2; estado.movs = []; estado.movsOk = false; }
    } catch (e) {
      if (semInternet(e)) throw e;
      estado.contas = []; estado.lancsConta = []; estado.movs = []; estado.movsOk = false;
      estado.erroContas = 'Não consegui abrir as contas: ' + mensagemErro(e);
    }
  }

  function contasAtivas() { return estado.contas.filter(function (c) { return c.ativo !== false; }); }
  function contaPadrao() { var l = contasAtivas(); return (l.filter(function (c) { return c.padrao; })[0] || l[0] || {}).id || null; }

  async function carregarRelacionados() {
    estado.relac = await B.lancamentosRelacionados();
    estado.lancsRec = await B.lancamentosRecorrentes();
  }

  // Compras de cartão contam no mês em que a fatura vence. Corrige os lançamentos antigos que ainda estão no mês da compra.
  async function ajustarCompetencias() {
    var mudar = [];
    estado.relac.forEach(function (l) {
      if (!l.cartao_id || l.recorrente_id) return;
      var mes = U.competenciaCartao(l.data, cartaoPorId(l.cartao_id));
      if (mes !== l.mes_competencia) mudar.push({ l: l, mes: mes });
    });
    for (var i = 0; i < mudar.length; i += 10) {
      await Promise.all(mudar.slice(i, i + 10).map(function (x) {
        return B.atualizar(x.l.id, { mes_competencia: x.mes }).then(function () { x.l.mes_competencia = x.mes; });
      }));
    }
    return mudar.length;
  }

  async function recarregar() {
    estado.carregando = true;
    estado.erro = '';
    desenharTela();
    try { await carregarMes(); await carregarRelacionados(); await carregarContas(); estado.offline = ''; salvarCopia(); } catch (e) { estado.erro = mensagemErro(e); }
    estado.carregando = false;
    desenharTela();
  }

  function catNome(id) {
    var c = estado.cats.filter(function (x) { return x.id === id; })[0];
    return c ? c.nome : 'Sem categoria';
  }

  /* ---------- telas ---------- */

  function cabecalhoMes(titulo) {
    return '<header class="topo"><div><div class="suave pequeno">' + esc(titulo) + '</div>' +
      '<h1 class="titulo-mes">' + esc(capitalizar(U.nomeDoMes(estado.mes))) + '</h1></div>' +
      '<div class="topo-botoes">' +
      '<button type="button" class="redondo" data-acao="mes-ant" aria-label="Mês anterior">' + ICO.esq + '</button>' +
      '<button type="button" class="redondo" data-acao="mes-prox" aria-label="Próximo mês">' + ICO.dir + '</button>' +
      '</div></header>';
  }

  function textoVariacao(v, tipo) {
    if (v === null) return estado.anterior.length ? '' : 'Sem dados do mês anterior';
    var mes = U.soNomeDoMes(U.somarMeses(estado.mes, -1));
    if (v === 0) return 'Igual a ' + mes;
    return Math.abs(v) + '% ' + (v > 0 ? 'a mais' : 'a menos') + ' que em ' + mes;
  }

  function lembreteBackup() {
    if (estado.ocultarLembrete || !estado.lancs.length) return '';
    var ultimo = null;
    try { ultimo = localStorage.getItem('financas-ultimo-backup'); } catch (e) { ultimo = null; }
    if (ultimo) {
      var dias = (Date.now() - new Date(ultimo).getTime()) / 86400000;
      if (dias < 30) return '';
    }
    return '<section class="lembrete"><div><strong>Hora de um backup</strong><br><span class="pequeno">Salve uma cópia dos seus dados em um arquivo. Leva 5 segundos.</span></div>' +
      '<div class="lembrete-botoes"><button type="button" class="botao pequeno-botao" data-acao="backup">Fazer backup</button>' +
      '<button type="button" class="botao secundario pequeno-botao" data-acao="ocultar-lembrete">Agora não</button></div></section>';
  }

  function telaInicio() {
    var r = U.resumo(estado.lancs, estado.anterior);
    var html = cabecalhoMes('Resumo do mês');

    // Empréstimos e pagamentos avulsos mexem no dinheiro do mês, mas não são receita nem despesa.
    var ajuste = 0;
    estado.acertos.forEach(function (m) {
      if (m.lancamento_id || U.primeiroDiaDoMes(m.data) !== estado.mes) return;
      var c = Math.round(Number(m.valor) * 100);
      ajuste += (m.tipo === 'emprestimo_recebido' || m.tipo === 'pagamento_recebido') ? c : -c;
    });
    var saldo = Math.round(r.saldo * 100 + ajuste) / 100;

    html += '<section class="hero"><div><div class="hero-suave">Saldo do mês</div>' +
      '<div class="hero-valor">' + esc(U.formatarBRL(saldo)) + '</div>' +
      (ajuste ? '<div class="hero-suave pequeno">Inclui ' + esc(ajuste > 0 ? '+ ' : '− ') + esc(U.formatarBRL(Math.abs(ajuste) / 100)) + ' de empréstimos e pagamentos</div>' : '') +
      '</div>';
    if (r.comprometido !== null) {
      html += '<div><div class="hero-linha"><span class="hero-suave">Renda comprometida</span><strong>' + r.comprometido + '%</strong></div>' +
        '<div class="trilha-hero" aria-hidden="true"><div class="barra-hero" style="width:' + Math.min(100, r.comprometido) + '%"></div></div></div>';
    } else {
      html += '<div class="hero-suave">Lance uma receita para ver quanto da renda está comprometida.</div>';
    }
    html += '</section>';
    html += CT.cartaoInicio();

    html += '<div class="duas-colunas">' +
      '<section class="cartao"><div class="suave pequeno">Receitas</div><div class="valor-medio positivo">+ ' + esc(U.formatarBRL(r.receitas)) + '</div>' +
      '<div class="suave mini">' + esc(textoVariacao(r.variacaoReceitas, 'receita')) + '</div></section>' +
      '<section class="cartao"><div class="suave pequeno">Despesas</div><div class="valor-medio negativo">− ' + esc(U.formatarBRL(r.despesas)) + '</div>' +
      '<div class="suave mini">' + esc(textoVariacao(r.variacaoDespesas, 'despesa')) + '</div></section></div>';

    html += R.faixaReceber();
    html += T.faixaAcertos();
    html += lembreteBackup();

    html += '<section class="cartao"><h2 class="sub">Principais categorias</h2>';
    if (!r.porCategoria.length) {
      html += '<p class="suave">Nenhuma despesa neste mês ainda. Toque no + para lançar.</p>';
    } else {
      var maior = r.porCategoria[0].total || 1;
      html += r.porCategoria.slice(0, 6).map(function (c) {
        return '<div class="cat-linha"><div class="cat-topo"><span>' + esc(catNome(c.categoria_id)) + '</span><strong>' + esc(U.formatarBRL(c.total)) + '</strong></div>' +
          '<div class="trilha" aria-hidden="true"><div class="barra" style="width:' + Math.max(3, Math.round((c.total / maior) * 100)) + '%"></div></div></div>';
      }).join('');
    }
    html += '</section>';

    if (estado.lancs.length) {
      html += '<section class="cartao"><div class="topo-secao"><h2 class="sub">Últimos lançamentos</h2>' +
        '<button type="button" class="link" data-acao="aba" data-aba="lancamentos">Ver todos</button></div>' +
        '<div class="lista">' + estado.lancs.slice(0, 5).map(itemLancamento).join('') + '</div></section>';
    }
    html += '<div class="links-fim"><button type="button" class="link" data-acao="abrir-analises">Análises</button>' +
      '<button type="button" class="link" data-acao="abrir-metas">Metas</button>' +
      '<button type="button" class="link" data-acao="abrir-cadastros">Cadastros</button>' +
      '<button type="button" class="link" data-acao="aba" data-aba="contas">Contas fixas</button>' +
      '<button type="button" class="link link-conta" data-acao="aba" data-aba="mais">Conta e backup</button></div>';
    return html;
  }

  function itemLancamento(l) {
    var sub = catNome(l.categoria_id) + ' · ' + U.dataCurta(l.data);
    if (l.parcelas_total > 1) sub += ' · parcela ' + l.parcela_numero + '/' + l.parcelas_total;
    var cartao = l.cartao_id ? estado.cartoes.filter(function (c) { return c.id === l.cartao_id; })[0] : null;
    if (cartao) {
      sub += ' · ' + cartao.nome;
      if (!cartao.dono_id && l.data.slice(0, 7) !== l.mes_competencia.slice(0, 7)) sub += ' (paga em ' + U.soNomeDoMes(l.mes_competencia).slice(0, 3).toLowerCase() + ')';
    }
    var pessoa = l.pessoa_id ? estado.pessoas.filter(function (p) { return p.id === l.pessoa_id; })[0] : null;
    if (pessoa) sub += ' · de ' + pessoa.nome;
    var sinal = l.tipo === 'receita' ? '+ ' : '− ';
    return '<button type="button" class="item" data-acao="editar" data-id="' + esc(l.id) + '">' +
      '<span class="item-esq"><span class="item-desc">' + esc(l.descricao) + '</span><span class="item-sub">' + esc(sub) + '</span></span>' +
      '<span class="item-valor ' + (l.tipo === 'receita' ? 'positivo' : 'negativo') + '">' + sinal + esc(U.formatarBRL(l.valor)) + '</span></button>';
  }

  var filtro = { pessoa: '', cartao: '', conta: '', cat: '', min: '', max: '' };
  function filtroAtivo() { return !!(filtro.pessoa || filtro.cartao || filtro.conta || filtro.cat || filtro.min || filtro.max); }

  function listaFiltrada() {
    var termo = U.semAcento(estado.busca).trim();
    var min = filtro.min ? U.lerValor(filtro.min) : null, max = filtro.max ? U.lerValor(filtro.max) : null;
    return estado.lancs.filter(function (l) {
      if (filtro.pessoa === '__eu') { if (l.pessoa_id) return false; }
      else if (filtro.pessoa && l.pessoa_id !== filtro.pessoa) return false;
      if (filtro.cartao && l.cartao_id !== filtro.cartao) return false;
      if (filtro.conta && l.conta_id !== filtro.conta) return false;
      if (filtro.cat && l.categoria_id !== filtro.cat) return false;
      if (min !== null && min > 0 && Number(l.valor) < min) return false;
      if (max !== null && max > 0 && Number(l.valor) > max) return false;
      if (!termo) return true;
      return U.semAcento(l.descricao).indexOf(termo) !== -1 || U.semAcento(catNome(l.categoria_id)).indexOf(termo) !== -1;
    });
  }

  function opcoesFiltro(lista, atual, rotulo) {
    return '<option value="">' + rotulo + '</option>' + lista.map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (x.id === atual ? ' selected' : '') + '>' + esc(x.nome) + '</option>';
    }).join('');
  }

  function htmlFiltros() {
    return '<details class="filtros"' + (filtroAtivo() ? ' open' : '') + '><summary>Filtros' + (filtroAtivo() ? ' (ativos)' : '') + '</summary><div class="form-campos">' +
      '<div><label for="fl-pessoa">Pessoa</label><select id="fl-pessoa">' + opcoesFiltro(estado.pessoas, filtro.pessoa, 'Todas').replace('</option>', '</option><option value="__eu"' + (filtro.pessoa === '__eu' ? ' selected' : '') + '>Eu (minhas)</option>') + '</select></div>' +
      '<div><label for="fl-cartao">Cartão</label><select id="fl-cartao">' + opcoesFiltro(estado.cartoes, filtro.cartao, 'Todos') + '</select></div>' +
      (estado.contas.length ? '<div><label for="fl-conta">Conta</label><select id="fl-conta">' + opcoesFiltro(estado.contas, filtro.conta, 'Todas') + '</select></div>' : '') +
      '<div><label for="fl-cat">Categoria</label><select id="fl-cat">' + opcoesFiltro(estado.cats, filtro.cat, 'Todas') + '</select></div>' +
      '<div class="duas-colunas"><div><label for="fl-min">Valor mínimo</label><input id="fl-min" type="text" inputmode="decimal" value="' + esc(filtro.min) + '" placeholder="0,00"></div>' +
      '<div><label for="fl-max">Valor máximo</label><input id="fl-max" type="text" inputmode="decimal" value="' + esc(filtro.max) + '" placeholder="sem limite"></div></div>' +
      '<button type="button" class="botao secundario pequeno" data-acao="limpar-filtros">Limpar filtros</button></div></details>';
  }

  function resumoFiltro() {
    if (!filtroAtivo()) return '';
    var l = listaFiltrada(), rec = 0, des = 0;
    l.forEach(function (x) { if (x.tipo === 'receita') rec += Number(x.valor); else des += Number(x.valor); });
    return '<p class="suave pequeno">' + l.length + ' lançamentos · entradas ' + U.formatarBRL(rec) + ' · saídas ' + U.formatarBRL(des) + '</p>';
  }

  function itemSelecao(l) {
    var marcado = !!estado.selecao[l.id];
    var cartao = l.cartao_id ? estado.cartoes.filter(function (c) { return c.id === l.cartao_id; })[0] : null;
    var sub = catNome(l.categoria_id) + ' · ' + U.dataCurta(l.data) + (cartao ? ' · ' + cartao.nome : '');
    return '<button type="button" class="item item-sel' + (marcado ? ' marcado' : '') + '" role="checkbox" aria-checked="' + marcado + '" data-acao="sel-item" data-id="' + esc(l.id) + '">' +
      '<span class="caixa-sel" aria-hidden="true">' + (marcado ? '✓' : '') + '</span>' +
      '<span class="item-esq"><span class="item-desc">' + esc(l.descricao) + '</span><span class="item-sub">' + esc(sub) + '</span></span>' +
      '<span class="item-valor ' + (l.tipo === 'receita' ? 'positivo' : 'negativo') + '">' + (l.tipo === 'receita' ? '+ ' : '− ') + esc(U.formatarBRL(l.valor)) + '</span></button>';
  }

  function htmlLista() {
    var lista = listaFiltrada();
    if (!estado.lancs.length) return '<p class="vazio">Nenhum lançamento neste mês. Toque no + para começar.</p>';
    if (!lista.length) return '<p class="vazio">Nada encontrado para essa busca.</p>';
    return '<div class="lista cartao">' + lista.map(estado.selecao ? itemSelecao : function (l) { return itemLancamento(l); }).join('') + '</div>';
  }

  function idsSelecionados() { return Object.keys(estado.selecao || {}).filter(function (k) { return estado.selecao[k]; }); }

  function htmlBarraSel() {
    if (!estado.selecao) {
      return estado.lancs.length ? '<button type="button" class="botao secundario pequeno" data-acao="sel-iniciar">Selecionar vários para excluir</button>' : '';
    }
    var n = idsSelecionados().length;
    return '<div class="barra-sel"><span class="barra-sel-n">' + n + (n === 1 ? ' selecionado' : ' selecionados') + '</span>' +
      '<button type="button" class="botao secundario pequeno" data-acao="sel-todos">Todos da lista</button>' +
      '<button type="button" class="botao perigo pequeno" data-acao="sel-excluir"' + (n ? '' : ' disabled') + '>Excluir</button>' +
      '<button type="button" class="botao secundario pequeno" data-acao="sel-cancelar">Cancelar</button></div>';
  }

  function redesenharSel() {
    $('#lista').innerHTML = htmlLista();
    $('#barra-sel').innerHTML = htmlBarraSel();
  }

  async function excluirSelecionados() {
    var ids = idsSelecionados();
    if (!ids.length) return;
    var porId = {};
    estado.lancs.forEach(function (l) { porId[l.id] = l; });
    var fixas = ids.filter(function (id) { return porId[id] && porId[id].recorrente_id; }).length;
    var texto = 'Excluir ' + ids.length + (ids.length === 1 ? ' lançamento' : ' lançamentos') + '? Isso não pode ser desfeito.' +
      (fixas ? ' Atenção: ' + fixas + (fixas === 1 ? ' vem' : ' vêm') + ' de conta fixa e pode(m) voltar a aparecer no mês atual.' : '') +
      ' Parcelas: só as marcadas são excluídas.';
    var escolha = await perguntar('Excluir selecionados', texto, [
      { rotulo: 'Excluir ' + ids.length, valor: 'sim', classe: 'perigo' },
      { rotulo: 'Cancelar', valor: 'cancelar', classe: 'secundario' }
    ]);
    if (escolha !== 'sim') return;
    try {
      await B.excluirVarios(ids);
      estado.selecao = null;
      await recarregar();
      aviso(ids.length + (ids.length === 1 ? ' lançamento excluído' : ' lançamentos excluídos'));
    } catch (e) { aviso(mensagemErro(e)); }
  }

  function telaLancamentos() {
    return cabecalhoMes('Histórico') +
      '<div><label for="busca" class="so-leitor">Buscar lançamento</label>' +
      '<input id="busca" type="search" placeholder="Buscar por descrição ou categoria" value="' + esc(estado.busca) + '"></div>' +
      htmlFiltros() + '<div id="resumo-filtro">' + resumoFiltro() + '</div>' +
      '<div id="barra-sel">' + htmlBarraSel() + '</div>' +
      '<div id="lista">' + htmlLista() + '</div>';
  }

  function telaMais() {
    var ultimo = '';
    try { ultimo = localStorage.getItem('financas-ultimo-backup') || ''; } catch (e) { ultimo = ''; }
    var textoBackup = ultimo ? 'Último backup: ' + new Date(ultimo).toLocaleDateString('pt-BR') : 'Você ainda não fez nenhum backup neste aparelho.';
    return '<header class="topo"><div><div class="suave pequeno">Conta e dados</div><h1 class="titulo-mes">Conta</h1></div>' +
      '<div class="topo-botoes"><button type="button" class="redondo" data-acao="aba" data-aba="inicio" aria-label="Voltar ao início">' + ICO.esq + '</button></div></header>' +
      '<section class="cartao"><h2 class="sub">Conectado como</h2><p>' + esc(estado.usuario ? estado.usuario.email : '') + '</p></section>' +
      '<section class="cartao"><h2 class="sub">Backup dos dados</h2>' +
      '<p class="suave">Baixa um arquivo com todos os seus dados. Guarde no Google Drive ou no e-mail.</p>' +
      '<p class="suave pequeno">' + esc(textoBackup) + '</p>' +
      '<button type="button" class="botao" data-acao="backup">Baixar backup (.json)</button></section>' +
      S.secaoHtml() +
      '<section class="cartao"><button type="button" class="botao secundario" data-acao="sair">Sair da conta</button></section>' +
      '<p class="suave mini centro">Versão 24 · funciona sem internet.</p>';
  }

  function desenharTela() {
    var tela = $('#tela');
    if (!tela) return;
    document.querySelectorAll('.nav-item').forEach(function (b) {
      var ativo = b.getAttribute('data-aba') === estado.aba;
      b.classList.toggle('ativo', ativo);
      if (ativo) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });

    if (estado.carregando) { tela.innerHTML = '<p class="vazio" role="status">Carregando…</p>'; return; }
    if (estado.erro) {
      tela.innerHTML = '<div class="cartao"><p class="erro" role="alert">' + esc(estado.erro) + '</p>' +
        '<button type="button" class="botao" data-acao="tentar-de-novo">Tentar de novo</button></div>';
      return;
    }
    if (estado.aba === 'lancamentos') tela.innerHTML = telaLancamentos();
    else if (estado.aba === 'cartoes') tela.innerHTML = T.telaCartoes();
    else if (estado.aba === 'acertos') tela.innerHTML = T.telaAcertos();
    else if (estado.aba === 'importar') tela.innerHTML = I.tela();
    else if (estado.aba === 'analises') tela.innerHTML = AN.tela();
    else if (estado.aba === 'metas') tela.innerHTML = M.tela();
    else if (estado.aba === 'saldos') tela.innerHTML = CT.tela();
    else if (estado.aba === 'cadastros') tela.innerHTML = CD.tela();
    else if (estado.aba === 'contas') tela.innerHTML = R.telaContas();
    else if (estado.aba === 'mais') tela.innerHTML = telaMais();
    else tela.innerHTML = telaInicio();

    if (estado.offline) tela.insertAdjacentHTML('afterbegin', faixaOffline());
    if (estado.aba === 'importar') I.ligar();

    var chaves = { 'fl-pessoa': 'pessoa', 'fl-cartao': 'cartao', 'fl-conta': 'conta', 'fl-cat': 'cat', 'fl-min': 'min', 'fl-max': 'max' };
    Object.keys(chaves).forEach(function (id) {
      var el = $('#' + id);
      if (el) el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', function () {
        filtro[chaves[id]] = el.value;
        $('#lista').innerHTML = htmlLista();
        $('#resumo-filtro').innerHTML = resumoFiltro();
      });
    });
    var fap = $('#f-ac-pessoa');
    if (fap) fap.addEventListener('change', function () { estado.filtroAcerto = fap.value; desenharTela(); });
    var busca = $('#busca');
    if (busca) {
      busca.addEventListener('input', function () {
        estado.busca = busca.value;
        $('#lista').innerHTML = htmlLista();
      });
    }
  }

  /* ---------- folha de lançamento (novo e editar) ---------- */

  var PARCELAS_RAPIDAS = [1, 2, 3, 6, 10];

  function abrirFolha(lanc) {
    var editando = !!lanc;
    var hoje = U.hojeISO();
    estado.form = {
      modo: editando ? 'editar' : 'novo',
      lanc: lanc || null,
      tipo: editando ? lanc.tipo : 'despesa',
      parcelas: 1,
      data: editando ? lanc.data : hoje,
      catId: editando ? lanc.categoria_id : null,
      sugeridaId: null,
      cartaoId: editando ? (lanc.cartao_id || null) : null,
      contaId: editando ? (lanc.conta_id || null) : contaPadrao(),
      pessoaId: editando ? (lanc.pessoa_id || null) : null,
      divisoes: [],
      primeira: '',
      dirty: { desc: editando, valor: editando, cat: editando, data: editando, parc: false, cartao: editando, quem: editando }
    };
    var f = estado.form;

    var freq = editando ? [] : U.frequentes(estado.lancs.concat(estado.anterior));
    var html =
      '<div class="folha-fundo" data-acao="fechar-folha"></div>' +
      '<section class="folha" role="dialog" aria-modal="true" aria-labelledby="tit-folha">' +
      '<header class="folha-topo"><button type="button" class="redondo" data-acao="fechar-folha" aria-label="Fechar">' + ICO.fechar + '</button>' +
      '<h2 id="tit-folha">' + (editando ? 'Editar lançamento' : 'Novo lançamento') + '</h2></header>' +
      '<div class="segmento" role="group" aria-label="Tipo">' +
      '<button type="button" class="seg" data-tipo="despesa">Despesa</button>' +
      '<button type="button" class="seg" data-tipo="receita">Receita</button></div>';

    if (!editando) {
      html += '<div><label for="f-texto">Escreva como você falaria</label>' +
        '<input id="f-texto" type="text" autocomplete="off" placeholder="ex.: mercado 87,50">' +
        '<p class="suave mini">O app separa descrição e valor sozinho. Dica: escreva "3x" para parcelar e "ontem" para mudar a data.</p></div>';
      if (freq.length) {
        html += '<div><div class="suave pequeno rotulo">Gastos frequentes</div><div class="chips">' +
          freq.map(function (x, i) {
            return '<button type="button" class="chip" data-freq="' + i + '">' + esc(x.descricao) + '</button>';
          }).join('') + '</div></div>';
      }
    } else if (lanc.parcelas_total > 1) {
      html += '<p class="aviso-parcela">Parcela ' + lanc.parcela_numero + ' de ' + lanc.parcelas_total + '. As alterações valem só para esta parcela.</p>';
    }

    html += '<section class="cartao form-campos">' +
      '<div><label for="f-desc">Descrição</label><input id="f-desc" type="text" autocomplete="off"></div>' +
      '<div><label for="f-valor">' + (editando ? 'Valor (R$)' : 'Valor total (R$)') + '</label><input id="f-valor" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00"></div>' +
      '<div><label for="f-cat">Categoria</label><select id="f-cat"></select><p id="f-dica" class="suave mini"></p></div>' +
      '<div><div class="suave pequeno rotulo">Data</div><div class="chips" id="f-datachips"></div>' +
      '<label for="f-data" class="so-leitor">Escolher outra data</label><input id="f-data" type="date"></div>' +
      '<div id="f-extra" class="form-campos"></div>';
    if (!editando) {
      html += '<div><div class="suave pequeno rotulo">Parcelas</div><div class="chips" id="f-parcelas"></div><p id="f-previa" class="previa" aria-live="polite"></p>' +
        '<div id="f-primeira-caixa" hidden><label for="f-primeira">Valor da 1ª parcela (opcional)</label><input id="f-primeira" type="text" inputmode="decimal" autocomplete="off" placeholder="igual às outras">' +
        '<p class="suave mini">As outras parcelas dividem o que sobra do valor total.</p></div></div>';
    }
    html += '</section><p id="f-erro" class="erro" role="alert"></p>' +
      '<div class="folha-rodape">' +
      (editando ? '<button type="button" class="botao perigo" id="f-excluir">Excluir</button>' : '') +
      '<button type="button" class="botao" id="f-salvar">' + (editando ? 'Salvar alterações' : 'Salvar') + '</button></div></section>';

    $('#folha').innerHTML = html;
    document.body.classList.add('folha-aberta');

    if (editando) {
      $('#f-desc').value = lanc.descricao;
      $('#f-valor').value = U.formatarNumero(lanc.valor);
    }
    $('#f-data').value = f.data;
    pintarTipo();
    pintarCategorias();
    pintarDatas();
    pintarParcelas();
    pintarExtra();
    atualizarPrevia();

    var folha = $('#folha');
    $('#f-salvar').addEventListener('click', salvarForm);
    if (editando) $('#f-excluir').addEventListener('click', excluirForm);

    folha.querySelectorAll('.seg').forEach(function (b) {
      b.addEventListener('click', function () {
        f.tipo = b.getAttribute('data-tipo');
        f.dirty.cat = false;
        f.catId = null;
        pintarTipo();
        pintarCategorias();
        pintarExtra();
      });
    });

    if (!editando) {
      $('#f-texto').addEventListener('input', aoDigitarTexto);
      folha.querySelectorAll('[data-freq]').forEach(function (b) {
        b.addEventListener('click', function () {
          var item = freq[Number(b.getAttribute('data-freq'))];
          var campo = $('#f-texto');
          campo.value = item.descricao + ' ' + U.formatarNumero(item.valor);
          aoDigitarTexto();
          campo.focus();
        });
      });
      $('#f-parcelas').addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-p]');
        if (!b) return;
        f.parcelas = Number(b.getAttribute('data-p'));
        f.dirty.parc = true;
        pintarParcelas();
        atualizarPrevia();
      });
      $('#f-texto').focus();
    } else {
      $('#f-desc').focus();
    }

    $('#f-desc').addEventListener('input', function () {
      f.dirty.desc = true;
      atualizarSugestao();
    });
    $('#f-valor').addEventListener('input', function () {
      f.dirty.valor = true;
      atualizarPrevia();
    });
    $('#f-cat').addEventListener('change', function () {
      f.dirty.cat = true;
      f.catId = $('#f-cat').value || null;
      $('#f-dica').textContent = '';
    });
    $('#f-data').addEventListener('change', function () {
      if (U.dataValida($('#f-data').value)) {
        f.data = $('#f-data').value;
        f.dirty.data = true;
        pintarDatas();
      }
    });
    $('#f-extra').addEventListener('change', function (ev) {
      if (ev.target.id === 'f-conta') { f.contaId = ev.target.value || null; return; }
      if (ev.target.id !== 'f-cartao') return;
      f.cartaoId = ev.target.value || null;
      f.dirty.cartao = true;
      var c = cartaoPorId(f.cartaoId);
      if (c && c.dono_id) { f.pessoaId = null; f.dirty.quem = true; }
      pintarExtra();
    });
    $('#f-extra').addEventListener('click', function (ev) {
      var d = ev.target.closest('[data-div]');
      if (!d) return;
      var id = d.getAttribute('data-div');
      if (!id) f.divisoes = [];
      else if (f.divisoes.some(function (x) { return x.id === id; })) f.divisoes = f.divisoes.filter(function (x) { return x.id !== id; });
      else f.divisoes.push({ id: id, pct: 0 });
      igualarDivisao();
      pintarExtra();
    });
    $('#f-extra').addEventListener('input', function (ev) {
      var idp = ev.target.getAttribute('data-pct');
      if (!idp) return;
      var n = Number(String(ev.target.value).replace(',', '.'));
      f.divisoes.forEach(function (x) { if (x.id === idp) x.pct = isNaN(n) ? 0 : n; });
      atualizarDivisao();
    });
    $('#f-valor').addEventListener('input', atualizarDivisao);
    if ($('#f-primeira')) $('#f-primeira').addEventListener('input', function () { f.primeira = this.value; atualizarPrevia(); });
    $('#f-extra').addEventListener('click', async function (ev) {
      var b = ev.target.closest('[data-quem]');
      if (!b) return;
      var v = b.getAttribute('data-quem');
      f.dirty.quem = true;
      if (v === '__nova') {
        var nome = await pedirTexto('Nova pessoa', 'Nome');
        if (!nome) return;
        try {
          var nova = await B.inserirPessoa(nome);
          estado.pessoas = await B.pessoas();
          f.pessoaId = nova.id;
        } catch (e) { $('#f-erro').textContent = mensagemErro(e); }
      } else {
        f.pessoaId = v || null;
        if (f.pessoaId) f.divisoes = [];
      }
      pintarExtra();
    });
    $('#f-datachips').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-dias]');
      if (!b) return;
      f.data = U.somarDias(U.hojeISO(), Number(b.getAttribute('data-dias')));
      f.dirty.data = true;
      $('#f-data').value = f.data;
      pintarDatas();
    });
  }

  function fecharFolha() {
    $('#folha').innerHTML = '';
    document.body.classList.remove('folha-aberta');
    estado.form = null;
  }

  function cartaoPorId(id) {
    return id ? estado.cartoes.filter(function (c) { return c.id === id; })[0] || null : null;
  }

  function cartoesAtivos() {
    return estado.cartoes.filter(function (c) { return c.ativo !== false; });
  }

  // Campos "Cartão" e "De quem é a compra?" (só para despesas).
  function pintarExtra() {
    var f = estado.form;
    var caixa = $('#f-extra');
    if (!caixa) return;
    if (f.tipo !== 'despesa') {
      // Receita pode ser a devolução (estorno) de uma compra no seu cartão: ela abate da fatura em vez de contar como renda.
      f.pessoaId = null;
      f.divisoes = [];
      var meus = cartoesAtivos().filter(function (c) { return !c.dono_id; });
      var escolhido = cartaoPorId(f.cartaoId);
      if (!escolhido || escolhido.dono_id) f.cartaoId = null;
      if (!meus.length) { caixa.innerHTML = htmlConta(); ligarConta(); return; }
      caixa.innerHTML = '<div><label for="f-cartao">Foi devolução (estorno) em um cartão?</label><select id="f-cartao"><option value="">Não, é dinheiro que recebi</option>' +
        meus.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.nome) + '</option>'; }).join('') + '</select>' +
        '<p class="suave mini">Se escolher o cartão, o valor abate da fatura e das suas despesas, e não conta como receita.</p></div>';
      $('#f-cartao').value = f.cartaoId || '';
      caixa.insertAdjacentHTML('beforeend', htmlConta());
      ligarConta();
      return;
    }
    var lista = cartoesAtivos();
    var atual = cartaoPorId(f.cartaoId);
    if (atual && lista.indexOf(atual) === -1) lista.push(atual);
    var html = '';
    if (lista.length) {
      html += '<div><label for="f-cartao">Cartão</label><select id="f-cartao"><option value="">Sem cartão (dinheiro, Pix, débito)</option>' +
        lista.map(function (c) {
          var dono = c.dono_id ? estado.pessoas.filter(function (p) { return p.id === c.dono_id; })[0] : null;
          return '<option value="' + esc(c.id) + '">' + esc(c.nome) + (dono ? ' (de ' + esc(dono.nome) + ')' : '') + '</option>';
        }).join('') + '</select></div>';
    }
    if (!(atual && atual.dono_id)) {
      html += '<div><div class="suave pequeno rotulo">De quem é a compra?</div><div class="chips">' +
        '<button type="button" class="chip" data-quem="" aria-pressed="' + (!f.pessoaId) + '">Minha</button>' +
        estado.pessoas.map(function (p) {
          return '<button type="button" class="chip" data-quem="' + esc(p.id) + '" aria-pressed="' + (f.pessoaId === p.id) + '">' + esc(p.nome) + '</button>';
        }).join('') +
        '<button type="button" class="chip" data-quem="__nova">+ Outra pessoa</button></div>' +
        (f.pessoaId ? '<p class="suave mini">Essa compra não entra nas suas despesas; ela vira um acerto a receber.</p>' : '') + '</div>';
      if (!f.pessoaId && f.modo !== 'editar' && estado.pessoas.length) {
        html += '<div><div class="suave pequeno rotulo">Dividir a compra com alguém? (pode marcar várias pessoas)</div><div class="chips">' +
          '<button type="button" class="chip" data-div="" aria-pressed="' + (!f.divisoes.length) + '">Não</button>' +
          estado.pessoas.map(function (p) {
            return '<button type="button" class="chip" data-div="' + esc(p.id) + '" aria-pressed="' + f.divisoes.some(function (x) { return x.id === p.id; }) + '">' + esc(p.nome) + '</button>';
          }).join('') + '</div>' +
          (f.divisoes.length ? f.divisoes.map(function (x) {
            var p = estado.pessoas.filter(function (q) { return q.id === x.id; })[0];
            return '<div class="margem-sup"><label for="f-pct-' + esc(x.id) + '">Parte de ' + esc(p ? p.nome : '') + ' (%)</label><input id="f-pct-' + esc(x.id) + '" data-pct="' + esc(x.id) + '" type="text" inputmode="decimal" autocomplete="off" value="' + esc(String(x.pct).replace('.', ',')) + '"></div>';
          }).join('') + '<p id="f-divprev" class="suave mini"></p>' : '') + '</div>';
      }
    }
    caixa.innerHTML = html + htmlConta();
    atualizarDivisao();
    var sel = $('#f-cartao');
    if (sel) sel.value = f.cartaoId || '';
    ligarConta();
  }

  // "Em qual conta?": só aparece quando não é compra no cartão (no cartão o dinheiro só sai quando a fatura é paga).
  function htmlConta() {
    var f = estado.form;
    var lista = contasAtivas();
    var atual = estado.contas.filter(function (c) { return c.id === f.contaId; })[0];
    if (atual && lista.indexOf(atual) === -1) lista.push(atual);
    if (!lista.length || f.cartaoId) return '';
    return '<div><label for="f-conta">' + (f.tipo === 'receita' ? 'Entrou em qual conta?' : 'Saiu de qual conta?') + '</label><select id="f-conta"><option value="">Nenhuma (não mexe em saldo)</option>' +
      lista.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.nome) + '</option>'; }).join('') + '</select></div>';
  }
  function ligarConta() {
    var s = $('#f-conta');
    if (s) s.value = estado.form.contaId || '';
  }

  // "Você: R$ 50,00 · Amanda: R$ 50,00" enquanto digita.
  // Divide em partes iguais entre você e quem foi marcado (100 / (pessoas + você)); depois dá para ajustar cada parte.
  function igualarDivisao() {
    var f = estado.form, k = f.divisoes.length;
    if (!k) return;
    var cada = Math.floor(10000 / (k + 1)) / 100;
    f.divisoes.forEach(function (x) { x.pct = cada; });
  }

  function atualizarDivisao() {
    var f = estado.form;
    var alvo = $('#f-divprev');
    if (!alvo || !f.divisoes.length) return;
    var v = U.lerValor($('#f-valor').value);
    if (!(v > 0)) { alvo.textContent = 'Digite o valor da compra para ver quanto fica para cada um.'; return; }
    var r = U.partirVarios(v, f.divisoes);
    alvo.textContent = 'Você: ' + U.formatarBRL(r.meu) + ' · ' + r.partes.map(function (x) {
      var p = estado.pessoas.filter(function (q) { return q.id === x.id; })[0];
      return (p ? p.nome : '?') + ': ' + U.formatarBRL(x.valor);
    }).join(' · ') + (f.parcelas > 1 ? ' (valor total, antes de parcelar)' : '');
  }

  function pintarTipo() {
    var f = estado.form;
    document.querySelectorAll('#folha .seg').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-tipo') === f.tipo ? 'true' : 'false');
    });
  }

  function pintarCategorias() {
    var f = estado.form;
    var sel = $('#f-cat');
    var lista = estado.cats.filter(function (c) { return c.tipo === f.tipo; });
    var escolhida = f.catId;
    if (!escolhida || !lista.some(function (c) { return c.id === escolhida; })) {
      escolhida = U.categoriaPadrao(f.tipo, estado.cats);
    }
    sel.innerHTML = lista.map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.nome) + '</option>';
    }).join('');
    sel.value = escolhida || '';
    if (!f.dirty.cat) atualizarSugestao();
  }

  function atualizarSugestao() {
    var f = estado.form;
    if (f.dirty.cat) return;
    var desc = $('#f-desc').value;
    var id = U.sugerirCategoria(desc, f.tipo, estado.cats, estado.regras);
    var dica = $('#f-dica');
    if (id) {
      $('#f-cat').value = id;
      f.catId = id;
      f.sugeridaId = id;
      dica.textContent = 'Categoria escolhida automaticamente. Pode trocar.';
    } else {
      var padrao = U.categoriaPadrao(f.tipo, estado.cats);
      $('#f-cat').value = padrao || '';
      f.catId = padrao;
      f.sugeridaId = null;
      dica.textContent = desc.trim() ? 'Não reconheci essa descrição. Confira a categoria.' : '';
    }
  }

  function pintarDatas() {
    var f = estado.form;
    var hoje = U.hojeISO();
    var opcoes = [['Hoje', 0], ['Ontem', -1], ['Anteontem', -2]];
    $('#f-datachips').innerHTML = opcoes.map(function (o) {
      var ativo = f.data === U.somarDias(hoje, o[1]);
      return '<button type="button" class="chip" data-dias="' + o[1] + '" aria-pressed="' + ativo + '">' + o[0] + '</button>';
    }).join('');
  }

  function pintarParcelas() {
    var f = estado.form;
    var caixa = $('#f-parcelas');
    if (!caixa) return;
    var lista = PARCELAS_RAPIDAS.slice();
    if (lista.indexOf(f.parcelas) === -1) lista.push(f.parcelas);
    lista.sort(function (a, b) { return a - b; });
    caixa.innerHTML = lista.map(function (n) {
      return '<button type="button" class="chip" data-p="' + n + '" aria-pressed="' + (f.parcelas === n) + '">' + (n === 1 ? 'À vista' : n + 'x') + '</button>';
    }).join('');
  }

  function atualizarPrevia() {
    var f = estado.form;
    var el = $('#f-previa');
    if (!el) return;
    var v = U.lerValor($('#f-valor').value);
    var cx = $('#f-primeira-caixa');
    if (cx) cx.hidden = !(f.parcelas > 1);
    if (f.parcelas > 1 && v > 0) {
      var pr = f.primeira ? U.lerValor(f.primeira) : 0;
      var p = U.dividirParcelasComPrimeira(v, f.parcelas, pr);
      el.textContent = f.parcelas + 'x de ' + U.formatarBRL(p[p.length - 1]) + (p[0] !== p[p.length - 1] ? ' (a primeira de ' + U.formatarBRL(p[0]) + ')' : '');
    } else {
      el.textContent = '';
    }
  }

  function aoDigitarTexto() {
    var f = estado.form;
    var ex = U.extrairCartaoPessoa($('#f-texto').value, cartoesAtivos(), estado.pessoas);
    var r = U.interpretarTexto(ex.texto);
    if (f.tipo === 'despesa') {
      var mudou = false;
      if (!f.dirty.cartao && f.cartaoId !== ex.cartao_id) { f.cartaoId = ex.cartao_id; mudou = true; }
      if (!f.dirty.quem && f.pessoaId !== ex.pessoa_id) { f.pessoaId = ex.pessoa_id; mudou = true; }
      if (mudou) pintarExtra();
    }
    if (!f.dirty.desc) $('#f-desc').value = r.descricao;
    if (!f.dirty.valor) $('#f-valor').value = r.valor ? U.formatarNumero(r.valor) : '';
    if (!f.dirty.parc) {
      f.parcelas = r.parcelas || 1;
      pintarParcelas();
    }
    if (!f.dirty.data) {
      var d = U.dataRelativa(r.data, U.hojeISO());
      f.data = d || U.hojeISO();
      $('#f-data').value = f.data;
      pintarDatas();
    }
    atualizarSugestao();
    atualizarPrevia();
  }

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
  }

  function lerForm() {
    var f = estado.form;
    var desc = $('#f-desc').value.trim();
    var valor = U.lerValor($('#f-valor').value);
    var data = $('#f-data').value;
    if (!desc) return { erro: 'Escreva uma descrição.' };
    if (!(valor > 0)) return { erro: 'Informe um valor maior que zero.' };
    if (!U.dataValida(data)) return { erro: 'Escolha uma data válida.' };
    var cartaoId = f.cartaoId || null;
    var pessoaId = f.tipo === 'despesa' ? (f.pessoaId || null) : null;
    var c = cartaoPorId(cartaoId);
    if (c && c.dono_id) pessoaId = null;
    var divisoes = (f.tipo === 'despesa' && f.modo !== 'editar' && !pessoaId && !(c && c.dono_id)) ? f.divisoes.slice() : [];
    var soma = 0;
    for (var i = 0; i < divisoes.length; i++) {
      if (!(Number(divisoes[i].pct) > 0)) return { erro: 'A parte de cada pessoa precisa ser maior que 0%.' };
      soma += Number(divisoes[i].pct);
    }
    if (soma > 100.0001) return { erro: 'As partes somam mais de 100%. Ajuste as porcentagens.' };
    var primeira = f.modo !== 'editar' && f.parcelas > 1 && f.primeira ? U.lerValor(f.primeira) : 0;
    if (primeira && primeira >= valor) return { erro: 'A primeira parcela precisa ser menor que o valor total.' };
    return { desc: desc, valor: valor, data: data, catId: $('#f-cat').value || null, cartaoId: cartaoId, pessoaId: pessoaId, divisoes: divisoes, primeira: primeira,
      conta: estado.contas.length ? { conta_id: cartaoId ? null : (f.contaId || null) } : {} };
  }

  async function salvarForm() {
    var f = estado.form;
    var dados = lerForm();
    var erro = $('#f-erro');
    erro.textContent = '';
    if (dados.erro) { erro.textContent = dados.erro; return; }

    var botao = $('#f-salvar');
    botao.disabled = true;
    botao.textContent = 'Salvando…';
    try {
      if (f.modo === 'editar') {
        await B.atualizar(f.lanc.id, Object.assign({
          tipo: f.tipo, descricao: dados.desc, valor: dados.valor, data: dados.data,
          mes_competencia: U.competenciaCartao(dados.data, cartaoPorId(dados.cartaoId)), categoria_id: dados.catId,
          cartao_id: dados.cartaoId, pessoa_id: dados.pessoaId
        }, dados.conta));
      } else {
        var n = f.parcelas;
        var valores = U.dividirParcelasComPrimeira(dados.valor, n, dados.primeira);
        var grupo = n > 1 ? uuid() : null;
        var linhas = [];
        valores.forEach(function (v, i) {
          var dt = U.somarMeses(dados.data, i);
          var base = {
            tipo: f.tipo, descricao: dados.desc, data: dt,
            mes_competencia: U.competenciaCartao(dt, cartaoPorId(dados.cartaoId)), categoria_id: dados.catId,
            parcela_numero: i + 1, parcelas_total: n, grupo_parcelas: grupo,
            cartao_id: dados.cartaoId
          };
          Object.assign(base, dados.conta);
          if (dados.divisoes.length) {
            var parte = U.partirVarios(v, dados.divisoes);
            if (parte.meu > 0) linhas.push(Object.assign({}, base, { valor: parte.meu, pessoa_id: null }));
            parte.partes.forEach(function (x) { if (x.valor > 0) linhas.push(Object.assign({}, base, { valor: x.valor, pessoa_id: x.id })); });
          } else {
            linhas.push(Object.assign({}, base, { valor: v, pessoa_id: dados.pessoaId }));
          }
        });
        await B.inserir(linhas);
      }
      await aprender(dados);
      estado.mes = U.competenciaCartao(dados.data, cartaoPorId(dados.cartaoId));
      fecharFolha();
      await recarregar();
      aviso(f.modo === 'editar' ? 'Alterações salvas' : 'Lançamento salvo');
    } catch (e) {
      erro.textContent = mensagemErro(e);
      botao.disabled = false;
      botao.textContent = f.modo === 'editar' ? 'Salvar alterações' : 'Salvar';
    }
  }

  // Se você trocou a categoria sugerida, o app lembra para a próxima vez.
  async function aprender(dados) {
    var f = estado.form;
    if (!f || !f.dirty.cat || !dados.catId || dados.catId === f.sugeridaId) return;
    var palavra = U.palavraChave(dados.desc);
    if (!palavra) return;
    try {
      await B.salvarRegra(palavra, dados.catId);
      var existente = estado.regras.filter(function (r) { return r.palavra === palavra; })[0];
      if (existente) existente.categoria_id = dados.catId;
      else estado.regras.push({ palavra: palavra, categoria_id: dados.catId });
    } catch (e) { /* aprender é um extra: se falhar, o lançamento continua salvo */ }
  }

  async function excluirForm() {
    var f = estado.form;
    var l = f.lanc;
    var erro = $('#f-erro');
    var escolha;
    if (l.recorrente_id && l.mes_competencia === U.primeiroDiaDoMes(U.hojeISO())) {
      escolha = await perguntar('Excluir conta fixa do mês', 'Este lançamento vem de uma conta fixa. Se você só excluir, ele volta a aparecer quando abrir o app. Para parar de vez, encerre a conta fixa.', [
        { rotulo: 'Excluir e encerrar a conta fixa', valor: 'encerrar', classe: 'perigo' },
        { rotulo: 'Cancelar', valor: 'cancelar', classe: 'secundario' }
      ]);
    } else if (l.parcelas_total > 1 && l.grupo_parcelas) {
      escolha = await perguntar('Excluir parcelas', 'Esta compra tem ' + l.parcelas_total + ' parcelas. O que você quer excluir?', [
        { rotulo: 'Só esta parcela', valor: 'uma', classe: 'secundario' },
        { rotulo: 'Todas as parcelas', valor: 'todas', classe: 'perigo' },
        { rotulo: 'Cancelar', valor: 'cancelar', classe: 'secundario' }
      ]);
    } else {
      escolha = await perguntar('Excluir lançamento', 'Excluir "' + l.descricao + '"? Isso não pode ser desfeito.', [
        { rotulo: 'Excluir', valor: 'uma', classe: 'perigo' },
        { rotulo: 'Cancelar', valor: 'cancelar', classe: 'secundario' }
      ]);
    }
    if (escolha === 'cancelar') return;
    try {
      if (escolha === 'encerrar') {
        await B.atualizarRecorrente(l.recorrente_id, { fim: U.somarDias(U.primeiroDiaDoMes(U.hojeISO()), -1) });
        estado.recs = await B.recorrentes();
        await B.excluir('id', l.id);
      }
      else if (escolha === 'todas') await B.excluir('grupo_parcelas', l.grupo_parcelas);
      else await B.excluir('id', l.id);
      fecharFolha();
      await recarregar();
      aviso(escolha === 'todas' ? 'Parcelas excluídas' : 'Lançamento excluído');
    } catch (e) {
      erro.textContent = mensagemErro(e);
    }
  }

  /* ---------- backup ---------- */

  async function fazerBackup(silencioso) {
    try {
      var dados = await B.backup();
      var blob = new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'backup-financas-' + U.hojeISO() + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      try { localStorage.setItem('financas-ultimo-backup', new Date().toISOString()); } catch (e) { /* sem armazenamento: tudo bem */ }
      if (silencioso === true) aviso('Backup semanal salvo na pasta Downloads');
      else { aviso('Backup baixado'); desenharTela(); }
    } catch (e) {
      if (silencioso !== true) aviso('Não consegui gerar o backup: ' + mensagemErro(e));
    }
  }

  /* ---------- cliques ---------- */

  document.addEventListener('click', async function (ev) {
    var alvo = ev.target.closest('[data-acao]');
    if (!alvo) return;
    var acao = alvo.getAttribute('data-acao');

    if (S && S.acao(acao)) return;
    if (T && T.acao(acao, alvo)) return;
    if (R && R.acao(acao, alvo)) return;
    if (AN && AN.acao(acao, alvo)) return;
    if (M && M.acao(acao, alvo)) return;
    if (CT && CT.acao(acao, alvo)) return;
    if (CD && CD.acao(acao, alvo)) return;
    if (I && I.acao(acao, alvo)) return;
    if (acao === 'aba') { estado.aba = alvo.getAttribute('data-aba'); estado.selecao = null; desenharTela(); }
    else if (acao === 'mes-ant' || acao === 'mes-prox') {
      estado.selecao = null;
      estado.mes = U.somarMeses(estado.mes, acao === 'mes-ant' ? -1 : 1);
      await recarregar();
    }
    else if (acao === 'novo') { if (estado.offline) aviso('Sem internet: só dá para lançar quando a conexão voltar.'); else abrirFolha(null); }
    else if (acao === 'editar') {
      var idl = alvo.getAttribute('data-id');
      var l = estado.lancs.filter(function (x) { return x.id === idl; })[0] || estado.relac.filter(function (x) { return x.id === idl; })[0];
      if (l) abrirFolha(l);
    }
    else if (acao === 'fechar-folha') fecharFolha();
    else if (acao === 'sel-iniciar') { estado.selecao = {}; redesenharSel(); }
    else if (acao === 'sel-cancelar') { estado.selecao = null; redesenharSel(); }
    else if (acao === 'sel-item') { var sid = alvo.getAttribute('data-id'); estado.selecao[sid] = !estado.selecao[sid]; redesenharSel(); }
    else if (acao === 'sel-todos') {
      var visiveis = listaFiltrada(), todos = visiveis.every(function (x) { return estado.selecao[x.id]; });
      visiveis.forEach(function (x) { estado.selecao[x.id] = !todos; });
      redesenharSel();
    }
    else if (acao === 'sel-excluir') await excluirSelecionados();
    else if (acao === 'tentar-de-novo') {
      if (!estado.cats.length) await abrirApp(); else await recarregar();
    }
    else if (acao === 'limpar-filtros') { filtro = { pessoa: '', cartao: '', conta: '', cat: '', min: '', max: '' }; desenharTela(); }
    else if (acao === 'backup') await fazerBackup(false);
    else if (acao === 'ocultar-lembrete') { estado.ocultarLembrete = true; desenharTela(); }
    else if (acao === 'sair') await sairDaConta();
  });

  async function sairDaConta() {
    try { await B.sair(); } catch (e) { /* sai mesmo assim */ }
    estado.usuario = null;
    estado.lancs = [];
    estado.anterior = [];
    estado.pessoas = [];
    estado.cartoes = [];
    estado.acertos = [];
    estado.relac = [];
    estado.recs = [];
    estado.lancsRec = [];
    estado.imp = null;
    estado.contas = [];
    estado.lancsConta = [];
    estado.movs = [];
    estado.offline = '';
    apagarCopia();
    estado.aba = 'inicio';
    telaLogin();
  }

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && estado.form && !$('#dlg').open) fecharFolha();
  });

  /* ---------- início ---------- */

  async function iniciar() {
    var ferramentas = {
      U: U, B: B, estado: estado, $: $, ICO: ICO,
      desenharTela: desenharTela, aviso: aviso, recarregar: recarregar,
      mensagemErro: mensagemErro, perguntar: perguntar, pedirTexto: pedirTexto, fecharFolha: fecharFolha,
      fazerBackup: fazerBackup, sair: sairDaConta,
      carregarContas: carregarContas, contasAtivas: contasAtivas, contaPadrao: contaPadrao
    };
    T = window.TelasFin(ferramentas);
    R = window.TelasRec(ferramentas);
    AN = window.TelasAna(ferramentas);
    I = window.TelasImp(ferramentas);
    M = window.TelasMeta(ferramentas);
    CT = window.TelasConta(ferramentas);
    CD = window.TelasCad(ferramentas);
    S = window.Seguranca(ferramentas);
    S.vigiar();
    try {
      B.iniciar();
    } catch (e) {
      raiz.innerHTML = '<main class="login"><div class="login-caixa"><h1>Finanças</h1><p class="erro" role="alert">' + esc(mensagemErro(e)) + '</p></div></main>';
      return;
    }
    try {
      var s = null;
      var falhaRede = navigator.onLine === false;
      try { s = await B.sessao(); } catch (e) { s = null; if (semInternet(e)) falhaRede = true; }
      if (!s && falhaRede && lerCopia()) s = { user: lerCopia().usuario };
      if (B.recuperando() && s && s.user) { estado.usuario = s.user; telaNovaSenha(); }
      else if (s && s.user) { estado.usuario = s.user; if (await S.bloquear()) await abrirApp(); }
      else if (B.linkExpirado()) telaLogin(false, 'Esse link de senha expirou ou já foi usado. Toque em "Esqueci minha senha" para receber outro.');
      else telaLogin();
    } catch (e) {
      telaLogin();
    }
    window.addEventListener('online', function () {
      if (estado.offline && estado.usuario) { aviso('A internet voltou'); abrirApp(); }
    });
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('./service-worker.js').catch(function () { /* app funciona sem isso */ });
    }
  }

  iniciar();
})();
