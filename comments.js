/* Starafk · comentarios.
   Cliente propio (sin scripts externos) para un servidor Waline. Usa su API pública:
   lista de una página, comentarios recientes de todo el sitio, contador y publicar.

   Hay dos "páginas" de comentarios:
     - "tablon": el tablón general (#comentarios)
     - "foto":   los comentarios de la foto (#foto)
   El tablón muestra los comentarios recientes de TODAS las páginas, y cada uno lleva la
   etiqueta de dónde se escribió. Así un comentario de la foto sale en el tablón sin copiarse
   ni duplicarse: solo existe una vez en la base de datos.

   Si SF.config.commentsServer está vacío, este archivo no hace ninguna petición. */
(function (SF) {
  'use strict';

  var C = SF.config || {};
  var PATH = { board: 'tablon', photo: 'foto' };

  function server() { return String(C.commentsServer || '').replace(/\/+$/, ''); }

  /* Solo se admite https (o http en localhost, para pruebas). */
  function enabled() {
    var s = server();
    return /^https:\/\/[^\s]+$/.test(s) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(s);
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function qs(o) {
    return Object.keys(o).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(o[k]); }).join('&');
  }

  /* ---------- comunicación con el servidor ---------- */

  function request(method, query, body) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null,
        timer = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : 0,
        opt = { method: method, mode: 'cors', credentials: 'omit', cache: 'no-store', headers: {} };
    if (ctl) opt.signal = ctl.signal;
    if (body) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    return fetch(server() + '/api/comment?' + query, opt).then(function (r) {
      return r.json().catch(function () { return { errno: -1, errmsg: '' }; });
    }).then(function (j) {
      clearTimeout(timer);
      return j || { errno: -1, errmsg: '' };
    }, function (e) {
      clearTimeout(timer);
      throw e;
    });
  }

  /* El texto se muestra SIEMPRE como texto plano (nunca como HTML). */
  function plain(c) {
    if (typeof c.orig === 'string' && c.orig) return c.orig;
    try {
      var doc = new DOMParser().parseFromString(String(c.comment || ''), 'text/html');
      Array.prototype.forEach.call(doc.querySelectorAll('script,style,iframe,object,embed'), function (n) { n.remove(); });
      return (doc.body.textContent || '').trim();
    } catch (e) {
      return String(c.comment || '').replace(/<[^>]*>/g, '');
    }
  }

  function norm(c, fallbackPath) {
    var p = String(c.url == null ? (fallbackPath || '') : c.url).replace(/^\/+|\/+$/g, '');
    return {
      id: String(c.objectId || c.id || ''),
      nick: String(c.nick || 'Anónimo'),
      text: plain(c),
      time: c.insertedAt || c.createdAt || c.time || '',
      path: p,
      status: c.status || 'approved'
    };
  }

  function visible(c) { return !c.status || c.status === 'approved'; }

  /* ---------- presentación ---------- */

  var DTF = null;
  try { DTF = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { DTF = null; }

  function when(t) {
    var d = new Date(t);
    if (!t || isNaN(d.getTime())) return '';
    return DTF ? DTF.format(d) : d.toLocaleString('es-ES');
  }

  function tag(path) {
    return path === 'foto'
      ? '<a class="cm-tag foto" href="#foto" aria-label="Comentario de la foto. Ir a la foto">FOTO</a>'
      : '<span class="cm-tag tablon">TABLÓN</span>';
  }

  function itemHTML(c, showTag) {
    var d = new Date(c.time), t = when(c.time);
    return '<li class="cm-item"><div class="cm-head"><strong class="cm-nick px">' + esc(c.nick) + '</strong>' +
      (showTag ? tag(c.path) : '') +
      (t ? '<time class="cm-time"' + (isNaN(d.getTime()) ? '' : ' datetime="' + esc(d.toISOString()) + '"') + '>' + esc(t) + '</time>' : '') +
      '</div><p class="cm-text">' + esc(c.text) + '</p></li>';
  }

  var PRIVACY =
    '<details class="cm-priv"><summary class="px">Privacidad de los comentarios</summary>' +
    '<p>Para comentar solo necesitas un apodo inventado: no pedimos correo, nombre real ni cuenta.</p>' +
    '<p>Al publicar se guardan tu apodo, tu comentario, la fecha y la hora, tu dirección IP y datos de tu navegador. ' +
    'Se usan para mostrar los comentarios y para evitar el spam y los abusos. La IP y los datos del navegador no se muestran en la web.</p>' +
    '<p>Los comentarios se guardan en servicios de terceros que alojan el sistema de comentarios (Vercel y Neon), no en esta web. ' +
    'Esta web no usa cookies.</p>' +
    '<p>Los comentarios se publican sin revisión previa. Klune puede borrar los que no sean apropiados.</p></details>';

  /* HTML del bloque de comentarios (formulario + lista). */
  function markup(mode) {
    if (!enabled()) return '<p class="cm-off">Los comentarios estarán disponibles muy pronto.</p>';
    var label = mode === 'photo' ? 'Comentarios de la foto' : 'Tablón de comentarios',
        max = C.textMax || 500;
    return '<section class="cm" data-mode="' + mode + '" aria-label="' + label + '">' +
      '<form class="cm-form" novalidate>' +
        '<div class="cm-row"><label for="cm-nick">Tu apodo</label>' +
          '<input id="cm-nick" name="nick" type="text" maxlength="' + (C.nickMax || 20) + '" autocomplete="nickname" spellcheck="false" required></div>' +
        '<div class="cm-row"><label for="cm-text">Tu comentario</label>' +
          '<textarea id="cm-text" name="text" rows="4" maxlength="' + max + '" required></textarea>' +
          '<div class="cm-count" aria-hidden="true">0/' + max + '</div></div>' +
        '<div class="cm-hp" aria-hidden="true"><label>No rellenar este campo<input name="web" type="text" tabindex="-1" autocomplete="off"></label></div>' +
        '<button class="btn" type="submit">PUBLICAR</button>' +
        '<p class="cm-msg" role="status" aria-live="polite"></p>' +
        '<p class="cm-note">Sé respetuoso. Se guardan tu apodo, tu comentario, la fecha, tu IP y datos del navegador.</p>' +
      '</form>' +
      '<p class="cm-status" role="status">Cargando comentarios…</p>' +
      '<ul class="cm-list"></ul>' +
      '<p class="cm-empty" hidden>Todavía no hay comentarios. ¡Sé el primero!</p>' +
      '<button type="button" class="btn cm-retry" hidden>REINTENTAR</button>' +
      '<button type="button" class="btn cm-more" hidden>VER MÁS</button>' +
      PRIVACY +
    '</section>';
  }

  /* Activa el bloque ya pintado. Devuelve una función que lo desmonta (para al cambiar de página). */
  function mount(root, mode) {
    if (!enabled()) return null;
    var sec = root.querySelector('.cm');
    if (!sec) return null;

    var form = sec.querySelector('.cm-form'),
        nickEl = form.elements.nick, textEl = form.elements.text, hp = form.elements.web,
        btn = form.querySelector('button[type=submit]'),
        msg = sec.querySelector('.cm-msg'), cnt = sec.querySelector('.cm-count'),
        status = sec.querySelector('.cm-status'), list = sec.querySelector('.cm-list'),
        empty = sec.querySelector('.cm-empty'), more = sec.querySelector('.cm-more'), retry = sec.querySelector('.cm-retry'),
        path = mode === 'photo' ? PATH.photo : PATH.board,
        board = mode !== 'photo',
        st = { dead: false, items: [], limit: C.boardCount || 50, page: 1, pages: 1, more: false, loaded: false, busy: false, sending: false, t0: Date.now(), timer: 0 };

    function say(text, isErr) {
      msg.textContent = text || '';
      msg.className = 'cm-msg' + (isErr ? ' err' : '');
    }

    function paint() {
      list.innerHTML = st.items.map(function (c) { return itemHTML(c, board); }).join('');
      empty.hidden = !(st.loaded && st.items.length === 0);
      more.hidden = !st.more;
    }

    function loadFailed() {
      if (st.dead) return;
      if (!st.loaded) {
        status.textContent = 'No se pudieron cargar los comentarios. Inténtalo de nuevo más tarde.';
        retry.hidden = false;
      }
    }

    function loaded() {
      st.loaded = true;
      status.textContent = '';
      retry.hidden = true;
    }

    /* tablón: comentarios recientes de todas las páginas */
    function loadBoard() {
      return request('GET', qs({ type: 'recent', count: st.limit, lang: 'es' })).then(function (r) {
        if (st.dead) return;
        if (r.errno || !Array.isArray(r.data)) throw new Error('api');
        st.items = r.data.map(function (c) { return norm(c); }).filter(visible);
        st.more = r.data.length >= st.limit && st.limit < (C.boardMax || 200);
        loaded(); paint();
      });
    }

    /* foto: solo los comentarios de su página */
    function loadPhoto(page, append) {
      return request('GET', qs({ path: path, page: page, pageSize: 20, sortBy: 'insertedAt_desc', lang: 'es' })).then(function (r) {
        if (st.dead) return;
        if (r.errno) throw new Error('api');
        var d = r.data || {}, arr = Array.isArray(d.data) ? d.data : (Array.isArray(d) ? d : []),
            got = arr.map(function (c) { return norm(c, path); }).filter(visible);
        st.page = page; st.pages = d.totalPages || 1;
        if (append) {
          got.forEach(function (c) { if (!st.items.some(function (x) { return x.id === c.id; })) st.items.push(c); });
        } else if (st.loaded) {
          /* actualización: lo nuevo arriba, sin perder las páginas ya cargadas */
          st.items = got.concat(st.items.filter(function (x) { return !got.some(function (g) { return g.id === x.id; }); }));
        } else {
          st.items = got;
        }
        st.more = st.page < st.pages;
        loaded(); paint();
      });
    }

    function refresh() { return board ? loadBoard() : loadPhoto(1, false); }

    function first() {
      st.busy = true;
      status.textContent = 'Cargando comentarios…';
      retry.hidden = true;
      refresh().then(function () { st.busy = false; }, function () { st.busy = false; loadFailed(); });
    }

    /* ---- publicar ---- */
    function validate(nick, text) {
      var nmax = C.nickMax || 20, tmax = C.textMax || 500;
      if (nick.length < 2 || nick.length > nmax) return 'El apodo debe tener entre 2 y ' + nmax + ' letras.';
      if (!text.length || text.length > tmax) return 'Escribe un comentario (máximo ' + tmax + ' letras).';
      return '';
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (st.sending) return;
      var nick = nickEl.value.replace(/\s+/g, ' ').trim(), text = textEl.value.trim(), problem = validate(nick, text);
      if (problem) { say(problem, true); return; }
      if (hp.value) { say('¡Comentario publicado!'); textEl.value = ''; return; }        /* campo trampa para robots */
      if (Date.now() - st.t0 < 2000) { say('Un momento, inténtalo de nuevo.', true); return; }
      st.sending = true; btn.disabled = true; say('Publicando…');

      request('POST', 'lang=es', { comment: text, nick: nick, url: path, ua: navigator.userAgent }).then(function (r) {
        if (st.dead) return;
        if (r.errno) { say(typeof r.errmsg === 'string' && r.errmsg ? r.errmsg : 'No se pudo publicar el comentario. Inténtalo de nuevo.', true); return; }
        var d = r.data && typeof r.data === 'object' ? r.data : {};
        if (d.status === 'waiting') { say('Tu comentario se ha enviado y se mostrará cuando se apruebe.'); textEl.value = ''; cnt.textContent = '0/' + (C.textMax || 500); return; }
        var c = norm(d, path);
        c.path = path;
        if (!c.id) c.id = 'local-' + Date.now();
        if (!c.nick || c.nick === 'Anónimo') c.nick = nick;
        if (!c.text) c.text = text;
        if (!c.time) c.time = new Date().toISOString();
        st.items = [c].concat(st.items.filter(function (x) { return x.id !== c.id; }));
        st.loaded = true; status.textContent = '';
        paint();
        textEl.value = ''; cnt.textContent = '0/' + (C.textMax || 500);
        say('¡Comentario publicado!');
      }).catch(function () {
        if (!st.dead) say('No se pudo conectar con el servidor de comentarios. Inténtalo más tarde.', true);
      }).then(function () {
        st.sending = false; btn.disabled = false;
      });
    });

    textEl.addEventListener('input', function () { cnt.textContent = textEl.value.length + '/' + (C.textMax || 500); });

    more.addEventListener('click', function () {
      if (st.busy) return;
      st.busy = true; more.disabled = true;
      var p = board ? (st.limit += (C.boardMore || 50), loadBoard()) : loadPhoto(st.page + 1, true);
      p.then(null, function () { if (!st.dead) say('No se pudieron cargar más comentarios.', true); })
       .then(function () { st.busy = false; more.disabled = false; });
    });

    retry.addEventListener('click', first);

    /* comentarios nuevos de otras personas: se buscan cada poco, solo con la pestaña visible */
    st.timer = setInterval(function () {
      if (st.busy || st.sending || document.visibilityState === 'hidden' || !st.loaded) return;
      st.busy = true;
      refresh().then(null, function () {}).then(function () { st.busy = false; });
    }, Math.max(2, C.pollSeconds || 60) * 1000);

    first();

    return function destroy() {
      st.dead = true;
      clearInterval(st.timer);
    };
  }

  /* Número de comentarios de la foto, para el botón de la portada. */
  function loadCount(el) {
    if (!enabled() || !el) return;
    request('GET', qs({ type: 'count', url: PATH.photo, lang: 'es' })).then(function (r) {
      var d = r && !r.errno ? r.data : null, n = parseInt(Array.isArray(d) ? d[0] : d, 10);
      if (!isNaN(n) && n >= 0 && document.body.contains(el)) el.textContent = ' (' + n + ')';
    }).catch(function () {});
  }

  SF.comments = { enabled: enabled, markup: markup, mount: mount, loadCount: loadCount };
})(window.SF = window.SF || {});
