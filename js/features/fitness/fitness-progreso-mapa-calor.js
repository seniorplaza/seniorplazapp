// Mapa de calor anual de entrenos (Progreso) — diseño del espacio
// «Sugerencias para mi app»: últimas 52 semanas, verde #10b981 por
// intensidad (duración; si no hay duración, ejercicios completados).
(function () {
    'use strict';
    var COLORES = ['rgba(51,65,85,0.55)', 'rgba(16,185,129,0.35)', 'rgba(16,185,129,0.65)', '#10b981'];
    var MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
    var _firma = '';

    function clave(d) {
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    function lunesDe(d) {
        var x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
        x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
        return x;
    }
    function completados(s) {
        var n = 0;
        if (s && s.cards) ['pecho','espalda','brazo','pierna','cardio'].forEach(function (p) {
            (s.cards[p] || []).forEach(function (c) { if (c && c.completado) n++; });
        });
        return n;
    }
    // 0 sin entreno; 1 corto (<30 min o ≤3 ejercicios); 2 medio (<60 o ≤6); 3 largo.
    function nivel(s) {
        if (!s) return 0;
        var ej = completados(s) || parseInt(s.ejercicios || 0, 10) || 0;
        var mins = (parseInt(s.tiempo || 0, 10) || 0) / 60;
        if (ej <= 0 && mins <= 0) return 0;
        if (mins > 0) return mins < 30 ? 1 : (mins < 60 ? 2 : 3);
        return ej <= 3 ? 1 : (ej <= 6 ? 2 : 3);
    }
    function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }

    function render() {
        var host = document.getElementById('progreso-mapa-calor');
        if (!host) return;
        var sesiones = window._gymSesionesHistorial || {};
        var hoy = new Date(); hoy.setHours(12, 0, 0, 0);
        var lunesActual = lunesDe(hoy);
        var inicio = new Date(lunesActual); inicio.setDate(inicio.getDate() - 51 * 7);

        var esNativo = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
        var mostrarNumeros = !esNativo && window.innerWidth > 640;
        var dias = 0, esteMes = 0, celdas = '';
        for (var w = 0; w < 52; w++) {
            var numSemana = 52 - w;
            celdas += '<div style="flex:1;display:flex;flex-direction:column;gap:2px;min-width:0;">'
                + (mostrarNumeros ? '<div data-semana-numero aria-hidden="true" style="height:12px;line-height:12px;text-align:center;font-size:8px;font-weight:' + (numSemana === 1 ? '800' : '600') + ';color:' + (numSemana === 1 ? '#10b981' : '#64748b') + ';">' + numSemana + '</div>' : '');
            for (var d = 0; d < 7; d++) {
                var fecha = new Date(inicio); fecha.setDate(inicio.getDate() + w * 7 + d);
                var k = clave(fecha), futuro = fecha > hoy;
                var nv = futuro ? 0 : nivel(sesiones[k]);
                if (nv > 0) {
                    dias++;
                    if (fecha.getFullYear() === hoy.getFullYear() && fecha.getMonth() === hoy.getMonth()) esteMes++;
                }
                var etiqueta = fecha.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
                var detalle = nv > 0 ? ' — entreno' : ' — sin entreno';
                celdas += '<button type="button" data-fecha="' + k + '" data-nivel="' + nv + '" title="' + esc(etiqueta + detalle) + '" aria-label="' + esc(etiqueta + detalle) + '"'
                    + ' style="aspect-ratio:1;width:100%;border:none;padding:0;border-radius:2px;cursor:' + (nv > 0 ? 'pointer' : 'default') + ';background:' + (futuro ? 'rgba(51,65,85,0.18)' : COLORES[nv]) + ';"></button>';
            }
            celdas += '</div>';
        }

        // Mejor racha: semanas seguidas con al menos un entreno (todo el historial).
        var semanas = {};
        Object.keys(sesiones).forEach(function (k) {
            if (nivel(sesiones[k]) <= 0) return;
            var p = k.split('-'); if (p.length !== 3) return;
            semanas[clave(lunesDe(new Date(+p[0], +p[1] - 1, +p[2], 12)))] = true;
        });
        var racha = 0, mejor = 0, cursor = null;
        Object.keys(semanas).sort().forEach(function (k) {
            var p = k.split('-'), t = new Date(+p[0], +p[1] - 1, +p[2], 12).getTime();
            racha = (cursor !== null && t - cursor === 7 * 86400000) ? racha + 1 : 1;
            if (racha > mejor) mejor = racha;
            cursor = t;
        });

        var leyenda = COLORES.map(function (c) {
            return '<span style="width:10px;height:10px;border-radius:3px;background:' + c + ';display:inline-block;"></span>';
        }).join('');
        function fila(icono, color, titulo, sub, valor) {
            return '<div style="display:flex;align-items:center;gap:12px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:10px 12px;">'
                + '<div style="width:36px;height:36px;border-radius:11px;background:' + color + '26;display:flex;align-items:center;justify-content:center;flex-shrink:0;">'
                + '<span class="material-symbols-rounded" style="font-size:20px;color:' + color + ';">' + icono + '</span></div>'
                + '<div style="flex:1;min-width:0;"><div style="color:#fff;font-size:13px;font-weight:700;">' + titulo + '</div>'
                + '<div style="color:#94a3b8;font-size:11px;">' + sub + '</div></div>'
                + '<div style="color:#fff;font-size:13px;font-weight:800;white-space:nowrap;">' + valor + '</div></div>';
        }

        host.innerHTML =
            '<h3 style="color:#fff;font-size:21px;font-weight:800;margin:0 0 12px;">Tu año de entrenos</h3>'
            + '<div style="background:linear-gradient(135deg,#1e293b 0%,#0f172a 100%);border:1px solid rgba(16,185,129,0.3);border-radius:24px;padding:16px;">'
            + '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:12px;">'
            + '<span style="color:#10b981;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;">Últimas 52 semanas</span>'
            + '<span style="color:#fff;font-size:15px;font-weight:800;white-space:nowrap;">' + dias + (dias === 1 ? ' día' : ' días') + '</span></div>'
            + '<div style="display:flex;gap:2px;">' + celdas + '</div>'
            + '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;color:#64748b;font-size:10px;font-weight:600;">'
            + '<span>' + MESES[inicio.getMonth()] + '</span>'
            + '<span style="display:flex;align-items:center;gap:4px;">Menos ' + leyenda + ' Más</span>'
            + '<span>' + MESES[hoy.getMonth()] + '</span></div></div>'
            + '<div style="display:flex;flex-direction:column;gap:12px;margin-top:12px;">'
            + fila('local_fire_department', '#f59e0b', 'Mejor racha', 'Semanas seguidas entrenando', mejor + (mejor === 1 ? ' semana' : ' semanas'))
            + fila('fitness_center', '#10b981', 'Este mes', 'Sesiones registradas', String(esteMes))
            + '</div>';
        _firma = firma(sesiones);
    }
    function firma(sesiones) {
        return Object.keys(sesiones).sort().map(function (k) {
            var s = sesiones[k] || {};
            return k + ':' + (s.tiempo || 0) + ':' + completados(s);
        }).join('|');
    }

    document.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('#progreso-mapa-calor button[data-fecha]');
        if (!b || b.dataset.nivel === '0') return;
        if (typeof window.showTab === 'function') window.showTab('fitness-gimnasio', null);
        setTimeout(function () {
            if (typeof window._gymIrAFechaKey === 'function') window._gymIrAFechaKey(b.dataset.fecha);
        }, 80);
    });

    function vigilar() {
        var sec = document.getElementById('fitness-progreso');
        if (!sec) return;
        render();
        new MutationObserver(function () {
            if (sec.classList.contains('active')) render();
        }).observe(sec, { attributes: true, attributeFilter: ['class'] });
        // Los datos pueden llegar después (nube): repinta si cambian estando visible.
        setInterval(function () {
            if (sec.classList.contains('active') && firma(window._gymSesionesHistorial || {}) !== _firma) render();
        }, 2000);
    }
    var _resizeTimer = null;
    window.addEventListener('resize', function () {
        clearTimeout(_resizeTimer);
        _resizeTimer = setTimeout(function () {
            var sec = document.getElementById('fitness-progreso');
            if (sec && sec.classList.contains('active')) render();
        }, 150);
    });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', vigilar);
    else vigilar();
    window._renderMapaCalorEntrenos = render;
})();
