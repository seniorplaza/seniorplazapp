
function _localDateStr(d) { if (!d) return ''; const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0'); return `${y}-${m}-${dd}`; }

window._actState = {
    tipo: null,          // 'habito' | 'tareaRecurrente' | 'tarea'
    subtipo: null,       // para hábito: 'sino' | 'cantidad' | 'lista'
    paso: 0,
    pasos: [],
    datos: {}
};

const ACT_COLORS = {
    habito: { bg: 'rgba(16,185,129,0.15)', color: '#10b981', icon: 'repeat' },
    tareaRecurrente: { bg: 'rgba(59,130,246,0.15)', color: '#60a5fa', icon: 'event_repeat' },
    tarea: { bg: 'rgba(245,158,11,0.15)', color: '#f59e0b', icon: 'task_alt' }
};

function seleccionarTipoActividad(tipo) {
    const catIcono = window._nuevaCatIcono || 'category';
    const catColor = window._nuevaCatColor || '#3b82f6';
    const catNombre = document.getElementById('nueva-cat-nombre') ? document.getElementById('nueva-cat-nombre').value.trim() : '';

    window._actState = {
        tipo,
        subtipo: null,
        paso: 0,
        datos: {
            vecesGoalType: 'exact',
            categoria: { icono: catIcono, color: catColor, nombre: catNombre },
            categoriaId: null,
            miniatura: null
        }
    };
    if (tipo === 'habito') {
        window._actState.pasos = ['evaluacion', 'definicion', 'frecuencia', 'cuando'];
    } else if (tipo === 'tareaRecurrente') {
        window._actState.pasos = ['evaluacion', 'definicion', 'frecuencia', 'cuando'];
    } else {
        window._actState.pasos = ['definicion'];
    }

    document.getElementById('modalNuevaCategoria').style.display = 'none';
    abrirModalActividadConEstado();
}

function abrirModalActividadConEstado() {
    const { tipo } = window._actState;
    const c = ACT_COLORS[tipo] || ACT_COLORS.habito;
    const iconBg = document.getElementById('actModalIconBg');
    const iconEl = document.getElementById('actModalIcon');
    if (iconBg) iconBg.querySelectorAll('.__svg_icon').forEach(function (el) { el.remove(); });
    iconBg.style.background = c.bg;
    iconEl.style.display = '';
    iconEl.style.color = c.color;
    iconEl.textContent = c.icon;
    const titles = { habito: 'Nuevo Hábito', tareaRecurrente: 'Nueva Tarea Recurrente', tarea: 'Nueva Tarea' };
    document.getElementById('actModalTitle').textContent = titles[tipo] || 'Nueva Actividad';
    document.getElementById('modalActividad').style.display = 'flex';
    _actRenderPaso();
}

function cerrarModalActividad() {
    document.getElementById('modalActividad').style.display = 'none';
}
function _abrirActividadDirecta(tipo) {
    window._actState = {
        tipo,
        subtipo: null,
        paso: 0,
        datos: {
            vecesGoalType: 'exact',
            categoria: { icono: tipo === 'habito' ? 'repeat' : tipo === 'tareaRecurrente' ? 'event_repeat' : 'task_alt', color: tipo === 'habito' ? '#10b981' : tipo === 'tareaRecurrente' ? '#60a5fa' : '#f59e0b', nombre: '' },
            categoriaId: null,
            miniatura: null
        }
    };
    if (tipo === 'habito' || tipo === 'tareaRecurrente') {
        window._actState.pasos = ['evaluacion', 'definicion', 'frecuencia', 'cuando'];
    } else {
        window._actState.pasos = ['definicion'];
    }
    abrirModalActividadConEstado();
}

function abrirNuevoHabito() { _abrirActividadDirecta('habito'); }
function abrirNuevaTareaRecurrente() { _abrirActividadDirecta('tareaRecurrente'); }
function abrirNuevaTarea() { _abrirActividadDirecta('tarea'); }
function abrirNuevaEntradaTareasActiva() {
    const vista = window._vistaTareasActiva || 'tarea';
    if (vista === 'recurrente') {
        abrirNuevaTareaRecurrente();
        return;
    }
    if (vista === 'recordatorio') {
        abrirNuevoRecordatorio();
        return;
    }
    abrirNuevaTarea();
}

function _agendaPad2(v) {
    return String(v).padStart(2, '0');
}

function _agendaDateToLocalYMD(date) {
    return date.getFullYear() + '-' + _agendaPad2(date.getMonth() + 1) + '-' + _agendaPad2(date.getDate());
}

function _agendaBuildReminderTimerData(totalMinutes) {
    var mins = Math.max(1, parseInt(totalMinutes, 10) || 0);
    if (!mins) return null;
    var target = new Date(Date.now() + mins * 60000);
    return {
        minutes: mins,
        targetAt: target.toISOString(),
        fecha: _agendaDateToLocalYMD(target),
        hora: _agendaPad2(target.getHours()) + ':' + _agendaPad2(target.getMinutes())
    };
}

function _agendaGetReminderTargetAt(item) {
    if (!item) return null;
    if (item.timerTargetAt) {
        var direct = new Date(item.timerTargetAt);
        if (!isNaN(direct.getTime())) return direct;
    }
    if (item.fecha && item.hora) {
        var combined = new Date(item.fecha + 'T' + item.hora + ':00');
        if (!isNaN(combined.getTime())) return combined;
    }
    return null;
}

function _agendaFormatReminderTimer(targetAt) {
    var target = targetAt instanceof Date ? targetAt : new Date(targetAt);
    if (isNaN(target.getTime())) return '';
    var diffMs = target.getTime() - Date.now();
    if (diffMs <= 0) return 'Vencido';
    var totalMinutes = Math.ceil(diffMs / 60000);
    if (totalMinutes < 60) return 'En ' + totalMinutes + ' min';
    if (totalMinutes < 1440) {
        var hours = Math.floor(totalMinutes / 60);
        var mins = totalMinutes % 60;
        return 'En ' + hours + ' h' + (mins ? ' ' + mins + ' min' : '');
    }
    var days = Math.floor(totalMinutes / 1440);
    var remHours = Math.round((totalMinutes % 1440) / 60);
    return 'En ' + days + ' d' + (remHours ? ' ' + remHours + ' h' : '');
}

function _agendaBuildReminderTimerDataSegundos(totalSegundos) {
    var seg = Math.max(0, parseInt(totalSegundos, 10) || 0);
    if (!seg) return null;
    var target = new Date(Date.now() + seg * 1000);
    return {
        seconds: seg,
        minutes: Math.max(1, Math.round(seg / 60)),
        targetAt: target.toISOString(),
        fecha: _agendaDateToLocalYMD(target),
        hora: _agendaPad2(target.getHours()) + ':' + _agendaPad2(target.getMinutes())
    };
}

function _agendaFormatDuracionSegundos(totalSegundos) {
    var seg = Math.max(0, parseInt(totalSegundos, 10) || 0);
    if (!seg) return 'Sin timer';
    var h = Math.floor(seg / 3600);
    var m = Math.floor((seg % 3600) / 60);
    var s = seg % 60;
    var partes = [];
    if (h) partes.push(h + ' h');
    if (m) partes.push(m + ' min');
    if (s) partes.push(s + ' s');
    return partes.join(' ');
}

// Ruedas H : M : S como el temporizador nativo: deslizar vertical con
// el dedo, valor central destacado y snap al soltar. Devuelve
// { getSegundos, setSegundos } y avisa con onChange(segundos) al mover.
// Fluidez: el scroll solo repinta el valor que sale y el que entra de
// su columna (antes: 432 nodos x 4 estilos en cada cambio de valor,
// con fontSize forzando layout en pleno gesto), el trabajo por evento
// de scroll se coalesce a un rAF, y las ruedas se reutilizan entre
// aperturas del modal en vez de reconstruir 432 nodos cada vez.
function _crearRuedasTimer(contenedor, segundosIniciales, onChange, opciones) {
    if (!contenedor) return null;
    if (contenedor._ruedasTimer) {
        contenedor._ruedasTimer._setOnChange(onChange);
        contenedor._ruedasTimer.setSegundos(segundosIniciales || 0, false);
        return contenedor._ruedasTimer;
    }
    var ALTURA = 38;
    // Tres ruedas independientes: cada una desliza solo su unidad
    // (horas 0-23, minutos 0-59, segundos 0-59) y da la vuelta al
    // llegar al final; al mover una no se mueven las demás.
    var columnas = [
        { clave: 'h', max: 23, etiqueta: 'horas' },
        { clave: 'm', max: 59, etiqueta: 'min' },
        { clave: 's', max: 59, etiqueta: 'seg' }
    ];
    if (opciones && opciones.sinSegundos) columnas = columnas.slice(0, 2);
    var valores = { h: 0, m: 0, s: 0 };
    var pintados = { h: -1, m: -1, s: -1 };
    var ruedas = {};
    var aplicando = false;
    var onChangeActual = onChange;

    function totalSegundos() { return valores.h * 3600 + valores.m * 60 + valores.s; }
    function _estiloItem(item, activo) {
        item.style.color = activo ? '#f1f5f9' : '#475569';
        item.style.fontSize = activo ? '24px' : '17px';
        item.style.fontWeight = activo ? '800' : '600';
        item.style.opacity = activo ? '1' : '0.55';
    }
    function pintarColumna(clave) {
        var rueda = ruedas[clave];
        if (!rueda || pintados[clave] === valores[clave]) return;
        var col = columnas[clave === 'h' ? 0 : clave === 'm' ? 1 : 2];
        var n = col.max + 1;
        for (var copia = 0; copia < 3; copia++) {
            if (pintados[clave] >= 0) {
                var saliente = rueda.children[copia * n + pintados[clave]];
                if (saliente) _estiloItem(saliente, false);
            }
            var entrante = rueda.children[copia * n + valores[clave]];
            if (entrante) _estiloItem(entrante, true);
        }
        pintados[clave] = valores[clave];
    }
    function pintarTodas() { columnas.forEach(function (c) { pintarColumna(c.clave); }); }
    // Posición de scroll que centra `valor` en la copia central.
    function posicionCentral(col, valor) {
        var n = col.max + 1;
        return (n + valor - 1) * ALTURA;
    }
    function valorDesdeScroll(col) {
        var rueda = ruedas[col.clave];
        var n = col.max + 1;
        var indiceCentrado = Math.round(rueda.scrollTop / ALTURA) + 1;
        return ((indiceCentrado % n) + n) % n;
    }
    function irA(col, valor, suave) {
        var rueda = ruedas[col.clave];
        if (!rueda) return;
        aplicando = true;
        rueda.scrollTo({ top: posicionCentral(col, valor), behavior: suave ? 'smooth' : 'auto' });
        setTimeout(function () { aplicando = false; }, suave ? 350 : 50);
    }

    contenedor.innerHTML = '';
    // Cada rueda es una pieza separada con su propia cajita en el
    // estilo del modal (fondo azul noche, borde cian, radio 16) y su
    // propio resaltado central; hueco claro entre columnas y los dos
    // puntos fuera de las cajas. Nada de banda común.
    var fila = document.createElement('div');
    fila.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:10px;';

    columnas.forEach(function (col, idx) {
        if (idx > 0) {
            var sep = document.createElement('div');
            sep.textContent = ':';
            sep.style.cssText = 'display:flex;align-items:center;color:#67e8f9;font-size:22px;font-weight:800;';
            fila.appendChild(sep);
        }
        var caja = document.createElement('div');
        caja.style.cssText = 'position:relative;display:flex;flex-direction:column;align-items:center;background:#0f172a;border:1px solid rgba(34,211,238,0.16);border-radius:16px;padding:6px 4px 4px;box-shadow:inset 0 1px 0 rgba(255,255,255,0.03);';
        var banda = document.createElement('div');
        banda.style.cssText = 'position:absolute;left:5px;right:5px;top:' + (6 + ALTURA) + 'px;height:' + ALTURA + 'px;border-top:1px solid rgba(34,211,238,0.35);border-bottom:1px solid rgba(34,211,238,0.35);background:rgba(34,211,238,0.08);border-radius:10px;pointer-events:none;';
        caja.appendChild(banda);
        var rueda = document.createElement('div');
        rueda.setAttribute('data-rueda-timer', col.clave);
        rueda.style.cssText = 'height:' + (ALTURA * 3) + 'px;width:64px;overflow-y:auto;scroll-snap-type:y mandatory;scrollbar-width:none;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;';
        // Tres copias de la lista para dar la vuelta sin fin visible:
        // 59 -> 00 y 00 -> 59 deslizando, como el temporizador nativo.
        var n = col.max + 1;
        for (var copia = 0; copia < 3; copia++) {
            for (var v = 0; v <= col.max; v++) {
                (function (valor) {
                    var item = document.createElement('div');
                    item.textContent = _agendaPad2(valor);
                    item.setAttribute('data-valor', String(valor));
                    item.style.cssText = 'height:' + ALTURA + 'px;display:flex;align-items:center;justify-content:center;scroll-snap-align:center;font-variant-numeric:tabular-nums;cursor:pointer;user-select:none;-webkit-user-select:none;color:#475569;font-size:17px;font-weight:600;opacity:0.55;';
                    item.onclick = function () {
                        valores[col.clave] = valor;
                        irA(col, valor, true);
                        pintarColumna(col.clave);
                        if (onChangeActual) onChangeActual(totalSegundos());
                    };
                    rueda.appendChild(item);
                })(v);
            }
        }
        var temporizador = null;
        var rafPendiente = false;
        rueda.addEventListener('scroll', function () {
            if (!rafPendiente) {
                rafPendiente = true;
                var procesar = function () {
                    rafPendiente = false;
                    var valor = valorDesdeScroll(col);
                    if (valor !== valores[col.clave]) {
                        valores[col.clave] = valor;
                        pintarColumna(col.clave);
                        if (!aplicando && onChangeActual) onChangeActual(totalSegundos());
                    }
                };
                if (typeof requestAnimationFrame === 'function') requestAnimationFrame(procesar);
                else procesar();
            }
            if (temporizador) clearTimeout(temporizador);
            temporizador = setTimeout(function () {
                // Al parar: recentrar en la copia central (vuelta
                // infinita) y snap exacto al valor elegido.
                var valorFinal = valorDesdeScroll(col);
                if (valorFinal !== valores[col.clave]) {
                    valores[col.clave] = valorFinal;
                    pintarColumna(col.clave);
                    if (!aplicando && onChangeActual) onChangeActual(totalSegundos());
                }
                var destino = posicionCentral(col, valores[col.clave]);
                if (Math.abs(rueda.scrollTop - destino) > 2) {
                    aplicando = true;
                    rueda.scrollTo({ top: destino, behavior: 'auto' });
                    setTimeout(function () { aplicando = false; }, 50);
                }
            }, 140);
        }, { passive: true });
        ruedas[col.clave] = rueda;
        caja.appendChild(rueda);
        var etiqueta = document.createElement('div');
        etiqueta.textContent = col.etiqueta;
        etiqueta.style.cssText = 'color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;margin-top:2px;';
        caja.appendChild(etiqueta);
        fila.appendChild(caja);
    });
    contenedor.appendChild(fila);

    function setSegundos(seg, suave) {
        seg = Math.max(0, parseInt(seg, 10) || 0);
        valores.h = Math.min(23, Math.floor(seg / 3600));
        valores.m = Math.floor((seg % 3600) / 60);
        valores.s = seg % 60;
        columnas.forEach(function (c) { irA(c, valores[c.clave], suave); });
        pintarTodas();
        if (!suave && typeof requestAnimationFrame === 'function') {
            // Si el modal aún estaba oculto al posicionar, el scroll
            // no se aplica; reaplicar en el siguiente frame visible.
            requestAnimationFrame(function () {
                columnas.forEach(function (c) {
                    var rueda = ruedas[c.clave];
                    // Solo si quedó a 0 (oculto): si ya hay scroll es
                    // del usuario y no se le pelea el gesto.
                    if (rueda && rueda.scrollTop === 0) {
                        irA(c, valores[c.clave], false);
                    }
                });
            });
        }
    }
    function getSegundos() {
        // Fresco desde el scroll por si guarda justo tras soltar la
        // rueda, antes del rAF que procesa el último evento. Durante
        // una animación programada (chip) manda el valor destino.
        if (aplicando) return totalSegundos();
        columnas.forEach(function (c) {
            if (ruedas[c.clave] && ruedas[c.clave].scrollTop > 0) {
                valores[c.clave] = valorDesdeScroll(c);
            }
        });
        return totalSegundos();
    }
    var api = {
        getSegundos: getSegundos,
        setSegundos: setSegundos,
        _setOnChange: function (fn) { onChangeActual = fn; }
    };
    contenedor._ruedasTimer = api;
    setSegundos(segundosIniciales || 0, false);
    return api;
}
window._crearRuedasTimer = _crearRuedasTimer;

function _nuevoRecordatorioActualizarTimerUI() {
    var modal = document.getElementById('_nuevoRecordatorioModal');
    if (!modal) return;
    var segundos = window._nuevoRecordatorioTimerSegundos || 0;
    if (!modal._timerChips) {
        modal._timerChips = modal.querySelectorAll('[data-recordatorio-timer-chip]');
        modal._timerSummary = modal.querySelector('#_nuevoRecordatorioTimerSummary');
    }
    modal._timerChips.forEach(function (chip) {
        var mins = parseInt(chip.getAttribute('data-mins') || '0', 10);
        var active = mins * 60 === segundos;
        if (chip._timerActivo === active) return;
        chip._timerActivo = active;
        chip.style.borderColor = active ? 'rgba(34,211,238,0.7)' : 'rgba(71,85,105,0.45)';
        chip.style.background = active ? 'rgba(34,211,238,0.14)' : 'rgba(15,23,42,0.72)';
        chip.style.color = active ? '#67e8f9' : '#94a3b8';
        chip.style.boxShadow = active ? '0 0 0 3px rgba(34,211,238,0.12)' : 'none';
    });
    var summary = modal._timerSummary;
    if (summary) {
        var texto, color;
        if (segundos > 0) {
            var data = _agendaBuildReminderTimerDataSegundos(segundos);
            texto = _agendaFormatDuracionSegundos(segundos) + ' · Te avisaré a las ' + data.hora;
            color = '#67e8f9';
        } else {
            texto = 'Sin timer';
            color = '#64748b';
        }
        if (summary.textContent !== texto) summary.textContent = texto;
        if (summary.style.color !== color) summary.style.color = color;
    }
}

function nuevoRecordatorioSetTimer(minutes) {
    var segundos = Math.max(0, (parseInt(minutes, 10) || 0) * 60);
    window._nuevoRecordatorioTimerSegundos = segundos;
    window._nuevoRecordatorioTimerMinutes = segundos ? Math.round(segundos / 60) : null;
    if (window._nuevoRecordatorioRuedas) window._nuevoRecordatorioRuedas.setSegundos(segundos, true);
    _nuevoRecordatorioActualizarTimerUI();
}

function nuevoRecordatorioClearTimer() {
    window._nuevoRecordatorioTimerSegundos = 0;
    window._nuevoRecordatorioTimerMinutes = null;
    if (window._nuevoRecordatorioRuedas) window._nuevoRecordatorioRuedas.setSegundos(0, true);
    _nuevoRecordatorioActualizarTimerUI();
}
function _ensureNuevoRecordatorioModal() {
    let modal = document.getElementById('_nuevoRecordatorioModal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = '_nuevoRecordatorioModal';
    modal.style.cssText = 'display:none;position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.82);z-index:10026;align-items:center;justify-content:center;padding:18px;';
    modal.innerHTML = `<div style="width:min(100%,460px);background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);border:1px solid rgba(34,211,238,0.18);border-radius:28px;padding:24px 22px 22px;box-shadow:0 28px 80px rgba(0,0,0,0.55);max-height:92dvh;overflow-y:auto;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:18px;">
            <div style="display:flex;align-items:center;gap:12px;min-width:0;">
                <div style="width:44px;height:44px;border-radius:14px;background:rgba(34,211,238,0.12);border:1px solid rgba(34,211,238,0.18);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                    <span class="material-symbols-rounded" style="font-size:22px;color:#22d3ee;">notifications_active</span>
                </div>
                <div>
                    <div style="color:white;font-size:16px;font-weight:800;line-height:1.2;">Nuevo recordatorio</div>
                    <div style="color:#64748b;font-size:12px;margin-top:3px;">Nota rápida con timer opcional y aviso local</div>
                </div>
            </div>
            <button onclick="cerrarNuevoRecordatorio()" style="width:34px;height:34px;border-radius:10px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.08);color:#94a3b8;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;"><span class="material-symbols-rounded" style="font-size:18px;">close</span></button>
        </div>
        <div style="margin-top:0;padding:14px;border-radius:18px;background:rgba(8,47,73,0.28);border:1px solid rgba(34,211,238,0.16);">
            <div style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:10px;">Timer del recordatorio</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
                <button type="button" data-recordatorio-timer-chip="1" data-mins="10" onclick="nuevoRecordatorioSetTimer(10)" style="height:34px;padding:0 12px;border-radius:999px;border:1px solid rgba(71,85,105,0.45);background:rgba(15,23,42,0.72);color:#94a3b8;font-size:12px;font-weight:700;cursor:pointer;">10 min</button>
                <button type="button" data-recordatorio-timer-chip="1" data-mins="30" onclick="nuevoRecordatorioSetTimer(30)" style="height:34px;padding:0 12px;border-radius:999px;border:1px solid rgba(71,85,105,0.45);background:rgba(15,23,42,0.72);color:#94a3b8;font-size:12px;font-weight:700;cursor:pointer;">30 min</button>
                <button type="button" data-recordatorio-timer-chip="1" data-mins="60" onclick="nuevoRecordatorioSetTimer(60)" style="height:34px;padding:0 12px;border-radius:999px;border:1px solid rgba(71,85,105,0.45);background:rgba(15,23,42,0.72);color:#94a3b8;font-size:12px;font-weight:700;cursor:pointer;">1 hora</button>
                <button type="button" data-recordatorio-timer-chip="1" data-mins="120" onclick="nuevoRecordatorioSetTimer(120)" style="height:34px;padding:0 12px;border-radius:999px;border:1px solid rgba(71,85,105,0.45);background:rgba(15,23,42,0.72);color:#94a3b8;font-size:12px;font-weight:700;cursor:pointer;">2 horas</button>
            </div>
            <div id="_nuevoRecordatorioRuedas"></div>
            <div style="display:flex;justify-content:flex-end;margin-top:4px;">
                <button type="button" onclick="nuevoRecordatorioClearTimer()" style="height:32px;padding:0 12px;border-radius:12px;background:transparent;border:1px solid rgba(71,85,105,0.45);color:#94a3b8;font-size:12px;font-weight:700;cursor:pointer;">Quitar</button>
            </div>
            <div id="_nuevoRecordatorioTimerSummary" style="margin-top:10px;color:#64748b;font-size:12px;font-weight:700;">Sin timer</div>
        </div>
<div style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;margin:14px 0 8px;">Miniatura</div>
        <div id="_nuevoRecordatorioMiniatura" style="margin-bottom:4px;"></div>
<div style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;margin:14px 0 8px;">Nombre</div>
        <input id="_nuevoRecordatorioTitulo" type="text" rows="1" maxlength="80" placeholder="Nombre del recordatorio" style="width:100%;background:#0f172a;border:1px solid rgba(34,211,238,0.16);border-radius:16px;color:#f1f5f9;font-size:14px;line-height:1.2;padding:14px 16px;outline:none;box-sizing:border-box;margin-bottom:10px;">
        <div style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;margin:2px 0 8px;">Descripción <span style="color:#475569;font-weight:400;text-transform:none;letter-spacing:0;">(opcional)</span></div>
        <textarea id="_nuevoRecordatorioTexto" rows="3" maxlength="280" placeholder="Ej: Comprar pilas para el mando" style="width:100%;background:#0f172a;border:1px solid rgba(34,211,238,0.16);border-radius:16px;color:#f1f5f9;font-size:14px;line-height:1.45;padding:14px 16px;outline:none;box-sizing:border-box;resize:none;"></textarea>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:16px;">
            <span style="color:#475569;font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;">Visible siempre en recordatorios</span>
            <div style="display:flex;align-items:center;gap:8px;">
                <button onclick="cerrarNuevoRecordatorio()" style="height:40px;padding:0 16px;border-radius:12px;background:transparent;border:1px solid rgba(71,85,105,0.45);color:#94a3b8;font-size:13px;font-weight:700;cursor:pointer;">Cancelar</button>
                <button onclick="guardarNuevoRecordatorio()" style="height:40px;padding:0 16px;border-radius:12px;background:rgba(14,116,144,0.22);border:1px solid rgba(34,211,238,0.65);color:#a5f3fc;font-size:13px;font-weight:800;cursor:pointer;box-shadow:0 0 18px rgba(34,211,238,0.18);">Guardar</button>
            </div>
        </div>
    </div>`;
    document.body.appendChild(modal);
    return modal;
}

// Miniatura propia del recordatorio: icono+color o foto elegidos en
// el selector general de miniaturas. Nunca una categoría: la forma
// guardada reutiliza los campos de siempre (icono/color/iconoImagen)
// para que tarjeta y sincronización no cambien, sin categoriaId.
function _miniaturaRecordatorioNormalizar(m) {
    m = m || {};
    return {
        icono: m.icono || m.icon || 'notifications_active',
        color: m.color || '#22d3ee',
        nombre: 'Recordatorio',
        svgData: m.svgData || null,
        iconoImagen: m.iconoImagen || m.imagen || null,
        bgGradient: m.bgGradient || null,
        iconColor: m.iconColor || '#ffffff'
    };
}
function _htmlMiniaturaRecordatorio(m, size) {
    m = _miniaturaRecordatorioNormalizar(m);
    if (m.iconoImagen) return '<img src="' + m.iconoImagen + '" style="width:100%;height:100%;object-fit:contain;display:block;background:transparent;border:none;box-shadow:none;">';
    if (m.svgData && typeof _catIconHTML === 'function') return _catIconHTML({ icon: m.icono, color: m.color, iconColor: m.iconColor, svgData: m.svgData }, size);
    return '<span class="material-symbols-rounded" style="color:' + (m.iconColor || '#ffffff') + ';font-size:' + size + 'px;line-height:1;">' + m.icono + '</span>';
}
function _renderBotonMiniaturaRecordatorio(cont, m, modo) {
    if (!cont) return;
    m = _miniaturaRecordatorioNormalizar(m);
    var bg = m.iconoImagen ? 'transparent' : (typeof _catBgCss === 'function' ? _catBgCss(m) : m.color);
    cont.innerHTML =
        '<button type="button" data-color-icono="' + (m.iconColor || '#ffffff') + '" data-bg-color="' + (m.color || '#22d3ee') + '" onclick="_abrirSelectorMiniaturaRecordatorio(\'' + modo + '\', this)" style="display:flex;align-items:center;gap:10px;width:100%;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);border-radius:14px;padding:10px 14px;cursor:pointer;box-sizing:border-box;">' +
        '<div style="width:40px;height:40px;border-radius:12px;background:' + bg + ';border:none;box-shadow:none;display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;">' + _htmlMiniaturaRecordatorio(m, 20) + '</div>' +
        '<div style="flex:1;text-align:left;"><div style="color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Miniatura</div>' +
        '<div style="color:#e2e8f0;font-size:14px;font-weight:800;">' + (m.iconoImagen ? 'Foto propia' : 'Icono y color') + '</div></div>' +
        '<span class="material-symbols-rounded" style="color:#64748b;font-size:20px;">edit</span></button>';
}
function _comprimirFotoRecordatorio(src, callback) {
    if (!src || src.indexOf('data:') !== 0) return callback(src || null);
    var img = new Image();
    img.onload = function () {
        try {
            var escala = Math.min(1, 320 / Math.max(img.width, img.height));
            var canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * escala));
            canvas.height = Math.max(1, Math.round(img.height * escala));
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            var conAlpha = /^data:image\/(png|webp)[;,]/i.test(src);
            var salida = conAlpha ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.72);
            callback(salida.length < src.length ? salida : src);
        } catch (e) { callback(src); }
    };
    img.onerror = function () { callback(src); };
    img.src = src;
}
function _abrirSelectorMiniaturaRecordatorio(modo, btn) {
    var aplicar = function (mini) {
        mini = _miniaturaRecordatorioNormalizar(mini);
        if (modo === 'editar') {
            window._editRecordatorioMiniatura = mini;
            _renderBotonMiniaturaRecordatorio(document.getElementById('editRecordatorioMiniatura'), mini, 'editar');
        } else {
            window._nuevoRecordatorioMiniatura = mini;
            _renderNuevoRecordatorioMiniatura();
        }
    };
    window._huchaIconPickerCallback = function (sel) {
        if (sel.imagen) {
            _comprimirFotoRecordatorio(sel.imagen, function (foto) {
                var actual = modo === 'editar' ? window._editRecordatorioMiniatura : window._nuevoRecordatorioMiniatura;
                aplicar(Object.assign({}, _miniaturaRecordatorioNormalizar(actual), { iconoImagen: foto }));
            });
            return;
        }
        aplicar({
            icono: sel.icon || 'notifications_active',
            color: sel.color || '#22d3ee',
            iconColor: sel.iconColor || '#ffffff',
            bgGradient: sel.bgGradient || null,
            svgData: sel.svgData || null,
            iconoImagen: null
        });
    };
    if (typeof abrirSelectorIconos === 'function') abrirSelectorIconos(btn);
}
function _renderNuevoRecordatorioMiniatura() {
    _renderBotonMiniaturaRecordatorio(
        document.getElementById('_nuevoRecordatorioMiniatura'),
        window._nuevoRecordatorioMiniatura, 'nuevo');
}

// Miniatura propia del hábito (opcional): icono+color o foto elegidos
// en el selector general. Si no hay miniatura propia (null), la
// tarjeta usa la de la categoría, como siempre.
function _miniaturaHabitoNormalizar(m) {
    if (!m) return null;
    return {
        icono: m.icono || m.icon || 'repeat',
        color: m.color || '#10b981',
        nombre: 'Miniatura',
        svgData: m.svgData || null,
        iconoImagen: m.iconoImagen || m.imagen || null,
        bgGradient: m.bgGradient || null,
        iconColor: m.iconColor || '#ffffff'
    };
}
function _htmlMiniaturaHabito(m, size) {
    m = _miniaturaHabitoNormalizar(m) || _miniaturaHabitoNormalizar({});
    if (m.iconoImagen) return '<img src="' + m.iconoImagen + '" style="width:100%;height:100%;object-fit:contain;display:block;background:transparent;border:none;box-shadow:none;">';
    if (m.svgData && typeof _catIconHTML === 'function') return _catIconHTML({ icon: m.icono, color: m.color, iconColor: m.iconColor, svgData: m.svgData }, size);
    return '<span class="material-symbols-rounded" style="color:' + (m.iconColor || '#ffffff') + ';font-size:' + size + 'px;line-height:1;">' + m.icono + '</span>';
}
function _renderBotonMiniaturaHabito(cont, mini, modo, fallback) {
    if (!cont) return;
    var propia = !!mini;
    var m = _miniaturaHabitoNormalizar(mini || fallback) || _miniaturaHabitoNormalizar({});
    var bg = m.iconoImagen ? 'transparent' : (typeof _catBgCss === 'function' ? _catBgCss(m) : m.color);
    cont.innerHTML =
        '<div style="position:relative;">' +
        '<button type="button" data-color-icono="' + (m.iconColor || '#ffffff') + '" data-bg-color="' + (m.color || '#10b981') + '" onclick="_abrirSelectorMiniaturaHabito(\'' + modo + '\', this)" style="display:flex;align-items:center;gap:8px;width:100%;min-height:64px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);border-radius:14px;padding:10px 12px;cursor:pointer;box-sizing:border-box;">' +
        '<div style="width:40px;height:40px;border-radius:12px;background:' + bg + ';border:none;box-shadow:none;display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;">' + _htmlMiniaturaHabito(m, 20) + '</div>' +
        '<div style="flex:1;min-width:0;text-align:left;"><div style="color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Miniatura</div>' +
        '<div style="color:#e2e8f0;font-size:13px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + (propia ? (m.iconoImagen ? 'Foto propia' : 'Icono y color') : 'De la categoría') + '</div></div>' +
        '<span class="material-symbols-rounded" style="color:#64748b;font-size:18px;flex-shrink:0;">edit</span></button>' +
        (propia ? '<button type="button" title="Usar la de la categoría" onclick="_quitarMiniaturaHabito(\'' + modo + '\', event)" style="position:absolute;top:-7px;right:-7px;width:22px;height:22px;border-radius:50%;background:#1e293b;border:1px solid rgba(255,255,255,0.25);color:#94a3b8;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;"><span class="material-symbols-rounded" style="font-size:14px;line-height:1;">close</span></button>' : '') +
        '</div>';
}
function _categoriaFallbackHabitoNuevo() {
    return (window._actState && window._actState.datos && window._actState.datos.categoria) || null;
}
function _renderMiniaturaHabitoNuevo() {
    var datos = (window._actState && window._actState.datos) || {};
    _renderBotonMiniaturaHabito(document.getElementById('actHabitoMiniatura'), datos.miniatura || null, 'nuevo', _categoriaFallbackHabitoNuevo());
}
function _categoriaFallbackHabitoEditar() {
    var cats = (window.finanzasData && window.finanzasData.categorias) || [];
    var cat = window._editHabitoCatId ? cats.find(function (c) { return c.id === window._editHabitoCatId; }) : null;
    return cat || window._editHabitoCatObj || null;
}
function _renderMiniaturaHabitoEditar() {
    _renderBotonMiniaturaHabito(document.getElementById('editHabitoMiniatura'), window._editHabitoMiniatura || null, 'editar', _categoriaFallbackHabitoEditar());
}
function _quitarMiniaturaHabito(modo, event) {
    if (event) { event.stopPropagation(); event.preventDefault(); }
    if (modo === 'editar') { window._editHabitoMiniatura = null; _renderMiniaturaHabitoEditar(); }
    else if (window._actState && window._actState.datos) { window._actState.datos.miniatura = null; _renderMiniaturaHabitoNuevo(); }
}
function _abrirSelectorMiniaturaHabito(modo, btn) {
    var aplicar = function (mini) {
        mini = _miniaturaHabitoNormalizar(mini);
        if (modo === 'editar') { window._editHabitoMiniatura = mini; _renderMiniaturaHabitoEditar(); }
        else if (window._actState && window._actState.datos) { window._actState.datos.miniatura = mini; _renderMiniaturaHabitoNuevo(); }
    };
    window._huchaIconPickerCallback = function (sel) {
        if (sel.imagen) {
            _comprimirFotoRecordatorio(sel.imagen, function (foto) {
                var actual = modo === 'editar'
                    ? (window._editHabitoMiniatura || _categoriaFallbackHabitoEditar())
                    : ((window._actState.datos && window._actState.datos.miniatura) || _categoriaFallbackHabitoNuevo());
                aplicar(Object.assign({}, _miniaturaHabitoNormalizar(actual) || {}, { iconoImagen: foto }));
            });
            return;
        }
        aplicar({
            icono: sel.icon || 'repeat',
            color: sel.color || '#10b981',
            iconColor: sel.iconColor || '#ffffff',
            bgGradient: sel.bgGradient || null,
            svgData: sel.svgData || null,
            iconoImagen: null
        });
    };
    if (typeof abrirSelectorIconos === 'function') abrirSelectorIconos(btn);
}
function abrirNuevoRecordatorio() {
    const modal = _ensureNuevoRecordatorioModal();
    const inputTitulo = modal.querySelector('#_nuevoRecordatorioTitulo');
    const textarea = modal.querySelector('#_nuevoRecordatorioTexto');
    if (inputTitulo) inputTitulo.value = '';
    if (textarea) textarea.value = '';
    window._nuevoRecordatorioTimerMinutes = null;
    window._nuevoRecordatorioTimerSegundos = 0;
    window._nuevoRecordatorioMiniatura = _miniaturaRecordatorioNormalizar(null);
    _renderNuevoRecordatorioMiniatura();
    window._nuevoRecordatorioRuedas = _crearRuedasTimer(
        modal.querySelector('#_nuevoRecordatorioRuedas'), 0,
        function (segundos) {
            window._nuevoRecordatorioTimerSegundos = segundos;
            window._nuevoRecordatorioTimerMinutes = segundos ? Math.round(segundos / 60) : null;
            _nuevoRecordatorioActualizarTimerUI();
        });
    _nuevoRecordatorioActualizarTimerUI();
    modal.style.display = 'flex';
    // Sin autofocus: el teclado solo sale si David pulsa un campo.
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}
function cerrarNuevoRecordatorio() {
    const modal = document.getElementById('_nuevoRecordatorioModal');
    if (modal) modal.style.display = 'none';
}

function _categoriaMiniaturaRecordatorio() {
    return _miniaturaRecordatorioNormalizar(window._nuevoRecordatorioMiniatura);
}
function guardarNuevoRecordatorio() {
    const inputTitulo = document.getElementById('_nuevoRecordatorioTitulo');
    const textarea = document.getElementById('_nuevoRecordatorioTexto');
    const titulo = inputTitulo ? inputTitulo.value.trim() : '';
    const texto = textarea ? textarea.value.trim() : '';
    // Lo que marquen las ruedas H:M:S al guardar es el temporizador,
    // sin paso «Aplicar» ni convertir minutos a mano.
    const segundosTimer = window._nuevoRecordatorioRuedas
        ? window._nuevoRecordatorioRuedas.getSegundos()
        : (window._nuevoRecordatorioTimerSegundos || 0);
    const timerData = segundosTimer > 0 ? _agendaBuildReminderTimerDataSegundos(segundosTimer) : null;
    if (!titulo) {
        // Nombre obligatorio; la descripción es opcional y se puede
        // guardar solo con nombre. Sin focus: no abrir el teclado.
        if (inputTitulo) {
            inputTitulo.style.borderColor = '#ef4444';
            setTimeout(function () {
                inputTitulo.style.borderColor = 'rgba(34,211,238,0.16)';
            }, 1200);
        }
        if (typeof _mostrarToast === 'function') _mostrarToast('error', '#ef4444', 'Pon un nombre al recordatorio');
        return;
    }
    const recordatorio = {
        id: 'recordatorio_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        nombre: titulo,
        fecha: timerData ? timerData.fecha : '',
        hora: timerData ? timerData.hora : '',
        nota: texto,
        desc: texto,
        completada: false,
        categoria: _categoriaMiniaturaRecordatorio(),
        categoriaId: null,
        creadoEn: new Date().toISOString(),
        esRecordatorio: true,
        recordatorios: timerData ? [timerData.hora] : [],
        timerTargetAt: timerData ? timerData.targetAt : '',
        timerMinutes: timerData ? timerData.minutes : null,
        timerSeconds: timerData ? timerData.seconds : null
    };
    window.agendaData.tareas.push(recordatorio);
    guardarAgendaData();
    cerrarNuevoRecordatorio();
    if (typeof renderDiario === 'function') renderDiario();
    if (typeof renderTareasSection === 'function') renderTareasSection();
    if (typeof _mostrarToast === 'function') {
        var aviso = 'Recordatorio guardado sin aviso';
        if (timerData) {
            var objetivo = new Date(timerData.targetAt);
            var hoy = new Date();
            var mismoDia = objetivo.getFullYear() === hoy.getFullYear() && objetivo.getMonth() === hoy.getMonth() && objetivo.getDate() === hoy.getDate();
            aviso = 'Recordatorio guardado · aviso ' + (mismoDia ? 'a las ' : 'el ' + timerData.fecha.split('-').reverse().slice(0, 2).join('/') + ' a las ') + timerData.hora;
        }
        _mostrarToast('notifications_active', '#22d3ee', aviso);
    }
}
function abrirNuevaTareaDiario() {
    _mostrarSelectorTipoAgenda(['habito', 'tareaRecurrente', 'tarea']);
}

function _mostrarSelectorTipoAgenda(tipos) {
    const labels = {
        habito: { icon: 'repeat', color: '#10b981', bg: 'rgba(16,185,129,0.08)', border: 'rgba(16,185,129,0.25)', title: 'Hábito', desc: 'Seguimiento continuo de un comportamiento' },
        tareaRecurrente: { icon: 'event_repeat', color: '#60a5fa', bg: 'rgba(59,130,246,0.08)', border: 'rgba(59,130,246,0.25)', title: 'Tarea Recurrente', desc: 'Tarea que se repite según una programación' },
        tarea: { icon: 'task_alt', color: '#f59e0b', bg: 'rgba(245,158,11,0.08)', border: 'rgba(245,158,11,0.25)', title: 'Tarea', desc: 'Una tarea puntual con fecha y hora' }
    };
    const btns = tipos.map(t => {
        const l = labels[t];
        return `<button onclick="document.getElementById('_selectorAgendaModal').style.display='none';_abrirActividadDirecta('${t}')" style="display:flex;align-items:center;gap:14px;width:100%;background:${l.bg};border:1px solid ${l.border};border-radius:14px;padding:14px 18px;cursor:pointer;transition:all 0.2s;">
            <div style="width:40px;height:40px;border-radius:12px;background:${l.bg};display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                <span class="material-symbols-rounded" style="color:${l.color};font-size:22px;">${l.icon}</span>
            </div>
            <div style="text-align:left;"><div style="color:white;font-size:14px;font-weight:700;">${l.title}</div><div style="color:#64748b;font-size:12px;">${l.desc}</div></div>
            <span class="material-symbols-rounded" style="color:#475569;font-size:18px;margin-left:auto;">chevron_right</span>
        </button>`;
    }).join('');

    let modal = document.getElementById('_selectorAgendaModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = '_selectorAgendaModal';
        modal.style.cssText = 'display:none;position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.8);z-index:10025;align-items:center;justify-content:center;padding:16px;';
        modal.innerHTML = `<div style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);border:1px solid rgba(255,255,255,0.1);border-radius:28px;width:calc(100%-32px);max-width:480px;padding:24px 22px 28px;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;">
                <div style="color:white;font-size:16px;font-weight:800;">Nueva actividad</div>
                <button onclick="document.getElementById('_selectorAgendaModal').style.display='none'" style="width:34px;height:34px;border-radius:10px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);color:#94a3b8;cursor:pointer;display:flex;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="font-size:18px;">close</span></button>
            </div>
            <div id="_selectorAgendaBtns" style="display:flex;flex-direction:column;gap:10px;"></div>
        </div>`;
        document.body.appendChild(modal);
    }
    document.getElementById('_selectorAgendaBtns').innerHTML = btns;
    modal.style.display = 'flex';
}

function _actRenderPasoIndicator() {
    const { pasos, paso } = window._actState;
    const el = document.getElementById('actPasoIndicator');
    if (!el || pasos.length <= 1) { el.innerHTML = ''; return; }
    el.innerHTML = pasos.map((_, i) => i === paso
        ? '<div style="width:20px;height:6px;border-radius:3px;background:#3b82f6;transition:all 0.2s;"></div>'
        : '<div style="width:6px;height:6px;border-radius:50%;background:rgba(71,85,105,0.5);transition:all 0.2s;"></div>'
    ).join('');
}

function _actRenderPaso() {
    const { tipo, pasos, paso, subtipo } = window._actState;
    _actRenderPasoIndicator();
    const contenido = document.getElementById('actContenido');
    const btnAnterior = document.getElementById('actBtnAnterior');
    const btnSiguiente = document.getElementById('actBtnSiguiente');
    const btnFinalizar = document.getElementById('actBtnFinalizar');

    btnAnterior.style.display = paso > 0 ? 'flex' : 'none';
    const esUltimo = paso === pasos.length - 1;
    btnSiguiente.style.display = esUltimo ? 'none' : 'flex';
    btnFinalizar.style.display = esUltimo ? 'flex' : 'none';
    const { color } = ACT_COLORS[tipo] || ACT_COLORS.habito;
    btnFinalizar.style.background = color + "22";
    btnFinalizar.style.borderColor = color + "99";
    btnFinalizar.style.color = color;

    const nombrePaso = pasos[paso];
    contenido.innerHTML = '';

    if (nombrePaso === 'evaluacion') {
        contenido.innerHTML = _actHTMLEvaluacion(tipo);
    } else if (nombrePaso === 'definicion') {
        contenido.innerHTML = _actHTMLDefinicion(tipo, subtipo);
        if (tipo === 'habito') _renderMiniaturaHabitoNuevo();
        _actRestaurarDefinicion();
    } else if (nombrePaso === 'frecuencia') {
        contenido.innerHTML = _actHTMLFrecuencia();
        _actRestaurarFrecuencia();
    } else if (nombrePaso === 'cuando') {
        contenido.innerHTML = _actHTMLCuando();
        _actRestaurarCuando();
    }
}
function _actHTMLEvaluacion(tipo) {
    const label = tipo === 'habito' ? '¿Cómo quieres evaluar tu progreso?' : '¿Cómo quieres registrar la tarea?';
    const opcA = tipo === 'habito'
        ? [{ v: 'sino', icon: 'toggle_on', title: 'Con un Sí o un No', desc: 'Marca si lo hiciste o no cada día' },
        { v: 'cantidad', icon: 'pin', title: 'Con una cantidad', desc: 'Registra un número determinado' },
        { v: 'lista', icon: 'checklist', title: 'Con una lista de actividades', desc: 'Completa una lista de sub-tareas' }]
        : [{ v: 'sino', icon: 'toggle_on', title: 'Con un Sí o un No', desc: 'Marca si la completaste o no' },
        { v: 'lista', icon: 'checklist', title: 'Con una lista de actividades', desc: 'Completa una lista de sub-tareas' }];
    return `<p style="color:#94a3b8;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 14px 0;">${label}</p>
    <div style="display:flex;flex-direction:column;gap:10px;">
    ${opcA.map(o => `
        <button onclick="actSeleccionarEvaluacion('${o.v}')" data-eval="${o.v}" class="act-eval-btn" style="display:flex;align-items:center;gap:12px;width:100%;background:rgba(255,255,255,0.04);border:1.5px solid rgba(255,255,255,0.08);border-radius:14px;padding:14px 16px;cursor:pointer;transition:all 0.2s;${window._actState.subtipo === o.v ? 'border-color:#3b82f6;background:rgba(59,130,246,0.12);' : ''}">
            <div style="width:38px;height:38px;border-radius:11px;background:rgba(59,130,246,0.15);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                <span class="material-symbols-rounded" style="color:#60a5fa;font-size:20px;">${o.icon}</span>
            </div>
            <div style="flex:1 1 auto;min-width:0;text-align:left;"><div style="color:white;font-size:14px;font-weight:700;white-space:nowrap;">${o.title}</div><div style="color:#64748b;font-size:12px;white-space:nowrap;">${o.desc}</div></div>
            ${window._actState.subtipo === o.v ? '<span class="material-symbols-rounded" style="color:#3b82f6;font-size:20px;width:20px;flex:0 0 20px;margin-left:auto;text-align:center;">check_circle</span>' : '<span class="material-symbols-rounded" style="color:#334155;font-size:20px;width:20px;flex:0 0 20px;margin-left:auto;text-align:center;">radio_button_unchecked</span>'}
        </button>`).join('')}
    </div>`;
}

function actSeleccionarEvaluacion(v) {
    window._actState.subtipo = v;
    const { tipo } = window._actState;
    if (tipo === 'habito' || tipo === 'tareaRecurrente') {
        window._actState.pasos = ['evaluacion', 'definicion', 'frecuencia', 'cuando'];
    }
    _actRenderPaso();
}
function _actCatDropdownHTML() {
    const selId = window._actState.datos.categoriaId || null;
    const cats = (window.finanzasData && window.finanzasData.categorias) || [];
    const selCat = cats.find(function (c) { return c.id === selId; }) || null;
    const bgColor = selCat ? _catBgCss(selCat) : '#334155';
    const icon = selCat ? selCat.icon : 'category';
    const nombre = selCat ? selCat.name : 'Sin categoría';
    const selIconHTML = selCat && selCat.iconoImagen
        ? '<img src="' + selCat.iconoImagen + '" style="width:100%;height:100%;object-fit:cover;border-radius:12px;display:block;">'
        : ((selCat && selCat.svgData && selCat.svgData.vb && selCat.svgData.svg)
            ? '<svg viewBox="' + (window._catSvgVb ? _catSvgVb(selCat.svgData) : selCat.svgData.vb) + '" width="' + (window._catSvgAncho ? _catSvgAncho(selCat.svgData,20) : 20) + '" height="' + (window._catSvgAlto ? _catSvgAlto(selCat.svgData,20) : 20) + '" style="color:' + (selCat.iconColor || 'white') + ';fill:' + (selCat.iconColor || 'white') + ';display:block;" xmlns="http://www.w3.org/2000/svg">' + selCat.svgData.svg + '</svg>'
            : '<span class="material-symbols-rounded" style="color:white;font-size:20px;">' + icon + '</span>');

    // Grid de categorías: mismo estilo que finanzas
    var gridItems = cats.map(function (c) {
        var isSelected = c.id === selId;
        var iconHtml = (typeof _catIconHTML === 'function') ? _catIconHTML(c, 22) :
            (c.iconoImagen
                ? '<img src="' + c.iconoImagen + '" style="width:100%;height:100%;object-fit:cover;display:block;">'
                : '<span class="material-symbols-rounded" style="color:white;font-size:22px;">' + c.icon + '</span>');
        return '<button onclick="actSelCat(\'' + c.id + '\')" class="modal-cat-btn-item' + (isSelected ? ' selected' : '') + '">'
            + '<div class="modal-cat-icon-sq" style="background:' + (c.iconoImagen ? 'transparent' : _catBgCss(c)) + ';border:none;">' + iconHtml + '</div>'
            + '<div class="modal-cat-label">' + c.name + '</div>'
            + '</button>';
    }).join('');

    var selTag = window._actState.datos.etiqueta || null;
    var hasTags = selCat && selCat.tags && selCat.tags.length;
    var tagBtns = '';
    if (hasTags) {
        tagBtns = selCat.tags.map(function (tag) {
            var active = selTag === tag;
            return '<button onclick="actSelEtiqueta(\'' + tag + '\')" style="padding:5px 12px;border-radius:20px;border:1.5px solid ' + (active ? selCat.color : 'rgba(255,255,255,0.1)') + ';background:' + (active ? selCat.color + '22' : 'transparent') + ';color:' + (active ? selCat.color : '#64748b') + ';font-size:12px;font-weight:700;cursor:pointer;">' + tag + '</button>';
        }).join('');
    }
    var etiquetasHTML = hasTags
        ? '<div style="margin-top:10px;"><label style="color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;display:block;margin-bottom:6px;">Etiqueta</label><div style="display:flex;flex-wrap:wrap;gap:6px;">' + tagBtns + '</div></div>'
        : '';

    return '<div id="actCatDropdownWrap" style="position:relative;">'
        + '<button onclick="actToggleCatDropdown()" style="display:flex;align-items:center;gap:10px;width:100%;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);border-radius:14px;padding:12px 14px;cursor:pointer;box-sizing:border-box;">'
        + '<div style="width:40px;height:40px;border-radius:12px;background:' + (selCat && selCat.iconoImagen ? 'transparent' : bgColor) + ';display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;">' + selIconHTML + '</div>'
        + '<div style="flex:1;min-width:0;text-align:left;"><div style="color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">CATEGORÍA</div><div style="color:' + (selCat ? selCat.color : '#94a3b8') + ';font-size:14px;font-weight:800;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + nombre + '</div></div>'
        + '<span id="actCatChevron" class="material-symbols-rounded" style="color:#64748b;font-size:20px;transition:transform 0.2s;">expand_more</span>'
        + '</button>'
        + '<div id="actCatList" style="display:none;' + ((window._actState && window._actState.tipo === 'habito') ? 'width:calc(200% + 12px);' : '') + 'margin-top:6px;background:rgba(10,18,35,0.98);border:1px solid rgba(59,130,246,0.2);border-radius:14px;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,0.5);max-height:280px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:rgba(59,130,246,0.4) transparent;">'
        + '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;padding:6px;">' + gridItems + '</div>'
        + '</div>'
        + '</div>'
        + etiquetasHTML;
}

function actToggleCatDropdown() {
    var list = document.getElementById('actCatList');
    var chev = document.getElementById('actCatChevron');
    if (!list) return;
    var open = list.style.display === 'none';
    list.style.display = open ? 'block' : 'none';
    if (chev) chev.style.transform = open ? 'rotate(180deg)' : '';
}

function actSelCat(id) {
    var cats = (window.finanzasData && window.finanzasData.categorias) || [];
    var cat = cats.find(function (c) { return c.id === id; });
    if (!cat) return;
    window._actState.datos.categoriaId = id;
    window._actState.datos.categoria = { icono: cat.icon, color: cat.color, nombre: cat.name, svgData: cat.svgData || null, bgGradient: _normalizarDegradado(cat.bgGradient), iconColor: cat.iconColor || null, iconoImagen: cat.iconoImagen || null };
    window._actState.datos.etiqueta = null;
    var iconBg = document.getElementById('actModalIconBg');
    var iconEl = document.getElementById('actModalIcon');
    if (iconBg) iconBg.style.background = cat.color + '22';
    if (iconBg) { iconBg.querySelectorAll('.__svg_icon').forEach(function (e) { e.remove(); }); _setCatIcon(iconBg, cat, 20, iconEl); }
    var cont = document.getElementById('actCatContainer');
    if (cont) {
        var label = cont.querySelector('label');
        var labelHTML = label ? label.outerHTML : '';
        cont.innerHTML = labelHTML + _actCatDropdownHTML();
    }
    if (window._actState.tipo === 'habito') _renderMiniaturaHabitoNuevo();
}

function actSelEtiqueta(tag) {
    window._actState.datos.etiqueta = (window._actState.datos.etiqueta === tag) ? null : tag;
    var cont = document.getElementById('actCatContainer');
    if (cont) {
        var label = cont.querySelector('label');
        var labelHTML = label ? label.outerHTML : '';
        cont.innerHTML = labelHTML + _actCatDropdownHTML();
    }
}
function _actHTMLDefinicion(tipo, subtipo) {
    if (tipo === 'tarea') {
        return `
        <div style="margin-bottom:16px;" id="actCatContainer">
            <label style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;display:block;margin-bottom:8px;">Categoría</label>
            ` + _actCatDropdownHTML() + `
        </div>
        <div style="margin-bottom:16px;">
            <label style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;display:block;margin-bottom:8px;">Nombre de la tarea</label>
            <input type="text" id="actDefNombre" placeholder="Ej: Llamar al médico" maxlength="60" style="width:100%;background:#1e293b;border:1px solid rgba(59,130,246,0.25);border-radius:12px;color:#f1f5f9;font-size:15px;font-weight:600;padding:13px 16px;outline:none;box-sizing:border-box;">
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px;">
            <div>
                <label style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;display:block;margin-bottom:8px;">Fecha</label>
                <button onclick="abrirCalAct2('actDefFecha')" id="actDefFechaBtn" style="width:100%;background:#1e293b;border:1px solid rgba(59,130,246,0.25);border-radius:12px;color:#f1f5f9;font-size:13px;font-weight:600;padding:12px 14px;cursor:pointer;display:flex;align-items:center;gap:8px;text-align:left;box-sizing:border-box;">
                    <span class="material-symbols-rounded" style="color:#3b82f6;font-size:16px;flex-shrink:0;">calendar_today</span>
                    <span id="actDefFechaDisp" style="flex:1;">Hoy</span>
                </button>
                <input type="hidden" id="actDefFecha">
            </div>
            <div>
                <label style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;display:block;margin-bottom:8px;">Hora</label>
                <input type="hidden" id="actDefHora">
                <button type="button" onclick="abrirTimePickerTarea()" style="width:100%;background:#1e293b;border:1px solid rgba(59,130,246,0.25);border-radius:12px;color:#475569;font-size:14px;font-weight:600;padding:12px 14px;cursor:pointer;display:flex;align-items:center;gap:8px;text-align:left;box-sizing:border-box;">
                    <span class="material-symbols-rounded" style="color:#3b82f6;font-size:16px;flex-shrink:0;">schedule</span>
                    <span id="actDefHoraDisp">Sin hora</span>
                </button>
            </div>
        </div>
        <div style="margin-bottom:16px;">
            <label style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;display:block;margin-bottom:8px;">Sub-ítems <span style="color:#475569;font-weight:500;text-transform:none;">(Enter para añadir)</span></label>
            <div style="display:flex;gap:8px;align-items:center;">
                <input type="text" id="actDefSubitemInput" placeholder="Añadir sub-ítem..." maxlength="80" onkeydown="if(event.key==='Enter'){event.preventDefault();actAddSubitem();}" onkeyup="if(event.key==='Enter'){event.preventDefault();actAddSubitem();}" style="flex:1;background:#1e293b;border:1px solid rgba(59,130,246,0.15);border-radius:12px;color:#f1f5f9;font-size:14px;padding:11px 14px;outline:none;box-sizing:border-box;">
                <button onclick="actAddSubitem()" type="button" style="flex-shrink:0;width:40px;height:42px;border-radius:12px;border:1px solid rgba(59,130,246,0.3);background:rgba(59,130,246,0.12);color:#60a5fa;cursor:pointer;display:flex;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="font-size:20px;">add</span></button>
            </div>
            <div id="actDefSubitemList" style="margin-top:10px;display:flex;flex-direction:column;gap:6px;"></div>
        </div>
        <div>
            <label style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;display:block;margin-bottom:8px;">Nota</label>
            <textarea id="actDefNota" rows="3" placeholder="Notas opcionales..." style="width:100%;background:#1e293b;border:1px solid rgba(59,130,246,0.15);border-radius:12px;color:#f1f5f9;font-size:14px;padding:12px 14px;outline:none;box-sizing:border-box;resize:vertical;"></textarea>
        </div>`;
    }
    const labelNombre = tipo === 'habito' ? 'Define tu hábito' : 'Define tu tarea';
    let extraFields = '';
    if (subtipo === 'cantidad') {
        extraFields = `
        <div style="margin-bottom:16px;">
            <label style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;display:block;margin-bottom:8px;">Objetivo</label>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;overflow:hidden;">
                <input type="hidden" id="actDefCondicion" value="${window._actState.datos.condicion || 'al_menos'}">
                <div class="agenda-choice-chip-row">${[
                ['al_menos', 'Al menos'],
                ['menos_de', 'Menos de'],
                ['exactamente', 'Exactamente'],
                ['sin_objetivo', 'Sin objetivo']
            ].map(([val, label]) => `<button type="button" onclick="actSetObjetivoCondicion('${val}')" class="agenda-choice-chip ${((window._actState.datos.condicion || 'al_menos') === val) ? 'is-active' : ''}">${label}</button>`).join('')}</div>
                <input type="number" id="actDefObjetivo" min="0" placeholder="0" style="width:70px;flex-shrink:0;background:#0f172a;border:1px solid rgba(59,130,246,0.3);border-radius:10px;color:#f1f5f9;font-size:15px;font-weight:700;padding:10px 8px;outline:none;box-sizing:border-box;text-align:center;">
                <input type="text" id="actDefUnidad" placeholder="Unidad" maxlength="15" style="flex:1;min-width:0;background:#1e293b;border:1px solid rgba(59,130,246,0.15);border-radius:10px;color:#f1f5f9;font-size:13px;padding:10px 12px;outline:none;box-sizing:border-box;">
            </div>
        </div>`;
    } else if (subtipo === 'lista') {
        extraFields = `
        <div style="margin-bottom:16px;">
            <label style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;display:block;margin-bottom:8px;">Ítems de la lista <span style="color:#475569;font-weight:500;text-transform:none;">(Enter para añadir)</span></label>
            <div style="display:flex;gap:8px;align-items:center;">
                <input type="text" id="actDefSubitemInput" placeholder="Añadir ítem..." maxlength="80" onkeydown="if(event.key==='Enter'){event.preventDefault();actAddSubitem();}" onkeyup="if(event.key==='Enter'){event.preventDefault();actAddSubitem();}" style="flex:1;background:#1e293b;border:1px solid rgba(59,130,246,0.25);border-radius:12px;color:#f1f5f9;font-size:14px;padding:12px 14px;outline:none;box-sizing:border-box;">
                <button onclick="actAddSubitem()" type="button" style="flex-shrink:0;width:40px;height:44px;border-radius:12px;border:1px solid rgba(59,130,246,0.3);background:rgba(59,130,246,0.12);color:#60a5fa;cursor:pointer;display:flex;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="font-size:20px;">add</span></button>
            </div>
            <div id="actDefSubitemList" style="margin-top:10px;display:flex;flex-direction:column;gap:6px;"></div>
        </div>
        <div style="margin-bottom:16px;">
            <label style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;display:block;margin-bottom:8px;">Condición de éxito</label>
            <div style="display:flex;flex-direction:column;gap:8px;">
                <label style="display:flex;align-items:center;gap:10px;cursor:pointer;">
                    <input type="radio" name="actCondExito" value="todos" checked style="accent-color:#3b82f6;">
                    <span style="color:#e2e8f0;font-size:13px;">Completar todos los ítems</span>
                </label>
                <label style="display:flex;align-items:center;gap:10px;cursor:pointer;">
                    <input type="radio" name="actCondExito" value="personalizado" style="accent-color:#3b82f6;">
                    <span style="color:#e2e8f0;font-size:13px;">Personalizado:</span>
                    <input type="number" id="actCondExitoNum" min="1" value="0" onclick="this.focus()" onfocus="if(this.value==='0')this.value=''" onblur="if(this.value==='')this.value='0'" oninput="this.style.width=(Math.max(2,(this.value||'0').length)*11+22)+'px'" style="width:44px;background:#1e293b;border:1px solid rgba(59,130,246,0.2);border-radius:8px;color:#f1f5f9;font-size:13px;padding:6px 8px;outline:none;text-align:center;">
                    <span style="color:#64748b;font-size:12px;">ítems</span>
                </label>
            </div>
        </div>`;
    }

    const _catMiniHTML = tipo === 'habito'
        ? `<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;margin-bottom:16px;align-items:start;">
        <div id="actCatContainer" style="min-width:0;">
            <label style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;display:block;margin-bottom:8px;">Categoría</label>
            ` + _actCatDropdownHTML() + `
        </div>
        <div style="min-width:0;">
            <label style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;display:block;margin-bottom:8px;">Miniatura</label>
            <div id="actHabitoMiniatura"></div>
        </div>
    </div>`
        : `<div style="margin-bottom:16px;" id="actCatContainer">
        <label style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;display:block;margin-bottom:8px;">Categoría</label>
        ` + _actCatDropdownHTML() + `
    </div>`;
    return `
    ${_catMiniHTML}
    <div style="margin-bottom:16px;">
        <label style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;display:block;margin-bottom:8px;">${labelNombre}</label>
        <input type="text" id="actDefNombre" placeholder="Ej: Meditar, Hacer ejercicio..." maxlength="60" style="width:100%;background:#1e293b;border:1px solid rgba(59,130,246,0.25);border-radius:12px;color:#f1f5f9;font-size:15px;font-weight:600;padding:13px 16px;outline:none;box-sizing:border-box;">
    </div>
    ${extraFields}
    <div>
        <label style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;display:block;margin-bottom:8px;">Descripción <span style="color:#475569;font-weight:500;text-transform:none;">(opcional)</span></label>
        <textarea id="actDefDesc" rows="2" placeholder="Añade una descripción..." onkeydown="if(event.key==='Enter'){event.stopPropagation();}" oninput="this.style.height='auto';this.style.height=this.scrollHeight+'px'" style="width:100%;background:#1e293b;border:1px solid rgba(59,130,246,0.15);border-radius:12px;color:#f1f5f9;font-size:14px;padding:11px 14px;outline:none;box-sizing:border-box;resize:none;overflow:hidden;min-height:48px;"></textarea>
    </div>`;
}

function actSetObjetivoCondicion(v) {
    if (!window._actState) return;
    window._actState.datos.condicion = v;
    const input = document.getElementById('actDefCondicion');
    if (input) input.value = v;
    document.querySelectorAll('.agenda-choice-chip-row .agenda-choice-chip').forEach(function (btn) {
        const isActive = btn.getAttribute('onclick') === `actSetObjetivoCondicion('${v}')`;
        btn.classList.toggle('is-active', isActive);
    });
}

function actAddSubitem() {
    const input = document.getElementById('actDefSubitemInput');
    if (!input || !input.value.trim()) return;
    if (!window._actState.datos.subitems) window._actState.datos.subitems = [];
    window._actState.datos.subitems.push({ texto: input.value.trim(), completado: false });
    input.value = '';
    _actRenderSubitems();
}

function _actRenderSubitems() {
    const list = document.getElementById('actDefSubitemList');
    if (!list) return;
    const items = window._actState.datos.subitems || [];
    list.innerHTML = items.map((it, i) => `
        <div data-idx="${i}" style="display:flex;align-items:center;gap:8px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.07);border-radius:10px;padding:10px 12px;">
            <span class="act-subitem-drag material-symbols-rounded" style="color:#475569;font-size:16px;flex-shrink:0;cursor:grab;touch-action:none;">drag_indicator</span>
            <span style="color:#e2e8f0;font-size:13px;flex:1;">${it.texto}</span>
            <button onclick="actEliminarSubitem(${i})" style="background:none;border:none;color:#64748b;cursor:pointer;padding:0;display:flex;">
                <span class="material-symbols-rounded" style="font-size:18px;">delete</span>
            </button>
        </div>`).join('');
    if (list._sortable) { list._sortable.destroy(); list._sortable = null; }
    if (window.Sortable) {
        list._sortable = new Sortable(list, {
            handle: '.act-subitem-drag',
            animation: 150,
            ghostClass: 'sortable-ghost',
            onEnd: function (evt) {
                const subitems = window._actState.datos.subitems;
                if (!subitems) return;
                const moved = subitems.splice(evt.oldIndex, 1)[0];
                subitems.splice(evt.newIndex, 0, moved);
                Array.from(list.children).forEach((el, i) => el.dataset.idx = i);
            }
        });
    } else if (typeof window._conLibreria === 'function') {
        window._conLibreria('sortable', function () { _actRenderSubitems(); });
    }
}

function actEliminarSubitem(i) {
    if (window._actState.datos.subitems) window._actState.datos.subitems.splice(i, 1);
    _actRenderSubitems();
}

function _actRestaurarDefinicion() {
    const d = window._actState.datos;
    setTimeout(() => {
        if (d.nombre) { const el = document.getElementById('actDefNombre'); if (el) el.value = d.nombre; }
        if (d.desc) { const el = document.getElementById('actDefDesc'); if (el) el.value = d.desc; }
        if (d.nota) { const el = document.getElementById('actDefNota'); if (el) el.value = d.nota; }
        if (d.fecha) { const el = document.getElementById('actDefFecha'); if (el) { el.value = d.fecha; setTimeout(() => { if (typeof _calAct2ActualizarDisp === 'function') _calAct2ActualizarDisp('actDefFecha'); }, 10); } }
        if (d.hora) { const el = document.getElementById('actDefHora'); if (el) el.value = d.hora; const disp = document.getElementById('actDefHoraDisp'); if (disp) { disp.textContent = d.hora; disp.style.color = '#f1f5f9'; const btn = disp.closest('button'); if (btn) btn.style.borderColor = 'rgba(59,130,246,0.6)'; } }
        if (d.condicion) { const el = document.getElementById('actDefCondicion'); if (el) el.value = d.condicion; }
        if (d.objetivo) { const el = document.getElementById('actDefObjetivo'); if (el) el.value = d.objetivo; }
        if (d.unidad) { const el = document.getElementById('actDefUnidad'); if (el) el.value = d.unidad; }
        if (d.subitems) _actRenderSubitems();
    }, 50);
}
const FRECUENCIAS = [
    { v: 'todos_dias', icon: 'calendar_today', label: 'Todos los días' },
    { v: 'dias_semana', icon: 'view_week', label: 'Días de la semana' },
    { v: 'dias_mes', icon: 'event_note', label: 'Días del mes' },
    { v: 'dias_anio', icon: 'calendar_month', label: 'Días del año' },
    { v: 'veces_periodo', icon: 'replay', label: 'Algunas veces por período' },
    { v: 'cada_x_dias', icon: 'sync', label: 'Cada X días' }
];

function _actHTMLFrecuencia() {
    const sel = window._actState.datos.frecuencia || '';
    return `
    <p style="color:#94a3b8;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 14px 0;">¿Con qué frecuencia?</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:16px;">
    ${FRECUENCIAS.map(f => `
        <button onclick="actSelFrecuencia('${f.v}')" data-frec="${f.v}" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:16px 10px;border-radius:14px;border:1.5px solid ${sel === f.v ? '#3b82f6' : 'rgba(255,255,255,0.08)'};background:${sel === f.v ? 'rgba(59,130,246,0.15)' : 'rgba(255,255,255,0.03)'};cursor:pointer;transition:all 0.2s;">
            <span class="material-symbols-rounded" style="color:${sel === f.v ? '#60a5fa' : '#64748b'};font-size:24px;">${f.icon}</span>
            <span style="color:${sel === f.v ? 'white' : '#94a3b8'};font-size:12px;font-weight:700;text-align:center;line-height:1.3;">${f.label}</span>
        </button>`).join('')}
    </div>
    <div id="actFrecDetalle" style="margin-bottom:12px;"></div>
    <label style="display:flex;align-items:center;gap:10px;cursor:pointer;margin-bottom:10px;">
        <div onclick="actToggleFlexible(this)" id="actFlexibleToggle" style="width:44px;height:24px;border-radius:12px;background:${window._actState.datos.flexible ? '#3b82f6' : 'rgba(71,85,105,0.5)'};position:relative;cursor:pointer;transition:background 0.2s;flex-shrink:0;">
            <div style="position:absolute;top:3px;left:${window._actState.datos.flexible ? '23' : '3'}px;width:18px;height:18px;border-radius:50%;background:white;transition:left 0.2s;box-shadow:0 1px 4px rgba(0,0,0,0.3);"></div>
        </div>
        <div><div style="color:#e2e8f0;font-size:13px;font-weight:700;">Flexible</div><div style="color:#64748b;font-size:11px;">Se muestra en el diario hasta que se complete</div></div>
    </label>`;
}

function actSelFrecuencia(v) {
    window._actState.datos.frecuencia = v;
    _actRenderPaso();
    setTimeout(() => _actRenderFrecDetalle(v), 50);
}

function _actRenderFrecDetalle(v) {
    const detalle = document.getElementById('actFrecDetalle');
    if (!detalle) return;
    const d = window._actState.datos;
    if (v === 'dias_semana') {
        const dias = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
        const sel = d.diasSemana || [];
        detalle.innerHTML = `<div style="display:flex;gap:6px;flex-wrap:wrap;">${dias.map((dia, i) => `<button onclick="actToggleDiaSemana(${i})" style="width:38px;height:38px;border-radius:50%;border:1.5px solid ${sel.includes(i) ? '#3b82f6' : 'rgba(255,255,255,0.1)'};background:${sel.includes(i) ? 'rgba(59,130,246,0.2)' : 'transparent'};color:${sel.includes(i) ? 'white' : '#64748b'};font-size:13px;font-weight:700;cursor:pointer;">${dia}</button>`).join('')}</div>`;
    } else if (v === 'cada_x_dias') {
        detalle.innerHTML = `<div style="display:flex;align-items:center;gap:10px;"><span style="color:#94a3b8;font-size:13px;">Cada</span><input type="number" id="actCadaXDias" min="2" max="365" value="${d.cadaXDias || 2}" oninput="window._actState.datos.cadaXDias=+this.value" style="width:70px;background:#1e293b;border:1px solid rgba(59,130,246,0.3);border-radius:10px;color:#f1f5f9;font-size:15px;font-weight:700;padding:10px;outline:none;text-align:center;"><span style="color:#94a3b8;font-size:13px;">días</span></div>`;
    } else if (v === 'veces_periodo') {
        detalle.innerHTML = `
            <div style="display:flex;flex-direction:column;gap:14px;">
                <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                    <input type="number" id="actVecesPeriodo" min="1" max="31" value="${d.vecesPeriodo || 3}" oninput="window._actState.datos.vecesPeriodo=+this.value" style="width:60px;background:#1e293b;border:1px solid rgba(59,130,246,0.3);border-radius:10px;color:#f1f5f9;font-size:15px;font-weight:700;padding:10px;outline:none;text-align:center;">
                    <span style="color:#94a3b8;font-size:13px;">veces por</span>
                    <div class="agenda-period-chip-row">
                        ${['dia', 'semana', 'mes', 'anio'].map(per => `<button type="button" onclick="actSetVecesPeriodoPer('${per}')" class="agenda-period-chip ${(d.vecesPeriodoPer || 'semana') === per ? 'is-active' : ''}">${per === 'anio' ? 'año' : per === 'dia' ? 'día' : per}</button>`).join('')}
                    </div>
                </div>
                <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                    <p style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;margin:0;">Objetivo:</p>
                    <div class="agenda-period-chip-row">
                        ${[{ v: 'exact', l: 'Exacto' }, { v: 'at_least', l: 'Mínimo' }, { v: 'at_most', l: 'Máximo' }].map(g => `<button type="button" onclick="actSetVecesGoalType('${g.v}')" class="agenda-period-chip ${(d.vecesGoalType || 'exact') === g.v ? 'is-active' : ''}">${g.l}</button>`).join('')}
                    </div>
                </div>
            </div>`;
    } else if (v === 'dias_mes') {
        const sel = d.diasMes || [];
        const nums = Array.from({ length: 31 }, (_, i) => i + 1);
        detalle.innerHTML = `<div style="display:flex;gap:5px;flex-wrap:wrap;">${nums.map(n => `<button onclick="actToggleDiaMes(${n})" style="width:36px;height:36px;border-radius:8px;border:1.5px solid ${sel.includes(n) ? '#3b82f6' : 'rgba(255,255,255,0.1)'};background:${sel.includes(n) ? 'rgba(59,130,246,0.2)' : 'transparent'};color:${sel.includes(n) ? 'white' : '#64748b'};font-size:12px;font-weight:700;cursor:pointer;">${n}</button>`).join('')}</div>`;
    }
}

function actSetVecesPeriodoPer(v) {
    window._actState.datos.vecesPeriodoPer = v;
    _actRenderFrecDetalle('veces_periodo');
}
function actSetVecesGoalType(v) {
    window._actState.datos.vecesGoalType = v;
    _actRenderFrecDetalle('veces_periodo');
}

function actToggleDiaSemana(i) {
    if (!window._actState.datos.diasSemana) window._actState.datos.diasSemana = [];
    const arr = window._actState.datos.diasSemana;
    const idx = arr.indexOf(i);
    if (idx >= 0) arr.splice(idx, 1); else arr.push(i);
    _actRenderFrecDetalle('dias_semana');
}

function actToggleDiaMes(n) {
    if (!window._actState.datos.diasMes) window._actState.datos.diasMes = [];
    const arr = window._actState.datos.diasMes;
    const idx = arr.indexOf(n);
    if (idx >= 0) arr.splice(idx, 1); else arr.push(n);
    _actRenderFrecDetalle('dias_mes');
}

function actToggleFlexible(el) {
    window._actState.datos.flexible = !window._actState.datos.flexible;
    const v = window._actState.datos.flexible;
    el.style.background = v ? '#3b82f6' : 'rgba(71,85,105,0.5)';
    el.querySelector('div').style.left = v ? '23px' : '3px';
}

function _actRestaurarFrecuencia() {
    const v = window._actState.datos.frecuencia;
    if (v) setTimeout(() => _actRenderFrecDetalle(v), 60);
}
function _formatFechaDisplay(iso) {
    if (!iso) return 'Sin fecha';
    const [y, m, d] = iso.split('-').map(Number);
    const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    const dias = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const fecha = new Date(y, m - 1, d);
    return dias[fecha.getDay()] + ', ' + d + ' de ' + meses[m - 1] + ' de ' + y;
}

function _actHTMLCuando() {
    const d = window._actState.datos;
    const hoy = _localDateStr(new Date());
    return `
    <p style="color:#94a3b8;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 14px 0;">¿Cuándo quieres empezar?</p>
    <div style="margin-bottom:16px;">
        <label style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;display:block;margin-bottom:8px;">Fecha de inicio</label>
        <button onclick="abrirCalendarioAct('actCuandoInicio')" id="actCuandoInicioBtn" style="width:100%;background:#1e293b;border:1px solid rgba(59,130,246,0.25);border-radius:12px;color:#f1f5f9;font-size:14px;font-weight:600;padding:12px 14px;outline:none;cursor:pointer;display:flex;align-items:center;gap:10px;box-sizing:border-box;text-align:left;">
            <span class="material-symbols-rounded" style="color:#3b82f6;font-size:18px;flex-shrink:0;">calendar_today</span>
            <span id="actCuandoInicioDisplay">${_formatFechaDisplay(d.fechaInicio || hoy)}</span>
        </button>
        <input type="hidden" id="actCuandoInicio" value="${d.fechaInicio || hoy}">
    </div>
    <div style="margin-bottom:16px;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
            <label style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Fecha de fin <span style="color:#475569;font-weight:500;text-transform:none;">(opcional)</span></label>
            <div onclick="actToggleFechaFin(this)" id="actFechaFinToggle" style="width:40px;height:22px;border-radius:11px;background:${d.tieneFechaFin ? '#3b82f6' : 'rgba(71,85,105,0.5)'};position:relative;cursor:pointer;transition:background 0.2s;flex-shrink:0;">
                <div style="position:absolute;top:2px;left:${d.tieneFechaFin ? '20' : '2'}px;width:18px;height:18px;border-radius:50%;background:white;transition:left 0.2s;box-shadow:0 1px 4px rgba(0,0,0,0.3);"></div>
            </div>
        </div>
        <div id="actFechaFinDiv" style="display:${d.tieneFechaFin ? 'block' : 'none'};">
            <button onclick="abrirCalendarioAct('actCuandoFin')" id="actCuandoFinBtn" style="width:100%;background:#1e293b;border:1px solid rgba(59,130,246,0.25);border-radius:12px;color:#f1f5f9;font-size:14px;font-weight:600;padding:12px 14px;outline:none;cursor:pointer;display:flex;align-items:center;gap:10px;box-sizing:border-box;text-align:left;">
                <span class="material-symbols-rounded" style="color:#3b82f6;font-size:18px;flex-shrink:0;">calendar_today</span>
                <span id="actCuandoFinDisplay">${d.fechaFin ? _formatFechaDisplay(d.fechaFin) : 'Sin fecha de fin'}</span>
            </button>
            <input type="hidden" id="actCuandoFin" value="${d.fechaFin || ''}">
        </div>
    </div>
    <div>
        <label style="color:#94a3b8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;display:block;margin-bottom:10px;">Recordatorios <span style="color:#475569;font-weight:500;text-transform:none;">(visual)</span></label>
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;">
            <button onclick="abrirTimePickerRecordatorio()" style="flex:1;background:rgba(59,130,246,0.06);border:1px solid rgba(59,130,246,0.25);border-radius:12px;color:#64748b;font-size:14px;font-weight:600;padding:11px 14px;outline:none;cursor:pointer;display:flex;align-items:center;gap:8px;text-align:left;">
                <span class="material-symbols-rounded" style="color:#3b82f6;font-size:18px;">schedule</span>
                <span id="actRecordatorioDisplay">Añadir hora...</span>
            </button>
            <button onclick="actAddRecordatorio()" style="width:40px;height:40px;border-radius:12px;background:rgba(59,130,246,0.15);border:1px solid rgba(59,130,246,0.35);color:#60a5fa;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                <span class="material-symbols-rounded" style="font-size:20px;">add</span>
            </button>
        </div>
        <div id="actRecordatoriosList" style="display:flex;flex-direction:column;gap:6px;">
            ${(d.recordatorios || []).map((r, i) => `
            <div style="display:flex;align-items:center;gap:10px;background:rgba(59,130,246,0.08);border:1px solid rgba(59,130,246,0.2);border-radius:11px;padding:10px 14px;">
                <span class="material-symbols-rounded" style="color:#60a5fa;font-size:16px;flex-shrink:0;">alarm</span>
                <span style="color:#e2e8f0;font-size:14px;font-weight:700;flex:1;">${r}</span>
                <button onclick="actEliminarRecordatorio(${i})" style="background:none;border:none;color:#475569;cursor:pointer;padding:0;display:flex;align-items:center;">
                    <span class="material-symbols-rounded" style="font-size:18px;">close</span>
                </button>
            </div>`).join('')}
        </div>
    </div>`;
}

function actAddRecordatorio() {
    const hora = window._timePickerHora;
    if (!hora) return;
    if (!window._actState.datos.recordatorios) window._actState.datos.recordatorios = [];
    if (window._actState.datos.recordatorios.includes(hora)) return;
    window._actState.datos.recordatorios.push(hora);
    window._actState.datos.recordatorios.sort();
    window._timePickerHora = null;
    const display = document.getElementById('actRecordatorioDisplay');
    if (display) { display.textContent = 'Añadir hora...'; display.style.color = '#64748b'; }
    _actRenderRecordatorios();
}

function actEliminarRecordatorio(i) {
    if (window._actState.datos.recordatorios) {
        window._actState.datos.recordatorios.splice(i, 1);
        _actRenderRecordatorios();
    }
}

function _actRenderRecordatorios() {
    const list = document.getElementById('actRecordatoriosList');
    if (!list) return;
    const recs = window._actState.datos.recordatorios || [];
    list.innerHTML = recs.map((r, i) => `
        <div style="display:flex;align-items:center;gap:10px;background:rgba(59,130,246,0.08);border:1px solid rgba(59,130,246,0.2);border-radius:11px;padding:10px 14px;">
            <span class="material-symbols-rounded" style="color:#60a5fa;font-size:16px;flex-shrink:0;">alarm</span>
            <span style="color:#e2e8f0;font-size:14px;font-weight:700;flex:1;">${r}</span>
            <button onclick="actEliminarRecordatorio(${i})" style="background:none;border:none;color:#475569;cursor:pointer;padding:0;display:flex;align-items:center;">
                <span class="material-symbols-rounded" style="font-size:18px;">close</span>
            </button>
        </div>`).join('');
}

function actToggleFechaFin(el) {
    window._actState.datos.tieneFechaFin = !window._actState.datos.tieneFechaFin;
    const v = window._actState.datos.tieneFechaFin;
    el.style.background = v ? '#3b82f6' : 'rgba(71,85,105,0.5)';
    el.querySelector('div').style.left = v ? '20px' : '2px';
    document.getElementById('actFechaFinDiv').style.display = v ? 'block' : 'none';
}

function _actRestaurarCuando() {
}
function _actGuardarDatosPasoActual() {
    const { pasos, paso, tipo, subtipo } = window._actState;
    const nombrePaso = pasos[paso];
    const d = window._actState.datos;

    if (nombrePaso === 'definicion') {
        const nombre = document.getElementById('actDefNombre');
        if (nombre) d.nombre = nombre.value.trim();
        const desc = document.getElementById('actDefDesc');
        if (desc) d.desc = desc.value.trim();
        const nota = document.getElementById('actDefNota');
        if (nota) d.nota = nota.value.trim();
        const fecha = document.getElementById('actDefFecha');
        if (fecha) d.fecha = fecha.value;
        const hora = document.getElementById('actDefHora');
        if (hora) d.hora = hora.value;
        const condicion = document.getElementById('actDefCondicion');
        if (condicion) d.condicion = condicion.value;
        const objetivo = document.getElementById('actDefObjetivo');
        if (objetivo) d.objetivo = objetivo.value;
        const unidad = document.getElementById('actDefUnidad');
        if (unidad) d.unidad = unidad.value.trim();
    } else if (nombrePaso === 'frecuencia') {
    } else if (nombrePaso === 'cuando') {
        const inicio = document.getElementById('actCuandoInicio');
        if (inicio) d.fechaInicio = inicio.value;
        const fin = document.getElementById('actCuandoFin');
        if (fin && d.tieneFechaFin) d.fechaFin = fin.value;
    }
}

function actPasoSiguiente() {
    const { pasos, paso, tipo, subtipo } = window._actState;
    _actGuardarDatosPasoActual();
    const nombrePaso = pasos[paso];
    if (nombrePaso === 'evaluacion' && !subtipo) {
        _mostrarToast && _mostrarToast('warning', '#f59e0b', 'Selecciona una opción');
        return;
    }
    if (nombrePaso === 'definicion') {
        const nombre = document.getElementById('actDefNombre');
        if (nombre && !nombre.value.trim()) {
            nombre.focus(); nombre.style.borderColor = '#ef4444';
            setTimeout(() => nombre.style.borderColor = 'rgba(59,130,246,0.25)', 1500);
            return;
        }
    }
    if (nombrePaso === 'frecuencia' && !window._actState.datos.frecuencia) {
        _mostrarToast && _mostrarToast('warning', '#f59e0b', 'Elige una frecuencia');
        return;
    }
    if (nombrePaso === 'frecuencia' && !_actValidarDiasFrecuencia(window._actState.datos)) return;

    if (paso < pasos.length - 1) {
        window._actState.paso++;
        _actRenderPaso();
    }
}

// Ninguna actividad nace invisible: dias_semana/dias_mes exigen al menos un dia marcado.
function _actValidarDiasFrecuencia(datos) {
    if (!datos) return true;
    if (datos.frecuencia === 'dias_semana' && !(datos.diasSemana || []).length) {
        _mostrarToast && _mostrarToast('warning', '#f59e0b', 'Marca al menos un día de la semana');
        return false;
    }
    if (datos.frecuencia === 'dias_mes' && !(datos.diasMes || []).length) {
        _mostrarToast && _mostrarToast('warning', '#f59e0b', 'Marca al menos un día del mes');
        return false;
    }
    return true;
}

function actPasoAnterior() {
    _actGuardarDatosPasoActual();
    if (window._actState.paso > 0) {
        window._actState.paso--;
        _actRenderPaso();
    }
}
function actFinalizar() {
    _actGuardarDatosPasoActual();
    const { tipo, subtipo, datos } = window._actState;

    if (tipo === 'tarea') {
        if (!datos.nombre) {
            const el = document.getElementById('actDefNombre');
            if (el) { el.focus(); el.style.borderColor = '#ef4444'; setTimeout(() => el.style.borderColor = 'rgba(59,130,246,0.25)', 1500); }
            return;
        }
        const tarea = {
            id: 'tarea_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
            nombre: datos.nombre,
            fecha: datos.fecha || _localDateStr(new Date()),
            hora: datos.hora || '',
            nota: datos.nota || '',
            subitems: (datos.subitems || []).map(s => ({ ...s })),
            completada: false,
            categoria: datos.categoria,
            categoriaId: datos.categoriaId || null,
            creadoEn: new Date().toISOString()
        };
        window.agendaData.tareas.push(tarea);
        guardarAgendaData();
        renderDiario && renderDiario();
        cerrarModalActividad();
        _mostrarToast && _mostrarToast('task_alt', '#f59e0b', 'Tarea añadida al Diario');
        return;
    }

    if (!datos.nombre) {
        const el = document.getElementById('actDefNombre');
        if (el) { el.focus(); el.style.borderColor = '#ef4444'; setTimeout(() => el.style.borderColor = 'rgba(59,130,246,0.25)', 1500); }
        return;
    }

    if (!_actValidarDiasFrecuencia(datos)) return;

    const base = {
        id: tipo + '_' + Date.now(),
        nombre: datos.nombre,
        desc: datos.desc || '',
        subtipo: subtipo,
        frecuencia: datos.frecuencia || 'todos_dias',
        diasSemana: datos.diasSemana || [],
        diasMes: datos.diasMes || [],
        cadaXDias: datos.cadaXDias || null,
        vecesPeriodo: datos.vecesPeriodo || null,
        vecesPeriodoPer: datos.vecesPeriodoPer || 'semana',
        vecesGoalType: datos.vecesGoalType || 'exact',
        flexible: datos.flexible || false,
        fechaInicio: datos.fechaInicio || _localDateStr(new Date()),
        fechaFin: datos.tieneFechaFin ? (datos.fechaFin || '') : null,
        recordatorios: datos.recordatorios || [],
        objetivo: datos.objetivo || null,
        condicion: datos.condicion || 'al_menos',
        unidad: datos.unidad || '',
        subitems: (datos.subitems || []).map(s => ({ ...s })),
        condExito: datos.condExito || 'todos',
        condExitoNum: datos.condExitoNum || null,
        categoria: datos.categoria,
        categoriaId: datos.categoriaId || null,
        miniatura: tipo === 'habito' ? _miniaturaHabitoNormalizar(datos.miniatura) : null,
        registros: [],
        creadoEn: new Date().toISOString()
    };

    if (tipo === 'habito') {
        window.agendaData.habitos.push(base);
    } else {
        window.agendaData.tareasRecurrentes.push(base);
    }

    guardarAgendaData();
    renderDiario && renderDiario();
    renderHabitosSection && renderHabitosSection();
    renderTareasSection && renderTareasSection();
    cerrarModalActividad();
    const icons = { habito: 'repeat', tareaRecurrente: 'event_repeat' };
    const colors = { habito: '#10b981', tareaRecurrente: '#60a5fa' };
    const labels = { habito: 'Hábito creado', tareaRecurrente: 'Tarea recurrente creada' };
    _mostrarToast && _mostrarToast(icons[tipo] || 'check_circle', colors[tipo] || '#3b82f6', labels[tipo] || 'Actividad creada');
}
function _getCompletadosMap(registros) {
    const map = {};
    (registros || []).filter(r => r.completado).forEach(r => {
        map[r.fecha] = (map[r.fecha] || 0) + 1;
    });
    return map;
}

function _calcRachaHabito(habito) {
    const registros = habito.registros || [];
    const completados = _getCompletadosMap(registros);
    let racha = 0;
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const goal = (habito.frecuencia === 'veces_periodo' && habito.vecesPeriodoPer === 'dia') ? (habito.vecesPeriodo || 1) : 1;
    let offsetInicio = 0;
    for (let i = 0; i < 2; i++) {
        const d = new Date(hoy); d.setDate(d.getDate() - i);
        if (_actAplicaHoy(habito, d, completados)) {
            const fStr = _localDateStr(d);
            if (!((completados[fStr] || 0) >= goal)) {
                offsetInicio = i + 1;
            }
            break;
        }
    }

    for (let i = offsetInicio; i < 365; i++) {
        const d = new Date(hoy); d.setDate(d.getDate() - i);
        if (!_actAplicaHoy(habito, d, completados)) continue;
        if ((completados[_localDateStr(d)] || 0) >= goal) racha++;
        else break;
    }
    return racha;
}

function _calcPorcentajeHabito(habito) {
    const registros = habito.registros || [];
    const completados = _getCompletadosMap(registros);
    let total = 0, hecho = 0;
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    for (let i = 0; i < 30; i++) {
        const d = new Date(hoy); d.setDate(d.getDate() - i);
        if (_actAplicaHoy(habito, d, completados)) {
            total++;
            const fStr = _localDateStr(d);
            const goal = habito.frecuencia === 'veces_periodo' && habito.vecesPeriodoPer === 'dia' ? (habito.vecesPeriodo || 1) : 1;
            if ((completados[fStr] || 0) >= goal) hecho++;
        }
    }
    return total === 0 ? 0 : Math.round((hecho / total) * 100);
}

function _getFrecuenciaLabel(habito) {
    const f = habito.frecuencia || 'todos_dias';
    if (f === 'todos_dias') return 'Todos los días';
    if (f === 'dias_semana') {
        const dias = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
        if ((habito.diasSemana || []).length === 0) return 'Días semana';
        return (habito.diasSemana || []).map(d => dias[d]).join(', ');
    }
    if (f === 'cada_x_dias') return `Cada ${habito.cadaXDias || 2} días`;
    if (f === 'dias_mes') {
        const diasMes = [...(habito.diasMes || [])].sort((a, b) => a - b);
        if (!diasMes.length) return 'Días del mes';
        return (diasMes.length === 1 ? 'Día ' : 'Días ') + diasMes.join(', ') + ' del mes';
    }
    if (f === 'veces_periodo') {
        const per = habito.vecesPeriodoPer || 'semana';
        const perLabel = per === 'dia' ? 'día' : per === 'anio' ? 'año' : per;
        return `${habito.vecesPeriodo || 1}x ${perLabel}`;
    }
    return f;
}

function _renderHabitoCard(habito) {
    const _toLocalDateStr = d => { const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0'); return `${y}-${m}-${dd}`; };
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const hoyStr = _toLocalDateStr(hoy);
    const registros = habito.registros || [];
    const completadosMap = _getCompletadosMap(registros);
    const fallidosSet = new Set(registros.filter(r => r.completado === false && r.explicit).map(r => r.fecha));
    const diasSemana = [];
    const lunes = new Date(hoy);
    lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7));
    for (let i = 0; i < 7; i++) {
        const d = new Date(lunes); d.setDate(lunes.getDate() + i);
        diasSemana.push(d);
    }
    const nombresDias = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

    const racha = _calcRachaHabito(habito);
    const pct = _calcPorcentajeHabito(habito);
    const frecLabel = _getFrecuenciaLabel(habito);
    const _habitoRecs = (habito.recordatorios && habito.recordatorios.length) ? habito.recordatorios : (habito.hora ? [habito.hora] : []);
    const recsBadges = _habitoRecs.map(r => `<span style="display:inline-flex;align-items:center;gap:2px;color:white;font-size:10px;font-weight:700;background:#1e3a5f;border:1.5px solid rgba(96,165,250,0.4);border-radius:6px;padding:2px 6px;white-space:nowrap;flex-shrink:0;">${r}</span>`).join('');
    const _miniH = habito.miniatura || null;
    const catIcono = _miniH?.icono || habito.categoria?.icono || 'repeat';
    const catColor = _miniH?.color || habito.categoria?.color || '#10b981';
    const _allCats = (window.finanzasData?.categorias || []);
    const _catFull = habito.categoriaId ? _allCats.find(c => c.id === habito.categoriaId)
        : _allCats.find(c => c.icon === (habito.categoria?.icono || 'repeat') && c.color === (habito.categoria?.color || '#10b981'));
    const _catImgH = _miniH ? (_miniH.iconoImagen || null) : (_catFull?.iconoImagen || habito.categoria?.iconoImagen || null);
    const _catSvg = _miniH ? (_miniH.svgData || null) : (habito.categoria?.svgData || _catFull?.svgData || null);
    const catMiniatura = _catImgH
        ? `<img src="${_catImgH}" style="width:100%;height:100%;object-fit:cover;display:block;">`
        : (_catSvg?.vb && _catSvg?.svg
            ? `<svg viewBox="${window._catSvgVb ? _catSvgVb(_catSvg) : _catSvg.vb}" width="${window._catSvgAncho ? _catSvgAncho(_catSvg,17) : 17}" height="${window._catSvgAlto ? _catSvgAlto(_catSvg,17) : 17}" style="color:${_miniH?.iconColor || (_catFull && _catFull.iconColor) || habito.categoria?.iconColor || 'white'};fill:${_miniH?.iconColor || (_catFull && _catFull.iconColor) || habito.categoria?.iconColor || 'white'};display:block;flex-shrink:0;" xmlns="http://www.w3.org/2000/svg">${_catSvg.svg}</svg>`
            : `<span class="material-symbols-rounded" style="color:${_miniH?.iconColor || 'white'};font-size:17px;">${catIcono}</span>`);

    const isVecesPeriodo = habito.frecuencia === 'veces_periodo';
    const goal = habito.vecesPeriodo || 1;
    let doneInPer = 0;
    if (isVecesPeriodo) {
        const { start, end } = _getPeriodRange(hoy, habito.vecesPeriodoPer || 'semana');
        doneInPer = _getCompletionsInRange(habito, start, end, completadosMap);
    }
    const isExtraAllowed = !isVecesPeriodo || (habito.vecesGoalType === 'at_least');

    const diasHTML = diasSemana.map((d, i) => {
        const dStr = _toLocalDateStr(d);
        const esHoy = dStr === hoyStr;
        const aplica = _actAplicaHoy(habito, d, completadosMap);
        const esFuturo = dStr > hoyStr;
        const doneCount = completadosMap[dStr] || 0;
        const dailyGoal = (isVecesPeriodo && habito.vecesPeriodoPer === 'dia') ? goal : 1;
        const completado = doneCount >= dailyGoal;
        const fallido = fallidosSet.has(dStr);
        const pasadoSinHacer = !esFuturo && !esHoy && aplica && !completado && !fallido; // solo días pasados (no hoy)

        let bg = 'transparent', border = '1.5px solid rgba(255,255,255,0.08)', txtColor = '#334155', fw = '600', inner = d.getDate();

        if (completado && aplica) {
            bg = 'rgba(16,185,129,0.18)'; border = '1.5px solid #10b981'; txtColor = '#10b981'; fw = '800';
        } else if (fallido && aplica) {
            bg = 'rgba(239,68,68,0.12)'; border = '1.5px solid #ef4444'; txtColor = '#ef4444'; fw = '700';
        } else if (pasadoSinHacer) {
            bg = 'rgba(245,158,11,0.12)'; border = '1.5px solid #f59e0b'; txtColor = '#f59e0b'; fw = '600';
        } else if (esHoy && aplica) {
            border = '1.5px solid rgba(148,163,184,0.5)'; txtColor = '#94a3b8'; fw = '800';
        } else if (!aplica || esFuturo) {
            txtColor = '#1e293b'; border = '1.5px solid rgba(255,255,255,0.03)';
        }

        let canClick = !esFuturo;
        if (isVecesPeriodo) {
            // Permitimos desmarcar siempre. 
            // Para marcar nuevo, comprobamos si el objetivo ya se cumplió y no se permiten extras.
            if (!completado && doneInPer >= goal && !isExtraAllowed) {
                canClick = false;
            }
        } else {
            canClick = canClick && (aplica || completado);
        }

        return `<div style="display:flex;flex-direction:column;align-items:center;gap:3px;">
            <span style="color:#475569;font-size:10px;font-weight:600;pointer-events:none;">${nombresDias[i]}</span>
            <button onclick="habitoToggleDia('${habito.id}','${dStr}')" style="width:30px;height:30px;border-radius:50%;background:${bg};border:${border};color:${txtColor};font-size:11px;font-weight:${fw};cursor:${!canClick ? 'default' : 'pointer'};display:flex;align-items:center;justify-content:center;transition:all 0.15s;position:relative;" ${!canClick ? 'disabled' : ''}>
                <span style="pointer-events:none;">${inner}</span>
            </button>
            ${(isVecesPeriodo && habito.vecesPeriodoPer === 'dia' && goal > 1) ? `<div style="background:rgba(255,255,255,0.05);color:#94a3b8;font-size:8px;padding:1px 4px;border-radius:4px;font-weight:800;pointer-events:none;margin-top:-1px;border:1px solid rgba(255,255,255,0.05);">${doneCount}/${goal}</div>` : '<div style="height:12px;"></div>'}
        </div>`;
    }).join('');

    return `<div class="card-input-group agenda-sortable-card" data-drag-id="${habito.id}" style="display:flex;flex-direction:column;background:rgba(15,23,42,0.7);border:1px solid rgba(255,255,255,0.08);border-radius:16px;padding:12px;margin-bottom:0;transition:box-shadow 0.15s;cursor:grab;">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">
            <div class="agenda-drag-thumb" data-drag-handle data-drag-handle-mobile style="width:34px;height:34px;border-radius:10px;background:${_catImgH ? 'transparent' : _catBgCss(_miniH || _catFull || { color: catColor, bgGradient: habito.categoria?.bgGradient })};display:flex;align-items:center;justify-content:center;flex-shrink:0;touch-action:none;user-select:none;cursor:grab;overflow:hidden;">
                ${catMiniatura}
            </div>
            <div style="flex:1;min-width:0;">
                <div style="color:white;font-size:14px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${habito.nombre}</div>
                ${habito.desc ? `<div style="color:#64748b;font-size:11px;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${habito.desc}</div>` : ''}
            </div>
        </div>
        <div style="display:flex;justify-content:center;gap:22px;margin-bottom:10px;">${diasHTML}</div>
        <div style="display:flex;flex-direction:column;gap:8px;border-top:1px solid rgba(255,255,255,0.06);padding-top:8px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
                <div style="display:flex;align-items:center;gap:3px;">
                    <span class="material-symbols-rounded" style="color:#f97316;font-size:14px;">local_fire_department</span>
                    <span style="color:#94a3b8;font-size:11px;font-weight:700;">${racha}</span>
                </div>
                <div style="display:flex;align-items:center;gap:3px;">
                    <span class="material-symbols-rounded" style="color:#10b981;font-size:14px;">check_circle</span>
                    <span style="color:#94a3b8;font-size:11px;font-weight:700;">${pct}%</span>
                </div>
            </div>
            <div style="display:flex;align-items:center;gap:2px;flex-shrink:0;">
                <button onclick="abrirCalendarioHistorico('${habito.id}')" style="background:none;border:none;color:rgba(255,255,255,0.5);cursor:pointer;padding:3px;display:flex;align-items:center;" title="Histórico">
                    <span class="material-symbols-rounded" style="font-size:16px;">calendar_month</span>
                </button>
                <button onclick="abrirEstadisticasHabito('${habito.id}')" style="background:none;border:none;color:rgba(255,255,255,0.5);cursor:pointer;padding:3px;display:flex;align-items:center;" title="Estadísticas">
                    <span class="material-symbols-rounded" style="font-size:16px;">bar_chart</span>
                </button>
                <button onclick="_menuHabito(event,'${habito.id}')" style="background:none;border:none;color:rgba(255,255,255,0.5);cursor:pointer;padding:3px;display:flex;align-items:center;" title="Más opciones">
                    <span class="material-symbols-rounded" style="font-size:16px;">more_vert</span>
                </button>
            </div>
          </div>
          <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px 4px;min-width:0;">
                ${recsBadges}<span style="flex-shrink:0;font-size:10px;font-weight:700;padding:3px 9px;border-radius:20px;white-space:nowrap;background:rgba(255,255,255,0.07);color:rgba(255,255,255,0.7);border:1px solid rgba(255,255,255,0.15);">${frecLabel}</span>
          </div>
        </div>
    </div>`;
}
const _TRASPASO_LOTTIE_JSON = { "v": "5.12.1", "fr": 60, "ip": 0, "op": 60, "w": 500, "h": 500, "nm": "system-regular-35-compare", "ddd": 0, "assets": [{ "id": "comp_1", "nm": "hover-compare", "fr": 60, "layers": [{ "ddd": 0, "ind": 1, "ty": 4, "nm": ".primary.design", "cl": "primary design", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 0, "k": [250.002, 250.028, 0], "ix": 2, "l": 2 }, "a": { "a": 0, "k": [250, 250.001, 0], "ix": 1, "l": 2 }, "s": { "a": 0, "k": [2083, 2083, 100], "ix": 6, "l": 2 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 1, "k": [{ "i": { "x": 0.093, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 0, "s": [{ "i": [[0.41, 0], [0, 0], [0, 0], [0.29, 0.29], [0.29, -0.29], [0, 0], [-0.29, -0.29], [0, 0], [-0.19, 0], [-0.15, 0.15], [0.29, 0.29], [0, 0], [0, 0], [0, 0.41]], "o": [[0, 0], [0, 0], [0.29, -0.29], [-0.29, -0.29], [0, 0], [-0.29, 0.29], [0, 0], [0.15, 0.15], [0.19, 0], [0.29, -0.29], [0, 0], [0, 0], [0.41, 0], [0, -0.41]], "v": [[4.694, -0.751], [-2.886, -0.751], [-0.556, -3.081], [-0.556, -4.141], [-1.616, -4.141], [-5.226, -0.531], [-5.226, 0.529], [-1.616, 4.139], [-1.086, 4.359], [-0.556, 4.139], [-0.556, 3.079], [-2.886, 0.749], [4.694, 0.749], [5.444, -0.001]], "c": true }] }, { "i": { "x": 0.194, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 15, "s": [{ "i": [[0.41, 0], [0, 0], [0, 0], [0.29, 0.29], [0.29, -0.29], [0, 0], [-0.29, -0.29], [0, 0], [-0.19, 0], [-0.15, 0.15], [0.29, 0.29], [0, 0], [0, 0], [0, 0.41]], "o": [[0, 0], [0, 0], [0.29, -0.29], [-0.29, -0.29], [0, 0], [-0.29, 0.29], [0, 0], [0.15, 0.15], [0.19, 0], [0.29, -0.29], [0, 0], [0, 0], [0.41, 0], [0, -0.41]], "v": [[3.734, -0.751], [-3.846, -0.751], [-1.516, -3.081], [-1.516, -4.141], [-2.576, -4.141], [-6.186, -0.531], [-6.186, 0.529], [-2.576, 4.139], [-2.046, 4.359], [-1.516, 4.139], [-1.516, 3.079], [-3.846, 0.749], [3.734, 0.749], [4.484, -0.001]], "c": true }] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 30, "s": [{ "i": [[0.41, 0], [0, 0], [0, 0], [0.29, 0.29], [0.29, -0.29], [0, 0], [-0.29, -0.29], [0, 0], [-0.19, 0], [-0.15, 0.15], [0.29, 0.29], [0, 0], [0, 0], [0, 0.41]], "o": [[0, 0], [0, 0], [0.29, -0.29], [-0.29, -0.29], [0, 0], [-0.29, 0.29], [0, 0], [0.15, 0.15], [0.19, 0], [0.29, -0.29], [0, 0], [0, 0], [0.41, 0], [0, -0.41]], "v": [[7.094, -0.751], [0.474, -0.751], [2.804, -3.081], [2.804, -4.141], [1.744, -4.141], [-1.866, -0.531], [-1.866, 0.529], [1.744, 4.139], [2.274, 4.359], [2.804, 4.139], [2.804, 3.079], [0.474, 0.749], [7.094, 0.749], [7.844, -0.001]], "c": true }] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 45, "s": [{ "i": [[0.41, 0], [0, 0], [0, 0], [0.29, 0.29], [0.29, -0.29], [0, 0], [-0.29, -0.29], [0, 0], [-0.19, 0], [-0.15, 0.15], [0.29, 0.29], [0, 0], [0, 0], [0, 0.41]], "o": [[0, 0], [0, 0], [0.29, -0.29], [-0.29, -0.29], [0, 0], [-0.29, 0.29], [0, 0], [0.15, 0.15], [0.19, 0], [0.29, -0.29], [0, 0], [0, 0], [0.41, 0], [0, -0.41]], "v": [[3.734, -0.751], [-3.846, -0.751], [-1.516, -3.081], [-1.516, -4.141], [-2.576, -4.141], [-6.186, -0.531], [-6.186, 0.529], [-2.576, 4.139], [-2.046, 4.359], [-1.516, 4.139], [-1.516, 3.079], [-3.846, 0.749], [3.734, 0.749], [4.484, -0.001]], "c": true }] }, { "t": 60, "s": [{ "i": [[0.41, 0], [0, 0], [0, 0], [0.29, 0.29], [0.29, -0.29], [0, 0], [-0.29, -0.29], [0, 0], [-0.19, 0], [-0.15, 0.15], [0.29, 0.29], [0, 0], [0, 0], [0, 0.41]], "o": [[0, 0], [0, 0], [0.29, -0.29], [-0.29, -0.29], [0, 0], [-0.29, 0.29], [0, 0], [0.15, 0.15], [0.19, 0], [0.29, -0.29], [0, 0], [0, 0], [0.41, 0], [0, -0.41]], "v": [[4.694, -0.751], [-2.886, -0.751], [-0.556, -3.081], [-0.556, -4.141], [-1.616, -4.141], [-5.226, -0.531], [-5.226, 0.529], [-1.616, 4.139], [-1.086, 4.359], [-0.556, 4.139], [-0.556, 3.079], [-2.886, 0.749], [4.694, 0.749], [5.444, -0.001]], "c": true }] }], "ix": 2 }, "nm": "Path 1", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0.063, 0.725, 0.506, 1], "ix": 4, "x": "var $bm_rt;\n$bm_rt = comp('system-regular-35-compare').layer('control').effect('primary')('Color');" }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": ".primary", "mn": "ADBE Vector Graphic - Fill", "hd": false, "cl": "primary" }, { "ty": "tr", "p": { "a": 0, "k": [253.556, 253.641], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 0, "k": 0, "ix": 4 }, "sa": { "a": 0, "k": 0, "ix": 5 }, "nm": "Transform" }], "nm": "Group 1", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }, { "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 1, "k": [{ "i": { "x": 0.093, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 0, "s": [{ "i": [[0, 0.2], [0.14, 0.14], [0, 0], [0.29, -0.29], [-0.3, -0.29], [0, 0], [0, 0], [0, -0.41], [-0.41, 0], [0, 0], [0, 0], [-0.3, -0.29], [-0.19, 0], [-0.15, 0.15], [0, 0]], "o": [[0, -0.2], [0, 0], [-0.3, -0.29], [-0.29, 0.29], [0, 0], [0, 0], [-0.41, 0], [0, 0.41], [0, 0], [0, 0], [-0.3, 0.29], [0.15, 0.15], [0.19, 0], [0, 0], [0.14, -0.14]], "v": [[5.445, -0.001], [5.225, -0.531], [1.615, -4.141], [0.555, -4.141], [0.555, -3.081], [2.885, -0.751], [-4.695, -0.751], [-5.445, -0.001], [-4.695, 0.749], [2.885, 0.749], [0.555, 3.079], [0.555, 4.139], [1.085, 4.359], [1.615, 4.139], [5.225, 0.529]], "c": true }] }, { "i": { "x": 0.194, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 15, "s": [{ "i": [[0, 0.2], [0.14, 0.14], [0, 0], [0.29, -0.29], [-0.3, -0.29], [0, 0], [0, 0], [0, -0.41], [-0.41, 0], [0, 0], [0, 0], [-0.3, -0.29], [-0.19, 0], [-0.15, 0.15], [0, 0]], "o": [[0, -0.2], [0, 0], [-0.3, -0.29], [-0.29, 0.29], [0, 0], [0, 0], [-0.41, 0], [0, 0.41], [0, 0], [0, 0], [-0.3, 0.29], [0.15, 0.15], [0.19, 0], [0, 0], [0.14, -0.14]], "v": [[6.405, -0.001], [6.185, -0.531], [2.575, -4.141], [1.515, -4.141], [1.515, -3.081], [3.845, -0.751], [-3.735, -0.751], [-4.485, -0.001], [-3.735, 0.749], [3.845, 0.749], [1.515, 3.079], [1.515, 4.139], [2.045, 4.359], [2.575, 4.139], [6.185, 0.529]], "c": true }] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 30, "s": [{ "i": [[0, 0.2], [0.14, 0.14], [0, 0], [0.29, -0.29], [-0.3, -0.29], [0, 0], [0, 0], [0, -0.41], [-0.41, 0], [0, 0], [0, 0], [-0.3, -0.29], [-0.19, 0], [-0.15, 0.15], [0, 0]], "o": [[0, -0.2], [0, 0], [-0.3, -0.29], [-0.29, 0.29], [0, 0], [0, 0], [-0.41, 0], [0, 0.41], [0, 0], [0, 0], [-0.3, 0.29], [0.15, 0.15], [0.19, 0], [0, 0], [0.14, -0.14]], "v": [[2.085, -0.001], [1.865, -0.531], [-1.745, -4.141], [-2.806, -4.141], [-2.806, -3.081], [-0.476, -0.751], [-7.095, -0.751], [-7.845, -0.001], [-7.095, 0.749], [-0.476, 0.749], [-2.806, 3.079], [-2.806, 4.139], [-2.275, 4.359], [-1.745, 4.139], [1.865, 0.529]], "c": true }] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 45, "s": [{ "i": [[0, 0.2], [0.14, 0.14], [0, 0], [0.29, -0.29], [-0.3, -0.29], [0, 0], [0, 0], [0, -0.41], [-0.41, 0], [0, 0], [0, 0], [-0.3, -0.29], [-0.19, 0], [-0.15, 0.15], [0, 0]], "o": [[0, -0.2], [0, 0], [-0.3, -0.29], [-0.29, 0.29], [0, 0], [0, 0], [-0.41, 0], [0, 0.41], [0, 0], [0, 0], [-0.3, 0.29], [0.15, 0.15], [0.19, 0], [0, 0], [0.14, -0.14]], "v": [[6.405, -0.001], [6.185, -0.531], [2.575, -4.141], [1.515, -4.141], [1.515, -3.081], [3.845, -0.751], [-3.735, -0.751], [-4.485, -0.001], [-3.735, 0.749], [3.845, 0.749], [1.515, 3.079], [1.515, 4.139], [2.045, 4.359], [2.575, 4.139], [6.185, 0.529]], "c": true }] }, { "t": 60, "s": [{ "i": [[0, 0.2], [0.14, 0.14], [0, 0], [0.29, -0.29], [-0.3, -0.29], [0, 0], [0, 0], [0, -0.41], [-0.41, 0], [0, 0], [0, 0], [-0.3, -0.29], [-0.19, 0], [-0.15, 0.15], [0, 0]], "o": [[0, -0.2], [0, 0], [-0.3, -0.29], [-0.29, 0.29], [0, 0], [0, 0], [-0.41, 0], [0, 0.41], [0, 0], [0, 0], [-0.3, 0.29], [0.15, 0.15], [0.19, 0], [0, 0], [0.14, -0.14]], "v": [[5.445, -0.001], [5.225, -0.531], [1.615, -4.141], [0.555, -4.141], [0.555, -3.081], [2.885, -0.751], [-4.695, -0.751], [-5.445, -0.001], [-4.695, 0.749], [2.885, 0.749], [0.555, 3.079], [0.555, 4.139], [1.085, 4.359], [1.615, 4.139], [5.225, 0.529]], "c": true }] }], "ix": 2 }, "nm": "Path 1", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0.063, 0.725, 0.506, 1], "ix": 4, "x": "var $bm_rt;\n$bm_rt = comp('system-regular-35-compare').layer('control').effect('primary')('Color');" }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": ".primary", "mn": "ADBE Vector Graphic - Fill", "hd": false, "cl": "primary" }, { "ty": "tr", "p": { "a": 0, "k": [246.445, 246.361], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 0, "k": 0, "ix": 4 }, "sa": { "a": 0, "k": 0, "ix": 5 }, "nm": "Transform" }], "nm": "Group 2", "np": 2, "cix": 2, "bm": 0, "ix": 2, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 300, "st": 0, "ct": 1, "bm": 0 }] }], "layers": [{ "ddd": 0, "ind": 1, "ty": 3, "nm": "control", "sr": 1, "ks": { "o": { "a": 0, "k": 0, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 0, "k": [0, 0], "ix": 2, "l": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1, "l": 2 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6, "l": 2 } }, "ao": 0, "ef": [{ "ty": 5, "nm": "primary", "np": 3, "mn": "ADBE Color Control", "ix": 1, "en": 1, "ef": [{ "ty": 2, "nm": "Color", "mn": "ADBE Color Control-0001", "ix": 1, "v": { "a": 0, "k": [0.063, 0.725, 0.506], "ix": 1 } }] }], "ip": 0, "op": 131, "st": 0, "bm": 0 }, { "ddd": 0, "ind": 3, "ty": 0, "nm": "hover-compare", "refId": "comp_1", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 0, "k": [250, 250, 0], "ix": 2, "l": 2 }, "a": { "a": 0, "k": [250, 250, 0], "ix": 1, "l": 2 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6, "l": 2 } }, "ao": 0, "w": 500, "h": 500, "ip": 0, "op": 70, "st": 0, "bm": 0 }], "markers": [{ "tm": 0, "cm": "default:hover-compare", "dr": 60 }], "props": {} };

function _menuHabito(e, id) {
    e.stopPropagation();
    const prev = document.getElementById('_habitoMenu');
    if (prev) { prev.remove(); return; }
    const menu = document.createElement('div');
    menu.id = '_habitoMenu';
    menu.style.cssText = 'position:fixed;background:#1e293b;border:1px solid rgba(71,85,105,0.4);border-radius:14px;padding:6px;z-index:99999;min-width:160px;box-shadow:0 8px 32px rgba(0,0,0,0.5);';
    menu.innerHTML = `
        <button onclick="_menuHabitoAccion('editar','${id}')" style="width:100%;display:flex;align-items:center;gap:10px;padding:10px 12px;border:none;background:none;color:#e2e8f0;font-size:13px;font-weight:600;cursor:pointer;border-radius:9px;text-align:left;" onmouseover="this.style.background='rgba(255,255,255,0.07)'" onmouseout="this.style.background='none'">
            <span class="material-symbols-rounded" style="font-size:17px;color:#94a3b8;">edit</span> Editar
        </button>
        <button onclick="_menuHabitoAccion('archivar','${id}')" style="width:100%;display:flex;align-items:center;gap:10px;padding:10px 12px;border:none;background:none;color:#e2e8f0;font-size:13px;font-weight:600;cursor:pointer;border-radius:9px;text-align:left;" onmouseover="this.style.background='rgba(255,255,255,0.07)'" onmouseout="this.style.background='none'">
            <span class="material-symbols-rounded" style="font-size:17px;color:#64748b;">archive</span> Archivar
        </button>
        <div style="height:1px;background:rgba(71,85,105,0.3);margin:4px 0;"></div>
        <button onclick="_menuHabitoAccion('eliminar','${id}')" style="width:100%;display:flex;align-items:center;gap:10px;padding:10px 12px;border:none;background:none;color:#f87171;font-size:13px;font-weight:600;cursor:pointer;border-radius:9px;text-align:left;" onmouseover="this.style.background='rgba(239,68,68,0.1)'" onmouseout="this.style.background='none'">
            <span class="material-symbols-rounded" style="font-size:17px;">delete</span> Eliminar
        </button>`;
    document.body.appendChild(menu);
    const rect = e.currentTarget.getBoundingClientRect();
    let left = rect.right - menu.offsetWidth;
    let top = rect.bottom + 4;
    if (left < 8) left = 8;
    if (top + 150 > window.innerHeight) top = rect.top - 150;
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    setTimeout(() => document.addEventListener('click', function _close() {
        document.getElementById('_habitoMenu')?.remove();
        document.removeEventListener('click', _close);
    }), 50);
}

function _menuHabitoAccion(accion, id) {
    document.getElementById('_habitoMenu')?.remove();
    if (accion === 'editar') {
        abrirEditarHabito(id);
    } else if (accion === 'archivar') {
        _agendaPushUndo && _agendaPushUndo();
        const h = window.agendaData.habitos.find(x => x.id === id);
        if (h) {
            h.archivado = true;
            guardarAgendaData();
            renderHabitosSection();
            _actualizarBadgeArchivadosHabitos();
        }
    } else if (accion === 'eliminar') {
        actEliminarDiario(id, 'habito');
    }
}

function _actualizarBadgeArchivadosHabitos() {
    const n = (window.agendaData?.habitos || []).filter(h => h.archivado).length;
    ['habitos-archive-badge', 'habitos-archive-badge-m'].forEach(bid => {
        const el = document.getElementById(bid);
        if (!el) return;
        if (n > 0) { el.style.display = 'flex'; el.textContent = n; }
        else { el.style.display = 'none'; }
    });
}

function abrirArchivadosHabitos() {
    const archivados = (window.agendaData?.habitos || []).filter(h => h.archivado);
    const prev = document.getElementById('_modalArchivadosHabitos');
    if (prev) prev.remove();
    const overlay = document.createElement('div');
    overlay.id = '_modalArchivadosHabitos';
    overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.7);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;';
    overlay.innerHTML = `
        <div style="background:#0f172a;border:1px solid rgba(71,85,105,0.3);border-radius:20px;width:100%;max-width:520px;max-height:80vh;display:flex;flex-direction:column;">
            <div style="display:flex;align-items:center;justify-content:space-between;padding:20px 20px 14px;">
                <div style="display:flex;align-items:center;gap:10px;">
                    <span class="material-symbols-rounded" style="color:#64748b;font-size:20px;">archive</span>
                    <span style="color:#f1f5f9;font-size:15px;font-weight:800;">Hábitos archivados</span>
                </div>
                <button onclick="document.getElementById('_modalArchivadosHabitos').remove()" style="background:none;border:none;color:#64748b;cursor:pointer;padding:4px;">
                    <span class="material-symbols-rounded" style="font-size:20px;">close</span>
                </button>
            </div>
            <div style="overflow-y:auto;padding:0 16px 24px;flex:1;">
                ${archivados.length === 0
            ? '<div style="text-align:center;color:#475569;font-size:13px;padding:40px 0;">No hay hábitos archivados</div>'
            : archivados.map(h => {
                const color = h.miniatura?.color || h.categoria?.color || '#10b981';
                const icono = h.miniatura?.icono || h.categoria?.icono || 'repeat';
                const _allCatsA = (window.finanzasData?.categorias || []);
                const _catFA = h.categoriaId ? _allCatsA.find(c => c.id === h.categoriaId) : null;
                const _imgA = h.miniatura ? (h.miniatura.iconoImagen || null) : (_catFA?.iconoImagen || h.categoria?.iconoImagen || null);
                const _svgA = h.miniatura ? (h.miniatura.svgData || null) : (h.categoria?.svgData || _catFA?.svgData || null);
                const iconHtmlA = _imgA
                    ? `<img src="${_imgA}" style="width:100%;height:100%;object-fit:cover;border-radius:10px;">`
                    : (_svgA?.vb && _svgA?.svg
                        ? `<svg viewBox="${window._catSvgVb ? _catSvgVb(_svgA) : _svgA.vb}" width="${window._catSvgAncho ? _catSvgAncho(_svgA,18) : 18}" height="${window._catSvgAlto ? _catSvgAlto(_svgA,18) : 18}" style="fill:white;display:block;" xmlns="http://www.w3.org/2000/svg">${_svgA.svg}</svg>`
                        : `<span class="material-symbols-rounded" style="color:white;font-size:18px;">${icono}</span>`);
                return `<div style="display:flex;align-items:center;gap:12px;background:rgba(15,23,42,0.7);border:1px solid rgba(255,255,255,0.07);border-radius:14px;padding:12px 14px;margin-bottom:8px;">
                            <div style="width:36px;height:36px;border-radius:10px;background:${_imgA ? 'transparent' : _catBgCss(h.miniatura || { color: color, bgGradient: h.categoria?.bgGradient })};display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;">
                                ${iconHtmlA}
                            </div>
                            <div style="flex:1;min-width:0;">
                                <div style="color:#f1f5f9;font-size:13px;font-weight:700;">${h.nombre}</div>
                                <div style="color:#64748b;font-size:11px;">${h.categoria?.nombre || ''}</div>
                            </div>
                            <button onclick="_desarchivarHabito('${h.id}')" style="background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.3);border-radius:9px;color:#10b981;font-size:11px;font-weight:700;padding:6px 12px;cursor:pointer;">Restaurar</button>
                        </div>`;
            }).join('')
        }
            </div>
        </div>`;
    document.body.appendChild(overlay);
    overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
}

function _desarchivarHabito(id) {
    const h = window.agendaData?.habitos?.find(x => x.id === id);
    if (h) {
        delete h.archivado;
        guardarAgendaData();
        renderHabitosSection();
        _actualizarBadgeArchivadosHabitos();
        const restantes = (window.agendaData?.habitos || []).filter(x => x.archivado);
        if (restantes.length === 0) {
            document.getElementById('_modalArchivadosHabitos')?.remove();
        } else {
            const contenido = document.querySelector('#_modalArchivadosHabitos [style*="overflow-y"]');
            if (contenido) {
                contenido.innerHTML = restantes.map(h => {
                    const color = h.miniatura?.color || h.categoria?.color || '#10b981';
                    const icono = h.miniatura?.icono || h.categoria?.icono || 'repeat';
                    const _allCatsR = (window.finanzasData?.categorias || []);
                    const _catFR = h.categoriaId ? _allCatsR.find(c => c.id === h.categoriaId) : null;
                    const _imgR = h.miniatura ? (h.miniatura.iconoImagen || null) : (_catFR?.iconoImagen || h.categoria?.iconoImagen || null);
                    const _svgR = h.miniatura ? (h.miniatura.svgData || null) : (h.categoria?.svgData || _catFR?.svgData || null);
                    const iconHtmlR = _imgR
                        ? `<img src="${_imgR}" style="width:100%;height:100%;object-fit:cover;border-radius:10px;">`
                        : (_svgR?.vb && _svgR?.svg
                            ? `<svg viewBox="${window._catSvgVb ? _catSvgVb(_svgR) : _svgR.vb}" width="${window._catSvgAncho ? _catSvgAncho(_svgR,18) : 18}" height="${window._catSvgAlto ? _catSvgAlto(_svgR,18) : 18}" style="fill:white;display:block;" xmlns="http://www.w3.org/2000/svg">${_svgR.svg}</svg>`
                            : `<span class="material-symbols-rounded" style="color:white;font-size:18px;">${icono}</span>`);
                    return `<div style="display:flex;align-items:center;gap:12px;background:rgba(15,23,42,0.7);border:1px solid rgba(255,255,255,0.07);border-radius:14px;padding:12px 14px;margin-bottom:8px;">
                        <div style="width:36px;height:36px;border-radius:10px;background:${_imgR ? 'transparent' : _catBgCss(h.miniatura || { color: color, bgGradient: h.categoria?.bgGradient })};display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;">
                            ${iconHtmlR}
                        </div>
                        <div style="flex:1;min-width:0;">
                            <div style="color:#f1f5f9;font-size:13px;font-weight:700;">${h.nombre}</div>
                            <div style="color:#64748b;font-size:11px;">${h.categoria?.nombre || ''}</div>
                        </div>
                        <button onclick="_desarchivarHabito('${h.id}')" style="background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.3);border-radius:9px;color:#10b981;font-size:11px;font-weight:700;padding:6px 12px;cursor:pointer;">Restaurar</button>
                    </div>`;
                }).join('');
            }
        }
    }
}
const _MEDALLAS_LABEL = { 1: "¡Primer día!", 7: "¡1 semana!", 15: "¡15 días!", 30: "¡1 mes!", 60: "¡2 meses!", 100: "¡100 días!", 200: "¡200 días!", 365: "¡1 año!" };

/* Icono de notificación: la medalla SVG de la racha rasterizada sobre
 * lienzo transparente (PNG con alfa). Antes se usaban JPEG con fondo
 * negro incrustado disfrazados de PNG: de ahí el cuadrado negro. */
const _medallaNotifCache = {};
function _iconoMedallaTransparente(hitoKey) {
    if (_medallaNotifCache[hitoKey]) return _medallaNotifCache[hitoKey];
    _medallaNotifCache[hitoKey] = new Promise(resolve => {
        const svg = (window._MEDALLAS_RACHA || {})[hitoKey] || (window._MEDALLAS_RACHA || {})[1];
        if (!svg) { resolve(null); return; }
        const img = new Image();
        img.onload = () => {
            try {
                const size = 256;
                const c = document.createElement('canvas');
                c.width = size; c.height = size;
                const ctx = c.getContext('2d');
                const w = Math.round(size * 268.06 / 352.28);
                ctx.clearRect(0, 0, size, size);
                ctx.drawImage(img, (size - w) / 2, 0, w, size);
                resolve(c.toDataURL('image/png'));
            } catch (e) { resolve(null); }
        };
        img.onerror = () => resolve(null);
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg width="268" height="352" '));
    });
    return _medallaNotifCache[hitoKey];
}
(function () {
    if (!('serviceWorker' in navigator) || !('Notification' in window)) return;
    navigator.serviceWorker.ready.then(function (reg) {
        window._swReg = reg;
    }).catch(function () { });
})();

async function _notificarHito(dias, nombreHabito) {
    if (!window._sesionConfirmada || !("Notification" in window)) return;
    if (Notification.permission === "denied") return;
    if (Notification.permission === "default") {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") return;
    }
    const hitos = [365, 200, 100, 60, 30, 15, 7, 1];
    const hitoKey = hitos.find(h => dias >= h) || 1;
    const label = _MEDALLAS_LABEL[hitoKey] || "¡Hito conseguido!";
    const icon = await _iconoMedallaTransparente(hitoKey);
    const opts = {
        body: "Racha de " + dias + " día" + (dias !== 1 ? "s" : "") + " consecutivos 🔥",
        tag: "hito-racha-" + dias,
        silent: false
    };
    if (icon) { opts.icon = icon; opts.badge = icon; }
    if (window._swReg && window._swReg.showNotification) {
        window._swReg.showNotification(label + " " + nombreHabito, opts);
    } else {
        new Notification(label + " " + nombreHabito, opts);
    }
}

window._MEDALLAS_RACHA = window._MEDALLAS_RACHA || {
    1: `<?xml version="1.0" encoding="UTF-8"?><svg id="uuid-b43ee025-cel" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 268.06 352.28"><defs><linearGradient id="uuid-1305-cel" x1="0" y1="134.03" x2="268.06" y2="134.03" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#cce0f4"/><stop offset=".14" stop-color="#c2daf5"/><stop offset=".37" stop-color="#a9cdf9"/><stop offset=".62" stop-color="#87bbff"/><stop offset=".99" stop-color="#7bbaff"/></linearGradient><linearGradient id="uuid-630f-cel" x1="10" x2="258.06" xlink:href="#uuid-1305-cel"/></defs><g id="uuid-da50b591-cel"><path d="M219.87,248.39v79.61c0,20.57-24.03,31.78-39.79,18.55l-30.48-25.57c-9.01-7.56-22.14-7.56-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.02-39.79-18.55v-79.62c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#8dbafb" opacity=".53"/><path d="M219.87,248.39v68.97c0,20.58-24.03,31.78-39.79,18.56l-30.48-25.58c-9.01-7.55-22.14-7.55-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.03-39.79-18.55v-68.98c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#7bbaff"/><path d="M219.87,248.39v9.29c-17.94,12.41-39.68,19.67-63.09,19.67h-45.49c-23.41,0-45.16-7.26-63.1-19.67v-9.29c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#0019b1" opacity=".14"/><path d="M156.77,0h-45.49C49.92,0,0,49.92,0,111.29v45.48c0,37.96,19.1,71.54,48.19,91.62,17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67,29.09-20.09,48.19-53.66,48.19-91.62v-45.48C268.06,49.92,218.13,0,156.77,0ZM258.06,156.78c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29v45.49Z" fill="url(#uuid-1305-cel)"/><path d="M258.06,111.29v45.49c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29Z" fill="url(#uuid-630f-cel)"/><path d="M258.06,111.29v45.49c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29Z" fill="#d4145a" opacity=".18"/><path d="M144.23,68.45l16.79,30.68c1.67,3.05,4.62,5.2,8.05,5.85l34.37,6.49c9.03,1.71,12.61,12.72,6.31,19.41l-23.99,25.45c-2.39,2.53-3.52,6-3.07,9.46l4.45,34.69c1.17,9.12-8.2,15.92-16.51,12l-31.62-14.95c-3.15-1.49-6.8-1.49-9.94,0l-31.62,14.95c-8.31,3.93-17.68-2.88-16.51-12l4.45-34.69c.44-3.45-.68-6.92-3.07-9.46l-23.99-25.45c-6.3-6.69-2.73-17.7,6.31-19.41l34.37-6.49c3.42-.65,6.37-2.79,8.05-5.85l16.79-30.68c4.41-8.06,16-8.06,20.41,0Z" fill="#0019b1" opacity=".14"/><path d="M144.23,60.5l16.79,30.68c1.67,3.05,4.62,5.2,8.05,5.85l34.37,6.49c9.03,1.71,12.61,12.72,6.31,19.41l-23.99,25.45c-2.39,2.53-3.52,6-3.07,9.46l4.45,34.69c1.17,9.12-8.2,15.92-16.51,12l-31.62-14.95c-3.15-1.49-6.8-1.49-9.94,0l-31.62,14.95c-8.31,3.93-17.68-2.88-16.51-12l4.45-34.69c.44-3.45-.68-6.92-3.07-9.46l-23.99-25.45c-6.3-6.69-2.73-17.7,6.31-19.41l34.37-6.49c3.42-.65,6.37-2.79,8.05-5.85l16.79-30.68c4.41-8.06,16-8.06,20.41,0Z" fill="#fff"/></g></svg>`,
    7: `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 268.06 352.28"><defs><linearGradient id="m7a" x1="10" y1="134.03" x2="258.06" y2="134.03" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#f3944c"/><stop offset=".5" stop-color="#ed6d05"/><stop offset="1" stop-color="#d25917"/></linearGradient><linearGradient id="m7b" x1="48.19" y1="295.01" x2="219.87" y2="295.01" xlink:href="#m7a"/></defs><g><path d="M258.06,111.29v45.49c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29Z" fill="url(#m7a)"/><path d="M219.87,248.39v79.61c0,20.57-24.03,31.78-39.79,18.55l-30.48-25.57c-9.01-7.56-22.14-7.56-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.02-39.79-18.55v-79.62c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#aa3900" opacity=".8"/><path d="M219.87,248.39v68.97c0,20.58-24.03,31.78-39.79,18.56l-30.48-25.58c-9.01-7.55-22.14-7.55-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.03-39.79-18.55v-68.98c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="url(#m7b)"/><path d="M219.87,248.39v9.29c-17.94,12.41-39.68,19.67-63.09,19.67h-45.49c-23.41,0-45.16-7.26-63.1-19.67v-9.29c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" opacity=".12"/><path d="M156.77,0h-45.49C49.92,0,0,49.92,0,111.29v45.48c0,37.96,19.1,71.54,48.19,91.62,17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67,29.09-20.09,48.19-53.66,48.19-91.62v-45.48C268.06,49.92,218.13,0,156.77,0ZM258.06,156.78c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29v45.49Z" fill="#ffac70"/><path d="M116.35,193.88l-13.12-6.72,50.72-91.2h-55.36l.32-14.08h70.56v15.04l-53.12,96.96Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/></g></svg>`,
    15: `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 268.06 352.28"><defs><linearGradient id="m15a" x1="48.19" y1="295.01" x2="219.87" y2="295.01" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#6cbb83"/><stop offset=".5" stop-color="#009640"/><stop offset="1" stop-color="#00863e"/></linearGradient><linearGradient id="m15b" x1="0" y1="134.03" x2="268.06" y2="134.03" xlink:href="#m15a"/><linearGradient id="m15c" x1="10" y1="134.03" x2="258.06" y2="134.03" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#dae5a7"/><stop offset=".5" stop-color="#b8d26e"/><stop offset="1" stop-color="#7fb525"/></linearGradient></defs><g><path d="M219.87,248.39v79.61c0,20.57-24.03,31.78-39.79,18.55l-30.48-25.57c-9.01-7.56-22.14-7.56-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.02-39.79-18.55v-79.62c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#00584b"/><path d="M219.87,248.39v68.97c0,20.58-24.03,31.78-39.79,18.56l-30.48-25.58c-9.01-7.55-22.14-7.55-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.03-39.79-18.55v-68.98c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="url(#m15a)"/><path d="M219.87,248.39v9.29c-17.94,12.41-39.68,19.67-63.09,19.67h-45.49c-23.41,0-45.16-7.26-63.1-19.67v-9.29c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" opacity=".12"/><path d="M156.77,0h-45.49C49.92,0,0,49.92,0,111.29v45.48c0,37.96,19.1,71.54,48.19,91.62,17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67,29.09-20.09,48.19-53.66,48.19-91.62v-45.48C268.06,49.92,218.13,0,156.77,0ZM258.06,156.78c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29v45.49Z" fill="url(#m15b)"/><path d="M258.06,111.29v45.49c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29Z" fill="url(#m15c)"/><path d="M106.11,191.32h-14.72v-91.2l-21.28,9.28-5.6-12.48,32.16-15.04h9.44v109.44Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="bevel" stroke-width="3"/><path d="M164.51,193.88c-7.9,0-15.44-2.54-22.64-7.6-7.2-5.06-11.98-12.4-14.32-22l13.12-5.28c1.6,6.19,4.48,11.2,8.64,15.04,4.16,3.84,9.12,5.76,14.88,5.76,6.72,0,12.27-2.08,16.64-6.24,4.37-4.16,6.56-9.6,6.56-16.32s-2.13-12.08-6.4-16.4c-4.27-4.32-9.81-6.48-16.64-6.48-7.68,0-13.82,3.15-18.4,9.44l-14.88-6.4,7.04-55.52h57.44v14.08h-45.12l-4,31.36.64.16c5.44-4.37,12.05-6.56,19.84-6.56,9.6,0,17.89,3.44,24.88,10.32,6.98,6.88,10.48,15.5,10.48,25.84s-3.6,19.07-10.8,26.16c-7.2,7.1-16.19,10.64-26.96,10.64Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="bevel" stroke-width="3"/></g></svg>`,
    30: `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 268.06 352.28"><defs><linearGradient id="m30a" x1="48.19" y1="295.01" x2="219.87" y2="295.01" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffeba9"/><stop offset="1" stop-color="#f8ae48"/></linearGradient><linearGradient id="m30b" x1="10" y1="134.03" x2="258.06" y2="134.03" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffcc64"/><stop offset=".51" stop-color="#ffba78"/><stop offset=".98" stop-color="#ffbe78"/></linearGradient></defs><g><path d="M219.87,248.39v79.61c0,20.57-24.03,31.78-39.79,18.55l-30.48-25.57c-9.01-7.56-22.14-7.56-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.02-39.79-18.55v-79.62c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#ffbc5c" opacity=".94"/><path d="M219.87,248.39v68.97c0,20.58-24.03,31.78-39.79,18.56l-30.48-25.58c-9.01-7.55-22.14-7.55-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.03-39.79-18.55v-68.98c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="url(#m30a)"/><path d="M219.87,248.39v9.29c-17.94,12.41-39.68,19.67-63.09,19.67h-45.49c-23.41,0-45.16-7.26-63.1-19.67v-9.29c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" opacity=".12"/><path d="M156.77,0h-45.49C49.92,0,0,49.92,0,111.29v45.48c0,37.96,19.1,71.54,48.19,91.62,17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67,29.09-20.09,48.19-53.66,48.19-91.62v-45.48C268.06,49.92,218.13,0,156.77,0ZM258.06,156.78c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29v45.49Z" fill="#ffe2b9"/><path d="M258.06,111.29v45.49c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29Z" fill="url(#m30b)"/><path d="M82.11,193.88c-7.36,0-14.51-2.29-21.44-6.88-6.94-4.58-11.74-11.41-14.4-20.48l13.44-5.6c1.7,5.98,4.53,10.62,8.48,13.92,3.94,3.31,8.58,4.96,13.92,4.96,5.97,0,11.12-1.86,15.44-5.6,4.32-3.73,6.48-8.37,6.48-13.92s-2.21-10.03-6.64-13.76c-4.43-3.73-9.73-5.6-15.92-5.6h-9.44v-13.76h8.32c5.76,0,10.53-1.6,14.32-4.8,3.78-3.2,5.68-7.46,5.68-12.8,0-5.01-1.84-8.96-5.52-11.84-3.68-2.88-8.24-4.32-13.68-4.32-9.39,0-15.74,4.75-19.04,14.24l-13.6-5.76c2.13-5.87,5.92-11.09,11.36-15.68,5.44-4.58,12.53-6.88,21.28-6.88,9.81,0,17.97,2.85,24.48,8.56,6.5,5.71,9.76,12.94,9.76,21.68,0,10.56-4.91,18.4-14.72,23.52v.64c5.33,2.24,9.73,5.66,13.2,10.24,3.47,4.59,5.2,10.03,5.2,16.32,0,9.71-3.58,17.73-10.72,24.08-7.15,6.35-15.9,9.52-26.24,9.52Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><path d="M208.35,177.4c-8.11,10.99-18.72,16.48-31.84,16.48s-23.73-5.49-31.84-16.48c-8.11-10.99-12.16-24.58-12.16-40.8s4.05-29.94,12.16-40.88c8.1-10.93,18.72-16.4,31.84-16.4s23.73,5.47,31.84,16.4c8.1,10.94,12.16,24.56,12.16,40.88s-4.06,29.82-12.16,40.8ZM176.51,179.8c8.75,0,15.76-4.1,21.04-12.32,5.28-8.21,7.92-18.51,7.92-30.88s-2.64-22.8-7.92-30.96c-5.28-8.16-12.29-12.24-21.04-12.24s-15.9,4.08-21.12,12.24c-5.23,8.16-7.84,18.48-7.84,30.96s2.61,22.67,7.84,30.88c5.23,8.21,12.27,12.32,21.12,12.32Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/></g></svg>`,
    60: `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 268.06 352.28"><defs><linearGradient id="m60a" x1="10" y1="134.03" x2="258.06" y2="134.03" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ef7b5a"/><stop offset="1" stop-color="#cb2e47"/></linearGradient></defs><g><path d="M258.06,111.29v45.49c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29Z" fill="url(#m60a)"/><path d="M219.87,248.39v79.61c0,20.57-24.03,31.78-39.79,18.55l-30.48-25.57c-9.01-7.56-22.14-7.56-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.02-39.79-18.55v-79.62c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#ff4545" opacity=".77"/><path d="M219.87,248.39v68.97c0,20.58-24.03,31.78-39.79,18.56l-30.48-25.58c-9.01-7.55-22.14-7.55-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.03-39.79-18.55v-68.98c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#fc967f"/><path d="M219.87,248.39v9.29c-17.94,12.41-39.68,19.67-63.09,19.67h-45.49c-23.41,0-45.16-7.26-63.1-19.67v-9.29c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" opacity=".12"/><path d="M156.77,0h-45.49C49.92,0,0,49.92,0,111.29v45.48c0,37.96,19.1,71.54,48.19,91.62,17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67,29.09-20.09,48.19-53.66,48.19-91.62v-45.48C268.06,49.92,218.13,0,156.77,0ZM258.06,156.78c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29v45.49Z" fill="#ffc6bd"/><path d="M86.27,121.4c8.53,0,16.37,3.5,23.52,10.48,7.15,6.99,10.72,15.44,10.72,25.36s-3.71,18.24-11.12,25.6c-7.42,7.36-16.19,11.04-26.32,11.04-10.88,0-19.87-3.71-26.96-11.12-7.1-7.41-10.64-15.92-10.64-25.52,0-10.13,4.27-21.44,12.8-33.92l29.76-44,11.84,8.16-26.08,36.16.32.32c2.67-1.71,6.72-2.56,12.16-2.56ZM83.07,179.64c6.19,0,11.49-2.13,15.92-6.4,4.43-4.27,6.64-9.54,6.64-15.84s-2.21-11.44-6.64-15.76c-4.43-4.32-9.73-6.48-15.92-6.48s-11.52,2.16-16,6.48c-4.48,4.32-6.72,9.58-6.72,15.76s2.21,11.57,6.64,15.84c4.43,4.27,9.79,6.4,16.08,6.4Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><path d="M209.79,177.4c-8.11,10.99-18.72,16.48-31.84,16.48s-23.73-5.49-31.84-16.48c-8.11-10.99-12.16-24.58-12.16-40.8s4.05-29.94,12.16-40.88c8.1-10.93,18.72-16.4,31.84-16.4s23.73,5.47,31.84,16.4c8.1,10.94,12.16,24.56,12.16,40.88s-4.06,29.82-12.16,40.8ZM177.95,179.8c8.75,0,15.76-4.1,21.04-12.32,5.28-8.21,7.92-18.51,7.92-30.88s-2.64-22.8-7.92-30.96c-5.28-8.16-12.29-12.24-21.04-12.24s-15.9,4.08-21.12,12.24c-5.23,8.16-7.84,18.48-7.84,30.96s2.61,22.67,7.84,30.88c5.23,8.21,12.27,12.32,21.12,12.32Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/></g></svg>`,
    100: `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 268.06 352.28"><defs><linearGradient id="m100a" x1="48.19" y1="300.33" x2="219.87" y2="300.33" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#b3b8cc"/><stop offset=".69" stop-color="#707b98"/><stop offset="1" stop-color="#5c6888"/></linearGradient><linearGradient id="m100b" x1="0" y1="295.01" x2="268.06" y2="295.01" xlink:href="#m100a"/><linearGradient id="m100c" x1="10" y1="134.03" x2="258.06" y2="134.03" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#a4c7ff"/><stop offset="1" stop-color="#70ceca"/></linearGradient></defs><g><path d="M219.87,248.39v79.61c0,20.57-24.03,31.78-39.79,18.55l-30.48-25.57c-9.01-7.56-22.14-7.56-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.02-39.79-18.55v-79.62c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="url(#m100a)" opacity=".33"/><path d="M219.87,248.39v68.97c0,20.58-24.03,31.78-39.79,18.56l-30.48-25.58c-9.01-7.55-22.14-7.55-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.03-39.79-18.55v-68.98c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="url(#m100b)"/><path d="M219.87,248.39v9.29c-17.94,12.41-39.68,19.67-63.09,19.67h-45.49c-23.41,0-45.16-7.26-63.1-19.67v-9.29c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" opacity=".12"/><path d="M156.77,0h-45.49C49.92,0,0,49.92,0,111.29v45.48c0,37.96,19.1,71.54,48.19,91.62,17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67,29.09-20.09,48.19-53.66,48.19-91.62v-45.48C268.06,49.92,218.13,0,156.77,0ZM258.06,156.78c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29v45.49Z" fill="#c8f2ff"/><path d="M258.06,111.29v45.49c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29Z" fill="url(#m100c)"/><path d="M70.43,177h-11.04v-68.4l-15.96,6.96-4.2-9.36,24.12-11.28h7.08v82.08Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="bevel" stroke-width="3"/><path d="M142.67,166.56c-6.08,8.24-14.04,12.36-23.88,12.36s-17.8-4.12-23.88-12.36c-6.08-8.24-9.12-18.44-9.12-30.6s3.04-22.46,9.12-30.66c6.08-8.2,14.04-12.3,23.88-12.3s17.8,4.1,23.88,12.3c6.08,8.2,9.12,18.42,9.12,30.66s-3.04,22.36-9.12,30.6ZM118.79,168.36c6.56,0,11.82-3.08,15.78-9.24,3.96-6.16,5.94-13.88,5.94-23.16s-1.98-17.1-5.94-23.22-9.22-9.18-15.78-9.18-11.92,3.06-15.84,9.18c-3.92,6.12-5.88,13.86-5.88,23.22s1.96,17,5.88,23.16c3.92,6.16,9.2,9.24,15.84,9.24Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="bevel" stroke-width="3"/><path d="M219.23,166.56c-6.08,8.24-14.04,12.36-23.88,12.36s-17.8-4.12-23.88-12.36c-6.08-8.24-9.12-18.44-9.12-30.6s3.04-22.46,9.12-30.66c6.08-8.2,14.04-12.3,23.88-12.3s17.8,4.1,23.88,12.3c6.08,8.2,9.12,18.42,9.12,30.66s-3.04,22.36-9.12,30.6ZM195.35,168.36c6.56,0,11.82-3.08,15.78-9.24,3.96-6.16,5.94-13.88,5.94-23.16s-1.98-17.1-5.94-23.22-9.22-9.18-15.78-9.18-11.92,3.06-15.84,9.18c-3.92,6.12-5.88,13.86-5.88,23.22s1.96,17,5.88,23.16c3.92,6.16,9.2,9.24,15.84,9.24Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="bevel" stroke-width="3"/></g></svg>`,
    200: `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 268.06 352.28"><defs><linearGradient id="m200a" x1="48.19" y1="295.01" x2="219.87" y2="295.01" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#8477b5"/><stop offset=".5" stop-color="#6a5ba4"/><stop offset="1" stop-color="#4a358b"/></linearGradient><linearGradient id="m200b" x1="10" y1="134.03" x2="258.06" y2="134.03" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ed70a8"/><stop offset=".56" stop-color="#d388b6"/><stop offset="1" stop-color="#cf6c9f"/></linearGradient></defs><g><path d="M219.87,248.39v79.61c0,20.57-24.03,31.78-39.79,18.55l-30.48-25.57c-9.01-7.56-22.14-7.56-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.02-39.79-18.55v-79.62c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#7a37c5" opacity=".55"/><path d="M219.87,248.39v68.97c0,20.58-24.03,31.78-39.79,18.56l-30.48-25.58c-9.01-7.55-22.14-7.55-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.03-39.79-18.55v-68.98c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="url(#m200a)"/><path d="M219.87,248.39v9.29c-17.94,12.41-39.68,19.67-63.09,19.67h-45.49c-23.41,0-45.16-7.26-63.1-19.67v-9.29c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" opacity=".12"/><path d="M156.77,0h-45.49C49.92,0,0,49.92,0,111.29v45.48c0,37.96,19.1,71.54,48.19,91.62,17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67,29.09-20.09,48.19-53.66,48.19-91.62v-45.48C268.06,49.92,218.13,0,156.77,0ZM258.06,156.78c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29v45.49Z" fill="#eec1ff"/><path d="M258.06,111.29v45.49c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29Z" fill="url(#m200b)"/><path d="M83.39,177H31.07v-11.04c15.68-15.76,25.72-26.04,30.12-30.84,3.92-4.4,6.56-7.74,7.92-10.02,1.36-2.28,2.04-5.1,2.04-8.46s-1.36-6.48-4.08-9.12c-2.72-2.64-6.36-3.96-10.92-3.96-4.16,0-7.52,1.22-10.08,3.66-2.56,2.44-4.2,5.06-4.92,7.86l-10.08-4.08c1.36-4.32,4.2-8.4,8.52-12.24,4.32-3.84,9.92-5.76,16.8-5.76,7.6,0,13.84,2.32,18.72,6.96,4.88,4.64,7.32,10.2,7.32,16.68,0,8-4.36,16.56-13.08,25.68l-24,24.12h38.04v10.56Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><path d="M150.83,166.56c-6.08,8.24-14.04,12.36-23.88,12.36s-17.8-4.12-23.88-12.36c-6.08-8.24-9.12-18.44-9.12-30.6s3.04-22.46,9.12-30.66c6.08-8.2,14.04-12.3,23.88-12.3s17.8,4.1,23.88,12.3c6.08,8.2,9.12,18.42,9.12,30.66s-3.04,22.36-9.12,30.6ZM126.95,168.36c6.56,0,11.82-3.08,15.78-9.24,3.96-6.16,5.94-13.88,5.94-23.16s-1.98-17.1-5.94-23.22c-3.96-6.12-9.22-9.18-15.78-9.18s-11.92,3.06-15.84,9.18c-3.92,6.12-5.88,13.86-5.88,23.22s1.96,17,5.88,23.16c3.92,6.16,9.2,9.24,15.84,9.24Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><path d="M227.39,166.56c-6.08,8.24-14.04,12.36-23.88,12.36s-17.8-4.12-23.88-12.36c-6.08-8.24-9.12-18.44-9.12-30.6s3.04-22.46,9.12-30.66c6.08-8.2,14.04-12.3,23.88-12.3s17.8,4.1,23.88,12.3c6.08,8.2,9.12,18.42,9.12,30.66s-3.04,22.36-9.12,30.6ZM203.51,168.36c6.56,0,11.82-3.08,15.78-9.24,3.96-6.16,5.94-13.88,5.94-23.16s-1.98-17.1-5.94-23.22c-3.96-6.12-9.22-9.18-15.78-9.18s-11.92,3.06-15.84,9.18c-3.92,6.12-5.88,13.86-5.88,23.22s1.96,17,5.88,23.16c3.92,6.16,9.2,9.24,15.84,9.24Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/></g></svg>`,
    365: `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 268.06 352.28"><defs><linearGradient id="m365a" x1="10" y1="134.03" x2="258.06" y2="134.03" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#c9ddcc"/><stop offset=".5" stop-color="#9bc3a2"/><stop offset="1" stop-color="#91bc9b"/></linearGradient></defs><g><path d="M258.06,111.29v45.49c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29Z" fill="url(#m365a)"/><path d="M219.87,248.39v79.61c0,20.57-24.03,31.78-39.79,18.55l-30.48-25.57c-9.01-7.56-22.14-7.56-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.02-39.79-18.55v-79.62c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#a3d42e" opacity=".77"/><path d="M219.87,248.39v68.97c0,20.58-24.03,31.78-39.79,18.56l-30.48-25.58c-9.01-7.55-22.14-7.55-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.03-39.79-18.55v-68.98c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#92cd68"/><path d="M219.87,248.39v9.29c-17.94,12.41-39.68,19.67-63.09,19.67h-45.49c-23.41,0-45.16-7.26-63.1-19.67v-9.29c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" opacity=".12"/><path d="M156.77,0h-45.49C49.92,0,0,49.92,0,111.29v45.48c0,37.96,19.1,71.54,48.19,91.62,17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67,29.09-20.09,48.19-53.66,48.19-91.62v-45.48C268.06,49.92,218.13,0,156.77,0ZM258.06,156.78c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29v45.49Z" fill="#c9e8aa"/><path d="M67.13,178.92c-5.52,0-10.88-1.72-16.08-5.16-5.2-3.44-8.8-8.56-10.8-15.36l10.08-4.2c1.28,4.48,3.4,7.96,6.36,10.44,2.96,2.48,6.44,3.72,10.44,3.72,4.48,0,8.34-1.4,11.58-4.2,3.24-2.8,4.86-6.28,4.86-10.44s-1.66-7.52-4.98-10.32c-3.32-2.8-7.3-4.2-11.94-4.2h-7.08v-10.32h6.24c4.32,0,7.9-1.2,10.74-3.6,2.84-2.4,4.26-5.6,4.26-9.6,0-3.76-1.38-6.72-4.14-8.88-2.76-2.16-6.18-3.24-10.26-3.24-7.04,0-11.8,3.56-14.28,10.68l-10.2-4.32c1.6-4.4,4.44-8.32,8.52-11.76,4.08-3.44,9.4-5.16,15.96-5.16,7.36,0,13.48,2.14,18.36,6.42,4.88,4.28,7.32,9.7,7.32,16.26,0,7.92-3.68,13.8-11.04,17.64v.48c4,1.68,7.3,4.24,9.9,7.68,2.6,3.44,3.9,7.52,3.9,12.24,0,7.28-2.68,13.3-8.04,18.06-5.36,4.76-11.92,7.14-19.68,7.14Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><path d="M135.05,124.56c6.4,0,12.28,2.62,17.64,7.86,5.36,5.24,8.04,11.58,8.04,19.02s-2.78,13.68-8.34,19.2c-5.56,5.52-12.14,8.28-19.74,8.28-8.16,0-14.9-2.78-20.22-8.34-5.32-5.56-7.98-11.94-7.98-19.14,0-7.6,3.2-16.08,9.6-25.44l22.32-33,8.88,6.12-19.56,27.12.24.24c2-1.28,5.04-1.92,9.12-1.92ZM132.65,168.24c4.64,0,8.62-1.6,11.94-4.8,3.32-3.2,4.98-7.16,4.98-11.88s-1.66-8.58-4.98-11.82c-3.32-3.24-7.3-4.86-11.94-4.86s-8.64,1.62-12,4.86c-3.36,3.24-5.04,7.18-5.04,11.82s1.66,8.68,4.98,11.88c3.32,3.2,7.34,4.8,12.06,4.8Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><path d="M198.05,178.92c-5.92,0-11.58-1.9-16.98-5.7s-8.98-9.3-10.74-16.5l9.84-3.96c1.2,4.64,3.36,8.4,6.48,11.28s6.84,4.32,11.16,4.32c5.04,0,9.2-1.56,12.48-4.68,3.28-3.12,4.92-7.2,4.92-12.24s-1.6-9.06-4.8-12.3c-3.2-3.24-7.36-4.86-12.48-4.86-5.76,0-10.36,2.36-13.8,7.08l-11.16-4.8,5.28-41.64h43.08v10.56h-33.84l-3,23.52.48.12c4.08-3.28,9.04-4.92,14.88-4.92,7.2,0,13.42,2.58,18.66,7.74,5.24,5.16,7.86,11.62,7.86,19.38s-2.7,14.3-8.1,19.62c-5.4,5.32-12.14,7.98-20.22,7.98Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/></g></svg>`
};
var _popAudio = (function () {
    try {
        var a = new Audio('data:audio/mpeg;base64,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');
        a.load();
        return a;
    } catch (e) { return null; }
})();
function _playPopSound() {
    if (!_popAudio) return;
    try {
        _popAudio.currentTime = 0;
        _popAudio.play().catch(function () { });
    } catch (e) { }
}


/* Confeti de celebración de racha: el MISMO Lottie de siempre (estrellitas
 * incluidas), definido una sola vez. Las variantes recoloreadas por hito
 * se cachean para no clonar/parsear los ~126 KB en cada celebración. */
const _CONFETTI_RACHA_DATA = { "v": "5.6.6", "fr": 60, "ip": 0, "op": 141, "w": 940, "h": 752, "nm": "Explode_Export", "ddd": 0, "assets": [{ "id": "comp_0", "layers": [{ "ddd": 0, "ind": 1, "ty": 3, "nm": "Null 6", "sr": 1, "ks": { "o": { "a": 0, "k": 0, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 0, "k": [187.5, 368, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "ip": 0, "op": 1500, "st": 0, "bm": 0 }, { "ddd": 0, "ind": 2, "ty": 4, "nm": "Fill 94", "parent": 3, "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 0, "s": [-5.546, -348.328, 0], "to": [0, 15.417, 0], "ti": [0, -30.417, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 34.15, "s": [-5.546, -255.828, 0], "to": [0, 30.417, 0], "ti": [0, -25, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 70.928, "s": [-5.546, -165.828, 0], "to": [0, 25, 0], "ti": [0, -30, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 102.451, "s": [-5.546, -105.828, 0], "to": [0, 30, 0], "ti": [0, -61.667, 0] }, { "i": { "x": 0.667, "y": 0.407 }, "o": { "x": 0.333, "y": 0 }, "t": 135.727, "s": [-5.546, 14.172, 0], "to": [0, 40.458, 0], "ti": [0, -59.475, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0.775 }, "t": 153, "s": [-5.546, 135.369, 0], "to": [0, 31.177, 0], "ti": [0, -26.94, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 177, "s": [-5.546, 264.172, 0], "to": [0, 78.333, 0], "ti": [0, -53.333, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 204.027, "s": [-5.546, 484.172, 0], "to": [0, 53.333, 0], "ti": [13.333, -30, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 230.297, "s": [-5.546, 584.172, 0], "to": [-13.333, 30, 0], "ti": [13.333, -31.667, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 257.441, "s": [-85.546, 664.172, 0], "to": [-13.333, 31.667, 0], "ti": [0, -46.667, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 294.219, "s": [-85.546, 774.172, 0], "to": [0, 46.667, 0], "ti": [0, -46.667, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 348.51, "s": [-85.546, 944.172, 0], "to": [0, 46.667, 0], "ti": [0, -46.667, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 387.039, "s": [-85.546, 1054.172, 0], "to": [0, 46.667, 0], "ti": [0, -50, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 423.816, "s": [-85.546, 1224.172, 0], "to": [0, 50, 0], "ti": [0, -43.333, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 467.598, "s": [-85.546, 1354.172, 0], "to": [0, 43.333, 0], "ti": [0, -55, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 508.754, "s": [-85.546, 1484.172, 0], "to": [0, 55, 0], "ti": [0, -40, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 539.402, "s": [-85.546, 1684.172, 0], "to": [0, 40, 0], "ti": [0, -33.333, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 569.174, "s": [-85.546, 1724.172, 0], "to": [0, 33.333, 0], "ti": [15, -33.333, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 621.713, "s": [-85.546, 1884.172, 0], "to": [-15, 33.333, 0], "ti": [15, -21.667, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 661.992, "s": [-175.546, 1924.172, 0], "to": [-15, 21.667, 0], "ti": [0, -46.667, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 688.264, "s": [-175.546, 2014.172, 0], "to": [0, 46.667, 0], "ti": [0, -51.667, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 727.668, "s": [-175.546, 2204.172, 0], "to": [0, 51.667, 0], "ti": [0, -48.333, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 751.311, "s": [-175.546, 2324.172, 0], "to": [0, 48.333, 0], "ti": [0, -45, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 785.461, "s": [-175.546, 2494.172, 0], "to": [0, 45, 0], "ti": [-10, -28.333, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 809.979, "s": [-175.546, 2594.172, 0], "to": [10, 28.333, 0], "ti": [-10, -11.667, 0] }, { "t": 838, "s": [-115.546, 2664.172, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[-2.01, 0]], "o": [[0, 0]], "v": [[4.118, -8.704]], "c": true }, "ix": 2 }, "nm": "Path 2", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ind": 1, "ty": "sh", "ix": 2, "ks": { "a": 0, "k": { "i": [[0, 0], [-0.18, 0.47], [0, 0], [0, 0], [0.41, 0.34], [0, 0], [0, 0], [0.41, -0.29], [0, 0], [0, 0], [-0.13, -0.51], [0, 0], [0, 0], [-0.52, -0.01], [0, 0]], "o": [[-0.29, -0.42], [0, 0], [0, 0], [-0.5, 0.16], [0, 0], [0, 0], [-0.01, 0.5], [0, 0], [0, 0], [0.5, 0.17], [0, 0], [0, 0], [0.3, -0.41], [0, 0], [0, 0]], "v": [[11.007, -1.504], [10.837, -2.924], [15.087, -14.204], [3.887, -10.584], [2.427, -10.864], [-6.643, -18.204], [-7.023, -6.144], [-7.703, -4.894], [-17.643, 1.886], [-6.603, 5.666], [-5.593, 6.756], [-2.633, 18.206], [4.547, 8.566], [5.847, 7.936], [17.647, 8.326]], "c": true }, "ix": 2 }, "nm": "Path 7", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0.5725, 0.6549, 0.9961, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 0, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 38.527, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 84.062, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 137.477, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 181.26, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 226.793, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 261.82, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 295.971, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 329.246, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 363.396, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 404.551, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 441.328, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 480.734, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 510.506, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 538.525, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 573.553, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 603.324, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 636.6, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 662.869, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 692.641, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 725.916, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 753.061, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 783.709, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 816.107, "s": [100, -100] }, { "t": 838, "s": [-100, -100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 0, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 236.428, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 431.697, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 612.957, "s": [15] }, { "t": 838, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 0, "s": [0] }, { "t": 838, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 17", "np": 3, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 3600, "st": 0, "bm": 0 }, { "ddd": 0, "ind": 3, "ty": 3, "nm": "Null 3", "parent": 1, "sr": 1, "ks": { "o": { "a": 0, "k": 0, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 0, "s": [0, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 98.949, "s": [120, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 183.887, "s": [0, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 259.193, "s": [240, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 339.754, "s": [40, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 373.029, "s": [160, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 416.811, "s": [0, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 491.242, "s": [160, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 514.883, "s": [80, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 573.553, "s": [240, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 629.594, "s": [160, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 661.994, "s": [280, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 710.154, "s": [0, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 753.938, "s": [200, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 784.586, "s": [280, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "t": 838, "s": [-40, -14, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "ip": 0, "op": 1549, "st": 0, "bm": 0 }] }, { "id": "comp_1", "layers": [{ "ddd": 0, "ind": 1, "ty": 3, "nm": "Null 6", "sr": 1, "ks": { "o": { "a": 0, "k": 0, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 0, "k": [187.5, 368, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "ip": 0, "op": 1500, "st": 0, "bm": 0 }, { "ddd": 0, "ind": 2, "ty": 4, "nm": "Fill 97", "parent": 3, "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0.562, "y": 1 }, "o": { "x": 0.198, "y": 0 }, "t": 0, "s": [-148.874, -341.028, 0], "to": [0, 24.201, 0], "ti": [0, -48.268, 0] }, { "i": { "x": 0.653, "y": 1 }, "o": { "x": 0.31, "y": 0 }, "t": 34, "s": [-178.874, -229.131, 0], "to": [0, 26.371, 0], "ti": [0, -30.606, 0] }, { "i": { "x": 0.676, "y": 1 }, "o": { "x": 0.335, "y": 0 }, "t": 67.422, "s": [-208.874, -143.145, 0], "to": [0, 30.58, 0], "ti": [0, -32.729, 0] }, { "i": { "x": 0.7, "y": 1 }, "o": { "x": 0.356, "y": 0 }, "t": 96.736, "s": [-208.874, -47.662, 0], "to": [0, 47.125, 0], "ti": [0, -46.326, 0] }, { "i": { "x": 0.833, "y": 1 }, "o": { "x": 0.44, "y": 0 }, "t": 131.211, "s": [-208.874, 94.065, 0], "to": [0, 111.388, 0], "ti": [0, -45.734, 0] }, { "i": { "x": 0.544, "y": 0.637 }, "o": { "x": 0.196, "y": 0 }, "t": 185, "s": [-178.874, 351.302, 0], "to": [0, 14.751, 0], "ti": [7.083, -74.622, 0] }, { "i": { "x": 0.636, "y": 1 }, "o": { "x": 0.3, "y": 0.265 }, "t": 215, "s": [-116.508, 489.887, 0], "to": [-1.475, 15.536, 0], "ti": [0, -17.658, 0] }, { "i": { "x": 0.488, "y": 1 }, "o": { "x": 0.167, "y": 0 }, "t": 237.93, "s": [-208.874, 539.719, 0], "to": [0, 40.921, 0], "ti": [0, -50.858, 0] }, { "i": { "x": 0.595, "y": 1 }, "o": { "x": 0.372, "y": 0 }, "t": 276.418, "s": [-208.874, 677.896, 0], "to": [0, 57.581, 0], "ti": [0, -67.539, 0] }, { "i": { "x": 0.68, "y": 1 }, "o": { "x": 0.366, "y": 0 }, "t": 328.902, "s": [-208.874, 866.313, 0], "to": [0, 52.132, 0], "ti": [0, -56.507, 0] }, { "i": { "x": 0.737, "y": 1 }, "o": { "x": 0.292, "y": 0 }, "t": 377.889, "s": [-208.874, 1029.61, 0], "to": [0, 56.974, 0], "ti": [0, -60.036, 0] }, { "i": { "x": 0.614, "y": 0.63 }, "o": { "x": 0.206, "y": 0 }, "t": 428.621, "s": [-208.874, 1205.472, 0], "to": [0, 44.588, 0], "ti": [0, -45.608, 0] }, { "i": { "x": 0.76, "y": 1 }, "o": { "x": 0.388, "y": 0.423 }, "t": 465, "s": [-118.874, 1340.909, 0], "to": [0, 26.971, 0], "ti": [0, -27.169, 0] }, { "i": { "x": 0.833, "y": 1 }, "o": { "x": 0.522, "y": 0 }, "t": 490.729, "s": [-178.874, 1422.148, 0], "to": [0, 54.309, 0], "ti": [0, -54.395, 0] }, { "i": { "x": 0.586, "y": 1 }, "o": { "x": 0.167, "y": 0 }, "t": 533.592, "s": [-208.874, 1585.44, 0], "to": [0, 65.449, 0], "ti": [0, -64.072, 0] }, { "i": { "x": 0.236, "y": 1 }, "o": { "x": 0.167, "y": 0 }, "t": 586.949, "s": [-208.874, 1780.132, 0], "to": [0, 58.702, 0], "ti": [0, -56.228, 0] }, { "i": { "x": 0.833, "y": 1 }, "o": { "x": 0.167, "y": 0 }, "t": 641.184, "s": [-208.874, 1952.841, 0], "to": [0, 69.785, 0], "ti": [0, -63.798, 0] }, { "i": { "x": 0.833, "y": 1 }, "o": { "x": 0.685, "y": 0 }, "t": 689.295, "s": [-208.874, 2153.817, 0], "to": [0, 55.302, 0], "ti": [0, -49.112, 0] }, { "i": { "x": 0.833, "y": 1 }, "o": { "x": 0.167, "y": 0 }, "t": 735.654, "s": [-208.874, 2310.83, 0], "to": [0, 57.546, 0], "ti": [0, -46.707, 0] }, { "i": { "x": 0.511, "y": 1 }, "o": { "x": 0.281, "y": 0 }, "t": 781, "s": [-148.874, 2467.84, 0], "to": [0, 28.636, 0], "ti": [0, -13.385, 0] }, { "i": { "x": 0.833, "y": 1 }, "o": { "x": 0.167, "y": 0 }, "t": 809, "s": [-178.874, 2590.308, 0], "to": [0, 63.954, 0], "ti": [0, 0, 0] }, { "t": 838, "s": [-208.874, 2690.802, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[-4.722, -2.013], [-0.688, 5.385], [3.87, 2.274], [0.581, -5.397]], "o": [[3.92, 1.671], [0.662, -5.187], [-4.388, -2.579], [-0.514, 4.772]], "v": [[-5.961, 4.675], [3.474, -2.806], [-2.929, -16.147], [-13.338, -9.733]], "c": true }, "ix": 2 }, "nm": "Path 1", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0, 0.1686, 0.1686, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 0, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 34, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 66, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 106, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 140, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 178, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 208, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 242, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 280, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 311, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 346, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 383, "s": [100, -100] }, { "i": { "x": [0.833, 0.833], "y": [1, 1] }, "o": { "x": [0.167, 0.167], "y": [0, 0] }, "t": 408, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 453, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 497, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 549, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 610, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 660, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 712, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 752, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 791, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 829, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 868, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 915, "s": [100, -100] }, { "t": 957, "s": [100, 100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 0, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 102, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 383, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 750, "s": [25] }, { "t": 957, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 0, "s": [0] }, { "t": 957, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 91", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 982, "st": 0, "bm": 0 }, { "ddd": 0, "ind": 3, "ty": 3, "nm": "Null 3", "parent": 1, "sr": 1, "ks": { "o": { "a": 0, "k": 0, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 0, "s": [0, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 111.229, "s": [120, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 206.707, "s": [0, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 291.361, "s": [240, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 381.92, "s": [40, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 419.324, "s": [160, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 468.539, "s": [0, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 552.207, "s": [160, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 578.783, "s": [80, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 644.734, "s": [240, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 707.729, "s": [160, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 744.15, "s": [280, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 798.287, "s": [0, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 847.506, "s": [200, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 881.957, "s": [280, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "t": 942, "s": [-40, -14, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "ip": 0, "op": 1549, "st": 0, "bm": 0 }, { "ddd": 0, "ind": 4, "ty": 3, "nm": "Null 3", "parent": 1, "sr": 1, "ks": { "o": { "a": 0, "k": 0, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 0, "s": [0, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 98.949, "s": [120, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 183.887, "s": [0, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 259.193, "s": [240, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 339.754, "s": [40, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 373.029, "s": [160, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 416.811, "s": [0, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 491.242, "s": [160, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 514.883, "s": [80, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 573.553, "s": [240, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 629.594, "s": [160, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 661.994, "s": [280, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 710.154, "s": [0, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 753.938, "s": [200, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 784.586, "s": [280, -14, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "t": 838, "s": [-40, -14, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "ip": 0, "op": 1549, "st": 0, "bm": 0 }] }, { "id": "comp_2", "layers": [{ "ddd": 0, "ind": 1, "ty": 4, "nm": "Fill 96", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0.562, "y": 1 }, "o": { "x": 0.198, "y": 0 }, "t": 0, "s": [202.626, 13.222, 0], "to": [0, 24.201, 0], "ti": [0, -48.268, 0] }, { "i": { "x": 0.653, "y": 1 }, "o": { "x": 0.31, "y": 0 }, "t": 34, "s": [172.626, 125.119, 0], "to": [0, 26.371, 0], "ti": [0, -30.606, 0] }, { "i": { "x": 0.676, "y": 1 }, "o": { "x": 0.335, "y": 0 }, "t": 67.422, "s": [142.626, 211.105, 0], "to": [0, 30.58, 0], "ti": [0, -32.729, 0] }, { "i": { "x": 0.7, "y": 1 }, "o": { "x": 0.356, "y": 0 }, "t": 96.736, "s": [142.626, 306.588, 0], "to": [0, 47.125, 0], "ti": [0, -46.326, 0] }, { "i": { "x": 0.833, "y": 1 }, "o": { "x": 0.44, "y": 0 }, "t": 131.211, "s": [142.626, 448.315, 0], "to": [0, 111.388, 0], "ti": [0, -45.734, 0] }, { "i": { "x": 0.544, "y": 0.637 }, "o": { "x": 0.196, "y": 0 }, "t": 185, "s": [172.626, 705.552, 0], "to": [0, 14.751, 0], "ti": [7.083, -74.622, 0] }, { "i": { "x": 0.636, "y": 1 }, "o": { "x": 0.3, "y": 0.265 }, "t": 215, "s": [234.992, 844.137, 0], "to": [-1.475, 15.536, 0], "ti": [0, -17.658, 0] }, { "i": { "x": 0.488, "y": 1 }, "o": { "x": 0.167, "y": 0 }, "t": 237.93, "s": [142.626, 893.969, 0], "to": [0, 40.921, 0], "ti": [0, -50.858, 0] }, { "i": { "x": 0.595, "y": 1 }, "o": { "x": 0.372, "y": 0 }, "t": 276.418, "s": [142.626, 1032.146, 0], "to": [0, 57.581, 0], "ti": [0, -67.539, 0] }, { "i": { "x": 0.68, "y": 1 }, "o": { "x": 0.366, "y": 0 }, "t": 328.902, "s": [142.626, 1220.563, 0], "to": [0, 52.132, 0], "ti": [0, -56.507, 0] }, { "i": { "x": 0.737, "y": 1 }, "o": { "x": 0.292, "y": 0 }, "t": 377.889, "s": [142.626, 1383.86, 0], "to": [0, 56.974, 0], "ti": [0, -60.036, 0] }, { "i": { "x": 0.614, "y": 0.63 }, "o": { "x": 0.206, "y": 0 }, "t": 428.621, "s": [142.626, 1559.722, 0], "to": [0, 44.588, 0], "ti": [0, -45.608, 0] }, { "i": { "x": 0.76, "y": 1 }, "o": { "x": 0.388, "y": 0.423 }, "t": 465, "s": [232.626, 1695.159, 0], "to": [0, 26.971, 0], "ti": [0, -27.169, 0] }, { "i": { "x": 0.833, "y": 1 }, "o": { "x": 0.522, "y": 0 }, "t": 490.729, "s": [172.626, 1776.398, 0], "to": [0, 54.309, 0], "ti": [0, -54.395, 0] }, { "i": { "x": 0.586, "y": 1 }, "o": { "x": 0.167, "y": 0 }, "t": 533.592, "s": [142.626, 1939.69, 0], "to": [0, 65.449, 0], "ti": [0, -64.072, 0] }, { "i": { "x": 0.236, "y": 1 }, "o": { "x": 0.167, "y": 0 }, "t": 586.949, "s": [142.626, 2134.382, 0], "to": [0, 58.702, 0], "ti": [0, -56.228, 0] }, { "i": { "x": 0.833, "y": 1 }, "o": { "x": 0.167, "y": 0 }, "t": 641.184, "s": [142.626, 2307.091, 0], "to": [0, 69.785, 0], "ti": [0, -63.798, 0] }, { "i": { "x": 0.833, "y": 1 }, "o": { "x": 0.685, "y": 0 }, "t": 689.295, "s": [142.626, 2508.067, 0], "to": [0, 55.302, 0], "ti": [0, -49.112, 0] }, { "i": { "x": 0.833, "y": 1 }, "o": { "x": 0.167, "y": 0 }, "t": 735.654, "s": [142.626, 2665.08, 0], "to": [0, 57.546, 0], "ti": [0, -46.707, 0] }, { "i": { "x": 0.511, "y": 1 }, "o": { "x": 0.281, "y": 0 }, "t": 781, "s": [202.626, 2822.09, 0], "to": [0, 28.636, 0], "ti": [0, -13.385, 0] }, { "i": { "x": 0.833, "y": 1 }, "o": { "x": 0.167, "y": 0 }, "t": 809, "s": [172.626, 2944.558, 0], "to": [0, 63.954, 0], "ti": [0, 0, 0] }, { "t": 838, "s": [142.626, 3045.052, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[0, 0], [0, 0], [0, 0], [0, 0]], "o": [[0, 0], [0, 0], [0, 0], [0, 0]], "v": [[-9.584, 3.802], [9.734, -6.562], [5.318, -19.023], [-14.005, -8.222]], "c": true }, "ix": 2 }, "nm": "Path 1", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0, 0.1686, 0.1686, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 0, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 34, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 66, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 106, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 140, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 178, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 208, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 242, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 280, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 311, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 346, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 383, "s": [100, -100] }, { "i": { "x": [0.833, 0.833], "y": [1, 1] }, "o": { "x": [0.167, 0.167], "y": [0, 0] }, "t": 408, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 453, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 497, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 549, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 610, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 660, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 712, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 752, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 791, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 829, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 868, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 915, "s": [100, -100] }, { "t": 957, "s": [100, 100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 0, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 102, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 383, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 750, "s": [25] }, { "t": 957, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 0, "s": [0] }, { "t": 957, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 91", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 982, "st": 0, "bm": 0 }] }, { "id": "comp_3", "layers": [{ "ddd": 0, "ind": 1, "ty": 4, "nm": "Fill 95", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0.562, "y": 1 }, "o": { "x": 0.198, "y": 0 }, "t": 0, "s": [202.626, 13.222, 0], "to": [0, 24.201, 0], "ti": [0, -48.268, 0] }, { "i": { "x": 0.653, "y": 1 }, "o": { "x": 0.31, "y": 0 }, "t": 34, "s": [172.626, 125.119, 0], "to": [0, 26.371, 0], "ti": [0, -30.606, 0] }, { "i": { "x": 0.676, "y": 1 }, "o": { "x": 0.335, "y": 0 }, "t": 67.422, "s": [142.626, 211.105, 0], "to": [0, 30.58, 0], "ti": [0, -32.729, 0] }, { "i": { "x": 0.7, "y": 1 }, "o": { "x": 0.356, "y": 0 }, "t": 96.736, "s": [142.626, 306.588, 0], "to": [0, 47.125, 0], "ti": [0, -46.326, 0] }, { "i": { "x": 0.833, "y": 1 }, "o": { "x": 0.44, "y": 0 }, "t": 131.211, "s": [142.626, 448.315, 0], "to": [0, 111.388, 0], "ti": [0, -45.734, 0] }, { "i": { "x": 0.544, "y": 0.637 }, "o": { "x": 0.196, "y": 0 }, "t": 185, "s": [172.626, 705.552, 0], "to": [0, 14.751, 0], "ti": [7.083, -74.622, 0] }, { "i": { "x": 0.636, "y": 1 }, "o": { "x": 0.3, "y": 0.265 }, "t": 215, "s": [234.992, 844.137, 0], "to": [-1.475, 15.536, 0], "ti": [0, -17.658, 0] }, { "i": { "x": 0.488, "y": 1 }, "o": { "x": 0.167, "y": 0 }, "t": 237.93, "s": [142.626, 893.969, 0], "to": [0, 40.921, 0], "ti": [0, -50.858, 0] }, { "i": { "x": 0.595, "y": 1 }, "o": { "x": 0.372, "y": 0 }, "t": 276.418, "s": [142.626, 1032.146, 0], "to": [0, 57.581, 0], "ti": [0, -67.539, 0] }, { "i": { "x": 0.68, "y": 1 }, "o": { "x": 0.366, "y": 0 }, "t": 328.902, "s": [142.626, 1220.563, 0], "to": [0, 52.132, 0], "ti": [0, -56.507, 0] }, { "i": { "x": 0.737, "y": 1 }, "o": { "x": 0.292, "y": 0 }, "t": 377.889, "s": [142.626, 1383.86, 0], "to": [0, 56.974, 0], "ti": [0, -60.036, 0] }, { "i": { "x": 0.614, "y": 0.63 }, "o": { "x": 0.206, "y": 0 }, "t": 428.621, "s": [142.626, 1559.722, 0], "to": [0, 44.588, 0], "ti": [0, -45.608, 0] }, { "i": { "x": 0.76, "y": 1 }, "o": { "x": 0.388, "y": 0.423 }, "t": 465, "s": [232.626, 1695.159, 0], "to": [0, 26.971, 0], "ti": [0, -27.169, 0] }, { "i": { "x": 0.833, "y": 1 }, "o": { "x": 0.522, "y": 0 }, "t": 490.729, "s": [172.626, 1776.398, 0], "to": [0, 54.309, 0], "ti": [0, -54.395, 0] }, { "i": { "x": 0.586, "y": 1 }, "o": { "x": 0.167, "y": 0 }, "t": 533.592, "s": [142.626, 1939.69, 0], "to": [0, 65.449, 0], "ti": [0, -64.072, 0] }, { "i": { "x": 0.236, "y": 1 }, "o": { "x": 0.167, "y": 0 }, "t": 586.949, "s": [142.626, 2134.382, 0], "to": [0, 58.702, 0], "ti": [0, -56.228, 0] }, { "i": { "x": 0.833, "y": 1 }, "o": { "x": 0.167, "y": 0 }, "t": 641.184, "s": [142.626, 2307.091, 0], "to": [0, 69.785, 0], "ti": [0, -63.798, 0] }, { "i": { "x": 0.833, "y": 1 }, "o": { "x": 0.685, "y": 0 }, "t": 689.295, "s": [142.626, 2508.067, 0], "to": [0, 55.302, 0], "ti": [0, -49.112, 0] }, { "i": { "x": 0.833, "y": 1 }, "o": { "x": 0.167, "y": 0 }, "t": 735.654, "s": [142.626, 2665.08, 0], "to": [0, 57.546, 0], "ti": [0, -46.707, 0] }, { "i": { "x": 0.511, "y": 1 }, "o": { "x": 0.281, "y": 0 }, "t": 781, "s": [202.626, 2822.09, 0], "to": [0, 28.636, 0], "ti": [0, -13.385, 0] }, { "i": { "x": 0.833, "y": 1 }, "o": { "x": 0.167, "y": 0 }, "t": 809, "s": [172.626, 2944.558, 0], "to": [0, 63.954, 0], "ti": [0, 0, 0] }, { "t": 838, "s": [142.626, 3045.052, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[0, 0], [0, 0], [0, 0], [0, 0]], "o": [[0, 0], [0, 0], [0, 0], [0, 0]], "v": [[-3.155, 7.985], [11.583, -1.952], [5.318, -19.023], [-10.536, -10.298]], "c": true }, "ix": 2 }, "nm": "Path 1", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0, 0.7765, 1, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 0, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 34, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 66, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 106, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 140, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 178, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 208, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 242, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 280, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 311, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 346, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 383, "s": [100, -100] }, { "i": { "x": [0.833, 0.833], "y": [1, 1] }, "o": { "x": [0.167, 0.167], "y": [0, 0] }, "t": 408, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 453, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 497, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 549, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 610, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 660, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 712, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 752, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 791, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 829, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 868, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 915, "s": [100, -100] }, { "t": 957, "s": [100, 100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 0, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 102, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 383, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 750, "s": [25] }, { "t": 957, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 0, "s": [0] }, { "t": 957, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 91", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 982, "st": 0, "bm": 0 }, { "ddd": 0, "ind": 2, "ty": 3, "nm": "Null 3", "sr": 1, "ks": { "o": { "a": 0, "k": 0, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 0, "s": [187.5, 354, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 111.229, "s": [307.5, 354, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 206.707, "s": [187.5, 354, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 291.361, "s": [427.5, 354, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 381.92, "s": [227.5, 354, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 419.324, "s": [347.5, 354, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 468.539, "s": [187.5, 354, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 552.207, "s": [347.5, 354, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 578.783, "s": [267.5, 354, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 644.734, "s": [427.5, 354, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 707.729, "s": [347.5, 354, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 744.15, "s": [467.5, 354, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 798.287, "s": [187.5, 354, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 847.506, "s": [387.5, 354, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "i": { "x": 0.667, "y": 1 }, "o": { "x": 0.333, "y": 0 }, "t": 881.957, "s": [467.5, 354, 0], "to": [0, 0, 0], "ti": [0, 0, 0] }, { "t": 942, "s": [147.5, 354, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "ip": 0, "op": 1549, "st": 0, "bm": 0 }] }], "layers": [{ "ddd": 0, "ind": 2, "ty": 4, "nm": "Star 4", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0, "y": 1 }, "o": { "x": 0.167, "y": 0.167 }, "t": -2, "s": [468.954, 392.843, 0], "to": [24.333, -78.833, 0], "ti": [-100.333, -67.167, 0] }, { "t": 55, "s": [782.954, 309.843, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[0, 0], [-0.18, 0.47], [0, 0], [0, 0], [0.41, 0.34], [0, 0], [0, 0], [0.41, -0.29], [0, 0], [0, 0], [-0.13, -0.51], [0, 0], [0, 0], [-0.52, -0.01], [0, 0]], "o": [[-0.29, -0.42], [0, 0], [0, 0], [-0.5, 0.16], [0, 0], [0, 0], [-0.01, 0.5], [0, 0], [0, 0], [0.5, 0.17], [0, 0], [0, 0], [0.3, -0.41], [0, 0], [0, 0]], "v": [[11.007, -1.504], [10.837, -2.924], [15.087, -14.204], [3.887, -10.584], [2.427, -10.864], [-6.643, -18.204], [-7.023, -6.144], [-7.703, -4.894], [-17.643, 1.886], [-6.603, 5.666], [-5.593, 6.756], [-2.633, 18.206], [4.547, 8.566], [5.847, 7.936], [17.647, 8.326]], "c": true }, "ix": 2 }, "nm": "Path 7", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0.5725, 0.6549, 0.9961, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -99, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -55, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -3, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 58, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 108, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 160, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 200, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 239, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 277, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 316, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 363, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 405, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 450, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 484, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 516, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 556, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 590, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 628, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 658, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 692, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 730, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 761, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 796, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 833, "s": [100, -100] }, { "t": 858, "s": [-100, -100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -99, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 171, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 394, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 601, "s": [15] }, { "t": 858, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -99, "s": [0] }, { "t": 858, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 17", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 8, "st": -6, "bm": 0 }, { "ddd": 0, "ind": 3, "ty": 0, "nm": "Star", "refId": "comp_0", "sr": 1, "ks": { "o": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 110, "s": [100] }, { "t": 140, "s": [0] }], "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0.833, "y": 0.833 }, "o": { "x": 0.167, "y": 0.167 }, "t": 8, "s": [538, 662, 0], "to": [35, 0, 0], "ti": [-35, 0, 0] }, { "t": 27, "s": [748, 662, 0] }], "ix": 2 }, "a": { "a": 0, "k": [187.5, 1500, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "w": 375, "h": 3000, "ip": 8, "op": 141, "st": -284, "bm": 0 }, { "ddd": 0, "ind": 4, "ty": 4, "nm": "Star 3", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0, "y": 1 }, "o": { "x": 0.167, "y": 0.167 }, "t": -2, "s": [466.954, 395.843, 0], "to": [-15.333, -186.5, 0], "ti": [2.333, -186.5, 0] }, { "t": 55, "s": [125.954, 342.843, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[0, 0], [-0.18, 0.47], [0, 0], [0, 0], [0.41, 0.34], [0, 0], [0, 0], [0.41, -0.29], [0, 0], [0, 0], [-0.13, -0.51], [0, 0], [0, 0], [-0.52, -0.01], [0, 0]], "o": [[-0.29, -0.42], [0, 0], [0, 0], [-0.5, 0.16], [0, 0], [0, 0], [-0.01, 0.5], [0, 0], [0, 0], [0.5, 0.17], [0, 0], [0, 0], [0.3, -0.41], [0, 0], [0, 0]], "v": [[11.007, -1.504], [10.837, -2.924], [15.087, -14.204], [3.887, -10.584], [2.427, -10.864], [-6.643, -18.204], [-7.023, -6.144], [-7.703, -4.894], [-17.643, 1.886], [-6.603, 5.666], [-5.593, 6.756], [-2.633, 18.206], [4.547, 8.566], [5.847, 7.936], [17.647, 8.326]], "c": true }, "ix": 2 }, "nm": "Path 7", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0.5725, 0.6549, 0.9961, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -346, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -302, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -250, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": -189, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": -139, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -87, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -47, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -8, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 30, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 69, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 116, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 158, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 203, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 237, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 269, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 309, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 343, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 381, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 411, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 445, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 483, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 514, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 549, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 586, "s": [100, -100] }, { "t": 611, "s": [-100, -100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -346, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -76, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 147, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 354, "s": [15] }, { "t": 611, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -346, "s": [0] }, { "t": 611, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 17", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 14, "st": -6, "bm": 0 }, { "ddd": 0, "ind": 5, "ty": 0, "nm": "Star", "refId": "comp_0", "sr": 1, "ks": { "o": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 110, "s": [100] }, { "t": 140, "s": [0] }], "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 0, "k": [204.818, 543, 0], "ix": 2 }, "a": { "a": 0, "k": [187.5, 1500, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "w": 375, "h": 3000, "ip": 14, "op": 141, "st": -303, "bm": 0 }, { "ddd": 0, "ind": 6, "ty": 4, "nm": "Star 2", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0, "y": 1 }, "o": { "x": 0.167, "y": 0.167 }, "t": -2, "s": [464.954, 392.843, 0], "to": [8.5, -240.5, 0], "ti": [-5.5, -140.5, 0] }, { "t": 55, "s": [551.954, 233.843, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[0, 0], [-0.18, 0.47], [0, 0], [0, 0], [0.41, 0.34], [0, 0], [0, 0], [0.41, -0.29], [0, 0], [0, 0], [-0.13, -0.51], [0, 0], [0, 0], [-0.52, -0.01], [0, 0]], "o": [[-0.29, -0.42], [0, 0], [0, 0], [-0.5, 0.16], [0, 0], [0, 0], [-0.01, 0.5], [0, 0], [0, 0], [0.5, 0.17], [0, 0], [0, 0], [0.3, -0.41], [0, 0], [0, 0]], "v": [[11.007, -1.504], [10.837, -2.924], [15.087, -14.204], [3.887, -10.584], [2.427, -10.864], [-6.643, -18.204], [-7.023, -6.144], [-7.703, -4.894], [-17.643, 1.886], [-6.603, 5.666], [-5.593, 6.756], [-2.633, 18.206], [4.547, 8.566], [5.847, 7.936], [17.647, 8.326]], "c": true }, "ix": 2 }, "nm": "Path 7", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0.5725, 0.6549, 0.9961, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -421, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -377, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -325, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": -264, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": -214, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -162, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -122, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -83, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -45, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": -6, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 41, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 83, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 128, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 162, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 194, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 234, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 268, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 306, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 336, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 370, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 408, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 439, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 474, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 511, "s": [100, -100] }, { "t": 536, "s": [-100, -100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -421, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -151, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 72, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 279, "s": [15] }, { "t": 536, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -421, "s": [0] }, { "t": 536, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 17", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 36, "st": -6, "bm": 0 }, { "ddd": 0, "ind": 7, "ty": 0, "nm": "Star", "refId": "comp_0", "sr": 1, "ks": { "o": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 110, "s": [100] }, { "t": 140, "s": [0] }], "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0.833, "y": 0.833 }, "o": { "x": 0.167, "y": 0.167 }, "t": 36, "s": [518.5, -301, 0], "to": [-10, 0, 0], "ti": [10, 0, 0] }, { "t": 61, "s": [458.5, -301, 0] }], "ix": 2 }, "a": { "a": 0, "k": [187.5, 1500, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "w": 375, "h": 3000, "ip": 36, "op": 141, "st": -499, "bm": 0 }, { "ddd": 0, "ind": 8, "ty": 4, "nm": "Star", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0, "y": 1 }, "o": { "x": 0.167, "y": 0.167 }, "t": -2, "s": [466.954, 395.843, 0], "to": [-12.833, -251.833, 0], "ti": [1.833, -151.167, 0] }, { "t": 55, "s": [251.954, 192.843, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[0, 0], [-0.18, 0.47], [0, 0], [0, 0], [0.41, 0.34], [0, 0], [0, 0], [0.41, -0.29], [0, 0], [0, 0], [-0.13, -0.51], [0, 0], [0, 0], [-0.52, -0.01], [0, 0]], "o": [[-0.29, -0.42], [0, 0], [0, 0], [-0.5, 0.16], [0, 0], [0, 0], [-0.01, 0.5], [0, 0], [0, 0], [0.5, 0.17], [0, 0], [0, 0], [0.3, -0.41], [0, 0], [0, 0]], "v": [[11.007, -1.504], [10.837, -2.924], [15.087, -14.204], [3.887, -10.584], [2.427, -10.864], [-6.643, -18.204], [-7.023, -6.144], [-7.703, -4.894], [-17.643, 1.886], [-6.603, 5.666], [-5.593, 6.756], [-2.633, 18.206], [4.547, 8.566], [5.847, 7.936], [17.647, 8.326]], "c": true }, "ix": 2 }, "nm": "Path 7", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0.5725, 0.6549, 0.9961, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -142, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -98, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -46, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 15, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 65, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 117, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 157, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 196, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 234, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 273, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 320, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 362, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 407, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 441, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 473, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 513, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 547, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 585, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 615, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 649, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 687, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 718, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 753, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 790, "s": [100, -100] }, { "t": 815, "s": [-100, -100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -142, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 128, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 351, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 558, "s": [15] }, { "t": 815, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -142, "s": [0] }, { "t": 815, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 17", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 29, "st": -6, "bm": 0 }, { "ddd": 0, "ind": 9, "ty": 0, "nm": "Star", "refId": "comp_0", "sr": 1, "ks": { "o": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 110, "s": [100] }, { "t": 140, "s": [0] }], "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 0, "k": [170, 1319, 0], "ix": 2 }, "a": { "a": 0, "k": [187.5, 1500, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "w": 375, "h": 3000, "ip": 29, "op": 141, "st": -96, "bm": 0 }, { "ddd": 0, "ind": 10, "ty": 4, "nm": "Circle 3", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0, "y": 1 }, "o": { "x": 0.167, "y": 0.167 }, "t": -2, "s": [461.681, 401.958, 0], "to": [12.333, -218.667, 0], "ti": [-2.333, -103.333, 0] }, { "t": 55, "s": [680.681, 240.958, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[-4.722, -2.013], [-0.688, 5.385], [3.87, 2.274], [0.581, -5.397]], "o": [[3.92, 1.671], [0.662, -5.187], [-4.388, -2.579], [-0.514, 4.772]], "v": [[-5.961, 4.675], [3.474, -2.806], [-2.929, -16.147], [-13.338, -9.733]], "c": true }, "ix": 2 }, "nm": "Path 1", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0, 0.1686, 0.1686, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -600, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -566, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -534, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -494, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -460, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -422, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -392, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -358, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -320, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -289, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -254, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -217, "s": [100, -100] }, { "i": { "x": [0.833, 0.833], "y": [1, 1] }, "o": { "x": [0.167, 0.167], "y": [0, 0] }, "t": -192, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -147, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -103, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -51, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 10, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 60, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 112, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 152, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 191, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 229, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 268, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 315, "s": [100, -100] }, { "t": 357, "s": [100, 100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -600, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -498, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -217, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 150, "s": [25] }, { "t": 357, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -600, "s": [0] }, { "t": 357, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 91", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 28, "st": -6, "bm": 0 }, { "ddd": 0, "ind": 11, "ty": 0, "nm": "Dot", "refId": "comp_1", "sr": 1, "ks": { "o": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 110, "s": [100] }, { "t": 140, "s": [0] }], "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 0, "k": [796.5, 1218.75, 0], "ix": 2 }, "a": { "a": 0, "k": [187.5, 1500, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "w": 375, "h": 3000, "ip": 28, "op": 141, "st": -123, "bm": 0 }, { "ddd": 0, "ind": 12, "ty": 4, "nm": "Circle 2", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0, "y": 1 }, "o": { "x": 0.167, "y": 0.167 }, "t": -2, "s": [465.681, 404.958, 0], "to": [-3.667, -183.333, 0], "ti": [4.667, -176.667, 0] }, { "t": 55, "s": [230.681, 260.958, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[-4.722, -2.013], [-0.688, 5.385], [3.87, 2.274], [0.581, -5.397]], "o": [[3.92, 1.671], [0.662, -5.187], [-4.388, -2.579], [-0.514, 4.772]], "v": [[-5.961, 4.675], [3.474, -2.806], [-2.929, -16.147], [-13.338, -9.733]], "c": true }, "ix": 2 }, "nm": "Path 1", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0, 0.1686, 0.1686, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -353, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -319, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -287, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -247, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -213, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -175, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -145, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -111, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -73, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -42, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -7, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 30, "s": [100, -100] }, { "i": { "x": [0.833, 0.833], "y": [1, 1] }, "o": { "x": [0.167, 0.167], "y": [0, 0] }, "t": 55, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 100, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 144, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 196, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 257, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 307, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 359, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 399, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 438, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 476, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 515, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 562, "s": [100, -100] }, { "t": 604, "s": [100, 100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -353, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -251, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 30, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 397, "s": [25] }, { "t": 604, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -353, "s": [0] }, { "t": 604, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 91", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 31, "st": -6, "bm": 0 }, { "ddd": 0, "ind": 13, "ty": 0, "nm": "Dot", "refId": "comp_1", "sr": 1, "ks": { "o": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 110, "s": [100] }, { "t": 140, "s": [0] }], "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 0, "k": [384, 844, 0], "ix": 2 }, "a": { "a": 0, "k": [187.5, 1500, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "w": 375, "h": 3000, "ip": 30, "op": 141, "st": -203, "bm": 0 }, { "ddd": 0, "ind": 14, "ty": 4, "nm": "Circle", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0, "y": 1 }, "o": { "x": 0.167, "y": 0.167 }, "t": -2, "s": [466.681, 399.958, 0], "to": [-12.833, -34.833, 0], "ti": [20.667, -158, 0] }, { "t": 55, "s": [389.681, 190.958, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[-4.722, -2.013], [-0.688, 5.385], [3.87, 2.274], [0.581, -5.397]], "o": [[3.92, 1.671], [0.662, -5.187], [-4.388, -2.579], [-0.514, 4.772]], "v": [[-5.961, 4.675], [3.474, -2.806], [-2.929, -16.147], [-13.338, -9.733]], "c": true }, "ix": 2 }, "nm": "Path 1", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0, 0.1686, 0.1686, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -368, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -334, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -302, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -262, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -228, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -190, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -160, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -126, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -88, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -57, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -22, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 15, "s": [100, -100] }, { "i": { "x": [0.833, 0.833], "y": [1, 1] }, "o": { "x": [0.167, 0.167], "y": [0, 0] }, "t": 40, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 85, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 129, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 181, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 242, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 292, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 344, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 384, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 423, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 461, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 500, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 547, "s": [100, -100] }, { "t": 589, "s": [100, 100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -368, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -266, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 15, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 382, "s": [25] }, { "t": 589, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -368, "s": [0] }, { "t": 589, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 91", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 25, "st": -6, "bm": 0 }, { "ddd": 0, "ind": 15, "ty": 0, "nm": "Dot", "refId": "comp_1", "sr": 1, "ks": { "o": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 110, "s": [100] }, { "t": 140, "s": [0] }], "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 0, "k": [529.5, 1448, 0], "ix": 2 }, "a": { "a": 0, "k": [187.5, 1500, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "w": 375, "h": 3000, "ip": 25, "op": 141, "st": -38, "bm": 0 }, { "ddd": 0, "ind": 16, "ty": 4, "nm": "Rectangle 4", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0, "y": 1 }, "o": { "x": 0.167, "y": 0.167 }, "t": -2, "s": [457.681, 392.958, 0], "to": [4.5, -184.833, 0], "ti": [-1.5, -100.167, 0] }, { "t": 55, "s": [616.681, 165.958, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[0, 0], [0, 0], [0, 0], [0, 0]], "o": [[0, 0], [0, 0], [0, 0], [0, 0]], "v": [[-9.584, 3.802], [9.734, -6.562], [5.318, -19.023], [-14.005, -8.222]], "c": true }, "ix": 2 }, "nm": "Path 1", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0, 0.1686, 0.1686, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -199, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -165, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -133, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -93, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -59, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -21, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 9, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 43, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 81, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 112, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 147, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 184, "s": [100, -100] }, { "i": { "x": [0.833, 0.833], "y": [1, 1] }, "o": { "x": [0.167, 0.167], "y": [0, 0] }, "t": 209, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 254, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 298, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 350, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 411, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 461, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 513, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 553, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 592, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 630, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 669, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 716, "s": [100, -100] }, { "t": 758, "s": [100, 100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -199, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -97, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 184, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 551, "s": [25] }, { "t": 758, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -199, "s": [0] }, { "t": 758, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 91", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 42, "st": -6, "bm": 0 }, { "ddd": 0, "ind": 17, "ty": 0, "nm": "Rectangle", "refId": "comp_2", "sr": 1, "ks": { "o": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 110, "s": [100] }, { "t": 140, "s": [0] }], "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 0, "k": [625.5, 971.75, 0], "ix": 2 }, "a": { "a": 0, "k": [187.5, 1500, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "w": 375, "h": 3000, "ip": 42, "op": 141, "st": -140, "bm": 0 }, { "ddd": 0, "ind": 18, "ty": 4, "nm": "Rectangle 3", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0, "y": 1 }, "o": { "x": 0.167, "y": 0.167 }, "t": -2, "s": [461.681, 401.958, 0], "to": [-3, -192.5, 0], "ti": [8, -141.5, 0] }, { "t": 55, "s": [191.681, 218.958, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[0, 0], [0, 0], [0, 0], [0, 0]], "o": [[0, 0], [0, 0], [0, 0], [0, 0]], "v": [[-9.584, 3.802], [9.734, -6.562], [5.318, -19.023], [-14.005, -8.222]], "c": true }, "ix": 2 }, "nm": "Path 1", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0, 0.1686, 0.1686, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -167, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -133, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -101, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -61, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -27, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 11, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 41, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 75, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 113, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 144, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 179, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 216, "s": [100, -100] }, { "i": { "x": [0.833, 0.833], "y": [1, 1] }, "o": { "x": [0.167, 0.167], "y": [0, 0] }, "t": 241, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 286, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 330, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 382, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 443, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 493, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 545, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 585, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 624, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 662, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 701, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 748, "s": [100, -100] }, { "t": 790, "s": [100, 100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -167, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -65, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 216, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 583, "s": [25] }, { "t": 790, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -167, "s": [0] }, { "t": 790, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 91", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 33, "st": -6, "bm": 0 }, { "ddd": 0, "ind": 19, "ty": 0, "nm": "Rectangle", "refId": "comp_2", "sr": 1, "ks": { "o": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 110, "s": [100] }, { "t": 140, "s": [0] }], "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 0, "k": [241.5, 1235.25, 0], "ix": 2 }, "a": { "a": 0, "k": [187.5, 1500, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "w": 375, "h": 3000, "ip": 33, "op": 141, "st": -107, "bm": 0 }, { "ddd": 0, "ind": 20, "ty": 4, "nm": "Rectangle 2", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0, "y": 1 }, "o": { "x": 0.167, "y": 0.167 }, "t": -2, "s": [462.681, 406.958, 0], "to": [5.833, -282.167, 0], "ti": [-3.833, -109.833, 0] }, { "t": 55, "s": [491.681, 165.958, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[0, 0], [0, 0], [0, 0], [0, 0]], "o": [[0, 0], [0, 0], [0, 0], [0, 0]], "v": [[-9.584, 3.802], [9.734, -6.562], [5.318, -19.023], [-14.005, -8.222]], "c": true }, "ix": 2 }, "nm": "Path 1", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0, 0.1686, 0.1686, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -6, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 28, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 60, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 100, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 134, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 172, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 202, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 236, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 274, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 305, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 340, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 377, "s": [100, -100] }, { "i": { "x": [0.833, 0.833], "y": [1, 1] }, "o": { "x": [0.167, 0.167], "y": [0, 0] }, "t": 402, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 447, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 491, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 543, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 604, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 654, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 706, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 746, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 785, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 823, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 862, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 909, "s": [100, -100] }, { "t": 951, "s": [100, 100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -6, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 96, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 377, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 744, "s": [25] }, { "t": 951, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -6, "s": [0] }, { "t": 951, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 91", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 26, "st": -6, "bm": 0 }, { "ddd": 0, "ind": 21, "ty": 0, "nm": "Rectangle", "refId": "comp_2", "sr": 1, "ks": { "o": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 110, "s": [100] }, { "t": 140, "s": [0] }], "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 0, "k": [537, 1208.25, 0], "ix": 2 }, "a": { "a": 0, "k": [187.5, 1500, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "w": 375, "h": 3000, "ip": 26, "op": 141, "st": -96, "bm": 0 }, { "ddd": 0, "ind": 22, "ty": 4, "nm": "Rectangle", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0, "y": 1 }, "o": { "x": 0.167, "y": 0.167 }, "t": -2, "s": [462.681, 407.958, 0], "to": [7.333, -130.667, 0], "ti": [-0.333, -144.333, 0] }, { "t": 55, "s": [722.681, 211.958, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[0, 0], [0, 0], [0, 0], [0, 0]], "o": [[0, 0], [0, 0], [0, 0], [0, 0]], "v": [[-9.584, 3.802], [9.734, -6.562], [5.318, -19.023], [-14.005, -8.222]], "c": true }, "ix": 2 }, "nm": "Path 1", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0, 0.1686, 0.1686, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -60, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -26, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 6, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 46, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 80, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 118, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 148, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 182, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 220, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 251, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 286, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 323, "s": [100, -100] }, { "i": { "x": [0.833, 0.833], "y": [1, 1] }, "o": { "x": [0.167, 0.167], "y": [0, 0] }, "t": 348, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 393, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 437, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 489, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 550, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 600, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 652, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 692, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 731, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 769, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 808, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 855, "s": [100, -100] }, { "t": 897, "s": [100, 100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -60, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 42, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 323, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 690, "s": [25] }, { "t": 897, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -60, "s": [0] }, { "t": 897, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 91", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 26, "st": -6, "bm": 0 }, { "ddd": 0, "ind": 23, "ty": 0, "nm": "Rectangle", "refId": "comp_2", "sr": 1, "ks": { "o": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 110, "s": [100] }, { "t": 140, "s": [0] }], "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 0, "k": [754, 1398.75, 0], "ix": 2 }, "a": { "a": 0, "k": [187.5, 1500, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "w": 375, "h": 3000, "ip": 26, "op": 141, "st": -59, "bm": 0 }, { "ddd": 0, "ind": 24, "ty": 4, "nm": "Square 4", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0, "y": 1 }, "o": { "x": 0.167, "y": 0.167 }, "t": -2, "s": [464.681, 409.958, 0], "to": [-3.167, -234.5, 0], "ti": [3.167, -135.5, 0] }, { "t": 55, "s": [331.681, 274.958, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[0, 0], [0, 0], [0, 0], [0, 0]], "o": [[0, 0], [0, 0], [0, 0], [0, 0]], "v": [[-3.155, 7.985], [11.583, -1.952], [5.318, -19.023], [-10.536, -10.298]], "c": true }, "ix": 2 }, "nm": "Path 1", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0, 0.7765, 1, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -24, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 10, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 42, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 82, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 116, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 154, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 184, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 218, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 256, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 287, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 322, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 359, "s": [100, -100] }, { "i": { "x": [0.833, 0.833], "y": [1, 1] }, "o": { "x": [0.167, 0.167], "y": [0, 0] }, "t": 384, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 429, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 473, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 525, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 586, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 636, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 688, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 728, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 767, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 805, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 844, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 891, "s": [100, -100] }, { "t": 933, "s": [100, 100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -24, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 78, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 359, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 726, "s": [25] }, { "t": 933, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -24, "s": [0] }, { "t": 933, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 91", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 27, "st": -6, "bm": 0 }, { "ddd": 0, "ind": 25, "ty": 0, "nm": "Square", "refId": "comp_3", "sr": 1, "ks": { "o": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 110, "s": [100] }, { "t": 140, "s": [0] }], "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 0, "k": [310.317, 985.151, 0], "ix": 2 }, "a": { "a": 0, "k": [187.5, 1500, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "w": 375, "h": 3000, "ip": 27, "op": 141, "st": -172, "bm": 0 }, { "ddd": 0, "ind": 26, "ty": 4, "nm": "Square 3", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0, "y": 1 }, "o": { "x": 0.167, "y": 0.167 }, "t": -2, "s": [466.681, 408.958, 0], "to": [5.333, -269, 0], "ti": [-6.333, -197, 0] }, { "t": 55, "s": [642.681, 294.958, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[0, 0], [0, 0], [0, 0], [0, 0]], "o": [[0, 0], [0, 0], [0, 0], [0, 0]], "v": [[-3.155, 7.985], [11.583, -1.952], [5.318, -19.023], [-10.536, -10.298]], "c": true }, "ix": 2 }, "nm": "Path 1", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0, 0.7765, 1, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -475, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -441, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -409, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -369, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -335, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -297, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -267, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -233, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -195, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -164, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -129, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -92, "s": [100, -100] }, { "i": { "x": [0.833, 0.833], "y": [1, 1] }, "o": { "x": [0.167, 0.167], "y": [0, 0] }, "t": -67, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -22, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 22, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 74, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 135, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 185, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 237, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 277, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 316, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 354, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 393, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 440, "s": [100, -100] }, { "t": 482, "s": [100, 100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -475, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -373, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -92, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 275, "s": [25] }, { "t": 482, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -475, "s": [0] }, { "t": 482, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 91", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 18, "st": -6, "bm": 0 }, { "ddd": 0, "ind": 27, "ty": 0, "nm": "Square", "refId": "comp_3", "sr": 1, "ks": { "o": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 110, "s": [100] }, { "t": 140, "s": [0] }], "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 0, "k": [656.317, 1122.151, 0], "ix": 2 }, "a": { "a": 0, "k": [187.5, 1500, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "w": 375, "h": 3000, "ip": 18, "op": 141, "st": -147, "bm": 0 }, { "ddd": 0, "ind": 28, "ty": 4, "nm": "Square 2", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0, "y": 1 }, "o": { "x": 0.167, "y": 0.167 }, "t": -2, "s": [465.681, 408.958, 0], "to": [-2, -270.833, 0], "ti": [5, -82.167, 0] }, { "t": 55, "s": [321.681, 181.958, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[0, 0], [0, 0], [0, 0], [0, 0]], "o": [[0, 0], [0, 0], [0, 0], [0, 0]], "v": [[-3.155, 7.985], [11.583, -1.952], [5.318, -19.023], [-10.536, -10.298]], "c": true }, "ix": 2 }, "nm": "Path 1", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0, 0.7765, 1, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -138, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -104, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -72, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -32, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 2, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 40, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 70, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 104, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 142, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 173, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 208, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 245, "s": [100, -100] }, { "i": { "x": [0.833, 0.833], "y": [1, 1] }, "o": { "x": [0.167, 0.167], "y": [0, 0] }, "t": 270, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 315, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 359, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 411, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 472, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 522, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 574, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 614, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 653, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 691, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 730, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 777, "s": [100, -100] }, { "t": 819, "s": [100, 100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -138, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -36, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 245, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 612, "s": [25] }, { "t": 819, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -138, "s": [0] }, { "t": 819, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 91", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 32, "st": -6, "bm": 0 }, { "ddd": 0, "ind": 29, "ty": 0, "nm": "Square", "refId": "comp_3", "sr": 1, "ks": { "o": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 110, "s": [100] }, { "t": 140, "s": [0] }], "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 0, "k": [371.317, 1320.151, 0], "ix": 2 }, "a": { "a": 0, "k": [187.5, 1500, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "w": 375, "h": 3000, "ip": 32, "op": 141, "st": -75, "bm": 0 }, { "ddd": 0, "ind": 30, "ty": 4, "nm": "Square", "sr": 1, "ks": { "o": { "a": 0, "k": 100, "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0, "y": 1 }, "o": { "x": 0.167, "y": 0.167 }, "t": -2, "s": [464.681, 410.958, 0], "to": [9.333, -292.667, 0], "ti": [-18.333, -191.333, 0] }, { "t": 55, "s": [706.681, 298.958, 0] }], "ix": 2 }, "a": { "a": 0, "k": [0, 0, 0], "ix": 1 }, "s": { "a": 0, "k": [65, 65, 100], "ix": 6 } }, "ao": 0, "shapes": [{ "ty": "gr", "it": [{ "ind": 0, "ty": "sh", "ix": 1, "ks": { "a": 0, "k": { "i": [[0, 0], [0, 0], [0, 0], [0, 0]], "o": [[0, 0], [0, 0], [0, 0], [0, 0]], "v": [[-3.155, 7.985], [11.583, -1.952], [5.318, -19.023], [-10.536, -10.298]], "c": true }, "ix": 2 }, "nm": "Path 1", "mn": "ADBE Vector Shape - Group", "hd": false }, { "ty": "fl", "c": { "a": 0, "k": [0, 0.7765, 1, 1], "ix": 4 }, "o": { "a": 0, "k": 100, "ix": 5 }, "r": 1, "bm": 0, "nm": "Fill 1", "mn": "ADBE Vector Graphic - Fill", "hd": false }, { "ty": "tr", "p": { "a": 0, "k": [0, 0], "ix": 2 }, "a": { "a": 0, "k": [0, 0], "ix": 1 }, "s": { "a": 1, "k": [{ "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -332, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -298, "s": [-100, 0] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -266, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -226, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -192, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -154, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -124, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -90, "s": [100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": -52, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": -21, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 14, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 51, "s": [100, -100] }, { "i": { "x": [0.833, 0.833], "y": [1, 1] }, "o": { "x": [0.167, 0.167], "y": [0, 0] }, "t": 76, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 121, "s": [100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 165, "s": [-101, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 217, "s": [-101, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 278, "s": [100, -106] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 328, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 380, "s": [104, 0] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 420, "s": [104, 100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1] }, "o": { "x": [0.68, 0.68], "y": [-0.55, 0] }, "t": 459, "s": [104, -100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 497, "s": [-100, -100] }, { "i": { "x": [0.27, 0.27], "y": [1.55, 1.55] }, "o": { "x": [0.68, 0.68], "y": [-0.55, -0.55] }, "t": 536, "s": [-100, 100] }, { "i": { "x": [0.27, 0.27], "y": [1, 1.55] }, "o": { "x": [0.68, 0.68], "y": [0, -0.55] }, "t": 583, "s": [100, -100] }, { "t": 625, "s": [100, 100] }], "ix": 3 }, "r": { "a": 0, "k": 0, "ix": 6 }, "o": { "a": 0, "k": 100, "ix": 7 }, "sk": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -332, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -230, "s": [25] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 51, "s": [15] }, { "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 418, "s": [25] }, { "t": 625, "s": [25] }], "ix": 4 }, "sa": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": -332, "s": [0] }, { "t": 625, "s": [5760] }], "ix": 5 }, "nm": "Transform" }], "nm": "Fill 91", "np": 2, "cix": 2, "bm": 0, "ix": 1, "mn": "ADBE Vector Group", "hd": false }], "ip": 0, "op": 27, "st": -6, "bm": 0 }, { "ddd": 0, "ind": 31, "ty": 0, "nm": "Square", "refId": "comp_3", "sr": 1, "ks": { "o": { "a": 1, "k": [{ "i": { "x": [0.833], "y": [0.833] }, "o": { "x": [0.167], "y": [0.167] }, "t": 110, "s": [100] }, { "t": 140, "s": [0] }], "ix": 11 }, "r": { "a": 0, "k": 0, "ix": 10 }, "p": { "a": 1, "k": [{ "i": { "x": 0.469, "y": 1 }, "o": { "x": 0.167, "y": 0.167 }, "t": 27, "s": [742, 1554, 0], "to": [1.833, 1.667, 0], "ti": [-1.833, -1.667, 0] }, { "t": 34, "s": [753, 1564, 0] }], "ix": 2 }, "a": { "a": 0, "k": [187.5, 1500, 0], "ix": 1 }, "s": { "a": 0, "k": [100, 100, 100], "ix": 6 } }, "ao": 0, "w": 375, "h": 3000, "ip": 27, "op": 141, "st": -30, "bm": 0 }], "markers": [] };
const _CONFETTI_PALETAS = {
    1: [[0.765, 0.722, 0.851, 1], [0.561, 0.604, 0.851, 1], [0.420, 0.647, 0.949, 1], [0.475, 0.729, 0.949, 1], [0.949, 0.949, 0.949, 1]],
    7: [[0.949, 0.376, 0.047, 1], [0.949, 0.620, 0.427, 1], [0.851, 0.294, 0.094, 1], [0.749, 0.353, 0.212, 1], [0.949, 0.949, 0.949, 1]],
    15: [[0.008, 0.349, 0.286, 1], [0.012, 0.549, 0.200, 1], [0.580, 0.749, 0.212, 1], [0.769, 0.851, 0.475, 1], [0.949, 0.949, 0.949, 1]],
    30: [[0.949, 0.753, 0.388, 1], [0.949, 0.655, 0.294, 1], [0.949, 0.839, 0.702, 1], [0.949, 0.690, 0.467, 1], [0.949, 0.949, 0.949, 1]],
    60: [[0.851, 0.239, 0.349, 1], [0.949, 0.478, 0.369, 1], [0.949, 0.733, 0.714, 1], [0.851, 0.322, 0.322, 1], [0.949, 0.949, 0.949, 1]],
    100: [[0.392, 0.443, 0.549, 1], [0.608, 0.792, 0.949, 1], [0.600, 0.851, 0.949, 1], [0.494, 0.851, 0.851, 1], [0.949, 0.949, 0.949, 1]],
    200: [[0.851, 0.475, 0.682, 1], [0.886, 0.733, 0.949, 1], [0.682, 0.561, 0.851, 1], [0.294, 0.227, 0.549, 1], [0.949, 0.949, 0.949, 1]],
    365: [[0.600, 0.749, 0.624, 1], [0.647, 0.851, 0.443, 1], [0.851, 0.949, 0.702, 1], [0.745, 0.851, 0.357, 1], [0.949, 0.949, 0.949, 1]]
};
const _confettiRachaCache = {};
function _confettiRachaParaHito(dias) {
    const hitosOrden = [365, 200, 100, 60, 30, 15, 7, 1];
    const hitoKey = hitosOrden.find(h => dias >= h) || 1;
    if (_confettiRachaCache[hitoKey]) return _confettiRachaCache[hitoKey];
    const paleta = _CONFETTI_PALETAS[hitoKey];
    const d = JSON.parse(JSON.stringify(_CONFETTI_RACHA_DATA));
    let colorIdx = 0;
    (function walk(obj) {
        if (!obj || typeof obj !== 'object') return;
        if (Array.isArray(obj)) { obj.forEach(walk); return; }
        if (obj.ty === 'fl' && obj.c && obj.c.k && Array.isArray(obj.c.k) && obj.c.k.length === 4) {
            obj.c.k = paleta[colorIdx % paleta.length];
            colorIdx++;
        }
        Object.values(obj).forEach(walk);
    })(d);
    _confettiRachaCache[hitoKey] = d;
    return d;
}
const _SND_CELEBRACION_B64 = 'data:audio/mpeg;base64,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PJQGxGquBWPiIKMLJQwuGAM4UmFAcx9IMSKwoMA4KMACQgTR6Cw4goGD5gBaGGhUEy0AUA0vgqCtNRcCBFvUIhgfCwaIgALBJggeNBDbNUCAxVR+xYkQaYSpBNFHIKhzYQEClxkfAMGuq05BZV7989MtLRYKdefvEakLEcVzoBFyJf/////+c/ynn+W76XiylU2EJfLRd5Qb///////z//w/ljq6WLr2Y4rtt2CKnbmyj////////7Fjtix2xzWH/7A2YtUfFhrKn5XS05tG9amxD//////////////////////vO3+Z3+Z9/Pu8////////////34a+ux4GluA3JsMBMOazAzTm1bdBCZmmxIQF0FAnnLmmQ6Vz0rtfmaf6LRFrIRSbAsLDQBQAIjA6AqHqCzhyAqPDkGoemw18kioqbTCwsaqqasCwNjYuVWA6BsaULWqwHQNjShZtcoWooWOv9tmZuVVvZrkkVaV2aSRVlWoaSRW1VdtVtVX/9VVeGavleChaobmoKFqZr62FqZr/Ztmb//hr5Vb/jlRV7pcQaABFBiJxWndacSosKjcWSSujbtLmSGRWU2gaAVhUxQAxYNTYFjpJ//vURF8MBLxwvAdhAAKRDBdC7KAAEXVIkkekWoIlOJIZhItRb5+STZFRUVX/kkVFTaYWFjalVWA6BsbDarAdA2NKFrVUFgbKULNrBQtRQs1zUNszNcqrcM1yoq3X8kitqtQ2SK2qrDWoraqtf/KqtQzL6rUFC1Ryq5QssNfUFC1MLNUeBp/BqVO6wVflQWKCRAG4DaEAB/gWQMwspZEbKMuCCULdDiwEKJUd6EJZQp5reT5ktthgMz8uIB6FoEDEBFuM8yA6gNUYYP0G0QMvBYmGLXvNyUURU6o3m5KMqnm5qEiKnUDbnskwVBYPEZh+aoi8pgoYEHI+iois7OVFVH//YwVSO3/ZyhgoMge/9YpxYV1inXwZFCWLWEbSQQSIYOkYkmJNAQi8qbTC2ftcb5/ZqvO1HGSqWWwR7n5hqhsU35ZX4ZmH+iauQoNEBLtJFQJo7LErgYlG8OaBRJLqQVihmWpVebkorFTsJ5uSjVXm/YyVThuPZRCERDRGgbc7Ov5ioi/VE/oi/////0VEW7f9yhgoMh2f/0VEX///sYoIEGLKTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq';
var _sndCelebracion = null;
function _playSonidoCelebracion() {
    try {
        if (!_sndCelebracion) {
            _sndCelebracion = new Audio(_SND_CELEBRACION_B64);
            _sndCelebracion.volume = 0.75;
        }
        _sndCelebracion.currentTime = 0;
        _sndCelebracion.play().catch(function () { });
    } catch (e) { }
}

/* Celebración sin competencia en móvil/APK: con los datos de David, el
 * trabajo que el toggle lanzaba dentro de los ~2,35 s del Lottie (renders
 * completos de Hábitos/Diario, guardarAgendaData -> serializar el snapshot
 * entero, sync a los 250 ms con hash/gzip, reprogramar notificaciones a
 * los 500 ms y el clon de undo) bloqueaba el hilo principal a tirones;
 * con una cuenta casi vacía no se nota. En móvil ese paquete se difiere
 * hasta que la animación termina, se cierra la celebración o pasa el
 * tope; en PC se ejecuta como siempre. El flush está garantizado al
 * cerrar, al completar el Lottie, por timeout y en pagehide/ocultar la
 * página (forzando además el volcado del guardado pendiente), y reaplica
 * el cambio del hábito si una recepción remota reemplazó agendaData
 * durante la ventana, para no perder el toggle. */
var _celebracionPendiente = null;
function _esMovilCelebracion() {
    return (window.matchMedia && window.matchMedia('(max-width: 640px)').matches) ||
        !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
}
function _reaplicarDeltaCelebracion(delta) {
    if (!delta || !window.agendaData) return;
    try {
        const habito = (window.agendaData.habitos || []).find(h => h.id === delta.habitoId);
        if (!habito) return; // borrado en remoto: no resucitar
        if (delta.tipo === 'registro') {
            if (!habito.registros) habito.registros = [];
            const cantidad = delta.cantidad || 1;
            let hechos = habito.registros.filter(r => r.fecha === delta.fecha && r.completado).length;
            while (hechos < cantidad) {
                const reg = habito.registros.find(r => r.fecha === delta.fecha && !r.completado);
                if (reg) { reg.completado = true; delete reg.explicit; }
                else habito.registros.push({ fecha: delta.fecha, completado: true });
                hechos++;
            }
        } else if (delta.tipo === 'subitem') {
            if (habito.subitems && habito.subitems[delta.subIdx] != null) {
                habito.subitems[delta.subIdx].completado = delta.completado;
            }
        }
    } catch (e) { }
}
function _flushCelebracionPendiente(forzarGuardado) {
    if (!_celebracionPendiente) return false;
    const pendiente = _celebracionPendiente;
    _celebracionPendiente = null;
    clearTimeout(pendiente.timer);
    _reaplicarDeltaCelebracion(pendiente.delta);
    try { pendiente.fn(); } catch (e) { }
    if (forzarGuardado && typeof window._flushGuardadoPendiente === 'function') {
        try { window._flushGuardadoPendiente(); } catch (e) { }
    }
    return true;
}
window._flushCelebracionPendiente = _flushCelebracionPendiente;
function _diferirTrasCelebracion(fn, delta) {
    if (!_esMovilCelebracion()) { fn(); return; }
    if (_celebracionPendiente) _flushCelebracionPendiente(false);
    const pendiente = { fn: fn, delta: delta, timer: null };
    _celebracionPendiente = pendiente;
    pendiente.timer = setTimeout(function () {
        if (_celebracionPendiente === pendiente) _flushCelebracionPendiente(false);
    }, 3200);
}
document.addEventListener('visibilitychange', function () {
    if (document.hidden) _flushCelebracionPendiente(true);
});
window.addEventListener('pagehide', function () { _flushCelebracionPendiente(true); });

function mostrarCelebracionRacha(dias, svgMedalla, nombreHabito) {
    const prev = document.getElementById('_celebracionRachaOverlay');
    if (prev) prev.remove();
    _playSonidoCelebracion();
    _notificarHito(dias, nombreHabito || '');
    const uid = '_med' + Date.now();
    const svgUnique = svgMedalla.replace(/id="([^"]+)"/g, (m, id) => `id="${uid}-${id}"`).replace('<svg ', '<svg style="width:100%;height:100%;overflow:visible;" ')
        .replace(/url\(#([^)]+)\)/g, (m, id) => `url(#${uid}-${id})`)
        .replace(/xlink:href="#([^"]+)"/g, (m, id) => `xlink:href="#${uid}-${id}"`);

    const _HITOS_LIST = [1, 7, 15, 30, 60, 100, 200, 365];
    const proximoHito = _HITOS_LIST.find(h => h > dias);
    const labelsRacha = { 1: '1 día', 7: '7 días', 15: '15 días', 30: '1 mes', 60: '2 meses', 100: '100 días', 200: '200 días', 365: '1 año' };
    const labelDias = labelsRacha[dias] || dias + ' días';
    const proximoLabel = proximoHito ? (labelsRacha[proximoHito] || proximoHito + ' días') : null;


    const overlay = document.createElement('div');
    overlay.id = '_celebracionRachaOverlay';
    overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:999999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.35);padding:24px;box-sizing:border-box;';

    const _esMovilCeleb = _esMovilCelebracion();
    const _cardFondo = _esMovilCeleb
        ? 'background:linear-gradient(180deg,rgba(30,41,59,0.94) 0%,rgba(15,23,42,0.97) 100%);'
        : 'background:linear-gradient(180deg,rgba(30,41,59,0.94) 0%,rgba(15,23,42,0.97) 100%);';
    const _cardSombraBlur = _esMovilCeleb
        ? 'box-shadow:0 12px 32px rgba(0,0,0,0.42),inset 0 1px 0 rgba(255,255,255,0.08);'
        : 'box-shadow:0 24px 60px rgba(0,0,0,0.42),inset 0 1px 0 rgba(255,255,255,0.08);';

    overlay.innerHTML = `
    <div id="_celebracionCard" style="${_cardFondo}border:1px solid rgba(148,163,184,0.18);border-radius:28px;width:100%;max-width:320px;overflow:hidden;transform:scale(0.85) translateY(30px);transition:transform 0.35s cubic-bezier(.34,1.56,.64,1);${_cardSombraBlur}">
      <div style="padding:22px 24px 14px;text-align:center;border-bottom:1px solid rgba(255,255,255,0.07);">
        <div style="font-size:16px;font-weight:700;color:white;letter-spacing:0.01em;">¡Bien hecho!</div>
      </div>
      <div style="padding:28px 24px 20px;text-align:center;">
        <div style="position:relative;width:200px;height:200px;margin:0 auto 14px;display:flex;align-items:center;justify-content:center;">
          <div id="_celebracionMedalla" style="position:relative;z-index:1;width:110px;height:146px;opacity:0;transform:scale(0.4);transition:opacity 0.4s,transform 0.45s cubic-bezier(.34,1.56,.64,1);overflow:visible;">${svgUnique}</div>
          <div id="_celebracionConfetti" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) translateZ(0);width:340px;height:340px;pointer-events:none;z-index:2;contain:strict;"></div>
        </div>
        ${nombreHabito ? `<div style="font-size:17px;font-weight:800;color:white;margin-bottom:6px;">${nombreHabito}</div>` : ''}
        <div style="font-size:12px;color:#64748b;margin-bottom:4px;text-transform:uppercase;letter-spacing:0.1em;">Nueva mejor racha</div>
        <div style="font-size:28px;font-weight:900;color:white;">${labelDias}</div>
        ${proximoLabel ? `<div style="margin-top:14px;font-size:12px;color:#475569;">Próximo logro: ${proximoLabel}</div>` : ''}
      </div>
      <div style="border-top:1px solid rgba(255,255,255,0.07);">
        <button id="_celebracionCerrar" style="width:100%;padding:16px;background:none;border:none;font-size:13px;font-weight:700;color:#64748b;letter-spacing:0.1em;cursor:pointer;text-transform:uppercase;">CERRAR</button>
      </div>
    </div>`;

    document.body.appendChild(overlay);
    let _animConfetti = null;

    requestAnimationFrame(() => {
        setTimeout(() => {
            const card = document.getElementById('_celebracionCard');
            if (card) card.style.transform = 'scale(1) translateY(0)';
        }, 30);
        setTimeout(() => {
            const med = document.getElementById('_celebracionMedalla');
            if (med) { med.style.opacity = '1'; med.style.transform = 'scale(1)'; }
            if (navigator.vibrate) navigator.vibrate([100, 50, 100, 50, 100, 50, 100, 50, 100, 50, 100, 50, 100, 50, 100, 50, 100, 50, 100]);
            const confettiEl = document.getElementById('_celebracionConfetti');
            if (confettiEl && typeof window._conLibreria === 'function') {
                window._conLibreria('lottie', function () {
                if (!confettiEl.isConnected) return;
                /* Mismo Lottie: en móvil/APK renderer canvas (un solo lienzo)
                 * en vez de SVG (cientos de nodos repintados por fotograma),
                 * con DPR limitado; en PC se queda el SVG de siempre. */
                _animConfetti = lottie.loadAnimation({
                    container: confettiEl,
                    renderer: _esMovilCeleb ? 'canvas' : 'svg',
                    loop: false,
                    autoplay: true,
                    rendererSettings: _esMovilCeleb ? {
                        clearCanvas: true,
                        hideOnTransparent: true,
                        dpr: 1
                    } : {},
                    animationData: _confettiRachaParaHito(dias)
                });
                if (_esMovilCeleb && _animConfetti.setSubframe) _animConfetti.setSubframe(false);
                _animConfetti.addEventListener('complete', function () {
                    try { _animConfetti.destroy(); } catch (e) { }
                    _animConfetti = null;
                    _flushCelebracionPendiente(false);
                });
                });
            }
        }, _esMovilCeleb ? 240 : 180);
    });

    const cerrar = () => {
        _flushCelebracionPendiente(false);
        if (_animConfetti) { try { _animConfetti.destroy(); } catch (e) { } _animConfetti = null; }
        overlay.style.opacity = '0';
        const card = document.getElementById('_celebracionCard');
        if (card) card.style.transform = 'scale(0.9) translateY(20px)';
        setTimeout(() => overlay.remove(), 320);
    };

    document.getElementById('_celebracionCerrar').addEventListener('click', cerrar);
    overlay.addEventListener('click', e => { if (e.target === overlay) cerrar(); });
}

function habitoToggleDia(id, fechaStr) {
    const habito = (window.agendaData.habitos || []).find(h => h.id === id);
    if (!habito) return;
    if (!habito.registros) habito.registros = [];

    const _HITOS = [1, 7, 15, 30, 60, 100, 200, 365];
    const _MEDALLAS_SVG = (typeof _renderDesafiosRacha !== 'undefined') ? null : null; // se accede inline

    const rachaAntes = _calcRachaHabito(habito);

    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const hoyStr2 = _localDateStr(hoy);
    const esPasado = fechaStr < hoyStr2;
    const aplica = _actAplicaHoy(habito, new Date(fechaStr + 'T00:00:00'));

    const idx = habito.registros.findIndex(r => r.fecha === fechaStr);
    const marcandoCompletadoHabito = (idx < 0);

    if (marcandoCompletadoHabito) {
        if (habito.frecuencia === 'veces_periodo') {
            const goal = habito.vecesPeriodo || 1;
            const isExtraAllowed = (habito.vecesGoalType === 'at_least');
            if (!isExtraAllowed) {
                const { start, end } = _getPeriodRange(new Date(fechaStr + 'T00:00:00'), habito.vecesPeriodoPer || 'semana');
                const doneInPer = (habito.registros || []).filter(r => r.completado && r.fecha >= _localDateStr(start) && r.fecha <= _localDateStr(end)).length;
                if (doneInPer >= goal) {
                    if (typeof _mostrarToast === 'function') _mostrarToast('warning', '#ef4444', 'Objetivo cumplido para este periodo');
                    return;
                }
            }
        }
    }

    if (idx < 0) {
        // Sin registro → verde
        habito.registros.push({ fecha: fechaStr, completado: true });
    } else {
        const reg = habito.registros[idx];
        if (reg.completado === true) {
            // Verde → rojo (solo si NO es veces_periodo)
            if (habito.frecuencia !== 'veces_periodo') {
                reg.completado = false;
                reg.explicit = true;
            } else {
                // En veces_periodo...
                if (habito.vecesPeriodoPer === 'dia') {
                    const doneCount = (habito.registros || []).filter(r => r.fecha === fechaStr && r.completado).length;
                    const goal = habito.vecesPeriodo || 1;
                    if (doneCount < goal) {
                        // Sigue incrementando
                        habito.registros.push({ fecha: fechaStr, completado: true });
                    } else {
                        // Ya llegó, resetear el día
                        habito.registros = (habito.registros || []).filter(r => r.fecha !== fechaStr);
                    }
                } else {
                    // Otros periodos: toggle normal (quitar si existe)
                    habito.registros.splice(idx, 1);
                }
            }
        } else if (reg.completado === false && reg.explicit) {
            // Rojo → sin registro (naranja en pasado, nada en hoy)
            habito.registros.splice(idx, 1);
        }
    }

    const rachaDespues = _calcRachaHabito(habito);

    const hitoAlcanzado = _HITOS.includes(rachaDespues) && rachaDespues > rachaAntes ? rachaDespues : null;
    if (marcandoCompletadoHabito) {
        if (navigator.vibrate) navigator.vibrate([40, 30, 80]);
        if (!hitoAlcanzado && typeof _playPopSound === 'function') _playPopSound();
    }

    if (hitoAlcanzado) {
        setTimeout(() => mostrarCelebracionRacha(rachaDespues, window._MEDALLAS_RACHA[hitoAlcanzado] || window._MEDALLAS_RACHA[1], habito.nombre), 50);
    }

    const _trabajoPesado = () => {
        guardarAgendaData();
        renderHabitosSection();
        renderDiario && renderDiario();
        if (window._calHistoricoHabitoId === id) _renderCalHistoricoContenido(id);
    };
    if (hitoAlcanzado) {
        _diferirTrasCelebracion(_trabajoPesado, {
            tipo: 'registro', habitoId: id, fecha: fechaStr,
            cantidad: habito.registros.filter(r => r.fecha === fechaStr && r.completado).length || 1
        });
    } else {
        _trabajoPesado();
    }
}
(function () {
    function _getItems(listKey) {
        const d = window.agendaData || { habitos: [], tareas: [], tareasRecurrentes: [] };
        if (listKey === 'habitos') return d.habitos ? d.habitos.filter(h => !h.archivado) : [];
        if (listKey === 'tareasRecurrentes') return d.tareasRecurrentes || [];
        if (listKey === 'tareas') return d.tareas || [];
        return [];
    }

    function _saveOrder(listKey, reordered) {
        const d = window.agendaData;
        if (listKey === 'habitos') {
            const archivados = (d.habitos || []).filter(h => h.archivado);
            d.habitos = [...reordered, ...archivados];
        } else if (listKey === 'tareasRecurrentes') {
            d.tareasRecurrentes = reordered;
        } else if (listKey === 'tareas') {
            d.tareas = reordered;
        }
        guardarAgendaData();
    }
    window._initDragSortList = function (containerEl, listKey) {
        if (!containerEl) return;
        if (typeof Sortable === 'undefined') {
            if (typeof window._conLibreria === 'function') {
                window._conLibreria('sortable', function () { window._initDragSortList(containerEl, listKey); });
            }
            return;
        }
        if (containerEl._sortableInstance) {
            try { containerEl._sortableInstance.destroy(); } catch (e) { }
        }

        containerEl._sortableInstance = new Sortable(containerEl, {
            animation: 150,
            easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
            ghostClass: 'sortable-ghost',
            dragClass: 'sortable-drag',
            chosenClass: 'sortable-chosen',
            fallbackClass: 'sortable-fallback',
            fallbackOnBody: true,
            swapThreshold: 0.65,
            handle: '.agenda-drag-thumb',
            filter: 'button, input, a',
            preventOnFilter: false,
            delay: 0,
            delayOnTouchOnly: false,
            touchStartThreshold: 3,
            forceFallback: true,
            fallbackTolerance: 0,
            onChoose: function (evt) {
                if (navigator.vibrate) navigator.vibrate(30);
            },
            onUnchoose: function (evt) {
                evt.item.classList.remove('long-press-active');
            },
            onStart: function (evt) {
                evt.item.classList.add('long-press-ready');
                if (navigator.vibrate) navigator.vibrate(30);
                const rect = evt.item.getBoundingClientRect();
                evt.item.style.width = rect.width + 'px';
                evt.item.style.height = rect.height + 'px';
                setTimeout(() => {
                    const fallback = document.querySelector('.sortable-fallback');
                    if (fallback) {
                        fallback.classList.add('agenda-sortable-card');
                        fallback.classList.add('card-input-group');
                        fallback.style.width = rect.width + 'px';
                        fallback.style.height = rect.height + 'px';
                        fallback.style.opacity = '1';
                        fallback.style.visibility = 'visible';
                        fallback.style.background = 'rgba(15,23,42,0.95)';
                        fallback.style.backdropFilter = 'blur(8px)';
                        fallback.style.webkitBackdropFilter = 'blur(8px)';
                        fallback.style.border = '2px solid rgba(99, 102, 241, 0.5)';
                        fallback.style.borderRadius = '12px';
                        fallback.style.boxShadow = '0 20px 60px rgba(0,0,0,0.5)';
                        fallback.style.transform = 'scale(1.05)';
                        fallback.style.transition = 'none';
                        fallback.style.cursor = 'grabbing';
                        fallback.style.zIndex = '100000';
                    }
                }, 0);
            },
            onMove: function (evt) {
                const fallback = document.querySelector('.sortable-fallback');
                if (fallback && fallback.style.opacity !== '1') {
                    fallback.style.opacity = '1';
                    fallback.style.visibility = 'visible';
                }
            },
            onEnd: function (evt) {
                evt.item.classList.remove('long-press-active', 'long-press-ready');
                evt.item.style.width = '';
                evt.item.style.height = '';
                document.body.classList.add('drag-ending');
                document.documentElement.classList.add('drag-ending');
                const mainEl = document.querySelector('main');
                const shellContainerEl = document.querySelector('.container');
                if (mainEl) mainEl.classList.add('drag-ending');
                if (shellContainerEl) shellContainerEl.classList.add('drag-ending');
                setTimeout(() => {
                    document.body.classList.remove('drag-ending');
                    document.documentElement.classList.remove('drag-ending');
                    if (mainEl) mainEl.classList.remove('drag-ending');
                    if (shellContainerEl) shellContainerEl.classList.remove('drag-ending');
                }, 100);
                const items = _getItems(listKey);
                const domIds = Array.from(containerEl.children).map(c => c.dataset.dragId);
                const newArr = domIds.map(id => items.find(x => x.id === id)).filter(Boolean);
                if (newArr.length === items.length) _saveOrder(listKey, newArr);
            }
        });
    };
})();

function _renderHabitosSectionReal() {
    const container = document.getElementById('habitosContenido');
    if (!container) return;
    const todosHabitos = (window.agendaData && window.agendaData.habitos) || [];
    const habitos = todosHabitos.filter(h => !h.archivado);
    _actualizarBadgeArchivadosHabitos();
    if (habitos.length === 0) {
        container.innerHTML = `<div style="background:rgba(15,23,42,0.6);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:40px;text-align:center;"><span class="material-symbols-rounded" style="font-size:48px;color:#334155;display:block;margin-bottom:12px;">editor_choice</span><p style="color:#475569;font-size:14px;margin:0 0 4px 0;">No hay hábitos aún</p><p style="color:#334155;font-size:12px;margin:0;">¿A qué esperas para conseguir tu primer desafío de racha?</p></div>`;
        return;
    }
    container.innerHTML = `<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px;" class="habitos-grid-desktop">${habitos.map(h => {
        try { return _renderHabitoCard(h); } catch (err) { console.error('Error in _renderHabitoCard:', err); return ''; }
    }).join('')}</div>`;
    setTimeout(() => window._initDragSortList && window._initDragSortList(container.firstElementChild, 'habitos'), 0);
}



function _formatFechaTareaHeader(iso) {
    if (!iso) return 'Sin fecha';
    const [y, m, d] = iso.split('-').map(Number);
    const fecha = new Date(y, m - 1, d);
    return fecha.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}


// Primera ocurrencia de una recurrente dentro de [desde, hasta] (fechas locales), o null.
function _actPrimeraOcurrenciaEnRango(item, desde, hasta) {
    const d = new Date(desde); d.setHours(0, 0, 0, 0);
    const fin = new Date(hasta); fin.setHours(0, 0, 0, 0);
    let guard = 0;
    while (d <= fin && guard++ < 400) {
        if (_actAplicaHoy(item, d)) return new Date(d);
        d.setDate(d.getDate() + 1);
    }
    return null;
}

// Proxima ocurrencia desde hoy (para «Todo el tiempo»); null si no hay ninguna en ~2 anos
// (serie terminada o creada sin dias marcados antes de la validacion).
function _actProximaOcurrencia(item) {
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const limite = new Date(hoy); limite.setDate(limite.getDate() + 800);
    if (item.fechaFin) {
        const fin = new Date(item.fechaFin + 'T00:00:00');
        if (!isNaN(fin) && fin < limite) limite.setTime(fin.getTime());
    }
    const d = new Date(hoy);
    let guard = 0;
    while (d <= limite && guard++ < 810) {
        if (_actAplicaHoy(item, d)) return new Date(d);
        d.setDate(d.getDate() + 1);
    }
    return null;
}

function _actInfoRecurrente(item, ocurrencia) {
    if (!ocurrencia) return 'Sin próxima fecha';
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const manana = new Date(hoy); manana.setDate(hoy.getDate() + 1);
    let cuando;
    if (_localDateStr(ocurrencia) === _localDateStr(hoy)) cuando = 'hoy';
    else if (_localDateStr(ocurrencia) === _localDateStr(manana)) cuando = 'mañana';
    else cuando = ocurrencia.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    return 'Próxima: ' + cuando;
}


// ── Filtro de Tareas y recordatorios (solo vista, en memoria) ───────
// Se aplica encima del intervalo y de la pestaña activa. Con «Todo el
// tiempo» busca en todo el histórico: tareas completadas, recurrentes
// terminadas y recordatorios vencidos incluidos.
window._filtroTareas = window._filtroTareas || { buscar: '', estados: null, categorias: null, frecuencias: null, conHora: false };
function _filtroTareasNorm(txt) {
    return String(txt == null ? '' : txt).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
function _filtroTareasActivo() {
    const f = window._filtroTareas;
    return !!(f.buscar || f.estados || f.categorias || f.frecuencias || f.conHora);
}
function _filtroTareasCatKey(item) {
    if (item.categoriaId) return 'id:' + item.categoriaId;
    const nombre = item.categoria && item.categoria.nombre;
    return nombre ? 'nombre:' + nombre : '__sin_categoria__';
}
function _filtroTareasEstado(item, vista) {
    const hoyIso = _localDateStr(new Date());
    if (vista === 'recurrente') return _actProximaOcurrencia(item) ? 'con_proxima' : 'sin_proxima';
    if (vista === 'recordatorio') {
        const objetivo = typeof _agendaGetReminderTargetAt === 'function' ? _agendaGetReminderTargetAt(item) : null;
        if (objetivo) return objetivo.getTime() < Date.now() ? 'vencido' : 'pendiente';
        const fecha = item.fecha || (item.creadoEn || '').slice(0, 10);
        return fecha && fecha < hoyIso ? 'vencido' : 'pendiente';
    }
    if (item.estado === 'completada' || item.completada) return 'completada';
    const fecha = item.fecha || hoyIso;
    return fecha < hoyIso ? 'vencida' : 'pendiente';
}
function _filtroTareasConHora(item) {
    return !!((item.recordatorios && item.recordatorios.length) || item.hora || item.timerTargetAt);
}
function _aplicarFiltroTareas(items, vista) {
    const f = window._filtroTareas;
    if (!_filtroTareasActivo()) return items;
    const buscar = _filtroTareasNorm(f.buscar);
    return items.filter(item => {
        if (buscar) {
            const texto = _filtroTareasNorm([
                item.nombre, item.nota, item.desc, item.etiqueta,
                item.categoria && item.categoria.nombre,
                ...(item.subitems || []).map(si => si && si.texto)
            ].filter(Boolean).join(' '));
            if (!texto.includes(buscar)) return false;
        }
        if (f.estados && !f.estados.has(_filtroTareasEstado(item, vista))) return false;
        if (f.categorias && !f.categorias.has(_filtroTareasCatKey(item))) return false;
        if (vista === 'recurrente' && f.frecuencias && !f.frecuencias.has(item.frecuencia || 'todos_dias')) return false;
        if (f.conHora && !_filtroTareasConHora(item)) return false;
        return true;
    });
}
function _actualizarBadgeFiltroTareas() {
    const badge = document.getElementById('filtro-tareas-badge');
    if (badge) badge.style.display = _filtroTareasActivo() ? 'block' : 'none';
}
function _filtroTareasEsc(txt) {
    return String(txt == null ? '' : txt).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function _filtroTareasFila(icono, color, label, activo, onclick) {
    return `<button onclick="${onclick}" class="filtro-op-row${activo ? ' activo' : ''}">
        <span class="material-symbols-rounded" style="font-size:20px;color:${color};flex-shrink:0;">${icono}</span>
        <span style="flex:1;text-align:left;color:white;font-size:14px;font-weight:600;">${_filtroTareasEsc(label)}</span>
        <span class="filtro-check" style="width:20px;height:20px;border-radius:50%;background:#3b82f6;flex-shrink:0;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="font-size:14px;color:white;line-height:1;">check</span></span>
    </button>`;
}
function _filtroTareasFilaCat(cat, label, activo, onclick) {
    const thumbHtml = cat?.iconoImagen
        ? `<div style="width:28px;height:28px;border-radius:8px;overflow:hidden;flex-shrink:0;"><img src="${_filtroTareasEsc(cat.iconoImagen)}" style="width:100%;height:100%;object-fit:cover;"></div>`
        : (cat?.svgData
            ? `<div style="width:28px;height:28px;border-radius:8px;background:${_catBgCss(cat)};display:flex;align-items:center;justify-content:center;flex-shrink:0;"><svg viewBox="${window._catSvgVb ? _catSvgVb(cat.svgData) : cat.svgData.vb}" width="${window._catSvgAncho ? _catSvgAncho(cat.svgData,16) : 16}" height="${window._catSvgAlto ? _catSvgAlto(cat.svgData,16) : 16}" style="color:${cat.iconColor||'white'};fill:${cat.iconColor||'white'};display:block;" xmlns="http://www.w3.org/2000/svg">${cat.svgData.svg}</svg></div>`
            : `<div style="width:28px;height:28px;border-radius:8px;background:${_catBgCss(cat)};display:flex;align-items:center;justify-content:center;flex-shrink:0;"><span class="material-symbols-rounded" style="font-size:17px;color:${cat?.iconColor||'white'};line-height:1;display:flex;">${cat?.icon||'label'}</span></div>`);
    return `<button onclick="${onclick}" class="filtro-op-row${activo ? ' activo' : ''}">
        ${thumbHtml}
        <span style="flex:1;text-align:left;color:white;font-size:14px;font-weight:600;">${_filtroTareasEsc(label)}</span>
        <span class="filtro-check" style="width:20px;height:20px;border-radius:50%;background:#3b82f6;flex-shrink:0;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="font-size:14px;color:white;line-height:1;">check</span></span>
    </button>`;
}
function _filtroTareasAcordeon(icono, titulo, badge, cuerpo, abierto) {
    return `<div class="filtro-accordion${abierto ? ' abierto' : ''}">
        <button class="filtro-accordion-header" onclick="toggleFiltroAccordion(this)">
            <span class="material-symbols-rounded" style="font-size:20px;color:#60a5fa;">${icono}</span>
            <span style="flex:1;color:white;font-size:14px;font-weight:700;">${titulo}</span>
            ${badge ? `<span class="filtro-accordion-badge">${badge}</span>` : ''}
            <span class="filtro-arrow material-symbols-rounded" style="font-size:20px;color:#475569;transition:transform 0.25s;">expand_more</span>
        </button>
        <div class="filtro-accordion-body" style="display:${abierto ? 'block' : 'none'};">
            <div style="display:flex;flex-direction:column;gap:6px;padding-top:6px;">${cuerpo}</div>
        </div>
    </div>`;
}
window.toggleFiltroTareasSet = function (campo, valor) {
    const f = window._filtroTareas;
    if (!f[campo]) f[campo] = new Set();
    if (f[campo].has(valor)) { f[campo].delete(valor); if (!f[campo].size) f[campo] = null; }
    else f[campo].add(valor);
    _renderFiltroTareasModal();
    _actualizarBadgeFiltroTareas();
};
window.toggleFiltroTareasConHora = function () {
    window._filtroTareas.conHora = !window._filtroTareas.conHora;
    _renderFiltroTareasModal();
    _actualizarBadgeFiltroTareas();
};
function _renderFiltroTareasModal() {
    const cont = document.getElementById('filtro-tareas-cuerpo');
    if (!cont) return;
    const vista = window._vistaTareasActiva || 'tarea';
    const f = window._filtroTareas;
    const tituloEl = document.getElementById('filtro-tareas-titulo');
    if (tituloEl) tituloEl.textContent = vista === 'recurrente' ? 'Filtrar recurrentes' : vista === 'recordatorio' ? 'Filtrar recordatorios' : 'Filtrar tareas';
    const itemsVista = vista === 'recurrente'
        ? ((window.agendaData && window.agendaData.tareasRecurrentes) || [])
        : ((window.agendaData && window.agendaData.tareas) || []).filter(t => vista === 'recordatorio' ? t.esRecordatorio : !t.esRecordatorio);
    const estadosDef = vista === 'recurrente'
        ? [['con_proxima', 'event_repeat', '#60a5fa', 'Con próxima fecha'], ['sin_proxima', 'event_busy', '#94a3b8', 'Sin próxima fecha o terminadas']]
        : vista === 'recordatorio'
            ? [['pendiente', 'notifications_active', '#22d3ee', 'Pendientes'], ['vencido', 'notifications_off', '#ef4444', 'Vencidos']]
            : [['pendiente', 'schedule', '#f59e0b', 'Pendientes'], ['completada', 'task_alt', '#10b981', 'Completadas'], ['vencida', 'event_busy', '#ef4444', 'Vencidas']];
    const catsMap = new Map();
    itemsVista.forEach(item => {
        const key = _filtroTareasCatKey(item);
        if (!catsMap.has(key)) {
            const full = item.categoriaId ? (window.finanzasData?.categorias || []).find(c => c.id === item.categoriaId) : null;
            const cat = full || {
                name: (item.categoria && item.categoria.nombre) || 'Sin categoría',
                icon: (item.categoria && item.categoria.icono) || 'category',
                color: (item.categoria && item.categoria.color) || '#94a3b8',
                iconoImagen: item.categoria && (item.categoria.iconoImagen || item.categoria.imagen),
                svgData: item.categoria && item.categoria.svgData,
                bgGradient: item.categoria && item.categoria.bgGradient,
                iconColor: item.categoria && item.categoria.iconColor
            };
            catsMap.set(key, { label: cat.name || 'Sin categoría', full: cat });
        }
    });
    const frecDef = [
        ['todos_dias', 'calendar_today', 'Todos los días'], ['dias_semana', 'view_week', 'Días de la semana'],
        ['dias_mes', 'event_note', 'Días del mes'], ['dias_anio', 'calendar_month', 'Días del año'],
        ['veces_periodo', 'replay', 'Algunas veces por período'], ['cada_x_dias', 'sync', 'Cada X días']
    ];
    let html = '';
    html += _filtroTareasAcordeon('search', 'Buscar', f.buscar ? 1 : 0,
        `<input id="filtro-tareas-buscar-input" type="text" placeholder="Nombre, nota o subitem…" value="${_filtroTareasEsc(f.buscar)}"
            oninput="window._filtroTareas.buscar = this.value; _actualizarBadgeFiltroTareas();"
            style="width:100%;box-sizing:border-box;background:rgba(15,23,42,0.7);border:1px solid rgba(51,65,85,0.5);border-radius:12px;padding:12px 14px;color:white;font-size:14px;outline:none;">`, true);
    html += _filtroTareasAcordeon('checklist', 'Estado', f.estados ? f.estados.size : 0,
        estadosDef.map(([v, icono, color, label]) => _filtroTareasFila(icono, color, label, !!(f.estados && f.estados.has(v)), `toggleFiltroTareasSet('estados','${v}')`)).join(''), !!f.estados);
    html += _filtroTareasAcordeon('category', 'Categoría', f.categorias ? f.categorias.size : 0,
        catsMap.size ? [...catsMap.entries()].map(([key, c]) => _filtroTareasFilaCat(c.full, c.label, !!(f.categorias && f.categorias.has(key)), `toggleFiltroTareasSet('categorias',${JSON.stringify(key).replace(/"/g, '&quot;')})`)).join('')
            : '<div style="color:#475569;font-size:12px;padding:8px 4px;">Sin categorías en esta pestaña</div>', !!f.categorias);
    if (vista === 'recurrente') {
        html += _filtroTareasAcordeon('event_repeat', 'Frecuencia', f.frecuencias ? f.frecuencias.size : 0,
            frecDef.map(([v, icono, label]) => _filtroTareasFila(icono, '#60a5fa', label, !!(f.frecuencias && f.frecuencias.has(v)), `toggleFiltroTareasSet('frecuencias','${v}')`)).join(''), !!f.frecuencias);
    }
    html += _filtroTareasAcordeon('schedule', 'Hora y aviso', f.conHora ? 1 : 0,
        _filtroTareasFila('notifications_active', '#22d3ee', 'Solo con hora o aviso', !!f.conHora, 'toggleFiltroTareasConHora()'), !!f.conHora);
    cont.innerHTML = html;
}
window.abrirModalFiltroTareas = function () {
    _renderFiltroTareasModal();
    const overlay = document.getElementById('modal-filtro-tareas-overlay');
    const panel = document.getElementById('modal-filtro-tareas-panel');
    if (!overlay || !panel) return;
    panel.style.maxHeight = Math.floor(window.innerHeight * 0.88) + 'px';
    overlay.style.display = 'block';
    panel.style.display = 'block';
    requestAnimationFrame(() => {
        panel.style.transform = 'translate(-50%,-50%)';
        panel.style.opacity = '1';
        overlay.style.opacity = '1';
    });
};
window.cerrarModalFiltroTareas = function () {
    const panel = document.getElementById('modal-filtro-tareas-panel');
    const overlay = document.getElementById('modal-filtro-tareas-overlay');
    if (!panel || !overlay) return;
    panel.style.transform = 'translate(-50%,-60%)';
    panel.style.opacity = '0';
    overlay.style.opacity = '0';
    setTimeout(() => { panel.style.display = 'none'; overlay.style.display = 'none'; }, 320);
};
window.aplicarFiltroTareas = function () {
    cerrarModalFiltroTareas();
    _actualizarBadgeFiltroTareas();
    renderTareasSection();
};
window.restablecerFiltroTareas = function () {
    window._filtroTareas = { buscar: '', estados: null, categorias: null, frecuencias: null, conHora: false };
    try { cerrarModalFiltroTareas(); } finally { _actualizarBadgeFiltroTareas(); }
    requestAnimationFrame(() => { try { renderTareasSection(); } catch (e) { console.warn('renderTareasSection', e); } });
};

function _renderTareasSectionReal() {
    const container = document.getElementById('tareasContenido');
    if (!container) return;
    const labelEl = document.getElementById('tareas-intervalo-label');
    const filtro = labelEl ? (labelEl.dataset.filtro || 'mes') : 'mes';
    const offset = labelEl ? (parseInt(labelEl.dataset.offset) || 0) : 0;
    const now = new Date();
    let desdeIso = null, hastaIso = null, desdeFecha = null, hastaFecha = null;
    if (filtro === 'mes') {
        desdeFecha = new Date(now.getFullYear(), now.getMonth() + offset, 1);
        hastaFecha = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0);
    } else if (filtro === 'semana') {
        desdeFecha = new Date(now); desdeFecha.setDate(now.getDate() - ((now.getDay() + 6) % 7) + offset * 7); desdeFecha.setHours(0, 0, 0, 0);
        hastaFecha = new Date(desdeFecha); hastaFecha.setDate(desdeFecha.getDate() + 6);
    } else if (filtro === 'dia') {
        desdeFecha = new Date(now); desdeFecha.setDate(now.getDate() + offset); desdeFecha.setHours(0, 0, 0, 0);
        hastaFecha = new Date(desdeFecha);
    } else if (filtro === 'ano') {
        const year = now.getFullYear() + offset;
        desdeFecha = new Date(year, 0, 1); hastaFecha = new Date(year, 11, 31);
    }
    if (desdeFecha) { desdeIso = _localDateStr(desdeFecha); hastaIso = _localDateStr(hastaFecha); }

    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const hoyIso = _localDateStr(hoy);
    // Recurrentes: ignoran el intervalo (visible pero desactivado en
    // esa pestaña). Siempre activas agrupadas por el mes de su proxima
    // fecha real desde hoy; si la proxima cae en enero, van en
    // «ENERO DE 2027» aunque el intervalo diga diciembre. Sin proxima
    // (terminadas) al final, para poder editarlas o borrarlas.
    const recurrentesConOcurrencia = ((window.agendaData && window.agendaData.tareasRecurrentes) || [])
        .map(t => ({ t, ocurrencia: _actProximaOcurrencia(t) }))
        .sort((a, b) => (a.ocurrencia ? a.ocurrencia.getTime() : Infinity)
            - (b.ocurrencia ? b.ocurrencia.getTime() : Infinity));
    const recurrentes = recurrentesConOcurrencia.map(x => x.t);
    const todasTareas = (window.agendaData && window.agendaData.tareas) || [];
    const tareasFiltradas = filtro === 'todo' ? todasTareas : todasTareas.filter(t => {
        const f = t.fecha || hoyIso;
        return (!desdeIso || f >= desdeIso) && (!hastaIso || f <= hastaIso);
    });
    const tareasSinFiltro = tareasFiltradas.filter(t => !t.esRecordatorio);
    // Recordatorios: el intervalo no les aplica; activos y en espera
    // (reutilizables) siempre visibles.
    const recordatoriosSinFiltro = todasTareas.filter(t => t.esRecordatorio);
    const tareas = _aplicarFiltroTareas(tareasSinFiltro, 'tarea');
    const recordatorios = _aplicarFiltroTareas(recordatoriosSinFiltro, 'recordatorio');
    const recurrentesFiltradas = _aplicarFiltroTareas(recurrentes, 'recurrente');
    const recurrentesConOcurrenciaFiltradas = recurrentesConOcurrencia.filter(x => recurrentesFiltradas.includes(x.t));
    const vistaActiva = window._vistaTareasActiva || 'tarea';
    const intervaloWrap = document.getElementById('tareas-intervalo-wrapper');
    if (intervaloWrap) {
        const desactivado = vistaActiva !== 'tarea';
        intervaloWrap.style.opacity = desactivado ? '0.45' : '';
        intervaloWrap.style.pointerEvents = desactivado ? 'none' : '';
        intervaloWrap.setAttribute('aria-disabled', desactivado ? 'true' : 'false');
        intervaloWrap.querySelectorAll('button').forEach(b => { b.disabled = desactivado; });
    }
    const mostrarRecurrentes = vistaActiva === 'recurrente';
    const mostrarTareas = vistaActiva === 'tarea';
    const mostrarRecordatorios = vistaActiva === 'recordatorio';

    _actualizarBadgeFiltroTareas();
    const _vacioFiltro = (icono) => `<div style="background:rgba(15,23,42,0.6);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:40px;text-align:center;"><span class="material-symbols-rounded" style="font-size:48px;color:#334155;display:block;margin-bottom:12px;">${icono}</span><p style="color:#475569;font-size:14px;margin:0 0 16px 0;">Nada con este filtro</p><button onclick="restablecerFiltroTareas()" style="padding:10px 22px;border-radius:20px;border:1px solid rgba(59,130,246,0.5);background:rgba(59,130,246,0.12);color:#60a5fa;font-size:13px;font-weight:700;cursor:pointer;">Restablecer</button></div>`;
    if (mostrarRecurrentes && recurrentesFiltradas.length === 0) {
        container.innerHTML = _filtroTareasActivo() ? _vacioFiltro('event_repeat')
            : `<div style="background:rgba(15,23,42,0.6);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:40px;text-align:center;"><span class="material-symbols-rounded" style="font-size:48px;color:#334155;display:block;margin-bottom:12px;">event_repeat</span><p style="color:#475569;font-size:14px;margin:0;">No hay tareas recurrentes</p></div>`;
        return;
    }
    if (mostrarTareas && tareas.length === 0) {
        container.innerHTML = _filtroTareasActivo() ? _vacioFiltro('task_alt')
            : `<div style="background:rgba(15,23,42,0.6);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:40px;text-align:center;"><span class="material-symbols-rounded" style="font-size:48px;color:#334155;display:block;margin-bottom:12px;">task_alt</span><p style="color:#475569;font-size:14px;margin:0;">No hay tareas en este periodo</p></div>`;
        return;
    }
    if (mostrarRecordatorios && recordatorios.length === 0) {
        container.innerHTML = _filtroTareasActivo() ? _vacioFiltro('notifications_active')
            : `<div style="background:rgba(15,23,42,0.6);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:40px;text-align:center;"><span class="material-symbols-rounded" style="font-size:48px;color:#334155;display:block;margin-bottom:12px;">notifications_active</span><p style="color:#475569;font-size:14px;margin:0;">No hay recordatorios</p></div>`;
        return;
    }
    if (!mostrarRecurrentes && !mostrarTareas && !mostrarRecordatorios) { container.innerHTML = ''; return; }

    let html = '';
    let tareasListFlat = []; // para contar total y asignar prioridad
    if (mostrarRecurrentes && recurrentesFiltradas.length > 0) {
        const total = recurrentesFiltradas.length;
        let mesActual = null;
        recurrentesConOcurrenciaFiltradas.forEach((x, idx) => {
            const proxima = x.ocurrencia;
            const mes = proxima
                ? proxima.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }).toUpperCase()
                : 'SIN PRÓXIMA FECHA';
            if (mes !== mesActual) {
                mesActual = mes;
                html += `<div class="op-date-header" style="margin:${idx ? '10px' : '0'} 0 6px;">${mes}</div>`;
            }
            const info = _actInfoRecurrente(x.t, proxima);
            html += _renderDiarioItem(x.t, 'tareaRecurrente', null, idx, total, info, proxima);
        });
        tareasListFlat = recurrentesFiltradas;
    }
    if (mostrarTareas && tareas.length > 0) {
        const ordenadas = [...tareas].sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''));
        const grupos = {};
        ordenadas.forEach(t => { const f = t.fecha || hoyIso; if (!grupos[f]) grupos[f] = []; grupos[f].push(t); });
        const fechasOrden = Object.keys(grupos).sort((a, b) => a.localeCompare(b));
        fechasOrden.forEach((fecha, fi) => {
            const headerLabel = _formatFechaTareaHeader(fecha);
            const isPast = fecha < hoyIso;
            const grupoTotal = grupos[fecha].length;
            html += `<div class="op-date-header" style="margin:${fi > 0 ? '10px' : '0'} 0 6px;color:${isPast ? '#475569' : '#f1f5f9'}">${headerLabel}</div>`;
            html += grupos[fecha].map((t, idxGrupo) => _renderDiarioItem(t, 'tarea', null, idxGrupo, grupoTotal)).join('');
        });
        tareasListFlat = tareas;
    }
    if (mostrarRecordatorios && recordatorios.length > 0) {
        const objetivo = t => (t.timerData && t.timerData.targetTime) || 0;
        const ahoraMs = Date.now();
        const activos = recordatorios.filter(t => !t.completada && objetivo(t) > ahoraMs)
            .sort((a, b) => objetivo(a) - objetivo(b));
        const enEspera = recordatorios.filter(t => !activos.includes(t))
            .sort((a, b) => objetivo(b) - objetivo(a));
        let fi = 0;
        [['ACTIVOS', activos], ['EN ESPERA', enEspera]].forEach(([titulo, lista]) => {
            if (!lista.length) return;
            html += `<div class="op-date-header" style="margin:${fi > 0 ? '10px' : '0'} 0 6px;">${titulo}</div>`;
            html += lista.map((t, idxGrupo) => _renderDiarioItem(t, 'tarea', null, idxGrupo, lista.length)).join('');
            fi++;
        });
        tareasListFlat = recordatorios;
    }
    container.innerHTML = html;
    setTimeout(() => {
        if (!window._initDragSortList) return;
        const vistaActiva = window._vistaTareasActiva || 'tarea';
        const listKey = vistaActiva === 'recurrente' ? 'tareasRecurrentes' : 'tareas';
        const cont = document.getElementById('tareasContenido');
        if (!cont) return;
        if (typeof Sortable === 'undefined') {
            if (typeof window._conLibreria === 'function') {
                window._conLibreria('sortable', function () { renderTareasSection(); });
            }
            return;
        }
        if (cont._sortableInstance) { try { cont._sortableInstance.destroy(); } catch (e) { } }
        const origOnEnd = function (evt) {
            evt.item.classList.remove('long-press-active', 'long-press-ready');
            evt.item.style.width = '';
            evt.item.style.height = '';
            document.body.classList.add('drag-ending');
            document.documentElement.classList.add('drag-ending');
            const mainEl = document.querySelector('main');
            const shellContainerEl = document.querySelector('.container');
            if (mainEl) mainEl.classList.add('drag-ending');
            if (shellContainerEl) shellContainerEl.classList.add('drag-ending');
            setTimeout(() => {
                document.body.classList.remove('drag-ending');
                document.documentElement.classList.remove('drag-ending');
                if (mainEl) mainEl.classList.remove('drag-ending');
                if (shellContainerEl) shellContainerEl.classList.remove('drag-ending');
            }, 100);
            const items = (window.agendaData[listKey] || []);
            const domIds = Array.from(cont.children)
                .filter(c => c.dataset.dragId)
                .map(c => c.dataset.dragId);
            const visiblesOrdenados = domIds.map(id => items.find(x => x.id === id)).filter(Boolean);
            const visiblesIds = new Set(domIds);
            // Los no visibles (intervalo/filtro) conservan su posicion:
            // solo se reordenan los huecos de los visibles.
            let vi = 0;
            const newArr = items.map(x => visiblesIds.has(x.id) ? visiblesOrdenados[vi++] : x);
            if (visiblesOrdenados.length > 0) {
                window.agendaData[listKey] = newArr;
                guardarAgendaData();
            }
            setTimeout(() => renderTareasSection(), 0);
        };
        cont._sortableInstance = new Sortable(cont, {
            animation: 150,
            easing: 'cubic-bezier(0.4,0,0.2,1)',
            ghostClass: 'sortable-ghost',
            dragClass: 'sortable-drag',
            chosenClass: 'sortable-chosen',
            fallbackClass: 'sortable-fallback',
            fallbackOnBody: true,
            swapThreshold: 0.65,
            handle: '.agenda-drag-thumb',
            preventOnFilter: false,
            forceFallback: true,
            fallbackTolerance: 0,
            touchStartThreshold: 3,
            delay: 0,
            delayOnTouchOnly: false,
            filter: '.op-date-header',
            onChoose: function () { if (navigator.vibrate) navigator.vibrate(30); },
            onUnchoose: function (evt) {
                evt.item.classList.remove('long-press-active');
            },
            onStart: function (evt) {
                evt.item.classList.add('long-press-ready');
                if (navigator.vibrate) navigator.vibrate(30);
                const rect = evt.item.getBoundingClientRect();
                evt.item.style.width = rect.width + 'px';
                evt.item.style.height = rect.height + 'px';
                setTimeout(() => {
                    const fb = document.querySelector('.sortable-fallback');
                    if (fb) {
                        fb.classList.add('agenda-sortable-card');
                        fb.classList.add('card-input-group');
                        fb.style.width = rect.width + 'px';
                        fb.style.height = rect.height + 'px';
                        fb.style.opacity = '1';
                        fb.style.visibility = 'visible';
                        fb.style.background = 'rgba(15,23,42,0.95)';
                        fb.style.backdropFilter = 'blur(8px)';
                        fb.style.webkitBackdropFilter = 'blur(8px)';
                        fb.style.border = '2px solid rgba(99, 102, 241, 0.5)';
                        fb.style.borderRadius = '12px';
                        fb.style.boxShadow = '0 20px 60px rgba(0,0,0,0.5)';
                        fb.style.transform = 'scale(1.05)';
                        fb.style.transition = 'none';
                        fb.style.cursor = 'grabbing';
                        fb.style.zIndex = '100000';
                    }
                }, 0);
            },
            onEnd: origOnEnd
        });
    }, 0);
}

function _renderDiarioReal() {
    const container = document.getElementById('diarioContenido');
    if (!container) return;
    const _dLabel = document.getElementById('diario-intervalo-label');
    const _dOffset = _dLabel ? (parseInt(_dLabel.dataset.offset) || 0) : 0;
    const _dFiltro = _dLabel ? (_dLabel.dataset.filtro || 'dia') : 'dia';
    const _now = new Date();
    let targetDate;
    if (_dFiltro === 'mes') {
        targetDate = new Date(_now.getFullYear(), _now.getMonth() + _dOffset, 1);
    } else if (_dFiltro === 'semana') {
        const lun = new Date(_now);
        lun.setDate(_now.getDate() - ((_now.getDay() + 6) % 7) + _dOffset * 7);
        targetDate = lun;
    } else if (_dFiltro === 'ano') {
        targetDate = new Date(_now.getFullYear() + _dOffset, 0, 1);
    } else {
        targetDate = new Date(_now);
        targetDate.setDate(_now.getDate() + _dOffset);
    }
    targetDate.setHours(0, 0, 0, 0);
    const hoy = _localDateStr(targetDate);
    const hoyDate = targetDate;
    const _fechaHdr = document.getElementById('diarioFechaHeader');
    if (_fechaHdr) {
        const _fStr = targetDate.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        _fechaHdr.textContent = _fStr.charAt(0).toUpperCase() + _fStr.slice(1).toUpperCase();
    }
    const tareasHoy = (window.agendaData.tareas || []).filter(t => {
        if (t.esRecordatorio) return false;
        if (!t.fecha) return false;
        if (_dFiltro === 'dia') return t.fecha === hoy;
        if (_dFiltro === 'mes') return t.fecha.startsWith(hoy.substring(0, 7));
        if (_dFiltro === 'ano') return t.fecha.startsWith(hoy.substring(0, 4));
        if (_dFiltro === 'semana') {
            const fin = new Date(targetDate); fin.setDate(targetDate.getDate() + 6);
            return t.fecha >= hoy && t.fecha <= _localDateStr(fin);
        }
        return t.fecha === hoy;
    });
    const habitosHoy = (window.agendaData.habitos || []).filter(h => { h._esHabito = true; return !h.archivado && _actAplicaEnRango(h, targetDate, _dFiltro); });
    const recurrentesHoy = (window.agendaData.tareasRecurrentes || []).filter(t => { t._esHabito = false; return _actAplicaEnRango(t, targetDate, _dFiltro); });

    const total = tareasHoy.length + habitosHoy.length + recurrentesHoy.length;
    const _badgeCount = document.getElementById('diario-act-count');
    if (_badgeCount) _badgeCount.textContent = total;

    if (total === 0) {
        container.innerHTML = `
        <div style="background:rgba(15,23,42,0.6);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:40px;text-align:center;">
            <span class="material-symbols-rounded" style="font-size:48px;color:#334155;display:block;margin-bottom:12px;">checklist_rtl</span>
            <p style="color:#475569;font-size:14px;margin:0 0 4px 0;">Sin actividades para hoy</p>
            <p style="color:#334155;font-size:12px;margin:0;">Añade un hábito o tarea</p>
        </div>`;
        return;
    }
    let todosItems = [
        ...habitosHoy.map(h => ({ item: h, tipo: 'habito' })),
        ...recurrentesHoy.map(t => ({ item: t, tipo: 'tareaRecurrente' })),
        ...tareasHoy.map(t => ({ item: t, tipo: 'tarea' }))
    ];
    const ordenGuardado = window.agendaData.diarioOrden || [];
    if (ordenGuardado.length > 0) {
        const ordenMap = {};
        ordenGuardado.forEach((o, i) => { ordenMap[o.id + '|' + o.tipo] = i; });
        todosItems.sort((a, b) => {
            const ia = ordenMap[a.item.id + '|' + a.tipo];
            const ib = ordenMap[b.item.id + '|' + b.tipo];
            const va = ia !== undefined ? ia : 9999;
            const vb = ib !== undefined ? ib : 9999;
            return va - vb;
        });
    }

    const totalItems = todosItems.length;
    container.innerHTML = todosItems.map(({ item, tipo }, idx) => _renderDiarioItem(item, tipo, targetDate, idx, totalItems)).join('');
    setTimeout(() => {
        if (!container) return;
        if (typeof Sortable === 'undefined') {
            if (typeof window._conLibreria === 'function') {
                window._conLibreria('sortable', function () { renderDiario(); });
            }
            return;
        }
        if (container._sortableDiario) { try { container._sortableDiario.destroy(); } catch (e) { } }
        container._sortableDiario = new Sortable(container, {
            animation: 150,
            easing: 'cubic-bezier(0.4,0,0.2,1)',
            ghostClass: 'sortable-ghost',
            dragClass: 'sortable-drag',
            chosenClass: 'sortable-chosen',
            fallbackClass: 'sortable-fallback',
            fallbackOnBody: true,
            swapThreshold: 0.65,
            handle: '.agenda-drag-thumb',
            forceFallback: true,
            fallbackTolerance: 0,
            touchStartThreshold: 3,
            delay: 0,
            delayOnTouchOnly: false,
            onChoose: function () { if (navigator.vibrate) navigator.vibrate(30); },
            onUnchoose: function (evt) {
                evt.item.classList.remove('long-press-active');
            },
            onStart: function (evt) {
                evt.item.classList.add('long-press-ready');
                if (navigator.vibrate) navigator.vibrate(30);
                const rect = evt.item.getBoundingClientRect();
                evt.item.style.width = rect.width + 'px';
                evt.item.style.height = rect.height + 'px';
                setTimeout(() => {
                    const fb = document.querySelector('.sortable-fallback');
                    if (fb) {
                        fb.classList.add('agenda-sortable-card');
                        fb.classList.add('card-input-group');
                        fb.style.width = rect.width + 'px';
                        fb.style.height = rect.height + 'px';
                        fb.style.opacity = '1';
                        fb.style.visibility = 'visible';
                        fb.style.background = 'rgba(15,23,42,0.95)';
                        fb.style.backdropFilter = 'blur(8px)';
                        fb.style.webkitBackdropFilter = 'blur(8px)';
                        fb.style.border = '2px solid rgba(99, 102, 241, 0.5)';
                        fb.style.borderRadius = '12px';
                        fb.style.boxShadow = '0 20px 60px rgba(0,0,0,0.5)';
                        fb.style.transform = 'scale(1.05)';
                        fb.style.transition = 'none';
                        fb.style.cursor = 'grabbing';
                        fb.style.zIndex = '100000';
                    }
                }, 0);
            },
            onEnd: function (evt) {
                evt.item.classList.remove('long-press-active', 'long-press-ready');
                evt.item.style.width = '';
                evt.item.style.height = '';
                document.body.classList.add('drag-ending');
                document.documentElement.classList.add('drag-ending');
                const mainEl = document.querySelector('main');
                const shellContainerEl = document.querySelector('.container');
                if (mainEl) mainEl.classList.add('drag-ending');
                if (shellContainerEl) shellContainerEl.classList.add('drag-ending');
                setTimeout(() => {
                    document.body.classList.remove('drag-ending');
                    document.documentElement.classList.remove('drag-ending');
                    if (mainEl) mainEl.classList.remove('drag-ending');
                    if (shellContainerEl) shellContainerEl.classList.remove('drag-ending');
                }, 100);
                const newOrden = Array.from(container.children).map(el => ({
                    id: el.dataset.dragId,
                    tipo: el.dataset.dragTipo
                })).filter(o => o.id);
                window.agendaData.diarioOrden = newOrden;
                guardarAgendaData();
                setTimeout(() => renderDiario(), 0);
            }
        });
    }, 0);
}


// ── Renders agenda coalescidos y solo de la sección visible ─────────
// Antes cada acción renderizaba todo varias veces en el mismo gesto:
// renderDiario() incluía Hábitos+Tareas y quien lo llamaba solía
// llamar además a renderHabitosSection()/renderTareasSection()
// (crear/editar/borrar recordatorio: Tareas x2 + Hábitos + Diario
// aunque solo se viera RECORDATORIOS), y las secciones ocultas se
// reconstruían enteras igual. Ahora las peticiones de la misma
// acción se funden en un solo rAF, la sección no visible solo se
// marca sucia y se renderiza al entrar en ella (showTab no renderiza
// agenda, así que un MutationObserver sobre la clase .active hace
// de disparador), y cambiar de pestaña TAREAS/RECURRENTES/
// RECORDATORIOS a ráfagas solo renderiza la última vista.
var _AGENDA_SECCIONES = {
    diario: 'agenda-diario',
    habitos: 'agenda-habitos',
    tareas: 'agenda-tareas'
};
var _agendaRenderPendiente = { diario: false, habitos: false, tareas: false };
var _agendaRenderSucio = { diario: true, habitos: true, tareas: true };
var _agendaRenderRaf = null;

function _agendaSeccionVisible(clave) {
    var el = document.getElementById(_AGENDA_SECCIONES[clave]);
    if (!el) return true; // sin DOM aún: el render real ya no-opera
    return el.classList.contains('active');
}
function _flushRenderAgenda() {
    _agendaRenderRaf = null;
    var pendientes = _agendaRenderPendiente;
    _agendaRenderPendiente = { diario: false, habitos: false, tareas: false };
    if (pendientes.diario) {
        if (_agendaSeccionVisible('diario')) { _agendaRenderSucio.diario = false; _renderDiarioReal(); }
        else _agendaRenderSucio.diario = true;
    }
    if (pendientes.habitos) {
        if (_agendaSeccionVisible('habitos')) { _agendaRenderSucio.habitos = false; _renderHabitosSectionReal(); }
        else _agendaRenderSucio.habitos = true;
    }
    if (pendientes.tareas) {
        if (_agendaSeccionVisible('tareas')) { _agendaRenderSucio.tareas = false; _renderTareasSectionReal(); }
        else _agendaRenderSucio.tareas = true;
    }
}
function _pedirRenderAgenda(claves) {
    var hayPendiente = false;
    claves.forEach(function (clave) {
        if (_agendaSeccionVisible(clave)) {
            _agendaRenderPendiente[clave] = true;
            hayPendiente = true;
        } else {
            _agendaRenderSucio[clave] = true;
        }
    });
    if (hayPendiente && !_agendaRenderRaf) {
        _agendaRenderRaf = (typeof requestAnimationFrame === 'function')
            ? requestAnimationFrame(_flushRenderAgenda)
            : setTimeout(_flushRenderAgenda, 0);
    }
}
function _trasRenderAgenda(cb) {
    // Tras el flush ya encolado (los rAF corren en orden de registro).
    if (_agendaRenderRaf && typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(cb);
    } else if (_agendaRenderRaf) {
        setTimeout(cb, 0);
    } else {
        cb();
    }
}
function renderDiario() { _pedirRenderAgenda(['diario', 'habitos', 'tareas']); }
function renderHabitosSection() { _pedirRenderAgenda(['habitos']); }
function renderTareasSection() { _pedirRenderAgenda(['tareas']); }
window._flushRenderAgenda = _flushRenderAgenda;

function _observarSeccionesAgenda() {
    if (window._agendaSeccionesObservadas || typeof MutationObserver === 'undefined') return;
    var observadas = 0;
    Object.keys(_AGENDA_SECCIONES).forEach(function (clave) {
        var el = document.getElementById(_AGENDA_SECCIONES[clave]);
        if (!el) return;
        observadas++;
        new MutationObserver(function () {
            if (el.classList.contains('active') && _agendaRenderSucio[clave]) {
                _pedirRenderAgenda([clave]);
            }
        }).observe(el, { attributes: true, attributeFilter: ['class'] });
    });
    if (observadas) window._agendaSeccionesObservadas = true;
}
_observarSeccionesAgenda();
document.addEventListener('DOMContentLoaded', _observarSeccionesAgenda);

function _getPeriodRange(d, periodType) {
    const date = new Date(d); date.setHours(0, 0, 0, 0);
    let start, end;
    if (periodType === 'semana') {
        const day = (date.getDay() + 6) % 7; // 0=lun
        start = new Date(date); start.setDate(date.getDate() - day);
        end = new Date(start); end.setDate(start.getDate() + 6);
    } else if (periodType === 'mes') {
        start = new Date(date.getFullYear(), date.getMonth(), 1);
        end = new Date(date.getFullYear(), date.getMonth() + 1, 0);
    } else if (periodType === 'dia') {
        start = new Date(date);
        end = new Date(date);
    } else { // anio
        start = new Date(date.getFullYear(), 0, 1);
        end = new Date(date.getFullYear(), 11, 31);
    }
    return { start, end };
}

function _getCompletionsInRange(item, start, end, completadosMap = null) {
    const sStr = _localDateStr(start);
    const eStr = _localDateStr(end);
    if (completadosMap) {
        let count = 0;
        const cur = new Date(start);
        while (cur <= end) {
            count += (completadosMap[_localDateStr(cur)] || 0);
            cur.setDate(cur.getDate() + 1);
        }
        return count;
    }
    return (item.registros || []).filter(r => r.completado && r.fecha >= sStr && r.fecha <= eStr).length;
}

function _actAplicaHoy(item, hoyDate, completadosMap = null) {
    const partes = (item.fechaInicio || '').split('-').map(Number);
    const inicio = (partes[0] && partes[1] && partes[2]) ? new Date(partes[0], partes[1] - 1, partes[2]) : new Date(0);
    inicio.setHours(0, 0, 0, 0);
    if (inicio > hoyDate) return false;
    if (item.fechaFin) {
        const fin = new Date(item.fechaFin); fin.setHours(23, 59, 59, 999);
        if (hoyDate > fin) return false;
    }
    const frec = item.frecuencia || 'todos_dias';
    if (frec === 'todos_dias') return true;
    const diaSemana = (hoyDate.getDay() + 6) % 7; // 0=lun
    if (frec === 'dias_semana') return (item.diasSemana || []).includes(diaSemana);
    if (frec === 'dias_mes') return (item.diasMes || []).includes(hoyDate.getDate());
    if (frec === 'cada_x_dias') {
        const diff = Math.floor((hoyDate - inicio) / 86400000);
        return diff % (item.cadaXDias || 1) === 0;
    }
    if (frec === 'veces_periodo') {
        const dStr = _localDateStr(hoyDate);
        const hoyStr = _localDateStr(new Date());

        const goal = item.vecesPeriodo || 1;
        const per = item.vecesPeriodoPer || 'semana';
        const isPerDia = per === 'dia';

        const doneCountToday = completadosMap ? (completadosMap[dStr] || 0) : (item.registros || []).filter(r => r.fecha === dStr && r.completado === true).length;
        const completadoToday = isPerDia ? (doneCountToday >= goal) : (doneCountToday > 0);

        if (completadoToday) return true; // Si se cumplió el objetivo del día/periodo, cuenta siempre

        const { start, end } = _getPeriodRange(hoyDate, per);
        const doneInPer = _getCompletionsInRange(item, start, end, completadosMap);

        if (doneInPer >= goal) return false; // Objetivo cumplido para el periodo
        if (dStr >= hoyStr) return true; // Hoy o futuro y no se ha cumplido el objetivo: toca

        // Pasado: solo cuenta como "aplica" (naranja si no se hizo) si es obligatorio por falta de tiempo
        const mStart = new Date(start); mStart.setHours(0, 0, 0, 0);
        const mEnd = new Date(end); mEnd.setHours(0, 0, 0, 0);
        const mTarget = new Date(hoyDate); mTarget.setHours(0, 0, 0, 0);
        const daysLeft = Math.round((mEnd - mTarget) / 86400000) + 1;
        const completionsBefore = _getCompletionsInRange(item, mStart, new Date(mTarget.getTime() - 86400000), completadosMap);
        const needed = goal - completionsBefore;
        return daysLeft <= needed;
    }
    return true;
}

function _actAplicaEnRango(item, targetDate, filtro) {
    let rangeStart = new Date(targetDate); rangeStart.setHours(0, 0, 0, 0);
    let rangeEnd = new Date(targetDate); rangeEnd.setHours(23, 59, 59, 999);
    if (filtro === 'mes') {
        rangeStart = new Date(targetDate.getFullYear(), targetDate.getMonth(), 1);
        rangeEnd = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 0); rangeEnd.setHours(23, 59, 59, 999);
    } else if (filtro === 'semana') {
        rangeStart = new Date(targetDate);
        rangeEnd = new Date(targetDate); rangeEnd.setDate(targetDate.getDate() + 6); rangeEnd.setHours(23, 59, 59, 999);
    } else if (filtro === 'ano') {
        rangeStart = new Date(targetDate.getFullYear(), 0, 1);
        rangeEnd = new Date(targetDate.getFullYear(), 11, 31); rangeEnd.setHours(23, 59, 59, 999);
    }
    const ahora = new Date(); ahora.setHours(0, 0, 0, 0);
    const partes = (item.fechaInicio || '').split('-').map(Number);
    const inicio = (partes[0] && partes[1] && partes[2]) ? new Date(partes[0], partes[1] - 1, partes[2]) : null;
    if (!inicio) return false; // sin fechaInicio, no mostrar
    inicio.setHours(0, 0, 0, 0);
    if (inicio > rangeEnd) return false; // empieza después del rango
    if (item.fechaFin) {
        const fin = new Date(item.fechaFin); fin.setHours(23, 59, 59, 999);
        if (rangeStart > fin) return false; // termina antes del rango
    }
    if (filtro === 'dia') return _actAplicaHoy(item, targetDate);
    return true;
}

function _getPrioridadFlag(prioridad, total) {
    if (total <= 1) return '';
    const pct = prioridad / (total - 1); // 0.0 = primero (rojo), 1.0 = último (verde)
    let r, g, b;
    if (pct <= 0.5) {
        const t = pct / 0.5;
        r = Math.round(239 + (245 - 239) * t);
        g = Math.round(68 + (158 - 68) * t);
        b = Math.round(68 + (11 - 68) * t);
    } else {
        const t = (pct - 0.5) / 0.5;
        r = Math.round(245 + (34 - 245) * t);
        g = Math.round(158 + (197 - 158) * t);
        b = Math.round(11 + (94 - 11) * t);
    }
    const flagColor = `rgb(${r},${g},${b})`;
    return `<span class="material-symbols-rounded" style="font-size:13px;color:${flagColor};flex-shrink:0;line-height:1;">flag</span>`;
}

function _renderDiarioItem(item, tipo, viewDate, prioridad, totalItems, extraInfo, fechaChip) {
    const esRecordatorio = tipo === 'tarea' && !!item.esRecordatorio;
    const colores = { habito: '#10b981', tareaRecurrente: '#60a5fa', tarea: esRecordatorio ? '#22d3ee' : '#f59e0b' };
    const labels = { habito: 'Hábito', tareaRecurrente: 'Tarea Recurrente', tarea: esRecordatorio ? 'Recordatorio' : 'Tarea' };
    const labelsMobile = { habito: 'Hábito', tareaRecurrente: 'Recurrente', tarea: esRecordatorio ? 'Recordatorio' : 'Tarea' };
    const c = colores[tipo] || '#64748b';
    const label = labels[tipo] || tipo;
    const labelMobile = labelsMobile[tipo] || tipo;
    const hoy = _localDateStr(new Date());
    const targetDateStr = viewDate ? _localDateStr(viewDate) : (item.fecha || hoy);
    const esFechaFutura = targetDateStr > hoy;
    const viewDateStr = targetDateStr;
    const registroHoy = (item.registros || []).find(r => r.fecha === viewDateStr);
    let estadoTarea = null;
    if (tipo === 'tarea' && !esRecordatorio) {
        const hoyStr = _localDateStr(new Date());
        if (item.estado === 'completada') estadoTarea = 'completada';
        else if (item.estado === 'no_completada') estadoTarea = 'no_completada';
        else if (item.fecha && item.fecha < hoyStr) estadoTarea = 'pendiente';
        else estadoTarea = null;
    }
    const _goalDiario = (tipo === 'habito' && item.frecuencia === 'veces_periodo' && item.vecesPeriodoPer === 'dia') ? (item.vecesPeriodo || 1) : 1;
    const _hechosDiario = (item.registros || []).filter(r => r.fecha === viewDateStr && r.completado === true).length;
    const completado = esRecordatorio ? false : (tipo === 'tarea' ? (estadoTarea === 'completada') : (_hechosDiario >= _goalDiario));
    const fallido = tipo === 'habito' && registroHoy && registroHoy.completado === false && registroHoy.explicit === true;

    const _miniD = tipo === 'habito' ? (item.miniatura || null) : null;
    const catIcono = _miniD?.icono || item.categoria?.icono || (tipo === 'habito' ? 'repeat' : tipo === 'tareaRecurrente' ? 'event_repeat' : (esRecordatorio ? 'notifications_active' : 'task_alt'));
    const catColor = item.categoria?.color || c;
    const _allCatsD = (window.finanzasData?.categorias || []);
    const _catFullD = esRecordatorio ? null : (item.categoriaId ? _allCatsD.find(c => c.id === item.categoriaId)
        : _allCatsD.find(c => c.icon === (item.categoria?.icono || catIcono) && c.color === catColor));
    const _catImgD = _miniD ? (_miniD.iconoImagen || null) : (_catFullD?.iconoImagen || item.categoria?.iconoImagen || null);
    const _catSvgD = _miniD ? (_miniD.svgData || null) : (item.categoria?.svgData || _catFullD?.svgData || null);
    const _thumbBgD = _catImgD ? 'transparent' : _catBgCss(_miniD || _catFullD || { color: catColor, bgGradient: item.categoria?.bgGradient });
    const catMiniaturaD = _catImgD
        ? `<img src="${_catImgD}" style="width:100%;height:100%;object-fit:${esRecordatorio ? 'contain' : 'cover'};display:block;background:transparent;">`
        : (_catSvgD?.vb && _catSvgD?.svg
            ? `<svg viewBox="${window._catSvgVb ? _catSvgVb(_catSvgD) : _catSvgD.vb}" width="${window._catSvgAncho ? _catSvgAncho(_catSvgD,21) : 21}" height="${window._catSvgAlto ? _catSvgAlto(_catSvgD,21) : 21}" style="fill:${_miniD?.iconColor || item.categoria?.iconColor || 'white'};display:block;flex-shrink:0;" xmlns="http://www.w3.org/2000/svg">${_catSvgD.svg}</svg>`
            : `<span class="material-symbols-rounded" style="color:${_miniD?.iconColor || item.categoria?.iconColor || 'white'};font-size:21px;pointer-events:none;">${catIcono}</span>`);

    const itemDesc = (item.nota && String(item.nota).trim())
        ? String(item.nota).trim()
        : ((item.desc && String(item.desc).trim()) ? String(item.desc).trim() : '');

    const _recs = (item.recordatorios && item.recordatorios.length) ? item.recordatorios : (item.hora ? [item.hora] : []);
    const reminderTargetAt = esRecordatorio ? _agendaGetReminderTargetAt(item) : null;
    const timerBadge = (esRecordatorio && reminderTargetAt)
        ? `<span style="color:white;font-size:10px;font-weight:700;background:${reminderTargetAt.getTime() > Date.now() ? '#0891b2' : '#ef4444'};border:1.5px solid ${reminderTargetAt.getTime() > Date.now() ? 'rgba(103,232,249,0.5)' : 'rgba(255,255,255,0.4)'};border-radius:6px;padding:2px 7px;white-space:nowrap;flex-shrink:0;">${_agendaFormatReminderTimer(reminderTargetAt)}</span>`
        : '';
    // Urgencia del chip segun el dia al que pertenece la hora: en
    // recurrentes es la proxima ocurrencia (manana = azul, no rojo aunque
    // hoy ya haya pasado esa hora); rojo solo hoy ya pasada o vencida.
    const fechaChipStr = fechaChip ? _localDateStr(fechaChip) : targetDateStr;
    const _recsOrdenadas = tipo === 'habito' ? [..._recs].sort() : _recs;
    const horasBadges = _recsOrdenadas.map((r, idxAlarma) => {
        const [hh, mm] = r.split(':').map(Number);
        let bg, border;
        if (tipo === 'habito' && idxAlarma < _hechosDiario) {
            // Diario: alarma ya completada hoy (1/3 -> primera verde).
            bg = '#10b981'; border = 'rgba(255,255,255,0.4)';
        } else if (fechaChipStr > hoy) {
            bg = '#1e3a5f'; border = 'rgba(96,165,250,0.4)';
        } else if (completado) {
            bg = 'rgba(100,116,139,0.3)'; border = 'rgba(100,116,139,0.4)';
        } else if (fechaChipStr < hoy) {
            bg = '#ef4444'; border = 'rgba(255,255,255,0.4)';
        } else {
            const ahora = new Date();
            const minutos = hh * 60 + mm - (ahora.getHours() * 60 + ahora.getMinutes());
            if (minutos < 0) { bg = '#ef4444'; border = 'rgba(255,255,255,0.4)'; }
            else if (minutos <= 30) { bg = '#f97316'; border = 'rgba(255,255,255,0.4)'; }
            else { bg = '#1e3a5f'; border = 'rgba(96,165,250,0.4)'; }
        }
        return `<span style="color:white;font-size:10px;font-weight:700;background:${bg};border:1.5px solid ${border};border-radius:6px;padding:2px 7px;white-space:nowrap;flex-shrink:0;">${r}</span>`;
    }).join('');
    const reminderBadges = timerBadge + horasBadges;

    const subitemsStr = (item.subitems && item.subitems.length) ? `<div style="display:flex;flex-direction:column;gap:4px;">${item.subitems.map((s, i) => `<div style="display:inline-flex;align-items:center;gap:6px;"><div style="width:22px;height:22px;border-radius:50%;border:2px solid ${s.completado ? catColor : catColor + '88'};background:${s.completado ? catColor : 'transparent'};display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:all 0.2s;cursor:pointer;" onclick="event.stopPropagation();_tryToggleSubitem(event,'${item.id}','${tipo}',${i},${!s.completado},${esFechaFutura})" ontouchend="event.stopPropagation();">${s.completado ? '<span class="material-symbols-rounded" style="color:white;font-size:13px;">check</span>' : ''}</div><span style="color:${s.completado ? '#475569' : '#cbd5e1'};font-size:12px;text-decoration:${s.completado ? 'line-through' : 'none'};">${s.texto}</span></div>`).join('')}</div>` : '';

    const flagBadge = (!esRecordatorio && prioridad !== undefined && totalItems !== undefined) ? _getPrioridadFlag(prioridad, totalItems) : '';
    const typeBadgeDesktop = esRecordatorio
        ? `<span style="width:22px;height:22px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:transparent;color:${c};border:1.5px solid ${c};font-size:11px;font-weight:900;flex-shrink:0;">R</span>`
        : `<span style="font-size:10px;font-weight:700;padding:2px 8px;border-radius:20px;white-space:nowrap;background:${c}22;color:${c};border:1px solid ${c}55;text-transform:uppercase;">${label}</span>`;
    const typeBadgeMobile = esRecordatorio
        ? `<span style="width:20px;height:20px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:transparent;color:${c};border:1.5px solid ${c};font-size:10px;font-weight:900;flex-shrink:0;">R</span>`
        : `<span style="font-size:10px;font-weight:700;padding:2px 8px;border-radius:20px;white-space:nowrap;background:${c}22;color:${c};border:1px solid ${c}55;text-transform:uppercase;flex-shrink:0;">${labelMobile}</span>`;
    const scopePrefix = viewDate ? 'di' : 'ta';
    const uid = scopePrefix + '_' + item.id + '_' + tipo;
    const descAnyWidth = esRecordatorio ? '1' : '0';
    const descAttrs = descAnyWidth === '1'
        ? 'data-desc-any-width="1"'
        : 'data-desc-any-width="0" data-mobile-only="1"';
    const checkOnclick = esFechaFutura ? '_lockShakeDiario(this)' : ('actToggleCompletado(\'' + item.id + '\',\'' + tipo + '\',this,\'' + viewDateStr + '\')');
    const checkBorder = esFechaFutura ? 'rgba(71,85,105,0.5)' : (tipo === 'tarea' ? (estadoTarea === 'completada' ? '#10b981' : estadoTarea === 'no_completada' ? '#ef4444' : estadoTarea === 'pendiente' ? '#f59e0b' : 'rgba(71,85,105,0.5)') : (completado ? '#10b981' : fallido ? '#ef4444' : 'rgba(71,85,105,0.5)'));
    const checkBg = esFechaFutura ? 'transparent' : (tipo === 'tarea' ? (estadoTarea === 'completada' ? '#10b981' : estadoTarea === 'no_completada' ? '#ef4444' : estadoTarea === 'pendiente' ? 'rgba(245,158,11,0.15)' : 'transparent') : (completado ? '#10b981' : fallido ? '#ef4444' : 'transparent'));
    const checkInner = esFechaFutura
        ? '<span class="material-symbols-rounded" style="color:#64748b;font-size:14px;">lock_clock</span>'
        : (tipo === 'tarea'
            ? (estadoTarea === 'completada' ? '<span class="material-symbols-rounded" style="color:white;font-size:15px;">check</span>'
                : estadoTarea === 'no_completada' ? '<span class="material-symbols-rounded" style="color:white;font-size:15px;">close</span>'
                    : estadoTarea === 'pendiente' ? '<span class="material-symbols-rounded" style="color:#f59e0b;font-size:15px;">schedule</span>' : '')
            : (completado ? '<span class="material-symbols-rounded" style="color:white;font-size:15px;">check</span>' : fallido ? '<span class="material-symbols-rounded" style="color:white;font-size:15px;">close</span>' : ''));
    const checkBtn = esRecordatorio ? '' : ('<button onclick="event.stopPropagation();' + checkOnclick + '" ontouchend="event.stopPropagation();" style="width:30px;height:30px;border-radius:50%;border:2px solid ' + checkBorder + ';background:' + checkBg + ';display:flex;align-items:center;justify-content:center;cursor:pointer;transition:all 0.2s;flex-shrink:0;opacity:1;box-shadow:none;">' + checkInner + '</button>');
    const moreBtn = '<button onclick="event.stopPropagation();_abrirMenuDiarioItem(event,\'' + item.id + '\',\'' + tipo + '\')" ontouchend="event.stopPropagation();" style="background:none;border:none;color:#475569;cursor:pointer;padding:2px;display:flex;align-items:center;border-radius:6px;" onmouseover="this.style.color=\'#94a3b8\'" onmouseout="this.style.color=\'#475569\'"><span class="material-symbols-rounded" style="font-size:18px;">more_vert</span></button>';

    // Recurrente (prototipo aprobado 2026-12-31): fila icono+título+
    // autorenew en círculo+tres puntos+check; fecha azul a todo el ancho;
    // hora/categoría a la izquierda y tag RECURRENTE abajo a la derecha.
    if (tipo === 'tareaRecurrente') {
        const catNombre = item.etiqueta || _catFullD?.name || item.categoria?.nombre || '';
        const catChip = catNombre
            ? `<span style="flex-shrink:0;font-size:10px;font-weight:700;padding:2px 8px;border-radius:20px;white-space:nowrap;background:${catColor}22;color:${catColor};border:1px solid ${catColor}55;">${catNombre}</span>`
            : '';
        return `<div class="card-input-group agenda-sortable-card" data-drag-id="${item.id}" data-drag-tipo="${tipo}" data-desc-any-width="${descAnyWidth}" id="${uid}" style="display:flex;flex-direction:column;background:rgba(15,23,42,0.5);border:1px solid rgba(71,85,105,0.2);border-radius:14px;padding:13px 16px;margin-bottom:8px;transition:all 0.15s;cursor:grab;" oncontextmenu="_diarioLongPress('${uid}',event)" onclick="_diarioToggleDescCard(event,'${uid}')" ontouchend="_diarioToggleDescCard(event,'${uid}')">
            <div style="display:flex;align-items:center;gap:12px;">
                <div class="agenda-drag-thumb" data-drag-handle data-drag-handle-mobile style="width:42px;height:42px;border-radius:12px;background:${_thumbBgD};display:flex;align-items:center;justify-content:center;flex-shrink:0;touch-action:none;user-select:none;cursor:grab;overflow:hidden;">
                    ${catMiniaturaD}
                </div>
                <span style="flex:1;min-width:0;color:${completado ? '#475569' : '#f1f5f9'};font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-decoration:${completado ? 'line-through' : 'none'};">${item.nombre}</span>
                <span style="width:34px;height:34px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:transparent;color:${c};border:1.5px solid ${c};flex-shrink:0;"><span class="material-symbols-rounded" style="font-size:19px;line-height:1;">autorenew</span></span>
                ${moreBtn}
                ${checkBtn}
            </div>
            ${extraInfo ? `<div style="color:#60a5fa;font-size:11px;font-weight:600;margin-top:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${extraInfo}</div>` : ''}
            <div style="display:flex;align-items:center;gap:4px;margin-top:8px;">
                ${reminderBadges}
                ${catChip}
                <span style="margin-left:auto;">${typeBadgeMobile}</span>
            </div>
            ${(itemDesc || subitemsStr) ? `<div id="${uid}_desc" onclick="event.stopPropagation();_diarioToggleDesc('${uid}', event)" ontouchend="event.stopPropagation();_diarioToggleDesc('${uid}', event)" ${descAttrs} style="display:none;margin-top:8px;">${itemDesc ? `<span style="color:#64748b;font-size:11px;font-style:italic;display:block;word-break:break-word;white-space:pre-wrap;">${itemDesc}</span>` : ''}${subitemsStr ? `<div style="margin-top:${itemDesc ? '8px' : '0'};">${subitemsStr}</div>` : ''}</div>` : ''}
        </div>`;
    }

    return `<div class="card-input-group agenda-sortable-card" data-drag-id="${item.id}" data-drag-tipo="${tipo}" data-desc-any-width="${descAnyWidth}" id="${uid}" style="display:flex;flex-direction:column;background:rgba(15,23,42,0.5);border:1px solid rgba(71,85,105,0.2);border-radius:14px;padding:13px 16px;margin-bottom:8px;transition:all 0.15s;cursor:grab;" oncontextmenu="_diarioLongPress('${uid}',event)" onclick="_diarioToggleDescCard(event,'${uid}')" ontouchend="_diarioToggleDescCard(event,'${uid}')">
        <div style="display:flex;align-items:center;gap:12px;">
            <div class="agenda-drag-thumb" data-drag-handle data-drag-handle-mobile style="width:42px;height:42px;border-radius:12px;background:${_thumbBgD};display:flex;align-items:center;justify-content:center;flex-shrink:0;touch-action:none;user-select:none;cursor:grab;overflow:hidden;">
                ${catMiniaturaD}
            </div>
            <div class="diario-item-desktop" style="flex:1;min-width:0;display:flex;flex-direction:column;gap:0;justify-content:center;">
                <div style="display:flex;align-items:center;gap:10px;">
                    <div style="flex:1;min-width:0;">
                        <div style="display:flex;align-items:center;gap:6px;overflow:hidden;">
                            <span style="color:${completado ? '#475569' : '#f1f5f9'};font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-decoration:${completado ? 'line-through' : 'none'};">${item.nombre}</span>
                            ${item.etiqueta ? `<span style="flex-shrink:0;font-size:10px;font-weight:700;padding:1px 7px;border-radius:20px;white-space:nowrap;background:${catColor}22;color:${catColor};border:1px solid ${catColor}55;">${item.etiqueta}</span>` : ''}
                        </div>
                        ${itemDesc && !esRecordatorio ? `<div style="color:#64748b;font-size:11px;font-style:italic;margin-top:2px;word-break:break-word;white-space:pre-wrap;">${itemDesc}</div>` : ''}
                        ${extraInfo ? `<div style="color:#60a5fa;font-size:11px;font-weight:600;margin-top:2px;">${extraInfo}</div>` : ''}
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                        ${flagBadge}
                        ${typeBadgeDesktop}
                        ${reminderBadges ? `<div style="display:flex;gap:4px;flex-wrap:wrap;flex-shrink:0;">${reminderBadges}</div>` : ''}
                        ${moreBtn}
                        ${checkBtn}
                    </div>
                </div>
            </div>
            <div class="diario-item-mobile" style="flex:1;min-width:0;display:none;flex-direction:column;gap:0;" onclick="event.stopPropagation();_diarioToggleDesc('${uid}', event)" ontouchend="event.stopPropagation();_diarioToggleDesc('${uid}', event)">
                <span style="color:${completado ? '#475569' : '#f1f5f9'};font-weight:700;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-decoration:${completado ? 'line-through' : 'none'};cursor:pointer;-webkit-tap-highlight-color:transparent;">${item.nombre}</span>
                ${extraInfo ? `<span style="color:#60a5fa;font-size:11px;font-weight:600;margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${extraInfo}</span>` : ''}
                ${(reminderBadges || item.etiqueta) ? `<div style="display:flex;align-items:center;gap:4px;flex-wrap:nowrap;margin-top:2px;">${reminderBadges}${item.etiqueta ? `<span style="flex-shrink:0;font-size:10px;font-weight:700;padding:1px 7px;border-radius:20px;white-space:nowrap;background:${catColor}22;color:${catColor};border:1px solid ${catColor}55;">${item.etiqueta}</span>` : ''}</div>` : ''}
            </div>
            <div class="diario-item-mobile" style="display:none;align-items:center;gap:6px;flex-shrink:0;">
                ${flagBadge}
                ${typeBadgeMobile}
                ${moreBtn}
                ${checkBtn}
            </div>
        </div>
        ${(itemDesc || (!esRecordatorio && item.subitems && item.subitems.length)) ? `<div id="${uid}_desc" onclick="event.stopPropagation();_diarioToggleDesc('${uid}', event)" ontouchend="event.stopPropagation();_diarioToggleDesc('${uid}', event)" ${descAttrs} style="display:none;margin-top:6px;margin-left:54px;">${itemDesc ? `<span style="color:#64748b;font-size:11px;font-style:italic;display:block;word-break:break-word;white-space:pre-wrap;">${itemDesc}</span>` : ''}${!esRecordatorio && subitemsStr ? `<div style="margin-top:${itemDesc ? '8px' : '0'};">${subitemsStr}</div>` : ''}</div>` : ''}
        ${!esRecordatorio && subitemsStr ? `<div class="diario-item-desktop" style="margin-top:16px;margin-left:32px;">${subitemsStr}</div>` : ''}
    </div>`;
}

function _abrirMenuDiarioItem(e, id, tipo) {
    e.stopPropagation();
    const prev = document.getElementById('_diarioMenu');
    if (prev) { prev.remove(); return; }
    const arr = tipo === 'habito'
        ? (window.agendaData.habitos || [])
        : (tipo === 'tareaRecurrente' ? (window.agendaData.tareasRecurrentes || []) : (window.agendaData.tareas || []));
    const item = arr.find(x => x.id === id);
    const esRecordatorio = tipo === 'tarea' && !!item?.esRecordatorio;
    const colores = { habito: '#10b981', tareaRecurrente: '#60a5fa', tarea: esRecordatorio ? '#22d3ee' : '#f59e0b' };
    const labels = { habito: 'Hábito', tareaRecurrente: 'Recurrente', tarea: esRecordatorio ? 'Recordatorio' : 'Tarea' };
    const c = colores[tipo] || '#64748b';
    const label = labels[tipo] || tipo;
    const menu = document.createElement('div');
    menu.id = '_diarioMenu';
    const rect = e.currentTarget.getBoundingClientRect();
    menu.style.cssText = `position:fixed;z-index:19999;top:${rect.bottom + 6}px;right:${window.innerWidth - rect.right}px;background:linear-gradient(135deg,#0f172a,#1e293b);border:1px solid rgba(71,85,105,0.4);border-radius:16px;padding:8px;min-width:180px;box-shadow:0 20px 60px rgba(0,0,0,0.7);animation:_fadeInMenu 0.15s ease;`;
    menu.innerHTML = `
        <style>@keyframes _fadeInMenu{from{opacity:0;translateY(-6px)}to{opacity:1;translateY(0)}}</style>
        <div style="padding:6px 10px 8px;border-bottom:1px solid rgba(71,85,105,0.25);margin-bottom:6px;">
            <span style="font-size:10px;font-weight:700;color:${c};text-transform:uppercase;letter-spacing:0.08em;">${label}</span>
        </div>
        <button onclick="_diarioMenuAccion('editar','${id}','${tipo}')" style="width:100%;display:flex;align-items:center;gap:10px;background:none;border:none;padding:9px 10px;border-radius:10px;cursor:pointer;color:#94a3b8;font-size:13px;font-weight:600;" onmouseover="this.style.background='rgba(100,116,139,0.15)'" onmouseout="this.style.background='none'">
            <span class="material-symbols-rounded" style="font-size:18px;color:#64748b;">edit</span> Editar
        </button>
        ${tipo === 'habito' ? `<button onclick="_diarioMenuAccion('ver_habito','${id}','${tipo}')" style="width:100%;display:flex;align-items:center;gap:10px;background:none;border:none;padding:9px 10px;border-radius:10px;cursor:pointer;color:#94a3b8;font-size:13px;font-weight:600;" onmouseover="this.style.background='rgba(100,116,139,0.15)'" onmouseout="this.style.background='none'">
            <span class="material-symbols-rounded" style="font-size:18px;color:#64748b;">bar_chart</span> Estadísticas
        </button>` : ''}
        ${tipo !== 'habito' ? `<button onclick="_diarioMenuAccion('duplicar','${id}','${tipo}')" style="width:100%;display:flex;align-items:center;gap:10px;background:none;border:none;padding:9px 10px;border-radius:10px;cursor:pointer;color:#94a3b8;font-size:13px;font-weight:600;" onmouseover="this.style.background='rgba(100,116,139,0.15)'" onmouseout="this.style.background='none'">
            <span class="material-symbols-rounded" style="font-size:18px;color:#64748b;">content_copy</span> Duplicar
        </button>` : ''}
        <button onclick="_diarioMenuAccion('eliminar','${id}','${tipo}')" style="width:100%;display:flex;align-items:center;gap:10px;background:none;border:none;padding:9px 10px;border-radius:10px;cursor:pointer;color:#fca5a5;font-size:13px;font-weight:600;" onmouseover="this.style.background='rgba(239,68,68,0.15)'" onmouseout="this.style.background='none'">
            <span class="material-symbols-rounded" style="font-size:18px;color:#ef4444;">delete</span> Eliminar
        </button>`;
    document.body.appendChild(menu);
    requestAnimationFrame(() => {
        const mr = menu.getBoundingClientRect();
        if (mr.bottom > window.innerHeight - 8) menu.style.top = (rect.top - mr.height - 6) + 'px';
    });
    setTimeout(() => document.addEventListener('click', _cerrarMenuDiario, { once: true }), 0);
}

function _cerrarMenuDiario() {
    const m = document.getElementById('_diarioMenu');
    if (m) m.remove();
}

function _diarioMenuAccion(accion, id, tipo) {
    _cerrarMenuDiario();
    if (accion === 'eliminar') {
        actEliminarDiario(id, tipo);
    } else if (accion === 'editar') {
        if (tipo === 'habito') {
            abrirEditarHabito(id);
        } else {
            abrirEditarTarea(id, tipo);
        }
    } else if (accion === 'ver_habito') {
        if (typeof abrirEstadisticasHabito === 'function') abrirEstadisticasHabito(id);
    } else if (accion === 'duplicar') {
        _duplicarTareaAgenda(id, tipo);
    }
}

function _duplicarTareaAgenda(id, tipo) {
    if (typeof _agendaPushUndo === 'function') _agendaPushUndo();
    const listKey = tipo === 'tareaRecurrente' ? 'tareasRecurrentes' : 'tareas';
    const arr = window.agendaData[listKey] || [];
    const orig = arr.find(x => x.id === id);
    if (!orig) return;
    const copia = JSON.parse(JSON.stringify(orig));
    copia.id = 'act_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    const idx = arr.findIndex(x => x.id === id);
    arr.splice(idx + 1, 0, copia);
    window.agendaData[listKey] = arr;
    guardarAgendaData();
    if (navigator.vibrate) navigator.vibrate(15);
    if (typeof renderTareasSection === 'function') renderTareasSection();
    if (typeof renderDiario === 'function') renderDiario();
}

function _renderPreservandoDesc() {
    const abiertos = new Set();
    document.querySelectorAll('[id$="_desc"]').forEach(el => {
        if (el.style.display !== 'none' && el.style.display !== '') abiertos.add(el.id);
    });
    if (typeof renderDiario === 'function') renderDiario();
    if (typeof renderTareasSection === 'function') renderTareasSection();
    _trasRenderAgenda(function () {
        abiertos.forEach(id => { const el = document.getElementById(id); if (el) el.style.display = 'block'; });
    });
}

function actToggleCompletado(id, tipo, btnEl, fechaStr) {
    if (btnEl) {
        btnEl.style.transition = 'transform 0.15s cubic-bezier(0.34,1.56,0.64,1)';
        btnEl.style.transform = 'scale(1.25)';
        setTimeout(() => { btnEl.style.transform = 'scale(1)'; }, 200);
    }
    const hoy = fechaStr || _localDateStr(new Date());
    const _HITOS = [1, 7, 15, 30, 60, 100, 200, 365];

    if (tipo === 'tarea') {
        const t = window.agendaData.tareas.find(x => x.id === id);
        if (!t) return;
        const estadoActual = t.estado || null;
        if (estadoActual === null || estadoActual === 'pendiente') {
            if (t.subitems && t.subitems.length > 0) {
                const pendientes = t.subitems.filter(s => !s.completado).length;
                if (pendientes > 0) {
                    if (btnEl) {
                        btnEl.style.transition = 'transform 0.1s';
                        btnEl.style.transform = 'scale(0.85)';
                        setTimeout(() => { btnEl.style.transform = 'scale(1.1)'; }, 100);
                        setTimeout(() => { btnEl.style.transform = 'scale(1)'; }, 200);
                        btnEl.style.borderColor = '#ef4444';
                        setTimeout(() => { btnEl.style.borderColor = 'rgba(71,85,105,0.5)'; }, 800);
                    }
                    if (navigator.vibrate) navigator.vibrate([30, 30, 30]);
                    return;
                }
            }
            t.estado = 'completada';
            t.completada = true;
            if (navigator.vibrate) navigator.vibrate([40, 30, 80]);
            if (typeof _playPopSound === 'function') _playPopSound();
        } else if (estadoActual === 'completada') {
            t.estado = 'no_completada';
            t.completada = false;
        } else {
            t.estado = null;
            t.completada = false;
        }
        guardarAgendaData();
        _renderPreservandoDesc(); renderHabitosSection();
        return;
    }

    const arr = tipo === 'habito' ? window.agendaData.habitos : window.agendaData.tareasRecurrentes;
    const item = arr.find(x => x.id === id);
    if (!item) return;

    const rachaAntes = typeof _calcRachaHabito === 'function' ? _calcRachaHabito(item) : 0;
    if (!item.registros) item.registros = [];
    const idx = item.registros.findIndex(r => r.fecha === hoy);
    let marcandoCompletado = false;
    let marcandoFallido = false;
    if (tipo === 'habito') {
        // Ciclo 3 estados: sin registro → verde → rojo → sin registro
        const _goalToggle = (item.frecuencia === 'veces_periodo' && item.vecesPeriodoPer === 'dia') ? (item.vecesPeriodo || 1) : 1;
        const _hechosToggle = item.registros.filter(r => r.fecha === hoy && r.completado === true).length;
        if (_goalToggle > 1) {
            if (_hechosToggle < _goalToggle) {
                item.registros.push({ fecha: hoy, completado: true });
                marcandoCompletado = (_hechosToggle + 1 >= _goalToggle);
            } else {
                item.registros = item.registros.filter(r => r.fecha !== hoy);
            }
        } else if (idx < 0) {
            item.registros.push({ fecha: hoy, completado: true });
            marcandoCompletado = true;
        } else {
            const reg = item.registros[idx];
            if (reg.completado === true) {
                reg.completado = false; reg.explicit = true;
                marcandoFallido = true;
            } else if (reg.completado === false && reg.explicit) {
                item.registros.splice(idx, 1);
            }
        }
    } else {
        marcandoCompletado = idx < 0 || !item.registros[idx].completado;
        if (idx >= 0) item.registros[idx].completado = !item.registros[idx].completado;
        else item.registros.push({ fecha: hoy, completado: true });
    }
    const rachaDespues = typeof _calcRachaHabito === 'function' ? _calcRachaHabito(item) : 0;
    if (marcandoCompletado && navigator.vibrate) navigator.vibrate([40, 30, 80]);
    if (btnEl) {
        if (marcandoCompletado) {
            btnEl.style.background = '#10b981';
            btnEl.style.borderColor = '#10b981';
            btnEl.innerHTML = '<span class="material-symbols-rounded" style="color:white;font-size:16px;">check</span>';
            _animarCheckCompletado(btnEl);
        } else if (marcandoFallido) {
            btnEl.style.background = '#ef4444';
            btnEl.style.borderColor = '#ef4444';
            btnEl.innerHTML = '<span class="material-symbols-rounded" style="color:white;font-size:16px;">close</span>';
        } else {
            btnEl.style.background = 'transparent';
            btnEl.style.borderColor = 'rgba(71,85,105,0.5)';
            btnEl.innerHTML = '';
        }
    }
    const hitoAlcanzado = marcandoCompletado && _HITOS.includes(rachaDespues) && rachaDespues > rachaAntes ? rachaDespues : null;
    if (marcandoCompletado && (tipo !== 'habito' || !hitoAlcanzado) && typeof _playPopSound === 'function') _playPopSound();
    if (tipo === 'habito' && hitoAlcanzado && typeof mostrarCelebracionRacha === 'function') {
        setTimeout(() => mostrarCelebracionRacha(rachaDespues, (window._MEDALLAS_RACHA || {})[hitoAlcanzado] || (window._MEDALLAS_RACHA || {})[1], item.nombre), 50);
    }
    const _trabajoPesado = () => { guardarAgendaData(); _renderPreservandoDesc(); renderHabitosSection(); };
    if (tipo === 'habito' && hitoAlcanzado) {
        _diferirTrasCelebracion(_trabajoPesado, {
            tipo: 'registro', habitoId: id, fecha: hoy, cantidad: 1
        });
    } else {
        _trabajoPesado();
    }
}

function _tryToggleSubitem(event, itemId, tipo, subIdx, checked, esFutura) {
    if (esFutura) { _lockShakeDiario(event.currentTarget); return; }
    actToggleSubitem(itemId, tipo, subIdx, checked);
}

function actToggleSubitem(itemId, tipo, subIdx, checked) {
    let item;
    if (tipo === 'tarea') item = window.agendaData.tareas.find(x => x.id === itemId);
    else if (tipo === 'habito') item = window.agendaData.habitos.find(x => x.id === itemId);
    else item = window.agendaData.tareasRecurrentes.find(x => x.id === itemId);
    if (item && item.subitems && item.subitems[subIdx] != null) {
        item.subitems[subIdx].completado = checked;
        if (tipo === 'tarea' && checked && item.subitems.length > 0) {
            const todosCompletados = item.subitems.every(s => s.completado);
            if (todosCompletados) {
                item.estado = 'completada';
                item.completada = true;
                if (navigator.vibrate) navigator.vibrate([30, 50, 60]);
            }
        }
        if (tipo === 'tareaRecurrente' && checked && item.subitems.length > 0) {
            const todosCompletados = item.subitems.every(s => s.completado);
            if (todosCompletados) {
                const hoy = _localDateStr(new Date());
                if (!item.registros) item.registros = [];
                const reg = item.registros.find(r => r.fecha === hoy);
                if (reg) reg.completado = true;
                else item.registros.push({ fecha: hoy, completado: true });
                if (navigator.vibrate) navigator.vibrate([30, 50, 60]);
            }
        }
        if (tipo === 'tareaRecurrente' && !checked) {
            const hoy = _localDateStr(new Date());
            if (item.registros) {
                const reg = item.registros.find(r => r.fecha === hoy);
                if (reg) reg.completado = false;
            }
        }
        if (tipo === 'tarea' && !checked && item.estado === 'completada') {
            item.estado = null;
            item.completada = false;
        }

        const _celebraSubitems = tipo === 'habito' && checked && item.subitems.length > 0 &&
            item.subitems.every(s => s.completado) &&
            typeof mostrarCelebracionRacha === 'function' && typeof _calcRachaHabito === 'function';
        if (_celebraSubitems) {
            const racha = _calcRachaHabito(item);
            const _HITOS = [365, 200, 100, 60, 30, 15, 7, 1];
            const hitoMedalla = _HITOS.find(h => racha >= h) || 1;
            setTimeout(() => mostrarCelebracionRacha(racha || 1, (window._MEDALLAS_RACHA || {})[hitoMedalla] || (window._MEDALLAS_RACHA || {})[1], item.nombre), 300);
            _diferirTrasCelebracion(() => { guardarAgendaData(); _renderPreservandoDesc(); }, {
                tipo: 'subitem', habitoId: itemId, subIdx: subIdx, completado: checked
            });
        } else {
            guardarAgendaData();
            _renderPreservandoDesc();
        }
    }
}
window._agendaUndoStack = [];
// Presupuesto de memoria del historial de agenda: no retener más de ~30 MB
// de copias serializadas (antes eran 30 copias sin límite de tamaño).
// Se conservan los pasos más recientes y al menos el último.
var _AGENDA_UNDO_MAX_BYTES = 30 * 1024 * 1024;
var _AGENDA_UNDO_MAX_PASOS = 30;

function _agendaPushUndo() {
    window._agendaUndoStack.push(JSON.stringify(window.agendaData));
    while (window._agendaUndoStack.length > _AGENDA_UNDO_MAX_PASOS) window._agendaUndoStack.shift();
    var totalBytes = 0;
    window._agendaUndoStack.forEach(function(entrada) { totalBytes += entrada ? entrada.length : 0; });
    while (totalBytes > _AGENDA_UNDO_MAX_BYTES && window._agendaUndoStack.length > 1) {
        var soltada = window._agendaUndoStack.shift();
        totalBytes -= soltada ? soltada.length : 0;
    }
    _agendaActualizarBtnUndo();
}

function _agendaActualizarBtnUndo() {
    if (typeof _undoActualizarBtnSnapshots === 'function') {
        _undoActualizarBtnSnapshots();
    } else {
        const tiene = window._agendaUndoStack.length > 0;
        ['btnUndo', 'btnUndoMobile'].forEach(function (bid) {
            const btn = document.getElementById(bid);
            if (!btn) return;
            btn.disabled = !tiene;
            btn.style.opacity = tiene ? '1' : '0.4';
            btn.style.cursor = tiene ? 'pointer' : 'not-allowed';
        });
    }
}

function _agendaUndoRestore() {
    if (window._agendaUndoStack.length === 0) return false;
    const prev = window._agendaUndoStack.pop();
    window.agendaData = JSON.parse(prev);
    guardarAgendaData();
    renderDiario();
    renderHabitosSection();
    renderTareasSection();
    _agendaActualizarBtnUndo();
    return true;
}

function actEliminarDiario(id, tipo) {
    _agendaPushUndo();

    if (tipo === 'tarea') {
        window.agendaData.tareas = window.agendaData.tareas.filter(x => x.id !== id);
    } else if (tipo === 'habito') {
        window.agendaData.habitos = window.agendaData.habitos.filter(x => x.id !== id);
    } else {
        window.agendaData.tareasRecurrentes = window.agendaData.tareasRecurrentes.filter(x => x.id !== id);
    }
    guardarAgendaData();
    renderDiario();
    renderHabitosSection();
    renderTareasSection();
}
document.addEventListener('DOMContentLoaded', function () {
    const diarioSection = document.getElementById('agenda-diario');
    if (diarioSection) {
        const inner = diarioSection.querySelector('.space-y-6');
        if (inner) {
            const hdr = document.createElement('div');
            hdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;';
            const hoy = new Date();
            const fechaStr = hoy.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
            const fechaUpper = fechaStr.charAt(0).toUpperCase() + fechaStr.slice(1).toUpperCase();
            hdr.innerHTML = `<div id="diarioFechaHeader" class="op-date-header" style="margin-bottom:0;">${fechaUpper}</div>`;
            const placeholder = inner.querySelector('div[style*="padding:40px"]');
            if (placeholder) {
                const contenidoDiv = document.createElement('div');
                contenidoDiv.id = 'diarioContenido';
                placeholder.parentNode.replaceChild(contenidoDiv, placeholder);
                inner.insertBefore(hdr, contenidoDiv);
            } else {
                inner.insertAdjacentHTML('beforeend', `<div id="diarioFechaHeader" class="op-date-header" style="margin-bottom:12px;">${fechaUpper}</div><div id="diarioContenido"></div>`);
            }
        }
    }
    window._nuevaCatModo = 'euro';
    renderDiario();
    renderHabitosSection();
    renderTareasSection();
});

window._estHabitoCalMes = new Date().getMonth();
window._estHabitoCalAnio = new Date().getFullYear();
window._estHabitoGraficoVista = 'mes'; // 'semana','mes','anio'

function abrirEstadisticasHabito(id) {
    const habito = (window.agendaData.habitos || []).find(h => h.id === id);
    if (!habito) return;
    window._estHabitoActual = id;
    window._estHabitoCalMes = new Date().getMonth();
    window._estHabitoCalAnio = new Date().getFullYear();
    window._estHabitoGraficoVista = 'mes';
    const _miniEst = habito.miniatura || null;
    const color = _miniEst?.color || habito.categoria?.color || '#10b981';
    const icono = _miniEst?.icono || habito.categoria?.icono || 'repeat';
    const _allCatsEst = (window.finanzasData?.categorias || []);
    const _catFullEst = habito.categoriaId ? _allCatsEst.find(c => c.id === habito.categoriaId)
        : _allCatsEst.find(c => c.icon === (habito.categoria?.icono || 'repeat') && c.color === (habito.categoria?.color || '#10b981'));
    const _catSvgEst = _miniEst ? (_miniEst.svgData || null) : (habito.categoria?.svgData || _catFullEst?.svgData || null);
    const _catImgEst = _miniEst ? (_miniEst.iconoImagen || null) : (_catFullEst?.iconoImagen || habito.categoria?.iconoImagen || null);
    const iconoBg = document.getElementById('estHabitoIconoBg');
    const iconoEl = document.getElementById('estHabitoIcono');

    // Limpieza de estados previos
    const prevSvg = iconoBg.querySelector('.__svg_icon_est');
    if (prevSvg) prevSvg.remove();
    const prevImg = iconoBg.querySelector('.__img_icon_est');
    if (prevImg) prevImg.remove();

    if (_catImgEst) {
        iconoBg.style.setProperty('background', 'transparent', 'important');
        iconoBg.style.setProperty('border', 'none', 'important');
        iconoBg.style.overflow = 'hidden';
        iconoEl.style.display = 'none';
        const imgEl = document.createElement('img');
        imgEl.src = _catImgEst;
        imgEl.classList.add('__img_icon_est');
        imgEl.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;border-radius:inherit;';
        iconoBg.appendChild(imgEl);
    } else if (_catSvgEst?.vb && _catSvgEst?.svg) {
        iconoBg.style.background = _catBgCss(_miniEst || _catFullEst || { color: color, bgGradient: habito.categoria?.bgGradient });
        iconoBg.style.border = `1.5px solid ${color}`;
        iconoBg.style.overflow = 'visible';
        iconoEl.style.display = 'none';
        const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svgEl.setAttribute('viewBox', window._catSvgVb ? _catSvgVb(_catSvgEst) : _catSvgEst.vb);
        svgEl.setAttribute('width', window._catSvgAncho ? _catSvgAncho(_catSvgEst,20) : '20');
        svgEl.setAttribute('height', window._catSvgAlto ? _catSvgAlto(_catSvgEst,20) : '20');
        svgEl.style.cssText = 'color:' + ((_miniEst && _miniEst.iconColor) || (_catFullEst && _catFullEst.iconColor) || habito.categoria?.iconColor || 'white') + ';fill:' + ((_miniEst && _miniEst.iconColor) || (_catFullEst && _catFullEst.iconColor) || habito.categoria?.iconColor || 'white') + ';display:block;flex-shrink:0;';
        svgEl.classList.add('__svg_icon_est');
        svgEl.innerHTML = _catSvgEst.svg;
        iconoBg.appendChild(svgEl);
    } else {
        iconoBg.style.background = _catBgCss(_miniEst || _catFullEst || { color: color, bgGradient: habito.categoria?.bgGradient });
        iconoBg.style.border = `1.5px solid ${color}`;
        iconoBg.style.overflow = 'visible';
        iconoEl.style.display = '';
        iconoEl.style.color = (_miniEst && _miniEst.iconColor) || 'white';
        iconoEl.textContent = icono;
    }
    document.getElementById('estHabitoNombre').textContent = habito.nombre;
    document.getElementById('estHabitoFrec').textContent = _getFrecuenciaLabel(habito);

    _renderEstadisticasContenido(habito);

    const modal = document.getElementById('modalEstadisticasHabito');
    modal.style.display = 'flex';
}

function cerrarEstadisticasHabito() {
    document.getElementById('modalEstadisticasHabito').style.display = 'none';
    window._estHabitoActual = null;
}

function _renderEstadisticasContenido(habito) {
    const color = '#3b82f6';
    const registros = habito.registros || [];
    const completadosMap = _getCompletadosMap(registros);
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const hoyStr = _localDateStr(hoy);
    let puntaje = 0;
    Object.values(completadosMap).forEach(v => puntaje += v);
    const _fiStr = habito.fechaInicio || habito.creadoEn || '';
    const _fiParts = _fiStr.split('-');
    const inicio = _fiParts.length === 3 ? new Date(+_fiParts[0], +_fiParts[1] - 1, +_fiParts[2]) : new Date(_fiStr);
    inicio.setHours(0, 0, 0, 0);
    const fin = habito.fechaFin ? new Date(habito.fechaFin) : new Date(inicio);
    if (!habito.fechaFin) fin.setFullYear(fin.getFullYear() + 1);
    const totalSemanas = Math.max(1, Math.ceil((fin - inicio) / (7 * 86400000)));
    const semanasTransc = Math.max(0, Math.ceil((hoy - inicio) / (7 * 86400000)));
    const pctProgreso = Math.min(100, Math.round((semanasTransc / totalSemanas) * 100));
    const inicioStr = inicio.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit' });
    const finStr = fin.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit' });
    const rachaActual = _calcRachaHabito(habito);
    let mejorRacha = 0, rachaTemp = 0;
    for (let i = 0; i < 730; i++) {
        const d = new Date(hoy); d.setDate(d.getDate() - i);
        if (!_actAplicaHoy(habito, d, completadosMap)) continue;
        const goal = habito.frecuencia === 'veces_periodo' && habito.vecesPeriodoPer === 'dia' ? (habito.vecesPeriodo || 1) : 1;
        if ((completadosMap[_localDateStr(d)] || 0) >= goal) { rachaTemp++; mejorRacha = Math.max(mejorRacha, rachaTemp); }
        else rachaTemp = 0;
    }
    const rachaActualSem = Math.floor(rachaActual / 7);
    const mejorRachaSem = Math.floor(mejorRacha / 7);
    const ahora = new Date();
    const lunes = new Date(ahora); lunes.setDate(ahora.getDate() - ((ahora.getDay() + 6) % 7)); lunes.setHours(0, 0, 0, 0);
    const primMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
    const primAnio = new Date(ahora.getFullYear(), 0, 1);
    let vecSemana = 0, vecMes = 0, vecAnio = 0, vecTotal = puntaje;
    Object.keys(completadosMap).forEach(f => {
        const count = completadosMap[f];
        const d = new Date(f + 'T00:00:00');
        if (d >= lunes) vecSemana += count;
        if (d >= primMes) vecMes += count;
        if (d >= primAnio) vecAnio += count;
    });
    const calHtml = _renderCalendarioEst(habito, completadosMap, color);
    const grafHtml = _renderGraficoEst(habito, completadosMap, color);
    const donutHtml = _renderDonutEst(habito, completadosMap, color);
    const desafiosHtml = _renderDesafiosRacha(rachaActual, color);
    const arcR = 54, arcCirc = 2 * Math.PI * arcR;
    const arcPct = Math.min(1, puntaje / Math.max(1, puntaje + 10));
    const arcDash = arcCirc * arcPct;

    const isDesktop = window.innerWidth >= 769;

    document.getElementById('estHabitoContenido').innerHTML = `
    <div id="estHabitoContenidoGrid" style="display:flex;flex-direction:column;gap:10px;">

    ${isDesktop ? `
    <!-- FILA 1: Puntaje + Racha + Veces logrado -->
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;">

        <!-- Puntaje -->
        <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:16px;display:flex;flex-direction:column;align-items:center;">
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:10px;align-self:flex-start;">
                <span class="material-symbols-rounded" style="color:#f59e0b;font-size:16px;">emoji_events</span>
                <span style="color:#94a3b8;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Puntaje del hábito</span>
            </div>
            <svg width="110" height="110" viewBox="0 0 140 140" style="display:block;margin:0 auto;">
                <circle cx="70" cy="70" r="${arcR}" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="10"/>
                <circle cx="70" cy="70" r="${arcR}" fill="none" stroke="${color}" stroke-width="10"
                    stroke-dasharray="${arcDash} ${arcCirc}" stroke-dashoffset="${arcCirc * 0.25}"
                    stroke-linecap="round" transform="rotate(-90 70 70)"/>
                <text x="70" y="76" text-anchor="middle" fill="white" font-size="28" font-weight="800">${puntaje}</text>
            </svg>
        </div>

        <!-- Racha -->
        <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:16px;">
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:16px;">
                <span class="material-symbols-rounded" style="color:#f97316;font-size:16px;">local_fire_department</span>
                <span style="color:#94a3b8;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Racha</span>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <div style="text-align:center;display:flex;flex-direction:column;justify-content:center;">
                    <div style="color:#64748b;font-size:10px;font-weight:600;margin-bottom:6px;">Actual</div>
                    <div style="color:white;font-size:22px;font-weight:800;">${rachaActualSem} <span style="font-size:11px;color:#64748b;">SEMANAS</span></div>
                    <div style="color:#475569;font-size:11px;margin-top:2px;">${rachaActual} días</div>
                </div>
                <div style="text-align:center;border-left:1px solid rgba(255,255,255,0.07);display:flex;flex-direction:column;justify-content:center;">
                    <div style="color:#64748b;font-size:10px;font-weight:600;margin-bottom:6px;">Mejor</div>
                    <div style="color:${color};font-size:22px;font-weight:800;">${mejorRachaSem} <span style="font-size:11px;color:#64748b;">SEMANAS</span></div>
                    <div style="color:#475569;font-size:11px;margin-top:2px;">${mejorRacha} días</div>
                </div>
            </div>
        </div>

        <!-- Veces logrado -->
        <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:16px;">
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:12px;">
                <span class="material-symbols-rounded" style="color:#10b981;font-size:16px;">schedule</span>
                <span style="color:#94a3b8;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Veces logrado</span>
            </div>
            ${[['Esta semana', vecSemana], ['Este mes', vecMes], ['Este año', vecAnio], ['Total', vecTotal]].map(([label, val]) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.05);">
                <span style="color:#94a3b8;font-size:13px;">${label}</span>
                <span style="color:${val > 0 ? color : '#475569'};font-size:15px;font-weight:800;">${val}</span>
            </div>`).join('')}
        </div>
    </div>

    <!-- FILA 2: Progreso full width -->
    <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:16px;">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:10px;">
            <span class="material-symbols-rounded" style="color:#60a5fa;font-size:16px;">flag</span>
            <span style="color:#94a3b8;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Progreso</span>
        </div>
        <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
            <span style="color:#64748b;font-size:10px;">Inicio</span>
            <span style="color:${color};font-size:14px;font-weight:800;">${semanasTransc}/${totalSemanas} SEMANAS</span>
            <span style="color:#64748b;font-size:10px;">Fin</span>
        </div>
        <div style="background:rgba(255,255,255,0.07);border-radius:99px;height:10px;overflow:hidden;margin-bottom:6px;">
            <div style="height:100%;width:${pctProgreso}%;background:linear-gradient(90deg,${color},${color}cc);border-radius:99px;transition:width 0.4s;"></div>
        </div>
        <div style="display:flex;justify-content:space-between;">
            <span style="color:#475569;font-size:11px;">${inicioStr}</span>
            <span style="color:#475569;font-size:11px;">${finStr}</span>
        </div>
    </div>

    <!-- FILA 3: Calendario + Gráfico + Donut -->
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;align-items:start;">
        ${calHtml.replace('margin-bottom:12px', 'margin-bottom:0')}
        ${grafHtml.replace('margin-bottom:12px', 'margin-bottom:0')}
        ${donutHtml.replace('margin-bottom:12px', 'margin-bottom:0')}
    </div>

    <!-- FILA 4: Desafíos de racha full width -->
    ${desafiosHtml}

    ` : `
    <!-- MÓVIL: layout original en columna -->
    <!-- Puntaje -->
    <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:10px;margin-bottom:8px;text-align:center;">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px;">
            <span class="material-symbols-rounded" style="color:#f59e0b;font-size:16px;">emoji_events</span>
            <span style="color:#94a3b8;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Puntaje del hábito</span>
        </div>
        <svg width="100" height="100" viewBox="0 0 140 140" style="display:block;margin:0 auto;">
            <circle cx="70" cy="70" r="${arcR}" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="10"/>
            <circle cx="70" cy="70" r="${arcR}" fill="none" stroke="${color}" stroke-width="10"
                stroke-dasharray="${arcDash} ${arcCirc}" stroke-dashoffset="${arcCirc * 0.25}"
                stroke-linecap="round" transform="rotate(-90 70 70)"/>
            <text x="70" y="76" text-anchor="middle" fill="white" font-size="28" font-weight="800">${puntaje}</text>
        </svg>
    </div>
    <!-- Progreso -->
    <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:10px;margin-bottom:8px;">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px;">
            <span class="material-symbols-rounded" style="color:#60a5fa;font-size:16px;">flag</span>
            <span style="color:#94a3b8;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Progreso</span>
        </div>
        <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
            <span style="color:#64748b;font-size:10px;">Inicio</span>
            <span style="color:${color};font-size:13px;font-weight:800;">${semanasTransc}/${totalSemanas} SEMANAS</span>
            <span style="color:#64748b;font-size:10px;">Fin</span>
        </div>
        <div style="background:rgba(255,255,255,0.07);border-radius:99px;height:8px;overflow:hidden;margin-bottom:4px;">
            <div style="height:100%;width:${pctProgreso}%;background:linear-gradient(90deg,${color},${color}cc);border-radius:99px;transition:width 0.4s;"></div>
        </div>
        <div style="display:flex;justify-content:space-between;">
            <span style="color:#475569;font-size:10px;">${inicioStr}</span>
            <span style="color:#475569;font-size:10px;">${finStr}</span>
        </div>
    </div>
    <!-- Racha -->
    <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:10px;margin-bottom:8px;">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px;">
            <span class="material-symbols-rounded" style="color:#f97316;font-size:16px;">local_fire_department</span>
            <span style="color:#94a3b8;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Racha</span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div style="text-align:center;">
                <div style="color:#64748b;font-size:10px;font-weight:600;margin-bottom:4px;">Actual</div>
                <div style="color:white;font-size:18px;font-weight:800;">${rachaActualSem} <span style="font-size:11px;color:#64748b;">SEMANAS</span></div>
                <div style="color:#475569;font-size:10px;">${rachaActual} días</div>
            </div>
            <div style="text-align:center;border-left:1px solid rgba(255,255,255,0.07);">
                <div style="color:#64748b;font-size:10px;font-weight:600;margin-bottom:4px;">Mejor</div>
                <div style="color:${color};font-size:18px;font-weight:800;">${mejorRachaSem} <span style="font-size:11px;color:#64748b;">SEMANAS</span></div>
                <div style="color:#475569;font-size:10px;">${mejorRacha} días</div>
            </div>
        </div>
    </div>
    <!-- Veces logrado -->
    <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:10px;margin-bottom:8px;">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px;">
            <span class="material-symbols-rounded" style="color:#10b981;font-size:16px;">schedule</span>
            <span style="color:#94a3b8;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Veces logrado</span>
        </div>
        ${[['Esta semana', vecSemana], ['Este mes', vecMes], ['Este año', vecAnio], ['Total', vecTotal]].map(([label, val]) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid rgba(255,255,255,0.05);">
            <span style="color:#94a3b8;font-size:13px;">${label}</span>
            <span style="color:${val > 0 ? color : '#475569'};font-size:14px;font-weight:800;">${val}</span>
        </div>`).join('')}
    </div>
    ${calHtml}
    ${grafHtml}
    ${donutHtml}
    ${desafiosHtml}
    `}

    </div><!-- end grid -->
    `;
    setTimeout(_medalScrollCheck, 50);
}

function _renderCalendarioEst(habito, completadosMap, color) {
    const mes = window._estHabitoCalMes;
    const anio = window._estHabitoCalAnio;
    const id = habito.id;
    const goal = (habito.frecuencia === 'veces_periodo' && habito.vecesPeriodoPer === 'dia') ? (habito.vecesPeriodo || 1) : 1;
    const nombresMeses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const primerDia = new Date(anio, mes, 1);
    const diasMes = new Date(anio, mes + 1, 0).getDate();
    let offset = (primerDia.getDay() + 6) % 7; // lunes=0

    let html = `<div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:10px 12px;margin-bottom:12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
            <button onclick="estHabitoCalNav(-1,'${id}')" style="background:none;border:none;color:#60a5fa;cursor:pointer;padding:2px;"><span class="material-symbols-rounded" style="display:flex;align-items:center;justify-content:center;width:18px;height:18px;margin:auto;font-size:18px;line-height:1;text-align:center;">chevron_left</span></button>
            <div style="text-align:center;">
                <div style="color:white;font-size:13px;font-weight:800;">${nombresMeses[mes]}</div>
                <div style="color:#64748b;font-size:10px;">${anio}</div>
            </div>
            <button onclick="estHabitoCalNav(1,'${id}')" style="background:none;border:none;color:#60a5fa;cursor:pointer;padding:2px;"><span class="material-symbols-rounded" style="display:flex;align-items:center;justify-content:center;width:18px;height:18px;margin:auto;font-size:18px;line-height:1;text-align:center;">chevron_right</span></button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px;text-align:center;">
            ${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<div style="color:#475569;font-size:9px;font-weight:700;padding:1px 0;">${d}</div>`).join('')}
            ${Array(offset).fill('<div></div>').join('')}
            ${Array.from({ length: diasMes }, (_, i) => {
        const dia = i + 1;
        const d = new Date(anio, mes, dia); d.setHours(0, 0, 0, 0);
        const dStr = _localDateStr(d);
        const esHoy = d.getTime() === hoy.getTime();
        const aplica = _actAplicaHoy(habito, d, completadosMap);
        const doneCount = completadosMap[dStr] || 0;
        const completado = doneCount >= goal;
        const futuro = d > hoy;
        let bg = 'transparent', col = '#334155', border = 'none', fw = '500';
        if (completado) { bg = '#10b981'; col = 'white'; fw = '700'; border = '1px solid #10b981'; }
        else if (esHoy && aplica) { border = `1px solid ${color}`; col = color; fw = '800'; }
        else if (aplica && !futuro) { col = '#64748b'; }
        return `<div style="aspect-ratio:1;display:flex;align-items:center;justify-content:center;padding:1px;">
                    <span style="width:100%;height:100%;max-width:32px;max-height:32px;border-radius:50%;background:${bg};border:${border};color:${col};font-size:10px;font-weight:${fw};display:flex;align-items:center;justify-content:center;">${dia}</span>
                </div>`;
    }).join('')}
        </div>
    </div>`;
    return html;
}

function estHabitoCalNav(dir, id) {
    window._estHabitoCalMes += dir;
    if (window._estHabitoCalMes > 11) { window._estHabitoCalMes = 0; window._estHabitoCalAnio++; }
    if (window._estHabitoCalMes < 0) { window._estHabitoCalMes = 11; window._estHabitoCalAnio--; }
    const habito = (window.agendaData.habitos || []).find(h => h.id === id);
    if (habito) _renderEstadisticasContenido(habito);
}

function _renderGraficoEst(habito, completadosMap, color) {
    const vista = window._estHabitoGraficoVista;
    const id = habito.id;
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    let labels = [], valores = [], titulo = '';

    if (vista === 'mes') {
        const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
        titulo = hoy.getFullYear() + ' — Veces logrado';
        labels = meses;
        valores = meses.map((_, m) => {
            let cnt = 0;
            Object.keys(completadosMap).forEach(f => {
                const d = new Date(f + 'T00:00:00');
                if (d.getFullYear() === hoy.getFullYear() && d.getMonth() === m) cnt += completadosMap[f];
            });
            return cnt;
        });
    } else if (vista === 'semana') {
        titulo = 'Últimas 8 semanas';
        for (let w = 7; w >= 0; w--) {
            const ini = new Date(hoy); ini.setDate(ini.getDate() - ((hoy.getDay() + 6) % 7) - w * 7);
            const fin = new Date(ini); fin.setDate(ini.getDate() + 6);
            labels.push(`S${8 - w}`);
            let cnt = 0;
            Object.keys(completadosMap).forEach(f => {
                const d = new Date(f + 'T00:00:00');
                if (d >= ini && d <= fin) cnt += completadosMap[f];
            });
            valores.push(cnt);
        }
    } else {
        titulo = 'Últimos 5 años';
        const anioAct = hoy.getFullYear();
        for (let y = anioAct - 4; y <= anioAct; y++) {
            labels.push(String(y));
            let cnt = 0;
            Object.keys(completadosMap).forEach(f => { if (new Date(f + 'T00:00:00').getFullYear() === y) cnt += completadosMap[f]; });
            valores.push(cnt);
        }
    }

    const maxVal = Math.max(1, ...valores);
    const barWidth = Math.floor(220 / labels.length) - 4;
    const barsHTML = valores.map((v, i) => {
        const h = Math.max(2, Math.round((v / maxVal) * 80));
        return `<div style="display:flex;flex-direction:column;align-items:center;gap:3px;">
            <span style="color:${v > 0 ? color : 'transparent'};font-size:9px;font-weight:700;">${v > 0 ? v : ''}</span>
            <div style="width:${barWidth}px;height:${h}px;background:${v > 0 ? color : 'rgba(255,255,255,0.06)'};border-radius:4px 4px 0 0;"></div>
            <span style="color:#475569;font-size:9px;white-space:nowrap;">${labels[i]}</span>
        </div>`;
    }).join('');

    return `<div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:16px;margin-bottom:12px;">
        <div style="text-align:center;margin-bottom:12px;">
            <div style="color:white;font-size:13px;font-weight:800;">${hoy.getFullYear()}</div>
            <div style="color:#64748b;font-size:11px;">Veces logrado</div>
        </div>
        <div style="display:flex;align-items:flex-end;justify-content:center;gap:3px;height:110px;padding-bottom:4px;">
            ${barsHTML}
        </div>
        <div style="display:flex;gap:6px;margin-top:12px;">
            ${['semana', 'mes', 'anio'].map(v => `<button onclick="estHabitoGraficoVista('${v}','${id}')" style="flex:1;padding:7px;border-radius:10px;border:1px solid ${vista === v ? color : 'rgba(255,255,255,0.08)'};background:${vista === v ? color + '22' : 'transparent'};color:${vista === v ? color : '#64748b'};font-size:11px;font-weight:700;cursor:pointer;">${v === 'semana' ? 'Semana' : v === 'mes' ? 'Mes' : 'Año'}</button>`).join('')}
        </div>
    </div>`;
}

function estHabitoGraficoVista(vista, id) {
    window._estHabitoGraficoVista = vista;
    const habito = (window.agendaData.habitos || []).find(h => h.id === id);
    if (habito) _renderEstadisticasContenido(habito);
}

function _renderDonutEst(habito, completadosMap, color) {
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    let logrados = 0, fallidos = 0;
    for (let i = 0; i < 30; i++) {
        const d = new Date(hoy); d.setDate(d.getDate() - i);
        if (!_actAplicaHoy(habito, d, completadosMap)) continue;
        const goal = habito.frecuencia === 'veces_periodo' && habito.vecesPeriodoPer === 'dia' ? (habito.vecesPeriodo || 1) : 1;
        if ((completadosMap[_localDateStr(d)] || 0) >= goal) logrados++;
        else fallidos++;
    }
    const total = logrados + fallidos || 1;
    const r = 52, circ = 2 * Math.PI * r;
    const pctL = logrados / total;
    const dashL = circ * pctL, dashF = circ * (1 - pctL);

    return `<div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:16px;margin-bottom:12px;">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:14px;">
            <span class="material-symbols-rounded" style="color:#a78bfa;font-size:16px;">donut_large</span>
            <span style="color:#94a3b8;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Logrado / Fallido</span>
        </div>
        <div style="display:flex;align-items:center;gap:20px;">
            <svg width="120" height="120" viewBox="0 0 120 120">
                <circle cx="60" cy="60" r="${r}" fill="none" stroke="#f59e0b" stroke-width="16"/>
                <circle cx="60" cy="60" r="${r}" fill="none" stroke="${color}" stroke-width="16"
                    stroke-dasharray="${dashL} ${circ}" stroke-dashoffset="${circ * 0.25}"
                    stroke-linecap="butt" transform="rotate(-90 60 60)"/>
                <text x="60" y="56" text-anchor="middle" fill="white" font-size="18" font-weight="800">${logrados}</text>
                <text x="60" y="70" text-anchor="middle" fill="#64748b" font-size="9">logrados</text>
            </svg>
            <div>
                <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px;">
                    <div style="width:10px;height:10px;border-radius:2px;background:${color};"></div>
                    <span style="color:#94a3b8;font-size:12px;">Períodos logrados</span>
                </div>
                <div style="display:flex;align-items:center;gap:6px;">
                    <div style="width:10px;height:10px;border-radius:2px;background:#f59e0b;"></div>
                    <span style="color:#94a3b8;font-size:12px;">Períodos incompletos</span>
                </div>
                <div style="margin-top:10px;color:#475569;font-size:11px;">${fallidos} incompletos</div>
            </div>
        </div>
    </div>`;
}

function _renderDesafiosRacha(rachaActual, color) {
    const MEDALLAS = {
        1: `<?xml version="1.0" encoding="UTF-8"?><svg id="uuid-b43ee025-orig" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 268.06 352.28"><defs><linearGradient id="uuid-1305-orig" x1="0" y1="134.03" x2="268.06" y2="134.03" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#cce0f4"/><stop offset=".14" stop-color="#c2daf5"/><stop offset=".37" stop-color="#a9cdf9"/><stop offset=".62" stop-color="#87bbff"/><stop offset=".99" stop-color="#7bbaff"/></linearGradient><linearGradient id="uuid-630f-orig" x1="10" x2="258.06" xlink:href="#uuid-1305-orig"/></defs><g id="uuid-da50b591-orig"><path d="M219.87,248.39v79.61c0,20.57-24.03,31.78-39.79,18.55l-30.48-25.57c-9.01-7.56-22.14-7.56-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.02-39.79-18.55v-79.62c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#8dbafb" opacity=".53"/><path d="M219.87,248.39v68.97c0,20.58-24.03,31.78-39.79,18.56l-30.48-25.58c-9.01-7.55-22.14-7.55-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.03-39.79-18.55v-68.98c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#7bbaff"/><path d="M219.87,248.39v9.29c-17.94,12.41-39.68,19.67-63.09,19.67h-45.49c-23.41,0-45.16-7.26-63.1-19.67v-9.29c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#0019b1" opacity=".14"/><path d="M156.77,0h-45.49C49.92,0,0,49.92,0,111.29v45.48c0,37.96,19.1,71.54,48.19,91.62,17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67,29.09-20.09,48.19-53.66,48.19-91.62v-45.48C268.06,49.92,218.13,0,156.77,0ZM258.06,156.78c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29v45.49Z" fill="url(#uuid-1305-orig)"/><path d="M258.06,111.29v45.49c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29Z" fill="url(#uuid-630f-orig)"/><path d="M258.06,111.29v45.49c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29Z" fill="#d4145a" opacity=".18"/><path d="M144.23,68.45l16.79,30.68c1.67,3.05,4.62,5.2,8.05,5.85l34.37,6.49c9.03,1.71,12.61,12.72,6.31,19.41l-23.99,25.45c-2.39,2.53-3.52,6-3.07,9.46l4.45,34.69c1.17,9.12-8.2,15.92-16.51,12l-31.62-14.95c-3.15-1.49-6.8-1.49-9.94,0l-31.62,14.95c-8.31,3.93-17.68-2.88-16.51-12l4.45-34.69c.44-3.45-.68-6.92-3.07-9.46l-23.99-25.45c-6.3-6.69-2.73-17.7,6.31-19.41l34.37-6.49c3.42-.65,6.37-2.79,8.05-5.85l16.79-30.68c4.41-8.06,16-8.06,20.41,0Z" fill="#0019b1" opacity=".14"/><path d="M144.23,60.5l16.79,30.68c1.67,3.05,4.62,5.2,8.05,5.85l34.37,6.49c9.03,1.71,12.61,12.72,6.31,19.41l-23.99,25.45c-2.39,2.53-3.52,6-3.07,9.46l4.45,34.69c1.17,9.12-8.2,15.92-16.51,12l-31.62-14.95c-3.15-1.49-6.8-1.49-9.94,0l-31.62,14.95c-8.31,3.93-17.68-2.88-16.51-12l4.45-34.69c.44-3.45-.68-6.92-3.07-9.46l-23.99-25.45c-6.3-6.69-2.73-17.7,6.31-19.41l34.37-6.49c3.42-.65,6.37-2.79,8.05-5.85l16.79-30.68c4.41-8.06,16-8.06,20.41,0Z" fill="#fff"/></g></svg>`,
        7: `<?xml version="1.0" encoding="UTF-8"?><svg id="uuid-d8ecd2b8-0c6c-406b-bc4e-25a95f69a041" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 268.06 352.28"><defs><linearGradient id="uuid-afe823cd-d714-4478-8c1a-4aac75226ef9" x1="10" y1="134.03" x2="258.06" y2="134.03" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#f3944c"/><stop offset=".5" stop-color="#ed6d05"/><stop offset="1" stop-color="#d25917"/></linearGradient><linearGradient id="uuid-f1637bc5-ff2d-452d-af45-bc7dc4f974c2" x1="48.19" y1="295.01" x2="219.87" y2="295.01" xlink:href="#uuid-afe823cd-d714-4478-8c1a-4aac75226ef9"/></defs><g id="uuid-40e62338-6959-40d8-adda-e80be452c8a9"><path d="M258.06,111.29v45.49c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29Z" fill="url(#uuid-afe823cd-d714-4478-8c1a-4aac75226ef9)"/><path d="M219.87,248.39v79.61c0,20.57-24.03,31.78-39.79,18.55l-30.48-25.57c-9.01-7.56-22.14-7.56-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.02-39.79-18.55v-79.62c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#aa3900" opacity=".8"/><path d="M219.87,248.39v68.97c0,20.58-24.03,31.78-39.79,18.56l-30.48-25.58c-9.01-7.55-22.14-7.55-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.03-39.79-18.55v-68.98c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="url(#uuid-f1637bc5-ff2d-452d-af45-bc7dc4f974c2)"/><path d="M219.87,248.39v9.29c-17.94,12.41-39.68,19.67-63.09,19.67h-45.49c-23.41,0-45.16-7.26-63.1-19.67v-9.29c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" opacity=".12"/><path d="M156.77,0h-45.49C49.92,0,0,49.92,0,111.29v45.48c0,37.96,19.1,71.54,48.19,91.62,17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67,29.09-20.09,48.19-53.66,48.19-91.62v-45.48C268.06,49.92,218.13,0,156.77,0ZM258.06,156.78c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29v45.49Z" fill="#ffac70"/><path d="M116.35,193.88l-13.12-6.72,50.72-91.2h-55.36l.32-14.08h70.56v15.04l-53.12,96.96Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/></g></svg>`,
        15: `<?xml version="1.0" encoding="UTF-8"?><svg id="uuid-989067bc-e6b3-4018-bb71-0f250f84e3d0" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 268.06 352.28"><defs><linearGradient id="uuid-97af9352-0dcc-47e9-b193-10852f4aaf72" x1="48.19" y1="295.01" x2="219.87" y2="295.01" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#6cbb83"/><stop offset=".5" stop-color="#009640"/><stop offset="1" stop-color="#00863e"/></linearGradient><linearGradient id="uuid-785fa957-f97d-4e9c-986f-c7603e8b76bc" x1="0" y1="134.03" x2="268.06" y2="134.03" xlink:href="#uuid-97af9352-0dcc-47e9-b193-10852f4aaf72"/><linearGradient id="uuid-ae7699c6-5220-40ad-b5d9-3f550c23b00c" x1="10" y1="134.03" x2="258.06" y2="134.03" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#dae5a7"/><stop offset=".5" stop-color="#b8d26e"/><stop offset="1" stop-color="#7fb525"/></linearGradient></defs><g id="uuid-e3ab3920-52cd-4cdd-b5cd-5d5184ed9777"><path d="M219.87,248.39v79.61c0,20.57-24.03,31.78-39.79,18.55l-30.48-25.57c-9.01-7.56-22.14-7.56-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.02-39.79-18.55v-79.62c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#00584b"/><path d="M219.87,248.39v68.97c0,20.58-24.03,31.78-39.79,18.56l-30.48-25.58c-9.01-7.55-22.14-7.55-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.03-39.79-18.55v-68.98c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="url(#uuid-97af9352-0dcc-47e9-b193-10852f4aaf72)"/><path d="M219.87,248.39v9.29c-17.94,12.41-39.68,19.67-63.09,19.67h-45.49c-23.41,0-45.16-7.26-63.1-19.67v-9.29c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" opacity=".12"/><path d="M156.77,0h-45.49C49.92,0,0,49.92,0,111.29v45.48c0,37.96,19.1,71.54,48.19,91.62,17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67,29.09-20.09,48.19-53.66,48.19-91.62v-45.48C268.06,49.92,218.13,0,156.77,0ZM258.06,156.78c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29v45.49Z" fill="url(#uuid-785fa957-f97d-4e9c-986f-c7603e8b76bc)"/><path d="M258.06,111.29v45.49c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29Z" fill="url(#uuid-ae7699c6-5220-40ad-b5d9-3f550c23b00c)"/><path d="M106.11,191.32h-14.72v-91.2l-21.28,9.28-5.6-12.48,32.16-15.04h9.44v109.44Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="bevel" stroke-width="3"/><path d="M164.51,193.88c-7.9,0-15.44-2.54-22.64-7.6-7.2-5.06-11.98-12.4-14.32-22l13.12-5.28c1.6,6.19,4.48,11.2,8.64,15.04,4.16,3.84,9.12,5.76,14.88,5.76,6.72,0,12.27-2.08,16.64-6.24,4.37-4.16,6.56-9.6,6.56-16.32s-2.13-12.08-6.4-16.4c-4.27-4.32-9.81-6.48-16.64-6.48-7.68,0-13.82,3.15-18.4,9.44l-14.88-6.4,7.04-55.52h57.44v14.08h-45.12l-4,31.36.64.16c5.44-4.37,12.05-6.56,19.84-6.56,9.6,0,17.89,3.44,24.88,10.32,6.98,6.88,10.48,15.5,10.48,25.84s-3.6,19.07-10.8,26.16c-7.2,7.1-16.19,10.64-26.96,10.64Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="bevel" stroke-width="3"/></g></svg>`,
        30: `<?xml version="1.0" encoding="UTF-8"?><svg id="uuid-b5a4c56a-3441-4baf-9fc8-816b11ab4835" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 268.06 352.28"><defs><linearGradient id="uuid-05942295-b865-4877-aff2-b78cdff38a3d" x1="48.19" y1="295.01" x2="219.87" y2="295.01" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffeba9"/><stop offset="1" stop-color="#f8ae48"/></linearGradient><linearGradient id="uuid-343aa2a3-6245-47d2-9795-9b305b7ee47c" x1="10" y1="134.03" x2="258.06" y2="134.03" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffcc64"/><stop offset=".51" stop-color="#ffba78"/><stop offset=".98" stop-color="#ffbe78"/></linearGradient></defs><g id="uuid-d5a531f3-e942-4e5c-943c-fccf25417c6a"><path d="M219.87,248.39v79.61c0,20.57-24.03,31.78-39.79,18.55l-30.48-25.57c-9.01-7.56-22.14-7.56-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.02-39.79-18.55v-79.62c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#ffbc5c" opacity=".94"/><path d="M219.87,248.39v68.97c0,20.58-24.03,31.78-39.79,18.56l-30.48-25.58c-9.01-7.55-22.14-7.55-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.03-39.79-18.55v-68.98c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="url(#uuid-05942295-b865-4877-aff2-b78cdff38a3d)"/><path d="M219.87,248.39v9.29c-17.94,12.41-39.68,19.67-63.09,19.67h-45.49c-23.41,0-45.16-7.26-63.1-19.67v-9.29c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" opacity=".12"/><path d="M156.77,0h-45.49C49.92,0,0,49.92,0,111.29v45.48c0,37.96,19.1,71.54,48.19,91.62,17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67,29.09-20.09,48.19-53.66,48.19-91.62v-45.48C268.06,49.92,218.13,0,156.77,0ZM258.06,156.78c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29v45.49Z" fill="#ffe2b9"/><path d="M258.06,111.29v45.49c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29Z" fill="url(#uuid-343aa2a3-6245-47d2-9795-9b305b7ee47c)"/><path d="M82.11,193.88c-7.36,0-14.51-2.29-21.44-6.88-6.94-4.58-11.74-11.41-14.4-20.48l13.44-5.6c1.7,5.98,4.53,10.62,8.48,13.92,3.94,3.31,8.58,4.96,13.92,4.96,5.97,0,11.12-1.86,15.44-5.6,4.32-3.73,6.48-8.37,6.48-13.92s-2.21-10.03-6.64-13.76c-4.43-3.73-9.73-5.6-15.92-5.6h-9.44v-13.76h8.32c5.76,0,10.53-1.6,14.32-4.8,3.78-3.2,5.68-7.46,5.68-12.8,0-5.01-1.84-8.96-5.52-11.84-3.68-2.88-8.24-4.32-13.68-4.32-9.39,0-15.74,4.75-19.04,14.24l-13.6-5.76c2.13-5.87,5.92-11.09,11.36-15.68,5.44-4.58,12.53-6.88,21.28-6.88,9.81,0,17.97,2.85,24.48,8.56,6.5,5.71,9.76,12.94,9.76,21.68,0,10.56-4.91,18.4-14.72,23.52v.64c5.33,2.24,9.73,5.66,13.2,10.24,3.47,4.59,5.2,10.03,5.2,16.32,0,9.71-3.58,17.73-10.72,24.08-7.15,6.35-15.9,9.52-26.24,9.52Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><path d="M208.35,177.4c-8.11,10.99-18.72,16.48-31.84,16.48s-23.73-5.49-31.84-16.48c-8.11-10.99-12.16-24.58-12.16-40.8s4.05-29.94,12.16-40.88c8.1-10.93,18.72-16.4,31.84-16.4s23.73,5.47,31.84,16.4c8.1,10.94,12.16,24.56,12.16,40.88s-4.06,29.82-12.16,40.8ZM176.51,179.8c8.75,0,15.76-4.1,21.04-12.32,5.28-8.21,7.92-18.51,7.92-30.88s-2.64-22.8-7.92-30.96c-5.28-8.16-12.29-12.24-21.04-12.24s-15.9,4.08-21.12,12.24c-5.23,8.16-7.84,18.48-7.84,30.96s2.61,22.67,7.84,30.88c5.23,8.21,12.27,12.32,21.12,12.32Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/></g></svg>`,
        60: `<?xml version="1.0" encoding="UTF-8"?><svg id="uuid-652973b9-68c0-488b-b1f2-08e8e2fd1a80" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 268.06 352.28"><defs><linearGradient id="uuid-fe09b5d4-57cd-4511-a725-2c981c9822bb" x1="10" y1="134.03" x2="258.06" y2="134.03" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ef7b5a"/><stop offset="1" stop-color="#cb2e47"/></linearGradient></defs><g id="uuid-10446045-7d12-45d0-b31b-3a323a4edb11"><path d="M258.06,111.29v45.49c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29Z" fill="url(#uuid-fe09b5d4-57cd-4511-a725-2c981c9822bb)"/><path d="M219.87,248.39v79.61c0,20.57-24.03,31.78-39.79,18.55l-30.48-25.57c-9.01-7.56-22.14-7.56-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.02-39.79-18.55v-79.62c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#ff4545" opacity=".77"/><path d="M219.87,248.39v68.97c0,20.58-24.03,31.78-39.79,18.56l-30.48-25.58c-9.01-7.55-22.14-7.55-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.03-39.79-18.55v-68.98c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#fc967f"/><path d="M219.87,248.39v9.29c-17.94,12.41-39.68,19.67-63.09,19.67h-45.49c-23.41,0-45.16-7.26-63.1-19.67v-9.29c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" opacity=".12"/><path d="M156.77,0h-45.49C49.92,0,0,49.92,0,111.29v45.48c0,37.96,19.1,71.54,48.19,91.62,17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67,29.09-20.09,48.19-53.66,48.19-91.62v-45.48C268.06,49.92,218.13,0,156.77,0ZM258.06,156.78c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29v45.49Z" fill="#ffc6bd"/><path d="M86.27,121.4c8.53,0,16.37,3.5,23.52,10.48,7.15,6.99,10.72,15.44,10.72,25.36s-3.71,18.24-11.12,25.6c-7.42,7.36-16.19,11.04-26.32,11.04-10.88,0-19.87-3.71-26.96-11.12-7.1-7.41-10.64-15.92-10.64-25.52,0-10.13,4.27-21.44,12.8-33.92l29.76-44,11.84,8.16-26.08,36.16.32.32c2.67-1.71,6.72-2.56,12.16-2.56ZM83.07,179.64c6.19,0,11.49-2.13,15.92-6.4,4.43-4.27,6.64-9.54,6.64-15.84s-2.21-11.44-6.64-15.76c-4.43-4.32-9.73-6.48-15.92-6.48s-11.52,2.16-16,6.48c-4.48,4.32-6.72,9.58-6.72,15.76s2.21,11.57,6.64,15.84c4.43,4.27,9.79,6.4,16.08,6.4Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><path d="M209.79,177.4c-8.11,10.99-18.72,16.48-31.84,16.48s-23.73-5.49-31.84-16.48c-8.11-10.99-12.16-24.58-12.16-40.8s4.05-29.94,12.16-40.88c8.1-10.93,18.72-16.4,31.84-16.4s23.73,5.47,31.84,16.4c8.1,10.94,12.16,24.56,12.16,40.88s-4.06,29.82-12.16,40.8ZM177.95,179.8c8.75,0,15.76-4.1,21.04-12.32,5.28-8.21,7.92-18.51,7.92-30.88s-2.64-22.8-7.92-30.96c-5.28-8.16-12.29-12.24-21.04-12.24s-15.9,4.08-21.12,12.24c-5.23,8.16-7.84,18.48-7.84,30.96s2.61,22.67,7.84,30.88c5.23,8.21,12.27,12.32,21.12,12.32Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/></g></svg>`,
        100: `<?xml version="1.0" encoding="UTF-8"?><svg id="uuid-b36ff3c9-cb24-4f45-b207-b7e942bf01a0" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 268.06 352.28"><defs><linearGradient id="uuid-4d2c2ad4-9beb-460d-9675-1d7356d094e7" x1="48.19" y1="300.33" x2="219.87" y2="300.33" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#b3b8cc"/><stop offset=".69" stop-color="#707b98"/><stop offset="1" stop-color="#5c6888"/></linearGradient><linearGradient id="uuid-c56bd221-9451-40ac-8e4a-381e378d800d" y1="295.01" y2="295.01" xlink:href="#uuid-4d2c2ad4-9beb-460d-9675-1d7356d094e7"/><linearGradient id="uuid-b6b90bc2-6c03-48ba-843b-4330a4c94645" x1="10" y1="134.03" x2="258.06" y2="134.03" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#a4c7ff"/><stop offset="1" stop-color="#70ceca"/></linearGradient></defs><g id="uuid-1bab651e-11d0-4ebf-99e6-f20568a44ff9"><path d="M219.87,248.39v79.61c0,20.57-24.03,31.78-39.79,18.55l-30.48-25.57c-9.01-7.56-22.14-7.56-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.02-39.79-18.55v-79.62c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="url(#uuid-4d2c2ad4-9beb-460d-9675-1d7356d094e7)" opacity=".33"/><path d="M219.87,248.39v68.97c0,20.58-24.03,31.78-39.79,18.56l-30.48-25.58c-9.01-7.55-22.14-7.55-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.03-39.79-18.55v-68.98c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="url(#uuid-c56bd221-9451-40ac-8e4a-381e378d800d)"/><path d="M219.87,248.39v9.29c-17.94,12.41-39.68,19.67-63.09,19.67h-45.49c-23.41,0-45.16-7.26-63.1-19.67v-9.29c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" opacity=".12"/><path d="M156.77,0h-45.49C49.92,0,0,49.92,0,111.29v45.48c0,37.96,19.1,71.54,48.19,91.62,17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67,29.09-20.09,48.19-53.66,48.19-91.62v-45.48C268.06,49.92,218.13,0,156.77,0ZM258.06,156.78c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29v45.49Z" fill="#c8f2ff"/><path d="M258.06,111.29v45.49c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29Z" fill="url(#uuid-b6b90bc2-6c03-48ba-843b-4330a4c94645)"/><path d="M70.43,177h-11.04v-68.4l-15.96,6.96-4.2-9.36,24.12-11.28h7.08v82.08Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="bevel" stroke-width="3"/><path d="M142.67,166.56c-6.08,8.24-14.04,12.36-23.88,12.36s-17.8-4.12-23.88-12.36c-6.08-8.24-9.12-18.44-9.12-30.6s3.04-22.46,9.12-30.66c6.08-8.2,14.04-12.3,23.88-12.3s17.8,4.1,23.88,12.3c6.08,8.2,9.12,18.42,9.12,30.66s-3.04,22.36-9.12,30.6ZM118.79,168.36c6.56,0,11.82-3.08,15.78-9.24,3.96-6.16,5.94-13.88,5.94-23.16s-1.98-17.1-5.94-23.22-9.22-9.18-15.78-9.18-11.92,3.06-15.84,9.18c-3.92,6.12-5.88,13.86-5.88,23.22s1.96,17,5.88,23.16c3.92,6.16,9.2,9.24,15.84,9.24Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="bevel" stroke-width="3"/><path d="M219.23,166.56c-6.08,8.24-14.04,12.36-23.88,12.36s-17.8-4.12-23.88-12.36c-6.08-8.24-9.12-18.44-9.12-30.6s3.04-22.46,9.12-30.66c6.08-8.2,14.04-12.3,23.88-12.3s17.8,4.1,23.88,12.3c6.08,8.2,9.12,18.42,9.12,30.66s-3.04,22.36-9.12,30.6ZM195.35,168.36c6.56,0,11.82-3.08,15.78-9.24,3.96-6.16,5.94-13.88,5.94-23.16s-1.98-17.1-5.94-23.22-9.22-9.18-15.78-9.18-11.92,3.06-15.84,9.18c-3.92,6.12-5.88,13.86-5.88,23.22s1.96,17,5.88,23.16c3.92,6.16,9.2,9.24,15.84,9.24Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="bevel" stroke-width="3"/></g></svg>`,
        200: `<?xml version="1.0" encoding="UTF-8"?><svg id="uuid-7fc4c758-2683-4844-95db-130403b85e56" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 268.06 352.28"><defs><linearGradient id="uuid-01016507-2b62-45ef-8466-f865a883654c" x1="48.19" y1="295.01" x2="219.87" y2="295.01" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#8477b5"/><stop offset=".5" stop-color="#6a5ba4"/><stop offset="1" stop-color="#4a358b"/></linearGradient><linearGradient id="uuid-3c13829c-14ea-44d2-badf-7458a8e0b618" x1="10" y1="134.03" x2="258.06" y2="134.03" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ed70a8"/><stop offset=".56" stop-color="#d388b6"/><stop offset="1" stop-color="#cf6c9f"/></linearGradient></defs><g id="uuid-1e1e4c2f-4048-46d0-a5d3-444e57c919e5"><path d="M219.87,248.39v79.61c0,20.57-24.03,31.78-39.79,18.55l-30.48-25.57c-9.01-7.56-22.14-7.56-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.02-39.79-18.55v-79.62c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#7a37c5" opacity=".55"/><path d="M219.87,248.39v68.97c0,20.58-24.03,31.78-39.79,18.56l-30.48-25.58c-9.01-7.55-22.14-7.55-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.03-39.79-18.55v-68.98c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="url(#uuid-01016507-2b62-45ef-8466-f865a883654c)"/><path d="M219.87,248.39v9.29c-17.94,12.41-39.68,19.67-63.09,19.67h-45.49c-23.41,0-45.16-7.26-63.1-19.67v-9.29c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" opacity=".12"/><path d="M156.77,0h-45.49C49.92,0,0,49.92,0,111.29v45.48c0,37.96,19.1,71.54,48.19,91.62,17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67,29.09-20.09,48.19-53.66,48.19-91.62v-45.48C268.06,49.92,218.13,0,156.77,0ZM258.06,156.78c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29v45.49Z" fill="#eec1ff"/><path d="M258.06,111.29v45.49c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29Z" fill="url(#uuid-3c13829c-14ea-44d2-badf-7458a8e0b618)"/><path d="M83.39,177H31.07v-11.04c15.68-15.76,25.72-26.04,30.12-30.84,3.92-4.4,6.56-7.74,7.92-10.02,1.36-2.28,2.04-5.1,2.04-8.46s-1.36-6.48-4.08-9.12c-2.72-2.64-6.36-3.96-10.92-3.96-4.16,0-7.52,1.22-10.08,3.66-2.56,2.44-4.2,5.06-4.92,7.86l-10.08-4.08c1.36-4.32,4.2-8.4,8.52-12.24,4.32-3.84,9.92-5.76,16.8-5.76,7.6,0,13.84,2.32,18.72,6.96,4.88,4.64,7.32,10.2,7.32,16.68,0,8-4.36,16.56-13.08,25.68l-24,24.12h38.04v10.56Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><path d="M150.83,166.56c-6.08,8.24-14.04,12.36-23.88,12.36s-17.8-4.12-23.88-12.36c-6.08-8.24-9.12-18.44-9.12-30.6s3.04-22.46,9.12-30.66c6.08-8.2,14.04-12.3,23.88-12.3s17.8,4.1,23.88,12.3c6.08,8.2,9.12,18.42,9.12,30.66s-3.04,22.36-9.12,30.6ZM126.95,168.36c6.56,0,11.82-3.08,15.78-9.24,3.96-6.16,5.94-13.88,5.94-23.16s-1.98-17.1-5.94-23.22c-3.96-6.12-9.22-9.18-15.78-9.18s-11.92,3.06-15.84,9.18c-3.92,6.12-5.88,13.86-5.88,23.22s1.96,17,5.88,23.16c3.92,6.16,9.2,9.24,15.84,9.24Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><path d="M227.39,166.56c-6.08,8.24-14.04,12.36-23.88,12.36s-17.8-4.12-23.88-12.36c-6.08-8.24-9.12-18.44-9.12-30.6s3.04-22.46,9.12-30.66c6.08-8.2,14.04-12.3,23.88-12.3s17.8,4.1,23.88,12.3c6.08,8.2,9.12,18.42,9.12,30.66s-3.04,22.36-9.12,30.6ZM203.51,168.36c6.56,0,11.82-3.08,15.78-9.24,3.96-6.16,5.94-13.88,5.94-23.16s-1.98-17.1-5.94-23.22c-3.96-6.12-9.22-9.18-15.78-9.18s-11.92,3.06-15.84,9.18c-3.92,6.12-5.88,13.86-5.88,23.22s1.96,17,5.88,23.16c3.92,6.16,9.2,9.24,15.84,9.24Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/></g></svg>`,
        365: `<?xml version="1.0" encoding="UTF-8"?><svg id="uuid-f1528b7d-6d89-4d51-a546-29131a3e43fb" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 268.06 352.28"><defs><linearGradient id="uuid-e055f03f-ee23-45ee-9f2d-c96914c37dcd" x1="10" y1="134.03" x2="258.06" y2="134.03" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#c9ddcc"/><stop offset=".5" stop-color="#9bc3a2"/><stop offset="1" stop-color="#91bc9b"/></linearGradient></defs><g id="uuid-5b18e847-0148-4bc3-a62d-c0d26e111e53"><path d="M258.06,111.29v45.49c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29Z" fill="url(#uuid-e055f03f-ee23-45ee-9f2d-c96914c37dcd)"/><path d="M219.87,248.39v79.61c0,20.57-24.03,31.78-39.79,18.55l-30.48-25.57c-9.01-7.56-22.14-7.56-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.02-39.79-18.55v-79.62c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#a3d42e" opacity=".77"/><path d="M219.87,248.39v68.97c0,20.58-24.03,31.78-39.79,18.56l-30.48-25.58c-9.01-7.55-22.14-7.55-31.14,0l-30.48,25.58c-15.76,13.23-39.79,2.03-39.79-18.55v-68.98c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" fill="#92cd68"/><path d="M219.87,248.39v9.29c-17.94,12.41-39.68,19.67-63.09,19.67h-45.49c-23.41,0-45.16-7.26-63.1-19.67v-9.29c17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67Z" opacity=".12"/><path d="M156.77,0h-45.49C49.92,0,0,49.92,0,111.29v45.48c0,37.96,19.1,71.54,48.19,91.62,17.94,12.41,39.68,19.67,63.09,19.67h45.49c23.41,0,45.16-7.27,63.1-19.67,29.09-20.09,48.19-53.66,48.19-91.62v-45.48C268.06,49.92,218.13,0,156.77,0ZM258.06,156.78c0,32.07-14.91,60.67-38.19,79.21-17.3,13.82-39.24,22.07-63.1,22.07h-45.49c-23.86,0-45.79-8.25-63.09-22.06-23.28-18.55-38.19-47.14-38.19-79.22v-45.49C10,55.35,55.34,10,111.28,10h45.49c55.94,0,101.29,45.35,101.29,101.29v45.49Z" fill="#c9e8aa"/><path d="M67.13,178.92c-5.52,0-10.88-1.72-16.08-5.16-5.2-3.44-8.8-8.56-10.8-15.36l10.08-4.2c1.28,4.48,3.4,7.96,6.36,10.44,2.96,2.48,6.44,3.72,10.44,3.72,4.48,0,8.34-1.4,11.58-4.2,3.24-2.8,4.86-6.28,4.86-10.44s-1.66-7.52-4.98-10.32c-3.32-2.8-7.3-4.2-11.94-4.2h-7.08v-10.32h6.24c4.32,0,7.9-1.2,10.74-3.6,2.84-2.4,4.26-5.6,4.26-9.6,0-3.76-1.38-6.72-4.14-8.88-2.76-2.16-6.18-3.24-10.26-3.24-7.04,0-11.8,3.56-14.28,10.68l-10.2-4.32c1.6-4.4,4.44-8.32,8.52-11.76,4.08-3.44,9.4-5.16,15.96-5.16,7.36,0,13.48,2.14,18.36,6.42,4.88,4.28,7.32,9.7,7.32,16.26,0,7.92-3.68,13.8-11.04,17.64v.48c4,1.68,7.3,4.24,9.9,7.68,2.6,3.44,3.9,7.52,3.9,12.24,0,7.28-2.68,13.3-8.04,18.06-5.36,4.76-11.92,7.14-19.68,7.14Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><path d="M135.05,124.56c6.4,0,12.28,2.62,17.64,7.86,5.36,5.24,8.04,11.58,8.04,19.02s-2.78,13.68-8.34,19.2c-5.56,5.52-12.14,8.28-19.74,8.28-8.16,0-14.9-2.78-20.22-8.34-5.32-5.56-7.98-11.94-7.98-19.14,0-7.6,3.2-16.08,9.6-25.44l22.32-33,8.88,6.12-19.56,27.12.24.24c2-1.28,5.04-1.92,9.12-1.92ZM132.65,168.24c4.64,0,8.62-1.6,11.94-4.8,3.32-3.2,4.98-7.16,4.98-11.88s-1.66-8.58-4.98-11.82c-3.32-3.24-7.3-4.86-11.94-4.86s-8.64,1.62-12,4.86c-3.36,3.24-5.04,7.18-5.04,11.82s1.66,8.68,4.98,11.88c3.32,3.2,7.34,4.8,12.06,4.8Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><path d="M198.05,178.92c-5.92,0-11.58-1.9-16.98-5.7s-8.98-9.3-10.74-16.5l9.84-3.96c1.2,4.64,3.36,8.4,6.48,11.28s6.84,4.32,11.16,4.32c5.04,0,9.2-1.56,12.48-4.68,3.28-3.12,4.92-7.2,4.92-12.24s-1.6-9.06-4.8-12.3c-3.2-3.24-7.36-4.86-12.48-4.86-5.76,0-10.36,2.36-13.8,7.08l-11.16-4.8,5.28-41.64h43.08v10.56h-33.84l-3,23.52.48.12c4.08-3.28,9.04-4.92,14.88-4.92,7.2,0,13.42,2.58,18.66,7.74,5.24,5.16,7.86,11.62,7.86,19.38s-2.7,14.3-8.1,19.62c-5.4,5.32-12.14,7.98-20.22,7.98Z" fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/></g></svg>`
    };

    const hitos = [
        { dias: 1, label: '1 día', sub: 'Primer día' },
        { dias: 7, label: '7 días', sub: '1 semana' },
        { dias: 15, label: '15 días', sub: '15 días' },
        { dias: 30, label: '1 mes', sub: 'Un mes' },
        { dias: 60, label: '2 meses', sub: 'Dos meses' },
        { dias: 100, label: '100 días', sub: '100 días' },
        { dias: 200, label: '200 días', sub: '200 días' },
        { dias: 365, label: '1 año', sub: '365 días' },
    ];

    const PLACEHOLDER_SVG = `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 261.72 331.09"><g><path d="M257.22,109.42v42.88c0,35.79-18.01,67.44-45.43,86.38v65.02c0,19.4-22.66,29.96-37.51,17.5l-28.74-24.12c-8.49-7.12-20.87-7.12-29.36,0l-28.74,24.12c-14.86,12.47-37.51,1.91-37.51-17.49v-65.03c-27.43-18.93-45.43-50.59-45.43-86.38v-42.88C4.5,51.56,51.56,4.5,109.41,4.5h42.89c57.94,0,104.92,46.98,104.92,104.92Z" fill="none" stroke="#fff" stroke-dasharray="20 20" stroke-linecap="round" stroke-linejoin="round" stroke-width="9"/><path d="M103.04,176.73c-2.55,0-4.73-.91-6.55-2.72s-2.72-4-2.72-6.55v-46.37c0-2.55.91-4.73,2.72-6.55s4-2.72,6.55-2.72h4.64v-9.27c0-6.41,2.26-11.88,6.78-16.4,4.52-4.52,9.99-6.78,16.4-6.78s11.88,2.26,16.4,6.78c4.52,4.52,6.78,9.99,6.78,16.4v9.27h4.64c2.55,0,4.73.91,6.55,2.72,1.82,1.82,2.72,4,2.72,6.55v46.37c0,2.55-.91,4.73-2.72,6.55s-4,2.72-6.55,2.72h-55.65ZM103.04,167.45h55.65v-46.37h-55.65v46.37ZM137.41,150.82c1.82-1.82,2.72-4,2.72-6.55s-.91-4.73-2.72-6.55-4-2.72-6.55-2.72-4.73.91-6.55,2.72-2.72,4-2.72,6.55.91,4.73,2.72,6.55,4,2.72,6.55,2.72,4.73-.91,6.55-2.72ZM116.95,111.81h27.82v-9.27c0-3.86-1.35-7.15-4.06-9.85s-5.99-4.06-9.85-4.06-7.15,1.35-9.85,4.06-4.06,5.99-4.06,9.85v9.27ZM103.04,167.45v-46.37,46.37Z" fill="#fff"/></g></svg>`;

    const items = hitos.map(({ dias, label, sub }) => {
        const completado = rachaActual >= dias;
        const progreso = Math.min(1, rachaActual / dias);
        const svgMarkup = completado ? MEDALLAS[dias] : PLACEHOLDER_SVG;
        const clickable = completado ? `onclick="_abrirHitoLogrado(${dias}, this)"` : '';
        return `<div style="display:flex;flex-direction:column;align-items:center;gap:8px;flex-shrink:0;width:90px;">
            <div ${clickable} style="position:relative;width:80px;height:106px;${completado ? 'cursor:pointer;filter:drop-shadow(0 4px 12px rgba(0,0,0,0.5));' : 'opacity:0.35;'}transition:all 0.3s ease;display:block;overflow:visible;">
                <div style="width:80px;height:106px;overflow:visible;">${svgMarkup.replace('<svg ', '<svg style="width:100%;height:100%;overflow:visible;" ')}</div>
                ${completado ? `<div style="position:absolute;bottom:-4px;right:-4px;width:22px;height:22px;border-radius:50%;background:#22c55e;border:2px solid #0f172a;display:flex;align-items:center;justify-content:center;z-index:2;"><span class="material-symbols-rounded" style="font-size:13px;color:white;font-variation-settings:'FILL' 1;">check</span></div>` : ''}
            </div>
            ${!completado && progreso > 0 ? `<div style="width:60px;height:3px;border-radius:2px;background:rgba(255,255,255,0.08);overflow:hidden;"><div style="height:100%;width:${Math.round(progreso * 100)}%;background:${color};border-radius:2px;"></div></div>` : ''}
            <span style="color:${completado ? 'white' : '#475569'};font-size:10px;font-weight:800;text-align:center;line-height:1.2;">${label}</span>
        </div>`;
    }).join('');

    return `<div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:16px;margin-bottom:20px;">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:16px;">
            <span class="material-symbols-rounded" style="color:#f59e0b;font-size:16px;font-variation-settings:'FILL' 1;">workspace_premium</span>
            <span style="color:#94a3b8;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Desafíos de racha</span>
            <span style="margin-left:auto;color:#475569;font-size:11px;font-weight:600;">${rachaActual} días</span>
        </div>
        <div style="position:relative;overflow:hidden;">
            <div id="_medalScroll" onscroll="_medalScrollCheck()" onmousedown="_medalDragStart(event)" onwheel="_medalWheel(event)" style="display:flex;gap:20px;overflow-x:auto;padding-bottom:10px;cursor:grab;user-select:none;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,0.15) transparent;scroll-behavior:smooth;-webkit-overflow-scrolling:touch;-webkit-mask-image:linear-gradient(to right, transparent 0%, black 0%, black 100%, transparent 100%);mask-image:linear-gradient(to right, transparent 0%, black 0%, black 100%, transparent 100%);">
                ${items}
            </div>
            <div id="_medalFadeLeft" style="position:absolute;top:0;left:0;bottom:10px;width:80px;pointer-events:none;z-index:2;transition:opacity 0.25s;opacity:0;"></div>
            <div id="_medalFadeRight" style="position:absolute;top:0;right:0;bottom:10px;width:80px;pointer-events:none;z-index:2;transition:opacity 0.25s;opacity:1;"></div>
        </div>
        <style>
            #_medalScroll::-webkit-scrollbar{height:4px}
            #_medalScroll::-webkit-scrollbar-track{background:rgba(255,255,255,0.04);border-radius:2px}
            #_medalScroll::-webkit-scrollbar-thumb{background:rgba(255,255,255,0.15);border-radius:2px}
            #_medalScroll::-webkit-scrollbar-thumb:hover{background:rgba(255,255,255,0.3)}
        </style>
    </div>`;
}
function _abrirHitoLogrado(dias, el) {
    const habitoId = window._estHabitoActual || null;
    const habito = habitoId
        ? (window.agendaData.habitos || []).find(h => h.id === habitoId)
        : null;
    const nombre = habito ? habito.nombre : '';
    const svgEl = el ? el.querySelector('svg') : null;
    const svgStr = svgEl ? svgEl.outerHTML : '';
    if (typeof mostrarCelebracionRacha === 'function') {
        mostrarCelebracionRacha(dias, svgStr, nombre);
    }
}
window._timePickerHora = null;

function abrirTimePickerRecordatorio() {
    const now = new Date();
    let h = now.getHours(), m = now.getMinutes();
    if (!document.getElementById('modalTimePicker')) {
        const el = document.createElement('div');
        el.id = 'modalTimePicker';
        el.style.cssText = 'display:none;position:fixed;top:0;left:0;right:0;bottom:0;z-index:9999999;align-items:center;justify-content:center;background:rgba(0,0,0,0.7);';
        el.innerHTML = `
        <div style="background:#0f172a;border:1px solid rgba(255,255,255,0.1);border-radius:28px;width:100%;max-width:400px;padding:0 0 32px;">
            <div style="display:flex;justify-content:center;padding:12px 0 8px;">
                <div style="width:36px;height:4px;border-radius:2px;background:rgba(255,255,255,0.12);"></div>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 20px 20px;">
                <div>
                    <div style="color:white;font-size:16px;font-weight:800;">Seleccionar hora</div>
                    <div style="color:#475569;font-size:11px;font-weight:600;margin-top:2px;">Selecciona la hora</div>
                </div>
                <button onclick="document.getElementById('modalTimePicker').style.display='none'" style="width:34px;height:34px;border-radius:10px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);color:#94a3b8;cursor:pointer;display:flex;align-items:center;justify-content:center;">
                    <span class="material-symbols-rounded" style="font-size:18px;">close</span>
                </button>
            </div>
            <div style="text-align:center;margin-bottom:24px;">
                <div id="tpDisplay" style="font-size:64px;font-weight:900;color:white;letter-spacing:-2px;line-height:1;font-variant-numeric:tabular-nums;"></div>
            </div>
            <div id="tpRuedas" style="padding:0 20px;margin-bottom:24px;"></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:0 20px;margin-bottom:20px;">
                <button onclick="tpSetHora('08:00')" style="display:flex;flex-direction:column;align-items:center;padding:8px 12px;border-radius:14px;background:rgba(59,130,246,0.08);border:1px solid rgba(59,130,246,0.2);color:#94a3b8;cursor:pointer;gap:2px;">
                    <span style="font-size:11px;font-weight:800;color:#cbd5e1;">Mañana</span>
                    <span style="font-size:13px;font-weight:700;color:#475569;">08:00</span>
                </button>
                <button onclick="tpSetHora('17:00')" style="display:flex;flex-direction:column;align-items:center;padding:8px 12px;border-radius:14px;background:rgba(59,130,246,0.08);border:1px solid rgba(59,130,246,0.2);color:#94a3b8;cursor:pointer;gap:2px;">
                    <span style="font-size:11px;font-weight:800;color:#cbd5e1;">Tarde</span>
                    <span style="font-size:13px;font-weight:700;color:#475569;">17:00</span>
                </button>
                <button onclick="tpSetHora('12:00')" style="display:flex;flex-direction:column;align-items:center;padding:8px 12px;border-radius:14px;background:rgba(59,130,246,0.08);border:1px solid rgba(59,130,246,0.2);color:#94a3b8;cursor:pointer;gap:2px;">
                    <span style="font-size:11px;font-weight:800;color:#cbd5e1;">Mediodía</span>
                    <span style="font-size:13px;font-weight:700;color:#475569;">12:00</span>
                </button>
                <button onclick="tpSetHora('21:00')" style="display:flex;flex-direction:column;align-items:center;padding:8px 12px;border-radius:14px;background:rgba(59,130,246,0.08);border:1px solid rgba(59,130,246,0.2);color:#94a3b8;cursor:pointer;gap:2px;">
                    <span style="font-size:11px;font-weight:800;color:#cbd5e1;">Noche</span>
                    <span style="font-size:13px;font-weight:700;color:#475569;">21:00</span>
                </button>
            </div>
            <div style="padding:0 20px;">
                <button onclick="tpConfirmar()" style="width:100%;padding:15px;border-radius:16px;background:rgba(59,130,246,0.15);border:1.5px solid rgba(59,130,246,0.6);color:#93c5fd;font-size:15px;font-weight:800;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;">
                    <span class="material-symbols-rounded" style="font-size:20px;">schedule</span>
                    <span>Añadir hora</span>
                </button>
            </div>
        </div>`;
        document.body.appendChild(el);
        el.addEventListener('click', e => { if (e.target === el) el.style.display = 'none'; });
    }
    if (!window._tpModo) window._tp = { h, m };
    document.getElementById('modalTimePicker').style.display = 'flex';
    var _contRuedas = document.getElementById('tpRuedas');
    if (_contRuedas && typeof _crearRuedasTimer === 'function') {
        window._tpRuedas = _crearRuedasTimer(_contRuedas, window._tp.h * 3600 + window._tp.m * 60, function (seg) {
            window._tp = { h: Math.floor(seg / 3600) % 24, m: Math.floor((seg % 3600) / 60) };
            tpRefresh(true);
        }, { sinSegundos: true });
        window._tpRuedas.setSegundos(window._tp.h * 3600 + window._tp.m * 60, false);
    }
    tpRefresh(true);
}

function tpRefresh(desdeRueda) {
    const { h, m } = window._tp;
    const hh = String(h).padStart(2, '0'), mm = String(m).padStart(2, '0');
    document.getElementById('tpDisplay').textContent = `${hh}:${mm}`;
    if (!desdeRueda && window._tpRuedas) window._tpRuedas.setSegundos(h * 3600 + m * 60, true);
}

function tpAjustar(tipo, delta) {
    if (tipo === 'h') window._tp.h = (window._tp.h + delta + 24) % 24;
    else window._tp.m = (window._tp.m + delta + 60) % 60;
    tpRefresh();
}

function tpSetHora(val) {
    const [hh, mm] = val.split(':').map(Number);
    window._tp = { h: hh, m: mm };
    tpRefresh();
}

function tpConfirmar() {
    if (window._tpRuedas) { var _seg = window._tpRuedas.getSegundos(); window._tp = { h: Math.floor(_seg / 3600) % 24, m: Math.floor((_seg % 3600) / 60) }; }
    const hh = String(window._tp.h).padStart(2, '0');
    const mm = String(window._tp.m).padStart(2, '0');
    const hora = `${hh}:${mm}`;
    window._timePickerHora = hora;
    document.getElementById('modalTimePicker').style.display = 'none';
    if (window._tpModo === 'tarea') {
        const inp = document.getElementById('actDefHora');
        if (inp) inp.value = hora;
        const disp = document.getElementById('actDefHoraDisp');
        if (disp) { disp.textContent = hora; disp.style.color = '#f1f5f9'; }
        const btn = disp ? disp.closest('button') : null;
        if (btn) btn.style.borderColor = 'rgba(59,130,246,0.6)';
    } else {
        const display = document.getElementById('actRecordatorioDisplay');
        if (display) { display.textContent = hora; display.style.color = '#f1f5f9'; }
        actAddRecordatorio();
    }
    window._tpModo = null;
}

function abrirTimePickerTarea() {
    const inp = document.getElementById('actDefHora');
    if (inp && inp.value && inp.value.includes(':')) {
        const [hh, mm] = inp.value.split(':').map(Number);
        window._tp = { h: hh, m: mm };
    } else {
        const now = new Date();
        window._tp = { h: now.getHours(), m: Math.floor(now.getMinutes() / 5) * 5 };
    }
    window._tpModo = 'tarea';
    abrirTimePickerRecordatorio();
    setTimeout(() => {
        const sub = document.querySelector('#modalTimePicker [style*="Recordatorio diario"]');
        if (sub) sub.textContent = 'Hora de la tarea';
        const btn = document.querySelector('#modalTimePicker button[onclick="tpConfirmar()"]');
        if (btn) {
            const span = btn.querySelector('span:last-child');
            if (span) span.textContent = 'Confirmar hora';
        }
    }, 10);
}


