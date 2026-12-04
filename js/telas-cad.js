/*
 * TELAS-CAD.JS - Cadastros: categorias e pessoas (renomear, criar, excluir).
 * Cartões e contas já se editam nas suas próprias telas.
 */
window.TelasCad = function (ctx) {
  'use strict';

  var U = ctx.U;
  var B = ctx.B;
  var estado = ctx.estado;
  var esc = U.esc;
  var $ = ctx.$;

  function categoriasDe(tipo) { return estado.cats.filter(function (c) { return c.tipo === tipo; }); }
  function usosDaCategoria(id) {
    var n = 0;
    [estado.lancs, estado.anterior, estado.relac, estado.recs].forEach(function (l) {
      (l || []).forEach(function (x) { if ((x.categoria_id || x.categoria) === id) n++; });
    });
    return n;
  }

  function lista(itens, acaoEditar, rotuloVazio) {
    if (!itens.length) return '<p class="suave">' + rotuloVazio + '</p>';
    return '<div class="lista">' + itens.map(function (i) {
      return '<button type="button" class="item" data-acao="' + acaoEditar + '" data-id="' + esc(i.id) + '">' +
        '<span class="item-esq"><span class="item-desc">' + esc(i.nome) + '</span></span><span class="suave pequeno">Editar</span></button>';
    }).join('') + '</div>';
  }

  function tela() {
    return '<header class="topo"><div><div class="suave pequeno">Seus nomes e listas</div><h1 class="titulo-mes">Cadastros</h1></div>' +
      '<div class="topo-botoes"><button type="button" class="redondo" data-acao="aba" data-aba="inicio" aria-label="Voltar ao início">' + ctx.ICO.esq + '</button></div></header>' +
      '<section class="cartao pilha"><h2 class="sub">Categorias de despesa</h2>' + lista(categoriasDe('despesa'), 'cat-editar', 'Nenhuma categoria.') +
      '<button type="button" class="botao secundario pequeno" data-acao="cat-nova" data-tipo="despesa">+ Nova categoria de despesa</button></section>' +
      '<section class="cartao pilha"><h2 class="sub">Categorias de receita</h2>' + lista(categoriasDe('receita'), 'cat-editar', 'Nenhuma categoria.') +
      '<button type="button" class="botao secundario pequeno" data-acao="cat-nova" data-tipo="receita">+ Nova categoria de receita</button></section>' +
      '<section class="cartao pilha"><h2 class="sub">Pessoas</h2><p class="suave pequeno">Quem usa seus cartões ou divide gastos com você.</p>' +
      lista(estado.pessoas, 'pessoa-editar', 'Nenhuma pessoa cadastrada.') +
      '<button type="button" class="botao secundario pequeno" data-acao="nova-pessoa">+ Nova pessoa</button></section>' +
      '<p class="suave mini centro">Cartões: tela Cartões. Contas: Início → Ver contas.</p>';
  }

  function folha(titulo, corpo, rodape) {
    $('#folha').innerHTML =
      '<div class="folha-fundo" data-acao="fechar-folha"></div>' +
      '<section class="folha" role="dialog" aria-modal="true" aria-labelledby="tit-folha">' +
      '<header class="folha-topo"><button type="button" class="redondo" data-acao="fechar-folha" aria-label="Fechar">' + ctx.ICO.fechar + '</button>' +
      '<h2 id="tit-folha">' + esc(titulo) + '</h2></header>' + corpo +
      '<p id="cd-erro" class="erro" role="alert"></p><div class="folha-rodape">' + rodape + '</div></section>';
    document.body.classList.add('folha-aberta');
  }

  async function recarregarCadastros(msg) {
    estado.cats = await B.categorias();
    estado.pessoas = await B.pessoas();
    ctx.fecharFolha();
    ctx.desenharTela();
    if (msg) ctx.aviso(msg);
  }

  // Formulário simples de nome (categoria ou pessoa), com excluir quando já existe.
  function formNome(op) {
    var item = op.item;
    folha(op.titulo,
      '<section class="cartao form-campos"><div><label for="cd-nome">Nome</label><input id="cd-nome" type="text" autocomplete="off"></div></section>',
      (item ? '<button type="button" class="botao perigo" id="cd-excluir">Excluir</button>' : '') + '<button type="button" class="botao" id="cd-salvar">Salvar</button>');
    if (item) $('#cd-nome').value = item.nome;
    $('#cd-salvar').addEventListener('click', async function () {
      var nome = $('#cd-nome').value.trim();
      var erro = $('#cd-erro'); erro.textContent = '';
      if (!nome) { erro.textContent = 'Escreva o nome.'; return; }
      if (op.duplicado(nome, item)) { erro.textContent = 'Já existe um item com esse nome.'; return; }
      var botao = $('#cd-salvar'); botao.disabled = true; botao.textContent = 'Salvando…';
      try { await op.salvar(nome); await recarregarCadastros('Salvo'); }
      catch (e) { erro.textContent = ctx.mensagemErro(e); botao.disabled = false; botao.textContent = 'Salvar'; }
    });
    if (item) {
      $('#cd-excluir').addEventListener('click', async function () {
        var aviso = op.avisoExcluir ? op.avisoExcluir(item) : '';
        if (aviso) { $('#cd-erro').textContent = aviso; return; }
        var r = await ctx.perguntar('Excluir?', '"' + item.nome + '" será apagado.', [{ valor: 'sim', rotulo: 'Excluir', classe: 'perigo' }, { valor: 'nao', rotulo: 'Cancelar' }]);
        if (r !== 'sim') return;
        try { await op.excluir(); await recarregarCadastros('Excluído'); }
        catch (e) { $('#cd-erro').textContent = 'Não foi possível excluir (talvez ainda esteja em uso). ' + ctx.mensagemErro(e); }
      });
    }
    $('#cd-nome').focus();
  }

  function formCategoria(cat, tipo) {
    var t = cat ? cat.tipo : tipo;
    formNome({
      titulo: cat ? 'Editar categoria' : (t === 'receita' ? 'Nova categoria de receita' : 'Nova categoria de despesa'),
      item: cat,
      duplicado: function (nome, atual) { return estado.cats.some(function (c) { return c.tipo === t && c.nome.toLowerCase() === nome.toLowerCase() && (!atual || c.id !== atual.id); }); },
      salvar: function (nome) { return cat ? B.atualizarCategoria(cat.id, { nome: nome }) : B.inserirCategoria(nome, t); },
      avisoExcluir: function (c) { var n = usosDaCategoria(c.id); return n ? 'Esta categoria está em uso em ' + n + ' lançamento(s) ou conta(s) fixa(s). Renomeie em vez de excluir.' : ''; },
      excluir: function () { return B.excluirCategoria(cat.id); }
    });
  }

  function formPessoa(p) {
    formNome({
      titulo: 'Editar pessoa',
      item: p,
      duplicado: function (nome, atual) { return estado.pessoas.some(function (x) { return x.nome.toLowerCase() === nome.toLowerCase() && x.id !== atual.id; }); },
      salvar: function (nome) { return B.atualizarPessoa(p.id, { nome: nome }); },
      avisoExcluir: function (x) {
        var usada = (estado.relac || []).some(function (l) { return l.pessoa_id === x.id; }) || (estado.acertos || []).some(function (a) { return a.pessoa_id === x.id; }) ||
          (estado.cartoes || []).some(function (c) { return c.dono_id === x.id; });
        return usada ? 'Esta pessoa já tem lançamentos, acertos ou cartão. Renomeie em vez de excluir.' : '';
      },
      excluir: function () { return B.excluirPessoa(p.id); }
    });
  }

  function acao(nome, alvo) {
    if (nome === 'abrir-cadastros') { estado.aba = 'cadastros'; ctx.desenharTela(); return true; }
    if (nome === 'cat-nova') { formCategoria(null, alvo.getAttribute('data-tipo')); return true; }
    if (nome === 'cat-editar') { var c = estado.cats.filter(function (x) { return x.id === alvo.getAttribute('data-id'); })[0]; if (c) formCategoria(c); return true; }
    if (nome === 'pessoa-editar') { var p = estado.pessoas.filter(function (x) { return x.id === alvo.getAttribute('data-id'); })[0]; if (p) formPessoa(p); return true; }
    return false;
  }

  return { tela: tela, acao: acao };
};
