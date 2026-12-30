/* feirou! — aplicação front-end responsiva (JavaScript puro) */
(function () {
  'use strict';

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
  function monthSlash(m) {
    if (!m) return '';
    var p = m.split('-');
    var mn = new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('pt-BR', { month: 'long' });
    return mn.charAt(0).toUpperCase() + mn.slice(1) + '/' + p[0];
  }
  function monthShort(m) {
    if (!m) return '';
    var p = m.split('-');
    var name = new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
    return name + '/' + p[0].slice(2);
  }
  function formatCreatedDate(dt) {
    if (!dt) return '';
    var d = new Date(dt.replace(' ', 'T'));
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  }
  function greetingText() {
    var h = new Date().getHours();
    var base = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    var name = (localStorage.getItem('feirou_user_name') || '').trim();
    return name ? base + ', ' + name + '!' : base + '!';
  }
  function subtotal(i) { return (i.price || 0) * (i.qty == null ? 1 : i.qty); }
  function qtyShort(i) {
    if (i.qty == null) return '';
    return i.qty_type === 'kg' ? fmtNum(i.qty) + ' kg' : fmtNum(i.qty, 0) + ' un.';
  }
  function unitSuffix(t) { return t === 'kg' ? '/kg' : t === 'un' ? '/un' : ''; }

  // Tema (padrão claro fiel aos mockups; opção escuro no Perfil)
  function applySavedTheme() {
    var th = localStorage.getItem('feirou_theme') || 'light';
    if (th === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    else document.documentElement.removeAttribute('data-theme');
  }
  applySavedTheme();

  var COLORS = ['#0E6B45', '#F5BA2E', '#F26B38', '#EA4C64', '#6E44E2', '#3B82F6', '#0D9488', '#475569'];
  var CATEGORY_META = {
    'Hortifruti': '🥬',
    'Carnes e Peixes': '🥩',
    'Laticínios e Frios': '🧀',
    'Padaria': '🥖',
    'Mercearia': '🧺',
    'Bebidas': '🥤',
    'Congelados': '🧊',
    'Limpeza': '🧴',
    'Higiene': '🧼',
    'Pet': '🐾',
    'Bebê': '👶',
    'Diversos': '📦'
  };
  var CATEGORIES = Object.keys(CATEGORY_META);
  function catEmoji(c) { return CATEGORY_META[c] || '🏷️'; }

  var STATUS = {
    comprado: { label: 'Comprado', emoji: '✅' },
    nao_tinha: { label: 'Não tinha', emoji: '🚫' },
    depois: { label: 'Depois', emoji: '⏰' }
  };

  // ------------------------------------------------------------------ Ícones & Ilustrações SVG
  var ICON = {
    bagLogo: '<svg class="bag-mark" viewBox="0 0 36 36" fill="none" aria-hidden="true"><path d="M12.5 13V10.5a5.5 5.5 0 0 1 11 0V13" stroke="#F5BA2E" stroke-width="2.8" stroke-linecap="round"/><path d="M7.5 13h21l2 16.5a2.5 2.5 0 0 1-2.48 2.8H7.98A2.5 2.5 0 0 1 5.5 29.5L7.5 13Z" stroke="#F5BA2E" stroke-width="2.8" stroke-linejoin="round"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8"/><path d="M13.73 20a2 2 0 0 1-3.46 0"/></svg>',
    arrowRight: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>',
    dots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    filter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M4 7h16M7 12h10M10 17h4"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M16 2v4M8 2v4M3 9h18"/><circle cx="8" cy="13.5" r="1" fill="currentColor"/><circle cx="12" cy="13.5" r="1" fill="currentColor"/><circle cx="16" cy="13.5" r="1" fill="currentColor"/><circle cx="8" cy="17" r="1" fill="currentColor"/><circle cx="12" cy="17" r="1" fill="currentColor"/></svg>',
    chevRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
    chevDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
    receipt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12a1 1 0 0 1 1 1v17l-2.5-1.8L14 21l-2-1.8L10 21l-2.5-1.8L5 21V4a1 1 0 0 1 1-1Z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
    purse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 7V6a3 3 0 0 1 6 0v1"/><rect x="4" y="7" width="16" height="13" rx="4"/><circle cx="12" cy="13.5" r="2"/></svg>',
    checkBox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><path d="M8.5 12.3l2.4 2.4 4.8-5"/></svg>',
    bars: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="12" width="4" height="9" rx="1.2"/><rect x="10" y="5" width="4" height="16" rx="1.2"/><rect x="17" y="9" width="4" height="12" rx="1.2"/><path d="M2 21h20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    monthRepeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M16 2v4M8 2v4M3 9h18"/><path d="M12 12.5l1.1 2.2 2.4.35-1.75 1.7.41 2.4L12 18l-2.16 1.15.41-2.4-1.75-1.7 2.4-.35L12 12.5Z" fill="currentColor"/></svg>'
  };

  var NAV_ICONS = {
    home: {
      off: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 10.5L12 3.5l8.5 7"/><path d="M5.5 9.2V20a1 1 0 0 0 1 1h3.8v-5.5h3.4V21h3.8a1 1 0 0 0 1-1V9.2"/></svg>',
      on: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11.3 2.8a1.1 1.1 0 0 1 1.4 0l8 6.6a1 1 0 0 1 .36.77V19.8A1.7 1.7 0 0 1 19.36 21.5H14.5v-5.8a.8.8 0 0 0-.8-.8h-3.4a.8.8 0 0 0-.8.8v5.8H4.64a1.7 1.7 0 0 1-1.7-1.7V10.17a1 1 0 0 1 .36-.77l8-6.6Z"/></svg>'
    },
    listas: {
      off: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="3.5" width="15" height="17" rx="3.5"/><path d="M8.5 9h7M8.5 13h7M8.5 17h4.5"/></svg>',
      on: '<svg viewBox="0 0 24 24" fill="none"><rect x="4" y="3" width="16" height="18" rx="4" fill="currentColor"/><path d="M8.5 9h7M8.5 13h7M8.5 17h4.5" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/></svg>'
    },
    historico: {
      off: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
      on: '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9.2" fill="currentColor"/><path d="M12 7.5V12l3.2 2.1" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    },
    perfil: {
      off: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.8"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>',
      on: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="8" r="4.2"/><path d="M4.5 19.6C4.5 15.9 7.8 13.5 12 13.5s7.5 2.4 7.5 6.1a1.4 1.4 0 0 1-1.4 1.4H5.9a1.4 1.4 0 0 1-1.4-1.4Z"/></svg>'
    }
  };

  var ILLUS = {
    basket: '<svg viewBox="0 0 220 185" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M22 72l14 7M19 88l15 2" stroke="#F5BA2E" stroke-width="6" stroke-linecap="round"/>' +
      '<!-- Alface -->' +
      '<path d="M68 88c-12-22-4-49 14-54 8-2 15 3 19 9 6-8 17-10 24-3 9 8 8 27-2 48H68Z" fill="#52A447"/>' +
      '<path d="M84 88c-5-18 2-38 14-41 8-2 15 5 17 14 4-5 11-5 15 1 5 7 2 18-5 26H84Z" fill="#6BBF59"/>' +
      '<path d="M90 50v36M90 64l-8-7M90 71l9-8" stroke="#3B7D32" stroke-width="2.5" stroke-linecap="round"/>' +
      '<!-- Garrafa azul -->' +
      '<g transform="rotate(14 150 65)">' +
      '<rect x="137" y="25" width="16" height="9" rx="3" fill="#0E6B45"/>' +
      '<path d="M139 34h12l7 14v46h-26V48l7-14Z" fill="#BEE5FA" stroke="#53A8D8" stroke-width="2.5"/>' +
      '<rect x="134" y="54" width="22" height="26" fill="#64B5E6" opacity=".85"/>' +
      '<path d="M138 42v38" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".7"/>' +
      '</g>' +
      '<!-- Tomates -->' +
      '<circle cx="88" cy="83" r="20" fill="#F2483B"/>' +
      '<circle cx="82" cy="76" r="5" fill="#FF8A7A" opacity=".6"/>' +
      '<path d="M85 63c2 3 5 3 7 0M88 61v6" stroke="#1E6B38" stroke-width="2.6" stroke-linecap="round"/>' +
      '<circle cx="119" cy="82" r="21" fill="#E6392E"/>' +
      '<circle cx="113" cy="75" r="5.5" fill="#FF8A7A" opacity=".55"/>' +
      '<path d="M114 62c3 3 7 3 10 0M119 59v7" stroke="#1E6B38" stroke-width="2.8" stroke-linecap="round"/>' +
      '<!-- Alça e Cesta -->' +
      '<path d="M44 84h14l14 72h86l14-66H56" fill="#3D9E68"/>' +
      '<rect x="50" y="83" width="128" height="12" rx="6" fill="#0E6B45"/>' +
      '<path d="M42 80h15l10 6" stroke="#0E6B45" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M60 95h108l-13 62a8 8 0 0 1-7.8 6.3H80.8A8 8 0 0 1 73 157L60 95Z" fill="#2E8B57" stroke="#0E5A38" stroke-width="3"/>' +
      '<!-- Grade da cesta -->' +
      '<rect x="75" y="106" width="19" height="18" rx="3" fill="#63B884"/>' +
      '<rect x="104" y="106" width="20" height="18" rx="3" fill="#63B884"/>' +
      '<rect x="134" y="106" width="19" height="18" rx="3" fill="#63B884"/>' +
      '<rect x="79" y="132" width="17" height="17" rx="3" fill="#63B884"/>' +
      '<rect x="105" y="132" width="18" height="17" rx="3" fill="#63B884"/>' +
      '<rect x="132" y="132" width="17" height="17" rx="3" fill="#63B884"/>' +
      '<circle cx="84" cy="166" r="6" fill="#0E5A38"/>' +
      '</svg>',

    paperBag: '<svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<!-- Verduras -->' +
      '<path d="M32 52c-7-14-2-30 9-33 6-2 11 2 14 7 4-6 12-7 17-2 6 6 5 18-1 28H32Z" fill="#4BA344"/>' +
      '<circle cx="57" cy="46" r="13" fill="#EA3D32"/>' +
      '<path d="M55 33c2 2 4 2 5 0" stroke="#1E6B38" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M68 35c7-3 16 2 17 11l1 10H65l3-21Z" fill="#F27935"/>' +
      '<path d="M75 31v5" stroke="#2D7D3E" stroke-width="2.5" stroke-linecap="round"/>' +
      '<!-- Sacola Kraft -->' +
      '<path d="M28 48h64l4 54a5 5 0 0 1-5 5H29a5 5 0 0 1-5-5l4-54Z" fill="#D5A26F"/>' +
      '<path d="M80 48h12l4 54a5 5 0 0 1-5 5h-9l-2-59Z" fill="#BD8A58"/>' +
      '<path d="M28 48l4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4" stroke="#B78350" stroke-width="1.6" stroke-linejoin="round"/>' +
      '</svg>',

    goldenBag: '<svg viewBox="0 0 160 135" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M18 36l11 8M15 52l12 2M142 36l-11 8M145 52l-12 2" stroke="#F5BA2E" stroke-width="5" stroke-linecap="round"/>' +
      '<!-- Sacola verde atrás -->' +
      '<path d="M72 34c0-11 8-19 18-19s18 8 18 19" stroke="#106D46" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M88 36h24l9 72a7 7 0 0 1-7 8H88V36Z" fill="#13794E"/>' +
      '<!-- Alça e Sacola dourada -->' +
      '<path d="M58 36c0-12 8.5-21 19-21s19 9 19 21" stroke="#6B7A2C" stroke-width="5.2" stroke-linecap="round"/>' +
      '<path d="M43 35h68a6 6 0 0 1 6 5.5l6 69a8 8 0 0 1-8 8.5H45a8 8 0 0 1-8-8.5l6-69A6 6 0 0 1 43 35Z" fill="#F8BD36"/>' +
      '<path d="M43 35h9l-6 83h-1a8 8 0 0 1-8-8.5l6-69v-5.5Z" fill="#EDA91C"/>' +
      '<!-- Coração -->' +
      '<path d="M79 88s-16-10.2-16-21a9.2 9.2 0 0 1 16-6.2A9.2 9.2 0 0 1 95 67c0 10.8-16 21-16 21Z" fill="#F39209"/>' +
      '</svg>',

    lightbulb: '<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<circle cx="28" cy="24" r="19" fill="#FDE8A3" opacity=".55"/>' +
      '<path d="M28 5v4M11 14l3 2M45 14l-3 2M8 26h4M44 26h4" stroke="#F5BA2E" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M28 11c-7.2 0-13 5.6-13 12.6 0 4.6 2.5 8.5 6.1 10.8.8.5 1.4 1.4 1.5 2.4l.2 2.2h10.4l.2-2.2c.1-1 .7-1.9 1.5-2.4 3.6-2.3 6.1-6.2 6.1-10.8C41 16.6 35.2 11 28 11Z" fill="#F8C236"/>' +
      '<path d="M25 39V28l-3-3M31 39V28l3-3" stroke="#D98B0A" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<rect x="22.5" y="39" width="11" height="3.5" rx="1.7" fill="#7D8983"/>' +
      '<rect x="23.5" y="43.2" width="9" height="3.2" rx="1.6" fill="#5D6963"/>' +
      '<path d="M25.5 47.5h5a2.5 2.5 0 0 1-5 0Z" fill="#47524D"/>' +
      '</svg>',

    produceBanner: '<svg viewBox="0 0 680 150" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<defs>' +
      '<linearGradient id="bgG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#DDE9D5"/><stop offset="55%" stop-color="#B9D5A7"/><stop offset="100%" stop-color="#589A48"/></linearGradient>' +
      '<linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#C89B6E"/><stop offset="100%" stop-color="#9A6E44"/></linearGradient>' +
      '</defs>' +
      '<rect width="680" height="150" fill="url(#bgG)"/>' +
      '<circle cx="95" cy="35" r="55" fill="#FFF9E6" opacity=".55"/>' +
      '<!-- Alface farta à direita -->' +
      '<g fill="#4E9E36">' +
      '<circle cx="430" cy="62" r="46"/><circle cx="485" cy="48" r="52"/><circle cx="548" cy="56" r="54"/><circle cx="605" cy="70" r="52"/><circle cx="385" cy="84" r="38"/>' +
      '</g>' +
      '<g fill="#6EC04B">' +
      '<circle cx="450" cy="74" r="38"/><circle cx="508" cy="66" r="42"/><circle cx="566" cy="78" r="40"/><circle cx="412" cy="95" r="30"/>' +
      '</g>' +
      '<path d="M446 56c10 18 12 36 8 54M508 46c6 22 6 42 0 60M564 56c-8 20-12 38-12 54" stroke="#9BE070" stroke-width="3" stroke-linecap="round" opacity=".65"/>' +
      '<!-- Tábua -->' +
      '<ellipse cx="340" cy="142" rx="310" ry="26" fill="url(#wood)"/>' +
      '<!-- Tomates frescos -->' +
      '<circle cx="255" cy="78" r="30" fill="#D93226"/>' +
      '<circle cx="332" cy="76" r="31" fill="#E33B2E"/>' +
      '<circle cx="188" cy="100" r="33" fill="#EA3E2F"/>' +
      '<circle cx="176" cy="88" r="9" fill="#FF9482" opacity=".55"/>' +
      '<path d="M182 68c4 5 9 5 13 0M188 63v10" stroke="#1E6B30" stroke-width="3.2" stroke-linecap="round"/>' +
      '<circle cx="276" cy="104" r="34" fill="#F04333"/>' +
      '<circle cx="264" cy="92" r="9" fill="#FF9987" opacity=".55"/>' +
      '<path d="M269 71c5 5 10 5 15 0M276 66v10" stroke="#1E6B30" stroke-width="3.4" stroke-linecap="round"/>' +
      '<!-- Cenouras -->' +
      '<path d="M372 132l128-36c9-2.5 17 5 14 14-2 6-7 10-13 12l-124 22c-7 1-11-9-5-12Z" fill="#EF7622"/>' +
      '<path d="M430 138l132-38c9-2.5 17 5 14 14-2 6-7 10-13 12l-128 24c-7 1-11-9-5-12Z" fill="#F7882F"/>' +
      '<path d="M505 97l26-14M507 102l30-8M565 102l26-14M567 107l28-7" stroke="#3F8E32" stroke-width="4" stroke-linecap="round"/>' +
      '</svg>'
  };

  // Inicializa ícones da barra inferior e lateral
  function syncNavIcons(activeNav) {
    $$('[data-nav]').forEach(function (a) {
      var key = a.getAttribute('data-nav');
      var on = key === activeNav;
      a.classList.toggle('active', on);
      var slot = a.querySelector('[data-ico]');
      if (slot && NAV_ICONS[key]) slot.innerHTML = on ? NAV_ICONS[key].on : NAV_ICONS[key].off;
    });
  }

  var state = {
    list: null,
    prices: null,
    listFilter: 'all',
    listSearch: '',
    listSort: 'recent',
    itemSort: 'default',
    catFilter: null
  };

  // ------------------------------------------------------------------ API + Backup efêmero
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
        catch (e) { /* ignore */ }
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

  // ------------------------------------------------------------------ UI genérica (Toast & Modals)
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
    bd.innerHTML = '<div class="sheet ' + (opts.cls || '') + '" role="dialog" aria-modal="true">' + inner + '</div>';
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
        '<div class="sheet-actions" style="margin-top:18px">' +
        '<button type="button" class="btn btn-outline" data-no>Cancelar</button>' +
        '<button type="button" class="btn ' + (o.danger ? 'btn-danger' : 'btn-primary') + '" data-yes>' + esc(o.ok || 'Confirmar') + '</button></div>',
        { cls: 'sheet-sm', onClose: function () { resolve(result); } }
      );
      $('[data-no]', m.el).onclick = m.close;
      $('[data-yes]', m.el).onclick = function () { result = true; m.close(); };
    });
  }

  function loading() {
    app.innerHTML = '<div class="page"><div class="loading"><div class="spinner"></div></div></div>';
  }

  $('#sideNewList').addEventListener('click', function () { openListModal(null); });

  // ------------------------------------------------------------------ Roteador
  var lastRoute = null;
  function router() {
    var hash = location.hash.replace(/^#/, '') || '/';
    var parts = hash.split('/').filter(Boolean);
    var isDetail = (parts[0] === 'lista' && parts[1]) || (parts[0] === 'historico' && parts[1]);
    document.body.classList.toggle('hide-bnav', !!isDetail);

    var nav = 'home';
    if (parts[0] === 'listas' || parts[0] === 'lista') nav = 'listas';
    else if (parts[0] === 'historico') nav = 'historico';
    else if (parts[0] === 'perfil') nav = 'perfil';
    syncNavIcons(nav);

    var changed = hash !== lastRoute;
    lastRoute = hash;
    if (changed) {
      state.catFilter = null;
      loading();
      window.scrollTo(0, 0);
    }

    var p;
    if (!parts.length) p = renderHome();
    else if (parts[0] === 'listas') p = renderListsPage();
    else if (parts[0] === 'lista' && parts[1]) p = renderListDetail(+parts[1]);
    else if (parts[0] === 'historico' && parts[1]) p = renderHistoryDetail(+parts[1]);
    else if (parts[0] === 'historico') p = renderHistory();
    else if (parts[0] === 'perfil') p = renderProfile();
    else { location.hash = '#/'; return; }

    p.catch(function (e) {
      document.body.classList.remove('hide-bnav');
      app.innerHTML = '<main class="page"><div class="container"><div class="empty"><span class="big">😕</span>' +
        esc(e.message) + '<br><br><a class="btn btn-primary" href="#/">Voltar ao início</a></div></div></main>';
    });
  }

  // ------------------------------------------------------------------ Card de Lista reutilizável (Tela 2 & Início)
  function isListCompleted(l) {
    return l.item_count > 0 && l.bought_count === l.item_count;
  }
  function renderListCard(l) {
    var done = isListCompleted(l);
    var subDate = l.is_monthly && l.month
      ? monthSlash(l.month)
      : (formatCreatedDate(l.created_at) ? 'Criada em ' + formatCreatedDate(l.created_at) : 'Lista avulsa');
    var displayVal = l.total > 0 ? l.total : l.estimated;
    var statusHtml = done
      ? '<span class="status-pill done">✓ Concluída</span>'
      : '<span class="status-pill">Em andamento</span>';
    if (l.is_monthly) {
      statusHtml += ' <span class="status-pill" style="background:rgba(245,186,46,.2);border-color:rgba(245,186,46,.45);color:var(--text)">⭐ Lista do mês</span>';
    }
    return '<a class="feirou-list-card' + (l.is_monthly ? ' is-monthly' : '') + '" href="#/lista/' + l.id + '" style="--c:' + esc(l.color) + '">' +
      '<div class="card-thumb">' +
      '<span class="card-color-dot"></span>' +
      (l.is_monthly ? ILLUS.basket : ILLUS.paperBag) +
      '</div>' +
      '<div class="card-main">' +
      '<h3>' + esc(l.name) + '</h3>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px">' + statusHtml + '</div>' +
      '<div class="card-sub">' + ICON.calendar + '<span>' + esc(subDate) + ' • ' + l.item_count + (l.item_count === 1 ? ' item' : ' itens') + '</span></div>' +
      '<strong class="card-price">' + money(displayVal) + '</strong>' +
      '</div>' +
      '<span class="card-chev">' + ICON.chevRight + '</span>' +
      '</a>';
  }

  // ------------------------------------------------------------------ TELA 1: INÍCIO (#/)
  function renderHome() {
    state.list = null;
    return api('GET', '/api/lists').then(function (lists) {
      var monthly = lists.filter(function (l) { return l.is_monthly; })[0];
      var hasReminder = !!(monthly && monthly.reminder);
      var ctaLabel = lists.length ? 'Nova Lista' : 'Criar minha primeira lista';

      var quickHtml = '';
      if (lists.length) {
        var featured = lists.slice(0, 2);
        quickHtml = '<section class="home-quick">' +
          '<div class="section-head"><h2>Suas listas recentes</h2><a href="#/listas">Ver todas (' + lists.length + ') ›</a></div>' +
          '<div class="list-cards">' + featured.map(renderListCard).join('') + '</div>' +
          '</section>';
      }

      app.innerHTML =
        '<main class="page"><div class="container">' +
        '<header class="home-header">' +
        '<a href="#/" class="brand-logo">' + ICON.bagLogo + '<span>feirou!</span></a>' +
        '<button type="button" class="bell-btn" id="btnBell" aria-label="Notificações e lembretes">' +
        ICON.bell + (hasReminder ? '<span class="bell-dot"></span>' : '') +
        '</button>' +
        '</header>' +

        '<div class="home-grid">' +
        '<div>' +
        '<section class="home-greeting">' +
        '<h1>' + esc(greetingText()) + ' 👋</h1>' +
        '<p>Bem-vindo ao Feirou! Sua feira começa por aqui</p>' +
        '</section>' +
        '<div class="home-cta-wrap">' +
        '<button type="button" class="btn btn-primary btn-pill" id="btnHomeNew">' +
        '<span>' + ctaLabel + '</span>' + ICON.arrowRight +
        '</button>' +
        '</div>' +
        '</div>' +

        '<section class="home-stage">' +
        '<div class="basket-hero-illus">' + ILLUS.basket + '</div>' +
        '<div class="tip-card">' + ILLUS.lightbulb +
        '<p>Organize suas compras e acompanhe seus gastos de forma simples e prática.</p>' +
        '</div>' +
        '</section>' +
        '</div>' +

        quickHtml +
        '</div></main>';

      $('#btnHomeNew').onclick = function () { openListModal(null); };
      $('#btnBell').onclick = function () { openNotificationsModal(monthly); };
    });
  }

  function openNotificationsModal(monthly) {
    var msg = monthly && monthly.reminder
      ? 'Sua lista do mês <strong>"' + esc(monthly.name) + '"</strong> foi renovada para ' + esc(monthLabel(monthly.month)) + '. Lembre-se de atualizar os preços durante a compra!'
      : monthly
        ? 'Sua lista do mês <strong>"' + esc(monthly.name) + '"</strong> está ativa para ' + esc(monthLabel(monthly.month)) + '. No próximo mês ela será renovada automaticamente com lembrete de preços.'
        : 'Crie uma lista marcada como <strong>Lista do mês</strong> para receber o lembrete automático de atualizar preços a cada virada de mês.';
    var m = openModal(
      '<h2>🔔 Lembretes</h2>' +
      '<p class="muted" style="margin-top:6px">' + msg + '</p>' +
      '<div class="sheet-actions" style="margin-top:18px">' +
      '<button type="button" class="btn btn-outline" data-close>Fechar</button>' +
      (monthly
        ? '<a href="#/lista/' + monthly.id + '" class="btn btn-primary" data-go>Abrir lista</a>'
        : '<button type="button" class="btn btn-primary" data-create>Criar lista</button>') +
      '</div>',
      { cls: 'sheet-sm' }
    );
    $('[data-close]', m.el).onclick = m.close;
    var go = $('[data-go]', m.el);
    if (go) go.onclick = m.close;
    var cr = $('[data-create]', m.el);
    if (cr) cr.onclick = function () { m.close(); openListModal(null); };
  }

  // ------------------------------------------------------------------ TELA 2: MINHAS LISTAS (#/listas)
  function renderListsPage() {
    state.list = null;
    return api('GET', '/api/lists').then(function (lists) {
      function draw() {
        var q = normKey(state.listSearch);
        var filtered = lists.filter(function (l) {
          if (q && normKey(l.name).indexOf(q) < 0) return false;
          if (state.listFilter === 'ongoing') return !isListCompleted(l);
          if (state.listFilter === 'done') return isListCompleted(l);
          return true;
        });
        if (state.listSort === 'alpha') {
          filtered.sort(function (a, b) { return a.name.localeCompare(b.name, 'pt-BR'); });
        } else if (state.listSort === 'value') {
          filtered.sort(function (a, b) { return (b.total || b.estimated) - (a.total || a.estimated); });
        }

        var box = $('#listsContainer');
        if (!box) return;
        if (!lists.length) {
          box.innerHTML = '<div class="empty"><span class="big">🧺</span>Você ainda não criou nenhuma lista.<br><br>' +
            '<button type="button" class="btn btn-primary btn-pill" id="btnEmptyNew">+ Nova Lista</button></div>';
          var eb = $('#btnEmptyNew');
          if (eb) eb.onclick = function () { openListModal(null); };
        } else if (!filtered.length) {
          box.innerHTML = '<div class="empty"><span class="big">🔍</span>Nenhuma lista encontrada para esse filtro.</div>';
        } else {
          box.innerHTML = '<div class="list-cards">' + filtered.map(renderListCard).join('') + '</div>';
        }
      }

      var sortTitle = state.listSort === 'alpha' ? 'Ordem A–Z' : state.listSort === 'value' ? 'Maior valor' : 'Mais recentes';
      app.innerHTML =
        '<main class="page"><div class="container">' +
        '<div class="page-head"><h1>Minhas listas</h1></div>' +
        '<div class="search-row">' +
        '<div class="search-box">' + ICON.search +
        '<input type="text" class="search-input" id="listSearchInput" placeholder="Buscar lista..." autocomplete="off" value="' + esc(state.listSearch) + '">' +
        '</div>' +
        '<button type="button" class="filter-icon-btn" id="btnSortLists" title="Ordenar (' + sortTitle + ')" aria-label="Ordenar listas">' + ICON.filter + '</button>' +
        '</div>' +
        '<div class="pill-tabs" role="tablist">' +
        '<button type="button" class="pill-tab' + (state.listFilter === 'all' ? ' active' : '') + '" data-lf="all">Todas</button>' +
        '<button type="button" class="pill-tab' + (state.listFilter === 'ongoing' ? ' active' : '') + '" data-lf="ongoing">Em andamento</button>' +
        '<button type="button" class="pill-tab' + (state.listFilter === 'done' ? ' active' : '') + '" data-lf="done">Concluídas</button>' +
        '</div>' +
        '<div id="listsContainer"></div>' +
        '</div></main>' +
        '<button type="button" class="fab" id="fabNewList" aria-label="Nova lista">' + ICON.plus + '</button>';

      draw();

      $('#fabNewList').onclick = function () { openListModal(null); };
      $('#listSearchInput').addEventListener('input', function (e) {
        state.listSearch = e.target.value;
        draw();
      });
      $$('[data-lf]').forEach(function (b) {
        b.onclick = function () {
          state.listFilter = b.getAttribute('data-lf');
          $$('[data-lf]').forEach(function (x) { x.classList.toggle('active', x === b); });
          draw();
        };
      });
      $('#btnSortLists').onclick = function () {
        var order = ['recent', 'alpha', 'value'];
        state.listSort = order[(order.indexOf(state.listSort) + 1) % order.length];
        var names = { recent: 'Ordenado por recentes', alpha: 'Ordenado de A a Z', value: 'Ordenado por maior valor' };
        toast(names[state.listSort]);
        draw();
      };
    });
  }

  // ------------------------------------------------------------------ TELA 4: NOVA / EDITAR LISTA (Modal)
  function openListModal(list) {
    var isEdit = !!list;
    var color = list ? list.color : COLORS[0];
    var isCustom = COLORS.indexOf(color) < 0;

    var m = openModal(
      '<header class="sheet-top">' +
      '<button type="button" class="icon-btn" data-cancel aria-label="Voltar">' + ICON.back + '</button>' +
      '<h2>' + (isEdit ? 'Editar lista' : 'Nova lista') + '</h2>' +
      '<span></span>' +
      '</header>' +
      '<form novalidate style="display:flex;flex-direction:column;flex:1">' +
      '<div class="sheet-body">' +
      '<div class="sheet-illus">' + ILLUS.goldenBag +
      '<p>' + (isEdit ? 'Personalize o nome e a cor da sua lista' : 'Escolha um nome e personalize sua lista') + '</p></div>' +

      '<label class="field"><span>Nome da lista *</span>' +
      '<input type="text" class="input" name="listName" maxlength="60" placeholder="Feira do mês" autocomplete="off" value="' + esc(list ? list.name : '') + '">' +
      '<small class="err hidden" data-err>Dê um nome para a lista.</small></label>' +

      '<div class="field"><span class="label">Cor da lista</span><div class="swatches">' +
      COLORS.map(function (c) {
        return '<button type="button" class="swatch' + (c.toLowerCase() === color.toLowerCase() ? ' on' : '') + '" style="--sw:' + c + '" data-color="' + c + '" aria-label="Cor ' + c + '"></button>';
      }).join('') +
      '<label class="swatch swatch-custom' + (isCustom ? ' on' : '') + '" style="--sw:' + esc(color) + '" aria-label="Outra cor"><input type="color" value="' + esc(color) + '"></label>' +
      '</div></div>' +

      (list && list.archived ? '' :
        '<label class="switch-card">' +
        '<span class="switch-card-ico">' + ICON.monthRepeat + '</span>' +
        '<div class="switch-card-text"><strong>Lista do mês</strong>' +
        '<small>Sua feira mensal única. No próximo mês ela aparece com os mesmos itens para atualizar os preços.</small></div>' +
        '<input type="checkbox" class="switch" name="monthly"' + (list && list.is_monthly ? ' checked' : '') + '>' +
        '</label>') +

      (isEdit ? '<button type="button" class="btn-link-danger" data-delete style="margin-top:16px">Excluir esta lista</button>' : '') +
      '</div>' +

      '<div class="sheet-footer"><div class="sheet-actions">' +
      '<button type="button" class="btn btn-outline" data-cancel2>Cancelar</button>' +
      '<button type="submit" class="btn btn-primary">' + (isEdit ? 'Salvar' : 'Criar lista') + '</button>' +
      '</div></div>' +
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
      var lbl = custom.parentNode;
      lbl.style.setProperty('--sw', custom.value);
      pick(custom.value, lbl);
    });
    $('[data-cancel]', m.el).onclick = m.close;
    $('[data-cancel2]', m.el).onclick = m.close;

    function save(replace) {
      var name = nameInput.value.trim();
      if (!name) {
        nameInput.classList.add('invalid');
        $('[data-err]', f).classList.remove('hidden');
        nameInput.focus();
        return;
      }
      var monthlyEl = $('[name=monthly]', f);
      var body = { name: name, color: color, month: currentMonth(), replace: !!replace };
      if (monthlyEl) body.is_monthly = monthlyEl.checked;
      var btn = $('[type=submit]', f);
      btn.disabled = true;
      api(isEdit ? 'PUT' : 'POST', isEdit ? '/api/lists/' + list.id : '/api/lists', body).then(function (saved) {
        m.close();
        toast(isEdit ? 'Lista atualizada' : 'Lista criada! Agora adicione os itens.');
        if (!isEdit) location.hash = '#/lista/' + saved.id;
        else router();
      }).catch(function (e) {
        btn.disabled = false;
        if (e.status === 409 && e.data && e.data.conflict) {
          confirmDialog({
            title: 'Já existe uma lista do mês',
            message: 'A lista "' + e.data.conflict.name + '" já é sua lista do mês atual. Deseja substituí-la por esta? A anterior continuará como lista comum.',
            ok: 'Substituir'
          }).then(function (ok) { if (ok) save(true); });
        } else {
          toast(e.message);
        }
      });
    }

    f.addEventListener('submit', function (e) { e.preventDefault(); save(false); });
    nameInput.addEventListener('input', function () {
      nameInput.classList.remove('invalid');
      $('[data-err]', f).classList.add('hidden');
    });

    if (isEdit) {
      $('[data-delete]', f).onclick = function () {
        confirmDialog({
          title: 'Excluir lista?',
          message: 'A lista "' + list.name + '" e todos os seus itens serão apagados permanentemente.',
          ok: 'Excluir',
          danger: true
        }).then(function (ok) {
          if (!ok) return;
          api('DELETE', '/api/lists/' + list.id).then(function () {
            m.close();
            toast('Lista excluída');
            location.hash = list.archived ? '#/historico' : '#/listas';
          }).catch(function (e) { toast(e.message); });
        });
      };
    }
  }

  // ------------------------------------------------------------------ Agrupamento e linha de item
  var RANK = { pendente: 0, depois: 1, nao_tinha: 2, comprado: 3 };
  function sortItemPair(a, b) {
    if (state.itemSort === 'alpha') return a.name.localeCompare(b.name, 'pt-BR');
    if (state.itemSort === 'price_desc') return subtotal(b) - subtotal(a);
    if (state.itemSort === 'price_asc') return subtotal(a) - subtotal(b);
    return (RANK[a.status] - RANK[b.status]) || a.name.localeCompare(b.name, 'pt-BR');
  }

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
        items: groups[c].slice().sort(sortItemPair)
      };
    });
  }

  function itemRow(i, readonly) {
    var chips = [];
    if (i.price != null && i.qty != null) chips.push('<span>' + money(i.price) + unitSuffix(i.qty_type) + '</span>');
    if (i.status === 'nao_tinha') chips.push('<span class="chip chip-danger">Não tinha</span>');
    if (i.status === 'depois') chips.push('<span class="chip chip-warn">Depois</span>');
    if (i.price_outdated && !readonly) chips.push('<span class="chip chip-warn">💲 atualizar preço</span>');

    var q = qtyShort(i);
    var hasPrice = i.price != null;
    var rightCols = '';
    if (q || hasPrice) {
      rightCols = '<div class="item-right"' + (readonly ? '' : ' data-act="edit"') + '>' +
        (q ? '<span class="item-qty-col">' + esc(q) + '</span>' : '') +
        (q && hasPrice ? '<span class="item-sep"></span>' : '') +
        (hasPrice ? '<span class="item-price">' + money(subtotal(i)) + '</span>' : '') +
        '</div>';
    }

    return '<li class="item is-' + i.status + '" data-id="' + i.id + '">' +
      (readonly
        ? '<span class="check"><i>' + ICON.check + '</i></span>'
        : '<button type="button" class="check" data-act="toggle" aria-label="' + (i.status === 'comprado' ? 'Desmarcar' : 'Marcar como comprado') + ': ' + esc(i.name) + '"><i>' + ICON.check + '</i></button>') +
      '<div class="item-body"' + (readonly ? '' : ' data-act="edit" role="button" tabindex="0"') + '>' +
      '<div class="item-name">' + esc(i.name) + '</div>' +
      (chips.length ? '<div class="item-meta">' + chips.join('') + '</div>' : '') +
      (i.details ? '<div class="item-details">' + esc(i.details) + '</div>' : '') +
      '</div>' +
      rightCols +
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

  // ------------------------------------------------------------------ TELA 3: DETALHE DA LISTA (#/lista/:id)
  function renderListDetail(id) {
    return api('GET', '/api/lists/' + id).then(function (list) {
      if (list.archived) { location.replace('#/historico/' + id); return; }
      state.list = list;
      var t = totals(list.items);
      var remaining = Math.max(0, t.estimated - t.total);
      var pct = list.items.length ? Math.round(t.bought / list.items.length * 100) : 0;
      var done = isListCompleted(list);
      var allGroups = groupItems(list.items);
      var visibleGroups = state.catFilter
        ? allGroups.filter(function (g) { return g.name === state.catFilter; })
        : allGroups;

      var html =
        '<header class="detail-topbar" style="--c:' + esc(list.color) + '">' +
        '<div class="detail-topbar-inner">' +
        '<a class="icon-btn" href="#/listas" aria-label="Voltar para listas">' + ICON.back + '</a>' +
        '<div class="topbar-right">' +
        '<button type="button" class="icon-btn" data-act="edit-list" aria-label="Opções da lista">' + ICON.dots + '</button>' +
        '<div class="total-pill" id="totalPill" style="background:' + esc(list.color || 'var(--primary)') + '">' +
        '<small>Total</small><strong>' + money(t.total) + '</strong></div>' +
        '</div></div></header>' +

        '<main class="page" style="--c:' + esc(list.color) + '"><div class="container" style="padding-top:8px">';

      if (list.is_monthly && list.reminder) {
        html += '<div class="banner"><span class="ico">📅</span><div>' +
          '<p><strong>Chegou ' + esc(monthLabel(list.month)) + '!</strong> Sua lista do mês foi renovada com os mesmos itens do mês anterior. ' +
          'Lembre-se de <strong>atualizar os preços</strong> durante a feira.</p>' +
          '<button type="button" data-act="dismiss">Ok, entendi</button></div></div>';
      }

      html += '<div class="produce-banner">' + ILLUS.produceBanner + '</div>' +
        '<div class="list-hero-head">' +
        '<h1>' + esc(list.name) + '</h1>' +
        '<div class="list-badges">' +
        (done ? '<span class="status-pill done">✓ Concluída</span>' : '<span class="status-pill">Em andamento</span>') +
        (list.is_monthly ? '<span class="status-pill" style="background:rgba(245,186,46,.2);border-color:rgba(245,186,46,.45);color:var(--text)">⭐ Lista do mês · ' + esc(monthSlash(list.month)) + '</span>' : '') +
        '</div></div>' +

        '<div class="kpi-grid">' +
        '<div class="kpi-card"><div class="kpi-ico est">' + ICON.receipt + '</div><strong>' + money(t.estimated) + '</strong><small>Estimado</small></div>' +
        '<div class="kpi-card"><div class="kpi-ico spent">' + ICON.purse + '</div><strong>' + money(t.total) + '</strong><small>Gasto</small></div>' +
        '<div class="kpi-card"><div class="kpi-ico rem">' + ICON.checkBox + '</div><strong>' + money(remaining) + '</strong><small>Restante</small></div>' +
        '</div>' +

        '<div class="progress-row"><div class="progress-track"><i style="width:' + pct + '%"></i></div><b>' + pct + '%</b></div>';

      if (!list.items.length) {
        html += '<div class="empty"><span class="big">🧺</span>Sua lista ainda está vazia.<br>Toque em <strong>+ Adicionar item</strong> para começar.</div>';
      } else {
        // Resumo de categorias clicável (como no mockup 3)
        html += '<div class="section-head"><h2>Categorias</h2>' +
          (state.catFilter ? '<button type="button" data-act="clear-cat">Mostrar todas</button>' : '') +
          '</div><div class="cat-overview">' +
          allGroups.map(function (g) {
            var active = state.catFilter === g.name;
            return '<button type="button" class="cat-ov-row' + (active ? ' active' : '') + '" data-act="filter-cat" data-cat-name="' + esc(g.name) + '">' +
              '<span class="emo">' + catEmoji(g.name) + '</span>' +
              '<strong>' + esc(g.name) + '</strong>' +
              '<span>' + g.items.length + (g.items.length === 1 ? ' item' : ' itens') + '</span>' +
              '</button>';
          }).join('') + '</div>';

        // Barra Itens (N) + Ordenar
        html += '<div class="items-toolbar">' +
          '<h2>Itens (' + list.items.length + ')</h2>' +
          '<label><span class="hidden">Ordenar</span><select class="sort-select" id="itemSortSelect">' +
          '<option value="default"' + (state.itemSort === 'default' ? ' selected' : '') + '>Ordenar</option>' +
          '<option value="alpha"' + (state.itemSort === 'alpha' ? ' selected' : '') + '>Nome (A–Z)</option>' +
          '<option value="price_desc"' + (state.itemSort === 'price_desc' ? ' selected' : '') + '>Maior preço</option>' +
          '<option value="price_asc"' + (state.itemSort === 'price_asc' ? ' selected' : '') + '>Menor preço</option>' +
          '</select></label></div>';

        visibleGroups.forEach(function (g) {
          var boughtInCat = g.items.filter(function (i) { return i.status === 'comprado'; }).length;
          html += '<section class="cat-section"><div class="cat-head">' +
            '<h3><span>' + catEmoji(g.name) + '</span> ' + esc(g.name) + '</h3>' +
            '<span>' + boughtInCat + '/' + g.items.length + '</span></div>' +
            '<ul class="items">' + g.items.map(function (i) { return itemRow(i, false); }).join('') + '</ul></section>';
        });
      }

      html += '</div></main>' +
        '<button type="button" class="fab fab-extended" data-act="add" aria-label="Adicionar item" style="background:' + esc(list.color || 'var(--primary)') + '">' +
        ICON.plus + '<span>Adicionar item</span></button>';

      app.innerHTML = html;

      var sortSel = $('#itemSortSelect');
      if (sortSel) {
        sortSel.onchange = function () {
          state.itemSort = sortSel.value;
          renderListDetail(id);
        };
      }
    });
  }

  function findItem(id) {
    return state.list && state.list.items.filter(function (i) { return i.id === id; })[0];
  }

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
    else if (act === 'filter-cat') {
      var cn = el.getAttribute('data-cat-name');
      state.catFilter = state.catFilter === cn ? null : cn;
      renderListDetail(state.list.id);
    } else if (act === 'clear-cat') {
      state.catFilter = null;
      renderListDetail(state.list.id);
    } else if (act === 'dismiss') {
      api('PUT', '/api/lists/' + state.list.id, { reminder: 0 }).then(router).catch(function (er) { toast(er.message); });
    }
  });

  app.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.item-body[data-act=edit]')) {
      e.preventDefault();
      e.target.click();
    }
  });

  function toggleItem(item) {
    var next = item.status === 'comprado' ? 'pendente' : 'comprado';
    api('PUT', '/api/items/' + item.id, { status: next }).then(function () {
      state.prices = null;
      return renderListDetail(state.list.id);
    }).then(function () {
      var pill = $('#totalPill');
      if (pill) { pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump'); }
      if (next === 'comprado' && item.price_outdated) toast('Confira o preço: toque no item para atualizar');
      else if (next === 'comprado' && item.price == null) toast('Toque no item para informar o preço pago');
    }).catch(function (e) { toast(e.message); });
  }

  // ------------------------------------------------------------------ TELA 5: ADICIONAR / EDITAR ITEM (Modal)
  function openItemModal(item) {
    var list = state.list;
    var isEdit = !!item;
    var it = item || { name: '', price: null, category: '', qty_type: null, qty: null, details: '', status: 'pendente' };
    var status = it.status;
    var tab = it.qty_type || 'un';
    var usedCats = list.items.map(function (i) { return i.category; });
    var cats = CATEGORIES.concat(usedCats).filter(function (c, idx, arr) { return c && arr.indexOf(c) === idx; });
    var initialCat = isEdit ? (it.category || 'Diversos') : '';
    var isCustomCat = initialCat && cats.indexOf(initialCat) < 0;

    var m = openModal(
      '<header class="sheet-top">' +
      '<button type="button" class="icon-btn" data-cancel aria-label="Voltar">' + ICON.back + '</button>' +
      '<h2>' + (isEdit ? 'Editar item' : 'Adicionar item') + '</h2>' +
      '<span></span>' +
      '</header>' +

      '<form novalidate autocomplete="off" style="display:flex;flex-direction:column;flex:1">' +
      '<div class="sheet-body">' +
      '<div class="sheet-illus" style="margin-bottom:14px">' + ILLUS.basket + '</div>' +

      '<label class="field"><span>Nome do item *</span>' +
      '<input type="text" class="input" name="itemName" maxlength="100" placeholder="Ex: Tomate" list="nameSuggest" value="' + esc(it.name) + '">' +
      '<datalist id="nameSuggest"></datalist>' +
      '<small class="err hidden" data-err="name">Informe o nome do item.</small></label>' +

      '<label class="field"><span>Categoria <small>(opcional — padrão: Diversos)</small></span>' +
      '<select class="select-input" name="catSelect">' +
      '<option value=""' + (!initialCat ? ' selected' : '') + '>📦 Sem categoria (Diversos)</option>' +
      cats.map(function (c) {
        return '<option value="' + esc(c) + '"' + (c === initialCat ? ' selected' : '') + '>' + catEmoji(c) + '  ' + esc(c) + '</option>';
      }).join('') +
      '<option value="__custom__"' + (isCustomCat ? ' selected' : '') + '>✏️ Outra categoria...</option>' +
      '</select>' +
      '<input type="text" class="input' + (isCustomCat ? '' : ' hidden') + '" name="customCat" maxlength="50" placeholder="Digite o nome da categoria" style="margin-top:8px" value="' + esc(isCustomCat ? initialCat : '') + '">' +
      '</label>' +

      '<fieldset class="field"><legend>Quantidade <small>(opcional)</small></legend>' +
      '<div class="tabs" role="tablist">' +
      '<button type="button" class="tab" role="tab" data-tab="kg">⚖️ Por peso (kg)</button>' +
      '<button type="button" class="tab" role="tab" data-tab="un">🔢 Por quantidade (un)</button>' +
      '</div>' +
      '<div class="stepper" data-panel="kg">' +
      '<button type="button" data-step="-0.1" aria-label="Diminuir peso">−</button>' +
      '<input type="text" class="input" name="qty_kg" inputmode="decimal" placeholder="0,000" value="' + esc(it.qty_type === 'kg' ? toInput(it.qty) : '') + '">' +
      '<span class="unit">kg</span>' +
      '<button type="button" data-step="0.1" aria-label="Aumentar peso">+</button>' +
      '</div>' +
      '<div class="stepper" data-panel="un">' +
      '<button type="button" data-step="-1" aria-label="Diminuir unidades">−</button>' +
      '<input type="text" class="input" name="qty_un" inputmode="numeric" placeholder="0" value="' + esc(it.qty_type === 'un' ? toInput(it.qty) : '') + '">' +
      '<span class="unit">un</span>' +
      '<button type="button" data-step="1" aria-label="Aumentar unidades">+</button>' +
      '</div>' +
      '<small class="err hidden" data-err="qty">Quantidade inválida.</small>' +
      '</fieldset>' +

      '<label class="field"><span>Preço estimado <small>(opcional)</small></span>' +
      '<div class="prefix"><b>R$</b><input type="text" class="input" name="price" inputmode="decimal" placeholder="0,00" value="' + esc(toInput(it.price)) + '"></div>' +
      '<small class="helper" data-unit></small>' +
      '<small class="err hidden" data-err="price">Preço inválido.</small></label>' +
      '<div class="subtotal-line" data-subtotal></div>' +
      '<div class="hint" data-hint></div>' +

      '<label class="field"><span>Detalhes <small>(opcional)</small></span>' +
      '<textarea name="details" maxlength="1000" rows="2" placeholder="Ex: tomates maduros, marca preferida...">' + esc(it.details) + '</textarea></label>' +

      '<div class="field"><span class="label">Situação</span><div class="status-group">' +
      Object.keys(STATUS).map(function (k) {
        return '<button type="button" class="status-btn" data-status="' + k + '" aria-pressed="false">' +
          '<span>' + STATUS[k].emoji + '</span><span>' + STATUS[k].label + '</span></button>';
      }).join('') +
      '</div></div>' +

      (isEdit ? '<button type="button" class="btn-link-danger" data-delete>Excluir item</button>' : '') +
      '</div>' +

      '<div class="sheet-footer"><div class="sheet-actions">' +
      '<button type="button" class="btn btn-outline" data-cancel2>Cancelar</button>' +
      '<button type="submit" class="btn btn-primary">Salvar</button>' +
      '</div></div>' +
      '</form>'
    );

    var f = $('form', m.el);
    var nameI = $('[name=itemName]', f), priceI = $('[name=price]', f);
    var catSel = $('[name=catSelect]', f), customCatI = $('[name=customCat]', f);
    var kgI = $('[name=qty_kg]', f), unI = $('[name=qty_un]', f);
    if (!isEdit) setTimeout(function () { nameI.focus(); }, 250);

    catSel.addEventListener('change', function () {
      var custom = catSel.value === '__custom__';
      customCatI.classList.toggle('hidden', !custom);
      if (custom) customCatI.focus();
    });

    function syncTabs() {
      $$('[data-tab]', f).forEach(function (b) {
        var on = b.getAttribute('data-tab') === tab;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', on);
      });
      $$('[data-panel]', f).forEach(function (p) { p.classList.toggle('hidden', p.getAttribute('data-panel') !== tab); });
      update();
    }
    function syncStatus() {
      $$('[data-status]', f).forEach(function (b) {
        var on = b.getAttribute('data-status') === status;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on);
      });
    }
    function currentQty() {
      var raw = tab === 'kg' ? kgI.value : unI.value;
      return parseNum(raw);
    }
    function update() {
      var price = parseNum(priceI.value);
      var qty = currentQty();
      var hasQty = qty != null && !isNaN(qty) && qty > 0;
      $('[data-unit]', f).textContent = hasQty ? (tab === 'kg' ? 'Preço por kg' : 'Preço por unidade') : '';
      var st = $('[data-subtotal]', f);
      st.innerHTML = price != null && !isNaN(price) && price > 0 && hasQty
        ? 'Subtotal do item: <strong>' + money(price * qty) + '</strong>' : '';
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
        if (diff > 2) html += '<br><span class="up">🔺 ' + fmtNum(diff, 0) + '% mais caro que na última compra</span>';
        else if (diff < -2) html += '<br><span class="down">🔻 ' + fmtNum(-diff, 0) + '% mais barato que na última compra</span>';
        else html += '<br>≈ Mesmo preço da última compra';
      }
      box.innerHTML = html;
    }

    $$('[data-tab]', f).forEach(function (b) { b.onclick = function () { tab = b.getAttribute('data-tab'); syncTabs(); }; });
    $$('[data-status]', f).forEach(function (b) {
      b.onclick = function () { var s = b.getAttribute('data-status'); status = status === s ? 'pendente' : s; syncStatus(); };
    });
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
      nameI.classList.remove('invalid');
      $('[data-err=name]', f).classList.add('hidden');
      update();
    });
    $('[data-cancel]', m.el).onclick = m.close;
    $('[data-cancel2]', m.el).onclick = m.close;

    syncTabs();
    syncStatus();
    getPrices().then(function (rows) {
      var seen = {}, opts = '';
      rows.concat(list.items).forEach(function (r) {
        var k = normKey(r.name); if (seen[k]) return; seen[k] = 1;
        opts += '<option value="' + esc(r.name) + '">';
      });
      var dl = $('#nameSuggest', f); if (dl) dl.innerHTML = opts;
      update();
    }).catch(function () { /* opcional */ });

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

      var chosenCat = catSel.value === '__custom__' ? customCatI.value.trim() : catSel.value.trim();
      var hasQty = qty != null && qty > 0;
      var body = {
        name: name,
        price: price,
        category: chosenCat || 'Diversos',
        qty_type: hasQty ? tab : null,
        qty: hasQty ? (tab === 'un' ? Math.round(qty) || 1 : qty) : null,
        details: $('[name=details]', f).value.trim(),
        status: status
      };
      if (isEdit) body.price_outdated = (it.price_outdated && price === it.price && status !== 'comprado') ? 1 : 0;
      var btn = $('[type=submit]', f);
      btn.disabled = true;
      api(isEdit ? 'PUT' : 'POST', isEdit ? '/api/items/' + it.id : '/api/lists/' + list.id + '/items', body).then(function () {
        m.close();
        state.prices = null;
        toast(isEdit ? 'Item atualizado' : 'Item adicionado em ' + body.category);
        return renderListDetail(list.id);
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
                if (state.list && state.list.id === list.id) return renderListDetail(list.id);
                router();
              }).catch(function (er) { toast(er.message); });
            }
          });
          return renderListDetail(list.id);
        }).catch(function (er) { delBtn.disabled = false; toast(er.message); });
      };
    }
  }

  // ------------------------------------------------------------------ TELA 6: HISTÓRICO (#/historico)
  var chartData = null;
  function renderHistory() {
    state.list = null;
    return Promise.all([api('GET', '/api/history'), getPrices(true)]).then(function (res) {
      var hist = res[0], prices = res[1];
      var cm = currentMonth();

      var html = '<main class="page"><div class="container">' +
        '<div class="page-head"><h1>Histórico</h1>' +
        '<span class="icon-btn" style="color:var(--primary);pointer-events:none" aria-hidden="true">' + ICON.calendar + '</span></div>';

      if (!hist.length) {
        html += '<div class="empty"><span class="big">📈</span>Ainda não há compras registradas no histórico.<br>' +
          'Marque os itens comprados nas suas listas para acompanhar seus gastos mensais e comparar preços aqui.</div></div></main>';
        app.innerHTML = html;
        return;
      }

      // Agrupa por mês para o resumo, acordeões e gráfico
      var byMonth = {};
      var monthLists = {};
      hist.forEach(function (h) {
        var mo = h.month || cm;
        byMonth[mo] = (byMonth[mo] || 0) + h.total;
        (monthLists[mo] = monthLists[mo] || []).push(h);
      });
      var sortedMonthsDesc = Object.keys(monthLists).sort().reverse();
      var heroMonth = byMonth[cm] != null ? cm : sortedMonthsDesc[0];
      var heroTotal = byMonth[heroMonth] || 0;

      chartData = Object.keys(byMonth).sort().slice(-12).map(function (mo) {
        return { month: mo, total: byMonth[mo], current: mo === cm };
      });

      // Card verde "Resumo do mês" (Tela 6)
      html += '<section class="hist-hero">' +
        '<div class="hist-hero-label">' + ICON.bars + '<span>Resumo do mês (' + esc(monthSlash(heroMonth)) + ')</span></div>' +
        '<div class="hist-hero-val">' + money(heroTotal) + '</div>' +
        '<div class="hist-hero-sub"><span>em compras</span><span class="arr">↗ ↗</span></div>' +
        '</section>';

      // Gráfico de evolução mensal
      html += '<section class="panel">' +
        '<h2>Evolução por mês</h2>' +
        '<p class="sub">Total pago em cada mês.</p>' +
        '<div class="legend"><span><i style="background:var(--primary)"></i>Meses anteriores</span>' +
        '<span><i style="background:var(--primary);opacity:.42"></i>Mês atual</span></div>' +
        '<div class="chart-wrap"><canvas id="chart" role="img" aria-label="Gráfico do total gasto por mês"></canvas></div>' +
        '</section>';

      // Listas por mês em acordeões expansíveis (Tela 6)
      html += '<div class="section-head" style="margin-top:8px"><h2>Listas por mês</h2></div>' +
        '<div style="margin-bottom:22px">';
      sortedMonthsDesc.forEach(function (mo, idx) {
        var openCls = idx === 0 ? ' open' : '';
        html += '<div class="month-acc' + openCls + '">' +
          '<button type="button" class="month-acc-btn" data-acc>' +
          '<span>' + esc(monthSlash(mo)) + '</span>' + ICON.chevDown +
          '</button>' +
          '<div class="month-acc-body"><div class="hist-cards-box">' +
          monthLists[mo].map(function (h) {
            var targetHref = h.archived ? '#/historico/' + h.id : '#/historico/' + h.id;
            return '<a class="hist-item-link" href="' + targetHref + '">' +
              '<div class="hist-thumb">' + (h.is_monthly ? ILLUS.basket : ILLUS.paperBag) + '</div>' +
              '<div class="card-main">' +
              '<h3 style="margin-bottom:3px">' + esc(h.name) + '</h3>' +
              '<div class="card-sub" style="margin-top:2px">' + ICON.calendar +
              '<span>' + h.bought_count + ' de ' + h.item_count + ' itens</span></div>' +
              '<strong class="card-price">' + money(h.total) + '</strong>' +
              '</div>' +
              '<span class="card-chev">' + ICON.chevRight + '</span>' +
              '</a>';
          }).join('') +
          '</div></div></div>';
      });
      html += '</div>';

      // Comparador de preços pagos por item (caro ou barato)
      var groups = {};
      prices.forEach(function (p) {
        var k = normKey(p.name);
        (groups[k] = groups[k] || { name: p.name, entries: [] }).entries.push(p);
      });
      var keys = Object.keys(groups).sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); });

      html += '<section class="panel"><h2>Preços pagos por item</h2>' +
        '<p class="sub">Veja quanto pagou nos meses passados e saiba se o item está caro ou barato.</p>';
      if (!keys.length) {
        html += '<p class="muted">Informe o preço dos itens e marque-os como comprados para comparar aqui.</p>';
      } else {
        html += '<div class="search-box" style="margin-bottom:12px">' + ICON.search +
          '<input type="text" class="search-input" id="priceSearch" placeholder="Buscar item..." autocomplete="off"></div><div id="priceRows">';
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
          } else {
            trend = '<div class="trend eq">Primeiro registro de preço</div>';
          }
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
      $$('[data-acc]').forEach(function (btn) {
        btn.onclick = function () { btn.parentNode.classList.toggle('open'); };
      });
      var search = $('#priceSearch');
      if (search) {
        search.addEventListener('input', function () {
          var v = normKey(search.value);
          $$('#priceRows .price-row').forEach(function (r) {
            r.classList.toggle('hidden', r.getAttribute('data-key').indexOf(v) < 0);
          });
        });
      }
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
    var n = chartData.length, barW = 44, gap = 22;
    var w = Math.max(wrap.clientWidth, n * (barW + gap) + gap), h = 220;
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    var cs = getComputedStyle(document.documentElement);
    var cText = cs.getPropertyValue('--text-2').trim() || '#52615A';
    var cStrong = cs.getPropertyValue('--text').trim() || '#14231D';
    var cGrid = cs.getPropertyValue('--border').trim() || '#E0E5DC';
    var cBar = cs.getPropertyValue('--primary').trim() || '#0E6B45';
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
      var bh = Math.max(d.total > 0 ? 4 : 0, chartH * d.total / max);
      var y = top + chartH - bh;
      ctx.globalAlpha = d.current ? 0.42 : 1;
      ctx.fillStyle = cBar;
      if (bh > 0) { roundRect(ctx, x, y, barW, bh, 10); ctx.fill(); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = cStrong; ctx.font = '700 11px Inter, -apple-system, sans-serif';
      ctx.fillText(shortMoney(d.total), x + barW / 2, y - 7);
      ctx.fillStyle = cText; ctx.font = '600 12px Inter, -apple-system, sans-serif';
      ctx.fillText(monthShort(d.month), x + barW / 2, h - 9);
    });
    wrap.scrollLeft = wrap.scrollWidth;
  }
  var resizeTimer;
  window.addEventListener('resize', function () { clearTimeout(resizeTimer); resizeTimer = setTimeout(drawChart, 150); });

  function renderHistoryDetail(id) {
    state.list = null;
    return api('GET', '/api/lists/' + id).then(function (list) {
      var t = totals(list.items);
      var title = list.month ? monthSlash(list.month) : list.name;
      var html =
        '<header class="detail-topbar"><div class="detail-topbar-inner">' +
        '<a class="icon-btn" href="#/historico" aria-label="Voltar ao histórico">' + ICON.back + '</a>' +
        '<div class="topbar-right"><div class="total-pill" style="background:' + esc(list.color || 'var(--primary)') + '">' +
        '<small>Total pago</small><strong>' + money(t.total) + '</strong></div></div>' +
        '</div></header>' +
        '<main class="page"><div class="container" style="padding-top:8px">' +
        '<div class="list-hero-head"><h1>' + esc(list.name) + '</h1>' +
        '<div class="list-badges"><span class="status-pill">' + esc(title) + ' · ' + t.bought + ' de ' + list.items.length + ' comprados</span></div></div>';

      if (!list.archived) {
        html += '<div class="banner"><span class="ico">🛒</span><div><p>Esta lista ainda está ativa.</p>' +
          '<a class="btn btn-primary" style="margin-top:10px;min-height:42px;padding:8px 18px" href="#/lista/' + list.id + '">Editar / continuar compra</a></div></div>';
      }
      if (!list.items.length) html += '<div class="empty">Nenhum item nesta lista.</div>';
      groupItems(list.items).forEach(function (g) {
        html += '<section class="cat-section"><div class="cat-head"><h3><span>' + catEmoji(g.name) + '</span> ' + esc(g.name) + '</h3></div>' +
          '<ul class="items">' + g.items.map(function (i) { return itemRow(i, true); }).join('') + '</ul></section>';
      });
      if (list.archived) {
        html += '<button type="button" class="btn-link-danger" id="delHist" style="margin-top:20px">Excluir este mês do histórico</button>';
      }
      app.innerHTML = html + '</div></main>';
      var del = $('#delHist');
      if (del) {
        del.onclick = function () {
          confirmDialog({
            title: 'Excluir do histórico?',
            message: 'A compra de ' + monthLabel(list.month) + ' será apagada permanentemente.',
            ok: 'Excluir',
            danger: true
          }).then(function (ok) {
            if (!ok) return;
            api('DELETE', '/api/lists/' + list.id).then(function () {
              toast('Removido do histórico');
              location.hash = '#/historico';
            }).catch(function (e) { toast(e.message); });
          });
        };
      }
    });
  }

  // ------------------------------------------------------------------ PERFIL (#/perfil)
  function renderProfile() {
    state.list = null;
    return api('GET', '/api/lists').then(function (lists) {
      var userName = (localStorage.getItem('feirou_user_name') || '').trim();
      var isDark = (localStorage.getItem('feirou_theme') || 'light') === 'dark';
      var initial = (userName || 'F').charAt(0).toUpperCase();
      var monthly = lists.filter(function (l) { return l.is_monthly; })[0];

      app.innerHTML =
        '<main class="page"><div class="container">' +
        '<div class="page-head"><h1>Perfil</h1></div>' +
        '<div class="profile-card">' +
        '<div class="avatar-circle">' + esc(initial) + '</div>' +
        '<div><strong style="font-size:1.15rem;display:block">' + esc(userName || 'Feirante Feirou!') + '</strong>' +
        '<small class="muted">' + lists.length + (lists.length === 1 ? ' lista ativa' : ' listas ativas') +
        (monthly ? ' · ⭐ ' + esc(monthly.name) : '') + '</small></div>' +
        '</div>' +

        '<section class="panel">' +
        '<h2>Personalização</h2><p class="sub">Ajuste como o feirou! recebe você.</p>' +
        '<label class="field"><span>Seu nome (para a saudação inicial)</span>' +
        '<input type="text" class="input" id="profName" maxlength="40" placeholder="Ex: Eduarda" value="' + esc(userName) + '"></label>' +
        '<label class="switch-card" style="margin-bottom:14px">' +
        '<div class="switch-card-text"><strong>Modo escuro</strong><small>Alterna entre o tema claro original do feirou! e o tema escuro.</small></div>' +
        '<input type="checkbox" class="switch" id="profDark"' + (isDark ? ' checked' : '') + '>' +
        '</label>' +
        '<button type="button" class="btn btn-primary btn-block" id="profSave">Salvar preferências</button>' +
        '</section>' +

        '<section class="panel">' +
        '<h2>Seus dados</h2><p class="sub">Exporte uma cópia das suas listas e histórico quando quiser.</p>' +
        '<button type="button" class="btn btn-outline btn-block" id="btnExport">Baixar cópia de segurança (.json)</button>' +
        '</section>' +
        '</div></main>';

      $('#profDark').onchange = function (e) {
        localStorage.setItem('feirou_theme', e.target.checked ? 'dark' : 'light');
        applySavedTheme();
      };
      $('#profSave').onclick = function () {
        var val = $('#profName').value.trim();
        if (val) localStorage.setItem('feirou_user_name', val);
        else localStorage.removeItem('feirou_user_name');
        toast('Preferências salvas!');
        renderProfile();
      };
      $('#btnExport').onclick = function () {
        api('GET', '/api/backup').then(function (data) {
          var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'feirou-backup-' + currentMonth() + '.json';
          a.click();
          toast('Backup baixado');
        }).catch(function (er) { toast(er.message); });
      };
    });
  }

  // ------------------------------------------------------------------ Inicialização e virada de mês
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

  syncNavIcons('home');
  tryRestoreBackup().then(checkMonth).then(router);
})();
