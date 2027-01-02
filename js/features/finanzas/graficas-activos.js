// Gráficas de evolución de saldo por cuenta/inversión (Mis Activos).
// Botón de ojo en cada tarjeta que despliega una gráfica SVG ligera
// (línea con relleno degradado) con vistas diaria/semanal/mensual/anual.
//
// Historial: cada tarjeta guarda card._historialSaldos = [{fecha, saldo}]
// y _serializarDatos() lo persiste en el snapshot (cuentas/inversiones),
// así que viaja con la copia de seguridad y la sincronización Supabase.
// Se registra un punto cada vez que cambia el saldo (edición manual,
// operaciones, traspasos: todas esas vías disparan 'input' en el campo).
// Si aún no hay historial, se reconstruye hacia atrás desde el saldo
// actual usando las operaciones fechadas ya guardadas (finanzasData);
// si tampoco hay operaciones, la gráfica empieza hoy.
(function () {
    'use strict';

    var LISTAS = ['listaCuentas', 'listaInversiones'];
    var VISTAS = [
        { id: 'diaria', label: 'Diario' },
        { id: 'semanal', label: 'Semanal' },
        { id: 'mensual', label: 'Mensual' },
        { id: 'anual', label: 'Anual' }
    ];

    function _parse(v) {
        if (typeof parseMoneyInput === 'function') return parseMoneyInput(v) || 0;
        return parseFloat(String(v || '').replace(/\./g, '').replace(',', '.')) || 0;
    }
    function _fmt(v) {
        return v.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
    }
    function _fmtCorto(v) {
        return v.toLocaleString('es-ES', { maximumFractionDigits: 0 }) + ' €';
    }
    function _nombre(card) {
        var el = card.querySelector('.cuenta-nombre-texto');
        if (el) return el.textContent.trim();
        var inp = card.querySelector('input[type="text"]:not(.cuenta-saldo-input)');
        return inp ? inp.value.trim() : '';
    }
    function _saldo(card) {
        var inp = card.querySelector('.cuenta-saldo-input');
        return inp ? _parse(inp.value) : 0;
    }
    function _historial(card) {
        if (!Array.isArray(card._historialSaldos)) card._historialSaldos = [];
        return card._historialSaldos;
    }

    // --- Reconstrucción del pasado desde operaciones fechadas ---
    function _diffOperacion(op, card, listaId) {
        var nombre = _nombre(card);
        var cards = Array.from(document.querySelectorAll('#' + listaId + ' .card-input-group'));
        var idx = cards.indexOf(card);
        var amount = Math.abs(Number(op.amount) || 0);
        if (!amount && op.type !== 'ADJUST') return null;
        if (op.type === 'ADJUST') {
            if (op.accountName ? op.accountName !== nombre : op.accountId !== idx) return null;
            return Number(op.adjustDiff) || 0;
        }
        if (op.type === 'TRANSFER') {
            if (op.fromAccountName === nombre) return -amount;
            if (op.toAccountName === nombre) return amount;
            return null;
        }
        if (op.type === 'INCOME' || op.type === 'EXPENSE') {
            var coincide = op.accountName ? op.accountName === nombre : op.accountId === idx;
            if (!coincide) return null;
            return op.type === 'INCOME' ? amount : -amount;
        }
        return null;
    }

    function _sembrarHistorial(card, listaId) {
        var hist = _historial(card);
        if (hist.length > 0 || card._historialSembrado) return;
        card._historialSembrado = true;
        var ops = (window.finanzasData && Array.isArray(window.finanzasData.operaciones))
            ? window.finanzasData.operaciones : [];
        var movs = [];
        ops.forEach(function (op) {
            var fecha = new Date(op.date || op.createdAt);
            if (isNaN(fecha)) return;
            var diff = _diffOperacion(op, card, listaId);
            if (diff === null || diff === 0) return;
            movs.push({ fecha: fecha, diff: diff });
        });
        movs.sort(function (a, b) { return a.fecha - b.fecha; });
        var saldoActual = _saldo(card);
        if (movs.length === 0) {
            hist.push({ fecha: new Date().toISOString(), saldo: saldoActual });
            return;
        }
        // Hacia atrás desde el saldo actual: saldo tras cada operación.
        var saldo = saldoActual;
        var puntos = [{ fecha: new Date().toISOString(), saldo: saldoActual }];
        for (var i = movs.length - 1; i >= 0; i--) {
            puntos.push({ fecha: movs[i].fecha.toISOString(), saldo: saldo });
            saldo -= movs[i].diff;
        }
        puntos.push({ fecha: new Date(movs[0].fecha.getTime() - 60000).toISOString(), saldo: saldo });
        puntos.reverse();
        card._historialSaldos = puntos;
        // SEGURIDAD DE DATOS: la siembra es solo en memoria. Nunca se
        // llama a guardarDatos() desde aquí: si la sincronización aún
        // no hubiera traído los datos reales, un guardado automático
        // podría serializar un estado incompleto. El historial se
        // persistirá en el primer guardado normal de David.
    }

    function _registrarSaldo(card) {
        var hist = _historial(card);
        var saldo = _saldo(card);
        var ultimo = hist[hist.length - 1];
        if (ultimo && Math.abs(ultimo.saldo - saldo) < 0.005) return;
        hist.push({ fecha: new Date().toISOString(), saldo: saldo });
        if (hist.length > 2000) card._historialSaldos = hist.slice(-2000);
    }

    // --- Agrupación por vista ---
    function _inicioBucket(fecha, vista) {
        var d = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
        if (vista === 'semanal') {
            var dia = (d.getDay() + 6) % 7; // lunes = 0
            d.setDate(d.getDate() - dia);
        } else if (vista === 'mensual') {
            d = new Date(fecha.getFullYear(), fecha.getMonth(), 1);
        } else if (vista === 'anual') {
            d = new Date(fecha.getFullYear(), 0, 1);
        }
        return d;
    }
    function _sumarBucket(fecha, vista, n) {
        var d = new Date(fecha);
        if (vista === 'diaria') d.setDate(d.getDate() + n);
        else if (vista === 'semanal') d.setDate(d.getDate() + 7 * n);
        else if (vista === 'mensual') d.setMonth(d.getMonth() + n);
        else d.setFullYear(d.getFullYear() + n);
        return d;
    }
    // Periodo visible por vista: Diario = últimos 7 días (punto por día),
    // Semanal = últimas 5 semanas (punto por semana), Mensual = últimos
    // 12 meses (punto por mes), Anual = todo el historial (punto por mes).
    var NUM_BUCKETS = { diaria: 7, semanal: 5, mensual: 12, anual: 0 };

    // Devuelve [{fecha, saldo}] con el último saldo conocido de cada
    // periodo (arrastrado si un periodo no tiene cambios).
    function agrupar(hist, vista, ahora) {
        ahora = ahora || new Date();
        var puntos = hist
            .map(function (p) { return { fecha: new Date(p.fecha), saldo: Number(p.saldo) || 0 }; })
            .filter(function (p) { return !isNaN(p.fecha); })
            .sort(function (a, b) { return a.fecha - b.fecha; });
        if (puntos.length === 0) return [];
        // Anual: todo el historial, un punto por mes (así nunca se dice
        // «empieza hoy» si hay historial reconstruido de meses/años).
        var vistaBucket = vista === 'anual' ? 'mensual' : vista;
        var n = NUM_BUCKETS[vista] || 7;
        var fin = _inicioBucket(ahora, vistaBucket);
        var primerBucket = _inicioBucket(puntos[0].fecha, vistaBucket);
        var inicio = vista === 'anual' ? primerBucket : _sumarBucket(fin, vistaBucket, -(n - 1));
        // No mostrar periodos anteriores al primer dato.
        if (primerBucket > inicio) inicio = primerBucket;
        var resultado = [];
        var idx = 0;
        var saldoConocido = null;
        for (var b = new Date(inicio); b <= fin; b = _sumarBucket(b, vistaBucket, 1)) {
            var siguiente = _sumarBucket(b, vistaBucket, 1);
            while (idx < puntos.length && puntos[idx].fecha < siguiente) {
                saldoConocido = puntos[idx].saldo;
                idx++;
            }
            if (saldoConocido !== null) resultado.push({ fecha: new Date(b), saldo: saldoConocido });
        }
        return resultado;
    }

    function _etiquetaFecha(fecha, vista) {
        if (vista === 'anual') return fecha.toLocaleDateString('es-ES', { month: 'short', year: '2-digit' });
        if (vista === 'mensual') return fecha.toLocaleDateString('es-ES', { month: 'short', year: '2-digit' });
        return fecha.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
    }

    function _svgGrafica(serie, vista) {
        var W = 320, H = 110, PAD_X = 6, PAD_TOP = 10, PAD_BOTTOM = 8;
        var saldos = serie.map(function (p) { return p.saldo; });
        var min = Math.min.apply(null, saldos);
        var max = Math.max.apply(null, saldos);
        if (max - min < 1) { max += 0.5; min -= 0.5; }
        var margen = (max - min) * 0.12;
        max += margen; min -= margen;
        var x = function (i) { return PAD_X + (W - PAD_X * 2) * (serie.length === 1 ? 0.5 : i / (serie.length - 1)); };
        var y = function (v) { return PAD_TOP + (H - PAD_TOP - PAD_BOTTOM) * (1 - (v - min) / (max - min)); };
        var sube = serie[serie.length - 1].saldo >= serie[0].saldo;
        var color = sube ? '#10b981' : '#f43f5e';
        var gid = 'gradGrafica_' + Math.random().toString(36).slice(2, 9);
        var linea = serie.map(function (p, i) { return x(i).toFixed(1) + ',' + y(p.saldo).toFixed(1); }).join(' ');
        var area = 'M' + x(0).toFixed(1) + ',' + y(serie[0].saldo).toFixed(1) +
            serie.map(function (p, i) { return ' L' + x(i).toFixed(1) + ',' + y(p.saldo).toFixed(1); }).join('') +
            ' L' + x(serie.length - 1).toFixed(1) + ',' + (H - PAD_BOTTOM) +
            ' L' + x(0).toFixed(1) + ',' + (H - PAD_BOTTOM) + ' Z';
        var ultimo = serie[serie.length - 1];
        return '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block;" role="img" aria-label="Gráfica de evolución del saldo">' +
            '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0%" stop-color="' + color + '" stop-opacity="0.35"/>' +
            '<stop offset="100%" stop-color="' + color + '" stop-opacity="0.02"/>' +
            '</linearGradient></defs>' +
            '<path d="' + area + '" fill="url(#' + gid + ')"/>' +
            '<polyline points="' + linea + '" fill="none" stroke="' + color + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
            '<circle cx="' + x(serie.length - 1).toFixed(1) + '" cy="' + y(ultimo.saldo).toFixed(1) + '" r="4" fill="' + color + '" stroke="#0f172a" stroke-width="2"/>' +
            '</svg>';
    }

    function _pintarPanel(card, listaId) {
        var panel = card.querySelector('.grafica-activo-panel');
        if (!panel) return;
        var vista = card._graficaVista || 'mensual';
        _sembrarHistorial(card, listaId);
        var serie = agrupar(_historial(card), vista);
        var saldoActual = _saldo(card);
        var botones = VISTAS.map(function (v) {
            var activa = v.id === vista;
            return '<button type="button" data-vista="' + v.id + '" class="grafica-vista-btn" style="flex:1;padding:6px 0;border-radius:9px;border:1px solid ' +
                (activa ? 'rgba(16,185,129,0.5)' : 'rgba(148,163,184,0.18)') + ';background:' +
                (activa ? 'rgba(16,185,129,0.16)' : 'rgba(15,23,42,0.45)') + ';color:' +
                (activa ? '#34d399' : '#94a3b8') + ';font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;">' + v.label + '</button>';
        }).join('');
        var cuerpo;
        if (serie.length < 2) {
            cuerpo = '<div style="color:#94a3b8;font-size:13px;line-height:1.5;padding:14px 2px 6px;">' +
                'Tu gráfica empieza hoy con <strong style="color:#e2e8f0;">' + _fmt(saldoActual) + '</strong>. ' +
                'Cada vez que actualices el saldo se irá dibujando cómo avanza tu dinero.</div>';
        } else {
            var primero = serie[0], ultimo = serie[serie.length - 1];
            var variacion = ultimo.saldo - primero.saldo;
            var pct = primero.saldo !== 0 ? (variacion / Math.abs(primero.saldo)) * 100 : 0;
            var sube = variacion >= 0;
            var color = sube ? '#34d399' : '#fb7185';
            var flecha = sube ? '↗' : '↘';
            var signo = variacion > 0 ? '+' : '';
            cuerpo =
                '<div style="display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap;">' +
                '<div style="font-family:Manrope,sans-serif;font-weight:800;font-size:26px;color:#f8fafc;">' + _fmt(saldoActual) + '</div>' +
                '<div style="color:' + color + ';font-size:13px;font-weight:700;">' + flecha + ' ' + signo + _fmt(variacion) +
                ' (' + signo + pct.toLocaleString('es-ES', { maximumFractionDigits: 1 }) + '%)</div></div>' +
                _svgGrafica(serie, vista) +
                '<div style="display:flex;justify-content:space-between;color:#64748b;font-size:11px;font-weight:600;">' +
                '<span>' + _etiquetaFecha(primero.fecha, vista) + ' · ' + _fmtCorto(primero.saldo) + '</span>' +
                '<span>' + _etiquetaFecha(ultimo.fecha, vista) + ' · ' + _fmtCorto(ultimo.saldo) + '</span></div>';
        }
        panel.innerHTML =
            '<div style="margin-top:12px;background:linear-gradient(160deg,rgba(30,41,59,0.85),rgba(15,23,42,0.9));border:1px solid rgba(148,163,184,0.16);border-radius:16px;padding:14px;">' +
            '<div style="color:#34d399;font-size:10px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;margin-bottom:8px;">Evolución del saldo</div>' +
            cuerpo +
            '<div style="display:flex;gap:6px;margin-top:12px;">' + botones + '</div></div>';
        panel.querySelectorAll('.grafica-vista-btn').forEach(function (btn) {
            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                card._graficaVista = btn.dataset.vista;
                _pintarPanel(card, listaId);
            });
        });
    }

    function _decorarCard(card, listaId) {
        if (card._graficaDecorada) return;
        var fila = card.firstElementChild;
        if (!fila) return;
        card._graficaDecorada = true;
        var ojo = document.createElement('button');
        ojo.type = 'button';
        ojo.className = 'btn-ojo-grafica';
        ojo.title = 'Ver gráfica de evolución';
        ojo.setAttribute('aria-label', 'Ver gráfica de evolución del saldo');
        ojo.style.cssText = 'background:none;border:none;cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center;padding:6px;color:#64748b;';
        ojo.innerHTML = '<span class="material-symbols-rounded" style="font-size:22px;">visibility</span>';
        var menu = fila.querySelector('.btn-menu-card-wrapper');
        if (menu) fila.insertBefore(ojo, menu); else fila.appendChild(ojo);
        var panel = document.createElement('div');
        panel.className = 'grafica-activo-panel';
        panel.style.display = 'none';
        card.appendChild(panel);
        ojo.addEventListener('click', function (e) {
            e.stopPropagation();
            var abierto = panel.style.display !== 'none';
            if (!abierto) {
                // Acordeón exclusivo: nunca dos gráficas a la vez.
                document.querySelectorAll('.grafica-activo-panel').forEach(function (p) {
                    if (p !== panel) p.style.display = 'none';
                });
                document.querySelectorAll('.btn-ojo-grafica').forEach(function (o) {
                    if (o !== ojo) {
                        o.style.color = '#64748b';
                        var ic = o.querySelector('.material-symbols-rounded');
                        if (ic) ic.textContent = 'visibility';
                    }
                });
            }
            panel.style.display = abierto ? 'none' : 'block';
            ojo.style.color = abierto ? '#64748b' : '#34d399';
            ojo.querySelector('.material-symbols-rounded').textContent = abierto ? 'visibility' : 'visibility_off';
            if (!abierto) _pintarPanel(card, listaId);
        });
        // Registrar cambios de saldo (manual, operaciones, traspasos).
        var input = card.querySelector('.cuenta-saldo-input');
        if (input) {
            var temporizador = null;
            input.addEventListener('input', function () {
                clearTimeout(temporizador);
                temporizador = setTimeout(function () {
                    _sembrarHistorial(card, listaId);
                    _registrarSaldo(card);
                    if (panel.style.display !== 'none') _pintarPanel(card, listaId);
                }, 1200);
            });
        }
    }

    function _decorarTodas() {
        LISTAS.forEach(function (listaId) {
            document.querySelectorAll('#' + listaId + ' .card-input-group').forEach(function (card) {
                _decorarCard(card, listaId);
            });
        });
    }

    function _iniciar() {
        _decorarTodas();
        LISTAS.forEach(function (listaId) {
            var lista = document.getElementById(listaId);
            if (!lista) return;
            new MutationObserver(function () { _decorarTodas(); })
                .observe(lista, { childList: true });
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', _iniciar);
    } else {
        _iniciar();
    }

    // Para pruebas en local.
    window._graficasActivos = { agrupar: agrupar };
})();
