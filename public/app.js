/* Feirou — front-end (JavaScript puro, sem dependências) */
(function () {
  'use strict';

  // ------------------------------------------------------------------ utilidades
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var app = $('#app');
  var moneyFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  function money(v) { return moneyFmt.format(v || 0); }
  function fmtNum(v, dec) { return Number(v).toLocaleString('pt-BR', { maximumFractionDigits: dec == null ? 3 : dec }); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function parseNum(s) {
    s = String(s == null ? '' : s).trim().replace(/\s|R\$/g, '');
    if (!s) return null;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    var n = Number(s);
    return isFinite(n) && n >= 0 ? n : NaN;
  }
  function toInput(v) { return v == null ? '' : String(v).replace('.', ','); }
  function normKey(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  }
  function currentMonth() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }
  function monthLabel(m) {
    if (!m) return '';
    var p = m.split('-');
    var s = new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function monthShort(m) {
    var p = m.split('-');
    var name = new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
    return name + '/' + p[0].slice(2);
  }
  function subtotal(i) { return (i.price || 0) * (i.qty == null ? 1 : i.qty); }
  function qtyLabel(i) {
    if (i.qty == null) return '';
    return i.qty_type === 'kg' ? fmtNum(i.qty) + ' kg' : fmtNum(i.qty, 0) + (i.qty == 1 ? ' unidade' : ' unidades');
  }
  function unitSuffix(t) { return t === 'kg' ? '/kg' : t === 'un' ? '/un' : ''; }

  var COLORS = ['#16a34a', '#0d9488', '#0284c7', '#4f46e5', '#9333ea', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#475569'];
  var CATEGORIES = ['Hortifruti', 'Carnes e Peixes', 'Laticínios e Frios', 'Padaria', 'Mercearia', 'Bebidas', 'Congelados', 'Limpeza', 'Higiene', 'Pet', 'Bebê', 'Diversos'];
  var STATUS = {
    comprado: { label: 'Comprado', emoji: '✅' },
    nao_tinha: { label: 'Não tinha', emoji: '🚫' },
    depois: { label: 'Depois', emoji: '⏰' }
  };
  var ICON = {
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M14 6l4 4"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>'
  };

  var state = { list: null, prices: null };

  // ------------------------------------------------------------------ API
  var BACKUP_KEY = 'feirou_backup_v1';
  var storageMode = null;

  function loadLocalBackup() {
    try {
      var raw = localStorage.getItem(BACKUP_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return parsed && Array.isArray(parsed.lists) ? parsed : null;
    } catch (e) { return null; }
  }
  function saveLocalBackup() {
    if (storageMode !== 'ephemeral') return;
    fetch('/api/backup').then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
      if (data && Array.isArray(data.lists)) {
        try { localStorage.setItem(BACKUP_KEY, JSON.stringify({ lists: data.lists, items: data.items || [] })); }
        catch (e) { /* ignore quota */ }
      }
    }).catch(function () { /* ignore */ });
  }
  function tryRestoreBackup() {
    var bk = loadLocalBackup();
    if (!bk || !bk.lists.length) return Promise.resolve(false);
    return fetch('/api/backup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bk)
    }).then(function (r) {
      var mode = r.headers.get('X-Feirou-Storage');
      if (mode) storageMode = mode;
      if (r.ok && mode && mode !== 'ephemeral') {
        try { localStorage.removeItem(BACKUP_KEY); } catch (e) { /* ignore */ }
      }
      return r.ok ? r.json() : null;
    }).then(function (data) {
      return !!(data && data.restored);
    }).catch(function () { return false; });
  }

  function api(method, url, body, isRetry) {
    var opts = { method: method, headers: {} };
    if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    return fetch(url, opts).then(function (res) {
      var mode = res.headers.get('X-Feirou-Storage');
      if (mode) storageMode = mode;
      return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok) {
          if (res.status === 404 && storageMode === 'ephemeral' && !isRetry && url !== '/api/backup') {
            return tryRestoreBackup().then(function (restored) {
              if (restored) return api(method, url, body, true);
              var err2 = new Error((data && data.error) || 'Erro de comunicação com o servidor.');
              err2.status = res.status; err2.data = data; throw err2;
            });
          }
          var err = new Error((data && data.error) || 'Erro de comunicação com o servidor.');
          err.status = res.status; err.data = data; throw err;
        }
        if (storageMode === 'ephemeral' && method !== 'GET' && url !== '/api/backup') {
          saveLocalBackup();
        }
        return data;
      });
    }, function () { throw new Error('Sem conexão com o servidor.'); });
  }
  function getPrices(force) {
    if (state.prices && !force) return Promise.resolve(state.prices);
    return api('GET', '/api/prices').then(function (rows) { state.prices = rows; return rows; });
  }

  // ------------------------------------------------------------------ UI genérica
  var toastTimer;
  function toast(msg, opts) {
    opts = opts || {};
    var t = $('#toast');
    var hasAction = !!(opts.actionLabel && opts.onAction);
    var dur = opts.duration || (hasAction ? 6000 : 2600);
    t.classList.remove('show', 'has-action');
    void t.offsetWidth;
    if (hasAction) {
      t.innerHTML = '<span class="toast-msg">' + esc(msg) + '</span>' +
        '<button type="button" class="toast-btn">' + esc(opts.actionLabel) + '</button>' +
        '<i class="toast-bar" style="animation-duration:' + dur + 'ms"></i>';
      t.classList.add('has-action');
      var btn = $('.toast-btn', t);
      btn.onclick = function () {
        btn.disabled = true;
        clearTimeout(toastTimer);
        t.classList.remove('show');
        opts.onAction();
      };
    } else {
      t.innerHTML = '<span class="toast-msg">' + esc(msg) + '</span>';
    }
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, dur);
  }

  function openModal(inner, opts) {
    opts = opts || {};
    var bd = document.createElement('div');
    bd.className = 'modal-backdrop';
    bd.innerHTML = '<div class="sheet ' + (opts.cls || '') + '" role="dialog" aria-modal="true"><div class="sheet-handle"></div>' + inner + '</div>';
    document.body.appendChild(bd);
    document.body.classList.add('no-scroll');
    requestAnimationFrame(function () { requestAnimationFrame(function () { bd.classList.add('open'); }); });
    var closed = false;
    function onKey(e) {
      var all = $$('.modal-backdrop');
      if (e.key === 'Escape' && all[all.length - 1] === bd) close();
    }
    function close() {
      if (closed) return; closed = true;
      document.removeEventListener('keydown', onKey);
      bd.classList.remove('open');
      setTimeout(function () {
        bd.parentNode && bd.parentNode.removeChild(bd);
        if (!$('.modal-backdrop')) document.body.classList.remove('no-scroll');
      }, 220);
      if (opts.onClose) opts.onClose();
    }
    document.addEventListener('keydown', onKey);
    bd.addEventListener('click', function (e) { if (e.target === bd) close(); });
    return { el: bd.querySelector('.sheet'), close: close };
  }

  function confirmDialog(o) {
    return new Promise(function (resolve) {
      var result = false;
      var m = openModal(
        '<h2>' + esc(o.title) + '</h2><p class="muted">' + esc(o.message) + '</p>' +
        '<div class="sheet-actions"><button type="button" class="btn btn-ghost" data-no>Cancelar</button>' +
        '<button type="button" class="btn ' + (o.danger ? 'btn-danger' : 'btn-primary') + '" data-yes>' + esc(o.ok || 'Confirmar') + '</button></div>',
        { cls: 'sheet-sm', onClose: function () { resolve(result); } }
      );
      $('[data-no]', m.el).onclick = m.close;
      $('[data-yes]', m.el).onclick = function () { result = true; m.close(); };
    });
  }

  function topbar(o) {
    return '<header class="topbar"' + (o.color ? ' style="--c:' + o.color + '"' : '') + '><div class="topbar-inner">' +
      (o.back
        ? '<a class="icon-btn" href="' + o.back + '" aria-label="Voltar">' + ICON.back + '</a>'
        : '<button class="icon-btn" data-open-menu aria-label="Abrir menu">' + ICON.menu + '</button>') +
      '<div class="topbar-title">' + (o.color ? '<span class="dot"></span>' : '') + '<span class="t">' + esc(o.title) + '</span></div>' +
      (o.right || '') + '</div></header>';
  }
  function loading() { app.innerHTML = '<div class="page"><div class="loading"><div class="spinner"></div></div></div>'; }

  // ------------------------------------------------------------------ menu lateral
  function openDrawer() { document.body.classList.add('drawer-open'); $('#drawer').setAttribute('aria-hidden', 'false'); }
  function closeDrawer() { document.body.classList.remove('drawer-open'); $('#drawer').setAttribute('aria-hidden', 'true'); }
  $('#drawerBackdrop').addEventListener('click', closeDrawer);
  $('#drawerNewList').addEventListener('click', function () { closeDrawer(); openListModal(null); });
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('[data-open-menu]')) openDrawer();
  });

  // ------------------------------------------------------------------ roteador
  var lastRoute = null;
  function router() {
    closeDrawer();
    var hash = location.hash.replace(/^#/, '') || '/';
    var parts = hash.split('/').filter(Boolean);
    var nav = parts[0] === 'historico' ? 'historico' : parts.length ? '' : 'home';
    $$('#drawer a').forEach(function (a) { a.classList.toggle('active', a.getAttribute('data-nav') === nav); });
    var changed = hash !== lastRoute; lastRoute = hash;
    if (changed) { loading(); window.scrollTo(0, 0); }
    var p;
    if (!parts.length) p = renderHome();
    else if (parts[0] === 'lista' && parts[1]) p = renderList(+parts[1]);
    else if (parts[0] === 'historico' && parts[1]) p = renderHistoryDetail(+parts[1]);
    else if (parts[0] === 'historico') p = renderHistory();
    else { location.hash = '#/'; return; }
    p.catch(function (e) {
      app.innerHTML = topbar({ title: 'Feirou' }) +
        '<main class="page"><div class="container"><div class="empty"><span class="big">😕</span>' + esc(e.message) +
        '<br><br><a class="btn btn-ghost" href="#/">Voltar ao início</a></div></div></main>';
    });
  }

  // ------------------------------------------------------------------ INÍCIO
  function renderHome() {
    return api('GET', '/api/lists').then(function (lists) {
      var cards = lists.map(function (l) {
        var pct = l.item_count ? Math.round(l.bought_count / l.item_count * 100) : 0;
        return '<a class="list-card" href="#/lista/' + l.id + '" style="--c:' + l.color + '">' +
          '<h3>' + esc(l.name) + '</h3>' +
          (l.is_monthly ? '<span class="badge">⭐ Lista do mês · ' + esc(monthLabel(l.month)) + '</span>' : '') +
          '<div class="progress"><i style="width:' + pct + '%"></i></div>' +
          '<div class="meta"><span>' + l.bought_count + ' de ' + l.item_count + ' itens</span><strong>' + money(l.total) + '</strong></div>' +
          '</a>';
      }).join('');
      app.innerHTML = topbar({ title: 'Feirou' }) +
        '<main class="page"><div class="container">' +
        '<section class="hero">' +
        '<div class="hero-emoji">🛒</div>' +
        '<h1>Bem-vindo ao Feirou!</h1>' +
        '<p>Organize suas compras, acompanhe os preços e não esqueça de nada.</p>' +
        '<button class="btn btn-primary btn-lg" id="btnNewList">' + ICON.plus.replace('<svg', '<svg width="22" height="22"') + ' Nova Lista</button>' +
        '</section>' +
        '<h2 class="section-title">Minhas listas</h2>' +
        (lists.length ? '<div class="cards">' + cards + '</div>'
          : '<div class="empty"><span class="big">📝</span>Você ainda não tem listas.<br>Toque em <strong>Nova Lista</strong> para começar.</div>') +
        '</div></main>';
      $('#btnNewList').onclick = function () { openListModal(null); };
    });
  }

  // ------------------------------------------------------------------ modal de LISTA
  function openListModal(list) {
    var isEdit = !!list;
    var color = list ? list.color : COLORS[0];
    var isCustom = COLORS.indexOf(color) < 0;
    var m = openModal(
      '<h2>' + (isEdit ? 'Editar lista' : 'Nova lista') + '</h2>' +
      '<form novalidate>' +
      '<label class="field"><span>Nome da lista *</span>' +
      '<input type="text" class="input" name="listName" maxlength="60" placeholder="Ex.: Feira de janeiro" autocomplete="off" value="' + esc(list ? list.name : '') + '">' +
      '<small class="err hidden" data-err>Dê um nome para a lista.</small></label>' +
      '<div class="field"><span class="label">Cor</span><div class="swatches">' +
      COLORS.map(function (c) {
        return '<button type="button" class="swatch' + (c === color ? ' on' : '') + '" style="--sw:' + c + '" data-color="' + c + '" aria-label="Cor ' + c + '"></button>';
      }).join('') +
      '<label class="swatch swatch-custom' + (isCustom ? ' on' : '') + '" style="--sw:' + color + '" aria-label="Outra cor"><input type="color" value="' + color + '"></label>' +
      '</div></div>' +
      (list && list.archived ? '' :
        '<label class="switch-row"><div><strong>⭐ Lista do mês</strong><small>Sua feira mensal. Só pode existir uma. Todo mês ela volta com os mesmos itens para você atualizar os preços.</small></div>' +
        '<input type="checkbox" class="switch" name="monthly"' + (list && list.is_monthly ? ' checked' : '') + '></label>') +
      '<div class="sheet-actions"><button type="button" class="btn btn-ghost" data-cancel>Cancelar</button><button type="submit" class="btn btn-primary">Salvar</button></div>' +
      (isEdit ? '<button type="button" class="btn-link-danger" data-delete>Excluir lista</button>' : '') +
      '</form>'
    );
    var f = $('form', m.el);
    var nameInput = $('[name=listName]', f);
    if (!isEdit) setTimeout(function () { nameInput.focus(); }, 250);

    function pick(c, el) {
      color = c;
      $$('.swatch', f).forEach(function (s) { s.classList.remove('on'); });
      el.classList.add('on');
    }
    $$('[data-color]', f).forEach(function (b) { b.onclick = function () { pick(b.getAttribute('data-color'), b); }; });
    var custom = $('.swatch-custom input', f);
    custom.addEventListener('input', function () {
      var lbl = custom.parentNode; lbl.style.setProperty('--sw', custom.value); pick(custom.value, lbl);
    });
    $('[data-cancel]', f).onclick = m.close;

    function save(replace) {
      var name = nameInput.value.trim();
      if (!name) { nameInput.classList.add('invalid'); $('[data-err]', f).classList.remove('hidden'); nameInput.focus(); return; }
      var monthlyEl = $('[name=monthly]', f);
      var body = { name: name, color: color, month: currentMonth(), replace: !!replace };
      if (monthlyEl) body.is_monthly = monthlyEl.checked;
      var btn = $('[type=submit]', f); btn.disabled = true;
      api(isEdit ? 'PUT' : 'POST', isEdit ? '/api/lists/' + list.id : '/api/lists', body).then(function (saved) {
        m.close();
        toast(isEdit ? 'Lista atualizada' : 'Lista criada! Agora adicione os itens.');
        if (!isEdit) location.hash = '#/lista/' + saved.id; else router();
      }).catch(function (e) {
        btn.disabled = false;
        if (e.status === 409 && e.data && e.data.conflict) {
          confirmDialog({
            title: 'Já existe uma lista do mês',
            message: 'A lista "' + e.data.conflict.name + '" é a sua lista do mês atual. Deseja que esta lista passe a ser a lista do mês? A outra continuará existindo como uma lista comum.',
            ok: 'Substituir'
          }).then(function (ok) { if (ok) save(true); });
        } else toast(e.message);
      });
    }
    f.addEventListener('submit', function (e) { e.preventDefault(); save(false); });
    nameInput.addEventListener('input', function () { nameInput.classList.remove('invalid'); $('[data-err]', f).classList.add('hidden'); });

    if (isEdit) {
      $('[data-delete]', f).onclick = function () {
        confirmDialog({ title: 'Excluir lista?', message: 'A lista "' + list.name + '" e todos os seus itens serão apagados. Essa ação não pode ser desfeita.', ok: 'Excluir', danger: true })
          .then(function (ok) {
            if (!ok) return;
            api('DELETE', '/api/lists/' + list.id).then(function () {
              m.close(); toast('Lista excluída'); location.hash = list.archived ? '#/historico' : '#/';
            }).catch(function (e) { toast(e.message); });
          });
      };
    }
  }

  // ------------------------------------------------------------------ agrupamento
  var RANK = { pendente: 0, depois: 1, nao_tinha: 2, comprado: 3 };
  function groupItems(items) {
    var groups = {};
    items.forEach(function (i) { (groups[i.category] = groups[i.category] || []).push(i); });
    var cats = Object.keys(groups).sort(function (a, b) {
      if (a === 'Diversos') return 1;
      if (b === 'Diversos') return -1;
      return a.localeCompare(b, 'pt-BR');
    });
    return cats.map(function (c) {
      return {
        name: c,
        items: groups[c].sort(function (a, b) {
          return (RANK[a.status] - RANK[b.status]) || a.name.localeCompare(b.name, 'pt-BR');
        })
      };
    });
  }

  function itemRow(i, readonly) {
    var meta = [];
    var q = qtyLabel(i);
    if (q) meta.push('<span>' + q + '</span>');
    if (i.price != null) meta.push('<span>' + money(i.price) + (i.qty != null ? unitSuffix(i.qty_type) : '') + '</span>');
    if (i.status === 'nao_tinha') meta.push('<span class="chip chip-danger">Não tinha</span>');
    if (i.status === 'depois') meta.push('<span class="chip chip-warn">Depois</span>');
    if (i.price_outdated && !readonly) meta.push('<span class="chip chip-warn">💲 atualizar preço</span>');
    var showPrice = i.price != null;
    return '<li class="item is-' + i.status + '" data-id="' + i.id + '">' +
      (readonly
        ? '<span class="check"><i>' + ICON.check + '</i></span>'
        : '<button type="button" class="check" data-act="toggle" aria-label="' + (i.status === 'comprado' ? 'Desmarcar' : 'Marcar como comprado') + ': ' + esc(i.name) + '"><i>' + ICON.check + '</i></button>') +
      '<div class="item-body"' + (readonly ? '' : ' data-act="edit" role="button" tabindex="0"') + '>' +
      '<div class="item-name">' + esc(i.name) + '</div>' +
      (meta.length ? '<div class="item-meta">' + meta.join('') + '</div>' : '') +
      (i.details ? '<div class="item-details">' + esc(i.details) + '</div>' : '') +
      '</div>' +
      (showPrice ? '<div class="item-price"' + (readonly ? '' : ' data-act="edit"') + '>' + money(subtotal(i)) + '</div>' : '') +
      '</li>';
  }

  function totals(items) {
    var t = { total: 0, estimated: 0, bought: 0 };
    items.forEach(function (i) {
      t.estimated += subtotal(i);
      if (i.status === 'comprado') { t.total += subtotal(i); t.bought++; }
    });
    return t;
  }

  // ------------------------------------------------------------------ LISTA
  function renderList(id) {
    return api('GET', '/api/lists/' + id).then(function (list) {
      if (list.archived) { location.replace('#/historico/' + id); return; }
      state.list = list;
      var t = totals(list.items);
      var groups = groupItems(list.items);
      var right =
        '<button class="icon-btn" data-act="edit-list" aria-label="Editar lista">' + ICON.edit + '</button>' +
        '<div class="total-pill" id="totalPill"><small>Total</small><strong>' + money(t.total) + '</strong></div>';

      var html = topbar({ title: list.name, back: '#/', color: list.color, right: right }) +
        '<main class="page" style="--c:' + list.color + '"><div class="container">';

      if (list.is_monthly && list.reminder) {
        html += '<div class="banner"><span class="ico">📅</span><div>' +
          '<p><strong>Chegou ' + esc(monthLabel(list.month)) + '!</strong> Sua lista do mês foi renovada com os mesmos itens do mês passado. ' +
          'Lembre-se de <strong>atualizar os preços</strong> enquanto faz as compras.</p>' +
          '<button type="button" data-act="dismiss">Ok, entendi</button></div></div>';
      }
      if (list.is_monthly) html += '<span class="badge" style="margin:0 4px 10px">⭐ Lista do mês · ' + esc(monthLabel(list.month)) + '</span>';

      if (!list.items.length) {
        html += '<div class="empty" style="margin-top:8px"><span class="big">🧺</span>Sua lista está vazia.<br>Toque no botão <strong>+</strong> para adicionar itens.</div>';
      } else {
        html += '<div class="summary"><span><strong>' + t.bought + '</strong> de <strong>' + list.items.length + '</strong> comprados</span>' +
          (t.estimated ? '<span>Estimado: <strong>' + money(t.estimated) + '</strong></span>' : '') + '</div>';
        groups.forEach(function (g) {
          var done = g.items.filter(function (i) { return i.status === 'comprado'; }).length;
          html += '<section class="cat"><div class="cat-head"><h2>' + esc(g.name) + '</h2><span>' + done + '/' + g.items.length + '</span></div>' +
            '<ul class="items">' + g.items.map(function (i) { return itemRow(i, false); }).join('') + '</ul></section>';
        });
      }
      html += '</div></main>' +
        '<button class="fab" data-act="add" aria-label="Adicionar item">' + ICON.plus + '</button>';
      app.innerHTML = html;
    });
  }

  function findItem(id) {
    return state.list && state.list.items.filter(function (i) { return i.id === id; })[0];
  }

  // delegação de eventos (lista)
  app.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el || !state.list) return;
    var act = el.getAttribute('data-act');
    var li = el.closest('.item');
    var item = li ? findItem(+li.getAttribute('data-id')) : null;
    if (act === 'add') openItemModal(null);
    else if (act === 'edit' && item) openItemModal(item);
    else if (act === 'toggle' && item) toggleItem(item);
    else if (act === 'edit-list') openListModal(state.list);
    else if (act === 'dismiss') {
      api('PUT', '/api/lists/' + state.list.id, { reminder: 0 }).then(router).catch(function (er) { toast(er.message); });
    }
  });
  app.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.item-body[data-act=edit]')) {
      e.preventDefault(); e.target.click();
    }
  });

  function toggleItem(item) {
    var next = item.status === 'comprado' ? 'pendente' : 'comprado';
    api('PUT', '/api/items/' + item.id, { status: next }).then(function () {
      state.prices = null;
      return renderList(state.list.id);
    }).then(function () {
      var pill = $('#totalPill');
      if (pill) { pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump'); }
      if (next === 'comprado' && item.price_outdated) toast('Confira o preço: toque no item para atualizar');
      else if (next === 'comprado' && item.price == null) toast('Toque no item para informar o preço pago');
    }).catch(function (e) { toast(e.message); });
  }

  // ------------------------------------------------------------------ modal de ITEM
  function openItemModal(item) {
    var list = state.list;
    var isEdit = !!item;
    var it = item || { name: '', price: null, category: '', qty_type: null, qty: null, details: '', status: 'pendente' };
    var status = it.status;
    var tab = it.qty_type || 'un';
    var usedCats = list.items.map(function (i) { return i.category; });
    var cats = CATEGORIES.concat(usedCats).filter(function (c, idx, arr) { return arr.indexOf(c) === idx; });

    var m = openModal(
      '<h2>' + (isEdit ? 'Editar item' : 'Novo item') + '</h2>' +
      '<form novalidate autocomplete="off">' +
      '<label class="field"><span>Nome *</span>' +
      '<input type="text" class="input" name="itemName" maxlength="100" placeholder="Ex.: Arroz 5 kg" list="nameSuggest" value="' + esc(it.name) + '">' +
      '<datalist id="nameSuggest"></datalist>' +
      '<small class="err hidden" data-err="name">Informe o nome do item.</small></label>' +

      '<div class="row-2">' +
      '<label class="field"><span>Preço <small>(opcional)</small></span>' +
      '<div class="prefix"><b>R$</b><input type="text" class="input" name="price" inputmode="decimal" placeholder="0,00" value="' + esc(toInput(it.price)) + '"></div>' +
      '<small class="helper" data-unit></small><small class="err hidden" data-err="price">Preço inválido.</small></label>' +
      '<label class="field"><span>Categoria <small>(opcional)</small></span>' +
      '<input type="text" class="input" name="category" maxlength="50" placeholder="Diversos" list="catSuggest" value="' + esc(it.category === 'Diversos' && !isEdit ? '' : it.category) + '">' +
      '<datalist id="catSuggest">' + cats.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>' +
      '</label>' +
      '</div>' +
      '<div class="chips" data-cats style="margin:-8px 0 12px">' + cats.map(function (c) { return '<button type="button" data-cat="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') + '</div>' +
      '<div class="hint" data-hint></div>' +

      '<fieldset class="field"><legend>Quantidade <small>(opcional)</small></legend>' +
      '<div class="tabs" role="tablist">' +
      '<button type="button" class="tab" role="tab" data-tab="kg">⚖️ Por peso (kg)</button>' +
      '<button type="button" class="tab" role="tab" data-tab="un">🔢 Por unidades</button>' +
      '</div>' +
      '<div class="stepper" data-panel="kg"><button type="button" data-step="-0.1" aria-label="Diminuir">−</button>' +
      '<input type="text" class="input" name="qty_kg" inputmode="decimal" placeholder="0,000" value="' + esc(it.qty_type === 'kg' ? toInput(it.qty) : '') + '"><span class="unit">kg</span>' +
      '<button type="button" data-step="0.1" aria-label="Aumentar">+</button></div>' +
      '<div class="stepper" data-panel="un"><button type="button" data-step="-1" aria-label="Diminuir">−</button>' +
      '<input type="text" class="input" name="qty_un" inputmode="numeric" placeholder="0" value="' + esc(it.qty_type === 'un' ? toInput(it.qty) : '') + '"><span class="unit">un</span>' +
      '<button type="button" data-step="1" aria-label="Aumentar">+</button></div>' +
      '<small class="err hidden" data-err="qty">Quantidade inválida.</small>' +
      '</fieldset>' +
      '<div class="subtotal-line" data-subtotal></div>' +

      '<label class="field" style="margin-top:12px"><span>Detalhes</span>' +
      '<textarea name="details" maxlength="1000" rows="3" placeholder="Marca, tamanho, observações...">' + esc(it.details) + '</textarea></label>' +

      '<div class="field"><span class="label">Situação</span><div class="status-group">' +
      Object.keys(STATUS).map(function (k) {
        return '<button type="button" class="status-btn" data-status="' + k + '" aria-pressed="false"><span class="e">' + STATUS[k].emoji + '</span>' + STATUS[k].label + '</button>';
      }).join('') +
      '</div></div>' +

      '<div class="sheet-actions"><button type="button" class="btn btn-ghost" data-cancel>Cancelar</button><button type="submit" class="btn btn-primary">Salvar</button></div>' +
      (isEdit ? '<button type="button" class="btn-link-danger" data-delete>Excluir item</button>' : '') +
      '</form>'
    );
    var f = $('form', m.el);
    var nameI = $('[name=itemName]', f), priceI = $('[name=price]', f), catI = $('[name=category]', f);
    var kgI = $('[name=qty_kg]', f), unI = $('[name=qty_un]', f);
    if (!isEdit) setTimeout(function () { nameI.focus(); }, 250);

    function syncTabs() {
      $$('[data-tab]', f).forEach(function (b) {
        var on = b.getAttribute('data-tab') === tab;
        b.classList.toggle('active', on); b.setAttribute('aria-selected', on);
      });
      $$('[data-panel]', f).forEach(function (p) { p.classList.toggle('hidden', p.getAttribute('data-panel') !== tab); });
      update();
    }
    function syncStatus() {
      $$('[data-status]', f).forEach(function (b) {
        var on = b.getAttribute('data-status') === status;
        b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
      });
    }
    function syncCats() {
      var v = catI.value.trim().toLowerCase();
      $$('[data-cat]', f).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-cat').toLowerCase() === v); });
    }
    function currentQty() {
      var raw = tab === 'kg' ? kgI.value : unI.value;
      return parseNum(raw);
    }
    function update() {
      var price = parseNum(priceI.value);
      var qty = currentQty();
      var hasQty = qty != null && !isNaN(qty) && qty > 0;
      $('[data-unit]', f).textContent = hasQty ? (tab === 'kg' ? 'preço por kg' : 'preço por unidade') : '';
      var st = $('[data-subtotal]', f);
      st.innerHTML = price != null && !isNaN(price) && price > 0 && hasQty
        ? 'Subtotal: <strong>' + money(price * qty) + '</strong>' : '';
      updateHint(price);
    }
    function updateHint(price) {
      var box = $('[data-hint]', f);
      var key = normKey(nameI.value);
      if (!key || !state.prices) { box.innerHTML = ''; return; }
      var entries = state.prices.filter(function (p) { return p.list_id !== list.id && normKey(p.name) === key; });
      if (!entries.length) { box.innerHTML = ''; return; }
      var last = entries[entries.length - 1];
      var min = entries.reduce(function (a, b) { return b.price < a.price ? b : a; });
      var html = '🧾 Última compra: <strong>' + money(last.price) + unitSuffix(last.qty_type) + '</strong> em ' + monthShort(last.month);
      if (entries.length > 1) html += ' · menor: ' + money(min.price) + ' (' + monthShort(min.month) + ')';
      if (price != null && !isNaN(price) && price > 0 && last.price > 0) {
        var diff = (price - last.price) / last.price * 100;
        if (diff > 2) html += '<br><span class="up">🔺 ' + fmtNum(diff, 0) + '% mais caro que da última vez</span>';
        else if (diff < -2) html += '<br><span class="down">🔻 ' + fmtNum(-diff, 0) + '% mais barato que da última vez</span>';
        else html += '<br>≈ Mesmo preço da última vez';
      }
      box.innerHTML = html;
    }

    $$('[data-tab]', f).forEach(function (b) { b.onclick = function () { tab = b.getAttribute('data-tab'); syncTabs(); }; });
    $$('[data-status]', f).forEach(function (b) {
      b.onclick = function () { var s = b.getAttribute('data-status'); status = status === s ? 'pendente' : s; syncStatus(); };
    });
    $$('[data-cat]', f).forEach(function (b) { b.onclick = function () { catI.value = b.getAttribute('data-cat'); syncCats(); }; });
    $$('[data-step]', f).forEach(function (b) {
      b.onclick = function () {
        var input = tab === 'kg' ? kgI : unI;
        var step = parseFloat(b.getAttribute('data-step'));
        var cur = parseNum(input.value); if (cur == null || isNaN(cur)) cur = 0;
        var next = Math.max(0, Math.round((cur + step) * 1000) / 1000);
        input.value = next ? (tab === 'kg' ? fmtNum(next) : String(Math.round(next))) : '';
        update();
      };
    });
    [priceI, kgI, unI].forEach(function (i) { i.addEventListener('input', update); });
    nameI.addEventListener('input', function () {
      nameI.classList.remove('invalid'); $('[data-err=name]', f).classList.add('hidden'); update();
    });
    catI.addEventListener('input', syncCats);
    $('[data-cancel]', f).onclick = m.close;

    syncTabs(); syncStatus(); syncCats();
    getPrices().then(function (rows) {
      var seen = {}, opts = '';
      rows.concat(list.items).forEach(function (r) {
        var k = normKey(r.name); if (seen[k]) return; seen[k] = 1;
        opts += '<option value="' + esc(r.name) + '">';
      });
      var dl = $('#nameSuggest', f); if (dl) dl.innerHTML = opts;
      update();
    }).catch(function () { /* histórico é opcional */ });

    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var ok = true;
      $$('.err', f).forEach(function (x) { x.classList.add('hidden'); });
      $$('.invalid', f).forEach(function (x) { x.classList.remove('invalid'); });
      var name = nameI.value.trim();
      if (!name) { ok = false; nameI.classList.add('invalid'); $('[data-err=name]', f).classList.remove('hidden'); }
      var price = parseNum(priceI.value);
      if (isNaN(price)) { ok = false; priceI.classList.add('invalid'); $('[data-err=price]', f).classList.remove('hidden'); }
      var qty = currentQty();
      if (isNaN(qty)) { ok = false; (tab === 'kg' ? kgI : unI).classList.add('invalid'); $('[data-err=qty]', f).classList.remove('hidden'); }
      if (!ok) { var first = $('.invalid', f); if (first) first.focus(); return; }

      var hasQty = qty != null && qty > 0;
      var body = {
        name: name,
        price: price,
        category: catI.value.trim() || 'Diversos',
        qty_type: hasQty ? tab : null,
        qty: hasQty ? (tab === 'un' ? Math.round(qty) || 1 : qty) : null,
        details: $('[name=details]', f).value.trim(),
        status: status
      };
      if (isEdit) body.price_outdated = (it.price_outdated && price === it.price && status !== 'comprado') ? 1 : 0;
      var btn = $('[type=submit]', f); btn.disabled = true;
      api(isEdit ? 'PUT' : 'POST', isEdit ? '/api/items/' + it.id : '/api/lists/' + list.id + '/items', body).then(function () {
        m.close(); state.prices = null;
        toast(isEdit ? 'Item atualizado' : 'Item adicionado em ' + body.category);
        return renderList(list.id);
      }).catch(function (er) { btn.disabled = false; toast(er.message); });
    });

    if (isEdit) {
      $('[data-delete]', f).onclick = function () {
        var backup = {
          name: it.name,
          price: it.price,
          category: it.category || 'Diversos',
          qty_type: it.qty_type,
          qty: it.qty,
          details: it.details || '',
          status: it.status || 'pendente',
          price_outdated: it.price_outdated ? 1 : 0
        };
        var delBtn = $('[data-delete]', f);
        delBtn.disabled = true;
        api('DELETE', '/api/items/' + it.id).then(function () {
          m.close();
          state.prices = null;
          toast('"' + backup.name + '" removido', {
            actionLabel: 'Desfazer',
            duration: 6000,
            onAction: function () {
              api('POST', '/api/lists/' + list.id + '/items', backup).then(function () {
                state.prices = null;
                toast('Item restaurado');
                if (state.list && state.list.id === list.id) return renderList(list.id);
                router();
              }).catch(function (er) { toast(er.message); });
            }
          });
          return renderList(list.id);
        }).catch(function (er) { delBtn.disabled = false; toast(er.message); });
      };
    }
  }

  // ------------------------------------------------------------------ HISTÓRICO
  var chartData = null;
  function renderHistory() {
    state.list = null;
    return Promise.all([api('GET', '/api/history'), getPrices(true)]).then(function (res) {
      var hist = res[0], prices = res[1];
      var cm = currentMonth();
      var html = topbar({ title: 'Histórico' }) + '<main class="page"><div class="container">';

      if (!hist.length) {
        html += '<div class="empty"><span class="big">📈</span>Ainda não há histórico.<br>Crie uma <strong>lista do mês</strong> e marque os itens comprados para acompanhar seus gastos e preços aqui.</div>';
        app.innerHTML = html + '</div></main>';
        return;
      }

      // ---- gráfico total por mês
      var byMonth = {};
      hist.forEach(function (h) { byMonth[h.month] = (byMonth[h.month] || 0) + h.total; });
      chartData = Object.keys(byMonth).sort().slice(-12).map(function (mo) { return { month: mo, total: byMonth[mo], current: mo === cm }; });
      var past = chartData.filter(function (d) { return !d.current && d.total > 0; });
      var avg = past.length ? past.reduce(function (a, d) { return a + d.total; }, 0) / past.length : 0;
      var maxD = chartData.reduce(function (a, d) { return d.total > a.total ? d : a; }, chartData[0]);
      var lastPast = past[past.length - 1];

      html += '<section class="panel"><h2>Total gasto por mês</h2><p class="sub">Soma dos itens marcados como comprados em cada feira do mês.</p>' +
        '<div class="stats">' +
        '<div class="stat"><small>Média</small><strong>' + (avg ? money(avg) : '—') + '</strong></div>' +
        '<div class="stat"><small>Último mês</small><strong>' + (lastPast ? money(lastPast.total) : '—') + '</strong></div>' +
        '<div class="stat"><small>Maior</small><strong>' + money(maxD.total) + '</strong></div>' +
        '</div>' +
        '<div class="legend"><span><i style="background:var(--primary)"></i>Meses anteriores</span><span><i style="background:var(--primary);opacity:.4"></i>Mês atual (em andamento)</span></div>' +
        '<div class="chart-wrap"><canvas id="chart" role="img" aria-label="Gráfico do total gasto por mês"></canvas></div></section>';

      // ---- compras por mês
      html += '<section class="panel"><h2>Compras dos meses</h2><p class="sub">Toque para ver os itens e preços pagos.</p><ul class="month-list">' +
        hist.map(function (h) {
          return '<li><a href="#/historico/' + h.id + '"><span class="dot" style="--c:' + h.color + '"></span>' +
            '<div class="m"><strong>' + esc(monthLabel(h.month)) + (h.month === cm && !h.archived ? ' · atual' : '') + '</strong>' +
            '<small>' + esc(h.name) + ' · ' + h.bought_count + ' de ' + h.item_count + ' itens comprados</small></div>' +
            '<span class="v">' + money(h.total) + '</span><span class="chev">›</span></a></li>';
        }).join('') + '</ul></section>';

      // ---- preços por item
      var groups = {};
      prices.forEach(function (p) {
        var k = normKey(p.name);
        (groups[k] = groups[k] || { name: p.name, entries: [] }).entries.push(p);
      });
      var keys = Object.keys(groups).sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); });
      html += '<section class="panel"><h2>Preços por item</h2><p class="sub">Compare o preço atual com o que você já pagou e descubra se está caro ou barato.</p>';
      if (!keys.length) {
        html += '<p class="muted">Nenhum preço registrado ainda. Informe o preço dos itens e marque-os como comprados.</p>';
      } else {
        html += '<div class="search">' + ICON.search + '<input type="text" class="input" id="priceSearch" placeholder="Buscar item..." autocomplete="off"></div><div id="priceRows">';
        keys.forEach(function (k) {
          var g = groups[k], e = g.entries, last = e[e.length - 1];
          var prev = e.filter(function (x) { return x.month < last.month; });
          var trend = '';
          if (prev.length) {
            var avgPrev = prev.reduce(function (a, x) { return a + x.price; }, 0) / prev.length;
            var diff = avgPrev ? (last.price - avgPrev) / avgPrev * 100 : 0;
            if (diff > 2) trend = '<div class="trend up">🔺 Caro: ' + fmtNum(diff, 0) + '% acima da média (' + money(avgPrev) + ')</div>';
            else if (diff < -2) trend = '<div class="trend down">🔻 Barato: ' + fmtNum(-diff, 0) + '% abaixo da média (' + money(avgPrev) + ')</div>';
            else trend = '<div class="trend eq">≈ Na média (' + money(avgPrev) + ')</div>';
          } else trend = '<div class="trend eq">Primeiro registro</div>';
          var minP = Math.min.apply(null, e.map(function (x) { return x.price; }));
          var maxP = Math.max.apply(null, e.map(function (x) { return x.price; }));
          html += '<div class="price-row" data-key="' + esc(k) + '"><div class="top"><strong>' + esc(g.name) + '</strong>' +
            '<span class="v">' + money(last.price) + unitSuffix(last.qty_type) + '</span></div>' + trend +
            '<div class="price-chips">' + e.slice(-8).map(function (x) {
              var cls = e.length > 1 && minP !== maxP ? (x.price === minP ? 'min' : x.price === maxP ? 'max' : '') : '';
              return '<span class="' + cls + '"><b>' + monthShort(x.month) + '</b>' + money(x.price) + '</span>';
            }).join('') + '</div></div>';
        });
        html += '</div>';
      }
      html += '</section></div></main>';
      app.innerHTML = html;

      drawChart();
      var search = $('#priceSearch');
      if (search) search.addEventListener('input', function () {
        var v = normKey(search.value);
        $$('#priceRows .price-row').forEach(function (r) { r.classList.toggle('hidden', r.getAttribute('data-key').indexOf(v) < 0); });
      });
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
  function shortMoney(v) {
    if (v >= 1000) return 'R$ ' + fmtNum(v / 1000, 1) + ' mil';
    return 'R$ ' + fmtNum(Math.round(v), 0);
  }
  function drawChart() {
    var canvas = $('#chart');
    if (!canvas || !chartData) return;
    var wrap = canvas.parentNode;
    var dpr = window.devicePixelRatio || 1;
    var n = chartData.length, barW = 42, gap = 22;
    var w = Math.max(wrap.clientWidth, n * (barW + gap) + gap), h = 230;
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    var cs = getComputedStyle(document.documentElement);
    var cText = cs.getPropertyValue('--text-2').trim() || '#666';
    var cStrong = cs.getPropertyValue('--text').trim() || '#111';
    var cGrid = cs.getPropertyValue('--border').trim() || '#ddd';
    var cBar = cs.getPropertyValue('--primary').trim() || '#16a34a';
    var top = 26, bottom = 30, chartH = h - top - bottom;
    var max = Math.max.apply(null, chartData.map(function (d) { return d.total; }).concat([1]));
    ctx.strokeStyle = cGrid; ctx.lineWidth = 1;
    for (var g = 0; g <= 4; g++) {
      var gy = Math.round(top + chartH * g / 4) + 0.5;
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
    }
    var totalW = n * barW + (n - 1) * gap, x0 = (w - totalW) / 2;
    ctx.textAlign = 'center';
    chartData.forEach(function (d, i) {
      var x = x0 + i * (barW + gap);
      var bh = Math.max(d.total > 0 ? 3 : 0, chartH * d.total / max);
      var y = top + chartH - bh;
      ctx.globalAlpha = d.current ? 0.4 : 1;
      ctx.fillStyle = cBar;
      if (bh > 0) { roundRect(ctx, x, y, barW, bh, 8); ctx.fill(); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = cStrong; ctx.font = '600 11px -apple-system, Segoe UI, Roboto, sans-serif';
      ctx.fillText(shortMoney(d.total), x + barW / 2, y - 7);
      ctx.fillStyle = cText; ctx.font = '12px -apple-system, Segoe UI, Roboto, sans-serif';
      ctx.fillText(monthShort(d.month), x + barW / 2, h - 10);
    });
    wrap.scrollLeft = wrap.scrollWidth;
  }
  var resizeTimer;
  window.addEventListener('resize', function () { clearTimeout(resizeTimer); resizeTimer = setTimeout(drawChart, 150); });

  function renderHistoryDetail(id) {
    state.list = null;
    return api('GET', '/api/lists/' + id).then(function (list) {
      var t = totals(list.items);
      var html = topbar({
        title: list.month ? monthLabel(list.month) : list.name, back: '#/historico', color: list.color,
        right: '<div class="total-pill"><small>Total pago</small><strong>' + money(t.total) + '</strong></div>'
      }) + '<main class="page" style="--c:' + list.color + '"><div class="container">' +
        '<div class="summary"><span><strong>' + esc(list.name) + '</strong></span><span>' + t.bought + ' de ' + list.items.length + ' comprados</span></div>';
      if (!list.archived) {
        html += '<div class="banner"><span class="ico">🛒</span><div><p>Esta é a lista do mês atual, ainda em andamento.</p>' +
          '<a class="btn btn-primary" style="margin-top:8px;min-height:40px" href="#/lista/' + list.id + '">Abrir lista</a></div></div>';
      }
      if (!list.items.length) html += '<div class="empty">Nenhum item nesta lista.</div>';
      groupItems(list.items).forEach(function (g) {
        html += '<section class="cat"><div class="cat-head"><h2>' + esc(g.name) + '</h2></div><ul class="items">' +
          g.items.map(function (i) { return itemRow(i, true); }).join('') + '</ul></section>';
      });
      if (list.archived) html += '<button type="button" class="btn-link-danger" id="delHist" style="margin-top:20px">Excluir este mês do histórico</button>';
      app.innerHTML = html + '</div></main>';
      var del = $('#delHist');
      if (del) del.onclick = function () { openListModalDelete(list); };
    });
  }
  function openListModalDelete(list) {
    confirmDialog({ title: 'Excluir do histórico?', message: 'A compra de ' + monthLabel(list.month) + ' será apagada do histórico.', ok: 'Excluir', danger: true })
      .then(function (ok) {
        if (!ok) return;
        api('DELETE', '/api/lists/' + list.id).then(function () { toast('Mês removido do histórico'); location.hash = '#/historico'; })
          .catch(function (e) { toast(e.message); });
      });
  }

  // ------------------------------------------------------------------ início / virada do mês
  function checkMonth() {
    return api('POST', '/api/rollover', { month: currentMonth() }).then(function (r) {
      if (r && r.rolled) toast('Novo mês! Sua lista do mês foi renovada 🎉');
      return r;
    }).catch(function () { return null; });
  }
  window.addEventListener('hashchange', router);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    checkMonth().then(function (r) { if (r && r.rolled) { lastRoute = null; router(); } });
  });
  tryRestoreBackup().then(checkMonth).then(router);
})();
