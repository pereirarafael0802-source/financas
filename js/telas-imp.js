/*
 * TELAS-IMP.JS - importar fatura (Inter em CSV, PagBank em texto copiado do PDF).
 * Fluxo: colar/escolher arquivo -> revisar a lista -> importar.
 */
window.TelasImp = function (ctx) {
  'use strict';

  var U = ctx.U;
  var B = ctx.B;
  var estado = ctx.estado;
  var $ = ctx.$;
  var esc = U.esc;
  var importando = false;

  function brl(v) { return esc(U.formatarBRL(v)); }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
  }
  function meusCartoes() { return estado.cartoes.filter(function (c) { return c.ativo !== false; }); }
  function cartao(id) { return estado.cartoes.filter(function (c) { return c.id === id; })[0] || null; }
  function catPorNome(nome) {
    return estado.cats.filter(function (c) { return c.tipo === 'despesa' && c.nome === nome; })[0] || null;
  }

  function novoEstado() {
    return { passo: 'colar', texto: '', cartaoId: '', resultado: null, itens: [], finais: {}, futuras: true, erro: '', feito: null };
  }
  function imp() { if (!estado.imp) estado.imp = novoEstado(); return estado.imp; }

  /* ---------- análise ---------- */

  function categoriaSugerida(item) {
    var id = U.sugerirCategoria(item.descricao, 'despesa', estado.cats, estado.regras);
    if (id) return id;
    var nomeBanco = item.categoriaBanco ? U.CATEGORIA_DO_BANCO[String(item.categoriaBanco).toUpperCase()] : null;
    var c = nomeBanco ? catPorNome(nomeBanco) : null;
    return c ? c.id : U.categoriaPadrao('despesa', estado.cats);
  }

  function escolherCartaoPadrao(formato) {
    var lista = meusCartoes().filter(function (c) { return !c.dono_id; });
    var alvo = lista.filter(function (c) { return U.semAcento(c.nome).indexOf(({ inter: 'inter', renner: 'renner', itau: 'itau', nubank: 'nu' }[formato] || 'pagbank')) !== -1; })[0];
    return alvo ? alvo.id : (lista[0] ? lista[0].id : '');
  }

  function analisar() {
    var i = imp();
    var r = U.lerFatura(i.texto);
    if (!r) {
      i.erro = 'Não consegui reconhecer a fatura. Use o PDF da fatura, o CSV do Inter, ou cole o texto copiado do PDF (Ctrl + A, Ctrl + C).';
      return false;
    }
    i.erro = '';
    i.resultado = r;
    if (!i.cartaoId || i.cartaoId === '') i.cartaoId = escolherCartaoPadrao(r.formato);
    i.finais = {};
    r.itens.forEach(function (it) { if (it.final) i.finais[it.final] = i.finais[it.final] || ''; });
    montarItens();
    i.passo = 'revisar';
    return true;
  }

  // O banco põe no estorno a data da compra original, mas o dinheiro volta na fatura que você está importando.
  // Por isso o estorno é lançado dentro dessa fatura (um dia antes do fechamento), e não na data antiga.
  function dataEfetiva(it) {
    if (it.natureza !== 'credito') return it.data;
    var i = imp();
    var c = cartao(i.cartaoId);
    if (!c || c.dono_id || !c.dia_fechamento || !c.dia_vencimento) return it.data;
    var datas = i.resultado.itens.filter(function (x) { return x.natureza === 'compra' && !(x.parcelas_total > 1); }).map(function (x) { return x.data; }).sort();
    if (!datas.length) return it.data;
    var f = U.dataFatura(datas[datas.length - 1], c.dia_fechamento, c.dia_vencimento, !!c.fecha_no_dia);
    return U.somarDias(f.fecha, -1);
  }

  // Cria a lista da revisão e marca o que já existe (para não duplicar).
  function montarItens() {
    var i = imp();
    var existentes = {};
    var minhas = [];
    var deles = [];
    function chave(l, centavos) {
      return U.chaveCompra(i.cartaoId, { descricao: l.descricao, valor: centavos / 100, data: l.data, parcela_numero: l.parcela_numero, parcelas_total: l.parcelas_total });
    }
    estado.relac.forEach(function (l) {
      if (l.cartao_id !== i.cartaoId || (l.tipo !== 'despesa' && !U.ehEstorno(l))) return;
      var c = Math.round(Number(l.valor) * 100);
      var k = chave(l, c);
      existentes[k] = (existentes[k] || 0) + 1;
      (l.pessoa_id ? deles : minhas).push(l);
    });
    // Compra dividida vira duas linhas (a sua e a da outra pessoa): também reconhece a compra inteira.
    var usadas = {};
    deles.forEach(function (d) {
      var par = minhas.filter(function (m) {
        return !usadas[m.id] && m.descricao === d.descricao && m.data === d.data && m.parcela_numero === d.parcela_numero &&
          m.parcelas_total === d.parcelas_total && (m.grupo_parcelas || '') === (d.grupo_parcelas || '');
      })[0];
      if (!par) return;
      usadas[par.id] = true;
      var k = chave(d, Math.round(Number(d.valor) * 100) + Math.round(Number(par.valor) * 100));
      existentes[k] = (existentes[k] || 0) + 1;
    });
    // Parcelas: o banco muda o nome da loja e a diferença de 1 centavo entre parcelas. Reconhece pela posição (n/total),
    // pela data da parcela e pelo valor aproximado, sem olhar a descrição.
    var parcelas = [];
    minhas.concat(deles).forEach(function (l) {
      if (l.parcelas_total > 1) parcelas.push({ id: l.id, n: l.parcela_numero, m: l.parcelas_total, data: l.data, c: Math.round(Number(l.valor) * 100), usada: false });
    });
    deles.forEach(function (d) {
      var par = minhas.filter(function (m) {
        return m.parcela_numero === d.parcela_numero && m.parcelas_total === d.parcelas_total && m.data === d.data && (m.grupo_parcelas || '') === (d.grupo_parcelas || '') && d.parcelas_total > 1;
      })[0];
      if (par) parcelas.push({ n: d.parcela_numero, m: d.parcelas_total, data: d.data, c: Math.round(Number(d.valor) * 100) + Math.round(Number(par.valor) * 100), usada: false });
    });
    var antigos = {};
    i.itens.forEach(function (x, idx) { antigos[idx] = x; });
    i.itens = i.resultado.itens.map(function (it, idx) {
      var chave = U.chaveCompra(i.cartaoId, Object.assign({}, it, { data: dataEfetiva(it) }));
      var dup = false;
      var ajuste = null;
      if (it.natureza === 'compra' && it.parcelas_total > 1) {
        var alvo = U.dataDaParcela(it.data, it.parcela_numero);
        var cc = Math.round(it.valor * 100);
        var achada = parcelas.filter(function (p) { return !p.usada && p.n === it.parcela_numero && p.m === it.parcelas_total && p.data === alvo && Math.abs(p.c - cc) <= 2; })[0];
        if (achada) { achada.usada = true; dup = true; if (achada.id && achada.c !== cc) ajuste = { id: achada.id, valor: it.valor }; }
      } else if ((it.natureza === 'compra' || it.natureza === 'credito') && existentes[chave] > 0) { existentes[chave]--; dup = true; }
      var prev = antigos[idx];
      return {
        it: it, dup: dup, ajuste: ajuste,
        marcado: prev ? prev.marcado : ((it.natureza === 'compra' || it.natureza === 'credito') && !dup),
        descricao: prev ? prev.descricao : it.descricao,
        catId: prev ? prev.catId : categoriaSugerida(it),
        pessoaId: prev ? prev.pessoaId : '',
        aberto: false
      };
    });
  }

  function pessoaDoItem(x) {
    var c = cartao(imp().cartaoId);
    if (x.it.natureza === 'credito') {
      // Estorno de compra de outra pessoa abate o que ela te deve.
      var pe = x.pessoaId;
      return (pe && pe !== '__minha' && pe.indexOf('d:') !== 0 && !(c && c.dono_id)) ? pe : null;
    }
    if (c && c.dono_id) return null; // compra no cartão de outra pessoa é sua
    if (x.pessoaId && x.pessoaId.indexOf('d:') === 0) return null;
    if (x.pessoaId) return x.pessoaId;
    return (x.it.final && imp().finais[x.it.final]) || null;
  }

  /* ---------- telas ---------- */

  function cabecalho(sub) {
    return '<header class="topo"><div><div class="suave pequeno">' + esc(sub) + '</div><h1 class="titulo-mes">Importar fatura</h1></div>' +
      '<div class="topo-botoes"><button type="button" class="redondo" data-acao="imp-sair" aria-label="Voltar">' + ctx.ICO.esq + '</button></div></header>';
  }

  function seletorCartao() {
    var i = imp();
    return '<div><label for="imp-cartao">Em qual cartão?</label><select id="imp-cartao">' +
      '<option value="">Escolha o cartão</option>' +
      meusCartoes().map(function (c) {
        return '<option value="' + esc(c.id) + '"' + (c.id === i.cartaoId ? ' selected' : '') + '>' + esc(c.nome) + '</option>';
      }).join('') + '</select></div>';
  }

  function telaColar() {
    var i = imp();
    return cabecalho('Passo 1 de 2') +
      '<section class="cartao pilha">' +
      '<div><div class="suave pequeno rotulo">Escolha o PDF da fatura (Itaú, Nubank, Renner, PagBank) , CSV ou OFX de qualquer banco</div>' +
      '<label class="botao secundario" for="imp-arquivo">Escolher arquivo</label>' +
      '<input id="imp-arquivo" class="so-leitor" type="file" accept=".pdf,.csv,.txt,.ofx,.qfx,application/pdf,text/csv,text/plain"></div>' +
      '<div><label for="imp-texto">Ou cole aqui o texto copiado da fatura</label>' +
      '<textarea id="imp-texto" rows="7" placeholder="Abra o PDF, aperte Ctrl + A e Ctrl + C, e cole aqui (Ctrl + V)">' + esc(i.texto) + '</textarea></div>' +
      seletorCartao() +
      '<p id="imp-erro" class="erro" role="alert">' + esc(i.erro) + '</p>' +
      '<button type="button" class="botao" data-acao="imp-ler">Ler fatura</button></section>' +
      '<p class="suave mini centro">Nada é salvo ainda: primeiro você confere a lista.</p>';
  }

  function linhaItem(x, idx) {
    var i = imp();
    var it = x.it;
    var c = cartao(i.cartaoId);
    var cat = estado.cats.filter(function (k) { return k.id === x.catId; })[0];
    var info = U.dataCurta(it.data);
    if (it.parcelas_total > 1) info += ' · parcela ' + it.parcela_numero + '/' + it.parcelas_total;
    var pid = pessoaDoItem(x);
    var pessoa = pid ? estado.pessoas.filter(function (p) { return p.id === pid; })[0] : null;
    var etiqueta = '';
    if (it.natureza === 'pagamento') etiqueta = '<span class="badge neutro">Pagamento da fatura anterior · ignorado</span>';
    else if (it.natureza === 'credito') etiqueta = '<span class="badge">Estorno · abate da fatura</span>' + (x.dup ? ' <span class="badge neutro">Já lançado</span>' : '');
    else if (x.dup) etiqueta = '<span class="badge neutro">Já lançado</span>';
    if (x.pessoaId && x.pessoaId.indexOf('d:') === 0) {
      var dv = estado.pessoas.filter(function (p) { return p.id === x.pessoaId.slice(2); })[0];
      if (dv) etiqueta += ' <span class="badge">Dividida com ' + esc(dv.nome) + '</span>';
    }
    var ativo = it.natureza === 'compra' || it.natureza === 'credito';
    var html = '<div class="imp-item' + (x.marcado ? '' : ' imp-off') + '">' +
      '<div class="imp-linha">' +
      (ativo ? '<input type="checkbox" class="imp-check" data-imp-check="' + idx + '"' + (x.marcado ? ' checked' : '') + ' aria-label="Importar ' + esc(x.descricao) + '">' : '<span class="imp-check"></span>') +
      '<button type="button" class="imp-corpo" data-acao="imp-abrir" data-i="' + idx + '"' + (ativo ? '' : ' disabled') + '>' +
      '<span class="item-desc">' + esc(x.descricao) + '</span>' +
      '<span class="item-sub">' + esc(info) + (ativo ? ' · ' + esc(cat ? cat.nome : 'Sem categoria') : '') + (pessoa ? ' · de ' + esc(pessoa.nome) : '') + '</span>' + etiqueta + '</button>' +
      '<span class="item-valor">' + brl(it.valor) + '</span></div>';
    if (x.aberto && ativo) {
      html += '<div class="imp-edicao form-campos">' +
        '<div><label for="imp-d-' + idx + '">Descrição</label><input id="imp-d-' + idx + '" type="text" data-imp-desc="' + idx + '" value="' + esc(x.descricao) + '"></div>' +
        '<div><label for="imp-c-' + idx + '">Categoria</label><select id="imp-c-' + idx + '" data-imp-cat="' + idx + '">' +
        estado.cats.filter(function (k) { return k.tipo === 'despesa'; }).map(function (k) {
          return '<option value="' + esc(k.id) + '"' + (k.id === x.catId ? ' selected' : '') + '>' + esc(k.nome) + '</option>';
        }).join('') + '</select></div>' +
        ((c && c.dono_id) ? '' :
          '<div><label for="imp-p-' + idx + '">' + (it.natureza === 'credito' ? 'De quem é o estorno?' : 'De quem é a compra?') + '</label><select id="imp-p-' + idx + '" data-imp-pessoa="' + idx + '">' +
          '<option value="">' + (it.final && i.finais[it.final] ? 'Padrão deste cartão' : 'Minha') + '</option>' +
          '<option value="__minha"' + (x.pessoaId === '__minha' ? ' selected' : '') + '>Minha</option>' +
          estado.pessoas.map(function (p) { return '<option value="' + esc(p.id) + '"' + (x.pessoaId === p.id ? ' selected' : '') + '>' + esc(p.nome) + '</option>'; }).join('') +
          (it.natureza === 'credito' ? '' : estado.pessoas.map(function (p) { return '<option value="d:' + esc(p.id) + '"' + (x.pessoaId === 'd:' + p.id ? ' selected' : '') + '>Dividir 50% com ' + esc(p.nome) + '</option>'; }).join('')) + '</select></div>') +
        '</div>';
    }
    return html + '</div>';
  }

  function totais() {
    var i = imp();
    var n = 0;
    var soma = 0;
    var futuras = 0;
    i.itens.forEach(function (x) {
      if (!x.marcado) return;
      n++;
      soma += (x.it.natureza === 'credito' ? -1 : 1) * Math.round(x.it.valor * 100);
      if (x.it.natureza === 'compra' && i.futuras) futuras += Math.max(0, x.it.parcelas_total - x.it.parcela_numero);
    });
    return { n: n, soma: soma / 100, futuras: futuras };
  }

  function telaRevisar() {
    var i = imp();
    var r = i.resultado;
    var c = cartao(i.cartaoId);
    var temParcelas = i.itens.some(function (x) { return x.it.natureza === 'compra' && x.it.parcelas_total > x.it.parcela_numero; });
    var compras = i.itens.filter(function (x) { return x.it.natureza === 'compra'; });
    var creditos = i.itens.filter(function (x) { return x.it.natureza === 'credito'; });
    var somaCompras = (compras.reduce(function (s, x) { return s + Math.round(x.it.valor * 100); }, 0) - creditos.reduce(function (s, x) { return s + Math.round(x.it.valor * 100); }, 0)) / 100;

    var html = cabecalho('Passo 2 de 2') + '<section class="cartao pilha">' +
      '<div class="linha-sp"><strong>' + esc(c ? c.nome : 'Escolha o cartão') + '</strong><span class="suave pequeno">' + ({ inter: 'Arquivo do Inter', renner: 'Fatura da Renner', itau: 'Fatura do Itaú', nubank: 'Fatura do Nubank', generico: 'Formato novo (confira com atenção)' }[r.formato] || 'Fatura do PagBank') + '</span></div>' +
      seletorCartao();
    if (r.totalDeclarado !== null) {
      var bate = Math.round(r.totalDeclarado * 100) === Math.round(somaCompras * 100);
      html += '<div class="nota ' + (bate ? 'nota-ok' : '') + '">' + (bate
        ? 'Conferido: a soma das compras (' + brl(somaCompras) + ') bate com o total da fatura.'
        : 'Atenção: a soma das compras lidas (' + brl(somaCompras) + ') é diferente do total da fatura (' + brl(r.totalDeclarado) + '). Confira se o texto foi copiado inteiro.') + '</div>';
    } else {
      html += '<p class="suave pequeno">Soma das compras do arquivo: ' + brl(somaCompras) + '</p>';
    }
    var finais = Object.keys(i.finais);
    if (finais.length && !(c && c.dono_id)) {
      html += '<div><div class="suave pequeno rotulo">Este PDF tem mais de um cartão. De quem são as compras de cada um?</div>' +
        finais.map(function (f) {
          return '<div class="linha-sp margem-baixo"><label for="imp-f-' + f + '">Cartão final ' + esc(f) + '</label><select id="imp-f-' + f + '" data-imp-final="' + esc(f) + '"><option value="">Minhas</option>' +
            estado.pessoas.map(function (p) { return '<option value="' + esc(p.id) + '"' + (i.finais[f] === p.id ? ' selected' : '') + '>' + esc(p.nome) + '</option>'; }).join('') + '</select></div>';
        }).join('') + '</div>';
    }
    if (temParcelas) {
      html += '<label class="linha-check"><input type="checkbox" id="imp-futuras"' + (i.futuras ? ' checked' : '') + '> Criar também as parcelas dos próximos meses</label>';
    }
    html += '</section><section class="cartao"><div class="lista">' + i.itens.map(linhaItem).join('') + '</div></section>';
    var t = totais();
    html += '<p id="imp-erro" class="erro" role="alert">' + esc(i.erro) + '</p>' +
      '<div class="imp-rodape"><div class="suave pequeno">' + t.n + (t.n === 1 ? ' compra' : ' compras') + ' · ' + brl(t.soma) + (t.futuras ? ' (+ ' + t.futuras + ' parcelas futuras)' : '') + '</div>' +
      '<button type="button" class="botao" data-acao="imp-confirmar"' + (t.n && i.cartaoId ? '' : ' disabled') + '>Importar ' + t.n + (t.n === 1 ? ' compra' : ' compras') + '</button>' +
      '<button type="button" class="botao secundario" data-acao="imp-voltar">Voltar</button></div>';
    return html;
  }

  function telaFeito() {
    var f = imp().feito;
    return cabecalho('Pronto') + '<section class="cartao pilha"><h2 class="sub">Fatura importada</h2>' +
      '<p>' + f.compras + (f.compras === 1 ? ' compra importada' : ' compras importadas') + (f.futuras ? ', mais ' + f.futuras + ' parcelas dos próximos meses' : '') + (f.estornos ? ' e ' + f.estornos + (f.estornos === 1 ? ' estorno' : ' estornos') : '') + '.</p>' +
      (f.deOutros ? '<p class="suave">' + f.deOutros + ' ' + (f.deOutros === 1 ? 'compra é' : 'compras são') + ' de outras pessoas e foram para Acertos.</p>' : '') +
      '<button type="button" class="botao" data-acao="imp-fim">Ver cartões</button></section>';
  }

  function tela() {
    var i = imp();
    if (i.passo === 'revisar') return telaRevisar();
    if (i.passo === 'feito') return telaFeito();
    return telaColar();
  }

  /* ---------- importar ---------- */

  function montarLinhas() {
    var i = imp();
    var linhas = [];
    var deOutros = 0;
    var compras = 0;
    var futuras = 0;
    var estornos = 0;
    i.itens.forEach(function (x) {
      if (!x.marcado || (x.it.natureza !== 'compra' && x.it.natureza !== 'credito')) return;
      var it = x.it;
      if (it.natureza === 'credito') {
        linhas.push({
          tipo: 'receita', descricao: x.descricao.trim() || it.descricao, valor: it.valor, data: dataEfetiva(it),
          mes_competencia: U.competenciaCartao(dataEfetiva(it), cartao(i.cartaoId)), categoria_id: x.catId || null,
          cartao_id: i.cartaoId, parcela_numero: 1, parcelas_total: 1, pessoa_id: pessoaDoItem(x)
        });
        estornos++;
        return;
      }
      var pessoa = x.pessoaId === '__minha' ? null : pessoaDoItem(x);
      var divide = x.pessoaId && x.pessoaId.indexOf('d:') === 0 ? x.pessoaId.slice(2) : null;
      var grupo = it.parcelas_total > 1 ? uuid() : null;
      var ultima = i.futuras ? it.parcelas_total : it.parcela_numero;
      compras++;
      if (pessoa || divide) deOutros++;
      for (var n = it.parcela_numero; n <= ultima; n++) {
        var data = it.parcelas_total > 1 ? U.dataDaParcela(it.data, n) : it.data;
        if (n > it.parcela_numero) futuras++;
        var base = {
          tipo: 'despesa', descricao: x.descricao.trim() || it.descricao, data: data,
          mes_competencia: U.competenciaCartao(data, cartao(i.cartaoId)), categoria_id: x.catId || null,
          cartao_id: i.cartaoId,
          parcela_numero: n, parcelas_total: it.parcelas_total, grupo_parcelas: grupo
        };
        if (divide) {
          var parte = U.partirValor(it.valor, 50);
          if (parte.meu > 0) linhas.push(Object.assign({}, base, { valor: parte.meu, pessoa_id: null }));
          if (parte.dela > 0) linhas.push(Object.assign({}, base, { valor: parte.dela, pessoa_id: divide }));
        } else {
          linhas.push(Object.assign({}, base, { valor: it.valor, pessoa_id: pessoa }));
        }
      }
    });
    return { linhas: linhas, resumo: { compras: compras, futuras: futuras, deOutros: deOutros, estornos: estornos } };
  }

  async function confirmar() {
    if (importando) return;
    var i = imp();
    var m = montarLinhas();
    if (!m.linhas.length || !i.cartaoId) return;
    importando = true;
    var botao = document.querySelector('[data-acao="imp-confirmar"]');
    if (botao) { botao.disabled = true; botao.textContent = 'Importando…'; }
    try {
      // Parcela já lançada com 1 centavo de diferença: corrige para o valor real da fatura.
      var ajustes = i.itens.filter(function (x) { return x.dup && x.ajuste; });
      for (var a = 0; a < ajustes.length; a++) await B.atualizar(ajustes[a].ajuste.id, { valor: ajustes[a].ajuste.valor });
      for (var k = 0; k < m.linhas.length; k += 50) await B.inserir(m.linhas.slice(k, k + 50));
      i.feito = m.resumo;
      i.passo = 'feito';
      await ctx.recarregar();
    } catch (e) {
      i.erro = 'Não consegui importar tudo: ' + ctx.mensagemErro(e) + ' Confira em Lançamentos o que já entrou antes de tentar de novo.';
      ctx.desenharTela();
    }
    importando = false;
  }

  /* ---------- ligações da tela (campos que não são botões) ---------- */

  function ler(texto) {
    var i = imp();
    i.texto = texto;
    i.erro = '';
  }

  async function lerArquivo(arq) {
    var buf = await arq.arrayBuffer();
    if (/\.pdf$/i.test(arq.name) || arq.type === 'application/pdf') {
      try {
        var i0 = imp(); i0.erro = 'Lendo o PDF…'; ctx.desenharTela();
        ler(await window.PdfTexto.lerPDF(buf));
      } catch (e) {
        imp().erro = e && e.message === 'sem-internet' ? 'Para ler PDF o app precisa de internet. Conecte e tente de novo, ou cole o texto copiado do PDF.' : 'Não consegui ler esse PDF. Abra o PDF, aperte Ctrl + A e Ctrl + C, e cole o texto aqui.';
        ctx.desenharTela(); return;
      }
      if (!analisar()) { ctx.desenharTela(); return; }
      ctx.desenharTela(); return;
    }
    var txt = new TextDecoder('utf-8').decode(buf);
    if (txt.indexOf('�') !== -1) txt = new TextDecoder('windows-1252').decode(buf);
    ler(txt);
    if (!analisar()) { ctx.desenharTela(); return; }
    ctx.desenharTela();
  }

  function ligar() {
    var i = imp();
    var area = $('#imp-texto');
    if (area) area.addEventListener('input', function () { ler(area.value); });
    var arq = $('#imp-arquivo');
    if (arq) arq.addEventListener('change', function () { if (arq.files && arq.files[0]) lerArquivo(arq.files[0]); });
    var sel = $('#imp-cartao');
    if (sel) sel.addEventListener('change', function () {
      i.cartaoId = sel.value;
      if (i.passo === 'revisar') { montarItens(); ctx.desenharTela(); }
    });
    var fut = $('#imp-futuras');
    if (fut) fut.addEventListener('change', function () { i.futuras = fut.checked; ctx.desenharTela(); });
    document.querySelectorAll('[data-imp-check]').forEach(function (el) {
      el.addEventListener('change', function () { i.itens[Number(el.getAttribute('data-imp-check'))].marcado = el.checked; ctx.desenharTela(); });
    });
    document.querySelectorAll('[data-imp-desc]').forEach(function (el) {
      el.addEventListener('change', function () { i.itens[Number(el.getAttribute('data-imp-desc'))].descricao = el.value; });
    });
    document.querySelectorAll('[data-imp-cat]').forEach(function (el) {
      el.addEventListener('change', function () { i.itens[Number(el.getAttribute('data-imp-cat'))].catId = el.value; });
    });
    document.querySelectorAll('[data-imp-pessoa]').forEach(function (el) {
      el.addEventListener('change', function () { i.itens[Number(el.getAttribute('data-imp-pessoa'))].pessoaId = el.value; });
    });
    document.querySelectorAll('[data-imp-final]').forEach(function (el) {
      el.addEventListener('change', function () { i.finais[el.getAttribute('data-imp-final')] = el.value; ctx.desenharTela(); });
    });
  }

  function acao(nome, alvo) {
    var i = imp();
    if (nome === 'importar') { estado.imp = novoEstado(); estado.aba = 'importar'; ctx.desenharTela(); return true; }
    if (nome === 'imp-sair') { estado.imp = null; estado.aba = 'cartoes'; ctx.desenharTela(); return true; }
    if (nome === 'imp-fim') { estado.imp = null; estado.aba = 'cartoes'; ctx.desenharTela(); return true; }
    if (nome === 'imp-voltar') { i.passo = 'colar'; i.erro = ''; ctx.desenharTela(); return true; }
    if (nome === 'imp-ler') {
      var area = $('#imp-texto');
      if (area) i.texto = area.value;
      var sel = $('#imp-cartao');
      if (sel) i.cartaoId = sel.value;
      analisar();
      ctx.desenharTela();
      return true;
    }
    if (nome === 'imp-abrir') {
      var x = i.itens[Number(alvo.getAttribute('data-i'))];
      if (x) { x.aberto = !x.aberto; ctx.desenharTela(); }
      return true;
    }
    if (nome === 'imp-confirmar') { confirmar(); return true; }
    return false;
  }

  return { tela: tela, ligar: ligar, acao: acao };
};
