// Inversiones que se actualizan solas: cada inversión de Mis Activos
// puede guardar cantidad (participaciones/acciones) y ticker; al abrir
// la app se consulta el precio (Yahoo Finance) y se recalcula el valor
// en euros (conversión USD->EUR de Frankfurter si hace falta).
// La edición manual del valor sigue funcionando como respaldo: si no
// hay conexión o el precio falla, se queda el último valor conocido.
// Nota: Yahoo no envía cabeceras CORS, así que en algunos navegadores
// la consulta puede fallar; en ese caso se avisa y no se toca el valor.
(function () {
    'use strict';

    function _fmt(v) {
        return v.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
    }
    function _cfg(card) {
        if (!card._inversionAuto || typeof card._inversionAuto !== 'object') card._inversionAuto = {};
        return card._inversionAuto;
    }

    function _precioYahoo(ticker) {
        var url = 'https://query1.finance.yahoo.com/v8/finance/chart/' +
            encodeURIComponent(ticker) + '?range=1d&interval=1d';
        return fetch(url).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        }).then(function (j) {
            var meta = j && j.chart && j.chart.result && j.chart.result[0] && j.chart.result[0].meta;
            if (!meta || !meta.regularMarketPrice) throw new Error('Sin precio');
            return { precio: meta.regularMarketPrice, moneda: meta.currency || 'EUR' };
        });
    }
    function _tipoUsdEur() {
        return fetch('https://api.frankfurter.dev/v1/latest?from=USD&to=EUR')
            .then(function (r) { return r.json(); })
            .then(function (j) {
                if (!j.rates || !j.rates.EUR) throw new Error('Sin tipo de cambio');
                return j.rates.EUR;
            });
    }

    function actualizar(card) {
        var cfg = _cfg(card);
        var estado = card.querySelector('.inv-auto-estado');
        if (!cfg.ticker || !cfg.cantidad) return Promise.resolve(false);
        if (estado) estado.textContent = 'Actualizando precio…';
        return _precioYahoo(cfg.ticker).then(function (p) {
            var convertir = p.moneda === 'USD' ? _tipoUsdEur() : Promise.resolve(1);
            return convertir.then(function (tipo) {
                var precioEur = p.precio * tipo;
                var valor = cfg.cantidad * precioEur;
                cfg.ultimoPrecio = precioEur;
                cfg.ultimaFecha = new Date().toISOString();
                var input = card.querySelector('.cuenta-saldo-input');
                if (input) {
                    input.value = valor.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                    // Dispara el registro en el historial de saldos (gráfica).
                    input.dispatchEvent(new Event('input', { bubbles: true }));
                }
                if (estado) estado.textContent = 'Actualizado: ' + cfg.cantidad + ' × ' + _fmt(precioEur) + ' (' + cfg.ticker + ')';
                if (typeof guardarDatos === 'function') guardarDatos();
                if (typeof calculate === 'function') calculate();
                return true;
            });
        }).catch(function () {
            if (estado) {
                estado.textContent = cfg.ultimaFecha
                    ? 'Sin conexión con el precio · último valor conocido del ' +
                      new Date(cfg.ultimaFecha).toLocaleDateString('es-ES')
                    : 'No se pudo consultar el precio · valor manual';
            }
            return false;
        });
    }

    function _decorar(card) {
        if (card._invAutoDecorada) return;
        card._invAutoDecorada = true;
        var fila = card.firstElementChild;
        if (!fila) return;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.title = 'Actualización automática del valor';
        btn.style.cssText = 'background:none;border:none;cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center;padding:6px;color:#64748b;';
        btn.innerHTML = '<span class="material-symbols-rounded" style="font-size:22px;">sync</span>';
        var menu = fila.querySelector('.btn-menu-card-wrapper');
        if (menu) fila.insertBefore(btn, menu); else fila.appendChild(btn);
        var panel = document.createElement('div');
        panel.className = 'inv-auto-panel';
        panel.style.display = 'none';
        card.appendChild(panel);
        var cfg = _cfg(card);
        panel.innerHTML =
            '<div style="margin-top:12px;background:linear-gradient(160deg,rgba(30,41,59,0.85),rgba(15,23,42,0.9));border:1px solid rgba(96,165,250,0.25);border-radius:16px;padding:14px;">' +
            '<div style="color:#60a5fa;font-size:10px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;margin-bottom:10px;">Valor automático</div>' +
            '<div style="display:flex;gap:10px;flex-wrap:wrap;">' +
            '<label style="flex:1;min-width:120px;color:#94a3b8;font-size:12px;font-weight:700;">Cantidad' +
            '<input class="inv-auto-cantidad" type="text" inputmode="decimal" placeholder="Ej. 13,839592" value="' + (cfg.cantidad || '') + '" style="display:block;width:100%;box-sizing:border-box;margin-top:5px;padding:10px;border-radius:10px;border:1px solid rgba(148,163,184,0.3);background:rgba(15,23,42,0.7);color:#f1f5f9;font-size:14px;text-align:center;"></label>' +
            '<label style="flex:1;min-width:120px;color:#94a3b8;font-size:12px;font-weight:700;">Ticker' +
            '<input class="inv-auto-ticker" type="text" placeholder="TTWO o CSPX.AS" value="' + (cfg.ticker || '') + '" style="display:block;width:100%;box-sizing:border-box;margin-top:5px;padding:10px;border-radius:10px;border:1px solid rgba(148,163,184,0.3);background:rgba(15,23,42,0.7);color:#f1f5f9;font-size:14px;text-transform:uppercase;"></label></div>' +
            '<div style="color:#64748b;font-size:11.5px;line-height:1.55;margin-top:9px;">Take-Two: <strong>TTWO</strong> (dólares, se convierte solo). S&amp;P 500: <strong>CSPX.AS</strong> o <strong>SXR8.DE</strong> (euros). Al abrir la app se recalcula el valor; puedes seguir editándolo a mano cuando quieras.</div>' +
            '<div class="inv-auto-estado" style="color:#94a3b8;font-size:12.5px;font-weight:600;margin-top:9px;min-height:17px;">' +
            (cfg.ultimaFecha ? 'Último valor conocido del ' + new Date(cfg.ultimaFecha).toLocaleDateString('es-ES') : '') + '</div>' +
            '<button type="button" class="inv-auto-guardar" style="width:100%;margin-top:6px;padding:12px;border-radius:13px;border:1px solid rgba(96,165,250,0.5);background:rgba(59,130,246,0.16);color:#60a5fa;font-size:14px;font-weight:800;cursor:pointer;font-family:inherit;">Guardar y actualizar ahora</button></div>';
        btn.addEventListener('click', function (e) {
            e.stopPropagation();
            var abierto = panel.style.display !== 'none';
            panel.style.display = abierto ? 'none' : 'block';
            btn.style.color = abierto ? '#64748b' : '#60a5fa';
        });
        panel.querySelector('.inv-auto-guardar').addEventListener('click', function () {
            var cantidad = parseFloat(panel.querySelector('.inv-auto-cantidad').value.replace(/\./g, '').replace(',', '.'));
            var ticker = panel.querySelector('.inv-auto-ticker').value.trim().toUpperCase();
            cfg.cantidad = isNaN(cantidad) ? null : cantidad;
            cfg.ticker = ticker || null;
            if (typeof guardarDatos === 'function') guardarDatos();
            actualizar(card);
        });
    }

    function _decorarTodas() {
        document.querySelectorAll('#listaInversiones .card-input-group').forEach(_decorar);
    }
    function _iniciar() {
        _decorarTodas();
        var lista = document.getElementById('listaInversiones');
        if (lista) new MutationObserver(_decorarTodas).observe(lista, { childList: true });
        // Actualizar al abrir (espera a que carguen los datos).
        setTimeout(function () {
            document.querySelectorAll('#listaInversiones .card-input-group').forEach(function (card) {
                if (_cfg(card).ticker && _cfg(card).cantidad) actualizar(card);
            });
        }, 3500);
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', _iniciar);
    } else {
        _iniciar();
    }

    window._inversionesAuto = { actualizar: actualizar };
})();
