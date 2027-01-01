/**
 * notifications-agenda.js
 * Programa notificaciones locales (Android) usando AlarmManager nativo
 * a través de AndroidNotificador.agendarNotificaciones().
 * Solo se activa en contexto nativo Capacitor; en desktop no hace nada.
 */
(function () {
    'use strict';

    if (!window.Capacitor || !Capacitor.isNativePlatform()) return;

    var DAYS_AHEAD = 30;
    var LS_KEY     = '_notifIds';
    var LS_ACCIONES_PENDIENTES = '_notifAccionesPendientes';
    var ACTION_TYPE_HABITO = 'habito-acciones';
    var POSPONER_MS = 10 * 60 * 1000;
    var _iconBitmapCache = Object.create(null);
    // Contadores de diagnóstico (harness): builds del lote completo,
    // lotes enviados al plugin y envíos al contador nativo.
    var _stats = { builds: 0, lotes: 0, contadorEnvios: 0, firmas: 0 };

    function _hashId(str) {
        var h = 5381;
        for (var i = 0; i < str.length; i++) {
            h = (((h << 5) + h) + str.charCodeAt(i)) | 0;
        }
        return (Math.abs(h) % 2000000000) + 1;
    }

    function _parseHM(horaStr) {
        var p = (horaStr || '00:00').split(':');
        return { hour: parseInt(p[0]) || 0, minute: parseInt(p[1]) || 0 };
    }

    function _padTime(h, m) {
        return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
    }

    function _dateToStr(d) {
        return d.getFullYear() + '-' +
               String(d.getMonth() + 1).padStart(2, '0') + '-' +
               String(d.getDate()).padStart(2, '0');
    }

    function _hoyStr() {
        return _dateToStr(new Date());
    }

    function _appWeekday(d) {
        return (d.getDay() + 6) % 7;
    }

    function _materialIconBitmapDataUrl(iconName) {
        if (!iconName) return '';
        if (_iconBitmapCache[iconName]) return _iconBitmapCache[iconName];
        try {
            var canvas = document.createElement('canvas');
            var size = 128;
            canvas.width = size;
            canvas.height = size;
            var ctx = canvas.getContext('2d');
            if (!ctx) return '';
            ctx.clearRect(0, 0, size, size);
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = '700 84px "Material Symbols Rounded"';
            ctx.fillText(String(iconName), size / 2, size / 2 + 2);
            var dataUrl = canvas.toDataURL('image/png');
            _iconBitmapCache[iconName] = dataUrl;
            return dataUrl;
        } catch (e) {
            return '';
        }
    }

    function _resolveIconBitmapDataUrl(icono, svgData) {
        if (svgData && svgData.vb && svgData.svg) return '';
        return _materialIconBitmapDataUrl(icono);
    }

    function _categoriaVisual(item, catsById) {
        try {
            var cats = window.finanzasData && window.finanzasData.categorias;
            var cat = (cats && item.categoriaId)
                ? (catsById ? (catsById[item.categoriaId] || null)
                            : cats.find(function (c) { return c.id === item.categoriaId; }))
                : null;
            if (!cat && cats && item.categoria) {
                cat = cats.find(function (c) {
                    return c.icon === item.categoria.icono
                        || (item.categoria.nombre && c.name === item.categoria.nombre)
                        || (item.categoria.color && c.color === item.categoria.color && c.icon === item.categoria.icono);
                });
            }
            var icono = (cat && cat.icon) || (item.categoria && item.categoria.icono) || 'category';
            var svgData = (item.categoria && item.categoria.svgData)
                || (cat && cat.svgData)
                || (typeof window._getSvgDataForIcon === 'function' ? window._getSvgDataForIcon(icono) : null)
                || null;
            var iconoImagen = (cat && cat.iconoImagen) || (item.categoria && item.categoria.iconoImagen) || null;

            return {
                color: (cat && cat.color) || (item.categoria && item.categoria.color) || null,
                icono: icono,
                svgData: svgData,
                iconoImagen: iconoImagen
            };
        } catch (e) {
            return { color: null, icono: 'category', svgData: null };
        }
    }

    function _descripcionTarea(t) {
        var txt = (t.nota && t.nota.trim())
            ? t.nota.trim()
            : ((t.desc && t.desc.trim())
                ? t.desc.trim()
                : (t.descripcion && t.descripcion.trim() ? t.descripcion.trim() : ''));
        return txt ? txt.substring(0, 120) : (t.nombre || 'Tarea');
    }

    function _descripcionRecurrente(item, esHabito) {
        var txt = (item.desc && item.desc.trim())
            ? item.desc.trim()
            : ((item.nota && item.nota.trim())
                ? item.nota.trim()
                : (item.descripcion && item.descripcion.trim() ? item.descripcion.trim() : ''));
        if (txt) return txt.substring(0, 120);
        return item.nombre || (esHabito ? 'Habito' : 'Tarea recurrente');
    }

    function _parseReminderTimerTarget(item) {
        if (!item || !item.esRecordatorio || !item.timerTargetAt) return null;
        var target = new Date(item.timerTargetAt);
        return isNaN(target.getTime()) ? null : target;
    }

    function _debeDispararse(item, dateStr, appWd) {
        var frec       = item.frecuencia || 'todos_dias';
        var diasSemana = item.diasSemana || [];
        var diasMes    = item.diasMes    || [];

        if (frec === 'todos_dias' || frec === 'cada_x_dias' || frec === 'veces_periodo') return true;
        if (frec === 'dias_semana') {
            var activos = diasSemana.length ? diasSemana : [0, 1, 2, 3, 4];
            return activos.indexOf(appWd) >= 0;
        }
        if (diasSemana.length) return diasSemana.indexOf(appWd) >= 0;
        if (frec === 'dias_mes' && diasMes.length) {
            return diasMes.indexOf(parseInt(dateStr.split('-')[2])) >= 0;
        }
        return true;
    }

    function _resizarFotoBase64(dataUrl, size) {
        try {
            var img = new Image();
            img.src = dataUrl;
            if (!img.naturalWidth) return '';
            var canvas = document.createElement('canvas');
            canvas.width = size; canvas.height = size;
            var ctx = canvas.getContext('2d');
            var s = Math.min(img.naturalWidth, img.naturalHeight);
            var sx = (img.naturalWidth - s) / 2;
            var sy = (img.naturalHeight - s) / 2;
            ctx.drawImage(img, sx, sy, s, s, 0, 0, size, size);
            return canvas.toDataURL('image/jpeg', 0.75).split(',')[1] || '';
        } catch (e) { return ''; }
    }

    function _buildNotifsNative(data) {
        _stats.builds++;
        var notifs = [];
        var now    = new Date();
        var hoy    = _hoyStr();
        // Ruta plugin (@capacitor/local-notifications): solo usa
        // id/titulo/cuerpo/timestamp/tipo/itemId. Generar bitmaps de
        // icono en canvas, redimensionar fotos base64 y copiar el SVG
        // en cada aviso era trabajo puro tirado a la basura en cada
        // guardado (y dos veces: lote + contador). Solo el puente
        // AndroidNotificador antiguo consume esos campos.
        var completo = !!_getAndroid();
        var catsById = null;
        if (completo) {
            catsById = Object.create(null);
            ((window.finanzasData && window.finanzasData.categorias) || []).forEach(function (c) {
                if (c && c.id) catsById[c.id] = c;
            });
        }
        // Días de la ventana recurrente precalculados una vez, no por item.
        var diasVentana = [];
        for (var dv = 0; dv < DAYS_AHEAD; dv++) {
            var fd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dv);
            diasVentana.push({
                dateStr: _dateToStr(fd), appWd: _appWeekday(fd),
                y: fd.getFullYear(), m: fd.getMonth(), d: fd.getDate()
            });
        }

        (data.tareas || []).forEach(function (t) {
            if (t.completada) return;
            var timerTarget = _parseReminderTimerTarget(t);
            var visual = completo ? _categoriaVisual(t, catsById) : null;
            var color  = (visual && visual.color) || (t.esRecordatorio ? '#22d3ee' : '#f59e0b');
            var cuerpo = _descripcionTarea(t);
            var svgData = visual ? (visual.svgData || null) : null;
            var iconBitmapDataUrl = visual ? _resolveIconBitmapDataUrl(visual.icono, svgData) : '';
            var _img = visual ? (visual.iconoImagen || '') : '';
            var iconName = visual ? (visual.icono || 'category')
                                  : ((t.categoria && t.categoria.icono) || 'category');
            var fotoUrl = (_img && _img.startsWith('http')) ? _img : '';
            var fotoBase64 = (!fotoUrl && _img && _img.startsWith('data:')) ? _resizarFotoBase64(_img, 192) : '';

            if (timerTarget) {
                if (timerTarget <= now) return;
                notifs.push({
                    id:        _hashId('tarea_timer_' + t.id + '_' + timerTarget.getTime()),
                    titulo:    t.nombre || (t.esRecordatorio ? 'Recordatorio' : 'Tarea'),
                    cuerpo:    cuerpo,
                    colorHex:  color,
                    itemId:    t.id,
                    tipo:      'tarea',
                    iconName:  iconName,
                    svgVb:     (svgData && svgData.vb) ? String(svgData.vb) : '',
                    svgContent:(svgData && svgData.svg) ? String(svgData.svg) : '',
                    iconBitmapDataUrl: iconBitmapDataUrl,
                    fotoUrl:    fotoUrl,
                    fotoBase64: fotoBase64,
                    horaOriginal: _padTime(timerTarget.getHours(), timerTarget.getMinutes()),
                    puntual: true,
                    temporizador: true,
                    esRecordatorio: !!t.esRecordatorio,
                    timestamp: timerTarget.getTime()
                });
                return;
            }

            if (t.fecha && t.fecha < hoy) return;
            var recs = (t.recordatorios && t.recordatorios.length) ? t.recordatorios : (t.hora ? [t.hora] : []);
            if (!recs.length) return;

            recs.forEach(function (horaStr, i) {
                var hm = _parseHM(horaStr);
                var dt = new Date((t.fecha || hoy) + 'T' + _padTime(hm.hour, hm.minute) + ':00');
                if (dt <= now) return;
                notifs.push({
                    id:        _hashId('tarea_' + t.id + '_' + i),
                    titulo:    t.nombre || (t.esRecordatorio ? 'Recordatorio' : 'Tarea'),
                    cuerpo:    cuerpo,
                    colorHex:  color,
                    itemId:    t.id,
                    tipo:      'tarea',
                    iconName:  iconName,
                    svgVb:     (svgData && svgData.vb) ? String(svgData.vb) : '',
                    svgContent:(svgData && svgData.svg) ? String(svgData.svg) : '',
                    iconBitmapDataUrl: iconBitmapDataUrl,
                    fotoUrl:    fotoUrl,
                    fotoBase64: fotoBase64,
                    horaOriginal: _padTime(hm.hour, hm.minute),
                    puntual: true,
                    esRecordatorio: !!t.esRecordatorio,
                    timestamp: dt.getTime()
                });
            });
        });

        var recurrentes = (data.habitos || []).concat(data.tareasRecurrentes || []);
        recurrentes.forEach(function (item) {
            if (item.fechaFin && item.fechaFin < hoy) return;
            var recs = (item.recordatorios && item.recordatorios.length) ? item.recordatorios : (item.hora ? [item.hora] : []);
            if (!recs.length) return;
            var esHabito = !item.subtipo || item.subtipo === 'habito' || item.subtipo === 'sino' || item.subtipo === 'cantidad' || item.subtipo === 'lista';
            var visual = completo ? _categoriaVisual(item, catsById) : null;
            var color  = (visual && visual.color) || (esHabito ? '#10b981' : '#60a5fa');
            var cuerpo = _descripcionRecurrente(item, esHabito);
            var tipo   = item.subtipo || (esHabito ? 'habito' : 'recurrente');
            var svgData = visual ? (visual.svgData || null) : null;
            var iconBitmapDataUrl = visual ? _resolveIconBitmapDataUrl(visual.icono, svgData) : '';
            var _img2 = visual ? (visual.iconoImagen || '') : '';
            var iconName = visual ? (visual.icono || 'category')
                                  : ((item.categoria && item.categoria.icono) || 'category');
            var recsParsed = recs.map(function (horaStr) { return _parseHM(horaStr); });
            var fotoUrl = (_img2 && _img2.startsWith('http')) ? _img2 : '';
            var fotoBase64 = (!fotoUrl && _img2 && _img2.startsWith('data:')) ? _resizarFotoBase64(_img2, 192) : '';

            for (var d = 0; d < DAYS_AHEAD; d++) {
                var dia = diasVentana[d];
                var dateStr = dia.dateStr;
                if (item.fechaFin && dateStr > item.fechaFin) break;
                if (item.fechaInicio && dateStr < item.fechaInicio) continue;
                if (!_debeDispararse(item, dateStr, dia.appWd)) continue;

                recsParsed.forEach(function (hm, i) {
                    var dt = new Date(dia.y, dia.m, dia.d, hm.hour, hm.minute);
                    if (dt <= now) return;
                    notifs.push({
                        id:        _hashId(item.id + '_' + dateStr + '_' + i),
                        titulo:    item.nombre || 'Recordatorio',
                        cuerpo:    cuerpo,
                        colorHex:  color,
                        itemId:    item.id,
                        tipo:      tipo,
                        iconName:  iconName,
                        svgVb:     (svgData && svgData.vb) ? String(svgData.vb) : '',
                        svgContent:(svgData && svgData.svg) ? String(svgData.svg) : '',
                        iconBitmapDataUrl: iconBitmapDataUrl,
                        fotoUrl:    fotoUrl,
                        fotoBase64: fotoBase64,
                        horaOriginal: _padTime(hm.hour, hm.minute),
                        puntual: false,
                        esHabito: esHabito,
                        fecha: dateStr,
                        timestamp: dt.getTime()
                    });
                });
            }
        });

        // Pagos programados: un aviso por pago a las 07:00 del día de
        // ejecución (David, 2026-12-31; antes 00:00), solo los de la
        // ventana de 30 días; la ventana se renueva al abrir/cambiar
        // de día/sincronizar. Mismo id determinista por pago: al abrir
        // la APK nueva, el lote de las 07:00 sustituye en el SO al de
        // las 00:00 ya agendado. Tipo propio sin temporizador: el
        // contador nativo ni lo mira.
        var limiteProg = new Date(now.getFullYear(), now.getMonth(), now.getDate() + DAYS_AHEAD, 23, 59, 59);
        ((window.finanzasData && window.finanzasData.programados) || []).forEach(function (p) {
            if (!p || !p.scheduledDate) return;
            var dt = new Date(p.scheduledDate + 'T07:00:00');
            if (isNaN(dt.getTime()) || dt <= now || dt > limiteProg) return;
            var esIngreso = p.type === 'INCOME';
            var importe = Math.abs(Number(p.amount) || 0)
                .toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            var cuenta = p.accountName || p.fromAccountName || 'Sin cuenta';
            notifs.push({
                id:        _hashId('programado_' + p.id),
                titulo:    esIngreso ? 'Ingreso programado ejecutado' : 'Pago programado ejecutado',
                cuerpo:    (p.note || (esIngreso ? 'Ingreso' : 'Gasto')) + ' · '
                           + (esIngreso ? '+' : '-') + importe + ' € · ' + cuenta,
                colorHex:  esIngreso ? '#10b981' : '#ef4444',
                itemId:    p.id,
                tipo:      'programado',
                channelId: 'programados',
                iconName:  'schedule_send',
                svgVb: '', svgContent: '', iconBitmapDataUrl: '',
                fotoUrl: '', fotoBase64: '',
                horaOriginal: '07:00',
                puntual: true,
                timestamp: dt.getTime()
            });
        });

        // Ahorro programado de huchas: aviso a las 09:00 del día de
        // apartado (el apartado virtual se hace al abrir la app).
        ((window.finanzasData && window.finanzasData.huchas) || []).forEach(function (h) {
            var cfg = h && h.ahorroProg;
            if (!cfg || !cfg.activo || h.estado !== 'activa' || !(Number(h.planMensual) > 0)) return;
            var movs = (window.finanzasData && window.finanzasData.huchaMovimientos) || [];
            for (var k = 0; k < 2; k++) {
                var base = new Date(now.getFullYear(), now.getMonth() + k, 1);
                var ultimo = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
                var dia = cfg.dia === 'ultimo' ? ultimo
                    : Math.min(Math.max(1, Number(cfg.dia) || 1), ultimo);
                var dt = new Date(base.getFullYear(), base.getMonth(), dia, 9, 0);
                var periodo = base.getFullYear() + '-' + String(base.getMonth() + 1).padStart(2, '0');
                if (cfg.periodos && cfg.periodos[periodo]) continue;
                if (movs.some(function (m) {
                    return m && String(m.huchaId) === String(h.id) &&
                        m.periodoAutomatico === periodo;
                })) continue;
                if (dt <= now || dt > limiteProg) continue;
                var importeH = Number(h.planMensual)
                    .toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                notifs.push({
                    id:        _hashId('hucha_ahorro_' + h.id + '_' + periodo),
                    titulo:    'Ahorro programado',
                    cuerpo:    'Hoy tocan ' + importeH + ' € para «' + (h.nombre || 'tu hucha') + '»' +
                               (cfg.activoNombre ? ' desde ' + cfg.activoNombre : ''),
                    colorHex:  '#0ea5e9',
                    itemId:    h.id,
                    tipo:      'hucha-ahorro',
                    channelId: 'huchas',
                    iconName:  'savings',
                    svgVb: '', svgContent: '', iconBitmapDataUrl: '',
                    fotoUrl: '', fotoBase64: '',
                    horaOriginal: '09:00',
                    puntual: true,
                    timestamp: dt.getTime()
                });
                break;
            }
        });

        return notifs;
    }

    function _getAndroid() {
        return window.AndroidNotificador || null;
    }

    function _guardarIds(ids) {
        try { localStorage.setItem(LS_KEY, JSON.stringify(ids)); } catch (e) {}
    }

    function _getIds() {
        try { return JSON.parse(localStorage.getItem(LS_KEY) || '[]'); } catch (e) { return []; }
    }

    // Cupo de 200: primero la próxima ocurrencia de cada recurrente
    // (el hábito de las 10:00 nunca queda fuera), después los
    // recordatorios/tareas puntuales por fecha, y el resto de
    // ocurrencias recurrentes hasta llenar.
    function _seleccionarNotifs(notifs) {
        var ordenadas = notifs.slice().sort(function (a, b) { return a.timestamp - b.timestamp; });
        var puntuales = ordenadas.filter(function (n) { return n.puntual; });
        var recurrentes = ordenadas.filter(function (n) { return !n.puntual; });
        var vistos = Object.create(null);
        var reservadas = [];
        var restoRecurrentes = [];
        recurrentes.forEach(function (n) {
            if (!vistos[n.itemId]) { vistos[n.itemId] = true; reservadas.push(n); }
            else restoRecurrentes.push(n);
        });
        return reservadas.concat(puntuales, restoRecurrentes).slice(0, 200);
    }


    // ── Firma de avisos relevantes ──────────────────────────────────
    // Firma barata de SOLO los campos que _buildNotifsNative consume,
    // sin expandir 30 días ni tocar canvas/fotos. Guardar compra,
    // marcar registros de un hábito o editar texto sin aviso deja la
    // firma intacta y no se reprograma nada (antes: build completo +
    // schedule de 200 + getPending + segundo build para el contador
    // en CADA guardarAgendaData, viniera de donde viniera).
    // Dos mitades: puntuales (tareas/recordatorios: cambio = programa
    // ya, sin ceder hilo, por si cierra la app justo después) y
    // recurrentes (hábitos/recurrentes/visual/día: cambio = coalescer
    // ráfagas y ceder hilo; el aviso anterior sigue vivo mientras).
    // El cubo de día en recurrentes renueva la ventana de 30 días al
    // cambiar de fecha, una sola vez.
    // Serializar y comparar la cadena: la igualdad de strings es
    // nativa y rápida, sin bucle carácter a carácter ni colisiones
    // de hash que pudieran esconder un aviso nuevo.
    function _serializarPartes(partes) {
        return JSON.stringify(partes);
    }
    // Fotos/SVG en base64 pueden pesar MB: para la firma basta
    // longitud + extremos (el icono/nombre ya va aparte).
    function _muestraGrande(v) {
        if (!v) return '';
        var txt = String(v);
        return txt.length <= 160 ? txt
            : txt.length + ':' + txt.slice(0, 80) + ':' + txt.slice(-80);
    }
    function _firmaVisual(item, completo, partes) {
        if (!completo) return; // ruta plugin: el visual no se programa
        var cat = item.categoria || {};
        partes.push(item.categoriaId || '', cat.icono || '', cat.color || '',
            cat.nombre || '', _muestraGrande(cat.iconoImagen),
            _muestraGrande(cat.svgData && cat.svgData.svg),
            (cat.svgData && cat.svgData.vb) || '');
    }
    function _firmaAvisos(data) {
        _stats.firmas++;
        var completo = !!_getAndroid();
        var hoy = _hoyStr();
        var ahora = Date.now();
        var puntuales = [hoy, 'programados-07'];
        (data.tareas || []).forEach(function (t) {
            if (!t || t.completada) return;
            var target = _parseReminderTimerTarget(t);
            if (target) {
                if (target.getTime() <= ahora) return;
            } else {
                if (t.fecha && t.fecha < hoy) return;
                var recs = (t.recordatorios && t.recordatorios.length) ? t.recordatorios : (t.hora ? [t.hora] : []);
                if (!recs.length) return;
            }
            puntuales.push(t.id || '', t.esRecordatorio ? 1 : 0, t.nombre || '',
                _descripcionTarea(t), t.fecha || '', t.hora || '',
                (t.recordatorios || []).join(','), t.timerTargetAt || '');
            _firmaVisual(t, completo, puntuales);
        });
        // Programados próximos: fecha/importe/tipo/cuenta/categoría/nota
        // en la firma; editar, borrar o deshacer reprograma el lote.
        var limiteFirma = new Date();
        limiteFirma.setDate(limiteFirma.getDate() + DAYS_AHEAD);
        var limiteFirmaStr = _dateToStr(limiteFirma);
        ((window.finanzasData && window.finanzasData.programados) || []).forEach(function (p) {
            if (!p || !p.scheduledDate || p.scheduledDate < hoy || p.scheduledDate > limiteFirmaStr) return;
            puntuales.push('prog', p.id || '', p.scheduledDate, p.type || '',
                p.amount == null ? '' : String(p.amount),
                p.accountName || p.fromAccountName || '',
                p.categoryId || '', p.note || '', p.comment || '', p.subtag || '');
        });
        ((window.finanzasData && window.finanzasData.huchas) || []).forEach(function (h) {
            var cfg = h && h.ahorroProg;
            if (!cfg || !cfg.activo) return;
            puntuales.push('hucha', h.id || '', h.nombre || '', String(h.planMensual || ''),
                String(cfg.dia || ''), cfg.activoNombre || '', h.estado || '',
                JSON.stringify(cfg.periodos || {}));
        });
        var recurrentes = [hoy];
        var items = (data.habitos || []).concat(data.tareasRecurrentes || []);
        items.forEach(function (item) {
            if (!item) return;
            if (item.fechaFin && item.fechaFin < hoy) return;
            var recs = (item.recordatorios && item.recordatorios.length) ? item.recordatorios : (item.hora ? [item.hora] : []);
            if (!recs.length) return;
            var esHabito = !item.subtipo || item.subtipo === 'habito' || item.subtipo === 'sino' || item.subtipo === 'cantidad' || item.subtipo === 'lista';
            recurrentes.push('habito-acciones-v1', item.id || '', item.subtipo || '', item.nombre || '',
                _descripcionRecurrente(item, esHabito), item.hora || '',
                recs.join(','), item.frecuencia || '',
                (item.diasSemana || []).join(','), (item.diasMes || []).join(','),
                item.fechaInicio || '', item.fechaFin || '');
            _firmaVisual(item, completo, recurrentes);
        });
        if (completo) {
            // El visual resuelto puede venir de la categoría de finanzas.
            ((window.finanzasData && window.finanzasData.categorias) || []).forEach(function (c) {
                if (!c) return;
                recurrentes.push('cat', c.id || '', c.icon || '', c.color || '',
                    c.name || '', _muestraGrande(c.iconoImagen),
                    _muestraGrande(c.svgData && c.svgData.svg),
                    (c.svgData && c.svgData.vb) || '');
            });
        }
        return { puntuales: _serializarPartes(puntuales), recurrentes: _serializarPartes(recurrentes) };
    }

    var _firmaProgramada = null;  // última firma con lote ya en el SO
    var _firmaIntentada = null;   // última firma cuyo lote falló (permiso)
    var _reintentoTras = 0;
    var _notifsCache = null;      // avisos construidos del último lote
    var _contadorFirma = null;
    var _contadorObjetivo = 0;
    var _timerCoalescer = null;

    var _permisoOk = false;
    var _canalOk = false;
    var _accionesOk = false;
    var _exactaComprobada = false;

    async function _prepararPlugin(ln) {
        if (!_permisoOk) {
            try {
                var perm = await ln.requestPermissions();
                if (perm && perm.display && perm.display !== 'granted') return false;
                _permisoOk = true;
            } catch (e) { /* si falla la comprobación, se intenta programar igual */ }
        }
        if (!_canalOk) {
            try {
                if (ln.createChannel) {
                    await ln.createChannel({
                        id: 'agenda', name: 'Tareas y recordatorios',
                        description: 'Avisos de tareas, habitos y recordatorios',
                        importance: 5, visibility: 1, vibration: true
                    });
                    await ln.createChannel({
                        id: 'programados', name: 'Pagos programados',
                        description: 'Aviso al ejecutarse un pago programado',
                        importance: 5, visibility: 1, vibration: true
                    });
                    await ln.createChannel({
                        id: 'huchas', name: 'Huchas',
                        description: 'Aviso del ahorro programado de tus huchas',
                        importance: 5, visibility: 1, vibration: true
                    });
                }
                _canalOk = true;
            } catch (e) {}
        }
        if (!_accionesOk) {
            try {
                if (ln.registerActionTypes) {
                    await ln.registerActionTypes({
                        types: [{
                            id: ACTION_TYPE_HABITO,
                            actions: [
                                { id: 'logrado', title: 'Logrado' },
                                { id: 'posponer', title: 'Posponer' }
                            ]
                        }]
                    });
                }
                _accionesOk = true;
            } catch (e) {}
        }
        if (!_exactaComprobada) {
            _exactaComprobada = true;
            try {
                if (ln.checkExactNotificationSetting) {
                    var exact = await ln.checkExactNotificationSetting();
                    if (exact && exact.exact_alarm && exact.exact_alarm !== 'granted' && ln.requestExactNotificationSetting) {
                        await ln.requestExactNotificationSetting();
                    }
                }
            } catch (e) {}
        }
        return true;
    }

    // Contador nativo en la barra de estado: un solo contador, el
    // recordatorio puntual con temporizador más próximo, visible
    // desde que se crea (como el temporizador nativo, aunque falten
    // 83 min). Hábitos, recurrentes y calendario NO tienen cuenta
    // atrás previa ni relevo: solo su notificación normal a su hora
    // (David, 2026-12-22). Sin plugin (web/APK antigua), nada.
    // Reutiliza los avisos ya construidos para el lote (o la caché):
    // antes reconstruía TODO otra vez solo para el contador.
    function _sincronizarContador(notifs) {
        try {
            var contador = Capacitor.Plugins && Capacitor.Plugins.ContadorRecordatorio;
            if (!contador) return;
            if (!window._sesionConfirmada || !window.agendaData) {
                if (_contadorFirma !== 'sin-sesion') {
                    _contadorFirma = 'sin-sesion';
                    _contadorObjetivo = 0;
                    if (contador.cancelar) contador.cancelar();
                }
                return;
            }
            var lista = notifs || _notifsCache;
            if (!lista) { lista = _buildNotifsNative(window.agendaData); _notifsCache = lista; }
            var ahora = Date.now();
            var candidatos = lista
                .filter(function (n) {
                    return n.timestamp > ahora && n.temporizador && n.puntual && n.esRecordatorio;
                })
                .sort(function (a, b) { return a.timestamp - b.timestamp; });
            var proximo = candidatos[0] || null;
            var siguiente = null;
            for (var i = 1; i < candidatos.length; i++) {
                if (candidatos[i].itemId !== (proximo && proximo.itemId)) { siguiente = candidatos[i]; break; }
            }
            var payload = proximo ? {
                titulo: proximo.titulo || 'Recordatorio',
                cuerpo: proximo.cuerpo || '',
                objetivo: proximo.timestamp,
                desdeCreacion: true,
                siguienteTitulo: siguiente ? (siguiente.titulo || 'Recordatorio') : '',
                siguienteCuerpo: siguiente ? (siguiente.cuerpo || '') : '',
                siguienteObjetivo: siguiente ? siguiente.timestamp : 0,
                siguienteDesdeCreacion: !!siguiente
            } : null;
            var firmaContador = payload ? JSON.stringify(payload) : 'sin-contador';
            if (firmaContador === _contadorFirma) return;
            _contadorFirma = firmaContador;
            _contadorObjetivo = proximo ? proximo.timestamp : 0;
            _stats.contadorEnvios++;
            if (payload && contador.programar) {
                contador.programar(payload);
            } else if (contador.cancelar) {
                contador.cancelar();
            }
        } catch (e) { console.warn('[NotifAgenda] contador:', e); }
    }

    async function _programarConPlugin(notifs, prevIds) {
        // APK Capacitor nueva: no existe el puente AndroidNotificador de
        // la app original; se programa con @capacitor/local-notifications.
        var ln = Capacitor.Plugins && Capacitor.Plugins.LocalNotifications;
        if (!ln) return false;
        if (!(await _prepararPlugin(ln))) return false;
        var seleccionadas = _seleccionarNotifs(notifs);
        var nuevosIds = seleccionadas.map(function (n) { return n.id; });
        if (seleccionadas.length) {
            // Programar primero el lote nuevo y cancelar después solo
            // los ids que ya no están: si el lote falla, los avisos
            // anteriores siguen vivos en vez de quedarse a cero.
            var aProgramar = seleccionadas.map(function (n) {
                var notif = {
                    id: n.id,
                    title: n.titulo,
                    body: n.cuerpo,
                    channelId: n.channelId || 'agenda',
                    schedule: { at: new Date(n.timestamp), allowWhileIdle: true },
                    extra: {
                        tipo: n.tipo, itemId: n.itemId,
                        esHabito: !!n.esHabito, fecha: n.fecha || '',
                        horaOriginal: n.horaOriginal || '',
                        titulo: n.titulo || '', cuerpo: n.cuerpo || ''
                    }
                };
                if (n.esHabito) notif.actionTypeId = ACTION_TYPE_HABITO;
                return notif;
            });
            _stats.lotes++;
            await ln.schedule({ notifications: aProgramar });
            // Verificación: los puntuales deben constar como pendientes;
            // si falta alguno, se reintenta solo ese.
            try {
                if (ln.getPending) {
                    var pendientes = await ln.getPending();
                    var idsPendientes = Object.create(null);
                    ((pendientes && pendientes.notifications) || []).forEach(function (n) { idsPendientes[n.id] = true; });
                    var faltan = aProgramar.filter(function (n, i) {
                        return seleccionadas[i].puntual && !idsPendientes[n.id];
                    });
                    if (faltan.length) await ln.schedule({ notifications: faltan });
                }
            } catch (e) {}
        }
        var aCancelar = prevIds.filter(function (id) { return nuevosIds.indexOf(id) === -1; });
        if (aCancelar.length && ln.cancel) {
            try { await ln.cancel({ notifications: aCancelar.map(function (id) { return { id: id }; }) }); } catch (e) {}
        }
        _guardarIds(nuevosIds);
        return true;
    }

    // Reprogramaciones serializadas: una en curso y, si llegan más
    // mientras tanto, una sola repetición con los datos más recientes.
    // Así dos guardados seguidos no se cancelan los avisos entre sí.
    var _programando = false;
    var _reprogramarPendiente = false;

    async function _programarSerializado() {
        if (_programando) { _reprogramarPendiente = true; return; }
        _programando = true;
        try {
            do {
                _reprogramarPendiente = false;
                if (!window._sesionConfirmada || !window.agendaData) break;
                var firma = _firmaAvisos(window.agendaData);
                if (_firmaProgramada
                        && firma.puntuales === _firmaProgramada.puntuales
                        && firma.recurrentes === _firmaProgramada.recurrentes) {
                    // Nada relevante cambió: ni lote ni contador. Solo
                    // si el objetivo del contador ya venció se refresca
                    // desde la caché construida, sin reconstruir.
                    if (_contadorObjetivo && _contadorObjetivo <= Date.now()) {
                        _sincronizarContador();
                    }
                    break;
                }
                var android = _getAndroid();
                var prevIds = _getIds();
                var notifs = _buildNotifsNative(window.agendaData);
                _notifsCache = notifs;
                var ok = true;
                if (android) {
                    if (prevIds.length) android.cancelarNotificaciones(JSON.stringify(prevIds));
                    _guardarIds(notifs.length ? notifs.map(function (n) { return n.id; }) : []);
                    if (notifs.length) android.agendarNotificaciones(JSON.stringify(notifs));
                } else {
                    ok = await _programarConPlugin(notifs, prevIds);
                }
                if (ok) {
                    _firmaProgramada = firma;
                    _firmaIntentada = null;
                    _reintentoTras = 0;
                } else {
                    // Sin permiso/plugin: no reintentar en cada guardado
                    // (requestPermissions en ráfaga); un cambio puntual
                    // nuevo sí reintenta ya, y al volver a primer plano
                    // pasado el respiro también.
                    _firmaIntentada = firma;
                    _reintentoTras = Date.now() + 60000;
                }
                _sincronizarContador(notifs);
            } while (_reprogramarPendiente);
        } catch (e) {
            console.warn('[NotifAgenda] programar:', e);
        } finally {
            _programando = false;
        }
    }

    function programarNotificacionesAgenda() {
        if (!window._sesionConfirmada || !window.agendaData) return;
        var firma = _firmaAvisos(window.agendaData);
        if (_firmaIntentada
                && firma.puntuales === _firmaIntentada.puntuales
                && firma.recurrentes === _firmaIntentada.recurrentes
                && Date.now() < _reintentoTras) return;
        var base = _firmaProgramada || _firmaIntentada;
        if (base && firma.puntuales === base.puntuales
                && firma.recurrentes === base.recurrentes) {
            if (_firmaProgramada) {
                if (_contadorObjetivo && _contadorObjetivo <= Date.now()) {
                    _sincronizarContador();
                }
                return;
            }
            if (Date.now() < _reintentoTras) return;
        }
        var puntualCambio = !base || firma.puntuales !== base.puntuales;
        if (puntualCambio || _programando) {
            // Recordatorio/tarea puntual nuevo, editado o borrado (o
            // primer lote): programa YA, sin coalescer ni ceder hilo,
            // para que el aviso quede en el SO aunque cierre la app
            // justo después de crear. Si ya hay un lote en curso, la
            // repetición serializada lo recoge con los datos últimos.
            if (_timerCoalescer) { clearTimeout(_timerCoalescer); _timerCoalescer = null; }
            _programarSerializado();
            return;
        }
        // Solo recurrentes/visual/cambio de día: coalescer la ráfaga y
        // ceder el hilo antes de construir/programar. El temporizador
        // no se reinicia, así una ráfaga continua no lo pospone sin fin.
        if (_timerCoalescer) return;
        _timerCoalescer = setTimeout(function () {
            _timerCoalescer = null;
            _programarSerializado();
        }, 250);
    }

    // Logrado de hábito: en veces/día suma UNA repetición (1/3 -> 2/3,
    // nunca completa de golpe); en sí/no (y resto de subtipos de una
    // sola vez) lo deja completado. Si ya está en el objetivo, nada.
    function _aplicarLogradoHabito(item, fecha) {
        if (!item) return false;
        if (!item.registros) item.registros = [];
        var goal = (item.frecuencia === 'veces_periodo' && item.vecesPeriodoPer === 'dia')
            ? Math.max(1, Number(item.vecesPeriodo) || 1) : 1;
        var hechos = item.registros.filter(function (r) {
            return r.fecha === fecha && r.completado === true;
        }).length;
        if (hechos >= goal) return false;
        if (goal > 1) {
            item.registros.push({ fecha: fecha, completado: true });
            return true;
        }
        var reg = item.registros.find(function (r) { return r.fecha === fecha; });
        if (reg) { reg.completado = true; delete reg.explicit; }
        else item.registros.push({ fecha: fecha, completado: true });
        return true;
    }

    function _leerAccionesPendientes() {
        try {
            var raw = localStorage.getItem(LS_ACCIONES_PENDIENTES);
            var lista = raw ? JSON.parse(raw) : [];
            return Array.isArray(lista) ? lista : [];
        } catch (e) { return []; }
    }

    function _guardarAccionesPendientes(lista) {
        try {
            if (lista && lista.length) localStorage.setItem(LS_ACCIONES_PENDIENTES, JSON.stringify(lista));
            else localStorage.removeItem(LS_ACCIONES_PENDIENTES);
        } catch (e) {}
    }

    function _encolarAccion(accion) {
        var lista = _leerAccionesPendientes();
        lista.push(accion);
        _guardarAccionesPendientes(lista);
    }

    // Aplica los Logrado encolados cuando ya hay sesión y datos: la
    // acción puede abrir la app desde cerrada, antes de que carguen.
    function _aplicarAccionesEncoladas() {
        if (!window._sesionConfirmada || !window.agendaData) return;
        var lista = _leerAccionesPendientes();
        if (!lista.length) return;
        _guardarAccionesPendientes([]);
        window._notifAplicarAccionesPendientes(lista);
    }

    // Posponer: repite SOLO este aviso a los 10 minutos, con las
    // mismas acciones; no mueve la hora programada del hábito.
    async function _posponerNotificacionHabito(extra) {
        try {
            var ln = Capacitor.Plugins && Capacitor.Plugins.LocalNotifications;
            if (!ln || !ln.schedule || !extra || !extra.itemId) return;
            if (!(await _prepararPlugin(ln))) return;
            var cuando = Date.now() + POSPONER_MS;
            await ln.schedule({
                notifications: [{
                    id: _hashId('habito_pospuesto_' + extra.itemId + '_' + cuando),
                    title: extra.titulo || 'Hábito',
                    body: extra.cuerpo || extra.titulo || 'Hábito',
                    channelId: 'agenda',
                    schedule: { at: new Date(cuando), allowWhileIdle: true },
                    actionTypeId: ACTION_TYPE_HABITO,
                    extra: extra
                }]
            });
        } catch (e) { console.warn('[NotifAgenda] posponer:', e); }
    }

    var _listenerAccionesOk = false;
    function _registrarListenerAcciones() {
        if (_listenerAccionesOk) return;
        try {
            var ln = Capacitor.Plugins && Capacitor.Plugins.LocalNotifications;
            if (!ln || !ln.addListener) return;
            _listenerAccionesOk = true;
            ln.addListener('localNotificationActionPerformed', function (evento) {
                try {
                    if (!evento || !evento.actionId || evento.actionId === 'tap') return;
                    var notif = evento.notification || {};
                    var extra = notif.extra || {};
                    if (!extra.itemId) return;
                    if (evento.actionId === 'posponer') {
                        _posponerNotificacionHabito(extra);
                        return;
                    }
                    if (evento.actionId !== 'logrado') return;
                    var accion = {
                        accion: 'logrado',
                        tipo: extra.tipo || 'habito',
                        itemId: extra.itemId,
                        fecha: extra.fecha || _hoyStr()
                    };
                    if (window._sesionConfirmada && window.agendaData) {
                        window._notifAplicarAccionesPendientes([accion]);
                    } else {
                        _encolarAccion(accion);
                    }
                } catch (e) { console.warn('[NotifAgenda] accion:', e); }
            });
        } catch (e) {}
    }

    window._notifLogradoNativo = function (tipo, itemId, fecha) {
        try {
            var data = window.agendaData;
            if (!data) return;
            var hoy = _hoyStr();
            if (tipo === 'tarea') {
                var t = (data.tareas || []).find(function (x) { return x.id === itemId; });
                if (t) { t.estado = 'completada'; t.completada = true; if (typeof guardarAgendaData === 'function') guardarAgendaData(); }
            } else {
                var esHabito = (tipo === 'habito' || tipo === 'sino' || tipo === 'cantidad' || tipo === 'lista');
                var arr  = esHabito ? (data.habitos || []) : (data.tareasRecurrentes || []);
                var item = arr.find(function (x) { return x.id === itemId; });
                if (item) {
                    var cambiado = esHabito
                        ? _aplicarLogradoHabito(item, fecha || hoy)
                        : (function () {
                            if (!item.registros) item.registros = [];
                            var idx = item.registros.findIndex(function (r) { return r.fecha === (fecha || hoy); });
                            if (idx >= 0) item.registros[idx].completado = true;
                            else item.registros.push({ fecha: fecha || hoy, completado: true });
                            return true;
                        })();
                    if (cambiado && typeof guardarAgendaData === 'function') guardarAgendaData();
                }
            }
            if (typeof _renderPreservandoDesc === 'function') _renderPreservandoDesc();
            if (typeof renderHabitosSection === 'function') renderHabitosSection();
        } catch (e) { console.warn('[NotifAgenda] logradoNativo:', e); }
    };

    function _aplicarHoraPospuesta(item, horaOriginal, horaNueva) {
        if (!item) return false;
        var changed = false;
        var recs = Array.isArray(item.recordatorios) ? item.recordatorios.slice() : [];

        if (recs.length) {
            if (horaOriginal) {
                var idx = recs.indexOf(horaOriginal);
                if (idx >= 0) {
                    recs[idx] = horaNueva;
                    changed = true;
                } else {
                    recs.push(horaNueva);
                    changed = true;
                }
            } else {
                recs[0] = horaNueva;
                changed = true;
            }

            // Evitar duplicados y mantener orden HH:mm
            recs = Array.from(new Set(recs)).sort();
            item.recordatorios = recs;
            item.hora = recs[0] || item.hora || '';
            return changed;
        }

        if (item.hora) {
            if (horaOriginal && item.hora !== horaOriginal) {
                item.recordatorios = [item.hora, horaNueva].sort();
            } else {
                item.hora = horaNueva;
                item.recordatorios = [horaNueva];
            }
            return true;
        }

        item.hora = horaNueva;
        item.recordatorios = [horaNueva];
        return true;
    }

    // Llamada desde nativo para aplicar acciones pendientes al abrir/reanudar app.
    window._notifAplicarAccionesPendientes = function (acciones) {
        try {
            var data = window.agendaData;
            if (!data || !Array.isArray(acciones) || !acciones.length) return;
            var changed = false;

            acciones.forEach(function (a) {
                if (!a) return;

                // Accion logrado pendiente (app estaba cerrada al pulsar "Logrado")
                if (a.accion === 'logrado') {
                    var tipo = a.tipo || '';
                    var itemId = a.itemId || '';
                    if (!itemId) return;
                    var hoy = a.fecha || _hoyStr();
                    if (tipo === 'tarea') {
                        var t = (data.tareas || []).find(function (x) { return x.id === itemId; });
                        if (t) { t.estado = 'completada'; t.completada = true; changed = true; }
                    } else {
                        var esHabito = (tipo === 'habito' || tipo === 'sino' || tipo === 'cantidad' || tipo === 'lista');
                        var arr2 = esHabito ? (data.habitos || []) : (data.tareasRecurrentes || []);
                        var it2 = arr2.find(function (x) { return x.id === itemId; });
                        if (it2) {
                            if (esHabito) {
                                changed = _aplicarLogradoHabito(it2, hoy) || changed;
                            } else {
                                if (!it2.registros) it2.registros = [];
                                var idx2 = it2.registros.findIndex(function (r) { return r.fecha === hoy; });
                                if (idx2 >= 0) it2.registros[idx2].completado = true;
                                else it2.registros.push({ fecha: hoy, completado: true });
                                changed = true;
                            }
                        }
                    }
                    return;
                }

                if (a.accion !== 'posponer') return;
                var tipo = a.tipo || '';
                var itemId = a.itemId || '';
                var horaOriginal = a.horaOriginal || '';
                var horaNueva = a.horaNueva || '';
                if (!itemId || !horaNueva) return;

                if (tipo === 'tarea') {
                    var t = (data.tareas || []).find(function (x) { return x.id === itemId; });
                    if (t) changed = _aplicarHoraPospuesta(t, horaOriginal, horaNueva) || changed;
                    return;
                }

                var esHabito = (tipo === 'habito' || tipo === 'sino' || tipo === 'cantidad' || tipo === 'lista');
                var arr = esHabito ? (data.habitos || []) : (data.tareasRecurrentes || []);
                var it = arr.find(function (x) { return x.id === itemId; });
                if (it) changed = _aplicarHoraPospuesta(it, horaOriginal, horaNueva) || changed;
            });

            if (changed) {
                if (typeof guardarAgendaData === 'function') guardarAgendaData();
                if (typeof _renderPreservandoDesc === 'function') _renderPreservandoDesc();
                if (typeof renderHabitosSection === 'function') renderHabitosSection();
                if (typeof renderTareasSection === 'function') renderTareasSection();
            }
        } catch (e) {
            console.warn('[NotifAgenda] aplicarPendientes:', e);
        }
    };

    async function _pedirPermiso() {
        try {
            var ln = Capacitor.Plugins && Capacitor.Plugins.LocalNotifications;
            if (ln) await ln.requestPermissions();
        } catch (e) { console.warn('[NotifAgenda] permiso:', e); }
    }

    function _esperarDataYProgramar() {
        if (window.agendaData) { programarNotificacionesAgenda(); return; }
        var intentos = 0;
        var iv = setInterval(function () {
            intentos++;
            if (window.agendaData) { clearInterval(iv); programarNotificacionesAgenda(); }
            else if (intentos > 30) clearInterval(iv);
        }, 500);
    }

    window.programarNotificacionesAgenda = programarNotificacionesAgenda;
    window._cancelarNotificacionesSesion = async function () {
        var prevIds = _getIds();
        _permisoOk = false;
        _canalOk = false;
        _firmaProgramada = null;
        _firmaIntentada = null;
        _reintentoTras = 0;
        _notifsCache = null;
        _contadorFirma = null;
        _contadorObjetivo = 0;
        if (_timerCoalescer) { clearTimeout(_timerCoalescer); _timerCoalescer = null; }
        try {
            var contador = Capacitor.Plugins && Capacitor.Plugins.ContadorRecordatorio;
            if (contador && contador.cancelar) contador.cancelar();
        } catch (e) {}
        try {
            var android = _getAndroid();
            if (android && prevIds.length) android.cancelarNotificaciones(JSON.stringify(prevIds));
            var ln = Capacitor.Plugins && Capacitor.Plugins.LocalNotifications;
            if (ln && ln.cancel) {
                var pendientes = [];
                try {
                    var resultado = ln.getPending ? await ln.getPending() : null;
                    pendientes = (resultado && resultado.notifications) || [];
                } catch (e) {}
                var ids = pendientes.map(function (n) { return n.id; }).filter(Boolean);
                prevIds.forEach(function (id) { if (ids.indexOf(id) === -1) ids.push(id); });
                if (ids.length) await ln.cancel({ notifications: ids.map(function (id) { return { id: id }; }) });
            }
        } catch (e) {}
        _guardarIds([]);
    };
    document.addEventListener('seniorplazapp:sesion-confirmada', function () {
        if (window._sesionConfirmada) _pedirPermiso().then(function () { _esperarDataYProgramar(); _aplicarAccionesEncoladas(); });
    else window._cancelarNotificacionesSesion();
    });
    document.addEventListener('seniorplazapp:sesion-cerrada', function () {
        window._cancelarNotificacionesSesion();
    });

    var _origGuardarFinanzas = window.guardarFinanzasData;
    window.guardarFinanzasData = function () {
        if (typeof _origGuardarFinanzas === 'function') _origGuardarFinanzas.apply(this, arguments);
        programarNotificacionesAgenda();
    };

    var _origGuardar = window.guardarAgendaData;
    window.guardarAgendaData = function () {
        if (typeof _origGuardar === 'function') _origGuardar.apply(this, arguments);
        // La firma decide: recordatorio puntual = inmediato (si David
        // lo crea y cierra la app enseguida, el aviso ya queda
        // agendado); cambio irrelevante = nada; recurrente = coalescido.
        programarNotificacionesAgenda();
    };

    document.addEventListener('resume', function () {
        _aplicarAccionesEncoladas();
        programarNotificacionesAgenda();
       
    });

    // Volver a primer plano (Capacitor): reprogramar.
    try {
        var appPlugin = Capacitor.Plugins && Capacitor.Plugins.App;
        if (appPlugin && appPlugin.addListener) {
            appPlugin.addListener('appStateChange', function (estado) {
                if (estado && estado.isActive) {
                    _aplicarAccionesEncoladas();
                    programarNotificacionesAgenda();
                   
                }
            });
        }
    } catch (e) {}

    // Datos recibidos por sincronización (p. ej. recordatorio creado
    // en la web del PC): reprogramar con lo recién aplicado.
    document.addEventListener('seniorplazapp:datos-sync-aplicados', function () {
        _aplicarAccionesEncoladas();
        programarNotificacionesAgenda();
       
    });

    _registrarListenerAcciones();

    window._notifAgendaInternals = {
        aplicarLogradoHabito: _aplicarLogradoHabito,
        firma: _firmaAvisos,
        build: _buildNotifsNative,
        seleccionar: _seleccionarNotifs,
        sincronizarContador: _sincronizarContador,
        stats: _stats,
        estado: function () {
            return {
                firmaProgramada: _firmaProgramada,
                contadorObjetivo: _contadorObjetivo,
                cache: _notifsCache ? _notifsCache.length : null
            };
        }
    };

    _pedirPermiso().then(function () { _esperarDataYProgramar(); });

})();
