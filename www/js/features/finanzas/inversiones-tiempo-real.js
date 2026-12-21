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
    function serieRango(datos, rango, ahora, maxPuntos) {
        ahora = ahora || Date.now();
        var hist = (datos.history || []).slice();
        var intra = (datos.intraday || []).slice();
        var actual = datos.precioActual;
        var puntos;
        if (rango === 'dia') {
            puntos = intra;
        } else {
            var dias = rango === 'semana' ? 7 : rango === 'mes' ? 31 : rango === 'ano' ? 366 : Infinity;
            var desde = dias === Infinity ? 0 : ahora - dias * 86400000;
            puntos = hist.filter(function (p) { return p.t >= desde; });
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
    function velasDeSerie(serie, rango) {
        var velas = [], prev = null;
        (serie || []).forEach(function (pt) {
            var k = claveVela(pt.t, rango);
            var v = velas[velas.length - 1];
            if (!v || v.k !== k) {
                v = { k: k, t: pt.t, o: prev != null && (rango === 'semana' || rango === 'mes') ? prev : pt.v,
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
        seleccion: 'total',
        datos: {},        // isin -> {intraday, history, prevClose, precioActual, fechaPrecio}
        error: '',
        actualizado: 0,
        cargando: false,
        generacion: 0,
        ajustesAbiertos: false,
        pendientePintar: false,
        modo: (function () { try { return localStorage.getItem('invTR:modo') === 'velas' ? 'velas' : 'linea'; } catch (e) { return 'linea'; } })()
    };

    // Fluidez: el poll de 30 s (red + repintado SVG + calculate) solo
    // corre con Mis Activos activa y el documento visible. Al entrar
    // en la sección se refresca al momento en vez de esperar al poll.
    var ultimoRefrescoEntrada = 0;
    var misActivosEstabaActiva = false;
    function seccionMisActivosActiva() {
        var sec = document.getElementById('mis-activos');
        return !!(sec && sec.classList && sec.classList.contains('active'));
    }
    function inversionesVisibles() {
        return document.visibilityState === 'visible' &&
            seccionMisActivosActiva();
    }
    function refrescarAlEntrar() {
        if (!inversionesVisibles()) return;
        pintar();
        // Entradas seguidas (showTab + observador de clase + sync) no
        // duplican la consulta: si el dato tiene <5 s ya es inmediato.
        var ahora = Date.now();
        if (ahora - ultimoRefrescoEntrada < 5000) return;
        ultimoRefrescoEntrada = ahora;
        actualizarPrecios();
    }

    function tarjetas() {
        return Array.from(document.querySelectorAll('#listaInversiones .card-input-group'));
    }
    function nombreCard(card) {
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
    // Dominio temporal del eje X: Dia = sesion completa 07:00-23:00
    // Europe/Madrid de una vez (a las 08:14 los datos ocupan ~1/16 del
    // ancho, como Trade Republic; el futuro queda vacio). Semana/mes =
    // primer dato visible a ultimo dato visible: usar ahora-7/31 dias
    // dejaba un hueco a la izquierda porque el primer cierre diario
    // disponible cae despues de ese instante exacto (y no hay cierres
    // en fin de semana). Ano conserva su ventana completa y Max va del
    // primer al ultimo dato, como ya se veian bien.
    function inicioSesionDia(t) {
        var partes = {};
        new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit'
        }).formatToParts(new Date(t)).forEach(function (x) { partes[x.type] = x.value; });
        return corregirHora(Date.UTC(+partes.year, +partes.month - 1, +partes.day, 7, 0));
    }
    function dominioRango(rango, serie, ahora) {
        ahora = ahora || Date.now();
        if (rango === 'dia') {
            var ref = serie && serie.length ? serie[serie.length - 1].t : ahora;
            var ini = inicioSesionDia(ref);
            if (ahora < ini) ini -= 86400000; // antes de las 07:00: sesion anterior
            return { desde: ini, hasta: ini + 16 * 3600000 };
        }
        if ((rango === 'semana' || rango === 'mes') && serie && serie.length)
            return { desde: serie[0].t, hasta: serie[serie.length - 1].t };
        if (rango === 'ano') return { desde: ahora - 366 * 86400000, hasta: ahora };
        return { desde: serie[0].t, hasta: serie[serie.length - 1].t };
    }
    // Escala vertical simetrica centrada en la referencia (cierre
    // anterior en Dia, inicio del periodo en el resto): la referencia
    // queda en la linea media horizontal, subida arriba y bajada abajo,
    // con margen para percibir la magnitud sin pegarse a los bordes.
    function escalaSimetrica(min, max, base, extra) {
        if (!base) return { min: min, max: max };
        var dev = Math.max(Math.abs(max - base), Math.abs(base - min),
            extra ? Math.abs(extra - base) : 0);
        dev = Math.max(dev * 1.3, Math.abs(base) * 0.0015, 0.5);
        return { min: base - dev, max: base + dev };
    }
    function fraccionEnDominio(t, dominio) {
        var f = (t - dominio.desde) / Math.max(1, dominio.hasta - dominio.desde);
        return Math.max(0, Math.min(1, f));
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
            if (seccionMisActivosActiva()) pintar();
            else estado.pendientePintar = true;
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
        var pos = posiciones();
        var sel = estado.seleccion;
        var rango = estado.rango;
        if (sel !== 'total') {
            var p = pos[Number(sel)];
            if (!p) sel = 'total';
            else {
                var d = estado.datos[p.isin];
                if (!d) return { pos: pos, p: p, sinDatos: true };
                var factor = p.cantidad ? p.cantidad : 1;
                var serieP = serieRango(d, rango).map(function (pt) {
                    return { t: pt.t, v: pt.v * factor };
                });
                var serieCrudaP = serieRango(d, rango, null, 100000).map(function (pt) {
                    return { t: pt.t, v: pt.v * factor };
                });
                var actual = p.cantidad ? d.precioActual * p.cantidad : d.precioActual;
                var base = rango === 'dia' && d.prevClose
                    ? (p.cantidad ? d.prevClose * p.cantidad : d.prevClose)
                    : (serieP.length ? serieP[0].v : actual);
                return {
                    pos: pos, p: p, serie: serieP, serieCruda: serieCrudaP, actual: actual,
                    variacion: variacion(actual, base), base: base,
                    coste: p.cantidad && p.precioMedio ? p.cantidad * p.precioMedio : 0,
                    precioActual: d.precioActual, fechaPrecio: d.fechaPrecio,
                    lineaCoste: p.cantidad && p.precioMedio ? p.cantidad * p.precioMedio : 0,
                    esPrecio: !p.cantidad
                };
            }
        }
        var conDatos = pos.filter(function (p) { return p.cantidad && estado.datos[p.isin]; });
        var constante = pos.filter(function (p) { return !(p.cantidad && estado.datos[p.isin]); })
            .reduce(function (s, p) { return s + p.valorManual; }, 0);
        if (!conDatos.length) return { pos: pos, sinDatos: true, totalManual: constante };
        var lista = conDatos.map(function (p) {
            return { cantidad: p.cantidad, puntos: serieRango(estado.datos[p.isin], rango) };
        });
        var serie = combinar(lista, constante);
        var serieCruda = combinar(conDatos.map(function (p) {
            return { cantidad: p.cantidad, puntos: serieRango(estado.datos[p.isin], rango, null, 100000) };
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
    function svgGrafica(serie, sube, lineaCoste, dominio, baseRef, etiquetaRef) {
        var movil = esMovil();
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
        var x = function (i) {
            return PX + (W - PX * 2) * (dominio ? fraccionEnDominio(serie[i].t, dominio)
                : (serie.length === 1 ? 0.5 : i / (serie.length - 1)));
        };
        var y = function (v) { return PT + (H - PT - PB) * (1 - (v - min) / (max - min)); };
        var color = sube ? '#10b981' : '#f43f5e';
        var linea = serie.map(function (p, i) { return x(i).toFixed(1) + ',' + y(p.v).toFixed(1); }).join(' ');
        var area = 'M' + x(0).toFixed(1) + ',' + y(serie[0].v).toFixed(1) +
            serie.map(function (p, i) { return ' L' + x(i).toFixed(1) + ',' + y(p.v).toFixed(1); }).join('') +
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
            '<polyline points="' + linea + '" fill="none" stroke="' + color + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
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
        var durVela = velas.length > 1 ? Math.max(60000, velas[1].t - velas[0].t) : 900000;
        // Semana/mes: una vela por sesion y huecos iguales entre sesiones.
        // Asi la primera ocupa el borde izquierdo util y la ultima el
        // derecho, sin aire artificial por noches/fines de semana.
        var porHuecos = rango === 'semana' || rango === 'mes';
        var paso = porHuecos || !dominio
            ? (W - PX - PR) / Math.max(1, velas.length)
            : (W - PX - PR) * durVela / Math.max(1, dominio.hasta - dominio.desde);
        var ancho = Math.max(2, Math.min(26, paso * 0.62));
        var x = function (i) {
            return porHuecos || !dominio
                ? PX + paso * (i + 0.5)
                : PX + (W - PX - PR) * fraccionEnDominio(velas[i].t + durVela / 2, dominio);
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
        // Panel en sección no activa: no reconstruir el SVG; se pinta
        // al entrar (refrescarAlEntrar/showTab).
        if (!seccionMisActivosActiva()) {
            estado.pendientePintar = true;
            return;
        }
        estado.pendientePintar = false;
        var el = panel();
        if (!el) return;
        var v = vistaActual();
        var pos = v.pos;
        if (!pos.length) { el.style.display = 'none'; return; }
        el.style.display = 'block';
        var movil = esMovil();
        var padPanel = movil ? 20 : 16;
        var gapChips = movil ? 8 : 6;
        var padChip = movil ? '8px 14px' : '6px 12px';

        var chips = [{ id: 'total', nombre: 'Total' }].concat(pos.map(function (p) {
            return { id: String(p.idx), nombre: p.nombre };
        })).map(function (c) {
            var activa = estado.seleccion === c.id;
            return '<button type="button" data-sel="' + c.id + '" style="padding:' + padChip + ';border-radius:999px;border:1px solid ' +
                (activa ? 'rgba(16,185,129,0.55)' : 'rgba(148,163,184,0.22)') + ';background:' +
                (activa ? 'rgba(16,185,129,0.16)' : 'rgba(15,23,42,0.45)') + ';color:' +
                (activa ? '#34d399' : '#94a3b8') + ';font-size:12.5px;font-weight:700;cursor:pointer;font-family:inherit;white-space:nowrap;">' +
                esc(c.nombre) + '</button>';
        }).join('');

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

        if (v.serieCruda && v.serieCruda.length) v.velas = velasDeSerie(v.serieCruda, estado.rango);
        if (v.serie && v.serie.length) v.dominio = dominioRango(estado.rango, v.serie);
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
            var varc = v.variacion, color = varc.sube ? '#34d399' : '#fb7185';
            var personal = '';
            if (v.coste > 0) {
                var valorPersonal = v.p ? v.actual : v.valorConCoste;
                var pl = variacion(valorPersonal, v.coste);
                personal = '<div style="color:' + (pl.sube ? '#34d399' : '#fb7185') + ';font-size:' + (movil ? '13.5px' : '13px') + ';font-weight:700;margin-top:' + (movil ? 6 : 2) + 'px;line-height:1.45;">' +
                    'Tu rentabilidad: ' + fmtSigno(pl.eur) + ' (' + (pl.eur > 0 ? '+' : '') +
                    pl.pct.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%)</div>';
            }
            var notaMax = estado.rango === 'max'
                ? '<div style="color:#64748b;font-size:11.5px;margin-top:2px;">Máx = evolución del activo en Lang &amp; Schwarz' +
                  (v.coste > 0 ? '; tu rentabilidad personal va aparte, con tu coste en ámbar.' : '. Añade tu precio medio para ver tu rentabilidad personal.') + '</div>'
                : '';
            cuerpo =
                '<div class="invtr-cabecera-valor" style="display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:' + (movil ? 12 : 10) + 'px;padding:' + (movil ? '10px 0 14px' : '4px 0 6px') + ';">' +
                '<div style="min-width:0;">' +
                '<div style="font-family:Manrope,sans-serif;font-weight:800;font-size:30px;line-height:1.05;color:#f8fafc;white-space:nowrap;">' + fmt(v.actual) + '</div>' +
                personal + notaMax + '</div>' +
                '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:' + (movil ? 10 : 6) + 'px;">' +
                '<div style="display:flex;gap:6px;">' + toggleModo + '</div>' +
                '<div style="color:' + color + ';font-size:14px;font-weight:800;white-space:nowrap;">' + (varc.sube ? '↗ ' : '↘ ') +
                fmtSigno(varc.eur) + ' (' + (varc.eur > 0 ? '+' : '') +
                varc.pct.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%)</div></div></div>' +
                '<div class="invtr-grafica" style="position:relative;">' +
                (estado.modo === 'velas' && v.velas && v.velas.length
                    ? svgVelas(v.velas, v.lineaCoste || 0, v.dominio, v.base, estado.rango === 'dia' ? 'cierre anterior' : 'inicio del periodo', estado.rango)
                    : svgGrafica(v.serie, varc.sube, v.lineaCoste || 0, v.dominio, v.base, estado.rango === 'dia' ? 'cierre anterior' : 'inicio del periodo')) +
                '<div class="invtr-tooltip" style="position:absolute;pointer-events:none;opacity:0;transition:opacity .12s;background:rgba(2,6,23,0.92);border:1px solid rgba(148,163,184,0.3);border-radius:10px;padding:6px 10px;color:#f1f5f9;font-size:12.5px;font-weight:700;white-space:nowrap;transform:translate(-50%,-120%);"></div></div>' +
                '<div style="display:flex;justify-content:space-between;color:#94a3b8;font-size:' + (movil ? '12px' : '11px') + ';margin-top:' + (movil ? 8 : 0) + 'px;font-weight:600;">' +
                (estado.rango === 'dia' && v.dominio
                    ? [0, 4, 8, 12, 16].map(function (h) {
                        return '<span>' + fechaCorta(v.dominio.desde + h * 3600000, 'dia') + '</span>';
                      }).join('')
                    : '<span>' + fechaCorta(v.dominio ? v.dominio.desde : v.serie[0].t, estado.rango) + '</span>' +
                      '<span>' + fechaCorta(v.dominio ? v.dominio.hasta : v.serie[v.serie.length - 1].t, estado.rango) + '</span>') +
                '</div>';
        }

        var fuente = '<div style="color:#94a3b8;font-size:' + (movil ? '12.5px' : '11.5px') + ';margin-top:' + (movil ? 14 : 8) + 'px;line-height:1.6;">' +
            'Lang &amp; Schwarz · precio medio en € · se consulta cada 30 s' +
            (v.fechaPrecio ? ' · último precio ' + new Date(Math.min(v.fechaPrecio, Date.now())).toLocaleString('es-ES',
                { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ }) : '') +
            (estado.modo === 'velas' ? ' · velas de ' + INTERVALO_VELA[estado.rango] + ' agregadas de precios reales' : '') +
            (v.parcial ? ' · incluye posiciones sin configurar a valor manual' : '') +
            (estado.error ? '<br><span style="color:#f59e0b;">' + esc(estado.error) + '</span>' : '') + '</div>';

        el.innerHTML =
            '<div style="background:linear-gradient(160deg,rgba(30,41,59,0.85),rgba(15,23,42,0.92));border:1px solid rgba(16,185,129,0.22);border-radius:18px;padding:' + padPanel + 'px;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
            '<div style="color:#34d399;font-size:10.5px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;">Inversiones en directo</div>' +
            '<button type="button" class="invtr-ajustes-btn" title="Cantidad y precio medio" aria-label="Configurar cantidad y precio medio" ' +
            'style="background:none;border:none;cursor:pointer;color:' + (estado.ajustesAbiertos ? '#34d399' : '#64748b') + ';display:flex;padding:4px;">' +
            '<span class="material-symbols-rounded" style="font-size:22px;">tune</span></button></div>' +
            '<div style="display:flex;gap:' + gapChips + 'px;overflow-x:auto;padding:' + (movil ? '16px 0 8px' : '10px 0 4px') + ';scrollbar-width:none;">' + chips + '</div>' +
            (v.sinDatos || !v.serie || v.serie.length < 2
                ? '<div style="display:flex;gap:' + gapChips + 'px;justify-content:flex-end;padding:' + (movil ? '8px 0 12px' : '2px 0 6px') + ';">' + toggleModo + '</div>'
                : '') +
            cuerpo +
            '<div style="display:flex;gap:' + gapChips + 'px;margin-top:' + (movil ? 18 : 12) + 'px;">' + rangos + '</div>' +
            fuente +
            (estado.ajustesAbiertos ? ajustesHTML(pos) : '') +
            '</div>';

        el.querySelectorAll('[data-sel]').forEach(function (b) {
            b.addEventListener('click', function () { estado.seleccion = b.dataset.sel; pintar(); });
        });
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
    }

    function ajustesHTML(pos) {
        return '<div style="margin-top:14px;border-top:1px solid rgba(148,163,184,0.16);padding-top:12px;">' +
            '<div style="color:#94a3b8;font-size:12px;line-height:1.55;margin-bottom:10px;">Cantidad y precio medio se guardan solo en tu copia privada (Supabase), nunca en el código público. Puedes copiarlos de Trade Republic.</div>' +
            pos.map(function (p) {
                var input = 'display:block;width:100%;box-sizing:border-box;margin-top:5px;padding:10px;border-radius:10px;border:1px solid rgba(148,163,184,0.3);background:rgba(15,23,42,0.7);color:#f1f5f9;font-size:14px;font-family:inherit;';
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
        estado.seleccion = String(idx);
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
        var W = 640, H = 220, PX = 8, PT = 14, PB = 10, PR = esVelas ? 64 : PX;
        var vals = esVelas
            ? v.velas.reduce(function (a, c) { return a.concat([c.h, c.l]); }, [])
            : v.serie.map(function (p) { return p.v; });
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
            var n = esVelas ? v.velas.length : v.serie.length;
            var i;
            if (esVelas && (estado.rango === 'semana' || estado.rango === 'mes')) {
                i = Math.max(0, Math.min(n - 1, Math.floor(frac * n)));
            } else if (v.dominio) {
                var tBuscado = v.dominio.desde + frac * (v.dominio.hasta - v.dominio.desde);
                i = 0;
                var mejor = Infinity;
                for (var k = 0; k < n; k++) {
                    var tk = esVelas ? v.velas[k].t : v.serie[k].t;
                    if (Math.abs(tk - tBuscado) < mejor) { mejor = Math.abs(tk - tBuscado); i = k; }
                }
            } else {
                i = esVelas ? Math.floor(frac * n) : Math.round(frac * (n - 1));
                i = Math.max(0, Math.min(n - 1, i));
            }
            var p = esVelas ? { t: v.velas[i].t, v: v.velas[i].c } : v.serie[i];
            var x = esVelas && (estado.rango === 'semana' || estado.rango === 'mes')
                ? PX + (W - PX - PR) * ((i + 0.5) / n)
                : (v.dominio
                    ? PX + (W - PX - PR) * fraccionEnDominio(p.t, v.dominio)
                    : (esVelas
                        ? PX + (W - PX - PR) * ((i + 0.5) / n)
                        : PX + (W - PX * 2) * (i / (n - 1))));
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

    function iniciar() {
        var lista = document.getElementById('listaInversiones');
        if (!lista || panel()) return;
        var el = document.createElement('div');
        el.id = 'panelInversionesTR';
        el.style.marginBottom = '14px';
        lista.parentNode.insertBefore(el, lista);
        // Caché inmediata para pintar sin esperar a la red.
        posiciones().forEach(function (p) {
            if (p.isin && !estado.datos[p.isin]) {
                var c = cacheLeer(p.isin);
                if (c) estado.datos[p.isin] = c;
            }
        });
        aplicarValores();
        pintar();
        misActivosEstabaActiva = seccionMisActivosActiva();
        setTimeout(function () {
            if (inversionesVisibles()) actualizarPrecios();
        }, 600);
        // Poll solo visible: fuera de Mis Activos no hay red ni repintado.
        setInterval(function () {
            if (inversionesVisibles()) actualizarPrecios();
        }, POLL_MS);
        document.addEventListener('visibilitychange', function () {
            if (inversionesVisibles() &&
                Date.now() - estado.actualizado > POLL_MS) {
                actualizarPrecios();
            }
        });
        // Entrada en Mis Activos: refresco inmediato. Hook sobre el
        // showTab existente (otros módulos ya lo envuelven igual) y
        // observador de clase como respaldo si la activación no pasa
        // por showTab; refrescarAlEntrar deduplica ambos.
        if (typeof window.showTab === 'function' &&
            !window.showTab.__invTRHook) {
            var showTabOriginal = window.showTab;
            var showTabConInversiones = function (id, button, origen) {
                var resultado = showTabOriginal.apply(this, arguments);
                var destino = id;
                if (window._seccionOculta && window._seccionOculta(id)) {
                    destino = window._tabVisible
                        ? window._tabVisible(id) : destino;
                }
                if (destino === 'mis-activos') refrescarAlEntrar();
                misActivosEstabaActiva = seccionMisActivosActiva();
                return resultado;
            };
            showTabConInversiones.__invTRHook = true;
            window.showTab = showTabConInversiones;
        }
        var seccion = document.getElementById('mis-activos');
        if (seccion && typeof MutationObserver === 'function') {
            new MutationObserver(function () {
                var activa = seccionMisActivosActiva();
                if (activa && !misActivosEstabaActiva) refrescarAlEntrar();
                misActivosEstabaActiva = activa;
            }).observe(seccion, {
                attributes: true, attributeFilter: ['class']
            });
        }
        // Tras una recepción sync con la sección visible, repintar con
        // las tarjetas nuevas y refrescar sin esperar al poll.
        document.addEventListener(
            'seniorplazapp:datos-sync-aplicados', function () {
                if (inversionesVisibles()) refrescarAlEntrar();
                else estado.pendientePintar = true;
            });
        var timer = null;
        new MutationObserver(function () {
            clearTimeout(timer);
            timer = setTimeout(function () {
                if (!seccionMisActivosActiva()) {
                    estado.pendientePintar = true;
                    return;
                }
                pintar();
                if (document.visibilityState === 'visible') {
                    actualizarPrecios();
                }
            }, 800);
        }).observe(lista, { childList: true });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
    else iniciar();

    window._inversionesTR = {
        serieRango: serieRango, combinar: combinar, variacion: variacion,
        detectarIsin: detectarIsin, parseNum: parseNum, actualizar: actualizarPrecios,
        velasDeSerie: velasDeSerie, fechaCorta: fechaCorta, corregirHora: corregirHora, normalizar: normalizar,
        dominioRango: dominioRango, fraccionEnDominio: fraccionEnDominio, escalaSimetrica: escalaSimetrica,
        svgGrafica: svgGrafica, svgVelas: svgVelas,
        visibles: inversionesVisibles, refrescarAlEntrar: refrescarAlEntrar,
        pintar: pintar
    };
})();
