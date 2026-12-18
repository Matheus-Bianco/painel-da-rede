/* Painel da Rede: demonstração por município (rede municipal). JS puro, sem build. */
(function () {
  'use strict';

  var VERSAO = '18';
  // Nas páginas por município (m/<código>/index.html) os arquivos ficam duas pastas acima: a página informa a raiz e o código.
  var RAIZ = window.PAINEL_RAIZ || '';
  var CFG = window.DEMO_CONFIG || {};
  var S = { d: null, view: 'home', charts: {}, maps: [], st: {}, brasoes: {}, fotos: {}, f: { ano: null, loc: 0, dist: -1 } };

  var C = {
    pri: '#1d71b9', priDark: '#14507F', priLight: '#5AADE2', red: '#EE302F', yellow: '#FFCB04', green: '#5cba68',
    orange: '#F57C00', teal: '#0097A7', purple: '#6A1B9A', gray: '#90A4AE', grid: 'rgba(0,0,0,.06)',
    ano0: '#FFDF00', ano1: '#009C3B'
  };
  var SEM4 = ['#14507F', '#5cba68', '#FFDF00', '#EE302F'];            // do melhor para o pior
  var AZUIS = ['#c6dbef', '#6baed6', '#2171b5', '#08306b'];
  var INSE_COR = ['#B71C1C', '#E53935', '#FB8C00', '#FDD835', '#9CCC65', '#66BB6A', '#2874A6', '#14507F'];
  var ICG_COR = ['#14507F', '#2874A6', '#66BB6A', '#FDD835', '#FB8C00', '#E53935'];
  var ROM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
  var ANOS_ESC = ['1º', '2º', '3º', '4º', '5º', '6º', '7º', '8º', '9º'];
  var F = {
    censo: 'Fonte: INEP, Censo Escolar', ideb: 'Fonte: INEP, IDEB e SAEB', rend: 'Fonte: INEP, Taxas de Rendimento Escolar',
    tdi: 'Fonte: INEP, Taxas de Distorção Idade-Série 2025', inse: 'Fonte: INEP, Indicador de Nível Socioeconômico (SAEB 2023)',
    icg: 'Fonte: INEP, Indicador de Complexidade de Gestão 2025'
  };

  // ------------------------------------------------------------------ utilitários
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) { return n == null ? '-' : Number(n).toLocaleString('pt-BR'); }
  function dec(n, c) { c = c == null ? 1 : c; return n == null ? '-' : Number(n).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }); }
  function pct(n) { return n == null ? '-' : dec(n) + '%'; }
  function curto(v) {
    if (v == null) return '';
    var a = Math.abs(v);
    if (a >= 1e6) return dec(v / 1e6, 1) + ' mi';
    if (a >= 10000) return dec(v / 1000, 1) + ' mil';
    return fmt(Math.round(v));
  }
  function razao(a, b) { return b ? a / b * 100 : null; }
  function soma(arr) { return arr.reduce(function (x, y) { return x + (y || 0); }, 0); }
  function semAcento(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  var PALAVRA_COMUM = /^(ESCOLA|CRECHE|CENTRO|GRUPO|NUCLEO|NÚCLEO|CASA|JARDIM|LAR|PRE|PRÉ|COLEGIO|COLÉGIO|ESPACO|ESPAÇO|ANEXO|SALA|POLO|PÓLO)$/;
  function titulo(s) {
    // Nomes do INEP vêm em maiúsculas. A sigla inicial (EMEF, CMEI, EM) é preservada.
    var partes = String(s).trim().split(/\s+/), sigla = '';
    if (partes.length > 1 && partes[0].length <= 6 && /^[A-ZÀ-Ú.]+$/.test(partes[0]) && !PALAVRA_COMUM.test(partes[0])) sigla = partes.shift() + ' ';
    var resto = partes.join(' ').toLowerCase().replace(/(^|[\s\-'(])([a-zà-ú])/g, function (m, a, b) { return a + b.toUpperCase(); })
      .replace(/ (De|Da|Do|Das|Dos|E) /g, function (m) { return m.toLowerCase(); });
    return sigla + resto;
  }
  function ultimo(arr) { for (var i = (arr || []).length - 1; i >= 0; i--) if (arr[i] != null) return { v: arr[i], i: i }; return null; }
  function anterior(arr, i) { for (var j = i - 1; j >= 0; j--) if (arr[j] != null) return { v: arr[j], i: j }; return null; }
  function ico(nome) { return RAIZ + 'img/icons/' + nome; }
  function escolaPor(inep) { var l = S.d.escolas; for (var i = 0; i < l.length; i++) if (l[i].i === inep) return l[i]; return null; }
  function local() { return S.d.nome + ' (' + S.d.uf + ')'; }
  function brasao() { var b = S.brasoes[S.d.cod]; return b ? (b.url || RAIZ + 'img/brasoes/' + S.d.cod + '.png?v=' + VERSAO) : null; }

  // Indicadores por escola usados para colorir mapas e tabelas
  var IND = {
    ia: { rot: 'IDEB anos iniciais (2025)', v: function (e) { return e.ia; }, cortes: [4.5, 5.5, 6.5], maior: true, casas: 1 },
    'if': { rot: 'IDEB anos finais (2025)', v: function (e) { return e['if']; }, cortes: [4, 5, 6], maior: true, casas: 1 },
    ta: { rot: 'Distorção idade-série, anos iniciais (%)', v: function (e) { return e.ta; }, cortes: [10, 20, 30], maior: false, casas: 1, suf: '%' },
    tf: { rot: 'Distorção idade-série, anos finais (%)', v: function (e) { return e.tf; }, cortes: [10, 20, 30], maior: false, casas: 1, suf: '%' },
    ns: { rot: 'Nível socioeconômico (INSE)', v: function (e) { return e.ns; }, cores: INSE_COR, nomes: ROM, casas: 0 },
    cg: { rot: 'Complexidade de gestão (nível)', v: function (e) { return e.cg; }, cores: ICG_COR, nomes: ['1', '2', '3', '4', '5', '6'], casas: 0 },
    m: { rot: 'Matrículas', v: function (e) { return e.m; }, quantis: true, casas: 0 }
  };
  function prepararInd(ind, lista) {
    if (!ind.quantis) return ind;
    var v = lista.map(ind.v).filter(function (x) { return x != null && x > 0; }).sort(function (a, b) { return a - b; });
    var q = function (p) { return v.length ? v[Math.min(v.length - 1, Math.floor(p * v.length))] : 0; };
    ind.cortes = [q(0.25), q(0.5), q(0.75)];
    return ind;
  }
  function corInd(ind, v) {
    if (v == null) return '#cfd8dc';
    if (ind.cores) return ind.cores[Math.max(0, Math.min(ind.cores.length - 1, Math.round(v) - 1))];
    var c = ind.cortes, i = v < c[0] ? 0 : v < c[1] ? 1 : v < c[2] ? 2 : 3;
    if (ind.quantis) return AZUIS[i];
    return ind.maior ? SEM4[3 - i] : SEM4[i];
  }
  function textoCor(hex) {
    var r = parseInt(hex.substr(1, 2), 16), g = parseInt(hex.substr(3, 2), 16), b = parseInt(hex.substr(5, 2), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 160 ? '#1A2332' : '#fff';
  }
  function celula(ind, v) {
    if (v == null) return '<span class="var-flat">-</span>';
    var cor = corInd(ind, v), txt = ind.nomes ? ind.nomes[Math.round(v) - 1] : dec(v, ind.casas) + (ind.suf || '');
    return '<span class="celula-cor" style="background:' + cor + ';color:' + textoCor(cor) + '">' + txt + '</span>';
  }
  function legendaInd(ind) {
    var h = '<h4>' + esc(ind.rot) + '</h4>';
    if (ind.cores) {
      h += ind.cores.map(function (c, i) { return '<div class="map-legend-row"><span class="map-legend-swatch" style="background:' + c + '"></span>Nível ' + ind.nomes[i] + '</div>'; }).join('');
    } else {
      var c = ind.cortes, s = ind.suf || '', k = ind.casas;
      var faixas = ['abaixo de ' + dec(c[0], k) + s, dec(c[0], k) + ' a ' + dec(c[1], k) + s, dec(c[1], k) + ' a ' + dec(c[2], k) + s, dec(c[2], k) + s + ' ou mais'];
      var cores = ind.quantis ? AZUIS : (ind.maior ? SEM4.slice().reverse() : SEM4);
      h += faixas.map(function (f, i) { return '<div class="map-legend-row"><span class="map-legend-swatch" style="background:' + cores[i] + '"></span>' + f + '</div>'; }).join('');
    }
    return h + '<div class="map-legend-row"><span class="map-legend-swatch" style="background:#cfd8dc"></span>Sem dado</div>';
  }

  // ------------------------------------------------------------------ blocos de layout (mesmo padrão do painel de referência)
  // Filtros globais, no cabeçalho de cada seção: ano, localização, distrito e busca de escola.
  function EF() {
    var f = S.f, l = S.d.escolas;
    if (!f.loc && f.dist < 0) return l;
    return l.filter(function (e) { return (!f.loc || e.l === f.loc) && (f.dist < 0 || e.dt === f.dist); });
  }
  function terr() { return !!S.f.loc || S.f.dist >= 0; }
  function rotTerr() {
    var p = [];
    if (S.f.loc) p.push(S.f.loc === 2 ? 'zona rural' : 'zona urbana');
    if (S.f.dist >= 0) p.push('distrito ' + S.d.distritos[S.f.dist]);
    return p.join(', ');
  }
  function anoDe(lista) {
    var a = S.f.ano;
    if (a == null) return lista[lista.length - 1];
    var ok = lista.filter(function (x) { return x <= a; });
    return ok.length ? ok[ok.length - 1] : lista[0];
  }
  function selo() {
    return terr() ? '<span class="badge-estadual" title="Indicador da rede inteira. Não varia com os filtros de localização e distrito.">Rede inteira</span>' : '';
  }
  function grupoFiltro(rot, html) { return '<div class="banner-filter-group"><span class="banner-filter-label">' + rot + '</span>' + html + '</div>'; }
  function opcoes(lista, sel) {
    return lista.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === sel ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('');
  }
  function banner(icone, tit, o) {
    o = o || {};
    var fl = '', dist = S.d.distritos || [];
    if (o.anos && o.anos.length > 1) {
      var sel = o.anoTravado ? o.anos[o.anos.length - 1] : anoDe(o.anos);
      fl += grupoFiltro('Ano', '<select class="banner-filter-select" id="f-ano"' + (o.anoTravado ? ' disabled title="Com filtro de localização ou distrito, valem os dados por escola de ' + S.d.ano_censo + '"' : '') + '>' +
        opcoes(o.anos.slice().reverse().map(function (a) { return [a, a]; }), sel) + '</select>');
    }
    if (o.terr) {
      fl += grupoFiltro('Localização', '<select class="banner-filter-select" id="f-loc">' + opcoes([[0, 'Todas'], [1, 'Urbana'], [2, 'Rural']], S.f.loc) + '</select>');
      if (dist.length > 1) fl += grupoFiltro('Distrito', '<select class="banner-filter-select" id="f-dist">' + opcoes([[-1, 'Todos']].concat(dist.map(function (n, i) { return [i, n]; })), S.f.dist) + '</select>');
      fl += '<div class="banner-filter-group searchable-select"><span class="banner-filter-label">Escola</span>' +
        '<input class="banner-filter-select mun-search-input" id="f-esc" type="search" placeholder="Buscar escola" autocomplete="off"><div class="mun-dropdown-list" id="f-esc-lista"></div></div>';
    }
    return '<div class="section-banner"><div class="section-banner-bg"></div><div class="section-banner-content">' +
      '<div class="section-banner-left"><button class="hamburger" type="button" aria-label="Menu" id="btnMenu"><span></span><span></span><span></span></button>' +
      '<div class="section-banner-icon"><img src="' + ico(icone) + '" alt=""></div>' +
      '<h2>' + tit + '<span>' + esc(local()) + (o.terr && terr() ? ' | ' + esc(rotTerr()) : '') + '</span></h2><em class="banner-tag" title="Os números desta página são os oficiais do INEP para a rede municipal">Demonstração com dados reais</em></div>' +
      '<div class="section-banner-right">' + (fl ? '<div class="banner-filters">' + fl + '</div>' : '') +
      '<button type="button" class="btn-excel claro" data-excel="tudo" title="Baixar todos os dados do município em Excel">Baixar Excel</button>' +
      (brasao() ? '<span class="banner-brasao"><img src="' + brasao() + '" alt="Brasão de ' + esc(S.d.nome) + '"></span>' : '') + '</div>' +
      '</div></div>';
  }
  function buscaEscola() {
    var inp = $('f-esc'), lista = $('f-esc-lista'); if (!inp) return;
    function fechar() { lista.style.display = 'none'; }
    inp.addEventListener('input', function () {
      var q = semAcento(this.value.trim());
      if (q.length < 2) return fechar();
      var ac = EF().filter(function (e) { return semAcento(e.n).indexOf(q) >= 0; }).slice(0, 25);
      lista.innerHTML = ac.length ? ac.map(function (e) { return '<div class="mun-dd-item" data-i="' + esc(e.i) + '">' + esc(titulo(e.n)) + '</div>'; }).join('')
        : '<div class="mun-dd-info">Nenhuma escola encontrada</div>';
      lista.style.display = 'block';
    });
    lista.addEventListener('mousedown', function (ev) {
      var it = ev.target.closest('[data-i]'); if (!it) return;
      ev.preventDefault(); fechar(); inp.value = ''; boletim(it.getAttribute('data-i'));
    });
    inp.addEventListener('blur', function () { setTimeout(fechar, 150); });
    inp.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { fechar(); this.blur(); } });
  }
  function divisor(icone, texto) {
    return '<div class="section-divider"><span class="section-divider-icon"><img src="' + ico(icone) + '" alt=""></span>' +
      '<span class="section-divider-text">' + texto + '</span><span class="section-divider-line"></span></div>';
  }
  var ICO_PLANILHA = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>';
  function cartao(id, tit, fonte, altura, extra, dica) {
    return '<div class="chart-card"><div class="card-head"><div class="chart-title" id="' + id + '-t">' + tit + '</div>' + (extra || '') + '</div>' +
      (dica ? '<div class="chart-dica" id="' + id + '-d">' + dica + '</div>' : '') +
      '<div class="chart-box" style="height:' + (altura || 220) + 'px"><canvas id="' + id + '"></canvas></div>' +
      '<div class="chart-source chart-source--with-export"><span class="chart-source-text">' + fonte + '</span><span class="chart-source-actions">' +
      '<button type="button" class="export-btn export-btn--footer" data-excel-graf="' + id + '" title="Baixar os dados deste gráfico (Excel)">' + ICO_PLANILHA + '<span>Excel</span></button></span></div></div>';
  }
  function grade(cls, html, estilo) { return '<div class="charts-grid ' + (cls || '') + '"' + (estilo ? ' style="' + estilo + '"' : '') + '>' + html + '</div>'; }
  function pills(id, itens, ativo) {
    return '<div class="flx-toggle-pills" id="' + id + '">' + itens.map(function (p) {
      return '<button type="button" class="flx-pill' + (p[0] === ativo ? ' active' : '') + '" data-v="' + p[0] + '"' + (p[2] ? ' style="--pill-color:' + p[2] + '"' : '') + '>' + p[1] + '</button>';
    }).join('') + '</div>';
  }
  function ligarPills(id, fn) {
    var el = $(id); if (!el) return;
    el.addEventListener('click', function (ev) {
      var b = ev.target.closest('.flx-pill'); if (!b) return;
      Array.prototype.forEach.call(el.querySelectorAll('.flx-pill'), function (x) { x.classList.toggle('active', x === b); });
      fn(b.getAttribute('data-v'));
    });
  }
  function infoBox(tit, texto, escalaTit, escala) {
    return '<div class="info-box"><div><h4>' + tit + '</h4>' + texto + '</div><div class="escala"><h4>' + escalaTit + '</h4>' +
      escala.map(function (x) { return '<span>' + (x[0] ? '<i style="background:' + x[0] + '"></i>' : '') + x[1] + '</span>'; }).join('') + '</div></div>';
  }
  function spark(arr, cor) {
    var v = (arr || []).filter(function (x) { return x != null; });
    if (v.length < 2) return '';
    var min = Math.min.apply(null, v), max = Math.max.apply(null, v), amp = (max - min) || 1;
    var pts = v.map(function (x, i) { return (2 + i * 56 / (v.length - 1)).toFixed(1) + ',' + (22 - (x - min) / amp * 20).toFixed(1); });
    var fim = pts[pts.length - 1].split(',');
    return '<svg class="kpi-sparkline" width="60" height="24" viewBox="0 0 60 24" aria-hidden="true"><polyline points="' + pts.join(' ') +
      '" fill="none" stroke="' + cor + '" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="' + fim[0] + '" cy="' + fim[1] + '" r="2.5" fill="' + cor + '"/></svg>';
  }
  var ACC = { green: '#1d71b9', blue: '#1565C0', red: '#EE302F', yellow: '#D9A900' };
  /* k: {rot, ico, v, casas, suf, ac, serie, ant, antRot, inv (menor é melhor), unid ('pp' | 'pts' | ''), abs, dica} */
  function kpis(lista) {
    return lista.map(function (k, i) {
      var casas = k.casas || 0, txt = k.v == null ? '-' : (k.txt || dec(k.v, casas) + (k.suf || '')), rod = '';
      if (k.v != null && k.ant != null) {
        var df = k.v - k.ant, bom = k.inv ? df < 0 : df > 0;
        var cls = Math.abs(df) < 1e-9 ? 'neutral' : (k.neutro ? 'neutral' : (bom ? 'up' : 'down'));
        var seta = df > 0 ? '&#9650;' : df < 0 ? '&#9660;' : '&#9679;';
        var mag = k.unid === '%' ? dec(k.ant ? Math.abs(df) / k.ant * 100 : 0) + '%' : dec(Math.abs(df), k.unid ? 1 : casas) + (k.unid ? ' ' + k.unid : '');
        rod = '<span class="kpi-delta ' + cls + '">' + seta + ' ' + mag + '</span><span class="kpi-abs">' +
          (k.unid === '%' ? (df > 0 ? '+' : df < 0 ? '-' : '') + fmt(Math.abs(Math.round(df))) + ' ' : '') + 'vs ' + k.antRot + '</span>';
      } else if (k.abs) {
        rod = '<span class="kpi-abs">' + k.abs + '</span>';
      }
      return '<div class="kpi-card accent-' + (k.ac || 'green') + '" style="animation-delay:' + (i * 80) + 'ms" title="' + esc(k.dica || k.rot) + '">' +
        '<div class="kpi-top"><span class="kpi-label">' + k.rot + '</span><img class="kpi-icon" src="' + ico(k.ico || 'panorama.png') + '" alt=""></div>' +
        '<div class="kpi-body"><span class="kpi-value"' + (k.v != null && !k.txt && k.v >= 10 ? ' data-target="' + k.v + '" data-casas="' + casas + '" data-suf="' + (k.suf || '') + '"' : '') + '>' + txt + '</span>' +
        spark(k.serie, ACC[k.ac || 'green']) + '</div>' +
        '<div class="kpi-footer">' + (rod || '<span class="kpi-abs">&nbsp;</span>') + '</div></div>';
    }).join('');
  }
  function contar() {
    Array.prototype.forEach.call(document.querySelectorAll('.kpi-value[data-target]'), function (el) {
      var alvo = parseFloat(el.getAttribute('data-target')), casas = parseInt(el.getAttribute('data-casas') || '0', 10), suf = el.getAttribute('data-suf') || '';
      var ini = alvo * 0.7, t0 = null;
      function passo(t) {
        if (t0 === null) t0 = t;
        var p = Math.min(1, (t - t0) / 800), e = 1 - Math.pow(1 - p, 3);
        el.textContent = dec(ini + (alvo - ini) * e, casas) + suf;
        if (p < 1) requestAnimationFrame(passo);
      }
      requestAnimationFrame(passo);
    });
  }
  function pagina(sec, kpiLista, corpo, o) {
    $('main-content').innerHTML = '<div class="section-sticky">' + banner(sec.ico, sec.rot, o) +
      '<div class="kpi-strip">' + kpis(kpiLista) + '</div></div>' + corpo;
    $('main-content').scrollTop = 0; $('main-wrapper').scrollTop = 0;
    var b = $('btnMenu'), el;
    if (b) b.addEventListener('click', function () { $('sidebar').classList.toggle('open'); $('sidebar-overlay').classList.toggle('visible'); });
    if ((el = $('f-ano'))) el.addEventListener('change', function () { S.f.ano = parseInt(this.value, 10); navegar(S.view); });
    if ((el = $('f-loc'))) el.addEventListener('change', function () { S.f.loc = parseInt(this.value, 10); navegar(S.view); });
    if ((el = $('f-dist'))) el.addEventListener('change', function () { S.f.dist = parseInt(this.value, 10); navegar(S.view); });
    buscaEscola();
    contar();
  }

  // ------------------------------------------------------------------ gráficos
  var FONTE9 = { family: 'Inter', size: 9 };
  function dl(fn, o) {
    return Object.assign({ display: true, anchor: 'end', align: 'end', offset: 1, clamp: true, font: { family: 'Inter', size: 10, weight: '700' }, color: '#333',
      formatter: function (v) { return v == null ? '' : fn(v); } }, o || {});
  }
  function novo(id, cfg) {
    var el = $(id); if (!el) return null;
    if (S.charts[id]) S.charts[id].destroy();
    S.charts[id] = new Chart(el.getContext('2d'), cfg);
    return S.charts[id];
  }
  function base(o) {
    o = o || {};
    var f = o.fmt || curto;
    return {
      responsive: true, maintainAspectRatio: false, layout: { padding: { top: o.semTopo ? 4 : 16, right: o.direita || 8 } },
      plugins: {
        legend: { display: !!o.legenda, position: 'bottom', labels: { font: FONTE9, boxWidth: 10, padding: 8 } },
        tooltip: { backgroundColor: '#1A2332', titleFont: { family: 'Inter', size: 11, weight: '600' }, bodyFont: { family: 'Inter', size: 10 }, padding: 8, cornerRadius: 6,
          callbacks: { label: function (c) { var v = c.parsed[o.horizontal ? 'x' : 'y']; return ' ' + (c.dataset.label ? c.dataset.label + ': ' : '') + (v == null ? '-' : (o.tip || f)(v)); } } },
        datalabels: { display: false }
      },
      scales: {
        x: { stacked: !!o.empilhado, grid: { display: false }, ticks: { font: FONTE9 } },
        y: { stacked: !!o.empilhado, grid: { color: C.grid }, ticks: { font: FONTE9, callback: function (v) { return f(v); } }, beginAtZero: o.zero !== false, grace: '15%' }
      }
    };
  }
  /* séries: [{rot, dados, cor, tracejado, preencher, rotulos (false | 'fim')}] */
  function linha(id, rotulos, series, o) {
    o = o || {};
    var f = o.fmt || curto, op = base(Object.assign({ legenda: series.length > 1 }, o));
    if (o.min != null) { op.scales.y.min = o.min; op.scales.y.beginAtZero = false; }
    if (o.max != null) { op.scales.y.max = o.max; op.scales.y.grace = 0; }
    return novo(id, { type: 'line', data: { labels: rotulos, datasets: series.map(function (s, i) {
      var fimIdx = ultimo(s.dados);
      return { label: s.rot, data: s.dados, borderColor: s.cor, backgroundColor: s.preencher ? s.cor + '22' : s.cor, fill: !!s.preencher, borderWidth: s.tracejado ? 1.5 : 2.2,
        borderDash: s.tracejado ? [5, 4] : [], pointRadius: s.tracejado ? 1.5 : 3, pointBackgroundColor: s.cor, tension: 0.3, spanGaps: true,
        datalabels: s.rotulos === false ? { display: false } : dl(f, { align: i % 2 ? 'bottom' : 'top', anchor: i % 2 ? 'start' : 'end', offset: 3, color: s.tracejado ? '#777' : '#333',
          display: typeof s.rotulos === 'function' ? s.rotulos : s.rotulos === 'fim' ? function (c) { return !!fimIdx && c.dataIndex === fimIdx.i; } : true }) };
    }) }, options: op });
  }
  /* séries: [{rot, dados, cor (texto ou lista)}] */
  function barras(id, rotulos, series, o) {
    o = o || {};
    var f = o.fmt || curto, op = base(Object.assign({ legenda: series.length > 1 }, o));
    if (o.horizontal) {
      op.indexAxis = 'y';
      op.scales.x = { stacked: !!o.empilhado, grid: { color: C.grid }, ticks: { font: FONTE9, callback: function (v) { return o.max100 && v > 100 ? '' : f(v); } }, beginAtZero: true, grace: '15%' };
      op.scales.y = { stacked: !!o.empilhado, grid: { display: false }, ticks: { font: { family: 'Inter', size: 10 } } };
      op.layout.padding = { top: 4, right: 34 };
      if (o.max100) { op.scales.x.max = 115; op.scales.x.grace = 0; }
    } else if (o.max100) {
      op.scales.y.max = 115; op.scales.y.grace = 0;
      op.scales.y.ticks.callback = function (v) { return v > 100 ? '' : f(v); };
    }
    if (o.onClick) {
      op.onClick = function (ev, el) { if (el.length) o.onClick(el[0].index); };
      op.onHover = function (ev, el) { ev.native.target.style.cursor = el.length ? 'pointer' : 'default'; };
    }
    return novo(id, { type: 'bar', data: { labels: rotulos, datasets: series.map(function (s) {
      return { label: s.rot, data: s.dados, backgroundColor: s.cor, borderRadius: 3, maxBarThickness: o.horizontal ? 20 : 54,
        datalabels: o.empilhado ? dl(f, { anchor: 'center', align: 'center', color: '#fff', font: { family: 'Inter', size: 9, weight: '700' },
          display: function (c) { var tot = 0; c.chart.data.datasets.forEach(function (d) { tot += d.data[c.dataIndex] || 0; }); return tot > 0 && (c.dataset.data[c.dataIndex] || 0) / tot > 0.09; } })
          : dl(f, o.horizontal ? { align: 'right', offset: 3 } : { font: { family: 'Inter', size: series.length > 1 || rotulos.length > 8 ? 9 : 10, weight: '700' } }) };
    }) }, options: op });
  }
  function rosca(id, rotulos, dados, cores) {
    var tot = soma(dados);
    return novo(id, { type: 'doughnut', data: { labels: rotulos, datasets: [{ data: dados, backgroundColor: cores, borderWidth: 2, borderColor: '#fff' }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: '58%',
        plugins: { legend: { position: 'bottom', labels: { font: FONTE9, boxWidth: 10, padding: 8 } },
          tooltip: { callbacks: { label: function (c) { return ' ' + c.label + ': ' + fmt(c.parsed) + ' (' + dec(razao(c.parsed, tot)) + '%)'; } } },
          datalabels: { display: true, color: '#fff', font: { family: 'Inter', size: 11, weight: '700' }, formatter: function (v) { var p = razao(v, tot); return p >= 5 ? dec(p, 0) + '%' : ''; } } } } });
  }
  function semDado(id, msg) {
    var el = $(id); if (!el) return;
    var card = el.closest('.chart-card'), botao = card && card.querySelector('[data-excel-graf]');
    if (botao) botao.remove();                                  // sem gráfico, não há o que baixar
    el.parentNode.innerHTML = '<div class="sem-dado">' + (msg || 'Sem dado divulgado para esta rede.') + '</div>';
  }

  // ------------------------------------------------------------------ mapa e tabela de escolas
  function mapaHtml(id, tit, extra) {
    return '<div class="map-container"><div class="map-toolbar"><h3 id="' + id + '-t">' + tit + '</h3>' + (extra || '') + '</div><div class="mapa-esc" id="' + id + '"></div></div>';
  }
  // Contorno do município (malha do IBGE): limite destacado e área externa esmaecida
  function malha() {
    if (!S.malhaP) S.malhaP = fetch(RAIZ + 'dados/malha/' + S.d.cod + '.json?v=' + VERSAO).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    return S.malhaP;
  }
  function contornar(reg) {
    malha().then(function (geo) {
      if (!geo || !geo.coordinates || S.maps.indexOf(reg) < 0) return;          // sem malha, ou o mapa já foi fechado
      var polis = geo.type === 'MultiPolygon' ? geo.coordinates : [geo.coordinates];
      var aneis = polis.map(function (pol) { return pol[0].map(function (c) { return [c[1], c[0]]; }); });
      var pane = reg.map.createPane('contorno');
      pane.style.zIndex = 350; pane.style.pointerEvents = 'none';              // abaixo dos pontos das escolas
      L.polygon([[[-89, -360], [-89, 360], [89, 360], [89, -360]]].concat(aneis),
        { pane: 'contorno', stroke: false, fillColor: '#ffffff', fillOpacity: 0.62, interactive: false }).addTo(reg.map);
      reg.contorno = L.polygon(aneis.map(function (r) { return [r]; }),
        { pane: 'contorno', color: '#0A3D28', weight: 2.4, opacity: 0.95, fill: false, interactive: false }).addTo(reg.map);
      // Enquadra o município inteiro. Em municípios muito extensos, onde as escolas ocupam uma parte pequena do
      // território (Manaus, por exemplo), mantém o enquadramento nas escolas para os pontos não ficarem ilegíveis.
      var la = [], lo = [];
      aneis.forEach(function (r) { r.forEach(function (c) { la.push(c[0]); lo.push(c[1]); }); });
      var areaM = (Math.max.apply(null, la) - Math.min.apply(null, la)) * (Math.max.apply(null, lo) - Math.min.apply(null, lo));
      var cx = reg.caixa, areaP = cx ? (cx[2] - cx[0]) * (cx[3] - cx[1]) : 0;
      if (!terr() && (!cx || !areaM || areaP / areaM >= 0.12)) reg.map.fitBounds(reg.contorno.getBounds(), { padding: [14, 14] });
    });
  }
  function mapa(id, lista, ind) {
    var el = $(id); if (!el) return;
    var reg = null;
    for (var i = 0; i < S.maps.length; i++) if (S.maps[i].id === id) reg = S.maps[i];
    if (!reg) {
      var m = L.map(id, { zoomControl: true, scrollWheelZoom: true, attributionControl: false });
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18, maxNativeZoom: 16 }).addTo(m);
      L.control.attribution({ prefix: 'Leaflet | Esri | IBGE | INEP' }).addTo(m);
      reg = { id: id, map: m, camada: L.layerGroup().addTo(m), legenda: L.control({ position: 'bottomleft' }), enquadrado: false };
      reg.legenda.onAdd = function () { this._div = L.DomUtil.create('div', 'map-legend'); return this._div; };
      reg.legenda.addTo(m);
      S.maps.push(reg);
      contornar(reg);
    }
    reg.camada.clearLayers();
    prepararInd(ind, lista);
    var pts = [];
    lista.filter(function (e) { return e.la != null; }).sort(function (a, b) { return b.m - a.m; }).forEach(function (e) {
      var v = ind.v(e), txt = v == null ? 'sem dado' : (ind.nomes ? 'nível ' + ind.nomes[Math.round(v) - 1] : dec(v, ind.casas) + (ind.suf || ''));
      var mk = L.circleMarker([e.la, e.lo], { radius: 3.5 + Math.min(2.5, Math.sqrt(e.m) / 14), color: '#fff', weight: 1, fillColor: ind.corFn ? ind.corFn(e) : corInd(ind, v), fillOpacity: 0.85 });
      mk.bindTooltip('<b>' + esc(titulo(e.n)) + '</b><br>' + esc(ind.rot) + ': ' + (ind.txtFn ? ind.txtFn(e) : txt) + '<br>' + fmt(e.m) + ' matrículas');
      mk.on('click', function () { boletim(e.i); });
      mk.addTo(reg.camada);
      pts.push([e.la, e.lo]);
    });
    reg.caixa = pts.length ? [Math.min.apply(null, pts.map(function (x) { return x[0]; })), Math.min.apply(null, pts.map(function (x) { return x[1]; })),
      Math.max.apply(null, pts.map(function (x) { return x[0]; })), Math.max.apply(null, pts.map(function (x) { return x[1]; }))] : null;
    reg.legenda._div.innerHTML = (ind.legenda || legendaInd(ind)) + '<div style="margin-top:4px;color:#8896A6">' + pts.length + ' de ' + lista.length + ' escolas com localização</div>';
    if (pts.length && !reg.enquadrado) { reg.map.fitBounds(L.latLngBounds(pts).pad(0.18), { maxZoom: 15 }); reg.enquadrado = true; }
    else if (!pts.length && !reg.enquadrado) reg.map.setView([-14.2, -51.9], 4);
    setTimeout(function () { reg.map.invalidateSize(); }, 80);
  }
  /* cols: [{k, t, v: fn(e) valor para ordenar, h: fn(e) html, num}] */
  function tabelaHtml(id, tit, solta) {
    return '<div class="table-wrapper' + (solta ? ' solta' : '') + '"><div class="table-header"><h3>' + tit + '</h3><span class="tbl-conta" id="' + id + '-n"></span>' +
      '<input class="table-search" id="' + id + '-q" type="search" placeholder="Buscar escola" autocomplete="off">' +
      '<button type="button" class="btn-excel" data-excel-tab="' + id + '" title="Baixar esta tabela em Excel">Excel</button></div>' +
      '<div class="tbl-scroll"><table class="data-table demo"><thead id="' + id + '-h"></thead><tbody id="' + id + '-b"></tbody></table></div></div>';
  }
  function tabela(id, cols, lista, o) {
    o = o || {};
    var st = S.st[id] || (S.st[id] = { k: o.ordem || 'm', dir: o.dir || -1, q: '' });
    cols = [{ k: 'n', t: 'Escola', v: function (e) { return e.n; }, h: function (e) { return esc(titulo(e.n)); }, nome: 1 }].concat(cols);
    function desenhar() {
      var achou = cols.filter(function (c) { return c.k === st.k; })[0];
      var col = achou || { v: function (e) { return e.m; } }, dir = achou ? st.dir : -1;   // sem a coluna na tabela: maiores escolas primeiro
      var q = semAcento(st.q), l = lista.filter(function (e) { return !q || semAcento(e.n).indexOf(q) >= 0; }).slice().sort(function (a, b) {
        var x = col.v(a), y = col.v(b);
        if (x == null && y == null) return b.m - a.m;
        if (x == null) return 1; if (y == null) return -1;
        if (typeof x === 'string') return dir * x.localeCompare(y, 'pt-BR');
        return dir * (x - y) || b.m - a.m;
      });
      $(id + '-h').innerHTML = '<tr>' + cols.map(function (c) {
        return '<th class="' + (c.nome ? '' : 'num') + '" data-k="' + c.k + '">' + c.t + '<span class="seta">' + (st.k === c.k ? (st.dir > 0 ? '&#9650;' : '&#9660;') : '') + '</span></th>';
      }).join('') + '</tr>';
      $(id + '-b').innerHTML = l.map(function (e) {
        return '<tr data-i="' + esc(e.i) + '">' + cols.map(function (c) {
          var h = c.h ? c.h(e) : (c.v(e) == null ? '<span class="var-flat">-</span>' : fmt(c.v(e)));
          return '<td class="' + (c.nome ? 'nome' : 'num') + '">' + h + '</td>';
        }).join('') + '</tr>';
      }).join('') || '<tr><td colspan="' + cols.length + '">Nenhuma escola encontrada.</td></tr>';
      $(id + '-n').textContent = l.length + ' escolas';
      st.atual = { cols: cols, l: l };
    }
    desenhar();
    if (!st.ligado || st.el !== $(id + '-h')) {
      st.ligado = true; st.el = $(id + '-h');
      $(id + '-h').addEventListener('click', function (ev) {
        var th = ev.target.closest('th'); if (!th) return;
        var k = th.getAttribute('data-k');
        st.dir = st.k === k ? -st.dir : (k === 'n' ? 1 : -1); st.k = k;
        S.st[id].redesenhar();
      });
      $(id + '-b').addEventListener('click', function (ev) { var tr = ev.target.closest('tr[data-i]'); if (tr) boletim(tr.getAttribute('data-i')); });
      $(id + '-q').addEventListener('input', function () { st.q = this.value; S.st[id].redesenhar(); });
    }
    st.redesenhar = desenhar;
  }
  function colLocal() { var f = function (e) { return e.l === 2 ? 'Rural' : 'Urbana'; }; return { k: 'l', t: 'Local', v: function (e) { return e.l; }, h: f, x: f }; }
  function colNum(k, t) { return { k: k, t: t, v: function (e) { return e[k] || null; }, h: function (e) { return e[k] ? fmt(e[k]) : '<span class="var-flat">-</span>'; } }; }
  function colInd(k, t) { var ind = IND[k]; return { k: k, t: t, v: ind.v, h: function (e) { return celula(ind, ind.v(e)); } }; }
  function colVar(k, t, a, b) {
    var f = function (e) { return e[a] == null || e[b] == null ? null : Math.round((e[b] - e[a]) * 10) / 10; };
    return { k: k, t: t, v: f, h: function (e) { var d = f(e); return d == null ? '<span class="var-flat">-</span>' : '<span class="var-' + (d > 0 ? 'up' : d < 0 ? 'down' : 'flat') + '">' + (d > 0 ? '+' : '') + dec(d) + '</span>'; } };
  }

  // ------------------------------------------------------------------ seções
  var SECOES = [
    { id: 'home', rot: 'Início', ico: 'nav_home.png', fn: rHome, desc: 'Visão geral da rede municipal' },
    { id: 'pne', rot: 'Metas do PNE', ico: 'nav_pne.png', fn: rPne, desc: 'Situação da rede em cada objetivo do novo plano, trajetória até a meta e detalhe por escola',
      se: function () { return !!S.pne; }, descFn: pneResumo, largo: true },
    { id: 'acesso', rot: 'Acesso e Matrículas', ico: 'nav_acesso.png', fn: rAcesso, desc: 'Matrículas por etapa, tempo integral, perfil dos alunos e escolas' },
    { id: 'infra', rot: 'Infraestrutura', ico: 'nav_infra.png', fn: rInfra, desc: 'Serviços básicos, espaços, tecnologia e acessibilidade' },
    { id: 'icg', rot: 'Complexidade de Gestão', ico: 'escola.png', fn: rIcg, desc: 'Porte, turnos e etapas de cada escola' },
    { id: 'inse', rot: 'Contexto Socioeconômico (INSE)', ico: 'nav_desigualdades.png', fn: rInse, desc: 'Nível socioeconômico dos alunos por escola' },
    { id: 'docencia', rot: 'Docência', ico: 'sec_docentes.png', fn: rDoc, desc: 'Docentes, escolaridade, vínculo e razão aluno por docente' },
    { id: 'fluxo', rot: 'Fluxo e Rendimento', ico: 'sec_evolucao.png', fn: rFluxo, desc: 'Aprovação, reprovação e abandono por etapa e ano escolar' },
    { id: 'tdi', rot: 'Distorção Idade-Série', ico: 'politicas.png', fn: rTdi, desc: 'Atraso escolar por ano, localização e escola' },
    { id: 'saeb', rot: 'SAEB', ico: 'sec_saeb.png', fn: rSaeb, desc: 'Proficiência em Língua Portuguesa e Matemática' },
    { id: 'ideb', rot: 'IDEB', ico: 'nav_ideb.png', fn: rIdeb, desc: 'Evolução do índice, comparação com o estado e escolas' },
    { id: 'escolas', rot: 'Visão por Escola', ico: 'escola.png', fn: rEscolas, desc: 'Mapa, ranking e boletim individual de cada escola' },
    { id: 'dados', rot: 'Central de Dados', ico: 'territorial.png', fn: rDados, desc: 'Planilhas em Excel com os dados de cada tema e de cada escola' }
  ];
  function secoes() { return SECOES.filter(function (s) { return !s.se || s.se(); }); }
  var COMPLETA = ['Formação docente (AFD)', 'Avaliações próprias da rede', 'Comparação entre redes', 'Série histórica por escola', 'Relatórios em PDF e boletins impressos'];

  // Registro anônimo de visitas: avisa a planilha de acompanhamento que a página deste município foi aberta.
  // Vai só o código IBGE, o tipo de evento e a seção. Não conta em endereço local nem no navegador marcado com ?eu=1.
  function registrar(evento, secao) {
    try {
      if (!CFG.registroUrl || !S.d || location.protocol === 'file:' || /^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(location.hostname)) return;
      if (window.localStorage && localStorage.getItem('pdr_sem_registro') === '1') return;
      S.reg = S.reg || {};
      if (S.reg[evento + ':' + secao]) return;      // cada seção conta uma vez por carregamento da página
      S.reg[evento + ':' + secao] = 1;
      var u = CFG.registroUrl + '?m=' + S.d.cod + '&e=' + evento + '&v=' + encodeURIComponent(secao || '');
      if (window.fetch) fetch(u, { mode: 'no-cors', keepalive: true }).catch(function () {}); else (new Image()).src = u;
    } catch (e) { /* o registro nunca pode atrapalhar a página */ }
  }
  function navegar(id, semHist) {
    var sec = secoes().filter(function (s) { return s.id === id; })[0] || SECOES[0];
    Object.keys(S.charts).forEach(function (k) { S.charts[k].destroy(); }); S.charts = {};
    S.maps.forEach(function (m) { m.map.remove(); }); S.maps = [];
    S.view = sec.id;
    if (!semHist) registrar('secao', sec.id);
    document.body.classList.toggle('sidebar-hidden', sec.id === 'home');
    Array.prototype.forEach.call(document.querySelectorAll('.sidebar-tab'), function (b) { b.classList.toggle('active', b.getAttribute('data-view') === sec.id); });
    $('sidebar').classList.remove('open'); $('sidebar-overlay').classList.remove('visible');
    if (!semHist && window.history && history.replaceState) {
      var u = new URLSearchParams(location.search); u.set('m', S.d.cod); u.set('view', sec.id);
      history.replaceState(null, '', location.pathname + '?' + u.toString());
    }
    sec.fn(sec);
  }

  // ---- Início (mesma estrutura da página inicial do painel de referência: banner, cartões e rodapé, sem barra lateral)
  var URL_CENSO = 'https://www.gov.br/inep/pt-br/areas-de-atuacao/pesquisas-estatisticas-e-indicadores/censo-escolar';
  var URL_CADERNO_CENSO = 'https://download.inep.gov.br/publicacoes/institucionais/estatisticas_e_indicadores/cadernos_de_conceitos_2025.pdf';
  function homeDiv(texto, margem) {
    return '<div class="home-divider" style="margin:' + margem + '"><span class="home-divider-line"></span><span class="home-divider-text">' + texto + '</span><span class="home-divider-line"></span></div>';
  }
  function homeCard(o, i) {
    var attr = o.nav ? ' data-nav="' + o.nav + '"' : ' href="' + esc(o.url) + '" target="_blank" rel="noopener" style="text-decoration:none"';
    return '<' + (o.nav ? 'div' : 'a') + ' class="home-card' + (o.largo ? ' col-span-2' : '') + '"' + attr + (i != null ? ' style="animation: fadeSlideUp .5s ease ' + (0.2 + i * 0.06).toFixed(2) + 's both"' : '') + '>' +
      '<div class="home-card-icon"><img src="' + ico(o.ico) + '" alt=""></div><div class="home-card-text"><div class="home-card-title">' + esc(o.rot) + '</div><div class="home-card-desc">' + esc(o.desc) + '</div></div>' +
      '<span class="home-card-arrow">' + (o.nav ? '&#8250;' : '&#8599;') + '</span></' + (o.nav ? 'div' : 'a') + '>';
  }
  // Bloco de seção do Início: ícone, seta, título e descrição. A ordem (--i) escalona a animação de entrada.
  function homeTile(s, i) {
    return '<div class="sec-tile' + (s.largo ? ' largo' : '') + '" data-nav="' + s.id + '" role="link" tabindex="0" style="--i:' + i + '">' +
      '<div class="sec-tile-top"><span class="sec-tile-ico"><img src="' + ico(s.ico) + '" alt=""></span>' +
      '<span class="sec-tile-seta" aria-hidden="true"><svg viewBox="0 0 16 16" width="12" height="12"><path d="M5.5 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span></div>' +
      '<div class="sec-tile-txt"><div class="sec-tile-tit">' + esc(s.rot.replace(' (INSE)', '')) + '</div><div class="sec-tile-desc">' + esc(s.descFn ? s.descFn() : s.desc) + '</div></div></div>';
  }
  // Clique, teclado e efeito de inclinação com foco de luz que acompanha o mouse (só com mouse e sem "reduzir movimento")
  function efeitosHome() {
    var mm = window.matchMedia ? function (q) { return window.matchMedia(q).matches; } : function () { return false; };
    var animar = mm('(hover: hover) and (pointer: fine)') && !mm('(prefers-reduced-motion: reduce)');
    Array.prototype.forEach.call($('main-content').querySelectorAll('.sec-tile'), function (c) {
      c.addEventListener('click', function () { navegar(c.getAttribute('data-nav')); });
      c.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); navegar(c.getAttribute('data-nav')); } });
      if (!animar) return;
      c.addEventListener('pointermove', function (ev) {
        var r = c.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
        c.style.setProperty('--mx', (x * 100).toFixed(1) + '%'); c.style.setProperty('--my', (y * 100).toFixed(1) + '%');
        c.style.setProperty('--ry', ((x - 0.5) * 9).toFixed(2) + 'deg'); c.style.setProperty('--rx', ((0.5 - y) * 9).toFixed(2) + 'deg');
      });
      c.addEventListener('pointerleave', function () { c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); });
    });
  }
  function rHome() {
    var d = S.d, foto = S.fotos[d.cod], br = brasao(), credB = S.brasoes[d.cod];
    var blocos = secoes().filter(function (s) { return s.id !== 'home' && s.id !== 'dados'; });
    var docs = [{ nav: 'dados', ico: 'territorial.png', rot: 'Central de Dados', desc: 'Baixe os dados do painel em planilha (.xlsx), por tema' }];
    if (CFG.referenciaUrl) docs.push({ url: CFG.referenciaUrl, ico: 'panorama.png', rot: CFG.referenciaNome || 'Painel de referência', desc: 'Painel completo em funcionamento, na rede estadual do Rio Grande do Sul' });
    docs.push({ url: URL_CADERNO_CENSO, ico: 'politicas.png', rot: 'Caderno de Conceitos do Censo', desc: 'Definições e orientações oficiais dos indicadores (INEP), em PDF' },
      { url: URL_CENSO, ico: 'sec_evolucao.png', rot: 'Portal do Censo Escolar (INEP)', desc: 'Microdados, notas técnicas e indicadores educacionais' });
    // "pos" (0 a 100) é a altura da foto que aparece na faixa do banner: 0 mostra o topo, 100 a base (definido por gerador/enquadrar_fotos.py)
    var enquadre = foto && foto.pos != null ? ';background-position:center ' + Math.max(0, Math.min(100, Number(foto.pos) || 0)) + '%' : '';
    var fundo = foto ? ' style="background-image:linear-gradient(180deg, rgba(6,40,26,.50) 0%, rgba(6,40,26,.74) 100%), url(' + foto.url + ')' + enquadre + '"' : '';
    function credito(c, rot) { return c ? rot + ': <a href="' + esc(c.pagina) + '" target="_blank" rel="noopener">' + esc(c.autor || 'Wikimedia Commons') + '</a>' + (c.licenca ? ' (' + esc(c.licenca) + ')' : '') + ', via Wikimedia Commons. ' : ''; }
    document.body.classList.add('sidebar-hidden');
    $('main-content').innerHTML =
      '<div class="home-wrap"><header class="home-banner' + (foto ? ' com-foto' : '') + '" role="banner"><div class="home-banner-bg"' + fundo + '></div>' +
        '<span class="home-tag" title="Os números desta página são os oficiais do INEP para a rede municipal">Demonstração com dados reais</span>' +
        '<div class="home-banner-inner">' + (br ? '<img class="home-banner-flag brasao" src="' + br + '" alt="Brasão de ' + esc(d.nome) + '">' : '') +
        '<h1 class="home-banner-title"><span class="home-banner-title-main">Painel de Indicadores</span><span class="home-banner-title-sub">da Educação de ' + esc(d.nome) + '</span></h1></div>' +
        (foto ? '<a class="home-credito" href="' + esc(foto.pagina) + '" target="_blank" rel="noopener">Foto: ' + esc(foto.autor || 'Wikimedia Commons') + (foto.licenca ? ', ' + esc(foto.licenca) : '') + '</a>' : '') +
      '</header><div class="home-content">' +
        homeDiv('Explorar Seções', '8px 0 16px') +
        '<div class="sec-grid' + (blocos.length > 10 ? ' seis' : '') + '">' + blocos.map(homeTile).join('') + '</div>' +
        homeDiv('Documentos e Recursos', '28px 0 16px') +
        '<div class="home-grid' + (docs.length === 3 ? ' home-grid-docs' : '') + '">' + docs.map(function (o) { return homeCard(o); }).join('') + '</div>' +
        '<div class="home-footer" style="margin-top:32px"><div class="home-footer-text">Rede municipal de ensino de ' + esc(local()) + '<br>' +
          'Demonstração com dados reais: os números são os oficiais do INEP para esta rede. Página independente, não é um canal oficial da prefeitura. A página conta as visitas, sem identificar quem acessa.' +
          ((foto || credB) ? '<br>' + credito(foto, 'Foto') + credito(credB, 'Brasão') : '') + '</div>' +
          (br ? '<div class="home-footer-logos"><img src="' + br + '" alt="Brasão de ' + esc(d.nome) + '" style="height:64px"></div>' : '') +
        '</div></div></div>';
    $('main-content').scrollTop = 0; $('main-wrapper').scrollTop = 0;
    Array.prototype.forEach.call($('main-content').querySelectorAll('.home-card[data-nav]'), function (c) {
      c.addEventListener('click', function () { navegar(c.getAttribute('data-nav')); });
    });
    efeitosHome();
  }
  function graficoIdeb(id, simples, anoMax) {
    var d = S.d.ideb, i0 = 0, i1 = d.anos.length;
    if (anoMax) { i1 = 0; d.anos.forEach(function (x, i) { if (x <= anoMax) i1 = i + 1; }); }
    while (i0 < i1 - 1 && d.ai[i0] == null && d.af[i0] == null) i0++;
    var cut = function (x) { return x.slice(i0, i1); };
    var series = [{ rot: 'Anos iniciais', dados: cut(d.ai), cor: C.pri }, { rot: 'Anos finais', dados: cut(d.af), cor: C.orange }];
    if (!simples) series.push({ rot: S.d.uf + ' (pública), iniciais', dados: cut(d.uf_ai), cor: C.pri, tracejado: true, rotulos: 'fim' },
      { rot: S.d.uf + ' (pública), finais', dados: cut(d.uf_af), cor: C.orange, tracejado: true, rotulos: 'fim' });
    if (!ultimo(cut(d.ai)) && !ultimo(cut(d.af))) return semDado(id);
    linha(id, cut(d.anos), series, { fmt: function (v) { return dec(v); }, zero: false, legenda: true });
  }

  // ---- Acesso e Matrículas (mesmos eixos do painel de referência, com o que existe para redes municipais)
  function rAcesso(sec) {
    var d = S.d, a = d.acesso, T = terr(), ano = T ? d.ano_censo : anoDe(a.anos), n = a.anos.indexOf(ano) + 1, i = n - 1, E = EF(), ac = d.ano_censo;
    var st = S.st.acesso || (S.st.acesso = { intp: 'total' });
    var somaE = function (k) { return soma(E.map(function (e) { return e[k]; })); };
    var CH = { 'Creche': 'mc', 'Pré-escola': 'mp', 'Anos iniciais': 'ma', 'Anos finais': 'mf', 'EJA': 'me' };
    var cores = { 'Creche': C.yellow, 'Pré-escola': '#F9A825', 'Anos iniciais': C.teal, 'Anos finais': C.orange, 'EJA': '#1565C0' };
    var icones = { 'Creche': 'infantil.png', 'Pré-escola': 'infantil.png', 'Anos iniciais': 'fundamental.png', 'Anos finais': 'fundamental.png', 'EJA': 'eja.png' };
    var tot = T ? somaE('m') : a.total[i], valEt = function (e) { return T ? somaE(CH[e.nome]) : e.v[i]; };
    var ant = function (s) { return n > 1 ? s[n - 2] : null; }, antRot = n > 1 ? a.anos[n - 2] : null, rec = 'Recorte: ' + rotTerr();
    var serieEt = function (nome) { var e = a.etapas.filter(function (x) { return x.nome === nome; })[0]; return e ? e.v : a.anos.map(function () { return 0; }); };
    var lista = T ? [
      { rot: 'Escolas', ico: 'escola.png', v: E.length, abs: rec }, { rot: 'Matrículas', ico: 'matriculas.png', v: tot, abs: rec }
    ].concat(a.etapas.map(function (e) { return { rot: e.nome, ico: icones[e.nome], v: valEt(e), ac: 'blue', abs: pct(razao(valEt(e), tot)) + ' das matrículas' }; })) : [
      { rot: 'Escolas', ico: 'escola.png', v: a.escolas[i], serie: a.escolas.slice(0, n), ant: ant(a.escolas), antRot: antRot, neutro: true },
      { rot: 'Matrículas', ico: 'matriculas.png', v: tot, serie: a.total.slice(0, n), ant: ant(a.total), antRot: antRot, unid: '%' }
    ].concat(a.etapas.map(function (e) {
      return { rot: e.nome, ico: icones[e.nome], v: e.v[i], serie: e.v.slice(0, n), ant: ant(e.v), antRot: antRot, unid: '%', ac: 'blue' };
    }));
    var uma = 'grid-template-columns:1fr;gap:10px', duas = 'grid-template-columns:1fr 1fr;gap:10px';
    pagina(sec, lista,
      divisor('panorama.png', 'Panorama da Rede') +
      grade('', cartao('ac-serie', 'Evolução de matrículas', F.censo, 220, selo()) +
        cartao('ac-etapa', 'Matrículas por Etapa (' + ano + ')', F.censo, 220, '', 'Clique em uma barra deste gráfico para ver a evolução de matrículas da etapa no gráfico ao lado'), duas) +
      grade('', cartao('ac-int', 'Educação Integral, evolução', F.censo, 200, selo(), '&nbsp;'), uma) +
      grade('', cartao('ac-intp', 'Educação Integral, proporção do total de matrículas (%)', F.censo, 220,
        pills('ac-intp-pills', [['total', 'Todas as etapas'], ['inf', 'Educação infantil', C.yellow], ['ai', 'Anos iniciais', C.teal], ['af', 'Anos finais', C.orange]], st.intp) + selo()), uma) +
      grade('', cartao('ac-faixa', 'Matrículas por Faixa Etária (' + ano + ')', F.censo, 220, selo()) + cartao('ac-not', 'Matrículas Noturnas, evolução', F.censo, 220, selo()), 'grid-template-columns:1fr 2fr;gap:10px') +
      divisor('social.png', 'Recortes Sociais') +
      grade('', cartao('ac-raca', 'Evolução por Raça/Cor', F.censo + '. Clique na legenda para ocultar ou exibir uma série.', 210, selo()) +
        cartao('ac-sexo', 'Distribuição por Sexo (' + ano + ')', F.censo, 220, selo()) +
        cartao('ac-locdif', 'Localização Diferenciada, matrículas (' + ac + ')', F.censo, 220, selo()), 'grid-template-columns:2fr 1fr 1fr;gap:10px') +
      divisor('acessibilidade.png', 'Educação Especial') +
      grade('g3', cartao('ac-esp-evo', 'Alunos da Ed. Especial, evolução', F.censo, 200, selo()) +
        cartao('ac-esp-tipo', 'Classes Comuns e Exclusivas (' + ano + ')', F.censo, 200, selo()) +
        cartao('ac-esp-etapa', 'Ed. Especial (Classes Comuns) por Etapa (' + ac + ')', F.censo, 200, selo())) +
      divisor('fundamental.png', 'Matrículas por Ano Escolar e na Educação Infantil') +
      grade('', cartao('ac-fund', 'Ensino Fundamental, por ano escolar (' + ac + ')', F.censo, 250, selo()) + cartao('ac-inf', 'Educação Infantil, creche e pré-escola', F.censo, 250, selo()), duas) +
      divisor('eja.png', 'Matrículas por Turno (' + ac + ')') +
      grade('', cartao('ac-turno', 'Diurno e Noturno, por etapa', F.censo, 260, selo()), uma) +
      divisor('territorial.png', 'Distribuição Territorial, visão por escola') +
      '<div class="map-table-row largo">' + mapaHtml('ac-mapa', 'Mapa (' + ac + '), escolas por número de matrículas') + tabelaHtml('ac-tab', 'Tabela de Escolas') + '</div>',
      { anos: a.anos, terr: true, anoTravado: T });

    // Panorama
    function serie(nome) {
      var e = nome && a.etapas.filter(function (x) { return x.nome === nome; })[0];
      $('ac-serie-t').textContent = 'Evolução de ' + (e ? e.nome.toLowerCase() : 'matrículas') + ' (' + a.anos[0] + ' a ' + ano + ')';
      linha('ac-serie', a.anos.slice(0, n), [{ rot: e ? e.nome : 'Matrículas', dados: (e ? e.v : a.total).slice(0, n), cor: e ? cores[e.nome] : C.pri, preencher: true }], { zero: false });
    }
    serie(null);
    var sel = null;
    barras('ac-etapa', a.etapas.map(function (e) { return e.nome; }), [{ rot: 'Matrículas', dados: a.etapas.map(valEt), cor: a.etapas.map(function (e) { return cores[e.nome]; }) }],
      { fmt: fmt, onClick: function (k) { var nome = a.etapas[k].nome; sel = sel === nome ? null : nome; serie(sel); } });

    // Educação integral
    var I = a.int_s, intTot = a.anos.map(function (x, k) { return I.inf[k] + I.ai[k] + I.af[k]; });
    var baseInf = a.anos.map(function (x, k) { return serieEt('Creche')[k] + serieEt('Pré-escola')[k]; }), baseAi = serieEt('Anos iniciais'), baseAf = serieEt('Anos finais');
    if (soma(intTot.slice(0, n))) {
      barras('ac-int', a.anos.slice(0, n), [{ rot: 'Educação infantil', dados: I.inf.slice(0, n), cor: C.yellow }, { rot: 'Anos iniciais', dados: I.ai.slice(0, n), cor: C.teal }, { rot: 'Anos finais', dados: I.af.slice(0, n), cor: C.orange }],
        { empilhado: true, legenda: true });
      if (n > 1) {
        var df = intTot[i] - intTot[i - 1];
        $('ac-int-d').innerHTML = '<b>' + (df > 0 ? '+' : df < 0 ? '-' : '') + fmt(Math.abs(df)) + '</b> matrículas em tempo integral de ' + a.anos[i - 1] + ' para ' + ano +
          (intTot[i - 1] ? ' (' + (df > 0 ? '+' : '') + dec(df / intTot[i - 1] * 100) + '%)' : '') + '. Total em ' + ano + ': <b>' + fmt(intTot[i]) + '</b>.';
      }
    } else semDado('ac-int', 'A rede não registrou matrículas em tempo integral no período.');
    function intPct() {
      var num = { total: intTot, inf: I.inf, ai: I.ai, af: I.af }[st.intp];
      var den = { total: a.anos.map(function (x, k) { return baseInf[k] + baseAi[k] + baseAf[k]; }), inf: baseInf, ai: baseAi, af: baseAf }[st.intp];
      var cor = { total: C.pri, inf: '#D9A900', ai: C.teal, af: C.orange }[st.intp], rot = { total: 'Todas as etapas', inf: 'Educação infantil', ai: 'Anos iniciais', af: 'Anos finais' }[st.intp];
      var v = num.map(function (x, k) { return den[k] ? Math.round(x / den[k] * 1000) / 10 : null; }).slice(0, n);
      if (!v.some(function (x) { return x != null; })) return semDado('ac-intp');
      linha('ac-intp', a.anos.slice(0, n), [{ rot: rot, dados: v, cor: cor, preencher: true }], { fmt: function (x) { return dec(x) + '%'; } });
    }
    intPct();
    ligarPills('ac-intp-pills', function (v) { st.intp = v; intPct(); });

    // Faixa etária e noturno
    barras('ac-faixa', a.faixas, [{ rot: 'Matrículas', dados: a.faixa[i], cor: C.pri }], { horizontal: true, fmt: fmt, tip: function (v) { return fmt(v) + ' (' + pct(razao(v, a.total[i])) + ')'; } });
    if (soma(a.noturno.slice(0, n))) linha('ac-not', a.anos.slice(0, n), [{ rot: 'Matrículas noturnas', dados: a.noturno.slice(0, n), cor: C.purple, preencher: true }], { fmt: fmt });
    else semDado('ac-not', 'A rede não registrou matrículas no turno da noite no período.');

    // Recortes sociais
    var corRaca = { 'Branca': '#78909C', 'Parda': '#8D6E63', 'Preta': '#37474F', 'Amarela': '#FFCB04', 'Indígena': '#1d71b9', 'Não declarada': '#B0BEC5' };
    linha('ac-raca', a.anos.slice(0, n), a.raca.filter(function (r) { return soma(r.v) > 0; }).map(function (r) { return { rot: r.nome, dados: r.v.slice(0, n), cor: corRaca[r.nome], rotulos: 'fim' }; }),
      { fmt: curto, tip: fmt, legenda: true, direita: 34 });
    rosca('ac-sexo', ['Feminino', 'Masculino'], a.sexo_s[i], [C.red, '#1976D2']);
    var ld = a.locdif.filter(function (x) { return x.v > 0; });
    if (ld.length) barras('ac-locdif', ld.map(function (x) { return x.nome; }), [{ rot: 'Matrículas', dados: ld.map(function (x) { return x.v; }), cor: [C.green, C.orange, C.purple, C.teal] }], { fmt: fmt });
    else semDado('ac-locdif', 'Nenhuma escola da rede em área de assentamento, terra indígena ou comunidade quilombola.');

    // Educação especial
    if (soma(a.esp_s.slice(0, n))) linha('ac-esp-evo', a.anos.slice(0, n), [{ rot: 'Alunos da educação especial', dados: a.esp_s.slice(0, n), cor: C.purple, preencher: true }], { fmt: fmt, zero: false });
    else semDado('ac-esp-evo');
    if (a.esp_cc[i] + a.esp_ce[i] > 0) rosca('ac-esp-tipo', ['Classes comuns', 'Classes exclusivas'], [a.esp_cc[i], a.esp_ce[i]], [C.pri, C.yellow]);
    else semDado('ac-esp-tipo');
    if (a.esp_etapa.length) barras('ac-esp-etapa', a.esp_etapa.map(function (x) { return x.nome; }), [{ rot: 'Alunos em classes comuns', dados: a.esp_etapa.map(function (x) { return x.v; }), cor: C.purple }], { fmt: fmt });
    else semDado('ac-esp-etapa');

    // Por ano escolar e educação infantil
    if (soma(a.serie_fund)) barras('ac-fund', ANOS_ESC.map(function (x) { return x + ' ano'; }), [{ rot: 'Matrículas', dados: a.serie_fund, cor: a.serie_fund.map(function (v, k) { return k < 5 ? C.teal : C.orange; }) }], { fmt: fmt });
    else semDado('ac-fund', 'A rede não oferta ensino fundamental.');
    var inf = [{ rot: 'Creche', dados: serieEt('Creche').slice(0, n), cor: '#D9A900' }, { rot: 'Pré-escola', dados: serieEt('Pré-escola').slice(0, n), cor: C.orange }].filter(function (x) { return soma(x.dados) > 0; });
    if (inf.length) linha('ac-inf', a.anos.slice(0, n), inf, { fmt: curto, tip: fmt, zero: false, legenda: true });
    else semDado('ac-inf', 'A rede não oferta educação infantil.');

    // Turno
    if (a.turno.length) barras('ac-turno', a.turno.map(function (x) { return x.nome; }), [{ rot: 'Diurno', dados: a.turno.map(function (x) { return x.d; }), cor: C.yellow }, { rot: 'Noturno', dados: a.turno.map(function (x) { return x.n; }), cor: C.priDark }],
      { fmt: curto, tip: fmt, legenda: true });
    else semDado('ac-turno');

    // Território
    mapa('ac-mapa', E, IND.m);
    tabela('ac-tab', [colLocal(), colNum('m', 'Mat.'), colNum('mc', 'Creche'), colNum('mp', 'Pré'), colNum('ma', 'Iniciais'), colNum('mf', 'Finais'), colNum('me', 'EJA'), colNum('t', 'Turmas')], E);
  }

  // ---- Infraestrutura
  function rInfra(sec) {
    var d = S.d, inf = d.infra, ano = d.ano_censo, ant = d.ano_ant, T = terr(), E = EF();
    var grupos = []; inf.forEach(function (x) { if (grupos.indexOf(x.g) < 0) grupos.push(x.g); });
    var st = S.st.infra || (S.st.infra = { g: 'Tecnologia', i: 14 });
    function pctEsc(i) {                                   // % das escolas do recorte com o recurso
      var com = 0, tot = 0;
      E.forEach(function (e) { var b = e.x.charAt(i); if (b !== '-') { tot++; if (b === '1') com++; } });
      return tot ? Math.round(com / tot * 1000) / 10 : null;
    }
    var val = inf.map(function (x, i) { return T ? pctEsc(i) : x.pct; });
    function k(rot, nome, icone) {
      var i = -1; inf.forEach(function (x, j) { if (x.nome === nome) i = j; });
      var v = i < 0 ? null : val[i];
      return { rot: rot, ico: icone, v: v, casas: 1, suf: '%', txt: v == null ? null : dec(v) + '%', ant: T || i < 0 ? null : inf[i].ant, antRot: ant, unid: 'pp', abs: T ? 'Recorte: ' + rotTerr() : null, ac: v >= 80 ? 'green' : v >= 50 ? 'yellow' : 'red' };
    }
    pagina(sec, [
      { rot: 'Escolas', ico: 'escola.png', v: E.length, abs: T ? 'Recorte: ' + rotTerr() : null },
      k('Internet', 'Internet', 'internet.png'), k('Biblioteca ou sala de leitura', 'Biblioteca ou sala de leitura', 'biblioteca.png'),
      k('Quadra de esportes', 'Quadra de esportes', 'quadra.png'), k('Lab. de informática', 'Laboratório de informática', 'laboratorio.png'),
      k('Acessibilidade', 'Algum recurso de acessibilidade', 'acessibilidade.png')
    ],
      divisor('sec_infra.png', 'Indicadores por Categoria') +
      '<div class="infra-cat-tabs" id="inf-tabs">' + grupos.map(function (g) { return '<button type="button" class="infra-cat-tab' + (g === st.g ? ' active' : '') + '" data-g="' + esc(g) + '">' + g + '</button>'; }).join('') + '</div>' +
      grade('', cartao('inf-main', '', F.censo + (T ? ' ' + ano : ' ' + ant + ' e ' + ano) + '. Percentual de escolas municipais em atividade.', 280), 'grid-template-columns:1fr') +
      divisor('territorial.png', 'Distribuição Territorial') +
      '<div class="map-table-row largo">' + mapaHtml('inf-mapa', 'Escolas com e sem o recurso',
        '<select id="inf-sel">' + inf.map(function (x, i) { return '<option value="' + i + '"' + (i === st.i ? ' selected' : '') + '>' + esc(x.nome) + '</option>'; }).join('') + '</select>') +
      tabelaHtml('inf-tab', 'Recursos por escola') + '</div>',
      { terr: true });

    function desenhar() {
      var idx = []; inf.forEach(function (x, i) { if (x.g === st.g) idx.push(i); });
      var p1 = function (v) { return dec(v, 0) + '%'; }, p2 = function (v) { return dec(v) + '%'; };
      $('inf-main-t').textContent = st.g + (T ? ', ' + ano : ', ' + ant + ' e ' + ano) + ' (% das escolas)';
      barras('inf-main', idx.map(function (i) { return inf[i].nome; }), T ? [{ rot: String(ano), dados: idx.map(function (i) { return val[i]; }), cor: C.ano1 }]
        : [{ rot: String(ant), dados: idx.map(function (i) { return inf[i].ant; }), cor: C.ano0 }, { rot: String(ano), dados: idx.map(function (i) { return inf[i].pct; }), cor: C.ano1 }],
        { fmt: p1, tip: p2, max100: true, legenda: !T });
      tabela('inf-tab', idx.map(function (i) {
        return { k: 'x' + i, t: inf[i].nome, v: function (e) { var b = e.x.charAt(i); return b === '-' ? null : Number(b); }, x: function (e) { return simNao(e.x.charAt(i)); },
          h: function (e) { var b = e.x.charAt(i); return b === '-' ? '<span class="var-flat">-</span>' : '<span class="ponto" style="background:' + (b === '1' ? SEM4[0] : SEM4[3]) + '" title="' + (b === '1' ? 'Sim' : 'Não') + '"></span>'; } };
      }), E);
    }
    function mapear() {
      var i = st.i, nome = inf[i].nome;
      mapa('inf-mapa', E, { rot: nome, v: function (e) { var b = e.x.charAt(i); return b === '-' ? null : Number(b); },
        corFn: function (e) { var b = e.x.charAt(i); return b === '1' ? SEM4[0] : b === '0' ? SEM4[3] : '#cfd8dc'; },
        txtFn: function (e) { var b = e.x.charAt(i); return b === '1' ? 'sim' : b === '0' ? 'não' : 'não informado'; },
        legenda: '<h4>' + esc(nome) + '</h4><div class="map-legend-row"><span class="map-legend-swatch" style="background:' + SEM4[0] + '"></span>Possui</div>' +
          '<div class="map-legend-row"><span class="map-legend-swatch" style="background:' + SEM4[3] + '"></span>Não possui</div>' });
    }
    desenhar(); mapear();
    $('inf-tabs').addEventListener('click', function (ev) {
      var b = ev.target.closest('.infra-cat-tab'); if (!b) return;
      st.g = b.getAttribute('data-g');
      Array.prototype.forEach.call(this.children, function (x) { x.classList.toggle('active', x === b); });
      desenhar();
    });
    $('inf-sel').addEventListener('change', function () { st.i = parseInt(this.value, 10); mapear(); });
  }

  // ---- Complexidade de Gestão
  function rIcg(sec) {
    var E = EF(), n = [0, 0, 0, 0, 0, 0];
    E.forEach(function (e) { if (e.cg >= 1 && e.cg <= 6) n[e.cg - 1]++; });
    var tot = soma(n), maior = n.indexOf(Math.max.apply(null, n));
    var media = tot ? n.reduce(function (s, q, i) { return s + q * (i + 1); }, 0) / tot : null;
    pagina(sec, [
      { rot: 'Escolas classificadas', ico: 'escola.png', v: tot, abs: 'de ' + E.length + ' escolas' },
      { rot: 'Nível médio', ico: 'panorama.png', v: media, casas: 1, ac: 'blue' },
      { rot: 'Nível predominante', ico: 'politicas.png', v: tot ? maior + 1 : null, txt: tot ? 'Nível ' + (maior + 1) : null, abs: tot ? pct(razao(n[maior], tot)) + ' das escolas' : '', ac: 'blue' },
      { rot: 'Alta complexidade', ico: 'territorial.png', v: n[4] + n[5], abs: 'Níveis 5 e 6, ' + pct(razao(n[4] + n[5], tot)), ac: 'yellow' }
    ],
      infoBox('O que é o indicador de complexidade de gestão?', 'O INEP classifica cada escola em seis níveis conforme o porte (matrículas), o número de turnos, a quantidade de etapas oferecidas e a etapa mais avançada. Quanto maior o nível, mais complexa é a gestão da unidade. Ajuda a dimensionar equipe gestora e apoio da secretaria.',
        'Escala', [[ICG_COR[0], 'Nível 1: porte pequeno, turno único, uma etapa'], [ICG_COR[2], 'Níveis 2 a 4: porte e turnos crescentes'], [ICG_COR[5], 'Níveis 5 e 6: grande porte, três turnos, várias etapas']]) +
      divisor('panorama.png', 'Distribuição das Escolas') +
      grade('', cartao('icg-dist', 'Escolas por nível de complexidade (2025)', F.icg) + cartao('icg-mat', 'Matrículas por nível de complexidade (2025)', F.icg + ' e Censo Escolar')) +
      divisor('territorial.png', 'Distribuição Territorial') +
      '<div class="map-table-row largo">' + mapaHtml('icg-mapa', 'Escolas por nível de complexidade') + tabelaHtml('icg-tab', 'Complexidade por escola') + '</div>',
      { terr: true });
    if (!tot) { semDado('icg-dist'); semDado('icg-mat'); }
    else {
      var rot = n.map(function (q, i) { return 'Nível ' + (i + 1); });
      barras('icg-dist', rot, [{ rot: 'Escolas', dados: n, cor: ICG_COR }], { fmt: fmt, tip: function (v) { return fmt(v) + ' escolas (' + pct(razao(v, tot)) + ')'; } });
      var mat = [0, 0, 0, 0, 0, 0]; E.forEach(function (e) { if (e.cg) mat[e.cg - 1] += e.m; });
      barras('icg-mat', rot, [{ rot: 'Matrículas', dados: mat, cor: ICG_COR }], { tip: fmt });
    }
    mapa('icg-mapa', E, IND.cg);
    tabela('icg-tab', [colLocal(), colInd('cg', 'Nível'), colNum('m', 'Matrículas'), colNum('t', 'Turmas'), colNum('d', 'Docentes')], E, { ordem: 'cg' });
  }

  // ---- INSE
  function rInse(sec) {
    var d = S.d, T = terr(), E = EF(), n = [0, 0, 0, 0, 0, 0, 0, 0];
    E.forEach(function (e) { if (e.ns >= 1 && e.ns <= 8) n[e.ns - 1]++; });
    var tot = soma(n), maior = n.indexOf(Math.max.apply(null, n)), vuln = n[0] + n[1] + n[2] + n[3], im = T ? null : d.contexto.inse_media;
    pagina(sec, [
      { rot: 'INSE médio', ico: 'social.png', v: im, casas: 2, txt: im == null ? null : dec(im, 2), abs: T ? 'Disponível para a rede inteira' : 'Média simples das escolas', ac: 'blue' },
      { rot: 'Nível predominante', ico: 'panorama.png', v: tot ? maior + 1 : null, txt: tot ? 'Nível ' + ROM[maior] : null, abs: tot ? pct(razao(n[maior], tot)) + ' das escolas' : '', ac: 'blue' },
      { rot: 'Escolas vulneráveis', ico: 'nav_desigualdades.png', v: vuln, abs: 'Até o nível IV, ' + pct(razao(vuln, tot)), ac: vuln ? 'red' : 'green' },
      { rot: 'Escolas com INSE', ico: 'escola.png', v: tot, abs: 'de ' + E.length + ' escolas' }
    ],
      infoBox('O que é o INSE?', 'O Indicador de Nível Socioeconômico é calculado pelo INEP a partir do questionário do SAEB, com a escolaridade dos pais e a posse de bens e serviços das famílias. Cada escola é classificada em oito níveis. Serve para comparar resultados entre escolas de contexto parecido e orientar a distribuição de recursos.',
        'Escala', [[INSE_COR[0], 'Níveis I e II: mais baixo'], [INSE_COR[3], 'Níveis III e IV: médio-baixo'], [INSE_COR[5], 'Níveis V e VI: médio-alto'], [INSE_COR[7], 'Níveis VII e VIII: mais alto']]) +
      divisor('panorama.png', 'Distribuição das Escolas') +
      grade('', cartao('inse-dist', 'Escolas por nível INSE (2023)', F.inse) + cartao('inse-ideb', 'IDEB dos anos iniciais por nível INSE (2025)', F.inse + ' e IDEB 2025. Média simples das escolas de cada nível.')) +
      divisor('territorial.png', 'Distribuição Territorial') +
      '<div class="map-table-row largo">' + mapaHtml('inse-mapa', 'Escolas por nível socioeconômico') + tabelaHtml('inse-tab', 'Contexto e resultado por escola') + '</div>',
      { terr: true });
    if (!tot) { semDado('inse-dist'); semDado('inse-ideb'); }
    else {
      var idx = []; n.forEach(function (q, i) { if (q > 0) idx.push(i); });
      barras('inse-dist', idx.map(function (i) { return 'Nível ' + ROM[i]; }), [{ rot: 'Escolas', dados: idx.map(function (i) { return n[i]; }), cor: idx.map(function (i) { return INSE_COR[i]; }) }],
        { horizontal: true, fmt: fmt, tip: function (v) { return fmt(v) + ' escolas (' + pct(razao(v, tot)) + ')'; } });
      var med = idx.map(function (i) {
        var v = E.filter(function (e) { return e.ns === i + 1 && e.ia != null; }).map(function (e) { return e.ia; });
        return v.length ? Math.round(soma(v) / v.length * 10) / 10 : null;
      });
      if (med.some(function (x) { return x != null; })) barras('inse-ideb', idx.map(function (i) { return 'Nível ' + ROM[i]; }), [{ rot: 'IDEB médio', dados: med, cor: idx.map(function (i) { return INSE_COR[i]; }) }], { fmt: function (v) { return dec(v); } });
      else semDado('inse-ideb');
    }
    mapa('inse-mapa', E, IND.ns);
    tabela('inse-tab', [colLocal(), colInd('ns', 'INSE'), colInd('ia', 'IDEB iniciais'), colInd('if', 'IDEB finais'), colNum('m', 'Matrículas')], E, { ordem: 'ns', dir: 1 });
  }

  // ---- Docência
  function rDoc(sec) {
    var d = S.d, a = d.acesso, dc = d.docencia, T = terr(), E = EF(), ano = T ? d.ano_censo : anoDe(a.anos), n = a.anos.indexOf(ano) + 1, tot = dc.total;
    var rz = a.total.map(function (t, i) { return a.docentes[i] ? Math.round(t / a.docentes[i] * 10) / 10 : null; });
    var conc = (dc.vinculo.filter(function (x) { return x.nome === 'Concursado'; })[0] || {}).v || 0;
    var docE = soma(E.map(function (e) { return e.d; })), matE = soma(E.map(function (e) { return e.m; }));
    var antRot = n > 1 ? a.anos[n - 2] : null, fixo = 'Rede inteira, ' + d.ano_censo;
    pagina(sec, [
      T ? { rot: 'Docentes', ico: 'professor.png', v: docE, abs: 'Recorte: ' + rotTerr() }
        : { rot: 'Docentes', ico: 'professor.png', v: a.docentes[n - 1], serie: a.docentes.slice(0, n), ant: n > 1 ? a.docentes[n - 2] : null, antRot: antRot, unid: '%' },
      T ? { rot: 'Alunos por docente', ico: 'matriculas.png', v: docE ? matE / docE : null, casas: 1, ac: 'blue', abs: 'Recorte: ' + rotTerr() }
        : { rot: 'Alunos por docente', ico: 'matriculas.png', v: rz[n - 1], casas: 1, serie: rz.slice(0, n), ant: n > 1 ? rz[n - 2] : null, antRot: antRot, unid: 'pts', inv: true, ac: 'blue' },
      { rot: 'Com ensino superior', ico: 'sec_docentes.png', v: razao(dc.superior, tot), casas: 1, suf: '%', abs: fixo, ac: 'blue' },
      { rot: 'Com licenciatura', ico: 'sec_docentes.png', v: razao(dc.licenciatura, tot), casas: 1, suf: '%', abs: fixo, ac: 'blue' },
      { rot: 'Concursados', ico: 'politicas.png', v: razao(conc, tot), casas: 1, suf: '%', abs: fixo, ac: 'yellow' }
    ],
      divisor('sec_docentes.png', 'Perfil Docente (' + d.ano_censo + ')') +
      grade('g3', cartao('doc-esc', 'Escolaridade dos docentes', F.censo, 220, selo()) + cartao('doc-vin', 'Tipo de vínculo', F.censo, 220, selo()) +
        cartao('doc-eta', 'Docentes por etapa', F.censo + '. Um docente pode atuar em mais de uma etapa.', 220, selo())) +
      divisor('sec_evolucao.png', 'Evolução') +
      grade('', cartao('doc-evo', 'Total de docentes (' + a.anos[0] + ' a ' + ano + ')', F.censo, 220, selo()) + cartao('doc-rz', 'Razão aluno por docente', F.censo, 220, selo())) +
      '<div class="nota-versao">Os totais somam os docentes de cada escola. Quem leciona em mais de uma escola municipal é contado em cada uma.</div>' +
      divisor('escola.png', 'Por Escola') + tabelaHtml('doc-tab', 'Docentes e turmas por escola', true),
      { anos: a.anos, terr: true, anoTravado: T });
    var es = dc.escolaridade.filter(function (x) { return x.v > 0; });
    barras('doc-esc', es.map(function (x) { return x.nome; }), [{ rot: 'Docentes', dados: es.map(function (x) { return x.v; }), cor: C.pri }], { fmt: fmt, tip: function (v) { return fmt(v) + ' (' + pct(razao(v, tot)) + ')'; } });
    if (dc.vinculo.length && dc.vinculo.length <= 3) rosca('doc-vin', dc.vinculo.map(function (x) { return x.nome; }), dc.vinculo.map(function (x) { return x.v; }), [C.pri, C.yellow, C.red]);
    else if (dc.vinculo.length) barras('doc-vin', dc.vinculo.map(function (x) { return x.nome; }), [{ rot: 'Docentes', dados: dc.vinculo.map(function (x) { return x.v; }), cor: [C.pri, C.yellow, C.red, C.gray] }], { horizontal: true, fmt: fmt });
    else semDado('doc-vin');
    barras('doc-eta', dc.etapas.map(function (x) { return x.nome; }), [{ rot: 'Docentes', dados: dc.etapas.map(function (x) { return x.v; }), cor: C.teal }], { fmt: fmt });
    linha('doc-evo', a.anos.slice(0, n), [{ rot: 'Docentes', dados: a.docentes.slice(0, n), cor: C.pri, preencher: true }], { zero: false, fmt: fmt });
    linha('doc-rz', a.anos.slice(0, n), [{ rot: 'Alunos por docente', dados: rz.slice(0, n), cor: C.orange }], { zero: false, fmt: function (v) { return dec(v); } });
    var rzEsc = function (e) { return e.d ? Math.round(e.m / e.d * 10) / 10 : null; }, rzTur = function (e) { return e.t ? Math.round(e.m / e.t * 10) / 10 : null; };
    tabela('doc-tab', [colLocal(), colNum('d', 'Docentes'), colNum('m', 'Matrículas'), colNum('t', 'Turmas'),
      { k: 'rz', t: 'Alunos por docente', v: rzEsc, h: function (e) { return rzEsc(e) == null ? '-' : dec(rzEsc(e)); } },
      { k: 'rt', t: 'Alunos por turma', v: rzTur, h: function (e) { return rzTur(e) == null ? '-' : dec(rzTur(e)); } }], E, { ordem: 'd' });
  }

  // ---- Fluxo e Rendimento
  function rFluxo(sec) {
    var d = S.d, f = d.fluxo, st = S.st.fluxo || (S.st.fluxo = { taxa: 'ap' });
    if (!f.anos.length) { pagina(sec, [], '<div class="placeholder-view">Sem taxas de rendimento divulgadas para esta rede.</div>', {}); return; }
    var ano = anoDe(f.anos), n = f.anos.indexOf(ano) + 1, ultAno = f.anos[f.anos.length - 1];
    function k(rot, et, tx, inv, ac) {
      var s = f[et][tx];
      return { rot: rot, ico: inv ? 'politicas.png' : 'sec_evolucao.png', v: s[n - 1], casas: 1, suf: '%', txt: s[n - 1] == null ? null : dec(s[n - 1]) + '%', serie: s.slice(0, n),
        ant: n > 1 ? s[n - 2] : null, antRot: n > 1 ? f.anos[n - 2] : null, unid: 'pp', inv: inv, ac: ac };
    }
    pagina(sec, [
      k('Aprovação, anos iniciais', 'ai', 'ap', false, 'green'), k('Aprovação, anos finais', 'af', 'ap', false, 'green'),
      k('Reprovação, anos iniciais', 'ai', 'rp', true, 'yellow'), k('Reprovação, anos finais', 'af', 'rp', true, 'yellow'),
      k('Abandono, anos iniciais', 'ai', 'ab', true, 'red'), k('Abandono, anos finais', 'af', 'ab', true, 'red')
    ],
      divisor('sec_evolucao.png', 'Evolução das Taxas (' + f.anos[0] + ' a ' + ano + ')') +
      grade('g3', cartao('fl-ap', 'Aprovação por etapa (%)', F.rend) + cartao('fl-rp', 'Reprovação por etapa (%)', F.rend) + cartao('fl-ab', 'Abandono por etapa (%)', F.rend)) +
      divisor('fundamental.png', 'Por Ano Escolar (' + ultAno + ')') +
      grade('', cartao('fl-serie', '', F.rend + ' ' + ultAno, 240, pills('fl-pills', [['ap', 'Aprovação', C.pri], ['rp', 'Reprovação', '#D9A900'], ['ab', 'Abandono', C.red]], st.taxa)), 'grid-template-columns:1fr') +
      '<div class="nota-versao">Na versão completa, as taxas de rendimento ficam disponíveis por escola, com mapa e série histórica.</div>',
      { anos: f.anos });
    var pc = function (v) { return dec(v) + '%'; };
    [['fl-ap', 'ap'], ['fl-rp', 'rp'], ['fl-ab', 'ab']].forEach(function (x) {
      linha(x[0], f.anos.slice(0, n), [{ rot: 'Anos iniciais', dados: f.ai[x[1]].slice(0, n), cor: C.teal }, { rot: 'Anos finais', dados: f.af[x[1]].slice(0, n), cor: C.orange }], { fmt: pc, zero: x[1] !== 'ap' });
    });
    function serie() {
      var nomes = { ap: 'Aprovação', rp: 'Reprovação', ab: 'Abandono' }, cores = { ap: C.pri, rp: '#D9A900', ab: C.red };
      $('fl-serie-t').textContent = 'Taxa de ' + nomes[st.taxa].toLowerCase() + ' por ano escolar, ' + ultAno + ' (%)';
      if (!f.series) return semDado('fl-serie');
      barras('fl-serie', ANOS_ESC.map(function (a) { return a + ' ano'; }), [{ rot: nomes[st.taxa], dados: f.series[st.taxa], cor: cores[st.taxa] }], { fmt: pc, max100: st.taxa === 'ap' });
    }
    serie();
    ligarPills('fl-pills', function (v) { st.taxa = v; serie(); });
  }

  // ---- Distorção Idade-Série
  function rTdi(sec) {
    var d = S.d, t = d.tdi, st = S.st.tdi || (S.st.tdi = { et: 'ta' }), E = EF(), f = S.f;
    var porLoc = f.loc && f.dist < 0 ? (f.loc === 1 ? t.urb : t.rur) : null;       // o INEP divulga a taxa por localização, não por distrito
    var nota = porLoc ? (f.loc === 1 ? 'Zona urbana' : 'Zona rural') : (terr() ? 'Rede inteira' : 'Alunos com 2 anos ou mais de atraso');
    function ac(v) { return v == null ? 'blue' : v > 20 ? 'red' : v > 10 ? 'yellow' : 'green'; }
    function k(rot, v, obs) { return { rot: rot, ico: 'politicas.png', v: v, casas: 1, suf: '%', txt: v == null ? null : dec(v) + '%', ac: ac(v), abs: obs || nota }; }
    pagina(sec, [porLoc ? k('Ensino fundamental', null, 'Não divulgado por localização') : k('Ensino fundamental', t.fund), k('Anos iniciais', porLoc ? porLoc[0] : t.ai), k('Anos finais', porLoc ? porLoc[1] : t.af)],
      infoBox('O que é a distorção idade-série?', 'É o percentual de alunos com dois anos ou mais de atraso em relação à idade esperada para o ano escolar. O atraso costuma resultar de reprovações e abandonos acumulados, e cresce ao longo do ensino fundamental. É um dos sinais mais fortes de risco de evasão.',
        'Faixas usadas no mapa', [[SEM4[0], 'Abaixo de 10%'], [SEM4[1], '10% a 20%'], [SEM4[2], '20% a 30%'], [SEM4[3], '30% ou mais']]) +
      divisor('fundamental.png', 'Por Ano Escolar e Localização') +
      grade('g2w', cartao('tdi-serie', 'Distorção por ano escolar, 2025 (%)', F.tdi, 220, selo()) + cartao('tdi-loc', 'Urbana e rural, 2025 (%)', F.tdi, 220, selo())) +
      divisor('territorial.png', 'Distribuição Territorial') +
      '<div class="map-table-row largo">' + mapaHtml('tdi-mapa', 'Distorção por escola', pills('tdi-pills', [['ta', 'Anos iniciais'], ['tf', 'Anos finais']], st.et)) + tabelaHtml('tdi-tab', 'Distorção idade-série por escola') + '</div>',
      { terr: true });
    var pc = function (v) { return dec(v) + '%'; };
    if (t.series.some(function (x) { return x != null; })) barras('tdi-serie', ANOS_ESC.map(function (a) { return a + ' ano'; }),
      [{ rot: 'Distorção', dados: t.series, cor: t.series.map(function (v) { return corInd(IND.ta, v); }) }], { fmt: pc });
    else semDado('tdi-serie');
    if (t.urb.concat(t.rur).some(function (x) { return x != null; })) barras('tdi-loc', ['Anos iniciais', 'Anos finais'], [{ rot: 'Urbana', dados: t.urb, cor: C.pri }, { rot: 'Rural', dados: t.rur, cor: C.green }], { fmt: pc, legenda: true });
    else semDado('tdi-loc');
    mapa('tdi-mapa', E, IND[st.et]);
    tabela('tdi-tab', [colLocal(), colInd('ta', 'Anos iniciais'), colInd('tf', 'Anos finais'), colNum('m', 'Matrículas')], E, { ordem: 'ta' });
    ligarPills('tdi-pills', function (v) { st.et = v; mapa('tdi-mapa', E, IND[v]); });
  }

  // ---- SAEB
  function rSaeb(sec) {
    var d = S.d.ideb, comDado = d.anos.filter(function (x, i) { return d.port_ai[i] != null || d.port_af[i] != null || d.mat_ai[i] != null || d.mat_af[i] != null; });
    if (!comDado.length) { pagina(sec, [], '<div class="placeholder-view">Sem resultados do SAEB divulgados para esta rede.</div>', {}); return; }
    var ano = anoDe(comDado), i2 = d.anos.indexOf(ano), n = i2 + 1, ate = function (s) { return s.slice(0, n); };
    var i1 = -1; comDado.forEach(function (x) { if (x < ano) i1 = d.anos.indexOf(x); });
    function k(rot, serie, ac) {
      var u = ultimo(ate(serie)), p = u && anterior(serie, u.i);
      return { rot: rot, ico: 'sec_saeb.png', v: u && u.v, casas: 1, serie: ate(serie), ant: p && p.v, antRot: p && d.anos[p.i], unid: 'pts', ac: ac };
    }
    pagina(sec, [
      k('5º ano, Língua Portuguesa', d.port_ai, 'green'), k('5º ano, Matemática', d.mat_ai, 'green'),
      k('9º ano, Língua Portuguesa', d.port_af, 'blue'), k('9º ano, Matemática', d.mat_af, 'blue')
    ],
      infoBox('O que é o SAEB?', 'O Sistema de Avaliação da Educação Básica aplica, a cada dois anos, provas de Língua Portuguesa e Matemática aos alunos do 5º e do 9º ano. O resultado é uma proficiência média em uma escala única, que permite comparar edições e etapas. É o componente de aprendizagem do IDEB.',
        'Leitura da escala', [['', 'A escala vai de 0 a 500 pontos e é a mesma para todas as etapas.'], ['', 'Um aluno do 9º ano costuma estar cerca de 50 pontos acima do 5º ano.'], ['', 'Variações de 5 pontos entre edições já são relevantes.']]) +
      divisor('sec_saeb.png', 'Evolução da Proficiência (' + comDado[0] + ' a ' + ano + ')') +
      grade('', cartao('sb-lp', 'Língua Portuguesa, evolução por etapa', F.ideb, 250) + cartao('sb-mt', 'Matemática, evolução por etapa', F.ideb, 250)) +
      divisor('panorama.png', 'Comparação entre Edições') +
      grade('', cartao('sb-comp', i1 >= 0 ? 'Proficiência em ' + d.anos[i1] + ' e ' + ano : 'Proficiência em ' + ano, F.ideb, 230), 'grid-template-columns:1fr') +
      '<div class="nota-versao">Na versão completa, o painel traz a distribuição dos alunos por padrão de desempenho e a proficiência de cada escola.</div>',
      { anos: comDado });
    var f = function (v) { return dec(v, 0); }, tip = function (v) { return dec(v); };
    linha('sb-lp', ate(d.anos), [{ rot: '5º ano', dados: ate(d.port_ai), cor: C.teal }, { rot: '9º ano', dados: ate(d.port_af), cor: C.orange }], { fmt: f, zero: false, tip: tip });
    linha('sb-mt', ate(d.anos), [{ rot: '5º ano', dados: ate(d.mat_ai), cor: C.teal }, { rot: '9º ano', dados: ate(d.mat_af), cor: C.orange }], { fmt: f, zero: false, tip: tip });
    var sr = [d.port_ai, d.mat_ai, d.port_af, d.mat_af], cmp = [{ rot: String(ano), dados: sr.map(function (s) { return s[i2]; }), cor: C.ano1 }];
    if (i1 >= 0) cmp.unshift({ rot: String(d.anos[i1]), dados: sr.map(function (s) { return s[i1]; }), cor: C.ano0 });
    barras('sb-comp', ['5º ano, Língua Portuguesa', '5º ano, Matemática', '9º ano, Língua Portuguesa', '9º ano, Matemática'], cmp, { fmt: tip, legenda: cmp.length > 1 });
  }

  // ---- IDEB
  function rIdeb(sec) {
    var d = S.d, id = d.ideb, E = EF(), st = S.st.ideb || (S.st.ideb = { et: ultimo(id.ai) ? 'ia' : 'if' });
    var comDado = id.anos.filter(function (x, i) { return id.ai[i] != null || id.af[i] != null; });
    var ano = comDado.length ? anoDe(comDado) : id.anos[id.anos.length - 1], n = id.anos.indexOf(ano) + 1, ate = function (s) { return s.slice(0, n); };
    function k(rot, serie, uf) {
      var u = ultimo(ate(serie)), p = u && anterior(serie, u.i), r = ultimo(ate(uf));
      return { rot: rot + (u ? ' ' + id.anos[u.i] : ''), ico: 'nav_ideb.png', v: u && u.v, casas: 1, serie: ate(serie), ant: p && p.v, antRot: p && id.anos[p.i], unid: 'pts', dica: r ? 'Rede pública de ' + d.uf + ': ' + dec(r.v) : rot };
    }
    function kuf(rot, serie) { var r = ultimo(ate(serie)); return { rot: rot, ico: 'territorial.png', v: r && r.v, casas: 1, serie: ate(serie), ac: 'blue', abs: 'Rede pública de ' + d.uf + (r ? ', ' + id.anos[r.i] : '') }; }
    pagina(sec, [
      k('IDEB anos iniciais', id.ai, id.uf_ai), k('IDEB anos finais', id.af, id.uf_af), kuf('Referência estadual, iniciais', id.uf_ai), kuf('Referência estadual, finais', id.uf_af),
      { rot: 'Aprovação, anos iniciais', ico: 'sec_evolucao.png', v: id.aprov_ai, casas: 1, suf: '%', ac: 'yellow', abs: 'Componente de fluxo, 2025' },
      { rot: 'Aprovação, anos finais', ico: 'sec_evolucao.png', v: id.aprov_af, casas: 1, suf: '%', ac: 'yellow', abs: 'Componente de fluxo, 2025' }
    ],
      infoBox('O que é o IDEB?', 'O Índice de Desenvolvimento da Educação Básica combina dois componentes: a aprendizagem medida pelo SAEB (nota padronizada de 0 a 10) e o fluxo escolar (taxa de aprovação). O índice é o produto dos dois, divulgado a cada dois anos por escola, rede e município. Uma rede só avança de forma sustentada se melhorar os dois ao mesmo tempo.',
        'Faixas usadas no mapa (anos iniciais)', [[SEM4[0], '6,5 ou mais'], [SEM4[1], '5,5 a 6,4'], [SEM4[2], '4,5 a 5,4'], [SEM4[3], 'Abaixo de 4,5'], ['', 'Nos anos finais, as faixas são meio ponto menores.']]) +
      divisor('nav_ideb.png', 'Evolução e Distribuição') +
      grade('g2w', cartao('id-evo', 'IDEB da rede municipal e da rede pública de ' + d.uf, F.ideb, 260, selo()) + cartao('id-dist', 'Escolas por faixa de IDEB (2025)', F.ideb, 260)) +
      divisor('territorial.png', 'Distribuição Territorial') +
      '<div class="map-table-row largo">' + mapaHtml('id-mapa', 'IDEB por escola (2025)', pills('id-pills', [['ia', 'Anos iniciais'], ['if', 'Anos finais']], st.et)) + tabelaHtml('id-tab', 'IDEB por escola') + '</div>',
      { anos: comDado, terr: true });
    graficoIdeb('id-evo', false, ano);
    var faixa = function (ind) { var c = [0, 0, 0, 0]; E.forEach(function (e) { var v = ind.v(e); if (v != null) c[v < ind.cortes[0] ? 0 : v < ind.cortes[1] ? 1 : v < ind.cortes[2] ? 2 : 3]++; }); return c; };
    var fa = faixa(IND.ia), ff = faixa(IND['if']);
    if (soma(fa) + soma(ff)) barras('id-dist', ['Baixo', 'Regular', 'Bom', 'Alto'], [{ rot: 'Anos iniciais', dados: fa, cor: C.pri }, { rot: 'Anos finais', dados: ff, cor: C.orange }], { fmt: fmt, legenda: true });
    else semDado('id-dist');
    mapa('id-mapa', E, IND[st.et]);
    tabela('id-tab', [colLocal(), { k: 'ia0', t: 'Iniciais 2023', v: function (e) { return e.ia0; }, h: function (e) { return dec(e.ia0); } }, colInd('ia', 'Iniciais 2025'), colVar('va', 'Var.', 'ia0', 'ia'),
      { k: 'if0', t: 'Finais 2023', v: function (e) { return e.if0; }, h: function (e) { return dec(e.if0); } }, colInd('if', 'Finais 2025'), colVar('vf', 'Var.', 'if0', 'if'), colNum('m', 'Matrículas')], E, { ordem: st.et });
    ligarPills('id-pills', function (v) { st.et = v; mapa('id-mapa', E, IND[v]); });
  }

  // ---- Visão por Escola
  function rEscolas(sec) {
    var d = S.d, E = EF(), st = S.st.esc || (S.st.esc = { ind: ultimo(d.ideb.ai) ? 'ia' : 'm' });
    function resumo() {
      var ind = IND[st.ind], com = E.filter(function (e) { return ind.v(e) != null; });
      var ord = com.slice().sort(function (a, b) { return ind.v(a) - ind.v(b); });
      var melhorPrimeiro = ind.maior === false || st.ind === 'cg' ? ord : ord.slice().reverse();
      var media = com.length ? soma(com.map(ind.v)) / com.length : null;
      var nomeDe = function (e) { return e ? titulo(e.n) : ''; }, valDe = function (e) { return e ? (ind.nomes ? 'Nível ' + ind.nomes[Math.round(ind.v(e)) - 1] : dec(ind.v(e), ind.casas) + (ind.suf || '')) : null; };
      var neutro = st.ind === 'm' || st.ind === 'cg' || st.ind === 'ns';
      return [
        { rot: 'Escolas', ico: 'escola.png', v: E.length, abs: com.length + ' com o indicador' },
        { rot: 'Média das escolas', ico: 'panorama.png', v: media, casas: ind.casas || 1, txt: media == null ? null : dec(media, st.ind === 'm' ? 0 : 1) + (ind.suf || ''), abs: 'Média simples', ac: 'blue' },
        { rot: neutro ? 'Maior valor' : 'Melhor resultado', ico: 'sec_evolucao.png', v: 1, txt: valDe(neutro ? ord[ord.length - 1] : melhorPrimeiro[0]) || '-', abs: esc(nomeDe(neutro ? ord[ord.length - 1] : melhorPrimeiro[0])), ac: 'green' },
        { rot: neutro ? 'Menor valor' : 'Ponto de atenção', ico: 'politicas.png', v: 1, txt: valDe(neutro ? ord[0] : melhorPrimeiro[melhorPrimeiro.length - 1]) || '-', abs: esc(nomeDe(neutro ? ord[0] : melhorPrimeiro[melhorPrimeiro.length - 1])), ac: neutro ? 'blue' : 'red' }
      ];
    }
    pagina(sec, resumo(),
      '<div class="esc-filtros"><label>Colorir mapa por<select id="es-ind">' + Object.keys(IND).map(function (k) { return '<option value="' + k + '"' + (k === st.ind ? ' selected' : '') + '>' + esc(IND[k].rot) + '</option>'; }).join('') + '</select></label>' +
      '<p>Use os filtros do cabeçalho para recortar por localização ou distrito. Clique em uma escola no mapa ou na tabela para abrir o boletim.</p></div>' +
      '<div class="map-table-row largo">' + mapaHtml('es-mapa', 'Escolas da rede') + tabelaHtml('es-tab', 'Indicadores por escola') + '</div>',
      { terr: true });
    function desenhar() {
      $('es-mapa-t').textContent = IND[st.ind].rot;
      mapa('es-mapa', E, IND[st.ind]);
      tabela('es-tab', [colLocal(), colNum('m', 'Matrículas'), colInd('ia', 'IDEB iniciais'), colInd('if', 'IDEB finais'), colInd('ta', 'Distorção iniciais'), colInd('tf', 'Distorção finais'), colInd('ns', 'INSE'), colInd('cg', 'Complex.')], E,
        { ordem: st.ind });
      document.querySelector('.section-sticky .kpi-strip').innerHTML = kpis(resumo());
    }
    desenhar();
    $('es-ind').addEventListener('change', function () { st.ind = this.value; S.st['es-tab'].k = st.ind; desenhar(); });
  }

  // ---- Central de Dados
  var TEMAS = [
    { id: 'tudo', rot: 'Pacote completo', ico: 'panorama.png', desc: 'Todas as planilhas abaixo em um único arquivo, com uma aba por tema.' },
    { id: 'escolas', rot: 'Escolas da rede', ico: 'escola.png', desc: 'Uma linha por escola: localização, matrículas por etapa, docentes, turmas, IDEB, distorção, INSE, complexidade e os itens de infraestrutura.' },
    { id: 'acesso', rot: 'Acesso e Matrículas', ico: 'nav_acesso.png', desc: 'Série anual de escolas, matrículas por etapa e docentes, e o perfil dos alunos por sexo, raça/cor e tempo integral.' },
    { id: 'infra', rot: 'Infraestrutura', ico: 'nav_infra.png', desc: 'Percentual de escolas com cada recurso, nos dois últimos censos.' },
    { id: 'docencia', rot: 'Docência', ico: 'sec_docentes.png', desc: 'Docentes por etapa, escolaridade e tipo de vínculo.' },
    { id: 'fluxo', rot: 'Fluxo e Rendimento', ico: 'sec_evolucao.png', desc: 'Aprovação, reprovação e abandono por etapa e por ano escolar.' },
    { id: 'tdi', rot: 'Distorção Idade-Série', ico: 'politicas.png', desc: 'Taxas por etapa, por ano escolar e por localização.' },
    { id: 'ideb', rot: 'IDEB e SAEB', ico: 'nav_ideb.png', desc: 'Série do IDEB da rede e da rede pública do estado, e proficiências do SAEB.' },
    { id: 'contexto', rot: 'INSE e Complexidade', ico: 'nav_desigualdades.png', desc: 'Número de escolas por nível socioeconômico e por nível de complexidade de gestão.' },
    { id: 'pne', rot: 'Metas do PNE', ico: 'nav_pne.png', desc: 'Indicadores do novo plano por objetivo, com valor, alvo, prazo e situação, as séries de trajetória e os itens por escola.',
      se: function () { return !!S.pne; } }
  ];
  function temas() { return TEMAS.filter(function (x) { return !x.se || x.se(); }); }
  function rDados(sec) {
    var d = S.d;
    pagina(sec, [
      { rot: 'Planilhas', ico: 'territorial.png', v: temas().length, abs: 'Formato Excel (.xlsx)' },
      { rot: 'Escolas', ico: 'escola.png', v: d.escolas.length, abs: 'Uma linha por escola', ac: 'blue' },
      { rot: 'Itens de infraestrutura', ico: 'nav_infra.png', v: d.infra.length, abs: 'Por escola e na rede', ac: 'blue' },
      { rot: 'Período', ico: 'sec_evolucao.png', v: 1, txt: d.ideb.anos[0] + ' a ' + d.ideb.anos[d.ideb.anos.length - 1], abs: 'Conforme a fonte', ac: 'yellow' }
    ],
      divisor('territorial.png', 'Planilhas para Download') +
      '<div class="dados-grid">' + temas().map(function (t, i) {
        return '<div class="dados-tile" style="animation-delay:' + (i * 40) + 'ms"><span class="ico"><img src="' + ico(t.ico) + '" alt=""></span>' +
          '<div><b>' + t.rot + '</b><p>' + t.desc + '</p><button type="button" class="btn-excel" data-excel="' + t.id + '">Baixar Excel</button></div></div>';
      }).join('') + '</div>' +
      '<div class="nota-versao">As tabelas de cada seção também têm o botão Excel, que baixa as linhas na ordem e com o filtro aplicados na tela. Todos os dados vêm de bases públicas do INEP.</div>');
  }

  // ---- Metas do PNE: só nos municípios com dados/pne/<código>.json (gerado por relatorio_diagnostico/gerar_pne_painel.py,
  //      com os mesmos indicadores do relatório diagnóstico). Os indicadores valem para a rede inteira; os filtros de
  //      localização e distrito atuam no mapa e na tabela de escolas.
  var PNE_SIT = {
    ok: { rot: 'Meta atingida', curto: 'Atingida', cor: '#5cba68', txt: '#fff' },
    perto: { rot: 'Próximo da meta', curto: 'Próximo', cor: '#F2B705', txt: '#3a2c00' },
    longe: { rot: 'Distante da meta', curto: 'Distante', cor: '#EE302F', txt: '#fff' },
    neutro: { rot: 'Sem meta numérica', curto: 'Sem meta', cor: '#90A4AE', txt: '#fff' }
  };
  var PNE_ORDEM = ['ok', 'perto', 'longe', 'neutro'];
  function pneConta(lista) { var n = { ok: 0, perto: 0, longe: 0, neutro: 0 }; lista.forEach(function (i) { n[i.s]++; }); return n; }
  function pneResumo() {
    var n = pneConta(S.pne.ind);
    return S.pne.ind.length + ' indicadores do novo plano: ' + n.ok + ' com meta atingida, ' + n.perto + (n.perto === 1 ? ' próximo e ' : ' próximos e ') +
      n.longe + (n.longe === 1 ? ' distante' : ' distantes') + '. Trajetória até a meta e detalhe por escola.';
  }
  function pneAlvo(i, semPrefixo) {
    if (i.a == null) return 'sem meta numérica';
    return (semPrefixo ? '' : 'meta: ') + (i.a === 0 ? 'zero' : (i.dir < 0 ? 'no máximo ' : '') + dec(i.a, 0) + '%') + (i.p ? ' até ' + i.p : '');
  }
  // distância até o alvo, em pontos percentuais (zero quando a meta já foi atingida)
  function pneFalta(i) { return i.a == null ? null : Math.max(0, Math.round((i.dir < 0 ? i.v - i.a : i.a - i.v) * 10) / 10); }
  // quanto falta em número absoluto ("≈ 3.230 crianças") e o ritmo anual necessário, só nos indicadores abaixo do alvo
  function pneQuanto(i, porExtenso) { return i.q == null ? '' : (i.qa ? (porExtenso ? 'cerca de ' : '≈ ') : '') + dec(i.q, 0) + ' ' + i.qu; }
  function pneRit(v) { return dec(v, Math.abs(v) < 0.1 ? 2 : 1); }   // ritmos muito pequenos não viram "0,0"
  function pneCaminho(i) {
    var p = [pneQuanto(i)];
    if (i.rn != null) p.push(pneRit(i.rn) + ' pp por ano');
    p = p.filter(Boolean);
    return p.length ? '<small>' + esc(p.join(' · ')) + '</small>' : '';
  }
  function pneExtra(e) { return (S.pne.esc || {})[e.i] || {}; }
  // base do ensino regular na rede municipal: creche, pré-escola e ensino fundamental (a EJA não entra)
  function pneRegular(e) { return (e.mc || 0) + (e.mp || 0) + (e.ma || 0) + (e.mf || 0); }
  function pneIntegral(e) { var r = pneRegular(e); return r ? Math.min(100, (e.mi || 0) / r * 100) : null; }
  function pne25(e) { var r = pneRegular(e); return r ? ((e.mi || 0) >= 0.25 * r ? 1 : 0) : null; }
  function pneBool(k, nome) {
    var v = function (e) { var x = pneExtra(e)[k]; return x == null ? null : Number(x); };
    return { rot: nome, v: v,
      corFn: function (e) { var x = v(e); return x === 1 ? SEM4[0] : x === 0 ? SEM4[3] : '#cfd8dc'; },
      txtFn: function (e) { var x = v(e); return x === 1 ? 'sim' : x === 0 ? 'não' : 'não informado'; },
      legenda: '<h4>' + esc(nome) + '</h4><div class="map-legend-row"><span class="map-legend-swatch" style="background:' + SEM4[0] + '"></span>Possui</div>' +
        '<div class="map-legend-row"><span class="map-legend-swatch" style="background:' + SEM4[3] + '"></span>Não possui</div>' };
  }
  function pneLinha(i) {
    var s = PNE_SIT[i.s], falta = pneFalta(i);
    var marc = (i.a != null && i.a > 0 && i.a < 100 ? '<i class="pne-mk" style="left:' + i.a + '%"></i>' : '') +
      (i.uf != null ? '<i class="pne-uf" style="left:' + Math.max(0, Math.min(100, i.uf)).toFixed(1) + '%"></i>' : '');
    var dica = i.n + ': ' + pct(i.v) + '. ' + (i.a == null ? 'Sem meta numérica na lei.' : 'Meta ' + i.m + ': ' + pneAlvo(i, true) + (falta ? ' (faltam ' + dec(falta) + ' pontos)' : '') + '.') +
      (i.q != null ? ' Faltam ' + pneQuanto(i, true) + '.' : '') +
      (i.rn != null ? ' Ritmo necessário até ' + i.p + ': ' + pneRit(i.rn) + ' pp por ano' + (i.ro != null ? '; observado desde ' + i.rd + ': ' + pneRit(i.ro) + ' pp por ano' : '') + '.' : '') +
      (i.uf != null ? ' ' + S.pne.uf_nome + ': ' + pct(i.uf) + '.' : '') + ' Medida: ' + i.t.toLowerCase() + '. Fonte: ' + i.f + '.';
    return '<div class="pne-linha" title="' + esc(dica) + '"><div class="pne-nome"><span class="pne-cod">' + esc(i.m) + '</span><span>' + esc(i.n) +
      (i.inep ? ' <em class="pne-inep">' + esc(i.inep) + '</em>' : '') + '</span></div>' +
      '<div class="pne-trilho"><div class="pne-fill" style="width:' + Math.max(0, Math.min(100, i.v)).toFixed(1) + '%;background:' + s.cor + '"></div>' + marc + '</div>' +
      '<b class="pne-valor">' + pct(i.v) + '</b><span class="pne-alvo">' + pneAlvo(i) + pneCaminho(i) + '</span><span class="pne-chip ' + i.s + '">' + s.curto + '</span></div>';
  }
  function rPne(sec) {
    var P = S.pne, I = P.ind, E = EF(), n = pneConta(I), grupos = P.grupos, traj = P.traj || [];
    var st = S.st.pne || (S.st.pne = { g: 0, t: 0, m: 'ti' });
    if (st.g >= grupos.length) st.g = 0;
    if (st.t >= traj.length) st.t = 0;
    var comMeta = I.length - n.neutro, parte = function (q) { return pct(razao(q, comMeta)) + ' dos que têm meta'; };
    var pend = I.filter(function (i) { return i.a != null && i.s !== 'ok' && i.p; }).sort(function (a, b) { return Number(a.p) - Number(b.p); });
    var prox = pend.length ? pend[0].p : null, noPrazo = pend.filter(function (i) { return i.p === prox; }).length;
    var objs = [];
    grupos.forEach(function (g, gi) { g.obj.forEach(function (o) { objs.push({ o: o, g: gi }); }); });
    var INDM = {
      ti: { rot: 'Alunos em tempo integral (%)', v: pneIntegral, cortes: [10, 25, 50], maior: true, casas: 0, suf: '%' },
      fa: { rot: 'Docentes com formação adequada (%)', v: function (e) { return pneExtra(e).fa; }, cortes: [50, 75, 90], maior: true, casas: 0, suf: '%' },
      cons: pneBool('cons', 'Conselho escolar'), net: pneBool('net', 'Internet para o ensino e rede sem fio'), aee: pneBool('aee', 'Sala de recursos multifuncionais')
    };
    var fonteInd = 'Fontes: INEP (Censo Escolar ' + P.ano + ', Saeb, Avaliação da Alfabetização, Adequação da Formação Docente e Distorção Idade-Série) e IBGE (Censo Demográfico 2022). Metas: ' + esc(P.lei) + '.';
    pagina(sec, [
      { rot: 'Indicadores acompanhados', ico: 'nav_pne.png', v: I.length, abs: 'em ' + objs.length + ' objetivos da lei', ac: 'blue', dica: 'Indicadores calculados para as metas do novo PNE' },
      { rot: 'Meta atingida', ico: 'sec_evolucao.png', v: n.ok, abs: parte(n.ok), dica: 'Indicadores que já alcançaram o alvo da lei' },
      { rot: 'Próximos da meta', ico: 'panorama.png', v: n.perto, abs: parte(n.perto), ac: 'yellow', dica: 'Já alcançaram 90% do alvo ou estão a até 5 pontos, nas metas de redução' },
      { rot: 'Distantes da meta', ico: 'nav_desigualdades.png', v: n.longe, abs: parte(n.longe), ac: 'red', dica: 'Indicadores abaixo de 90% do alvo' },
      { rot: 'Prazo mais próximo', ico: 'territorial.png', v: prox ? Number(prox) : null, txt: prox, abs: noPrazo + (noPrazo === 1 ? ' meta a cumprir' : ' metas a cumprir'), ac: 'blue',
        dica: 'Ano do primeiro prazo entre as metas ainda não atingidas' }
    ],
      infoBox('O que esta página mostra?', 'A ' + esc(P.lei) + ' instituiu o novo Plano Nacional de Educação, com 19 objetivos e 73 metas. A lei delega ao Inep a definição dos indicadores oficiais (art. 28), ' +
        'e até a geração destes dados a publicação não foi localizada. Os indicadores desta página são os mais próximos de cada meta que os dados públicos permitem calcular para o município. ' +
        'Onde o Inep já tinha fórmula no painel do plano anterior, a fórmula é a mesma e o indicador traz o selo Inep.',
        'Situação', [[PNE_SIT.ok.cor, 'Meta atingida'], [PNE_SIT.perto.cor, 'Próximo: já alcançou 90% do alvo (ou está a até 5 pontos, nas metas de redução)'],
          [PNE_SIT.longe.cor, 'Distante da meta'], [PNE_SIT.neutro.cor, 'Sem meta numérica na lei']]) +
      divisor('nav_pne.png', 'Situação por Objetivo') +
      grade('g2w',
        '<div class="chart-card"><div class="card-head"><div class="chart-title">Indicadores e metas por objetivo</div>' + selo() + '</div>' +
        pills('pne-grupo', grupos.map(function (g, i) { return [String(i), esc(g.rot)]; }), String(st.g)) +
        '<div class="pne-lista" id="pne-lista"></div>' +
        '<div class="pne-leg"><span><i class="q"></i>Rede ou município</span><span><i class="mk"></i>Meta da lei</span><span><i class="uf"></i>' + esc(P.uf_nome) + '</span>' +
        '<span><em class="pne-inep">Inep</em>mesma fórmula do painel do Inep no plano anterior</span>' +
        '<span>Sob a meta: quanto falta em número absoluto (≈ aproximado) e o ritmo necessário até o prazo, em pontos percentuais por ano</span></div>' +
        '<div class="chart-source chart-source--with-export"><span class="chart-source-text">' + fonteInd + '</span><span class="chart-source-actions">' +
        '<button type="button" class="export-btn export-btn--footer" data-excel="pne" title="Baixar os indicadores do PNE (Excel)">' + ICO_PLANILHA + '<span>Excel</span></button></span></div></div>' +
        cartao('pne-resumo', 'Situação dos indicadores por objetivo', 'Fonte: elaboração própria, com dados do INEP e do IBGE', 340, selo(), 'Clique em um objetivo para ver os indicadores ao lado.')) +
      (traj.length ? divisor('sec_evolucao.png', 'Trajetória até a Meta') +
        '<div class="pne-barra">' + pills('pne-tsel', traj.map(function (x, i) { return [String(i), esc(x.c || x.n)]; }), String(st.t)) + '</div>' +
        grade('g2w', cartao('pne-traj', '', '', 270, selo(), '&nbsp;') + '<div class="chart-card" id="pne-ritmo"></div>') : '') +
      divisor('escola.png', 'Detalhe por Escola') +
      '<div class="map-table-row largo">' + mapaHtml('pne-mapa', 'Escolas por indicador', pills('pne-msel',
        [['ti', 'Tempo integral'], ['fa', 'Formação docente'], ['cons', 'Conselho escolar'], ['net', 'Internet no ensino'], ['aee', 'Sala de recursos']], st.m)) +
        tabelaHtml('pne-tab', 'Metas por escola') + '</div>' +
      '<div class="nota-versao">Tempo integral por escola: alunos em tempo integral sobre as matrículas de creche, pré-escola e ensino fundamental; a escola conta na meta 6.a quando chega a 25%. ' +
        'Formação adequada: docentes com formação superior na área em que lecionam, nos anos iniciais ou, nas escolas sem essa etapa, na educação infantil ou nos anos finais. ' +
        'Célula vazia: etapa não ofertada ou dado não divulgado.</div>',
      { terr: true });

    // indicadores do grupo de objetivos escolhido
    function listar() {
      $('pne-lista').innerHTML = grupos[st.g].obj.map(function (o) {
        return '<div class="pne-obj"><b>Objetivo ' + o + '</b><span>' + esc(P.objetivos[o].tit) + '</span></div>' + I.filter(function (i) { return i.o === o; }).map(pneLinha).join('');
      }).join('');
    }
    listar();
    ligarPills('pne-grupo', function (v) { st.g = Number(v); listar(); });

    // contagem por situação em cada objetivo; o clique leva ao grupo do objetivo
    var op = base({ horizontal: true, empilhado: true, legenda: true, fmt: fmt });
    op.indexAxis = 'y';
    op.scales.x = { stacked: true, grid: { color: C.grid }, ticks: { font: FONTE9, precision: 0 }, beginAtZero: true };
    op.scales.y = { stacked: true, grid: { display: false }, ticks: { font: { family: 'Inter', size: 10 } } };
    op.layout.padding = { top: 4, right: 10 };
    op.onClick = function (ev, el) {
      if (!el.length) return;
      st.g = objs[el[0].index].g;
      Array.prototype.forEach.call($('pne-grupo').querySelectorAll('.flx-pill'), function (b) { b.classList.toggle('active', b.getAttribute('data-v') === String(st.g)); });
      listar();
    };
    op.onHover = function (ev, el) { ev.native.target.style.cursor = el.length ? 'pointer' : 'default'; };
    novo('pne-resumo', { type: 'bar', data: { labels: objs.map(function (x) { return x.o + '. ' + P.objetivos[x.o].curto; }), datasets: PNE_ORDEM.map(function (k) {
      return { label: PNE_SIT[k].rot, data: objs.map(function (x) { return I.filter(function (i) { return i.o === x.o && i.s === k; }).length; }),
        backgroundColor: PNE_SIT[k].cor, borderRadius: 3, maxBarThickness: 18,
        datalabels: dl(fmt, { anchor: 'center', align: 'center', color: PNE_SIT[k].txt, font: { family: 'Inter', size: 9, weight: '700' },
          display: function (c) { return c.dataset.data[c.dataIndex] > 0; } }) };
    }) }, options: op });

    // trajetória: resultado observado e caminho até os alvos da lei
    function ritmo(x) {
      var ult = x.anos[x.anos.length - 1], v1 = x.v[x.v.length - 1], k0 = 0;
      while (x.anos[k0] < ult - 5) k0++;                     // janela de até cinco anos
      var a0 = x.anos[k0], passo = (v1 - x.v[k0]) / (ult - a0);
      var marco = x.marcos.filter(function (m) { return v1 < m[1]; })[0];
      var b = [['Situação em ' + ult, pct(v1), marco ? 'próximo alvo: ' + dec(marco[1], 0) + '% até ' + marco[0] : 'os alvos da lei já foram alcançados', marco ? '' : 'bom'],
        ['Avanço observado', (passo > 0 ? '+' : '') + dec(passo) + ' pp por ano', 'média de ' + a0 + ' a ' + ult + ', em pontos percentuais', '']];
      if (marco) {
        var resta = marco[0] - ult, alvo = dec(marco[1], 0) + '%';
        var ano = passo > 0 ? Math.ceil(ult + (marco[1] - v1) / passo) : null, atraso = ano == null ? null : ano - marco[0];
        b.push(['Ritmo necessário', resta > 0 ? '+' + dec((marco[1] - v1) / resta) + ' pp por ano' : '-', resta > 0 ? 'para chegar a ' + alvo + ' em ' + marco[0] : 'o prazo de ' + marco[0] + ' já passou', '']);
        b.push(['Mantido o ritmo observado', ano == null ? 'Não chega' : ano > 2100 ? 'Depois de 2100' : String(ano),
          ano == null ? 'o indicador ficou parado ou recuou no período' : ano > 2100 ? 'o alvo de ' + alvo + ' fica fora de alcance neste ritmo'
            : 'ano em que chegaria a ' + alvo + (atraso <= 0 ? ', dentro do prazo' : ', ' + atraso + (atraso === 1 ? ' ano' : ' anos') + ' depois do prazo'),
          ano != null && atraso <= 0 ? 'bom' : 'ruim']);
      }
      $('pne-ritmo').innerHTML = '<div class="card-head"><div class="chart-title">Ritmo da rede e ritmo necessário</div>' + selo() + '</div><div class="pne-ritmo-grade">' +
        b.map(function (q) { return '<div class="pne-stat ' + q[3] + '"><span>' + q[0] + '</span><b>' + q[1] + '</b><em>' + q[2] + '</em></div>'; }).join('') + '</div>' +
        '<div class="chart-source">Projeção linear simples, com o avanço médio do período indicado. Serve de referência, não de previsão.</div>';
    }
    function trajetoria() {
      var x = traj[st.t]; if (!x) return;
      var ult = x.anos[x.anos.length - 1], fim = Math.max(ult, x.marcos[x.marcos.length - 1][0]), anos = [], a;
      for (a = x.anos[0]; a <= fim; a++) anos.push(a);
      var real = anos.map(function (y) { var k = x.anos.indexOf(y); return k < 0 ? null : x.v[k]; });
      var alvo = anos.map(function () { return null; });
      if (x.oficial) x.oficial.anos.forEach(function (y, k) { var p = anos.indexOf(y); if (p >= 0) alvo[p] = x.oficial.v[k]; });
      else alvo[anos.indexOf(ult)] = x.v[x.v.length - 1];
      x.marcos.forEach(function (m) { var p = anos.indexOf(m[0]); if (p >= 0) alvo[p] = m[1]; });
      $('pne-traj-t').textContent = x.n + ' (meta ' + x.m + ')';
      $('pne-traj-d').textContent = x.nota;
      $('pne-traj').closest('.chart-card').querySelector('.chart-source-text').textContent = 'Fonte: ' + x.f + '. Metas: ' + P.lei + '.';
      linha('pne-traj', anos, [
        { rot: 'Resultado observado', dados: real, cor: C.pri },
        { rot: x.oficial ? 'Metas anuais do município e alvo da lei' : 'Ritmo necessário até a meta', dados: alvo, cor: '#607D8B', tracejado: true,
          rotulos: function (c) { return c.dataset.data[c.dataIndex] != null && (!!x.oficial || anos[c.dataIndex] !== ult); } }
      ], { fmt: function (v) { return dec(v) + '%'; }, legenda: true });
      ritmo(x);
    }
    trajetoria();
    ligarPills('pne-tsel', function (v) { st.t = Number(v); trajetoria(); });

    // escolas
    function colPct(k, t) {
      var ind = INDM[k];
      return { k: k, t: t, v: function (e) { var x = ind.v(e); return x == null ? null : Math.round(x * 10) / 10; }, h: function (e) { return celula(ind, ind.v(e)); } };
    }
    function colSN(k, t, v) {
      return { k: k, t: t, v: v, x: function (e) { var x = v(e); return x == null ? null : x ? 'Sim' : 'Não'; },
        h: function (e) { var x = v(e); return x == null ? '<span class="var-flat">-</span>' : '<span class="ponto" style="background:' + (x ? SEM4[0] : SEM4[3]) + '" title="' + (x ? 'Sim' : 'Não') + '"></span>'; } };
    }
    if (!INDM[st.m]) st.m = 'ti';
    mapa('pne-mapa', E, INDM[st.m]);
    ligarPills('pne-msel', function (v) { st.m = v; mapa('pne-mapa', E, INDM[v]); });
    tabela('pne-tab', [colLocal(), colNum('m', 'Matrículas'), colPct('ti', 'Tempo integral'), colSN('t25', 'Conta na meta 6.a', pne25), colPct('fa', 'Formação adequada'),
      colInd('ta', 'Atraso iniciais'), colInd('tf', 'Atraso finais'), colSN('aee', 'Sala de recursos', INDM.aee.v), colSN('cons', 'Conselho', INDM.cons.v), colSN('net', 'Internet no ensino', INDM.net.v)], E);
  }

  // ------------------------------------------------------------------ exportação em Excel (SheetJS, carregado sob demanda)
  var XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  function simNao(b) { return b === '1' ? 'Sim' : b === '0' ? 'Não' : ''; }
  function comXLSX(fn) {
    if (window.XLSX) return fn();
    if (S.xlsxFila) { S.xlsxFila.push(fn); return; }
    S.xlsxFila = [fn];
    var sc = document.createElement('script');
    sc.src = XLSX_URL;
    sc.onload = function () { var f = S.xlsxFila; S.xlsxFila = null; f.forEach(function (x) { x(); }); };
    sc.onerror = function () { S.xlsxFila = null; alert('Não foi possível carregar o gerador de planilhas. Verifique a conexão e tente de novo.'); };
    document.head.appendChild(sc);
  }
  function slug(t) { return semAcento(t).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, ''); }
  function abaLeiame() {
    var d = S.d;
    return { nome: 'Leia-me', linhas: [
      [(CFG.marca || 'Painel da Rede') + ': dados da rede municipal'], ['Município', local()], ['Código IBGE', d.cod],
      ['Recorte', 'Escolas municipais em atividade'], ['Gerado em', d.gerado_em.split('-').reverse().join('/')],
      ['Fontes', 'INEP: Censo Escolar 2019 a ' + d.ano_censo + ', IDEB e SAEB 2005 a 2025, Taxas de Rendimento 2020 a 2025, Taxas de Distorção Idade-Série 2025, INSE 2023 e Indicador de Complexidade de Gestão 2025'],
      ['Observação', 'Demonstração com dados reais (bases públicas do INEP), independente da prefeitura. Células vazias indicam dado não divulgado pelo INEP.']
    ].concat(S.pne ? [['Metas do PNE', 'Indicadores calculados com dados do INEP e do IBGE (Censo Demográfico 2022) para as metas da ' + S.pne.lei +
      '. A lei delega os indicadores oficiais ao Inep, e até a geração destes dados a publicação não foi localizada.']] : []) };
  }
  function salvarPlanilha(sufixo, abas, semLeiame) {
    comXLSX(function () {
      var wb = XLSX.utils.book_new();
      (semLeiame ? abas : [abaLeiame()].concat(abas)).forEach(function (a) {
        var ws = XLSX.utils.aoa_to_sheet(a.linhas), nCol = 0;
        a.linhas.forEach(function (l) { nCol = Math.max(nCol, l.length); });
        var larg = [];
        for (var i = 0; i < nCol; i++) {
          var w = 8;
          a.linhas.slice(0, 300).forEach(function (l) { if (l[i] != null) w = Math.max(w, String(l[i]).length + 2); });
          larg.push({ wch: Math.min(w, a.nome === 'Leia-me' && i === 1 ? 110 : 48) });
        }
        ws['!cols'] = larg;
        XLSX.utils.book_append_sheet(wb, ws, a.nome.slice(0, 31));
      });
      XLSX.writeFile(wb, 'painel_' + slug(S.d.nome) + '_' + S.d.uf.toLowerCase() + '_' + sufixo + '.xlsx');
    });
  }
  var ABAS = {
    acesso: function () {
      var a = S.d.acesso, ano = S.d.ano_censo;
      var perfil = [['Recorte', 'Categoria', 'Matrículas em ' + ano]];
      a.sexo.forEach(function (x) { perfil.push(['Sexo', x.nome, x.v]); });
      a.cor.forEach(function (x) { perfil.push(['Raça/cor', x.nome, x.v]); });
      a.integral.forEach(function (x) { perfil.push(['Tempo integral', x.nome, x.v]); });
      perfil.push(['Tempo integral', 'Total', a.integral_total], ['Educação especial', 'Total', a.especial], ['Transporte escolar público', 'Total', a.transporte], ['Turmas', 'Total', a.turmas]);
      return [
        { nome: 'Matriculas', linhas: [['Ano', 'Escolas', 'Matrículas', 'Matrículas em escolas rurais', 'Docentes'].concat(a.etapas.map(function (e) { return e.nome; }))]
          .concat(a.anos.map(function (an, i) { return [an, a.escolas[i], a.total[i], a.rural[i], a.docentes[i]].concat(a.etapas.map(function (e) { return e.v[i]; })); })) },
        { nome: 'Perfil dos alunos', linhas: perfil },
        { nome: 'Series por ano', linhas: [['Ano', 'Matrículas noturnas', 'Tempo integral, educação infantil', 'Tempo integral, anos iniciais', 'Tempo integral, anos finais',
          'Educação especial', 'Classes comuns', 'Classes exclusivas', 'Feminino', 'Masculino'].concat(a.raca.map(function (r) { return 'Raça/cor: ' + r.nome; })).concat(a.faixas.map(function (f) { return 'Idade: ' + f; }))]
          .concat(a.anos.map(function (an, i) {
            return [an, a.noturno[i], a.int_s.inf[i], a.int_s.ai[i], a.int_s.af[i], a.esp_s[i], a.esp_cc[i], a.esp_ce[i], a.sexo_s[i][0], a.sexo_s[i][1]]
              .concat(a.raca.map(function (r) { return r.v[i]; })).concat(a.faixa[i]);
          })) },
        { nome: 'Ano escolar e turno', linhas: [['Recorte', 'Categoria', 'Matrículas em ' + ano, 'Noturno']]
          .concat(ANOS_ESC.map(function (x, i) { return ['Ensino fundamental', x + ' ano', a.serie_fund[i], null]; }))
          .concat(a.turno.map(function (t) { return ['Turno (coluna 3 = diurno)', t.nome, t.d, t.n]; }))
          .concat(a.esp_etapa.map(function (x) { return ['Educação especial em classes comuns', x.nome, x.v, null]; }))
          .concat(a.locdif.map(function (x) { return ['Localização diferenciada', x.nome, x.v, null]; })) }
      ];
    },
    infra: function () {
      return [{ nome: 'Infraestrutura', linhas: [['Categoria', 'Recurso', '% das escolas em ' + S.d.ano_ant, '% das escolas em ' + S.d.ano_censo]]
        .concat(S.d.infra.map(function (x) { return [x.g, x.nome, x.ant, x.pct]; })) }];
    },
    docencia: function () {
      var dc = S.d.docencia, l = [['Recorte', 'Categoria', 'Docentes em ' + S.d.ano_censo], ['Total', 'Docentes', dc.total], ['Formação', 'Com ensino superior', dc.superior], ['Formação', 'Com licenciatura', dc.licenciatura]];
      dc.escolaridade.forEach(function (x) { l.push(['Escolaridade', x.nome, x.v]); });
      dc.vinculo.forEach(function (x) { l.push(['Vínculo', x.nome, x.v]); });
      dc.etapas.forEach(function (x) { l.push(['Etapa', x.nome, x.v]); });
      return [{ nome: 'Docencia', linhas: l }];
    },
    fluxo: function () {
      var f = S.d.fluxo, abas = [{ nome: 'Rendimento', linhas: [['Ano', 'Aprovação anos iniciais (%)', 'Reprovação anos iniciais (%)', 'Abandono anos iniciais (%)', 'Aprovação anos finais (%)', 'Reprovação anos finais (%)', 'Abandono anos finais (%)']]
        .concat(f.anos.map(function (an, i) { return [an, f.ai.ap[i], f.ai.rp[i], f.ai.ab[i], f.af.ap[i], f.af.rp[i], f.af.ab[i]]; })) }];
      if (f.series) abas.push({ nome: 'Rendimento por ano escolar', linhas: [['Ano escolar', 'Aprovação (%)', 'Reprovação (%)', 'Abandono (%)']]
        .concat(ANOS_ESC.map(function (an, i) { return [an + ' ano', f.series.ap[i], f.series.rp[i], f.series.ab[i]]; })) });
      return abas;
    },
    tdi: function () {
      var t = S.d.tdi, l = [['Recorte', 'Categoria', 'Distorção idade-série em 2025 (%)'], ['Etapa', 'Ensino fundamental', t.fund], ['Etapa', 'Anos iniciais', t.ai], ['Etapa', 'Anos finais', t.af]];
      ANOS_ESC.forEach(function (an, i) { l.push(['Ano escolar', an + ' ano', t.series[i]]); });
      l.push(['Urbana', 'Anos iniciais', t.urb[0]], ['Urbana', 'Anos finais', t.urb[1]], ['Rural', 'Anos iniciais', t.rur[0]], ['Rural', 'Anos finais', t.rur[1]]);
      return [{ nome: 'Distorcao idade-serie', linhas: l }];
    },
    ideb: function () {
      var d = S.d.ideb, uf = S.d.uf;
      return [{ nome: 'IDEB e SAEB', linhas: [['Ano', 'IDEB anos iniciais', 'IDEB anos finais', 'IDEB rede pública ' + uf + ', iniciais', 'IDEB rede pública ' + uf + ', finais',
        'SAEB 5º ano, Língua Portuguesa', 'SAEB 5º ano, Matemática', 'SAEB 9º ano, Língua Portuguesa', 'SAEB 9º ano, Matemática']]
        .concat(d.anos.map(function (an, i) { return [an, d.ai[i], d.af[i], d.uf_ai[i], d.uf_af[i], d.port_ai[i], d.mat_ai[i], d.port_af[i], d.mat_af[i]]; })) }];
    },
    contexto: function () {
      var c = S.d.contexto, l = [['Indicador', 'Nível', 'Escolas']];
      c.inse.forEach(function (q, i) { l.push(['Nível socioeconômico (INSE 2023)', ROM[i], q]); });
      c.icg.forEach(function (q, i) { l.push(['Complexidade de gestão (2025)', i + 1, q]); });
      return [{ nome: 'INSE e complexidade', linhas: l }];
    },
    escolas: function () {
      var d = S.d, cab = ['Código INEP', 'Escola', 'Localização', 'Latitude', 'Longitude', 'Matrículas', 'Creche', 'Pré-escola', 'Anos iniciais', 'Anos finais', 'EJA',
        'Tempo integral', 'Educação especial', 'Turmas', 'Docentes', 'IDEB iniciais 2023', 'IDEB iniciais 2025', 'IDEB finais 2023', 'IDEB finais 2025',
        'Distorção anos iniciais (%)', 'Distorção anos finais (%)', 'INSE (nível)', 'Complexidade de gestão (nível)'].concat(d.infra.map(function (x) { return x.nome; }));
      return [{ nome: 'Escolas', linhas: [cab].concat(d.escolas.map(function (e) {
        return [e.i, e.n, e.l === 2 ? 'Rural' : 'Urbana', e.la, e.lo, e.m, e.mc, e.mp, e.ma, e.mf, e.me, e.mi, e.ms, e.t, e.d, e.ia0, e.ia, e.if0, e['if'], e.ta, e.tf,
          e.ns ? ROM[e.ns - 1] : null, e.cg].concat(d.infra.map(function (x, i) { return simNao(e.x.charAt(i)); }));
      })) }];
    },
    pne: function () {
      var P = S.pne; if (!P) return [];
      var sn = function (b) { return b == null ? null : b ? 'Sim' : 'Não'; };
      var ind = [['Objetivo', 'Título do objetivo', 'Meta', 'Indicador', 'Valor (%)', 'Alvo (%)', 'Prazo', 'Sentido', 'Situação', 'Distância até o alvo (pontos)', 'Falta em número absoluto', 'Unidade', 'Ritmo necessário (pp por ano)', 'Ritmo observado (pp por ano)', 'Ritmo observado desde', P.uf_nome + ' (%)',
        'Tipo de medida', 'Fórmula do Inep seguida', 'Fonte']].concat(P.ind.map(function (i) {
        return [i.o, P.objetivos[i.o].tit, i.m, i.n, i.v, i.a, i.p ? Number(i.p) : null, i.dir < 0 ? 'Menor é melhor' : 'Maior é melhor', PNE_SIT[i.s].rot, pneFalta(i), i.q == null ? null : i.q, i.q == null ? null : i.qu, i.rn == null ? null : i.rn, i.ro == null ? null : i.ro, i.rd || null, i.uf, i.t, i.inep || null, i.f];
      }));
      var tr = [['Indicador', 'Meta', 'Ano', 'Valor (%)', 'Tipo', 'Fonte']];
      P.traj.forEach(function (x) {
        x.anos.forEach(function (a, k) { tr.push([x.n, x.m, a, x.v[k], 'Resultado observado', x.f]); });
        if (x.oficial) x.oficial.anos.forEach(function (a, k) { tr.push([x.n, x.m, a, x.oficial.v[k], 'Meta anual do município', x.f]); });
        x.marcos.forEach(function (m) { tr.push([x.n, x.m, m[0], m[1], 'Alvo da lei', P.lei]); });
      });
      var porEsc = [['Código INEP', 'Escola', 'Localização', 'Matrículas', 'Alunos em tempo integral (%)', 'Conta na meta 6.a (25% dos alunos)', 'Docentes com formação adequada (%)',
        'Distorção anos iniciais (%)', 'Distorção anos finais (%)', 'Sala de recursos', 'Conselho escolar', 'Internet para o ensino e rede sem fio', 'Ações de educação ambiental']]
        .concat(S.d.escolas.map(function (e) {
          var x = pneExtra(e), ti = pneIntegral(e);
          return [e.i, e.n, e.l === 2 ? 'Rural' : 'Urbana', e.m, ti == null ? null : Math.round(ti * 10) / 10, sn(pne25(e)), x.fa == null ? null : x.fa, e.ta, e.tf, sn(x.aee), sn(x.cons), sn(x.net), sn(x.amb)];
        }));
      return [{ nome: 'Metas do PNE', linhas: ind }, { nome: 'PNE trajetorias', linhas: tr }, { nome: 'PNE por escola', linhas: porEsc }];
    }
  };
  function exportar(tema) {
    var abas = [];
    (tema === 'tudo' ? ['escolas', 'acesso', 'infra', 'docencia', 'fluxo', 'tdi', 'ideb', 'contexto', 'pne'] : [tema]).forEach(function (t) { if (ABAS[t]) abas = abas.concat(ABAS[t]()); });
    if (abas.length) salvarPlanilha(tema === 'tudo' ? 'completo' : tema, abas);
  }
  /* Dados do gráfico tal como estão na tela: uma linha por categoria e uma coluna por série, com a fonte no topo. */
  function exportarGrafico(id) {
    var ch = S.charts[id]; if (!ch) return;
    var el = $(id), card = el && el.closest('.chart-card');
    var tit = ($(id + '-t') ? $(id + '-t').textContent : '').trim() || 'Gráfico';
    var fonte = card && card.querySelector('.chart-source-text') ? card.querySelector('.chart-source-text').textContent.trim() : '';
    var ds = ch.data.datasets || [], rot = ch.data.labels || [];
    var linhas = [['Fonte', fonte.replace(/^Fonte:\s*/, '')], ['Município', local()], ['Rede', 'Municipal'], ['Gráfico', tit], [],
      ['Categoria'].concat(ds.map(function (x) { return x.label || 'Valor'; }))];
    rot.forEach(function (r, i) {
      linhas.push([r].concat(ds.map(function (x) { var v = x.data[i]; return v == null ? null : v; })));
    });
    salvarPlanilha(slug(tit).slice(0, 60), [{ nome: 'Dados do gráfico', linhas: linhas }], true);
  }
  function exportarTabela(id) {
    var st = S.st[id]; if (!st || !st.atual) return;
    var cols = st.atual.cols, linhas = [['Código INEP'].concat(cols.map(function (c) { return c.t; }))];
    st.atual.l.forEach(function (e) {
      linhas.push([e.i].concat(cols.map(function (c) { var v = c.x ? c.x(e) : c.v(e); return v == null ? null : v; })));
    });
    salvarPlanilha('tabela_' + S.view, [{ nome: 'Escolas', linhas: linhas }]);
  }

  // ------------------------------------------------------------------ boletim da escola
  function boletim(inep) {
    var d = S.d, e = escolaPor(inep); if (!e) return;
    var redeAi = ultimo(d.ideb.ai), redeAf = ultimo(d.ideb.af);
    function kp(rot, valor, rod, ac, icone) {
      return '<div class="kpi-card accent-' + ac + '" style="opacity:1;animation:none"><div class="kpi-top"><span class="kpi-label">' + rot + '</span><img class="kpi-icon" src="' + ico(icone) + '" alt=""></div>' +
        '<div class="kpi-body"><span class="kpi-value">' + valor + '</span></div><div class="kpi-footer"><span class="kpi-abs">' + rod + '</span></div></div>';
    }
    function kIdeb(rot, a, b, rede) {
      return kp(rot, b == null ? '-' : dec(b), (a != null && b != null ? '2023: ' + dec(a) + ' | ' : '') + (rede ? 'rede: ' + dec(rede.v) : 'sem resultado'), b == null ? 'blue' : rede && b >= rede.v ? 'green' : 'yellow', 'nav_ideb.png');
    }
    function lin(rot, val) { return '<div class="bol-linha"><span>' + rot + '</span><b>' + val + '</b></div>'; }
    var et = [['Creche', e.mc], ['Pré-escola', e.mp], ['Anos iniciais', e.ma], ['Anos finais', e.mf], ['EJA', e.me]].filter(function (x) { return x[1] > 0; });
    var maior = Math.max.apply(null, et.map(function (x) { return x[1]; }).concat([1]));
    var grupos = []; d.infra.forEach(function (x) { if (grupos.indexOf(x.g) < 0) grupos.push(x.g); });
    var infra = grupos.map(function (g) {
      return '<div><h5>' + g + '</h5>' + d.infra.map(function (x, i) {
        if (x.g !== g) return '';
        var b = e.x.charAt(i);
        return '<span><i class="ponto" style="background:' + (b === '1' ? SEM4[0] : b === '0' ? SEM4[3] : '#cfd8dc') + '"></i>' + esc(x.nome) + '</span>';
      }).join('') + '</div>';
    }).join('');
    $('modalCorpo').innerHTML =
      '<div class="bol-topo"><small>Boletim da escola</small><h3 id="bolTitulo">' + esc(titulo(e.n)) + '</h3>' +
      '<p>Código INEP ' + esc(e.i) + ' | ' + (e.l === 2 ? 'Zona rural' : 'Zona urbana') + ' | ' + esc(local()) + '</p></div>' +
      '<div class="bol-corpo"><div class="bol-kpis">' +
        kp('Matrículas', fmt(e.m), 'Censo Escolar ' + d.ano_censo, 'green', 'matriculas.png') +
        kp('Docentes', fmt(e.d), e.d ? dec(e.m / e.d) + ' alunos por docente' : '&nbsp;', 'blue', 'professor.png') +
        kp('Turmas', fmt(e.t), e.t ? dec(e.m / e.t) + ' alunos por turma' : '&nbsp;', 'blue', 'escola.png') +
        kIdeb('IDEB anos iniciais', e.ia0, e.ia, redeAi) + kIdeb('IDEB anos finais', e.if0, e['if'], redeAf) +
      '</div><div class="bol-grade">' +
        '<div class="bol-card"><h4>Matrículas por etapa (' + d.ano_censo + ')</h4>' + (et.length ? et.map(function (x) {
          return '<div class="barra-linha"><span>' + x[0] + '</span><div class="barra-trilho"><div class="barra-valor" style="width:' + (x[1] / maior * 100).toFixed(1) + '%"></div></div><b>' + fmt(x[1]) + '</b></div>';
        }).join('') : '<p>Sem matrículas informadas.</p>') +
          lin('Tempo integral', fmt(e.mi) + ' (' + pct(razao(e.mi, e.m)) + ')') + lin('Educação especial', fmt(e.ms) + ' (' + pct(razao(e.ms, e.m)) + ')') + '</div>' +
        '<div class="bol-card"><h4>Fluxo e contexto</h4>' +
          '<div class="barra-linha"><span>Distorção iniciais</span><div class="barra-trilho"><div class="barra-valor" style="background:' + corInd(IND.ta, e.ta) + ';width:' + Math.min(100, e.ta || 0) + '%"></div></div><b>' + pct(e.ta) + '</b></div>' +
          '<div class="barra-linha"><span>Distorção finais</span><div class="barra-trilho"><div class="barra-valor" style="background:' + corInd(IND.tf, e.tf) + ';width:' + Math.min(100, e.tf || 0) + '%"></div></div><b>' + pct(e.tf) + '</b></div>' +
          lin('Distorção na rede', 'iniciais ' + pct(d.tdi.ai) + ', finais ' + pct(d.tdi.af)) +
          lin('Nível socioeconômico (INSE 2023)', e.ns ? celula(IND.ns, e.ns) : '-') + lin('Complexidade de gestão (2025)', e.cg ? celula(IND.cg, e.cg) : '-') + '</div>' +
        '<div class="bol-card inteiro"><h4>Infraestrutura (' + d.ano_censo + ')</h4><div class="infra-grupos">' + infra + '</div></div>' +
      '</div><div class="bol-nota">Fontes: INEP, Censo Escolar ' + d.ano_censo + ', IDEB 2023 e 2025, Taxas de Distorção Idade-Série 2025, INSE 2023 e Indicador de Complexidade de Gestão 2025. ' +
      'Na versão completa, o boletim inclui a série histórica da escola, taxas de rendimento, formação docente e exportação em PDF.</div></div>';
    $('modal').hidden = false;
  }
  function fecharModal() { $('modal').hidden = true; }

  // ------------------------------------------------------------------ partida
  function marca() {
    $('marcaNome').textContent = CFG.marca || 'Painel da Rede';
    document.title = (CFG.marca || 'Painel da Rede') + ' | Demonstração com dados reais';
  }
  // Endereços dos dados do município, para leitores de tela e assistentes de IA (bloco invisível no topo da página e <link rel="alternate">)
  function dadosAbertos() {
    var raiz = new URL(RAIZ || '.', location.href.split(/[?#]/)[0]).href, d = S.d;
    var json = raiz + 'dados/' + d.cod + '.json', texto = raiz + 'ia/' + d.cod + '.html', el = $('dadosAbertos');
    if (el && !el.getAttribute('data-estatico')) {   // nas páginas por município o texto já vem escrito no HTML
      el.innerHTML = '<p>Dados abertos deste painel: rede municipal de ' + esc(local()) + '. Todos os indicadores, por escola e por ano, estão no arquivo JSON ' +
        '<a tabindex="-1" href="' + json + '">' + json + '</a>, com a explicação de cada campo na chave "legenda". Os mesmos dados, escritos por extenso, estão em ' +
        '<a tabindex="-1" href="' + texto + '">' + texto + '</a>.</p>';
    }
    var lk = document.createElement('link');
    lk.rel = 'alternate'; lk.type = 'application/json'; lk.href = json; lk.title = 'Dados do painel em JSON';
    document.head.appendChild(lk);
  }
  function telaInicial(msg) {
    $('sidebar').style.display = 'none';
    $('main-content').innerHTML = '<div class="inicio"><h1>' + esc(CFG.marca || 'Painel da Rede') + '</h1>' +
      '<p>' + esc(msg || 'Escolha um município para abrir a demonstração com os dados públicos da rede municipal.') + '</p>' +
      '<input id="buscaMun" type="search" placeholder="Buscar município" autocomplete="off"><div class="inicio-lista" id="listaMun"></div></div>';
    if (CFG.mostrarLista === false) {
      $('main-content').innerHTML = '<div class="inicio"><h1>' + esc(CFG.marca || 'Painel da Rede') + '</h1><p>' +
        esc(msg || 'Abra a demonstração pelo link que você recebeu. Ele já leva ao painel do seu município.') + '</p></div>';
      return;
    }
    fetch(RAIZ + 'dados/indice.json?v=' + VERSAO).then(function (r) { return r.ok ? r.json() : []; }).then(function (lista) {
      function desenhar(q) {
        var f = semAcento(q || '');
        var itens = lista.filter(function (x) { return !f || semAcento(x[1]).indexOf(f) >= 0; }).slice(0, 200);
        $('listaMun').innerHTML = itens.length ? itens.map(function (x) { return '<a href="?m=' + esc(x[0]) + '">' + esc(x[1]) + '<span>' + esc(x[2]) + '</span></a>'; }).join('') : '<p>Nenhum município encontrado.</p>';
      }
      desenhar('');
      $('buscaMun').addEventListener('input', function () { desenhar(this.value); });
    }).catch(function () { $('listaMun').innerHTML = '<p>Lista de municípios indisponível.</p>'; });
  }
  function montar() {
    var d = S.d;
    S.f = { ano: null, loc: 0, dist: -1 };
    $('marcaSub').textContent = local();
    document.title = (CFG.marca || 'Painel da Rede') + ' | ' + local();
    dadosAbertos();
    $('nav').innerHTML = secoes().map(function (s) {
      return '<button class="sidebar-tab" data-view="' + s.id + '" id="tab-' + s.id + '"><img class="nav-icon" src="' + ico(s.ico) + '" alt=""> ' + s.rot + '</button>';
    }).join('');
    $('nav').addEventListener('click', function (ev) { var b = ev.target.closest('.sidebar-tab'); if (b) navegar(b.getAttribute('data-view')); });
    $('listaCompleta').innerHTML = (S.pne ? COMPLETA : ['Metas do novo PNE, por objetivo e por escola'].concat(COMPLETA)).map(function (x) { return '<li>' + x + '</li>'; }).join('');
    if (CFG.referenciaUrl) {
      $('sbRef').href = CFG.referenciaUrl;
      $('sbRef').innerHTML = '<span>Veja um painel completo em funcionamento</span><b>' + esc(CFG.referenciaNome || 'Painel de referência') + '</b>';
      $('sbRef').hidden = false;
    }
    $('sbContato').textContent = CFG.contatoNome || '';
    var cred = S.brasoes[d.cod];
    if (cred) {
      var logo = document.querySelector('.demo-logo');
      logo.classList.add('com-brasao');
      logo.innerHTML = '<img src="' + brasao() + '" alt="Brasão de ' + esc(d.nome) + '">';
    }
    $('sbAviso').innerHTML = 'Demonstração com dados reais: os números são os oficiais do INEP para esta rede. Página independente, não é um canal oficial da prefeitura.' +
      (cred ? ' Brasão: <a href="' + esc(cred.pagina) + '" target="_blank" rel="noopener">Wikimedia Commons</a>' + (cred.licenca ? ' (' + esc(cred.licenca) + ')' : '') + '.' : '');
    if (CFG.contatoEmail) {
      $('btnCta').href = 'mailto:' + CFG.contatoEmail + '?subject=' + encodeURIComponent((CFG.marca || 'Painel da Rede') + ': ' + local());
      $('btnCta').hidden = false;
    }
    $('sbCompleta').hidden = false;
    $('sidebar-overlay').addEventListener('click', function () { $('sidebar').classList.remove('open'); this.classList.remove('visible'); });
    $('modalFechar').addEventListener('click', fecharModal);
    $('modal').addEventListener('click', function (ev) { if (ev.target === this) fecharModal(); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') fecharModal(); });
    document.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-excel]'), t = ev.target.closest('[data-excel-tab]'), g = ev.target.closest('[data-excel-graf]');
      if (b) exportar(b.getAttribute('data-excel'));
      else if (t) exportarTabela(t.getAttribute('data-excel-tab'));
      else if (g) exportarGrafico(g.getAttribute('data-excel-graf'));
    });
    navegar(new URLSearchParams(location.search).get('view') || 'home', true);
    registrar('abertura', S.view);
  }
  function iniciar() {
    marca();
    if (window.Chart && window.ChartDataLabels) {
      Chart.register(ChartDataLabels);
      Chart.defaults.set('plugins.datalabels', { display: false });
      Chart.defaults.font.family = 'Inter, system-ui, sans-serif';
    }
    var m = new URLSearchParams(location.search).get('m') || window.PAINEL_MUN || CFG.municipioPadrao || '';
    try {   // ?eu=1 marca este navegador para não contar nas visitas; ?eu=0 desfaz
      var eu = new URLSearchParams(location.search).get('eu');
      if (eu === '1') localStorage.setItem('pdr_sem_registro', '1'); else if (eu === '0') localStorage.removeItem('pdr_sem_registro');
    } catch (e) { /* navegador sem armazenamento local */ }
    if (!/^\d{7}$/.test(m)) return telaInicial();
    fetch(RAIZ + 'dados/' + m + '.json?v=' + VERSAO)
      .then(function (r) { if (!r.ok) throw new Error('nao encontrado'); return r.json(); })
      .then(function (d) {
        S.d = d;
        return fetch(RAIZ + 'img/brasoes/creditos.json?v=' + VERSAO).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; });
      })
      .then(function (b) {
        S.brasoes = b || {};
        return fetch(RAIZ + 'img/fotos/creditos.json?v=' + VERSAO).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; });
      })
      .then(function (f) {
        S.fotos = f || {};
        return fetch(RAIZ + 'dados/pne/indice.json?v=' + VERSAO).then(function (r) { return r.ok ? r.json() : []; }).then(function (lista) {
          return lista.indexOf(m) < 0 ? null : fetch(RAIZ + 'dados/pne/' + m + '.json?v=' + VERSAO).then(function (r) { return r.ok ? r.json() : null; });
        }).catch(function () { return null; });
      })
      .then(function (p) { S.pne = p && p.ind && p.ind.length ? p : null; montar(); })
      .catch(function (err) {
        if (S.d) { console.error(err); $('main-content').innerHTML = '<div class="placeholder-view">Não foi possível montar o painel. Recarregue a página.</div>'; }
        else telaInicial('Ainda não há demonstração para este município. Escolha outro na lista ou solicite a inclusão.');
      });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
