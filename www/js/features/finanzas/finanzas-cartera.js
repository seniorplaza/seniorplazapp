// Finanzas > Cartera: tarjetas tipo Google Wallet, carrusel horizontal deslizable.
// Datos en agendaData.cartera (snapshot local + Supabase, como Contraseñas).
(function () {
    'use strict';
    var TIPOS = {
        debito: { sub: 'Débito', grad: 'linear-gradient(135deg,#1d4ed8,#6d28d9)', acento: '#bfdbfe', icono: 'credit_card', chip: 'linear-gradient(135deg,#fde68a,#f59e0b)',
            mostrar: 'Mostrar número y CVV', campos: [['numero', 'Número de tarjeta', 1], ['caducidad', 'Caducidad', 0], ['cvv', 'CVV', 2]] },
        salud: { sub: 'Seguro de salud', grad: 'linear-gradient(135deg,#0f766e,#059669)', acento: '#a7f3d0', icono: 'ecg_heart', chip: 'linear-gradient(135deg,#e2e8f0,#94a3b8)',
            mostrar: 'Mostrar número', campos: [['numero', 'Nº de tarjeta', 1], ['afiliacion', 'Nº de afiliación', 0], ['caducidad', 'Caducidad', 0]] },
        dni: { sub: 'Documento de identidad', grad: 'linear-gradient(135deg,#155e75,#0e7490)', acento: '#a5f3fc', icono: 'badge', chip: 'linear-gradient(135deg,#e2e8f0,#94a3b8)',
            mostrar: 'Mostrar número', campos: [['numero', 'Número de DNI', 1], ['caducidad', 'Caducidad', 0], ['expedicion', 'Expedición', 0]] },
        otra: { sub: 'Otra tarjeta', grad: 'linear-gradient(135deg,#9a3412,#c2410c)', acento: '#fed7aa', icono: 'wallet', chip: 'linear-gradient(135deg,#e2e8f0,#94a3b8)',
            mostrar: 'Mostrar número y código', campos: [['numero', 'Número', 1], ['caducidad', 'Caducidad', 0], ['codigo', 'Código', 2]] }
    };
    var _modulosTmp = [], _pos = 0, _alturas = [], _obsTarjetas = null, _obsSeccion = null, _remedicionId = null, _fuentesVigiladas = false, _reordenando = null, _revelado = false, _accionesId = null, _editId = null, _tipoTmp = 'debito', _copiado = '', _fotoTmp = '', _fotoReversoTmp = '', _logoTmp = '', _logo2Tmp = '', _colorTmp = '', _fotoTimer = null, _logoTimer = null, _buscandoBanco = {};
    function vista() {
        var v = null;
        try { v = window.localStorage && localStorage.getItem('seniorplazapp.carteraVista'); } catch (e) {}
        if (['horizontal','vertical','todas'].indexOf(v) === -1) v = window.agendaData && window.agendaData.carteraVista;
        return ['horizontal','vertical','todas'].indexOf(v) !== -1 ? v : 'horizontal';
    }
    function cerrarMenuVistaCartera() {
        var menu = document.getElementById('cartera-vista-menu');
        var boton = document.getElementById('cartera-vista-boton');
        if (menu) menu.style.display = 'none';
        if (boton) boton.setAttribute('aria-expanded', 'false');
    }
    window.toggleMenuVistaCartera = function (event) {
        if (event) event.stopPropagation();
        var menu = document.getElementById('cartera-vista-menu');
        var boton = document.getElementById('cartera-vista-boton');
        if (!menu || !boton) return;
        var abrir = menu.style.display === 'none' || !menu.style.display;
        menu.style.display = abrir ? 'block' : 'none';
        boton.setAttribute('aria-expanded', abrir ? 'true' : 'false');
    };
    document.addEventListener('pointerdown', function (event) {
        var selector = document.getElementById('cartera-vista-selector');
        if (selector && !selector.contains(event.target)) cerrarMenuVistaCartera();
    });
    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') cerrarMenuVistaCartera();
    });
    window.cambiarVistaCartera = function (v) {
        if (!window._sesionConfirmada || ['horizontal','vertical','todas'].indexOf(v) === -1) return;
        cerrarMenuVistaCartera();
        // Preferencia solo de este dispositivo: cambiar la vista no guarda
        // ni sincroniza datos de Cartera.
        try { localStorage.setItem('seniorplazapp.carteraVista', v); } catch (e) {}
        _revelado = false; _accionesId = null;
        window.renderCartera();
    };
    function lista() {
        if (!window.agendaData) window.agendaData = { habitos: [], tareasRecurrentes: [], tareas: [] };
        if (!Array.isArray(window.agendaData.cartera)) window.agendaData.cartera = [];
        if (!Array.isArray(window.agendaData.carteraBorradas)) window.agendaData.carteraBorradas = [];
        return window.agendaData.cartera;
    }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function guardar() { if (typeof window.guardarDatos === 'function') window.guardarDatos(); }
    function tipo(it) { return TIPOS[it && it.tipo] || TIPOS.otra; }
    function nuevoIdModulo() { return 'mod-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
    // No-Débito: módulos con título libre. Las tarjetas antiguas se
    // migran al vuelo desde numero/caducidad/codigo/etc. sin perder
    // valores; al guardar se espejan los 3 primeros en esos campos
    // antiguos para que una APK/web vieja siga viendo los datos.
    function modulosDe(it) {
        if (!it || it.tipo === 'debito') return [];
        if (Array.isArray(it.modulos) && it.modulos.length) {
            return it.modulos.slice(0, 6).map(function (m, i) {
                m = m || {};
                return { id: String(m.id || ('mod-' + i)), titulo: String(m.titulo == null ? '' : m.titulo), valor: String(m.valor == null ? '' : m.valor), secreto: Number(m.secreto) || 0, clave: String(m.clave || '') };
            });
        }
        return tipo(it).campos.map(function (c, i) {
            return { id: 'mod-' + i, titulo: c[1], valor: String(it[c[0]] == null ? '' : it[c[0]]), secreto: c[2], clave: c[0] };
        });
    }
    function camposDe(it) {
        if (it && it.tipo !== 'debito') {
            return modulosDe(it).map(function (m) {
                return { id: m.id, titulo: m.titulo || 'Dato', valor: m.valor, secreto: m.secreto };
            });
        }
        return TIPOS.debito.campos.map(function (c) {
            return { id: c[0], titulo: c[1], valor: String(it && it[c[0]] == null ? '' : it[c[0]]), secreto: c[2] };
        });
    }
    function primerValor(it) {
        var campos = camposDe(it);
        return campos.length ? campos[0].valor : '';
    }
    function gradiente(it) {
        var banco = it && it.tipo === 'debito' ? bancoConocido(it) : null;
        if (banco && banco.grad && !(it && it.colorManual)) return banco.grad;
        var c = it && /^#[0-9a-f]{6}$/i.test(it.color || '') ? it.color : '';
        if (!c) return tipo(it).grad;
        var n = parseInt(c.slice(1), 16);
        function canal(v) { return Math.max(0, Math.round(v * 0.55)); }
        var oscuro = '#' + [canal(n >> 16 & 255), canal(n >> 8 & 255), canal(n & 255)].map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');
        return 'linear-gradient(135deg,' + oscuro + ',' + c + ')';
    }
    function marca(it) {
        if (!it || it.tipo !== 'debito') return '';
        var n = String(it && it.numero || '').replace(/\D/g, '');
        if (/^4/.test(n)) return 'visa';
        var p4 = parseInt(n.slice(0, 4), 10);
        if (/^5[1-5]/.test(n) || (p4 >= 2221 && p4 <= 2720)) return 'mastercard';
        return '';
    }
    function marcaSVG(it) {
        var m = marca(it);
        if (m === 'visa') return '<span style="flex-shrink:0;display:flex;align-items:center;justify-content:center;width:58px;height:22px;border-radius:4px;background:#fff;padding:3px 6px;box-sizing:border-box;"><img src="https://upload.wikimedia.org/wikipedia/commons/5/57/Visa_Inc._logo_%282014%E2%80%932021%29.svg" alt="Visa" style="display:block;width:100%;height:100%;object-fit:contain;"></span>';
        if (m === 'mastercard') return '<span style="flex-shrink:0;display:flex;align-items:center;justify-content:center;width:58px;height:22px;border-radius:4px;background:#fff;padding:2px 6px;box-sizing:border-box;"><img src="https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2a/Mastercard-logo.svg/960px-Mastercard-logo.svg.png" alt="Mastercard" style="display:block;width:100%;height:100%;object-fit:contain;"></span>';
        return '';
    }

    var BANCOS = [
        [/trade republic/, 'Trade Republic', 'traderepublic.com', 'linear-gradient(135deg,#000000,#2b2b2b)', '#d4d4d4'],
        [/revolut/, 'Revolut', 'revolut.com', 'linear-gradient(135deg,#191c1f,#3b2d5c)', '#c4b5fd'],
        [/\bn26\b/, 'N26', 'n26.com', 'linear-gradient(135deg,#0b3b36,#36a18b)', '#a7f3d0'],
        [/bbva|bilbao vizcaya/, 'BBVA', 'bbva.es', 'linear-gradient(135deg,#072146,#1464a5)', '#bfdbfe'],
        [/santander/, 'Santander', 'bancosantander.es', 'linear-gradient(135deg,#8f0000,#ec0000)', '#fecaca'],
        [/caixabank|la caixa/, 'CaixaBank', 'caixabank.es', 'linear-gradient(135deg,#003b5c,#007eae)', '#bae6fd'],
        [/imagin/, 'imagin', 'imagin.com', 'linear-gradient(135deg,#0b1e3a,#00a9a5)', '#99f6e4'],
        [/\bing\b|ing direct/, 'ING', 'ing.es', 'linear-gradient(135deg,#7a2e00,#ff6200)', '#fed7aa'],
        [/openbank/, 'Openbank', 'openbank.es', 'linear-gradient(135deg,#111827,#b91c1c)', '#fecaca'],
        [/bankinter/, 'Bankinter', 'bankinter.com', 'linear-gradient(135deg,#7c2d12,#f97316)', '#fed7aa'],
        [/sabadell/, 'Sabadell', 'bancsabadell.com', 'linear-gradient(135deg,#003a70,#0072bc)', '#bfdbfe'],
        [/unicaja/, 'Unicaja', 'unicajabanco.es', 'linear-gradient(135deg,#14532d,#16a34a)', '#bbf7d0'],
        [/kutxabank/, 'Kutxabank', 'kutxabank.es', 'linear-gradient(135deg,#7f1d1d,#dc2626)', '#fecaca'],
        [/abanca/, 'ABANCA', 'abanca.com', 'linear-gradient(135deg,#0f2a44,#0ea5e9)', '#bae6fd'],
        [/ibercaja/, 'Ibercaja', 'ibercaja.es', 'linear-gradient(135deg,#7c2d12,#ea580c)', '#fed7aa'],
        [/wise/, 'Wise', 'wise.com', 'linear-gradient(135deg,#163300,#3f6212)', '#d9f99d'],
        [/bunq/, 'bunq', 'bunq.com', 'linear-gradient(135deg,#111827,#7c3aed)', '#ddd6fe'],
        [/curve/, 'Curve', 'curve.com', 'linear-gradient(135deg,#111827,#374151)', '#e5e7eb'],
        [/myinvestor/, 'MyInvestor', 'myinvestor.es', 'linear-gradient(135deg,#111827,#0f766e)', '#99f6e4'],
        [/wizink/, 'WiZink', 'wizink.es', 'linear-gradient(135deg,#3b0764,#9333ea)', '#e9d5ff'],
        [/evo banco|\bevo\b/, 'EVO Banco', 'evobanco.com', 'linear-gradient(135deg,#111827,#16a34a)', '#bbf7d0'],
        [/pibank/, 'Pibank', 'pibank.es', 'linear-gradient(135deg,#0c2d48,#0284c7)', '#bae6fd']
    ];
    function normalizar(x) { return String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
    function bancoConocido(it) {
        if (!it || it.tipo !== 'debito') return null;
        var texto = normalizar((it && it.bancoAuto && it.bancoAuto.nombre) + ' ' + (it && it.nombre));
        for (var i = 0; i < BANCOS.length; i++) if (BANCOS[i][0].test(texto)) return { nombre: BANCOS[i][1], dominio: BANCOS[i][2], grad: BANCOS[i][3], acento: BANCOS[i][4] };
        if (it && it.bancoAuto && it.bancoAuto.nombre) {
            var url = String(it.bancoAuto.url || '').replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
            return { nombre: it.bancoAuto.nombre, dominio: url, grad: '', acento: '' };
        }
        return null;
    }
    function detectarBanco(it) {
        if (!it || it.tipo !== 'debito') return;
        var bin = String(it.numero || '').replace(/\D/g, '').slice(0, 6);
        if (bin.length < 6 || (it.bancoAuto && it.bancoAuto.bin === bin) || _buscandoBanco[it.id + bin]) return;
        _buscandoBanco[it.id + bin] = true;
        // Solo viajan los 6 primeros dígitos (BIN del emisor), nunca el número completo.
        fetch('https://binlist.io/lookup/' + bin + '/', { headers: { 'Accept': 'application/json' } })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (d) {
                it.bancoAuto = { bin: bin, nombre: d && d.success && d.bank ? (d.bank.name || '') : '', url: d && d.success && d.bank ? (d.bank.url || '') : '' };
                guardar(); window.renderCartera();
            }).catch(function () { it.bancoAuto = { bin: bin, nombre: '', url: '' }; });
    }
    function logoBancoHTML(it) {
        var b = bancoConocido(it);
        var haySegundo = !!(it && it.logoBanco2);
        var lado = haySegundo ? 44 : 52;
        function caja(src, cual, contenidoDefecto) {
            var contenido = src
                ? '<img src="' + esc(src) + '" alt="" style="display:block;width:100%;height:100%;object-fit:contain;background:transparent;">'
                : contenidoDefecto;
            return '<div data-cartera-logo="' + it.id + '" data-cartera-logo-cual="' + cual + '" title="Mantén pulsado para cambiar la foto o el logo' + (it.tipo === 'debito' && cual === 1 ? ' del banco' : '') + '" style="width:' + lado + 'px;height:' + lado + 'px;border-radius:12px;background:transparent;display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;border:none;cursor:pointer;-webkit-touch-callout:none;" onpointerdown="pulsarLogoCartera(event,\'' + it.id + '\',' + cual + ')" onpointerup="soltarLogoCartera()" onpointerleave="soltarLogoCartera()" onpointercancel="soltarLogoCartera()" oncontextmenu="return false;">' + contenido + '</div>';
        }
        var defecto = b && b.dominio
            ? '<img src="https://www.google.com/s2/favicons?domain=' + esc(b.dominio) + '&sz=128" alt="' + esc(b.nombre) + '" onerror="this.style.display=\'none\'" style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;margin:auto;object-fit:contain;background:transparent;">'
            : '<span class="material-symbols-rounded" style="font-size:24px;color:#fff;">' + tipo(it).icono + '</span>';
        return '<div style="display:flex;align-items:center;gap:6px;flex-shrink:0;min-width:0;">' +
            caja(it && it.logoBanco, 1, defecto) +
            (haySegundo ? caja(it.logoBanco2, 2, '') : '') + '</div>';
    }
    function mascara(v, secreto) {
        var s = String(v || '').replace(/\s+/g, '');
        if (!s) return '••••';
        if (secreto === 2) return '•••';
        return '•••• ' + s.slice(-4);
    }
    function campoHTML(it, c) {
        var v = c.valor || '';
        // Tipo Otra: módulos siempre visibles (PC, móvil y APK), sin Mostrar.
        var esOtra = it.tipo === 'otra';
        var oculto = c.secreto > 0 && !_revelado && !esOtra;
        var cop = _copiado === it.id + ':' + c.id;
        return '<div style="display:flex;align-items:center;gap:8px;background:rgba(0,0,0,0.22);border:1px solid rgba(255,255,255,0.16);border-radius:16px;padding:' + (esOtra && esMovil() ? '12px' : '9px') + ' 12px;">' +
            '<div style="flex:1;min-width:0;"><div style="font-size:9px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:' + tipo(it).acento + ';">' + esc(c.titulo) + '</div>' +
            '<div style="font-size:15px;font-weight:800;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(oculto ? mascara(v, c.secreto) : v) + '</div></div>' +
            '<button onclick="copiarCartera(\'' + it.id + '\',\'' + esc(c.id) + '\')" style="display:flex;align-items:center;gap:4px;border:none;cursor:pointer;border-radius:999px;padding:6px 10px;font-size:11px;font-weight:800;color:#fff;background:' + (cop ? '#059669' : 'rgba(255,255,255,0.18)') + ';">' +
            '<span class="material-symbols-rounded" style="font-size:13px;">' + (cop ? 'check' : 'content_copy') + '</span>' + (cop ? 'Copiado' : 'Copiar') + '</button></div>';
    }
    function esMovil() { return window.innerWidth <= 640; }
    function esNativo() { return !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()); }
    function camposVisibles(it) {
        return camposDe(it).filter(function (c) { return String(c.valor == null ? '' : c.valor).trim() !== ''; });
    }
    function mostrarVisible(it, campos) {
        return it.tipo !== 'otra' && campos.some(function (c) { return c.secreto > 0; });
    }
    function alturaInterpolada() {
        if (!_alturas.length) return 380;
        var pos = Math.max(0, Math.min(_alturas.length - 1, _pos));
        var i = Math.floor(pos), f = pos - i;
        var a = _alturas[i] || 380, b = _alturas[Math.min(_alturas.length - 1, i + 1)] || a;
        return a + (b - a) * f;
    }
    function transformTarjeta(d, modo) {
        var nivel = Math.abs(d);
        if (modo === 'vertical') return 'translate(-50%,' + Math.round(d * alturaInterpolada() * 0.82) + 'px) scale(' + (1 - 0.06 * Math.min(2, nivel)) + ') rotateX(' + Math.max(-16, Math.min(16, 14 * d)) + 'deg)';
        if (modo === 'todas') return 'none';
        return 'translateX(' + (-50 + d * 78) + '%) scale(' + (1 - 0.06 * Math.min(2, nivel)) + ') rotateY(' + Math.max(-22, Math.min(22, -18 * d)) + 'deg)';
    }
    function medirAlturas(pila) {
        var tarjetas = pila.querySelectorAll('[data-cartera-i]'), nuevas = [], valida = tarjetas.length > 0;
        for (var k = 0; k < tarjetas.length; k++) {
            var h = tarjetas[k].offsetHeight;
            if (!h) valida = false;
            nuevas.push(h || _alturas[k] || 380);
        }
        var cambio = nuevas.length !== _alturas.length || nuevas.some(function (h, i) { return Math.abs(h - (_alturas[i] || 0)) > 0.5; });
        _alturas = nuevas;
        return { valida: valida, cambio: cambio };
    }
    function ajustarPila(pila) {
        if (!pila) return;
        pila.style.height = vista() === 'todas' || !_alturas.length ? 'auto' : Math.round(alturaInterpolada() + 16) + 'px';
        if (vista() === 'vertical') {
            var puntos = document.getElementById('cartera-puntos');
            if (puntos) puntos.style.top = Math.round((alturaInterpolada() + 16) / 2) + 'px';
        }
    }
    // La primera medicion puede hacerse con la seccion oculta (offsetHeight=0)
    // y quedaba el fallback de 380px hasta mover el carrusel. Se remide al
    // hacerse visible, al cambiar el tamano real de una tarjeta (fuentes,
    // imagenes, ancho) y tras el primer frame, sin repintar el HTML.
    function remediar() {
        _remedicionId = null;
        var pila = document.getElementById('cartera-pila');
        if (!pila || vista() === 'todas') return;
        var m = medirAlturas(pila);
        if (!m.valida) return;
        ajustarPila(pila);
        if (m.cambio) pintarPosicion();
    }
    function programarRemedicion() {
        if (_remedicionId) return;
        _remedicionId = requestAnimationFrame(remediar);
    }
    function observarTarjetas(pila) {
        if (typeof ResizeObserver !== 'undefined') {
            if (_obsTarjetas) _obsTarjetas.disconnect();
            _obsTarjetas = new ResizeObserver(programarRemedicion);
            pila.querySelectorAll('[data-cartera-i]').forEach(function (el) { _obsTarjetas.observe(el); });
        }
        var seccion = document.getElementById('finanzas-cartera');
        if (seccion && !_obsSeccion && typeof IntersectionObserver !== 'undefined') {
            _obsSeccion = new IntersectionObserver(function (entradas) {
                if (entradas.some(function (e) { return e.isIntersecting; })) programarRemedicion();
            });
            _obsSeccion.observe(seccion);
        }
        if (!_fuentesVigiladas && document.fonts && document.fonts.ready) {
            _fuentesVigiladas = true;
            document.fonts.ready.then(programarRemedicion);
        }
    }
    function mascaraVertical() {
        var total = lista().length;
        var arriba = _pos > 0.02;
        var abajo = _pos < total - 1 - 0.02;
        if (arriba && abajo) return 'linear-gradient(180deg,transparent 0,#000 7%,#000 93%,transparent 100%)';
        if (arriba) return 'linear-gradient(180deg,transparent 0,#000 7%,#000 100%)';
        if (abajo) return 'linear-gradient(180deg,#000 0,#000 93%,transparent 100%)';
        return 'none';
    }
    function tarjetaHTML(it, i) {
        var t = tipo(it), d = i - _pos, modo = vista();
        var nivel = Math.abs(d);
        var transform = transformTarjeta(d, modo);
        var opacidad = modo === 'todas' ? 1 : nivel > 2 ? 0 : 1 - 0.28 * Math.min(1, nivel);
        var frente = modo === 'todas' || Math.abs(d) < 0.4;
        var posicion = modo === 'todas'
            ? 'position:relative;width:100%;height:auto;'
            : modo === 'vertical'
            ? 'position:absolute;left:calc(50% - ' + (esMovil() ? 18 : 24) + 'px);top:8px;width:min(520px,calc(100% - ' + (esMovil() ? 48 : 64) + 'px));height:auto;'
            : 'position:absolute;left:50%;top:8px;width:min(560px,' + (esMovil() ? '94%' : '88%') + ');height:auto;';
        var movil = esMovil(), esOtra = it.tipo === 'otra';
        var visibles = camposVisibles(it);
        var campos = visibles.map(function (c) { return campoHTML(it, c); }).join('');
        var conMostrar = mostrarVisible(it, visibles);
        var banco = bancoConocido(it);
        var acento = banco && banco.acento && !it.colorManual ? banco.acento : t.acento;
        return '<div data-cartera-i="' + i + '" data-cartera-id="' + it.id + '" style="' + posicion + 'will-change:transform,opacity;box-sizing:border-box;border-radius:22px;border:1px solid rgba(255,255,255,0.22);box-shadow:0 18px 40px rgba(0,0,0,0.4);background:' + gradiente(it) + ';padding:20px;overflow:hidden;transform-origin:center center;transform:' + transform + ';opacity:' + opacidad + ';filter:brightness(' + (modo === 'todas' ? 1 : 1 - 0.16 * Math.min(3, nivel)) + ');z-index:' + (100 - Math.round(nivel * 10)) + ';pointer-events:' + (opacidad > 0 ? 'auto' : 'none') + ';">' +
            '<div style="position:absolute;width:220px;height:220px;border-radius:50%;background:rgba(255,255,255,0.10);top:-90px;right:-60px;"></div>' +
            '<div style="position:absolute;width:160px;height:160px;border-radius:50%;background:rgba(255,255,255,0.07);bottom:-80px;left:-40px;"></div>' +
            '<div style="position:relative;display:flex;align-items:center;gap:10px;">' +
            (modo === 'todas' ? '<button type="button" data-cartera-asa="' + it.id + '" title="Arrastra para ordenar" aria-label="Arrastra para ordenar esta tarjeta" onpointerdown="iniciarReordenCartera(event,\'' + it.id + '\')" style="background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.22);border-radius:10px;color:#fff;cursor:grab;touch-action:none;display:flex;padding:7px 3px;flex-shrink:0;"><span class="material-symbols-rounded" style="font-size:18px;">drag_indicator</span></button>' : '') + logoBancoHTML(it) +
            '<div style="flex:1;"></div>' + marcaSVG(it) +
            (it.tipo === 'debito' ? '<span class="material-symbols-rounded" style="font-size:22px;color:rgba(255,255,255,0.8);flex-shrink:0;">contactless</span>' : '') +
            (frente ? '<div data-cartera-acciones="' + it.id + '" style="display:flex;align-items:center;gap:2px;overflow:hidden;max-width:' + (_accionesId === it.id ? '96px' : '0px') + ';opacity:' + (_accionesId === it.id ? '1' : '0') + ';transform:translateX(' + (_accionesId === it.id ? '0' : '12px') + ');transition:max-width .35s ease,opacity .3s ease,transform .35s ease;flex-shrink:0;">' +
            '<button onclick="abrirModalCartera(\'' + it.id + '\')" title="Editar" aria-label="Editar" style="background:none;border:none;cursor:pointer;color:rgba(255,255,255,0.85);display:flex;padding:4px;flex-shrink:0;"><span class="material-symbols-rounded" style="font-size:19px;">edit</span></button>' +
            '<button onclick="archivarCartera(\'' + it.id + '\')" title="Archivar" aria-label="Archivar" style="background:none;border:none;cursor:pointer;color:rgba(255,255,255,0.85);display:flex;padding:4px;flex-shrink:0;"><span class="material-symbols-rounded" style="font-size:19px;">archive</span></button>' +
            '<button onclick="borrarCartera(\'' + it.id + '\')" title="Borrar" aria-label="Borrar" style="background:none;border:none;cursor:pointer;color:rgba(255,255,255,0.85);display:flex;padding:4px;flex-shrink:0;"><span class="material-symbols-rounded" style="font-size:19px;">delete</span></button></div>' +
            '<button onclick="toggleAccionesCartera(\'' + it.id + '\',this)" title="' + (_accionesId === it.id ? 'Cerrar' : 'Más acciones') + '" aria-label="' + (_accionesId === it.id ? 'Cerrar acciones' : 'Mostrar acciones') + '" aria-expanded="' + (_accionesId === it.id ? 'true' : 'false') + '" style="background:none;border:none;cursor:pointer;color:rgba(255,255,255,0.9);display:flex;padding:4px;flex-shrink:0;"><span class="material-symbols-rounded" style="font-size:21px;">' + (_accionesId === it.id ? 'close' : 'more_vert') + '</span></button>' : '') +
            '</div>' +
            '<div style="position:relative;display:flex;align-items:center;gap:12px;margin-top:14px;">' +
            '<div style="flex:1;min-width:0;"><div style="font-size:16px;line-height:1.2;font-weight:800;color:#fff;overflow-wrap:anywhere;">' + esc(it.nombre || t.sub) + '</div>' +
            (String(it.titular || '').trim() ? '<div style="font-size:13px;line-height:1.25;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">' + esc(it.titular) + '</div>' : '') +
            '<div style="font-size:11px;color:' + acento + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + t.sub + (String(primerValor(it) || '').trim() ? ' · ' + esc(esOtra ? primerValor(it) : mascara(primerValor(it), 1)) : '') + (banco && normalizar(banco.nombre) !== normalizar(it.nombre) ? ' · ' + esc(banco.nombre) : '') + '</div></div>' +
            '' +
            '<div style="position:relative;flex:0 0 52px;width:52px;height:52px;"><div data-cartera-foto="' + it.id + '" title="Mantén pulsado para poner la fotocopia de la tarjeta" style="width:52px;height:52px;min-width:52px;max-width:52px;min-height:52px;max-height:52px;aspect-ratio:1/1;flex:0 0 52px;box-sizing:border-box;position:relative;border:1px solid rgba(255,255,255,.35);border-radius:12px;overflow:hidden;background:' + t.chip + ';cursor:pointer;-webkit-touch-callout:none;" onpointerdown="pulsarFotoCartera(event,\'' + it.id + '\')" onpointerup="soltarFotoCartera()" onpointerleave="soltarFotoCartera()" onpointercancel="soltarFotoCartera()" oncontextmenu="return false;">' + (it.foto ? '<img src="' + esc(it.foto) + '" alt="" style="position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover;object-position:center;">' : '') + '</div>' +
            ((it.foto || it.fotoReverso) ? '<button onclick="verFotoCartera(\'' + it.id + '\')" title="Ver fotocopia en grande" aria-label="Ver fotocopia en grande" style="position:absolute;right:2px;bottom:2px;width:26px;height:26px;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(15,23,42,.88);cursor:pointer;color:#fff;display:flex;align-items:center;justify-content:center;padding:0;"><span class="material-symbols-rounded" style="font-size:15px;">visibility</span></button>' : '') + '</div></div>' +
            (visibles.length ? '<div data-cartera-campos style="position:relative;margin-top:' + (esOtra && movil ? 22 : 14) + 'px;opacity:' + (modo === 'todas' ? 1 : Math.max(0, 1 - 1.7 * Math.abs(d))) + ';pointer-events:' + (frente ? 'auto' : 'none') + ';">' +
            '<div style="display:flex;flex-direction:column;gap:' + (esOtra && movil ? 14 : 8) + 'px;">' + campos + '</div>' +
            (conMostrar ? '<button onclick="toggleRevelarCartera()" style="width:100%;margin-top:18px;padding:12px;border-radius:16px;background:rgba(255,255,255,0.18);border:1px solid rgba(255,255,255,0.28);color:#fff;font-size:13px;font-weight:800;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;">' +
            '<span class="material-symbols-rounded" style="font-size:16px;">' + (_revelado ? 'visibility_off' : 'visibility') + '</span>' + (_revelado ? 'Ocultar datos' : t.mostrar) + '</button>' : '') + '</div>' : '') +
            '</div>';
    }

    window.toggleArchivadasCartera = function () {
        var listaEl = document.getElementById('cartera-archivadas-lista');
        if (!listaEl) return;
        var abrir = listaEl.style.display === 'none' || !listaEl.style.display;
        if (!abrir) { listaEl.style.display = 'none'; return; }
        var archivadas = lista().filter(function (it) { return it && it.archivada; });
        listaEl.innerHTML = archivadas.length
            ? archivadas.map(function (it) { return '<div style="display:flex;align-items:center;gap:12px;background:rgba(15,23,42,0.6);border:1px solid rgba(167,139,250,0.3);border-radius:16px;padding:14px 16px;color:#cbd5e1;font-size:14px;font-weight:700;margin-bottom:10px;"><span style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(it.nombre || it.titulo || tipo(it).sub) + '</span><button type="button" onclick="desarchivarCartera(\'' + it.id + '\')" style="flex-shrink:0;background:transparent;border:1px solid rgba(167,139,250,0.55);border-radius:999px;color:#c4b5fd;font-size:12px;font-weight:800;padding:7px 12px;cursor:pointer;">Desarchivar</button></div>'; }).join('')
            : '<div style="background:rgba(15,23,42,0.6);border:1px solid rgba(167,139,250,0.3);border-radius:16px;padding:14px 16px;color:#94a3b8;font-size:14px;font-weight:700;">Sin tarjetas archivadas</div>';
        listaEl.style.display = 'block';
    };
    window.renderCartera = function () {
        if (!window._sesionConfirmada) return;
        var pila = document.getElementById('cartera-pila');
        if (!pila) return;
        var modo = vista(), contenedor = document.getElementById('cartera-contenedor');
        document.body.classList.toggle('sp-nativo', esNativo());
        var iconoVista = document.getElementById('cartera-vista-icono');
        if (iconoVista) iconoVista.textContent = modo === 'vertical' ? 'swap_vert' : modo === 'todas' ? 'grid_view' : 'swap_horiz';
        document.querySelectorAll('[data-cartera-vista]').forEach(function (b) {
            var activa = b.getAttribute('data-cartera-vista') === modo;
            b.style.background = activa ? 'rgba(124,58,237,.28)' : 'transparent';
            b.style.color = activa ? '#fff' : '#cbd5e1';
            b.setAttribute('aria-checked', activa ? 'true' : 'false');
            var check = b.querySelector('[data-cartera-vista-check]');
            if (check) check.style.visibility = activa ? 'visible' : 'hidden';
        });
        if (contenedor) {
            contenedor.style.maxWidth = modo === 'todas' && !esMovil() ? '980px' : '440px';
            contenedor.style.marginTop = esMovil() ? '16px' : '24px';
        }
        pila.style.height = 'auto';
        pila.style.display = modo === 'todas' ? 'grid' : 'block';
        pila.style.gridTemplateColumns = modo === 'todas' && !esMovil() ? 'repeat(2,minmax(0,1fr))' : '1fr';
        pila.style.gap = modo === 'todas' ? '18px' : '';
        pila.style.alignItems = modo === 'todas' ? 'start' : '';
        pila.style.overflow = modo === 'todas' ? 'visible' : 'hidden';
        pila.style.touchAction = modo === 'vertical' ? 'none' : 'pan-y';
        pila.style.marginBottom = modo === 'vertical' ? (esMovil() ? '10px' : '26px') : '';
        pila.style.webkitMaskImage = pila.style.maskImage = modo === 'vertical'
            ? mascaraVertical()
            : modo === 'todas' ? 'none'
            : 'linear-gradient(90deg,transparent 0,#000 7%,#000 93%,transparent 100%)';
        var todas = lista();
        var items = todas.filter(function (it) { return it && !it.archivada; });
        var _badgeArch = document.getElementById('cartera-archivadas-badge');
        if (_badgeArch) { var _nArch = todas.filter(function (it) { return it && it.archivada; }).length; _badgeArch.textContent = _nArch; _badgeArch.style.display = _nArch ? '' : 'none'; }
        items.forEach(detectarBanco);
        _pos = Math.max(0, Math.min(Math.max(0, items.length - 1), _pos));
        if (!items.length) {
            pila.innerHTML = '<div style="background:rgba(15,23,42,0.6);border:1px solid rgba(167,139,250,0.3);border-radius:22px;padding:48px 24px;text-align:center;">' +
                '<span class="material-symbols-rounded" style="font-size:48px;color:#a78bfa;display:block;margin-bottom:12px;">wallet</span>' +
                '<p style="color:#cbd5e1;font-size:15px;font-weight:700;margin:0;">Tu cartera está vacía</p>' +
                '<p style="color:#64748b;font-size:13px;margin:6px 0 0;">Añade tu DNI, tu tarjeta de salud o tu tarjeta de débito.</p></div>';
        } else {
            pila.innerHTML = items.map(tarjetaHTML).join('');
        }
        medirAlturas(pila);
        ajustarPila(pila);
        observarTarjetas(pila);
        programarRemedicion();
        if (items.length && modo !== 'todas') pintarPosicion();
        var puntos = document.getElementById('cartera-puntos');
        if (puntos) {
            var actual = Math.round(_pos);
            if (modo === 'vertical') {
                puntos.style.cssText = 'position:absolute;right:' + (esMovil() ? 10 : 20) + 'px;top:' + Math.round((alturaInterpolada() + 16) / 2) + 'px;transform:translateY(-50%);z-index:130;width:24px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;margin:0;padding:8px 4px;border-radius:999px;background:rgba(15,23,42,.55);';
                puntos.innerHTML = items.map(function (_, i) {
                    return '<button onclick="irCartera(' + i + ')" aria-label="Tarjeta ' + (i + 1) + '" style="border:none;cursor:pointer;width:10px;border-radius:999px;padding:0;height:' + (i === actual ? '26px' : '10px') + ';background:' + (i === actual ? '#a78bfa' : 'rgba(100,116,139,0.7)') + ';transition:all .25s;"></button>';
                }).join('');
            } else if (modo === 'todas') {
                puntos.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:6px;margin:' + (esMovil() ? '0' : 'auto 0') + ';padding:' + (esMovil() ? '8px 0' : '18px 0') + ';box-sizing:border-box;';
                puntos.innerHTML = items.length ? '<span style="color:#94a3b8;font-size:12px;font-weight:700;">' + items.length + (items.length === 1 ? ' tarjeta' : ' tarjetas') + ' · arrastra el asa para ordenar</span>' : '';
            } else {
                puntos.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:6px;margin:' + (esMovil() ? '0' : 'auto 0') + ';padding:' + (esMovil() ? '8px 0' : '18px 0') + ';box-sizing:border-box;';
                puntos.innerHTML = items.map(function (_, i) {
                    return '<button onclick="irCartera(' + i + ')" aria-label="Tarjeta ' + (i + 1) + '" style="border:none;cursor:pointer;height:10px;border-radius:999px;padding:0;width:' + (i === actual ? '26px' : '10px') + ';background:' + (i === actual ? '#a78bfa' : 'rgba(100,116,139,0.7)') + ';transition:all .25s;"></button>';
                }).join(''); // sin contador inferior: ya está el superior
            }
        }
        var botonAnadir = document.getElementById('cartera-anadir');
        if (botonAnadir) {
            // En vertical el botón se alinea solo con la tarjeta, sin
            // incluir el carril de los puntitos de la derecha.
            if (modo === 'vertical') {
                botonAnadir.style.width = 'calc(100% - ' + (esMovil() ? 48 : 64) + 'px)';
                botonAnadir.style.marginLeft = (esMovil() ? 6 : 8) + 'px';
            } else {
                botonAnadir.style.width = '100%';
                botonAnadir.style.marginLeft = '';
            }
        }
        var total = document.getElementById('totalCartera');
        if (total) total.textContent = items.length;
    };
    // Solo transform/opacidad sobre las tarjetas ya pintadas: nada de innerHTML
    // por frame (eso re-decodificaba fotos y repintaba sombras -> tirones en APK).
    function pintarPosicion() {
        var pila = document.getElementById('cartera-pila');
        if (!pila) return;
        if (vista() === 'vertical') pila.style.webkitMaskImage = pila.style.maskImage = mascaraVertical();
        ajustarPila(pila);
        var tarjetas = pila.querySelectorAll('[data-cartera-i]');
        var todas = vista() === 'todas';
        for (var k = 0; k < tarjetas.length; k++) {
            var el = tarjetas[k], i = parseInt(el.getAttribute('data-cartera-i'), 10), d = i - _pos, nivel = Math.abs(d);
            el.style.transform = transformTarjeta(d, vista());
            el.style.opacity = todas ? 1 : nivel > 2 ? 0 : 1 - 0.28 * Math.min(1, nivel);
            el.style.filter = todas ? 'none' : 'brightness(' + (1 - 0.16 * Math.min(3, nivel)) + ')';
            el.style.zIndex = 100 - Math.round(nivel * 10);
            var campos = el.querySelector('[data-cartera-campos]');
            if (campos) { campos.style.opacity = todas ? 1 : Math.max(0, 1 - 1.7 * nivel); campos.style.pointerEvents = todas || nivel < 0.4 ? 'auto' : 'none'; }
        }
    }
    var _animId = null;
    function animarA(destino) {
        var items = lista();
        destino = Math.max(0, Math.min(Math.max(0, items.length - 1), destino));
        var desde = _pos, t0 = null;
        if (_animId) cancelAnimationFrame(_animId);
        function paso(ts) {
            if (!t0) t0 = ts;
            var p = Math.min(1, (ts - t0) / 420);
            _pos = desde + (destino - desde) * (1 - Math.pow(1 - p, 3));
            if (p < 1) { pintarPosicion(); _animId = requestAnimationFrame(paso); }
            else { _animId = null; _pos = destino; _revelado = false; _copiado = ''; _accionesId = null; window.renderCartera(); }
        }
        _animId = requestAnimationFrame(paso);
    }
    window.irCartera = function (i) { animarA(i); };
    window.toggleRevelarCartera = function () { _revelado = !_revelado; window.renderCartera(); };
    window.toggleAccionesCartera = function (id, btn) {
        var abrir = _accionesId !== id;
        _accionesId = abrir ? id : null;
        var caja = document.querySelector('[data-cartera-acciones="' + id + '"]');
        if (caja) {
            caja.style.maxWidth = abrir ? '96px' : '0px';
            caja.style.opacity = abrir ? '1' : '0';
            caja.style.transform = abrir ? 'translateX(0)' : 'translateX(12px)';
        }
        if (btn) {
            btn.title = abrir ? 'Cerrar' : 'Más acciones';
            btn.setAttribute('aria-label', abrir ? 'Cerrar acciones' : 'Mostrar acciones');
            btn.setAttribute('aria-expanded', abrir ? 'true' : 'false');
            var icono = btn.querySelector('.material-symbols-rounded');
            if (icono) icono.textContent = abrir ? 'close' : 'more_vert';
        }
    };
    window.copiarCartera = function (id, campo) {
        var it = lista().filter(function (x) { return x.id === id; })[0];
        if (!it) return;
        var modulo = modulosDe(it).filter(function (m) { return m.id === campo; })[0];
        var v = modulo ? String(modulo.valor || '') : String(it[campo] || '').replace(/\s+/g, '');
        function ok() { _copiado = id + ':' + campo; window.renderCartera(); setTimeout(function () { _copiado = ''; window.renderCartera(); }, 1600); }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(ok).catch(function () {});
    };
    window.borrarCartera = function (id) {
        lista();
        window.agendaData.cartera = lista().filter(function (x) { return x.id !== id; });
        // Tombstone: el único borrado que gana en la fusión entre
        // superficies; sin él, una copia vieja resucitaría la tarjeta
        // o una nueva perdería otra al sincronizar.
        window.agendaData.carteraBorradas = (window.agendaData.carteraBorradas || [])
            .filter(function (t) { return t && t.id !== id; });
        window.agendaData.carteraBorradas.push({ id: id, borradaEn: Date.now() });
        window.agendaData.carteraOrdenEn = Date.now();
        _pos = Math.max(0, Math.min(_pos, window.agendaData.cartera.length - 1));
        _revelado = false; guardar(); window.renderCartera();
    };

    window.archivarCartera = function (id) {
        var it = lista().filter(function (x) { return x.id === id; })[0];
        if (!it) return;
        it.archivada = true; it.updatedAt = Date.now();
        _accionesId = null; _revelado = false;
        guardar(); window.renderCartera();
    };
    window.desarchivarCartera = function (id) {
        var it = lista().filter(function (x) { return x.id === id; })[0];
        if (!it) return;
        it.archivada = false; it.updatedAt = Date.now();
        guardar(); window.renderCartera();
        var listaEl = document.getElementById('cartera-archivadas-lista');
        if (listaEl && listaEl.style.display !== 'none') { listaEl.style.display = 'none'; window.toggleArchivadasCartera(); }
    };

    window.pulsarFotoCartera = function (e, id) {
        e.preventDefault(); e.stopPropagation();
        soltarFotoCartera();
        _fotoTimer = setTimeout(function () { _fotoTimer = null, _logoTimer = null; subirFotoCartera(id); }, 550);
    };
    window.soltarFotoCartera = function () { if (_fotoTimer) { clearTimeout(_fotoTimer); _fotoTimer = null, _logoTimer = null; } };
    window.verFotoCartera = function (id) {
        var it = lista().filter(function (x) { return x.id === id; })[0];
        if (!it || (!it.foto && !it.fotoReverso)) return;
        var viejo = document.getElementById('carteraFotoGrande');
        if (viejo) viejo.remove();
        var fondo = document.createElement('div');
        fondo.id = 'carteraFotoGrande';
        fondo.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(2,6,23,0.92);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;cursor:zoom-out;';
        var hayAmbas = !!(it.foto && it.fotoReverso);
        var frente = it.foto || it.fotoReverso;
        var cara = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;backface-visibility:hidden;-webkit-backface-visibility:hidden;';
        var img = 'display:block;width:100%;height:100%;object-fit:contain;border-radius:14px;box-shadow:0 24px 70px rgba(0,0,0,0.65);';
        fondo.innerHTML = '<div data-cartera-visor style="width:min(94vw,calc((100vh - 150px)*1.586));max-width:980px;aspect-ratio:1.586/1;perspective:1600px;cursor:default;">' +
            '<div data-cartera-giro style="position:relative;width:100%;height:100%;transform-style:preserve-3d;transition:transform .68s cubic-bezier(.2,.75,.25,1);will-change:transform;">' +
            '<div style="' + cara + '"><img src="' + esc(frente) + '" alt="Fotocopia de la tarjeta" style="' + img + '"></div>' +
            (hayAmbas ? '<div style="' + cara + 'transform:rotateY(180deg);"><img src="' + esc(it.fotoReverso) + '" alt="Reverso de la tarjeta" style="' + img + '"></div>' : '') +
            '</div></div>' +
            (hayAmbas ? '<button type="button" data-cartera-voltear aria-label="Dar la vuelta a la tarjeta" title="Dar la vuelta" style="margin-top:18px;border:1px solid rgba(167,139,250,0.65);background:rgba(76,29,149,0.88);color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;padding:11px 18px;border-radius:999px;font-size:13px;font-weight:800;box-shadow:0 10px 28px rgba(0,0,0,0.45);"><span class="material-symbols-rounded" style="font-size:20px;">autorenew</span>Dar la vuelta</button>' : '');
        var girada = false;
        var boton = fondo.querySelector('[data-cartera-voltear]');
        if (boton) boton.onclick = function (e) {
            e.stopPropagation();
            girada = !girada;
            fondo.querySelector('[data-cartera-giro]').style.transform = 'rotateY(' + (girada ? 180 : 0) + 'deg)';
        };
        function cerrar() { document.removeEventListener('keydown', tecla); fondo.remove(); }
        function tecla(e) { if (e.key === 'Escape') cerrar(); }
        document.addEventListener('keydown', tecla);
        fondo.onclick = function (e) { if (e.target === fondo) cerrar(); };
        document.body.appendChild(fondo);
    };
    window.pulsarLogoCartera = function (e, id, cual) {
        e.preventDefault(); e.stopPropagation();
        soltarLogoCartera();
        _logoTimer = setTimeout(function () { _logoTimer = null; subirLogoCartera(id, cual || 1); }, 550);
    };
    window.soltarLogoCartera = function () { if (_logoTimer) { clearTimeout(_logoTimer); _logoTimer = null; } };
    function subirLogoCartera(id, cual) {
        var input = document.getElementById('carteraLogoDirecto');
        if (!input) {
            input = document.createElement('input');
            input.type = 'file'; input.accept = 'image/*'; input.id = 'carteraLogoDirecto'; input.style.display = 'none';
            document.body.appendChild(input);
        }
        input.onchange = function () {
            var file = input.files && input.files[0];
            input.value = '';
            if (!file) return;
            var leer = (typeof window._leerImagenComprimida === 'function') ? window._leerImagenComprimida(file, 400, 0.72) : Promise.resolve(null);
            leer.then(function (src) {
                if (!src) return;
                var it = lista().filter(function (x) { return x.id === id; })[0];
                if (!it) return;
                if (cual === 2) it.logoBanco2 = src; else it.logoBanco = src; it.updatedAt = Date.now(); guardar(); window.renderCartera();
            }).catch(function () {});
        };
        input.click();
    }
    window.quitarLogoCartera = function (cual) {
        if (cual === 2) {
            _logo2Tmp = '';
            var prev2 = document.getElementById('carteraLogo2Preview');
            if (prev2) prev2.innerHTML = '<span class="material-symbols-rounded">add_photo_alternate</span>';
            return;
        }
        _logoTmp = '';
        var prev = document.getElementById('carteraLogoPreview');
        if (prev) prev.innerHTML = '<span class="material-symbols-rounded">' + (_tipoTmp === 'debito' ? 'account_balance' : 'image') + '</span>';
    };
    function subirFotoCartera(id) {
        var input = document.getElementById('carteraFotoDirecta');
        if (!input) {
            input = document.createElement('input');
            input.type = 'file'; input.accept = 'image/*'; input.id = 'carteraFotoDirecta'; input.style.display = 'none';
            document.body.appendChild(input);
        }
        input.onchange = function () {
            var file = input.files && input.files[0];
            input.value = '';
            if (!file) return;
            var leer = (typeof window._leerImagenComprimida === 'function') ? window._leerImagenComprimida(file, 900, 0.72) : Promise.resolve(null);
            leer.then(function (src) {
                if (!src) return;
                var it = lista().filter(function (x) { return x.id === id; })[0];
                if (!it) return;
                it.foto = src; it.updatedAt = Date.now(); guardar(); window.renderCartera();
            }).catch(function () {});
        };
        input.click();
    }
    window.quitarFotoCartera = function () {
        _fotoTmp = '';
        var prev = document.getElementById('carteraFotoPreview');
        if (prev) prev.innerHTML = '<span class="material-symbols-rounded">add_photo_alternate</span>';
    };
    window.quitarFotoReversoCartera = function () {
        _fotoReversoTmp = '';
        var prev = document.getElementById('carteraFotoReversoPreview');
        if (prev) prev.innerHTML = '<span class="material-symbols-rounded">add_photo_alternate</span>';
    };

    // Selector de color propio (oscuro, estilo app): sustituye al input
    // type=color nativo, que en Android sale blanco. Reutilizable:
    // window.abrirSelectorColorPropio('#7c3aed', function(hex){...})
    var _pickerColorCb = null, _pickerHsv = { h: 262, s: 83, v: 93 };
    function _hexAHsv(hex) {
        var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
        var n = m ? parseInt(m[1], 16) : 0x7c3aed;
        var r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
        var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0;
        if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
        return { h: Math.round(h), s: Math.round(mx ? d / mx * 100 : 0), v: Math.round(mx * 100) };
    }
    function _hsvAHex(h, s, v) {
        h = ((h % 360) + 360) % 360; s /= 100; v /= 100;
        var c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c, r = 0, g = 0, b = 0;
        if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
        else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
        function p(n) { var t = Math.round((n + m) * 255).toString(16); return t.length === 1 ? '0' + t : t; }
        return '#' + p(r) + p(g) + p(b);
    }
    function _pintarPickerColor() {
        var area = document.getElementById('pickerColorArea'), thumb = document.getElementById('pickerColorThumb');
        var hue = document.getElementById('pickerColorHue'), hexIn = document.getElementById('pickerColorHex');
        var muestra = document.getElementById('pickerColorMuestra');
        if (!area) return;
        var hex = _hsvAHex(_pickerHsv.h, _pickerHsv.s, _pickerHsv.v);
        area.style.background = 'linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,hsl(' + _pickerHsv.h + ',100%,50%))';
        thumb.style.left = _pickerHsv.s + '%'; thumb.style.top = (100 - _pickerHsv.v) + '%'; thumb.style.background = hex;
        hue.value = String(_pickerHsv.h);
        if (document.activeElement !== hexIn) hexIn.value = hex.replace('#', '').toUpperCase();
        muestra.style.background = hex;
    }
    function _cerrarPickerColor() {
        var m = document.getElementById('modalPickerColor');
        if (m) m.style.display = 'none';
        _pickerColorCb = null;
    }
    window.abrirSelectorColorPropio = function (colorActual, cb) {
        _pickerColorCb = typeof cb === 'function' ? cb : null;
        _pickerHsv = _hexAHsv(colorActual || '#7c3aed');
        var m = document.getElementById('modalPickerColor');
        if (!m) {
            m = document.createElement('div');
            m.id = 'modalPickerColor';
            m.style.cssText = 'display:none;position:fixed;inset:0;z-index:14000;background:rgba(2,6,23,0.78);align-items:center;justify-content:center;padding:16px;';
            m.innerHTML = '<div style="background:linear-gradient(180deg,#1e293b,#0f172a);border:1px solid rgba(167,139,250,0.45);border-radius:24px;padding:20px;width:100%;max-width:380px;box-sizing:border-box;">' +
                '<h3 style="font-weight:800;color:#fff;font-size:16px;margin:0 0 14px;">Color personalizado</h3>' +
                '<div id="pickerColorArea" style="position:relative;width:100%;height:180px;border-radius:14px;border:1px solid rgba(148,163,184,0.3);cursor:crosshair;overflow:hidden;touch-action:none;">' +
                '<div id="pickerColorThumb" style="position:absolute;width:20px;height:20px;border-radius:999px;border:2px solid #fff;box-shadow:0 0 0 1px rgba(148,163,184,0.6),0 4px 12px rgba(2,6,23,0.75);transform:translate(-50%,-50%);pointer-events:none;"></div></div>' +
                '<input id="pickerColorHue" type="range" min="0" max="360" value="262" aria-label="Tono" style="-webkit-appearance:none;appearance:none;width:100%;height:12px;border-radius:999px;border:1px solid rgba(148,163,184,0.3);margin-top:14px;background:linear-gradient(to right,hsl(0,100%,50%),hsl(60,100%,50%),hsl(120,100%,50%),hsl(180,100%,50%),hsl(240,100%,50%),hsl(300,100%,50%),hsl(360,100%,50%));outline:none;">' +
                '<div style="display:flex;align-items:center;gap:10px;margin-top:14px;">' +
                '<div id="pickerColorMuestra" style="width:42px;height:42px;border-radius:12px;border:1.5px solid rgba(148,163,184,0.45);flex-shrink:0;"></div>' +
                '<div style="position:relative;flex:1;"><span style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#64748b;font-size:13px;font-weight:800;pointer-events:none;">#</span>' +
                '<input id="pickerColorHex" type="text" maxlength="6" placeholder="RRGGBB" aria-label="Color en hexadecimal" style="width:100%;height:42px;box-sizing:border-box;background:rgba(2,6,23,0.55);border:1px solid rgba(148,163,184,0.3);border-radius:12px;color:#e2e8f0;font-size:13px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;padding:0 12px 0 30px;outline:none;"></div></div>' +
                '<div style="display:flex;gap:10px;margin-top:18px;">' +
                '<button type="button" id="pickerColorCancelar" style="flex:0 0 34%;padding:13px;border-radius:14px;border:1px solid rgba(148,163,184,0.4);background:rgba(148,163,184,0.08);color:#cbd5e1;font-size:14px;font-weight:800;cursor:pointer;">Cancelar</button>' +
                '<button type="button" id="pickerColorAceptar" style="flex:1;padding:13px;border-radius:14px;border:1px solid rgba(167,139,250,0.7);background:rgba(124,58,237,0.18);color:#ddd6fe;font-size:14px;font-weight:800;cursor:pointer;">Aceptar</button></div></div>';
            document.body.appendChild(m);
            var area = document.getElementById('pickerColorArea');
            var arrastrando = false;
            function desdePunto(e) {
                var r = area.getBoundingClientRect();
                var x = Math.min(Math.max(e.clientX - r.left, 0), r.width);
                var y = Math.min(Math.max(e.clientY - r.top, 0), r.height);
                _pickerHsv.s = Math.round(x / r.width * 100);
                _pickerHsv.v = 100 - Math.round(y / r.height * 100);
                _pintarPickerColor();
            }
            area.addEventListener('pointerdown', function (e) { arrastrando = true; area.setPointerCapture(e.pointerId); desdePunto(e); });
            area.addEventListener('pointermove', function (e) { if (arrastrando) desdePunto(e); });
            area.addEventListener('pointerup', function () { arrastrando = false; });
            area.addEventListener('pointercancel', function () { arrastrando = false; });
            document.getElementById('pickerColorHue').addEventListener('input', function () {
                _pickerHsv.h = Math.min(360, Math.max(0, Number(this.value || 0)));
                _pintarPickerColor();
            });
            document.getElementById('pickerColorHex').addEventListener('input', function () {
                var limpio = this.value.replace(/[^0-9a-f]/gi, '').slice(0, 6).toUpperCase();
                this.value = limpio;
                if (limpio.length === 6) { _pickerHsv = _hexAHsv('#' + limpio); _pintarPickerColor(); }
            });
            document.getElementById('pickerColorCancelar').addEventListener('click', _cerrarPickerColor);
            document.getElementById('pickerColorAceptar').addEventListener('click', function () {
                var hex = _hsvAHex(_pickerHsv.h, _pickerHsv.s, _pickerHsv.v);
                var cb = _pickerColorCb;
                _cerrarPickerColor();
                if (cb) cb(hex);
            });
            m.addEventListener('click', function (e) { if (e.target === m) _cerrarPickerColor(); });
        }
        m.style.display = 'flex';
        _pintarPickerColor();
    };
    window.abrirColorPersonalizadoCartera = function () {
        window.abrirSelectorColorPropio(_colorTmp || '#7c3aed', function (hex) { elegirColorCartera(hex); });
    };
    // Modal añadir/editar (creado una vez)
    function modal() {
        var m = document.getElementById('modalCartera');
        if (m) return m;
        m = document.createElement('div');
        m.id = 'modalCartera';
        m.style.cssText = 'display:none;position:fixed;inset:0;z-index:12000;background:rgba(2,6,23,0.75);align-items:center;justify-content:center;padding:16px;';
        m.innerHTML = '<form id="carteraForm" autocomplete="on" onsubmit="guardarCartera();return false;" style="background:linear-gradient(180deg,#1e293b,#0f172a);border:1px solid rgba(167,139,250,0.45);border-radius:24px;padding:22px;width:100%;max-width:420px;box-sizing:border-box;max-height:92vh;overflow:auto;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;"><h3 id="carteraModalTitulo" style="font-weight:800;color:#fff;font-size:17px;margin:0;">Nueva tarjeta</h3>' +
            '<button type="button" onclick="cerrarModalCartera()" style="background:none;border:none;cursor:pointer;color:#94a3b8;display:flex;"><span class="material-symbols-rounded" style="font-size:22px;">close</span></button></div>' +
             '<div id="carteraTipos" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px;"></div>' +
            '<div style="display:flex;align-items:center;gap:12px;cursor:pointer;background:rgba(255,255,255,0.06);border:1px solid rgba(167,139,250,0.5);border-radius:14px;padding:10px;margin-bottom:16px;"><label for="carteraLogoInput" style="display:flex;align-items:center;gap:12px;cursor:pointer;flex:1;min-width:0;"><span id="carteraLogoPreview" style="width:44px;height:44px;border-radius:12px;background:transparent;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;color:#7c3aed;"><span class="material-symbols-rounded">account_balance</span></span><span id="carteraLogoEtiqueta" style="color:#e2e8f0;font-size:13px;font-weight:800;">Foto o logo del banco</span></label><button type="button" id="carteraLogoQuitarBtn" title="Quitar foto o logo" aria-label="Quitar foto o logo" onclick="event.preventDefault();event.stopPropagation();quitarLogoCartera(1)" style="margin-left:auto;background:none;border:none;cursor:pointer;color:#94a3b8;display:flex;align-items:center;justify-content:center;width:36px;height:36px;flex-shrink:0;padding:0;"><span class="material-symbols-rounded" style="font-size:20px;">delete</span></button><input id="carteraLogoInput" type="file" accept="image/*" style="display:none;" onchange="logoCarteraSeleccionado(this)"></div>' +
            '<div style="display:flex;align-items:center;gap:12px;cursor:pointer;background:rgba(255,255,255,0.06);border:1px solid rgba(167,139,250,0.5);border-radius:14px;padding:10px;margin-bottom:16px;"><label for="carteraLogo2Input" style="display:flex;align-items:center;gap:12px;cursor:pointer;flex:1;min-width:0;"><span id="carteraLogo2Preview" style="width:44px;height:44px;border-radius:12px;background:transparent;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;color:#7c3aed;"><span class="material-symbols-rounded">add_photo_alternate</span></span><span style="color:#e2e8f0;font-size:13px;font-weight:800;">Foto o logo 2 <span style="color:#94a3b8;font-weight:700;">(opcional)</span></span></label><button type="button" title="Quitar foto o logo 2" aria-label="Quitar foto o logo 2" onclick="event.preventDefault();event.stopPropagation();quitarLogoCartera(2)" style="margin-left:auto;background:none;border:none;cursor:pointer;color:#94a3b8;display:flex;align-items:center;justify-content:center;width:36px;height:36px;flex-shrink:0;padding:0;"><span class="material-symbols-rounded" style="font-size:20px;">delete</span></button><input id="carteraLogo2Input" type="file" accept="image/*" style="display:none;" onchange="logo2CarteraSeleccionado(this)"></div>' +
            '<div style="display:flex;align-items:center;gap:12px;cursor:pointer;background:rgba(255,255,255,0.06);border:1px solid rgba(167,139,250,0.5);border-radius:14px;padding:10px;margin-bottom:16px;"><label for="carteraFotoInput" style="display:flex;align-items:center;gap:12px;cursor:pointer;flex:1;min-width:0;"><span id="carteraFotoPreview" style="width:52px;height:52px;min-width:52px;max-width:52px;min-height:52px;max-height:52px;aspect-ratio:1/1;flex:0 0 52px;box-sizing:border-box;position:relative;border:1px solid rgba(255,255,255,.35);border-radius:12px;overflow:hidden;background:rgba(167,139,250,0.25);display:flex;align-items:center;justify-content:center;color:#ddd6fe;"><span class="material-symbols-rounded">add_photo_alternate</span></span><span style="color:#e2e8f0;font-size:13px;font-weight:800;">Fotocopia de la tarjeta</span></label><button type="button" title="Quitar fotocopia" aria-label="Quitar fotocopia" onclick="event.preventDefault();event.stopPropagation();quitarFotoCartera()" style="margin-left:auto;background:none;border:none;cursor:pointer;color:#94a3b8;display:flex;align-items:center;justify-content:center;width:36px;height:36px;flex-shrink:0;padding:0;"><span class="material-symbols-rounded" style="font-size:20px;">delete</span></button><input id="carteraFotoInput" type="file" accept="image/*" style="display:none;" onchange="fotoCarteraSeleccionada(this)"></div>' +
            '<div style="display:flex;align-items:center;gap:12px;cursor:pointer;background:rgba(255,255,255,0.06);border:1px solid rgba(167,139,250,0.5);border-radius:14px;padding:10px;margin-bottom:16px;"><label for="carteraFotoReversoInput" style="display:flex;align-items:center;gap:12px;cursor:pointer;flex:1;min-width:0;"><span id="carteraFotoReversoPreview" style="width:52px;height:52px;min-width:52px;max-width:52px;min-height:52px;max-height:52px;aspect-ratio:1/1;flex:0 0 52px;box-sizing:border-box;position:relative;border:1px solid rgba(255,255,255,.35);border-radius:12px;overflow:hidden;background:rgba(167,139,250,0.25);display:flex;align-items:center;justify-content:center;color:#ddd6fe;"><span class="material-symbols-rounded">add_photo_alternate</span></span><span style="color:#e2e8f0;font-size:13px;font-weight:800;">Fotocopia del reverso <span style="color:#94a3b8;font-weight:700;">(opcional)</span></span></label><button type="button" title="Quitar reverso" aria-label="Quitar reverso" onclick="event.preventDefault();event.stopPropagation();quitarFotoReversoCartera()" style="margin-left:auto;background:none;border:none;cursor:pointer;color:#94a3b8;display:flex;align-items:center;justify-content:center;width:36px;height:36px;flex-shrink:0;padding:0;"><span class="material-symbols-rounded" style="font-size:20px;">delete</span></button><input id="carteraFotoReversoInput" type="file" accept="image/*" style="display:none;" onchange="fotoReversoCarteraSeleccionada(this)"></div>' +
            '<div id="carteraColores" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:16px;"></div>' +
            '<div id="carteraCampos"></div>' +
            '<button type="submit" style="width:100%;padding:13px;border-radius:14px;font-weight:800;font-size:14px;background:rgba(124,58,237,0.18);color:#ddd6fe;cursor:pointer;border:1px solid rgba(167,139,250,0.7);">Guardar en la cartera</button></form>';
        document.body.appendChild(m);
        return m;
    }
    function leerModulosFormulario() {
        var filas = document.querySelectorAll('[data-cartera-modulo]');
        if (!filas.length) return _modulosTmp;
        return Array.from(filas).map(function (fila) {
            var titulo = fila.querySelector('[data-modulo-titulo]');
            var valor = fila.querySelector('[data-modulo-valor]');
            return {
                id: fila.getAttribute('data-cartera-modulo') || nuevoIdModulo(),
                titulo: titulo ? titulo.value : '',
                valor: valor ? valor.value : '',
                secreto: Number(fila.getAttribute('data-modulo-secreto')) || 0,
                clave: fila.getAttribute('data-modulo-clave') || ''
            };
        });
    }
    function sincronizarFormulario() {
        var previos = {};
        ['nombre', 'titular', 'numero', 'caducidad', 'cvv'].forEach(function (f) {
            var el = document.getElementById('cartera-' + f); if (el) previos[f] = el.value;
        });
        if (_tipoTmp !== 'debito') _modulosTmp = leerModulosFormulario();
        return previos;
    }
    window.anadirModuloCartera = function () {
        var previos = sincronizarFormulario();
        if (_modulosTmp.length >= 6) return;
        _modulosTmp.push({ id: nuevoIdModulo(), titulo: '', valor: '', secreto: 0, clave: '' });
        pintarFormulario(previos);
        var titulos = document.querySelectorAll('[data-modulo-titulo]');
        if (titulos.length) titulos[titulos.length - 1].focus();
    };
    window.quitarModuloCartera = function (id) {
        var previos = sincronizarFormulario();
        _modulosTmp = _modulosTmp.filter(function (m) { return m.id !== id; });
        pintarFormulario(previos);
    };
    function pintarFormulario(it) {
        var prevLogo = document.getElementById('carteraLogoPreview');
        if (prevLogo) prevLogo.innerHTML = _logoTmp ? '<img src="' + esc(_logoTmp) + '" alt="" style="width:100%;height:100%;object-fit:contain;background:transparent;">' : '<span class="material-symbols-rounded">' + (_tipoTmp === 'debito' ? 'account_balance' : 'image') + '</span>';
        var prevLogo2 = document.getElementById('carteraLogo2Preview');
        if (prevLogo2) prevLogo2.innerHTML = _logo2Tmp ? '<img src="' + esc(_logo2Tmp) + '" alt="" style="width:100%;height:100%;object-fit:contain;background:transparent;">' : '<span class="material-symbols-rounded">add_photo_alternate</span>';
        var etiquetaLogo = document.getElementById('carteraLogoEtiqueta');
        if (etiquetaLogo) etiquetaLogo.textContent = _tipoTmp === 'debito' ? 'Foto o logo del banco' : 'Foto o logo';
        var quitarLogoBtn = document.getElementById('carteraLogoQuitarBtn');
        if (quitarLogoBtn) { var _qt = _tipoTmp === 'debito' ? 'Quitar y usar el logo automático' : 'Quitar foto o logo'; quitarLogoBtn.title = _qt; quitarLogoBtn.setAttribute('aria-label', _qt); }
        var prev = document.getElementById('carteraFotoPreview');
        if (prev) prev.innerHTML = _fotoTmp ? '<img src="' + esc(_fotoTmp) + '" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;">' : '<span class="material-symbols-rounded">add_photo_alternate</span>';
        var prevReverso = document.getElementById('carteraFotoReversoPreview');
        if (prevReverso) prevReverso.innerHTML = _fotoReversoTmp ? '<img src="' + esc(_fotoReversoTmp) + '" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;">' : '<span class="material-symbols-rounded">add_photo_alternate</span>';
        var chips = document.getElementById('carteraTipos');
        chips.innerHTML = Object.keys(TIPOS).map(function (k) {
            var activo = _tipoTmp === k;
            return '<button type="button" onclick="elegirTipoCartera(\'' + k + '\')" style="padding:8px 14px;border-radius:999px;font-size:12px;font-weight:800;cursor:pointer;border:1px solid ' + (activo ? '#a78bfa' : 'rgba(255,255,255,0.12)') + ';background:' + (activo ? 'rgba(167,139,250,0.35)' : 'rgba(255,255,255,0.04)') + ';color:' + (activo ? '#fff' : '#94a3b8') + ';">' + TIPOS[k].sub + '</button>';
        }).join('');
        var colores = ['#1d4ed8', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#d97706', '#059669', '#0f766e', '#0891b2', '#334155', '#111827'];
        document.getElementById('carteraColores').innerHTML = '<span style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;margin-right:2px;">Color</span>' + colores.map(function (c) {
            return '<button type="button" onclick="elegirColorCartera(\'' + c + '\')" aria-label="Color ' + c + '" style="width:30px;height:30px;border-radius:999px;cursor:pointer;background:' + c + ';border:3px solid ' + (_colorTmp === c ? '#fff' : 'rgba(255,255,255,0.18)') + ';"></button>';
        }).join('') + '<button type="button" title="Color personalizado" aria-label="Color personalizado" onclick="abrirColorPersonalizadoCartera()" style="width:30px;height:30px;border-radius:999px;cursor:pointer;background:conic-gradient(#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00);border:3px solid rgba(255,255,255,0.18);padding:0;flex-shrink:0;"></button>';
        var estiloInput = 'width:100%;box-sizing:border-box;background:rgba(255,255,255,0.06);border:1px solid rgba(167,139,250,0.5);border-radius:12px;padding:12px;color:#fff;font-size:14px;outline:none;';
        var estiloEtiqueta = 'display:block;color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:8px;';
        var html = [['nombre', 'Nombre', 'Ej.: entrada de cine'], ['titular', 'Titular', 'Tu nombre']].map(function (c) {
            return '<label for="cartera-' + c[0] + '" style="' + estiloEtiqueta + '">' + c[1] + '</label>' +
                '<input id="cartera-' + c[0] + '" type="text" autocomplete="' + (_tipoTmp === 'debito' && c[0] === 'titular' ? 'cc-name' : 'off') + '" placeholder="' + esc(c[2]) + '" value="' + esc(it ? it[c[0]] || '' : '') + '" style="' + estiloInput + 'margin-bottom:14px;">';
        }).join('');
        if (_tipoTmp === 'debito') {
            var auto = { numero: 'cc-number', caducidad: 'cc-exp', cvv: 'cc-csc' };
            html += TIPOS.debito.campos.map(function (c) {
                return '<label for="cartera-' + c[0] + '" style="' + estiloEtiqueta + '">' + c[1] + '</label>' +
                    '<input id="cartera-' + c[0] + '" name="' + auto[c[0]] + '" type="text" autocomplete="' + auto[c[0]] + '"' + (c[0] !== 'caducidad' ? ' inputmode="numeric"' : '') + ' placeholder="' + (c[0] === 'caducidad' ? 'MM/AA' : '') + '" value="' + esc(it ? it[c[0]] || '' : '') + '" style="' + estiloInput + 'margin-bottom:14px;">';
            }).join('');
        } else {
            html += '<div style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;margin:4px 0 8px;">Módulos de la tarjeta</div>' +
                _modulosTmp.map(function (m) {
                    return '<div data-cartera-modulo="' + esc(m.id) + '" data-modulo-secreto="' + (Number(m.secreto) || 0) + '" data-modulo-clave="' + esc(m.clave || '') + '" style="display:flex;gap:8px;align-items:flex-start;margin-bottom:12px;">' +
                        '<div style="flex:0 0 38%;min-width:0;"><input data-modulo-titulo type="text" autocomplete="off" placeholder="Título" aria-label="Título del módulo" value="' + esc(m.titulo) + '" style="' + estiloInput + '"></div>' +
                        '<div style="flex:1;min-width:0;"><input data-modulo-valor type="text" autocomplete="off" placeholder="Valor" aria-label="Valor del módulo" value="' + esc(m.valor) + '" style="' + estiloInput + '"></div>' +
                        '<button type="button" onclick="quitarModuloCartera(\'' + esc(m.id) + '\')" title="Quitar módulo" aria-label="Quitar módulo" style="flex-shrink:0;width:42px;height:45px;border-radius:12px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.05);color:#fca5a5;cursor:pointer;display:flex;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="font-size:19px;">delete</span></button></div>';
                }).join('') +
                (_modulosTmp.length < 6 ? '<button type="button" onclick="anadirModuloCartera()" style="width:100%;padding:11px;border-radius:12px;border:1px dashed rgba(167,139,250,0.65);background:rgba(167,139,250,0.10);color:#ddd6fe;font-size:13px;font-weight:800;cursor:pointer;margin-bottom:14px;">+ Añadir módulo</button>' : '');
        }
        document.getElementById('carteraCampos').innerHTML = html;
    }
    window.elegirTipoCartera = function (k) {
        if (!TIPOS[k] || k === _tipoTmp) return;
        var previos = sincronizarFormulario();
        var anterior = _tipoTmp;
        if (anterior === 'debito' && k !== 'debito') {
            _modulosTmp = [
                { id: nuevoIdModulo(), titulo: TIPOS[k].campos[0][1], valor: previos.numero || '', secreto: TIPOS[k].campos[0][2], clave: TIPOS[k].campos[0][0] },
                { id: nuevoIdModulo(), titulo: TIPOS[k].campos[1][1], valor: previos.caducidad || '', secreto: TIPOS[k].campos[1][2], clave: TIPOS[k].campos[1][0] },
                { id: nuevoIdModulo(), titulo: TIPOS[k].campos[2][1], valor: previos.cvv || '', secreto: TIPOS[k].campos[2][2], clave: TIPOS[k].campos[2][0] }
            ];
        } else if (anterior !== 'debito' && k === 'debito') {
            previos.numero = _modulosTmp[0] ? _modulosTmp[0].valor : '';
            previos.caducidad = _modulosTmp[1] ? _modulosTmp[1].valor : '';
            previos.cvv = _modulosTmp[2] ? _modulosTmp[2].valor : '';
        } else if (anterior !== 'debito' && k !== 'debito' && !_modulosTmp.length) {
            _modulosTmp = TIPOS[k].campos.map(function (c) { return { id: nuevoIdModulo(), titulo: c[1], valor: '', secreto: c[2], clave: c[0] }; });
        }
        _tipoTmp = k; pintarFormulario(previos);
    };
    window.elegirColorCartera = function (c) {
        var previos = sincronizarFormulario();
        _colorTmp = c;
        pintarFormulario(previos);
    };
    window.fotoCarteraSeleccionada = function (input) {
        var file = input && input.files && input.files[0];
        if (input) input.value = '';
        if (!file) return;
        var leer = (typeof window._leerImagenComprimida === 'function') ? window._leerImagenComprimida(file, 400, 0.6) : Promise.resolve(null);
        leer.then(function (src) {
            if (!src) return;
            _fotoTmp = src;
            var prev = document.getElementById('carteraFotoPreview');
            if (prev) prev.innerHTML = '<img src="' + esc(src) + '" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;">';
        }).catch(function () {});
    };
    window.fotoReversoCarteraSeleccionada = function (input) {
        var file = input && input.files && input.files[0];
        if (input) input.value = '';
        if (!file) return;
        var leer = (typeof window._leerImagenComprimida === 'function') ? window._leerImagenComprimida(file, 900, 0.72) : Promise.resolve(null);
        leer.then(function (src) {
            if (!src) return;
            _fotoReversoTmp = src;
            var prev = document.getElementById('carteraFotoReversoPreview');
            if (prev) prev.innerHTML = '<img src="' + esc(src) + '" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;">';
        }).catch(function () {});
    };
    window.logoCarteraSeleccionado = function (input) {
        var file = input && input.files && input.files[0];
        if (input) input.value = '';
        if (!file) return;
        var leer = (typeof window._leerImagenComprimida === 'function') ? window._leerImagenComprimida(file, 400, 0.72) : Promise.resolve(null);
        leer.then(function (src) {
            if (!src) return;
            _logoTmp = src;
            var prev = document.getElementById('carteraLogoPreview');
            if (prev) prev.innerHTML = '<img src="' + esc(src) + '" alt="" style="width:100%;height:100%;object-fit:contain;background:transparent;">';
        }).catch(function () {});
    };
    window.logo2CarteraSeleccionado = function (input) {
        var file = input && input.files && input.files[0];
        if (input) input.value = '';
        if (!file) return;
        var leer = (typeof window._leerImagenComprimida === 'function') ? window._leerImagenComprimida(file, 400, 0.72) : Promise.resolve(null);
        leer.then(function (src) {
            if (!src) return;
            _logo2Tmp = src;
            var prev = document.getElementById('carteraLogo2Preview');
            if (prev) prev.innerHTML = '<img src="' + esc(src) + '" alt="" style="width:100%;height:100%;object-fit:contain;background:transparent;">';
        }).catch(function () {});
    };
    window.abrirModalCartera = function (id) {
        var it = id ? lista().filter(function (x) { return x.id === id; })[0] : null;
        _editId = it ? it.id : null;
        _tipoTmp = it && TIPOS[it.tipo] ? it.tipo : 'debito';
        _fotoTmp = it && it.foto ? it.foto : '';
        _fotoReversoTmp = it && it.fotoReverso ? it.fotoReverso : '';
        _logoTmp = it && it.logoBanco ? it.logoBanco : '';
        _logo2Tmp = it && it.logoBanco2 ? it.logoBanco2 : '';
        _colorTmp = it && it.color ? it.color : '';
        _modulosTmp = it && it.tipo !== 'debito' ? modulosDe(it)
            : TIPOS.otra.campos.map(function (c) { return { id: nuevoIdModulo(), titulo: c[1], valor: '', secreto: c[2], clave: c[0] }; });
        modal().style.display = 'flex';
        document.getElementById('carteraModalTitulo').textContent = it ? 'Editar tarjeta' : 'Nueva tarjeta';
        pintarFormulario(it);
    };
    window.cerrarModalCartera = function () { modal().style.display = 'none'; };
    window.guardarCartera = function () {
        function val(f) { var el = document.getElementById('cartera-' + f); return el ? el.value.trim() : ''; }
        var nombre = val('nombre');
        if (!nombre) return;
        var datos = { nombre: nombre, titular: val('titular'), tipo: _tipoTmp, foto: _fotoTmp, fotoReverso: _fotoReversoTmp, logoBanco: _logoTmp, logoBanco2: _logo2Tmp, color: _colorTmp, updatedAt: Date.now(), colorManual: !!_colorTmp && (!_editId || _colorTmp !== (lista().filter(function (x) { return x.id === _editId; })[0] || {}).color || !!(lista().filter(function (x) { return x.id === _editId; })[0] || {}).colorManual) };
        if (_tipoTmp === 'debito') {
            TIPOS.debito.campos.forEach(function (c) { datos[c[0]] = val(c[0]); });
            datos.modulos = [];
        } else {
            datos.modulos = leerModulosFormulario().slice(0, 6)
                .map(function (m) {
                    return { id: m.id || nuevoIdModulo(), titulo: String(m.titulo || '').trim() || 'Dato', valor: String(m.valor || '').trim(), secreto: Number(m.secreto) || 0, clave: String(m.clave || '') };
                })
                .filter(function (m) { return m.titulo !== 'Dato' || m.valor !== ''; });
            // Espejo en campos antiguos: compatibilidad con versiones
            // anteriores y con el subtítulo; los títulos libres viven
            // en datos.modulos y viajan en la misma instantánea/sync.
            ['numero', 'caducidad', 'codigo', 'afiliacion', 'expedicion', 'cvv'].forEach(function (f) { datos[f] = ''; });
            TIPOS[_tipoTmp].campos.forEach(function (c, i) {
                datos[c[0]] = datos.modulos[i] ? datos.modulos[i].valor : '';
            });
        }
        if (_editId) {
            var it = lista().filter(function (x) { return x.id === _editId; })[0];
            if (it) Object.assign(it, datos);
        } else {
            datos.id = 'cartera-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
            lista().push(datos);
            _pos = lista().length - 1;
        }
        lista();
        var idGuardada = _editId || datos.id;
        window.agendaData.carteraBorradas = (window.agendaData.carteraBorradas || [])
            .filter(function (t) { return t && t.id !== idGuardada; });
        window.agendaData.carteraOrdenEn = Date.now();
        _revelado = false; guardar(); window.cerrarModalCartera(); window.renderCartera();
    };
    window.iniciarReordenCartera = function (e, id) {
        if (!window._sesionConfirmada) return;
        e.preventDefault(); e.stopPropagation();
        var items = lista(), desde = items.findIndex(function (x) { return x.id === id; });
        if (desde < 0 || items.length < 2) return;
        _reordenando = { id: id, desde: desde, x: e.clientX, y: e.clientY, movido: false };
        function destinoDesdePuntero(ev) {
            var tarjetas = Array.from(document.querySelectorAll('#cartera-pila [data-cartera-i]'));
            var mejor = desde, distancia = Infinity;
            tarjetas.forEach(function (el) {
                var r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
                var dist = vista() === 'todas' ? Math.hypot(ev.clientX - cx, ev.clientY - cy)
                    : vista() === 'vertical' ? Math.abs(ev.clientY - cy) : Math.abs(ev.clientX - cx);
                if (dist < distancia) { distancia = dist; mejor = parseInt(el.getAttribute('data-cartera-i'), 10); }
            });
            return mejor;
        }
        function mover(ev) {
            if (!_reordenando) return;
            if (!_reordenando.movido && Math.hypot(ev.clientX - _reordenando.x, ev.clientY - _reordenando.y) < 7) return;
            _reordenando.movido = true;
            var actual = lista().findIndex(function (x) { return x.id === id; });
            var destino = destinoDesdePuntero(ev);
            if (actual < 0 || destino === actual) return;
            var item = lista().splice(actual, 1)[0];
            lista().splice(destino, 0, item);
            _pos = destino;
            window.renderCartera();
        }
        function soltar() {
            window.removeEventListener('pointermove', mover);
            window.removeEventListener('pointerup', soltar);
            window.removeEventListener('pointercancel', soltar);
            if (_reordenando && _reordenando.movido) {
                if (window.agendaData) window.agendaData.carteraOrdenEn = Date.now();
                guardar(); window.renderCartera();
            }
            _reordenando = null;
        }
        window.addEventListener('pointermove', mover);
        window.addEventListener('pointerup', soltar);
        window.addEventListener('pointercancel', soltar);
    };
    // Gesto carrusel: horizontal o vertical según vista, con inercia y encaje.
    function conectarGesto() {
        var pila = document.getElementById('cartera-pila');
        if (!pila || pila._carteraGesto) return;
        pila._carteraGesto = true;
        var inicio = null, posInicio = 0, movido = false, vel = 0, ultimoT = 0, ultimaPos = 0, ruedaTimer = null, rafPendiente = false;
        pila.addEventListener('pointerdown', function (e) {
            if (e.target.closest('button') || e.target.closest('[data-cartera-foto]') || e.target.closest('[data-cartera-logo]')) return;
            if (_animId) { cancelAnimationFrame(_animId); _animId = null; }
            inicio = { x: e.clientX, y: e.clientY }; posInicio = _pos; movido = false; vel = 0; ultimoT = e.timeStamp; ultimaPos = _pos;
            pila.setPointerCapture && pila.setPointerCapture(e.pointerId);
        });
        pila.addEventListener('pointermove', function (e) {
            if (!inicio) return;
            if (vista() === 'todas') { inicio = null; return; }
            var dx = inicio.x - e.clientX, dy = inicio.y - e.clientY;
            var delta = vista() === 'vertical' ? dy : dx;
            if (!movido) {
                if (vista() === 'horizontal' && Math.abs(dy) > 7 && Math.abs(dy) > Math.abs(dx)) { inicio = null; return; }
                if (vista() === 'vertical' && Math.abs(dx) > 7 && Math.abs(dx) > Math.abs(dy)) { inicio = null; return; }
                if (Math.abs(delta) < 7) return;
            }
            movido = true;
            var destino = posInicio + delta / 220, max = Math.max(0, lista().length - 1);
            if (destino < 0) destino = Math.max(-0.45, destino * 0.35);
            if (destino > max) destino = max + Math.min(0.45, (destino - max) * 0.35);
            var dt = Math.max(1, e.timeStamp - ultimoT);
            vel = vel * 0.7 + ((destino - ultimaPos) / dt * 16) * 0.3; ultimoT = e.timeStamp; ultimaPos = destino;
            _pos = destino;
            if (!rafPendiente) { rafPendiente = true; requestAnimationFrame(function () { rafPendiente = false; pintarPosicion(); }); }
        });
        function soltar(e) {
            if (!inicio) return;
            var eraClick = !movido;
            inicio = null;
            if (eraClick) {
                var tarjeta = e.target.closest && e.target.closest('[data-cartera-i]');
                if (tarjeta) animarA(parseInt(tarjeta.getAttribute('data-cartera-i'), 10));
                return;
            }
            animarA(Math.round(_pos + vel * 6));
        }
        pila.addEventListener('pointerup', soltar);
        pila.addEventListener('pointercancel', soltar);
        pila.addEventListener('wheel', function (e) {
            if (vista() === 'todas') return;
            var deltaRueda = vista() === 'vertical' ? e.deltaY : e.deltaX;
            if (vista() === 'horizontal' && Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
            if (vista() === 'vertical' && Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
            e.preventDefault();
            _pos += deltaRueda / 260;
            var max = Math.max(0, lista().length - 1);
            _pos = Math.max(-0.45, Math.min(max + 0.45, _pos));
            pintarPosicion();
            clearTimeout(ruedaTimer);
            ruedaTimer = setTimeout(function () { animarA(Math.round(_pos)); }, 140);
        }, { passive: false });
    }
    function init() {
        conectarGesto(); window.renderCartera();
        var resizeTimer = null;
        window.addEventListener('resize', function () {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(window.renderCartera, 150);
        });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
