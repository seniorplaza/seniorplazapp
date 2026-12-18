// Hub fijo a tu manera: orden y visibilidad de las tarjetas de la
// pantalla de bienvenida editables por David (botón Editar o pulsación
// larga), sin reordenado automático por frecuencia de uso.
// La configuración vive en window._hubConfig = { orden: [ids],
// ocultas: [ids] } y _serializarDatos() la guarda en el snapshot
// (viaja con copia de seguridad y sincronización). localStorage guarda
// una copia para aplicarla al instante antes de que carguen los datos.
// Las secciones ocultas por código (SECCIONES_OCULTAS) no se tocan.
(function () {
    'use strict';

    var editando = false;

    function _config() {
        if (!window._hubConfig || typeof window._hubConfig !== 'object') {
            try { window._hubConfig = JSON.parse(localStorage.getItem('_hubConfig') || 'null'); } catch (e) {}
        }
        if (!window._hubConfig || typeof window._hubConfig !== 'object') window._hubConfig = {};
        if (!Array.isArray(window._hubConfig.orden)) window._hubConfig.orden = [];
        if (!Array.isArray(window._hubConfig.ocultas)) window._hubConfig.ocultas = [];
        // Migración (una sola vez): la antigua tarjeta única Otros se
        // separa en Categorías + Contraseñas ocupando su misma posición.
        // Solo si Categorías NO está ya en el orden guardado completo:
        // si David la movió a cualquier sitio (también a la derecha de
        // Contraseñas), su posición se respeta tal cual, sin re-pegarla
        // a la izquierda de Contraseñas en cada lectura.
        var categoriasYaSeparada =
            window._hubConfig.orden.indexOf('finanzas-categorias') !== -1;
        var ordenMigrado = [];
        window._hubConfig.orden.forEach(function (id) {
            if (id === 'otros' && !categoriasYaSeparada) {
                ordenMigrado.push('finanzas-categorias');
                ordenMigrado.push('otros');
            } else if (ordenMigrado.indexOf(id) === -1) {
                ordenMigrado.push(id);
            }
        });
        // Migración: Cartera entra como tarjeta propia tras
        // Categorías sin mover el resto del orden guardado. Su
        // visibilidad es independiente (nace visible).
        if (ordenMigrado.length &&
                ordenMigrado.indexOf('finanzas-cartera') === -1) {
            var posCategorias = ordenMigrado.indexOf('finanzas-categorias');
            if (posCategorias !== -1) ordenMigrado.splice(posCategorias + 1, 0, 'finanzas-cartera');
            else ordenMigrado.push('finanzas-cartera');
        }
        window._hubConfig.orden = ordenMigrado;
        // La visibilidad solo se hereda de la antigua Otros en la
        // migración inicial; después cada tarjeta se muestra/oculta
        // por separado (ocultar Contraseñas no oculta Categorías).
        if (!categoriasYaSeparada &&
            window._hubConfig.ocultas.indexOf('otros') !== -1 &&
            window._hubConfig.ocultas.indexOf('finanzas-categorias') === -1) {
            window._hubConfig.ocultas.push('finanzas-categorias');
        }
        window._hubConfig.ocultas = window._hubConfig.ocultas.filter(function (id, i, arr) {
            return arr.indexOf(id) === i;
        });
        return window._hubConfig;
    }
    function _guardar() {
        try { localStorage.setItem('_hubConfig', JSON.stringify(_config())); } catch (e) {}
        if (typeof guardarDatos === 'function') guardarDatos();
    }
    function _idTarjeta(card) {
        return (card.getAttribute('onclick') || '').match(/'([^']+)'/)?.[1] || '';
    }
    function _tarjetas() {
        var grid = document.getElementById('welcomeGrid');
        if (!grid) return [];
        return Array.from(grid.querySelectorAll('.welcome-nav-card')).filter(function (c) {
            var id = _idTarjeta(c);
            return id && !(window._seccionOculta && window._seccionOculta(id));
        });
    }

    function aplicar() {
        var grid = document.getElementById('welcomeGrid');
        if (!grid) return;
        var cfg = _config();
        var cards = _tarjetas();
        if (cfg.orden.length) {
            cards.sort(function (a, b) {
                var ia = cfg.orden.indexOf(_idTarjeta(a));
                var ib = cfg.orden.indexOf(_idTarjeta(b));
                if (ia === -1) ia = 999;
                if (ib === -1) ib = 999;
                return ia - ib;
            });
            cards.forEach(function (c) { grid.appendChild(c); });
        }
        cards.forEach(function (c) {
            var oculta = cfg.ocultas.indexOf(_idTarjeta(c)) !== -1;
            c.style.display = (!editando && oculta) ? 'none' : '';
            c.style.opacity = (editando && oculta) ? '0.35' : '';
            c.style.filter = (editando && oculta) ? 'grayscale(0.85)' : '';
            c.style.outline = (editando && oculta) ? '2px dashed rgba(148,163,184,0.55)' : '';
            var ojo = c.querySelector('.hub-ojo');
            if (ojo) {
                ojo.style.display = editando ? 'flex' : 'none';
                ojo.querySelector('.material-symbols-rounded').textContent = oculta ? 'visibility_off' : 'visibility';
            }
            var asa = c.querySelector('.hub-asa');
            if (asa) asa.style.display = editando ? 'flex' : 'none';
        });
        var btn = document.getElementById('hubEditarBtn');
        if (btn) {
            var welcome = document.getElementById('welcome-screen');
            var enHub = !welcome || (welcome.style.display !== 'none' && welcome.offsetParent !== null) || welcome.classList.contains('visible');
            btn.style.display = enHub ? 'inline-flex' : 'none';
            btn.innerHTML = editando
                ? '<span class="material-symbols-rounded" style="font-size:18px;">check</span><span class="hub-editar-texto">Listo</span>'
                : '<span class="material-symbols-rounded" style="font-size:17px;">edit</span><span class="hub-editar-texto">Editar</span>';
            btn.classList.toggle('hub-editando', editando);
        }
        var ayuda = document.getElementById('hubEditarAyuda');
        if (ayuda) ayuda.style.display = editando ? 'block' : 'none';
    }
    window._hubAplicarOrden = aplicar;
    window._hubSetConfig = function (cfg) {
        if (cfg && typeof cfg === 'object') {
            window._hubConfig = cfg;
            try { localStorage.setItem('_hubConfig', JSON.stringify(_config())); } catch (e) {}
        }
        aplicar();
    };

    function _registrarOrdenActual() {
        _config().orden = _tarjetas().map(_idTarjeta);
    }

    function _decorar(card) {
        if (card._hubDecorada) return;
        card._hubDecorada = true;
        card.style.position = 'relative';
        var ojo = document.createElement('span');
        ojo.className = 'hub-ojo';
        ojo.title = 'Mostrar u ocultar esta sección';
        ojo.style.cssText = 'position:absolute;top:8px;right:8px;width:34px;height:34px;border-radius:10px;background:rgba(15,23,42,0.75);border:1px solid rgba(148,163,184,0.35);display:none;align-items:center;justify-content:center;color:#e2e8f0;z-index:5;cursor:pointer;';
        ojo.innerHTML = '<span class="material-symbols-rounded" style="font-size:19px;">visibility</span>';
        ojo.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
        ojo.addEventListener('click', function (e) {
            e.stopPropagation();
            e.preventDefault();
            var cfg = _config();
            var id = _idTarjeta(card);
            var i = cfg.ocultas.indexOf(id);
            if (i === -1) cfg.ocultas.push(id); else cfg.ocultas.splice(i, 1);
            _registrarOrdenActual();
            _guardar();
            aplicar();
        });
        card.appendChild(ojo);
        var asa = document.createElement('span');
        asa.className = 'hub-asa';
        asa.title = 'Arrastra para reordenar';
        asa.style.cssText = 'position:absolute;bottom:8px;right:8px;width:34px;height:34px;border-radius:10px;background:rgba(15,23,42,0.75);border:1px solid rgba(148,163,184,0.35);display:none;align-items:center;justify-content:center;color:#94a3b8;z-index:5;cursor:grab;touch-action:none;';
        asa.innerHTML = '<span class="material-symbols-rounded" style="font-size:19px;">drag_indicator</span>';
        card.appendChild(asa);
        // Arrastre con puntero (ratón y táctil): la tarjeta flota
        // siguiendo al puntero y un hueco marca dónde caerá. El índice
        // destino se calcula por geometría (centros en orden de lectura),
        // así el orden guardado es exactamente el visual al soltar.
        asa.addEventListener('pointerdown', function (e) {
            e.stopPropagation();
            e.preventDefault();
            var grid = document.getElementById('welcomeGrid');
            var rect = card.getBoundingClientRect();
            var hueco = document.createElement('div');
            hueco.className = 'hub-hueco';
            hueco.style.cssText = 'width:' + rect.width + 'px;height:' + rect.height + 'px;border-radius:18px;border:2px dashed rgba(148,163,184,0.45);background:rgba(148,163,184,0.08);box-sizing:border-box;';
            grid.insertBefore(hueco, card);
            var estiloPrevio = card.getAttribute('style') || '';
            card.style.position = 'fixed';
            card.style.left = rect.left + 'px';
            card.style.top = rect.top + 'px';
            card.style.width = rect.width + 'px';
            card.style.height = rect.height + 'px';
            card.style.margin = '0';
            card.style.zIndex = '100';
            card.style.pointerEvents = 'none';
            card.style.boxShadow = '0 18px 40px rgba(0,0,0,0.55)';
            card.style.opacity = '0.95';
            var x0 = e.clientX, y0 = e.clientY;
            card.style.willChange = 'transform';
            try { asa.setPointerCapture(e.pointerId); } catch (err) {}
            // Fluidez: transform por rAF y geometría cacheada; solo se
            // recalcula cuando el hueco cambia de sitio. Las tarjetas que
            // se apartan se animan con FLIP (transform, sin layout).
            var centros = null, pendiente = null, raf = 0;
            var medir = function () {
                centros = _tarjetas().filter(function (c) { return c !== card; }).map(function (c) {
                    var r = c.getBoundingClientRect();
                    return { el: c, cx: r.left + r.width / 2, cy: r.top + r.height / 2, h: r.height };
                });
            };
            medir();
            var moverHueco = function (destino) {
                var antes = centros.map(function (o) { var r = o.el.getBoundingClientRect(); return { el: o.el, x: r.left, y: r.top }; });
                if (destino) grid.insertBefore(hueco, destino); else grid.appendChild(hueco);
                antes.forEach(function (o) {
                    var r = o.el.getBoundingClientRect();
                    var dx = o.x - r.left, dy = o.y - r.top;
                    if (!dx && !dy) return;
                    o.el.style.transition = 'none';
                    o.el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
                    requestAnimationFrame(function () {
                        o.el.style.transition = 'transform 0.22s cubic-bezier(0.22,1,0.36,1)';
                        o.el.style.transform = '';
                        setTimeout(function () { o.el.style.transition = ''; }, 240);
                    });
                });
                medir();
            };
            var mover = function (ev) {
                pendiente = { x: ev.clientX, y: ev.clientY };
                if (raf) return;
                raf = requestAnimationFrame(function () {
                    raf = 0;
                    if (!pendiente) return;
                    var px = pendiente.x, py = pendiente.y; pendiente = null;
                    card.style.transform = 'translate3d(' + (px - x0) + 'px,' + (py - y0) + 'px,0) scale(1.03)';
                    var destino = null;
                    for (var i = 0; i < centros.length; i++) {
                        var o = centros[i];
                        var mismaFila = Math.abs(py - o.cy) <= o.h / 2;
                        if (py < o.cy - o.h / 2 || (mismaFila && px < o.cx)) { destino = o.el; break; }
                    }
                    if (destino) { if (hueco.nextSibling !== destino) moverHueco(destino); }
                    else if (grid.lastElementChild !== hueco) moverHueco(null);
                });
            };
            var soltar = function () {
                if (raf) cancelAnimationFrame(raf);
                asa.removeEventListener('pointermove', mover);
                asa.removeEventListener('pointerup', soltar);
                asa.removeEventListener('pointercancel', soltar);
                grid.insertBefore(card, hueco);
                hueco.remove();
                card.setAttribute('style', estiloPrevio);
                card.style.position = 'relative';
                _registrarOrdenActual();
                _guardar();
                aplicar();
            };
            asa.addEventListener('pointermove', mover);
            asa.addEventListener('pointerup', soltar);
            asa.addEventListener('pointercancel', soltar);
        });
        // En modo edición, tocar la tarjeta no navega.
        card.addEventListener('click', function (e) {
            if (e.target.closest && e.target.closest('.hub-ojo,.hub-asa')) return;
            if (editando) { e.stopPropagation(); e.preventDefault(); }
        }, true);
        // Pulsación larga para entrar en modo edición.
        var temporizador = null;
        card.addEventListener('pointerdown', function () {
            if (editando) return;
            temporizador = setTimeout(function () { _setEditando(true); }, 600);
        });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
            card.addEventListener(ev, function () { clearTimeout(temporizador); });
        });
    }

    function _setEditando(valor) {
        editando = valor;
        if (editando && navigator.vibrate) navigator.vibrate(30);
        aplicar();
    }

    function _iniciar() {
        var grid = document.getElementById('welcomeGrid');
        if (!grid || document.getElementById('hubEditarBtn')) { aplicar(); return; }
        var estilo = document.createElement('style');
        estilo.textContent =
            '#hubEditarBtn{position:fixed;right:18px;bottom:22px;z-index:60;width:42px;height:42px;padding:0 0 0 11px;box-sizing:border-box;border-radius:999px;border:1px solid rgba(148,163,184,0.3);background:rgba(30,41,59,0.55);color:#94a3b8;display:inline-flex;align-items:center;justify-content:flex-start;cursor:pointer;font-family:inherit;font-size:13px;font-weight:700;opacity:0.55;overflow:hidden;white-space:nowrap;transition:width 0.3s cubic-bezier(0.22,1,0.36,1),opacity 0.25s ease,background-color 0.25s ease,color 0.25s ease;}' +
            '#hubEditarBtn .material-symbols-rounded{flex:0 0 auto;}' +
            '#hubEditarBtn .hub-editar-texto{margin-left:7px;opacity:0;transform:translateX(-4px);transition:opacity 0.18s ease 0.08s,transform 0.25s cubic-bezier(0.22,1,0.36,1) 0.05s;pointer-events:none;}' +
            '@media (hover:hover){#hubEditarBtn:hover{width:88px;opacity:1;background:rgba(30,41,59,0.9);color:#e2e8f0;}#hubEditarBtn:hover .hub-editar-texto{opacity:1;transform:translateX(0);}}' +
            '#hubEditarBtn.hub-editando{width:88px;opacity:1;background:rgba(30,41,59,0.9);color:#e2e8f0;}' +
            '#hubEditarBtn.hub-editando .hub-editar-texto{opacity:1;transform:translateX(0);}';
        document.head.appendChild(estilo);
        var barra = document.createElement('div');
        barra.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:8px;margin:0 0 14px;';
        barra.innerHTML =
            '<button type="button" id="hubEditarBtn" title="Editar el orden de las secciones"></button>' +
            '<div id="hubEditarAyuda" style="display:none;color:#94a3b8;font-size:12.5px;text-align:center;max-width:420px;line-height:1.5;">Arrastra con el asa para reordenar y usa el ojo para mostrar u ocultar secciones. El orden queda fijo donde lo dejes.</div>';
        grid.parentNode.insertBefore(barra, grid);
        document.getElementById('hubEditarBtn').addEventListener('click', function () {
            _setEditando(!editando);
        });
        _tarjetas().forEach(_decorar);
        var welcome = document.getElementById('welcome-screen');
        if (welcome && window.MutationObserver) {
            new MutationObserver(function () { aplicar(); }).observe(welcome, { attributes: true, attributeFilter: ['style', 'class'] });
        }
        aplicar();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', _iniciar);
    } else {
        _iniciar();
    }
})();
