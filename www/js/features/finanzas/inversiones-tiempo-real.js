// Inversiones en tiempo casi real estilo Trade Republic.
// Fuente: Lang & Schwarz (LS Exchange), precio medio (mid) en euros,
// el mismo mercado que usa Trade Republic. Su endpoint de gráfica
// admite JSONP (callback=), así que funciona en web y APK sin claves
// ni proxies CORS. Intradía por minutos + histórico diario.
// Cantidad y precio medio viven SOLO en el snapshot privado de David
// (inversiones[].inversionAuto); nunca se hardcodean en el repo.
(function () {
    'use strict';

    var RANGOS = [
        { id: 'dia', label: 'Día', labelMovil: '1D' },
        { id: 'semana', label: 'Semana', labelMovil: '1S' },
        { id: 'mes', label: 'Mes', labelMovil: '1M' },
        { id: 'ano', label: 'Año', labelMovil: '1A' },
        { id: 'max', label: 'Máx', labelMovil: 'Máx.' }
    ];
    function esMovil() {
        return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) ||
            window.matchMedia('(max-width: 768px)').matches;
    }
    // ISIN -> instrumentId en Lang & Schwarz (datos públicos del activo).
    var INSTRUMENTOS = {
        'IE00B5BMR087': 42965, // iShares Core S&P 500 UCITS ETF USD Acc
        'US8740541094': 58082  // Take-Two Interactive
    };
    var POLL_MS = 30000;

    function detectarIsin(nombre) {
        var n = String(nombre || '').toLowerCase();
        if (/s\s*&\s*p|s&p|sp500|core s/.test(n)) return 'IE00B5BMR087';
        if (/take[-\s]?two|ttwo/.test(n)) return 'US8740541094';
        return '';
    }
    function fmt(v) {
        return Number(v || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
    }
    function fmtSigno(v) { return (v > 0 ? '+' : '') + fmt(v); }
    function fmtPct(v) {
        return (v > 0 ? '+' : '') + Number(v || 0).toLocaleString('es-ES',
            { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
    }
    function etiquetaPeriodo() {
        var r = RANGOS.filter(function (x) { return x.id === estado.rango; })[0];
        return 'Periodo ' + (r ? (esMovil() ? r.labelMovil : r.label) : '');
    }
    // Rentabilidad y periodo separados, porcentaje sin paréntesis en un
    // tag debajo de cada cifra (render aprobado por David).
    function bloqueVariacion(titulo, varc, derecha) {
        var color = varc.sube ? '#34d399' : '#fb7185';
        var fondo = varc.sube ? 'rgba(16,185,129,0.12)' : 'rgba(244,63,94,0.12)';
        var borde = varc.sube ? 'rgba(52,211,153,0.5)' : 'rgba(251,113,133,0.5)';
        return '<div style="min-width:0;' + (derecha ? 'text-align:right;' : '') + '">' +
            '<div style="color:#94a3b8;font-size:12.5px;font-weight:700;white-space:nowrap;">' + esc(titulo) + '</div>' +
            '<div style="color:' + color + ';font-size:14px;font-weight:800;margin-top:4px;white-space:nowrap;">' + fmtSigno(varc.eur) + '</div>' +
            '<span style="display:inline-block;margin-top:6px;border:1px solid ' + borde + ';background:' + fondo +
            ';color:' + color + ';border-radius:999px;padding:3px 10px;font-size:12.5px;font-weight:800;white-space:nowrap;">' +
            fmtPct(varc.pct) + '</span></div>';
    }
    function rejillaVariaciones(pl, varc) {
        return '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;">' +
            (pl ? bloqueVariacion('Rentabilidad', pl, false) : '<div></div>') +
            bloqueVariacion(etiquetaPeriodo(), varc, true) + '</div>';
    }
    // Detalle para el chevron de meseta de la tarjeta de cada inversión
    // (el mismo de las tarjetas de bancos): rentabilidad propia y la del
    // periodo marcado en el panel principal.
    function detalleTarjeta(nombre) {
        var buscado = String(nombre || '').trim().toLowerCase();
        var p = posiciones().filter(function (x) {
            return String(x.nombre || '').trim().toLowerCase() === buscado;
        })[0];
        if (!p || !p.cantidad) return '';
        var d = estado.datos[p.isin];
        if (!d || !d.precioActual) return '';
        var actual = d.precioActual * p.cantidad;
        var serie = serieRango(d, estado.rango);
        var base = estado.rango === 'dia' && d.prevClose
            ? d.prevClose * p.cantidad
            : (serie.length ? serie[0].v * p.cantidad : actual);
        var pl = p.precioMedio ? variacion(actual, p.cantidad * p.precioMedio) : null;
        var varc = variacion(actual, base);
        var serieValor = serie.map(function (pt) {
            return { t: pt.t, v: pt.v * p.cantidad };
        });
        return '<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr) minmax(0,1fr);gap:8px;align-items:center;">' +
            (pl ? bloqueVariacion('Rentabilidad', pl, false) : '<div></div>') +
            '<div style="min-width:0;">' + svgMiniGrafica(serieValor, varc.sube, base) + '</div>' +
            bloqueVariacion(etiquetaPeriodo(), varc, true) + '</div>';
    }
    function parseNum(s) {
        if (typeof s === 'number') return s;
        s = String(s || '').trim().replace(/\s/g, '');
        if (!s) return NaN;
        // Acepta decimales con coma o punto
        if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
        return parseFloat(s);
    }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    // ---------- Series puras (probables en harness) ----------
    // puntos: [{t: ms, v: precio}]
    function serieRango(datos, rango, ahora, maxPuntos, paraVelas) {
        ahora = ahora || Date.now();
        var hist = (datos.history || []).slice();
        var intra = (datos.intraday || []).slice();
        var actual = datos.precioActual;
        var puntos;
        if (rango === 'dia') {
            puntos = intra;
        } else {
            var dias = rango === 'semana' ? 7 : rango === 'mes' ? 31 : rango === 'ano' ? 366 : Infinity;
            // Calendario real: la ventana termina en el ultimo dato,
            // no en hoy. En fin de semana/festivo, 1S son los 7 dias
            // hasta el ultimo cierre (con sus dias cerrados en plano),
            // no una ventana vacia que luego se estira a todo el ancho.
            var finDatos = Math.max(
                hist.length ? hist[hist.length - 1].t : 0,
                intra.length ? intra[intra.length - 1].t : 0,
                datos.fechaPrecio || 0);
            // 1M es un mes de calendario exacto desde el ultimo
            // dato (30 dic -> 30 nov), no 31 dias fijos, que lo
            // arrancaban el 29 nov.
            var desde = dias === Infinity ? 0
                : rango === 'mes' ? restarUnMes(finDatos || ahora)
                : (finDatos || ahora) - dias * 86400000;
            // El cierre del primer dia de la ventana entra entero: con
            // fin el 30 dic a las 14:03, desde caia el 23 dic a las
            // 14:03 y el cierre del 23 (medianoche) quedaba fuera; la
            // semana arrancaba el 28, el plano se comia casi todo el
            // ancho y el periodo salia desde el 28, no desde el 23.
            var desdeDia = dias === Infinity ? 0
                : inicioSesionDia(desde) - 7 * 3600000;
            puntos = hist.filter(function (p) { return p.t >= desdeDia; });
            // Si el primer dia era festivo, la base es el cierre
            // anterior a la ventana, no el primer dato posterior.
            if (dias !== Infinity && (!puntos.length || puntos[0].t > desdeDia)) {
                var previos = hist.filter(function (p) { return p.t < desdeDia; });
                if (previos.length) puntos = [previos[previos.length - 1]].concat(puntos);
            }
            // Para velas 1S/1M hace falta el cierre anterior a la
            // ventana como apertura de la primera sesion: sin el, la
            // primera vela de la semana atras (23 dic) era un tick
            // plano y solo se veian las sesiones de la semana en
            // curso. Solo entra en la serie de velas, no en la linea
            // ni en la base del periodo.
            if (paraVelas && (rango === 'semana' || rango === 'mes') && puntos.length) {
                var anteriores = hist.filter(function (p) { return p.t < puntos[0].t; });
                if (anteriores.length)
                    puntos = [anteriores[anteriores.length - 1]].concat(puntos);
            }
            // Sustituye el cierre de hoy por el intradía de hoy si existe.
            if (intra.length) {
                var hoy = new Date(intra[intra.length - 1].t); hoy.setHours(0, 0, 0, 0);
                puntos = puntos.filter(function (p) { return p.t < hoy.getTime(); });
                if (rango === 'semana') puntos = puntos.concat(intra);
                else puntos.push(intra[intra.length - 1]);
            }
        }
        if (actual && (!puntos.length || puntos[puntos.length - 1].v !== actual)) {
            puntos = puntos.concat([{ t: datos.fechaPrecio || ahora, v: actual }]);
        }
        puntos = puntos.filter(function (p) { return p && isFinite(p.t) && isFinite(p.v) && p.v > 0; });
        if (rango !== 'dia' || !puntos.length) return downsample(puntos, maxPuntos || 420);
        // Algunas acciones tardan en dar su primer precio intradia
        // (Take-Two puede empezar a las 07:23 y el S&P 500 a las
        // 07:00): la linea debe arrancar en el borde de las 07:00
        // plana en el cierre anterior hasta ese primer precio real,
        // sin inventar variacion. Los puntos cada 15 min hacen que
        // tambien la primera vela nazca a las 07:00.
        var ini = inicioSesionDia(puntos[puntos.length - 1].t);
        if (ahora < ini) ini -= 86400000; // antes de las 07:00: sesion anterior
        if (puntos[0].t <= ini) return downsample(puntos, maxPuntos || 420);
        var baseApertura = datos.prevClose > 0 ? datos.prevClose : puntos[0].v;
        var apertura = [];
        for (var t = ini; t < puntos[0].t; t += 900000) apertura.push({ t: t, v: baseApertura });
        if (apertura[apertura.length - 1].t < puntos[0].t - 1000)
            apertura.push({ t: puntos[0].t - 1000, v: baseApertura });
        // Al reducir puntos para la linea se conservan el borde y el
        // final del tramo plano; si no, el downsample lo dejaria en
        // diagonal como si hubiera variado poco a poco.
        if (puntos.length <= (maxPuntos || 420)) return apertura.concat(puntos);
        var borde = apertura.length > 1
            ? [apertura[0], apertura[apertura.length - 1]] : apertura;
        return borde.concat(downsample(puntos, maxPuntos || 420));
    }
    function downsample(puntos, max) {
        if (puntos.length <= max) return puntos;
        var paso = (puntos.length - 1) / (max - 1), out = [];
        for (var i = 0; i < max; i++) out.push(puntos[Math.round(i * paso)]);
        return out;
    }
    // Serie para pintar, estilo Trade Republic: remuestreo por medias
    // en cubos de TIEMPO del dominio (primer y ultimo exactos), no por
    // numero de puntos. Por numero, el intradia de hoy (cientos de
    // puntos) se comia los cierres diarios y los dias cerrados en
    // plano desaparecian en una diagonal; por tiempo, cada tramo del
    // calendario conserva su sitio y su forma.
    function serieGrafica(serie, max, dominio) {
        max = max || 140;
        if (!serie || !serie.length) return serie || [];
        // En 1S/1M el eje es por sesiones, no por reloj: remuestrear
        // por cubos de calendario mezclaba el aguante plano de los
        // dias cerrados con el cierre siguiente y salia una diagonal
        // larga. Aqui se remuestrea por posicion en pantalla (x) y
        // las esquinas estructurales (cierres y aguantes, en los
        // bordes de sesion/hueco) se conservan exactas.
        if (dominio && dominio.mapaSesiones) {
            var totalSeg = dominio.mapaSesiones.total;
            var pts = serie.map(function (pt) {
                return { t: pt.t, v: pt.v,
                    x: pt.x != null ? pt.x : fraccionEnDominio(pt.t, dominio) };
            });
            if (pts.length <= max) return pts;
            var cubosX = {};
            pts.forEach(function (pt, i) {
                var b = Math.max(0, Math.min(max - 1, Math.floor(pt.x * max)));
                if (!cubosX[b]) cubosX[b] = [];
                cubosX[b].push({ pt: pt, i: i });
            });
            var outX = [];
            Object.keys(cubosX).map(Number).sort(function (a, b) { return a - b; })
                .forEach(function (b) {
                    var grupo = cubosX[b];
                    var esquinas = grupo.filter(function (g) {
                        var borde = Math.abs(g.pt.x * totalSeg -
                            Math.round(g.pt.x * totalSeg)) < 1e-6;
                        return borde || g.i === 0 || g.i === pts.length - 1;
                    });
                    if (esquinas.length) {
                        esquinas.forEach(function (g) { outX.push(g.pt); });
                    } else {
                        var sx = 0, sv = 0, st2 = 0;
                        grupo.forEach(function (g) {
                            sx += g.pt.x; sv += g.pt.v; st2 += g.pt.t;
                        });
                        outX.push({ t: st2 / grupo.length,
                            v: sv / grupo.length, x: sx / grupo.length });
                    }
                });
            return outX;
        }
        if (serie.length <= max) return serie;
        var out = [serie[0]];
        if (dominio && dominio.hasta > dominio.desde) {
            var ancho = (dominio.hasta - dominio.desde) / (max - 1);
            var cubos = {};
            serie.forEach(function (p) {
                var i = Math.floor((p.t - dominio.desde) / ancho);
                i = Math.max(0, Math.min(max - 1, i));
                if (!cubos[i]) cubos[i] = { st: 0, sv: 0, n: 0 };
                cubos[i].st += p.t; cubos[i].sv += p.v; cubos[i].n++;
            });
            Object.keys(cubos).map(Number).sort(function (a, b) { return a - b; })
                .forEach(function (i) {
                    if (i === 0 || i === max - 1) return;
                    out.push({ t: cubos[i].st / cubos[i].n, v: cubos[i].sv / cubos[i].n });
                });
        } else {
            for (var i = 1; i < max - 1; i++) {
                var a = Math.floor(i * serie.length / max);
                var b = Math.max(a + 1, Math.floor((i + 1) * serie.length / max));
                var st = 0, sv = 0;
                for (var k = a; k < b; k++) { st += serie[k].t; sv += serie[k].v; }
                out.push({ t: st / (b - a), v: sv / (b - a) });
            }
        }
        out.push(serie[serie.length - 1]);
        return out;
    }
    // Calendario real para pintar: el eje X es tiempo de verdad, asi
    // que los dias sin mercado ocupan su sitio en plano, como en
    // Trade Republic. Sin esto, unir el cierre del miercoles con el
    // del lunes dibuja una diagonal como si hubiera variado en fin
    // de semana. Se inserta un punto de aguante con el valor anterior
    // hasta la apertura (07:00 Madrid) de la siguiente sesion; el
    // movimiento aparece entonces dentro de esa sesion. Y si el
    // primer dato cae despues del inicio del dominio, el tramo
    // inicial va plano en ese primer valor.
    function serieCalendario(serie, dominio, rango) {
        if (!serie || !serie.length || !dominio || rango === 'dia') return serie || [];
        // 1S/1M por sesiones: el valor anterior se aguanta en plano
        // hasta que abre la sesion siguiente (atravesando el hueco
        // de dias cerrados) y el movimiento ocurre dentro de esa
        // sesion, nunca en diagonal a traves del cierre. Cada punto
        // lleva su x de pantalla para que el remuestreo y el pintado
        // no lo recolocen por reloj.
        if (dominio.mapaSesiones) {
            var outS = [{ t: dominio.desde, v: serie[0].v, x: 0 }];
            serie.forEach(function (pt, i) {
                if (i > 0) {
                    var ses = inicioSesionDia(pt.t);
                    var sesPrev = inicioSesionDia(serie[i - 1].t);
                    if (ses !== sesPrev) {
                        outS.push({ t: ses, v: serie[i - 1].v,
                            x: fraccionEnDominio(ses, dominio) });
                    }
                }
                outS.push({ t: pt.t, v: pt.v,
                    x: fraccionEnDominio(pt.t, dominio) });
            });
            return outS;
        }
        var out = [];
        if (serie[0].t > dominio.desde)
            out.push({ t: dominio.desde, v: serie[0].v });
        serie.forEach(function (p, i) {
            if (i > 0 && p.t - serie[i - 1].t > 36 * 3600000) {
                var apertura = inicioSesionDia(p.t);
                var aguante = (apertura > serie[i - 1].t && apertura < p.t)
                    ? apertura : p.t - 60000;
                if (aguante > serie[i - 1].t)
                    out.push({ t: aguante, v: serie[i - 1].v });
            }
            out.push(p);
        });
        if (out[out.length - 1].t < dominio.hasta)
            out.push({ t: dominio.hasta, v: out[out.length - 1].v });
        return out;
    }
    // Camino suavizado (Catmull-Rom a Bezier) con controles recortados
    // al tramo, para redondear sin inventar maximos/minimos nuevos.
    function caminoSuave(pts) {
        if (pts.length < 3) return 'M' + pts.map(function (q) {
            return q[0].toFixed(1) + ',' + q[1].toFixed(1);
        }).join(' L');
        var d = 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1);
        for (var i = 0; i < pts.length - 1; i++) {
            var p0 = pts[Math.max(0, i - 1)], p1 = pts[i],
                p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
            var lo = Math.min(p1[1], p2[1]), hi = Math.max(p1[1], p2[1]);
            // Controles X recortados al tramo y en orden: sin esto,
            // con puntos desiguales (aguante plano y luego intradia
            // denso) el Bezier se salia del tramo y la linea iba
            // hacia atras haciendo un gancho.
            var c1x = Math.max(p1[0], Math.min(p2[0], p1[0] + (p2[0] - p0[0]) / 6));
            var c1y = Math.max(lo, Math.min(hi, p1[1] + (p2[1] - p0[1]) / 6));
            var c2x = Math.max(p1[0], Math.min(p2[0], p2[0] - (p3[0] - p1[0]) / 6));
            var c2y = Math.max(lo, Math.min(hi, p2[1] - (p3[1] - p1[1]) / 6));
            if (c1x > c2x) { var mx = (c1x + c2x) / 2; c1x = mx; c2x = mx; }
            d += ' C' + c1x.toFixed(1) + ',' + c1y.toFixed(1) + ' ' +
                c2x.toFixed(1) + ',' + c2y.toFixed(1) + ' ' +
                p2[0].toFixed(1) + ',' + p2[1].toFixed(1);
        }
        return d;
    }
    // Mini grafica de la tarjeta de cada inversion: misma serie,
    // mismo dominio y misma referencia que la grafica grande del
    // periodo marcado (1D reloj 07:00-23:00 parando donde paro el
    // mercado, 1S semana atras por sesiones, 1M mes natural exacto),
    // con la linea discontinua de cierre anterior.
    function svgMiniGrafica(serieValor, sube, baseRef) {
        if (!serieValor || serieValor.length < 2) return '';
        var dominio = dominioRango(estado.rango, serieValor);
        var serie = serieGrafica(serieCalendario(serieValor, dominio, estado.rango), 80, dominio);
        if (serie.length < 2) return '';
        var W = 120, H = 72, PX = 3, PT = 12, PB = 4;
        var vals = serie.map(function (pt) { return pt.v; });
        var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
        if (baseRef) {
            min = Math.min(min, baseRef); max = Math.max(max, baseRef);
            var escM = escalaSimetrica(min, max, baseRef, 0);
            min = escM.min; max = escM.max;
        } else if (max - min < Math.max(1, max * 0.001)) {
            max += max * 0.001 + 0.5; min -= max * 0.001 + 0.5;
        }
        var x = function (i) {
            return PX + (W - PX * 2) * (serie[i].x != null ? serie[i].x
                : fraccionEnDominio(serie[i].t, dominio));
        };
        var y = function (v) { return PT + (H - PT - PB) * (1 - (v - min) / (max - min)); };
        var color = sube ? '#10b981' : '#f43f5e';
        var ptsXY = serie.map(function (pt, i) { return [x(i), y(pt.v)]; });
        var linea = caminoSuave(ptsXY);
        var area = linea + ' L' + x(serie.length - 1).toFixed(1) + ',' + (H - PB) +
            ' L' + x(0).toFixed(1) + ',' + (H - PB) + ' Z';
        var ref = baseRef
            ? '<line x1="' + PX + '" x2="' + (W - PX) + '" y1="' + y(baseRef).toFixed(1) +
              '" y2="' + y(baseRef).toFixed(1) + '" stroke="rgba(148,163,184,0.55)"' +
              ' stroke-width="1" stroke-dasharray="4 4"/>' +
              '<text x="' + (W - PX) + '" y="' + Math.max(8, y(baseRef) - 3).toFixed(1) +
              '" fill="#94a3b8" font-size="8" font-weight="700" text-anchor="end">cierre anterior</text>'
            : '';
        return '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block;" role="img" aria-label="Gráfica del periodo">' +
            '<path d="' + area + '" fill="' + color + '" fill-opacity="0.16"/>' + ref +
            '<path d="' + linea + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' +
            '<circle cx="' + x(serie.length - 1).toFixed(1) + '" cy="' + y(serie[serie.length - 1].v).toFixed(1) +
            '" r="2.6" fill="' + color + '" stroke="#0f172a" stroke-width="1.4"/></svg>';
    }
    // Combina series de precios ponderadas por cantidad + constante manual.
    function combinar(lista, constante) {
        var tiempos = {};
        lista.forEach(function (s) { s.puntos.forEach(function (p) { tiempos[p.t] = true; }); });
        var ts = Object.keys(tiempos).map(Number).sort(function (a, b) { return a - b; });
        var idx = lista.map(function () { return 0; });
        var ultimo = lista.map(function (s) { return s.puntos.length ? s.puntos[0].v : 0; });
        return ts.map(function (t) {
            var total = constante || 0;
            lista.forEach(function (s, i) {
                while (idx[i] < s.puntos.length && s.puntos[idx[i]].t <= t) {
                    ultimo[i] = s.puntos[idx[i]].v; idx[i]++;
                }
                total += ultimo[i] * s.cantidad;
            });
            return { t: t, v: total };
        });
    }
    // Velas agregando puntos reales de Lang & Schwarz (solo da cierres,
    // tambien con type=candlestick): apertura=primer punto del intervalo
    // (o cierre anterior si el intervalo tiene un solo cierre diario),
    // maximo/minimo/cierre de los puntos reales del intervalo.
    var INTERVALO_VELA = { dia: '15 min', semana: 'día', mes: 'día', ano: 'semana', max: 'mes' };
    function claveVela(t, rango) {
        var d = new Date(t);
        if (rango === 'dia') return Math.floor(t / 900000);
        if (rango === 'semana' || rango === 'mes')
            return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
        if (rango === 'ano') {
            var lunes = new Date(d.getFullYear(), d.getMonth(), d.getDate());
            lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7));
            return lunes.getTime();
        }
        return d.getFullYear() * 100 + d.getMonth();
    }
    function velasDeSerie(serie, rango, dominio) {
        var velas = [], prev = null;
        // En 1S/1M la vela es de sesion, no de fecha del punto: el
        // cierre diario llega a medianoche (ya dia siguiente) y con
        // la clave por fecha caia en la vela del dia siguiente,
        // fusionando el cierre del 29 dic con el intradia del 30 y
        // dejando la semana atras en dos bloques. Un punto antes de
        // las 07:00 Madrid pertenece a la sesion anterior.
        var sesionDe = function (t) {
            var ini = inicioSesionDia(t);
            return t < ini ? ini - 86400000 : ini;
        };
        var primeraSesion = dominio && dominio.mapaSesiones
            ? inicioSesionDia(dominio.desde) : null;
        (serie || []).forEach(function (pt) {
            var esSesion = rango === 'semana' || rango === 'mes';
            var sesion = esSesion ? sesionDe(pt.t) : null;
            // El cierre anterior a la ventana solo da la apertura
            // de la primera vela; no se pinta su propia vela fuera
            // del dominio.
            if (esSesion && primeraSesion != null && sesion < primeraSesion) {
                prev = pt.v;
                return;
            }
            var k = esSesion ? sesion : claveVela(pt.t, rango);
            var v = velas[velas.length - 1];
            if (!v || v.k !== k) {
                v = { k: k, t: esSesion ? sesion : pt.t,
                      o: prev != null && esSesion ? prev : pt.v,
                      h: pt.v, l: pt.v, c: pt.v, n: 0 };
                if (v.o > v.h) v.h = v.o;
                if (v.o < v.l) v.l = v.o;
                velas.push(v);
            }
            v.h = Math.max(v.h, pt.v); v.l = Math.min(v.l, pt.v);
            v.c = pt.v; v.n++;
            prev = pt.v;
        });
        return velas;
    }
    function variacion(actual, base) {
        var eur = actual - base;
        return { eur: eur, pct: base ? (eur / Math.abs(base)) * 100 : 0, sube: eur >= 0 };
    }

    // ---------- Estado ----------
    var estado = {
        rango: 'dia',
        datos: {},        // isin -> {intraday, history, prevClose, precioActual, fechaPrecio}
        error: '',
        actualizado: 0,
        cargando: false,
        generacion: 0,
        ajustesAbiertos: false,
        modo: (function () { try { return localStorage.getItem('invTR:modo') === 'velas' ? 'velas' : 'linea'; } catch (e) { return 'linea'; } })()
    };

    function tarjetas() {
        return Array.from(document.querySelectorAll('#listaInversiones .card-input-group'));
    }
    function nombreCard(card) {
        var el = card.querySelector('.cuenta-nombre-texto');
        if (el) return el.textContent.trim();
        var inp = card.querySelector('input[type="text"]:not(.cuenta-saldo-input)');
        return inp ? inp.value.trim() : '';
    }
    function valorCard(card) {
        var inp = card.querySelector('.cuenta-saldo-input');
        if (!inp) return 0;
        return typeof parseMoneyInput === 'function' ? (parseMoneyInput(inp.value) || 0) : (parseNum(inp.value) || 0);
    }
    function cfgCard(card) {
        if (!card._inversionAuto || typeof card._inversionAuto !== 'object') card._inversionAuto = {};
        var cfg = card._inversionAuto;
        if (!cfg.isin) cfg.isin = detectarIsin(nombreCard(card)) || undefined;
        return cfg;
    }
    function posiciones() {
        return tarjetas().map(function (card, i) {
            var cfg = cfgCard(card);
            return {
                idx: i, card: card, nombre: nombreCard(card) || ('Inversión ' + (i + 1)),
                isin: (cfg.isin || '').toUpperCase(),
                cantidad: Number(cfg.cantidad) || 0,
                precioMedio: Number(cfg.precioMedio) || 0,
                valorManual: valorCard(card)
            };
        });
    }

    // ---------- JSONP Lang & Schwarz ----------
    var contadorCb = 0;
    function jsonp(url) {
        return new Promise(function (resolve, reject) {
            var nombre = '__invTR_' + (++contadorCb) + '_' + Date.now();
            var script = document.createElement('script');
            var timer = setTimeout(function () { limpiar(); reject(new Error('timeout')); }, 12000);
            function limpiar() {
                clearTimeout(timer);
                try { delete window[nombre]; } catch (e) { window[nombre] = undefined; }
                if (script.parentNode) script.parentNode.removeChild(script);
            }
            window[nombre] = function (data) { limpiar(); resolve(data); };
            script.onerror = function () { limpiar(); reject(new Error('red')); };
            script.src = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'callback=' + nombre;
            document.head.appendChild(script);
        });
    }
    function urlGrafica(instrumentId) {
        return 'https://www.ls-x.de/_rpc/json/instrument/chart/dataForInstrument' +
            '?container=chart1&instrumentId=' + instrumentId +
            '&marketId=2&quotetype=mid&series=intraday,history,flags&type=&localeId=2';
    }
    function resolverInstrumento(isin) {
        if (INSTRUMENTOS[isin]) return Promise.resolve(INSTRUMENTOS[isin]);
        return jsonp('https://www.ls-x.de/_rpc/json/.lstc/instrument/search/main?q=' +
            encodeURIComponent(isin) + '&localeId=2').then(function (res) {
            var hit = (res || []).filter(function (r) {
                return String(r.isin || '').toUpperCase() === isin;
            })[0];
            if (!hit) throw new Error('ISIN no encontrado en Lang & Schwarz');
            INSTRUMENTOS[isin] = hit.instrumentId || hit.id;
            return INSTRUMENTOS[isin];
        });
    }
    // Lang & Schwarz codifica la hora de pared europea como epoch UTC:
    // un precio de las 08:13 (Madrid) llega con timestamp que leido como
    // epoch son las 09:13 en Madrid. Se resta el desplazamiento de
    // Europe/Madrid en esa fecha (CET +1 / CEST +2, cambio horario OK).
    function desplazamientoMadrid(t) {
        var partes = {};
        new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
            hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
        }).formatToParts(new Date(t)).forEach(function (x) { partes[x.type] = x.value; });
        var comoUtc = Date.UTC(+partes.year, +partes.month - 1, +partes.day,
            +partes.hour % 24, +partes.minute, +partes.second);
        return comoUtc - Math.floor(t / 1000) * 1000;
    }
    function corregirHora(t) { return t - desplazamientoMadrid(t); }
    // Dominio temporal del eje X, calendario real en todos los
    // rangos: Dia = sesion completa 07:00-23:00 Europe/Madrid (la
    // linea se queda donde paro el mercado y el futuro queda vacio).
    // Semana/mes/ano = ventana completa de 7/31/366 dias terminada en
    // el ultimo dato, no en hoy ni del primer al ultimo punto: asi
    // los dias cerrados ocupan su sitio en plano, como en Trade
    // Republic, en vez de borrarse y estirar el resto a todo el
    // ancho. Max va del primer al ultimo dato.
    function inicioSesionDia(t) {
        var partes = {};
        new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit'
        }).formatToParts(new Date(t)).forEach(function (x) { partes[x.type] = x.value; });
        return corregirHora(Date.UTC(+partes.year, +partes.month - 1, +partes.day, 7, 0));
    }
    // Un mes de calendario atras en fecha de Madrid, con el dia
    // recortado al ultimo del mes destino (31 mar -> 28 feb).
    function restarUnMes(t) {
        var partes = {};
        new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit'
        }).formatToParts(new Date(t)).forEach(function (x) { partes[x.type] = x.value; });
        var y = +partes.year, m = +partes.month - 1, d = +partes.day;
        m -= 1;
        if (m < 0) { m = 11; y -= 1; }
        var ultimoDia = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
        return corregirHora(Date.UTC(y, m, Math.min(d, ultimoDia), 12, 0));
    }
    function dominioRango(rango, serie, ahora) {
        ahora = ahora || Date.now();
        if (rango === 'dia') {
            var ref = serie && serie.length ? serie[serie.length - 1].t : ahora;
            var ini = inicioSesionDia(ref);
            if (ahora < ini) ini -= 86400000; // antes de las 07:00: sesion anterior
            return { desde: ini, hasta: ini + 16 * 3600000 };
        }
        if (!serie || !serie.length) return { desde: ahora, hasta: ahora };
        var fin = serie[serie.length - 1].t;
        var dias = rango === 'semana' ? 7 : rango === 'mes' ? 31 : rango === 'ano' ? 366 : 0;
        if (rango === 'semana' || rango === 'mes') {
            // Eje por sesiones, como Trade Republic, en 1S y en 1M:
            // cada sesion ocupa el mismo ancho y un hueco de dias
            // cerrados (Navidad, fin de semana) se comprime a un
            // solo tramo plano del ancho de una sesion. Con
            // calendario puro, del 23 al 28 dic cerrado ocupaba el
            // 70 % del ancho y la subida quedaba apelotonada a la
            // derecha; en Trade Republic el plano es ~40 % y la
            // subida el resto. En 1M pasaba igual cada fin de semana.
            var sesiones = [];
            serie.forEach(function (pt) {
                var ini = inicioSesionDia(pt.t);
                if (!sesiones.length || sesiones[sesiones.length - 1] !== ini)
                    sesiones.push(ini);
            });
            var segmentos = [], x = 0;
            sesiones.forEach(function (ini, i) {
                if (i > 0) {
                    var huecoDias = Math.round((ini - sesiones[i - 1]) / 86400000);
                    if (huecoDias > 1) {
                        segmentos.push({ desde: sesiones[i - 1] + 16 * 3600000,
                            hasta: ini, x0: x, x1: x + 1, hueco: true });
                        x += 1;
                    }
                }
                var esUltima = i === sesiones.length - 1;
                var finSesion = ini + 16 * 3600000;
                // La ultima sesion llega al borde derecho aunque el
                // mercado parara pronto (30 dic a las 14:03), como en
                // Trade Republic; en 1D sigue mandando el reloj.
                if (esUltima && fin > ini && fin < finSesion) finSesion = fin;
                segmentos.push({ desde: ini, hasta: finSesion, x0: x, x1: x + 1, sesion: ini });
                x += 1;
            });
            return { desde: sesiones[0], hasta: fin,
                mapaSesiones: { segmentos: segmentos, total: x } };
        }
        if (dias) return { desde: fin - dias * 86400000, hasta: fin };
        return { desde: serie[0].t, hasta: fin };
    }
    // Escala vertical simetrica centrada en la referencia (cierre
    // anterior en Dia, inicio del periodo en el resto): la referencia
    // queda en la linea media horizontal, subida arriba y bajada abajo,
    // con margen para percibir la magnitud sin pegarse a los bordes.
    function escalaSimetrica(min, max, base, extra) {
        if (!base) return { min: min, max: max };
        var dev = Math.max(Math.abs(max - base), Math.abs(base - min),
            extra ? Math.abs(extra - base) : 0);
        dev = Math.max(dev * 1.15, Math.abs(base) * 0.0008, 0.5);
        return { min: base - dev, max: base + dev };
    }
    function fraccionEnDominio(t, dominio) {
        if (dominio && dominio.mapaSesiones) {
            var mapa = dominio.mapaSesiones;
            // Cierre diario: llega a medianoche de su fecha y vale
            // como final de esa sesion, no como su principio.
            var ini = inicioSesionDia(t);
            if (t < ini) {
                for (var j = 0; j < mapa.segmentos.length; j++) {
                    var sg = mapa.segmentos[j];
                    if (sg.sesion === ini) return sg.x1 / mapa.total;
                }
            }
            for (var i = 0; i < mapa.segmentos.length; i++) {
                var seg = mapa.segmentos[i];
                if (t <= seg.hasta || i === mapa.segmentos.length - 1) {
                    var fr = (t - seg.desde) / Math.max(1, seg.hasta - seg.desde);
                    fr = Math.max(0, Math.min(1, fr));
                    return (seg.x0 + fr * (seg.x1 - seg.x0)) / mapa.total;
                }
            }
            return 1;
        }
        var f = (t - dominio.desde) / Math.max(1, dominio.hasta - dominio.desde);
        return Math.max(0, Math.min(1, f));
    }
    // Inversa para el cursor: fraccion del ancho -> fecha/hora.
    function tiempoEnFraccion(frac, dominio) {
        if (dominio && dominio.mapaSesiones) {
            var mapa = dominio.mapaSesiones, x = frac * mapa.total;
            for (var i = 0; i < mapa.segmentos.length; i++) {
                var seg = mapa.segmentos[i];
                if (x <= seg.x1 || i === mapa.segmentos.length - 1) {
                    var fr = seg.x1 > seg.x0
                        ? Math.max(0, Math.min(1, (x - seg.x0) / (seg.x1 - seg.x0))) : 0;
                    return seg.desde + fr * (seg.hasta - seg.desde);
                }
            }
        }
        return dominio.desde + frac * (dominio.hasta - dominio.desde);
    }
    // Centro en pantalla de la sesion de un cierre diario, para
    // centrar su vela en su tramo (el cierre llega a medianoche y
    // sin esto la vela caia en el borde derecho de la sesion).
    function fraccionCentroSesion(t, dominio) {
        if (!dominio || !dominio.mapaSesiones) return fraccionEnDominio(t, dominio);
        var mapa = dominio.mapaSesiones, ini = inicioSesionDia(t);
        for (var i = 0; i < mapa.segmentos.length; i++) {
            var seg = mapa.segmentos[i];
            if (seg.sesion === ini) return (seg.x0 + seg.x1) / 2 / mapa.total;
        }
        return fraccionEnDominio(t, dominio);
    }
    function normalizar(j) {
        function serie(s) {
            return ((s && s.data) || []).map(function (p) { return { t: corregirHora(p[0]), v: p[1] }; })
                .filter(function (p) { return isFinite(p.t) && isFinite(p.v) && p.v > 0; });
        }
        var intra = serie(j.series && j.series.intraday);
        var hist = serie(j.series && j.series.history);
        var prev = null;
        ((j.info && j.info.plotlines) || []).forEach(function (pl) {
            if (pl.id === 'previousDay') prev = pl.value;
        });
        var ultimo = intra.length ? intra[intra.length - 1] : (hist.length ? hist[hist.length - 1] : null);
        if (!ultimo) throw new Error('Sin datos');
        return {
            intraday: intra, history: hist, prevClose: prev,
            precioActual: ultimo.v, fechaPrecio: ultimo.t
        };
    }
    function cacheLeer(isin) {
        try {
            var raw = localStorage.getItem('invTR2:' + isin);
            return raw ? JSON.parse(raw) : null;
        } catch (e) { return null; }
    }
    function cacheGuardar(isin, datos) {
        try { localStorage.setItem('invTR2:' + isin, JSON.stringify(datos)); } catch (e) { /* lleno: sin caché */ }
    }

    function actualizarPrecios() {
        if (!window._sesionConfirmada) return;
        var pos = posiciones().filter(function (p) { return p.isin; });
        if (!pos.length || estado.cargando) return Promise.resolve(false);
        estado.cargando = true;
        var gen = ++estado.generacion;
        var isins = Array.from(new Set(pos.map(function (p) { return p.isin; })));
        return Promise.all(isins.map(function (isin) {
            return resolverInstrumento(isin).then(function (id) { return jsonp(urlGrafica(id)); })
                .then(function (j) {
                    var datos = normalizar(j);
                    estado.datos[isin] = datos;
                    cacheGuardar(isin, datos);
                    return true;
                }).catch(function () {
                    if (!estado.datos[isin]) {
                        var c = cacheLeer(isin);
                        if (c) estado.datos[isin] = c;
                    }
                    return false;
                });
        })).then(function (oks) {
            estado.cargando = false;
            if (gen !== estado.generacion) return false;
            if (oks.some(Boolean)) { estado.actualizado = Date.now(); estado.error = ''; }
            else estado.error = 'Sin conexión con Lang & Schwarz · último dato conocido';
            aplicarValores();
            pintar();
            return oks.some(Boolean);
        });
    }

    // Actualiza el saldo derivado sin disparar guardado/sincronización en
    // cada poll: cada dispositivo consulta el precio por su cuenta.
    function aplicarValores() {
        var cambio = false;
        posiciones().forEach(function (p) {
            var d = estado.datos[p.isin];
            if (!d || !p.cantidad) return;
            var input = p.card.querySelector('.cuenta-saldo-input');
            if (!input || document.activeElement === input) return;
            var nuevo = (p.cantidad * d.precioActual).toLocaleString('es-ES',
                { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            if (input.value !== nuevo) { input.value = nuevo; cambio = true; }
        });
        if (cambio && typeof calculate === 'function') calculate();
    }

    // ---------- Cálculo de la vista ----------
    function vistaActual() {
        // Panel general siempre en Total (sin tags): el rango es el
        // del selector de periodo. Al quitar los tags quedó una
        // referencia a `rango` sin definir y pintar() moría antes
        // de dibujar el panel, aunque las mini gráficas sí salían.
        var rango = estado.rango;
        var pos = posiciones();
        var conDatos = pos.filter(function (p) { return p.cantidad && estado.datos[p.isin]; });
        var constante = pos.filter(function (p) { return !(p.cantidad && estado.datos[p.isin]); })
            .reduce(function (s, p) { return s + p.valorManual; }, 0);
        if (!conDatos.length) return { pos: pos, sinDatos: true, totalManual: constante };
        var lista = conDatos.map(function (p) {
            return { cantidad: p.cantidad, puntos: serieRango(estado.datos[p.isin], rango) };
        });
        var serie = combinar(lista, constante);
        var serieCruda = combinar(conDatos.map(function (p) {
            return { cantidad: p.cantidad, puntos: serieRango(estado.datos[p.isin], rango, null, 100000, true) };
        }), constante);
        var actualT = constante + conDatos.reduce(function (s, p) {
            return s + p.cantidad * estado.datos[p.isin].precioActual;
        }, 0);
        var baseT;
        if (rango === 'dia') {
            baseT = constante + conDatos.reduce(function (s, p) {
                var d = estado.datos[p.isin];
                return s + p.cantidad * (d.prevClose || d.precioActual);
            }, 0);
        } else baseT = serie.length ? serie[0].v : actualT;
        var costeT = conDatos.reduce(function (s, p) {
            return s + (p.precioMedio ? p.cantidad * p.precioMedio : 0);
        }, 0);
        var valorConCoste = conDatos.filter(function (p) { return p.precioMedio; })
            .reduce(function (s, p) { return s + p.cantidad * estado.datos[p.isin].precioActual; }, 0);
        return {
            pos: pos, serie: serie, serieCruda: serieCruda, actual: actualT,
            variacion: variacion(actualT, baseT), base: baseT,
            coste: costeT, valorConCoste: valorConCoste,
            parcial: constante > 0,
            fechaPrecio: Math.max.apply(null, conDatos.map(function (p) { return estado.datos[p.isin].fechaPrecio; }))
        };
    }

    // ---------- Pintado ----------
    function svgGrafica(serie, sube, lineaCoste, dominio, baseRef, etiquetaRef, rango) {
        var movil = esMovil();
        serie = serieGrafica(serie, movil ? 130 : 180, dominio);
        var W = movil ? 360 : 640, H = movil ? 215 : 220, PX = 8, PT = movil ? 20 : 14, PB = 10;
        var vals = serie.map(function (p) { return p.v; });
        var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
        if (lineaCoste) { min = Math.min(min, lineaCoste); max = Math.max(max, lineaCoste); }
        if (baseRef) { min = Math.min(min, baseRef); max = Math.max(max, baseRef); }
        if (baseRef) { var esc1 = escalaSimetrica(min, max, baseRef, lineaCoste); min = esc1.min; max = esc1.max; }
        else {
            if (max - min < Math.max(1, max * 0.001)) { max += max * 0.001 + 0.5; min -= max * 0.001 + 0.5; }
            var mg = (max - min) * 0.1; max += mg; min -= mg;
        }
        // Calendario real en todos los rangos: cada punto va en su
        // fecha/hora dentro del dominio. En 1D la linea se queda
        // donde paro el mercado con el resto del dia vacio; en 1S
        // los dias cerrados quedan en plano en su sitio, como en
        // Trade Republic, sin repartir puntos por huecos iguales.
        var x = function (i) {
            return PX + (W - PX * 2) * (serie[i].x != null ? serie[i].x : dominio
                ? fraccionEnDominio(serie[i].t, dominio)
                : (serie.length === 1 ? 0.5 : i / (serie.length - 1)));
        };
        var y = function (v) { return PT + (H - PT - PB) * (1 - (v - min) / (max - min)); };
        var color = sube ? '#10b981' : '#f43f5e';
        var ptsXY = serie.map(function (p, i) { return [x(i), y(p.v)]; });
        var linea = caminoSuave(ptsXY);
        var area = linea +
            ' L' + x(serie.length - 1).toFixed(1) + ',' + (H - PB) + ' L' + x(0).toFixed(1) + ',' + (H - PB) + ' Z';
        var coste = lineaCoste
            ? '<line x1="' + PX + '" x2="' + (W - PX) + '" y1="' + y(lineaCoste).toFixed(1) + '" y2="' + y(lineaCoste).toFixed(1) +
              '" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="5 5" opacity="0.8"/>' +
              '<text x="' + (W - PX) + '" y="' + (y(lineaCoste) - 5).toFixed(1) + '" fill="#f59e0b" font-size="' + (movil ? 11.5 : 11) + '" font-weight="700" text-anchor="end">tu coste</text>'
            : '';
        var ref = baseRef
            ? '<line x1="' + PX + '" x2="' + (W - PX) + '" y1="' + y(baseRef).toFixed(1) + '" y2="' + y(baseRef).toFixed(1) +
              '" stroke="rgba(148,163,184,0.55)" stroke-width="1" stroke-dasharray="4 4"/>' +
              '<text x="' + (W - PX) + '" y="' + (y(baseRef) - 5).toFixed(1) + '" fill="#cbd5e1" font-size="' + (movil ? 11.5 : 11) + '" font-weight="700" text-anchor="end">' + esc(etiquetaRef || 'cierre anterior') + '</text>'
            : '';
        return '<svg class="invtr-svg" viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block;touch-action:pan-y;" role="img" aria-label="Gráfica de la inversión">' +
            '<defs><linearGradient id="invtrGrad" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0%" stop-color="' + color + '" stop-opacity="0.35"/>' +
            '<stop offset="100%" stop-color="' + color + '" stop-opacity="0.02"/></linearGradient></defs>' +
            '<path d="' + area + '" fill="url(#invtrGrad)"/>' + ref + coste +
            '<path d="' + linea + '" fill="none" stroke="' + color + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
            '<line class="invtr-cursor" y1="' + PT + '" y2="' + (H - PB) + '" stroke="#94a3b8" stroke-width="1" opacity="0"/>' +
            '<circle class="invtr-punto" r="4.5" fill="' + color + '" stroke="#0f172a" stroke-width="2" opacity="0"/>' +
            '<circle cx="' + x(serie.length - 1).toFixed(1) + '" cy="' + y(serie[serie.length - 1].v).toFixed(1) + '" r="4" fill="' + color + '" stroke="#0f172a" stroke-width="2"/>' +
            '</svg>';
    }
    // Hora siempre Europe/Madrid: los timestamps de Lang & Schwarz son
    // epoch correctos; sin timeZone explicito un dispositivo con otra
    // zona mostraba +1 h (9:08 siendo las 8:14).
    var TZ = 'Europe/Madrid';
    function fechaCorta(t, rango) {
        var d = new Date(t);
        if (rango === 'dia') return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
        if (rango === 'max' || rango === 'ano') return d.toLocaleDateString('es-ES', { month: 'short', year: 'numeric', timeZone: TZ });
        return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: TZ });
    }
    function fechaTooltip(t, rango) {
        var d = new Date(t);
        if (rango === 'dia') return d.toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ });
        return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ });
    }
    function svgVelas(velas, lineaCoste, dominio, baseRef, etiquetaRef, rango) {
        var movil = esMovil();
        var W = movil ? 360 : 640, H = movil ? 215 : 220, PX = 8, PR = movil ? 54 : 64, PT = movil ? 20 : 14, PB = 10;
        var min = Math.min.apply(null, velas.map(function (v) { return v.l; }));
        var max = Math.max.apply(null, velas.map(function (v) { return v.h; }));
        if (lineaCoste) { min = Math.min(min, lineaCoste); max = Math.max(max, lineaCoste); }
        if (baseRef) { min = Math.min(min, baseRef); max = Math.max(max, baseRef); }
        if (baseRef) { var esc2 = escalaSimetrica(min, max, baseRef, lineaCoste); min = esc2.min; max = esc2.max; }
        else {
            if (max - min < Math.max(1, max * 0.001)) { max += max * 0.001 + 0.5; min -= max * 0.001 + 0.5; }
            var mg = (max - min) * 0.08; max += mg; min -= mg;
        }
        // Calendario real tambien en velas: cada vela va en su fecha
        // dentro del dominio y los dias cerrados quedan como hueco
        // sin vela, igual que el tramo plano de la linea. La duracion
        // es la del intervalo del rango (no la distancia entre las
        // dos primeras velas, que tras un festivo seria de dias).
        var durVela = rango === 'dia' ? 900000
            : rango === 'ano' ? 7 * 86400000
            : rango === 'max' ? 30 * 86400000 : 86400000;
        var paso = dominio && dominio.mapaSesiones
            ? (W - PX - PR) / dominio.mapaSesiones.total
            : dominio
            ? (W - PX - PR) * durVela / Math.max(1, dominio.hasta - dominio.desde)
            : (W - PX - PR) / Math.max(1, velas.length);
        var ancho = Math.max(2, Math.min(26, paso * 0.62));
        var x = function (i) {
            if (!dominio) return PX + paso * (i + 0.5);
            // En 1D la vela nace al inicio de su cuarto de hora y se
            // centra en el; en el resto, su fecha es la de la sesion.
            if (dominio.mapaSesiones)
                return PX + (W - PX - PR) * fraccionCentroSesion(velas[i].t, dominio);
            var tCentro = rango === 'dia' ? velas[i].t + durVela / 2 : velas[i].t;
            return PX + (W - PX - PR) * fraccionEnDominio(tCentro, dominio);
        };
        var y = function (v) { return PT + (H - PT - PB) * (1 - (v - min) / (max - min)); };
        var rejilla = [0, 0.5, 1].map(function (f) {
            var val = min + (max - min) * f, yy = y(val);
            return '<line x1="' + PX + '" x2="' + (W - PR) + '" y1="' + yy.toFixed(1) + '" y2="' + yy.toFixed(1) +
                '" stroke="rgba(148,163,184,0.14)" stroke-width="1"/>' +
                '<text x="' + (W - PR + 6) + '" y="' + (yy + 4).toFixed(1) + '" fill="#64748b" font-size="' + (movil ? 11 : 11) + '" font-weight="600">' +
                Math.round(val).toLocaleString('es-ES') + ' €</text>';
        }).join('');
        var coste = lineaCoste
            ? '<line x1="' + PX + '" x2="' + (W - PR) + '" y1="' + y(lineaCoste).toFixed(1) + '" y2="' + y(lineaCoste).toFixed(1) +
              '" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="5 5" opacity="0.8"/>' +
              '<text x="' + (W - PR) + '" y="' + (y(lineaCoste) - 5).toFixed(1) + '" fill="#f59e0b" font-size="' + (movil ? 11.5 : 11) + '" font-weight="700" text-anchor="end">tu coste</text>'
            : '';
        var cuerpos = velas.map(function (v, i) {
            var color = v.c >= v.o ? '#10b981' : '#f43f5e';
            var yO = y(v.o), yC = y(v.c);
            return '<line x1="' + x(i).toFixed(1) + '" x2="' + x(i).toFixed(1) + '" y1="' + y(v.h).toFixed(1) +
                '" y2="' + y(v.l).toFixed(1) + '" stroke="' + color + '" stroke-width="1.6"/>' +
                '<rect x="' + (x(i) - ancho / 2).toFixed(1) + '" y="' + Math.min(yO, yC).toFixed(1) +
                '" width="' + ancho.toFixed(1) + '" height="' + Math.max(1.6, Math.abs(yC - yO)).toFixed(1) +
                '" rx="1" fill="' + color + '"/>';
        }).join('');
        var refV = baseRef
            ? '<line x1="' + PX + '" x2="' + (W - PR) + '" y1="' + y(baseRef).toFixed(1) + '" y2="' + y(baseRef).toFixed(1) +
              '" stroke="rgba(148,163,184,0.55)" stroke-width="1" stroke-dasharray="4 4"/>' +
              '<text x="' + (W - PR) + '" y="' + (y(baseRef) - 5).toFixed(1) + '" fill="#cbd5e1" font-size="' + (movil ? 11.5 : 11) + '" font-weight="700" text-anchor="end">' + esc(etiquetaRef || 'cierre anterior') + '</text>'
            : '';
        return '<svg class="invtr-svg" viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block;touch-action:pan-y;" role="img" aria-label="Gráfica de velas de la inversión">' +
            rejilla + refV + coste + cuerpos +
            '<line class="invtr-cursor" y1="' + PT + '" y2="' + (H - PB) + '" stroke="#94a3b8" stroke-width="1" opacity="0"/>' +
            '<circle class="invtr-punto" r="4.5" fill="#e2e8f0" stroke="#0f172a" stroke-width="2" opacity="0"/></svg>';
    }

    function panel() { return document.getElementById('panelInversionesTR'); }
    if (window.matchMedia) {
        var mqMovil = window.matchMedia('(max-width: 768px)');
        var alCambiarAncho = function () { pintar(); };
        if (mqMovil.addEventListener) mqMovil.addEventListener('change', alCambiarAncho);
        else if (mqMovil.addListener) mqMovil.addListener(alCambiarAncho);
    }

    function pintar() {
        if (!window._sesionConfirmada) return;
        var el = panel();
        if (!el) { iniciar(); return; }
        var v = vistaActual();
        var pos = v.pos;
        if (!pos.length) { el.style.display = 'none'; return; }
        el.style.display = 'block';
        var movil = esMovil();
        var padPanel = movil ? 20 : 16;
        var gapChips = movil ? 8 : 6;
        var padChip = movil ? '8px 14px' : '6px 12px';

        var toggleModo = ['linea', 'velas'].map(function (m) {
            var activa = estado.modo === m;
            return '<button type="button" data-modo="' + m + '" aria-pressed="' + activa + '" style="padding:' + padChip + ';border-radius:999px;border:1px solid ' +
                (activa ? 'rgba(16,185,129,0.55)' : 'rgba(148,163,184,0.22)') + ';background:' +
                (activa ? 'rgba(16,185,129,0.16)' : 'rgba(15,23,42,0.45)') + ';color:' +
                (activa ? '#34d399' : '#94a3b8') + ';font-size:12.5px;font-weight:800;cursor:pointer;font-family:inherit;">' +
                (m === 'linea' ? 'Línea' : 'Velas') + '</button>';
        }).join('');
        var rangos = RANGOS.map(function (r) {
            var activa = estado.rango === r.id;
            return '<button type="button" data-rango="' + r.id + '" aria-label="' + r.label + '" style="flex:1;padding:' + (movil ? '11px 0' : '7px 0') + ';border-radius:9px;border:1px solid ' +
                (activa ? 'rgba(16,185,129,0.5)' : 'rgba(148,163,184,0.16)') + ';background:' +
                (activa ? 'rgba(16,185,129,0.16)' : 'rgba(15,23,42,0.45)') + ';color:' +
                (activa ? '#34d399' : '#94a3b8') + ';font-size:' + (movil ? '13.5px' : '12.5px') + ';font-weight:800;cursor:pointer;font-family:inherit;">' + (movil ? r.labelMovil : r.label) + '</button>';
        }).join('');

        if (v.serie && v.serie.length) v.dominio = dominioRango(estado.rango, v.serie);
        if (v.serieCruda && v.serieCruda.length) v.velas = velasDeSerie(v.serieCruda, estado.rango, v.dominio);
        if (v.serie && v.serie.length) v.serieGrafica = serieGrafica(
            serieCalendario(v.serie, v.dominio, estado.rango), movil ? 130 : 180, v.dominio);
        var cuerpo;
        if (v.sinDatos || !v.serie || v.serie.length < 2) {
            var faltaCantidad = pos.some(function (p) { return p.isin && !p.cantidad; });
            cuerpo = '<div style="color:#94a3b8;font-size:13.5px;line-height:1.6;padding:10px 2px 4px;">' +
                (estado.cargando ? 'Consultando precios en Lang &amp; Schwarz…' :
                faltaCantidad
                    ? 'Para ver el valor en tiempo real, pulsa el engranaje y escribe tus <strong style="color:#e2e8f0;">participaciones/acciones</strong> y tu <strong style="color:#e2e8f0;">precio medio</strong> de cada posición. Se guardan solo en tu copia privada.'
                    : 'Aún no hay datos de precio. Revisa el ISIN en el engranaje.') +
                '</div>';
        } else {
            var varc = v.variacion;
            var pl = null;
            if (v.coste > 0) {
                var valorPersonal = v.p ? v.actual : v.valorConCoste;
                pl = variacion(valorPersonal, v.coste);
            }
            cuerpo =
                '<div style="padding:' + (movil ? '14px 0 14px' : '10px 0 8px') + ';">' +
                '<div style="font-family:Manrope,sans-serif;font-weight:800;font-size:30px;line-height:1.05;color:#f8fafc;white-space:nowrap;">' + fmt(v.actual) + '</div>' +
                '<div style="margin-top:' + (movil ? 14 : 10) + 'px;">' + rejillaVariaciones(pl, varc) + '</div></div>' +
                '<div class="invtr-grafica" style="position:relative;">' +
                (estado.modo === 'velas' && v.velas && v.velas.length
                    ? svgVelas(v.velas, v.lineaCoste || 0, v.dominio, v.base, estado.rango === 'dia' ? 'cierre anterior' : 'inicio del periodo', estado.rango)
                    : svgGrafica(v.serieGrafica || v.serie, varc.sube, v.lineaCoste || 0, v.dominio, v.base, estado.rango === 'dia' ? 'cierre anterior' : 'inicio del periodo', estado.rango)) +
                '<div class="invtr-tooltip" style="position:absolute;pointer-events:none;opacity:0;transition:opacity .12s;background:rgba(2,6,23,0.92);border:1px solid rgba(148,163,184,0.3);border-radius:10px;padding:6px 10px;color:#f1f5f9;font-size:12.5px;font-weight:700;white-space:nowrap;transform:translate(-50%,-120%);"></div></div>' +
                '<div style="display:flex;justify-content:space-between;color:#94a3b8;font-size:' + (movil ? '12px' : '11px') + ';margin-top:' + (movil ? 8 : 0) + 'px;font-weight:600;">' +
                (estado.rango === 'dia'
                    ? '<span>07:00</span><span>11:00</span><span>15:00</span><span>19:00</span><span>23:00</span>'
                    : '<span>' + fechaCorta(v.dominio ? v.dominio.desde : v.serie[0].t, estado.rango) + '</span>' +
                      '<span>' + fechaCorta(v.dominio ? v.dominio.hasta : v.serie[v.serie.length - 1].t, estado.rango) + '</span>') +
                '</div>';
        }

        var fuente = '<div style="color:#94a3b8;font-size:' + (movil ? '12.5px' : '11.5px') + ';margin-top:' + (movil ? 14 : 8) + 'px;line-height:1.6;">' +
            '<div style="white-space:nowrap;">Lang &amp; Schwarz · precio medio en €</div>' +
            '<div style="white-space:nowrap;">Actualiza cada 30 s' +
            (v.fechaPrecio ? ' · último ' + new Date(Math.min(v.fechaPrecio, Date.now())).toLocaleString('es-ES',
                { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ }) : '') + '</div>' +
            (estado.modo === 'velas' ? '<div>Velas de ' + INTERVALO_VELA[estado.rango] + ' agregadas de precios reales</div>' : '') +
            (v.parcial ? '<div>Incluye posiciones sin configurar a valor manual</div>' : '') +
            (estado.error ? '<div style="color:#f59e0b;">' + esc(estado.error) + '</div>' : '') + '</div>';

        el.innerHTML =
            '<div style="background:linear-gradient(160deg,rgba(30,41,59,0.85),rgba(15,23,42,0.92));border:1px solid rgba(16,185,129,0.22);border-radius:18px;padding:' + padPanel + 'px;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
            '<div style="color:#34d399;font-size:10.5px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;">Inversiones en directo</div>' +
            '<button type="button" class="invtr-ajustes-btn" title="Ajustes de inversiones" aria-label="Ajustes de inversiones" ' +
            'style="background:none;border:none;cursor:pointer;color:' + (estado.ajustesAbiertos ? '#34d399' : '#64748b') + ';display:flex;padding:4px;">' +
            '<span class="material-symbols-rounded" style="font-size:22px;">tune</span></button></div>' +
            cuerpo +
            '<div style="display:flex;gap:' + gapChips + 'px;margin-top:' + (movil ? 18 : 12) + 'px;">' + rangos + '</div>' +
            fuente +
            (estado.ajustesAbiertos ? ajustesHTML(pos, toggleModo) : '') +
            '</div>';

        el.querySelectorAll('[data-modo]').forEach(function (b) {
            b.addEventListener('click', function () {
                estado.modo = b.dataset.modo;
                try { localStorage.setItem('invTR:modo', estado.modo); } catch (e) { /* sin persistencia */ }
                pintar();
            });
        });
        el.querySelectorAll('[data-rango]').forEach(function (b) {
            b.addEventListener('click', function () { estado.rango = b.dataset.rango; pintar(); });
        });
        el.querySelector('.invtr-ajustes-btn').addEventListener('click', function () {
            estado.ajustesAbiertos = !estado.ajustesAbiertos; pintar();
        });
        el.querySelectorAll('.invtr-guardar').forEach(function (b) {
            b.addEventListener('click', function () { guardarAjuste(Number(b.dataset.idx)); });
        });
        enlazarTooltip(el, v);
        // El periodo/rentabilidad de cada tarjeta sigue al panel: al
        // cambiar rango o llegar precios nuevos se redecoran los chevron
        // de meseta, salvo mientras se arrastra una tarjeta.
        if (typeof window._huchasDecorarCuentas === 'function' &&
            !document.querySelector('#listaInversiones .sortable-chosen, #listaInversiones .sortable-drag, #listaInversiones .sortable-ghost, #listaInversiones .sortable-fallback')) {
            window._huchasDecorarCuentas();
        }
    }

    function ajustesHTML(pos, toggleModo) {
        return '<div style="margin-top:14px;border-top:1px solid rgba(148,163,184,0.16);padding-top:12px;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;">' +
            '<div style="color:#e2e8f0;font-size:13.5px;font-weight:800;">Gráfico</div>' +
            '<div style="display:flex;gap:6px;">' + toggleModo + '</div></div>' +
            '<div style="color:#94a3b8;font-size:12px;line-height:1.55;margin-bottom:10px;">Cantidad y precio medio se guardan solo en tu copia privada (Supabase), nunca en el código público. Puedes copiarlos de Trade Republic.</div>' +
            pos.map(function (p) {
                var input = 'display:block;width:100%;box-sizing:border-box;margin-top:5px;padding:10px;border-radius:10px;border:1px solid rgba(148,163,184,0.3);background:rgba(15,23,42,0.7);color:#f1f5f9;font-size:14px;font-family:inherit;text-align:center;';
                return '<div style="margin-bottom:14px;">' +
                    '<div style="color:#e2e8f0;font-size:13.5px;font-weight:800;margin-bottom:6px;">' + esc(p.nombre) + '</div>' +
                    '<div style="display:flex;gap:10px;flex-wrap:wrap;">' +
                    '<label style="flex:1;min-width:130px;color:#94a3b8;font-size:12px;font-weight:700;">Participaciones / acciones' +
                    '<input class="invtr-cantidad" data-idx="' + p.idx + '" type="text" inputmode="decimal" placeholder="Ej. 10,5" value="' +
                    (p.cantidad ? String(p.cantidad).replace('.', ',') : '') + '" style="' + input + '"></label>' +
                    '<label style="flex:1;min-width:130px;color:#94a3b8;font-size:12px;font-weight:700;">Precio medio de compra (€)' +
                    '<input class="invtr-precio-medio" data-idx="' + p.idx + '" type="text" inputmode="decimal" placeholder="Ej. 500,00" value="' +
                    (p.precioMedio ? String(p.precioMedio).replace('.', ',') : '') + '" style="' + input + '"></label>' +
                    '<label style="flex:1;min-width:150px;color:#94a3b8;font-size:12px;font-weight:700;">ISIN' +
                    '<input class="invtr-isin" data-idx="' + p.idx + '" type="text" placeholder="IE00B5BMR087" value="' + esc(p.isin) +
                    '" style="' + input + 'text-transform:uppercase;"></label></div>' +
                    '<button type="button" class="invtr-guardar" data-idx="' + p.idx + '" style="width:100%;margin-top:8px;padding:11px;border-radius:12px;border:1px solid rgba(16,185,129,0.5);background:rgba(16,185,129,0.14);color:#34d399;font-size:14px;font-weight:800;cursor:pointer;font-family:inherit;">Guardar y actualizar</button></div>';
            }).join('') + '</div>';
    }
    function guardarAjuste(idx) {
        var el = panel(); if (!el) return;
        var card = tarjetas()[idx]; if (!card) return;
        var cfg = cfgCard(card);
        var cantidad = parseNum(el.querySelector('.invtr-cantidad[data-idx="' + idx + '"]').value);
        var precioMedio = parseNum(el.querySelector('.invtr-precio-medio[data-idx="' + idx + '"]').value);
        var isin = el.querySelector('.invtr-isin[data-idx="' + idx + '"]').value.trim().toUpperCase();
        cfg.cantidad = isFinite(cantidad) && cantidad > 0 ? cantidad : undefined;
        cfg.precioMedio = isFinite(precioMedio) && precioMedio > 0 ? precioMedio : undefined;
        cfg.isin = isin || undefined;
        if (typeof guardarDatos === 'function') guardarDatos();
        actualizarPrecios().then(pintar);
        pintar();
    }

    function enlazarTooltip(el, v) {
        var svg = el.querySelector('.invtr-svg');
        if (!svg || !v.serie || v.serie.length < 2) return;
        var esVelas = estado.modo === 'velas' && v.velas && v.velas.length;
        var tooltip = el.querySelector('.invtr-tooltip');
        var cursor = svg.querySelector('.invtr-cursor');
        var punto = svg.querySelector('.invtr-punto');
        var movilT = esMovil();
        var W = movilT ? 360 : 640, H = movilT ? 215 : 220, PX = 8,
            PT = movilT ? 20 : 14, PB = 10, PR = esVelas ? (movilT ? 54 : 64) : PX;
        var serieT = v.serieGrafica || v.serie;
        var vals = esVelas
            ? v.velas.reduce(function (a, c) { return a.concat([c.h, c.l]); }, [])
            : serieT.map(function (p) { return p.v; });
        var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
        if (v.lineaCoste) { min = Math.min(min, v.lineaCoste); max = Math.max(max, v.lineaCoste); }
        if (v.base) { min = Math.min(min, v.base); max = Math.max(max, v.base); }
        if (v.base) { var esc3 = escalaSimetrica(min, max, v.base, v.lineaCoste); min = esc3.min; max = esc3.max; }
        else {
            if (max - min < Math.max(1, max * 0.001)) { max += max * 0.001 + 0.5; min -= max * 0.001 + 0.5; }
            var mg = (max - min) * (esVelas ? 0.08 : 0.1); max += mg; min -= mg;
        }
        function mover(ev) {
            var rect = svg.getBoundingClientRect();
            var clientX = ev.touches ? ev.touches[0].clientX : ev.clientX;
            var frac = (clientX - rect.left) / rect.width;
            var n = esVelas ? v.velas.length : serieT.length;
            var i, x;
            if (v.dominio) {
                // Calendario real: el dedo marca una fecha/hora del
                // dominio y se elige el punto/vela mas cercano, en
                // todos los rangos. En un tramo plano de dias cerrados
                // el cursor se queda en el aguante de ese valor.
                var anchoUtil = W - PX - PR;
                var fracUtil = Math.max(0, Math.min(1, (frac * W - PX) / anchoUtil));
                var tDedo = tiempoEnFraccion(fracUtil, v.dominio);
                var tDe = function (k) {
                    return esVelas
                        ? v.velas[k].t + (estado.rango === 'dia' ? 450000 : 0)
                        : serieT[k].t;
                };
                i = 0;
                var mejor = Infinity;
                for (var k = 0; k < n; k++) {
                    // En 1S se compara en el eje de sesiones: un
                    // cierre diario a medianoche esta lejos en reloj
                    // del dedo aunque en pantalla este justo ahi.
                    var dif = v.dominio.mapaSesiones
                        ? Math.abs((esVelas
                            ? fraccionCentroSesion(tDe(k), v.dominio)
                            : (serieT[k].x != null ? serieT[k].x
                                : fraccionEnDominio(tDe(k), v.dominio))) - fracUtil)
                        : Math.abs(tDe(k) - tDedo);
                    if (dif < mejor) { mejor = dif; i = k; }
                }
                x = PX + anchoUtil * (v.dominio.mapaSesiones
                    ? (esVelas ? fraccionCentroSesion(tDe(i), v.dominio)
                        : (serieT[i].x != null ? serieT[i].x
                            : fraccionEnDominio(tDe(i), v.dominio)))
                    : fraccionEnDominio(tDe(i), v.dominio));
            } else {
                i = esVelas ? Math.floor(frac * n) : Math.round(frac * (n - 1));
                i = Math.max(0, Math.min(n - 1, i));
                x = esVelas
                    ? PX + (W - PX - PR) * ((i + 0.5) / n)
                    : PX + (W - PX * 2) * (n === 1 ? 0.5 : i / (n - 1));
            }
            var p = esVelas ? { t: v.velas[i].t, v: v.velas[i].c } : serieT[i];
            var y = PT + (H - PT - PB) * (1 - (p.v - min) / (max - min));
            cursor.setAttribute('x1', x); cursor.setAttribute('x2', x); cursor.setAttribute('opacity', '0.6');
            punto.setAttribute('cx', x); punto.setAttribute('cy', y); punto.setAttribute('opacity', '1');
            if (esVelas) {
                var c = v.velas[i];
                tooltip.innerHTML = fechaTooltip(c.t, estado.rango) + '<br>Apertura ' + fmt(c.o) +
                    '<br>Máximo ' + fmt(c.h) + '<br>Mínimo ' + fmt(c.l) +
                    '<br>Cierre ' + fmt(c.c);
            } else {
                tooltip.textContent = fechaTooltip(p.t, estado.rango) + ' · ' + fmt(p.v);
            }
            tooltip.style.left = (x / W * 100) + '%';
            tooltip.style.top = (y / H * 100) + '%';
            tooltip.style.opacity = '1';
        }
        function salir() {
            cursor.setAttribute('opacity', '0');
            punto.setAttribute('opacity', '0');
            tooltip.style.opacity = '0';
        }
        svg.addEventListener('pointermove', mover);
        svg.addEventListener('pointerdown', mover);
        svg.addEventListener('pointerleave', salir);
        svg.addEventListener('pointerup', salir);
    }

    var panelIniciado = false;
    function iniciar() {
        var lista = document.getElementById('listaInversiones');
        if (!lista) return;
        if (!panel()) {
            var el = document.createElement('div');
            el.id = 'panelInversionesTR';
            el.style.marginBottom = '14px';
            lista.parentNode.insertBefore(el, lista);
        }
        if (panelIniciado) { aplicarValores(); pintar(); return; }
        panelIniciado = true;
        // Caché inmediata para pintar sin esperar a la red.
        posiciones().forEach(function (p) {
            if (p.isin && !estado.datos[p.isin]) {
                var c = cacheLeer(p.isin);
                if (c) estado.datos[p.isin] = c;
            }
        });
        aplicarValores();
        pintar();
        setTimeout(actualizarPrecios, 600);
        setInterval(function () {
            if (document.visibilityState === 'visible') actualizarPrecios();
        }, POLL_MS);
        document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'visible' && Date.now() - estado.actualizado > POLL_MS) {
                actualizarPrecios();
            }
        });
        var timer = null;
        new MutationObserver(function () {
            clearTimeout(timer);
            timer = setTimeout(function () { pintar(); actualizarPrecios(); }, 800);
        }).observe(lista, { childList: true });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
    else iniciar();

    window._inversionesTR = {
        serieRango: serieRango, combinar: combinar, variacion: variacion,
        detectarIsin: detectarIsin, parseNum: parseNum, actualizar: actualizarPrecios,
        velasDeSerie: velasDeSerie, fechaCorta: fechaCorta, corregirHora: corregirHora, normalizar: normalizar,
        dominioRango: dominioRango, fraccionEnDominio: fraccionEnDominio, tiempoEnFraccion: tiempoEnFraccion, escalaSimetrica: escalaSimetrica,
        svgGrafica: svgGrafica, svgVelas: svgVelas, svgMiniGrafica: svgMiniGrafica, detalleTarjeta: detalleTarjeta,
        serieGrafica: serieGrafica, serieCalendario: serieCalendario, caminoSuave: caminoSuave
    };
})();
