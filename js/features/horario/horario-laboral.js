
// ── Horario Laboral ──────────────────────────────────────────────────────────
// Datos: { "YYYY-MM-DD": "mañana"|"tarde"|"vacaciones"|"festivo"|"otros" }  (clave = día concreto)

window._horarioLaboral = {};
window._calLaboral = { anio: new Date().getFullYear(), mes: new Date().getMonth(), turnoSeleccionado: null };

function _cargarHorarioLaboral() {
    if (!window._sesionConfirmada) return;
    try { var s = localStorage.getItem('horarioLaboral'); if (s) window._horarioLaboral = JSON.parse(s); } catch(e) {}
}
function _guardarHorarioLaboral() {
    try { localStorage.setItem('horarioLaboral', JSON.stringify(window._horarioLaboral)); } catch(e) {}
}

function _getWeekNumber(date) {
    var d = new Date(date); d.setHours(0,0,0,0);
    d.setDate(d.getDate() + 4 - (d.getDay() || 7));
    var yearStart = new Date(d.getFullYear(), 0, 1);
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

function _toDateKey(date) {
    var y = date.getFullYear(), m = String(date.getMonth()+1).padStart(2,'0'), d = String(date.getDate()).padStart(2,'0');
    return y+'-'+m+'-'+d;
}

var _FESTIVOS_FIJOS = {
    '01-01': 'Año Nuevo',
    '01-06': 'Epifanía del Señor',
    '04-02': 'Jueves Santo',
    '04-03': 'Viernes Santo',
    '04-23': 'Fiesta de la Comunidad Autónoma',
    '05-01': 'Fiesta del Trabajo',
    '08-15': 'Asunción de la Virgen',
    '10-12': 'Fiesta Nacional de España',
    '11-02': 'Todos los Santos (se traslada al lunes)',
    '12-07': 'Día de la Constitución Española (se traslada al lunes)',
    '12-08': 'Inmaculada Concepción',
    '12-25': 'Natividad del Señor'
};

function _turnoColor(turno) {
    if (turno === 'mañana')    return { border: '#10b981', bg: 'rgba(16,185,129,0.18)', txt: '#10b981' };
    if (turno === 'tarde')     return { border: '#3b82f6', bg: 'rgba(59,130,246,0.18)', txt: '#3b82f6' };
    if (turno === 'vacaciones') return { border: '#eab308', bg: 'rgba(234,179,8,0.18)', txt: '#eab308' };
    if (turno === 'festivo')   return { border: 'rgba(168,85,247,0.5)', bg: 'rgba(168,85,247,0.12)', txt: '#c084fc' };
    if (turno === 'otros')     return { border: '#ef4444', bg: 'rgba(239,68,68,0.18)', txt: '#f87171' };
    return null;
}

function abrirCalendarioLaboral() {
    _cargarHorarioLaboral();
    window._calLaboral.anio = new Date().getFullYear();
    window._calLaboral.mes = new Date().getMonth();
    window._calLaboral.turnoSeleccionado = null;
    _renderCalendarioLaboral();
    _initDeslizarCalendarioLaboral();
    document.body.style.overflow = 'hidden';
    document.getElementById('modalCalendarioLaboral').style.display = 'flex';
    _poblarHorarioLaboralExtra();
    _renderPastillasLaboral();
}

function _poblarHorarioLaboralExtra() {
    var ext = window._horarioLaboral._extra || {};
    var e_vac = document.getElementById('labVacaciones');
    if (e_vac) {
        e_vac.value = ext.vac?.v || '';
        document.getElementById('labVacacionesAnio').value = ext.vac?.a || window._calLaboral.anio;
        document.getElementById('labHorasConvenio').value = ext.hc?.v || '';
        document.getElementById('labHorasConvenioAnio').value = ext.hc?.a || window._calLaboral.anio;
        document.getElementById('labAsuntosPropios').value = ext.ap?.v || '';
        document.getElementById('labAsuntosPropiosAnio').value = ext.ap?.a || window._calLaboral.anio;
        var e_ot = document.getElementById('labOtros'); if (e_ot) { e_ot.value = ext.ot?.v || ''; document.getElementById('labOtrosAnio').value = ext.ot?.a || window._calLaboral.anio; }
        
        if (typeof _renderPastillasLaboral === 'function') _renderPastillasLaboral();
    }
}

function _guardarHorarioLaboralExtra() {
    if (!window._horarioLaboral) window._horarioLaboral = {};
    var vac = document.getElementById('labVacaciones').value;
    var hc = document.getElementById('labHorasConvenio').value;
    var ap = document.getElementById('labAsuntosPropios').value;
    var e_ot = document.getElementById('labOtros'); var ot = e_ot ? e_ot.value : '';
    
    var _prevExtra = window._horarioLaboral._extra || {};
    window._horarioLaboral._extra = {
        vac: { v: vac, a: document.getElementById('labVacacionesAnio').value, m: _prevExtra.vac?.m || null, n: _prevExtra.vac?.n || null, u: _prevExtra.vac?.u || null },
        hc:  { v: hc, a: document.getElementById('labHorasConvenioAnio').value, m: _prevExtra.hc?.m || null, n: _prevExtra.hc?.n || null, u: _prevExtra.hc?.u || null },
        ap:  { v: ap, a: document.getElementById('labAsuntosPropiosAnio').value, m: _prevExtra.ap?.m || null, n: _prevExtra.ap?.n || null, u: _prevExtra.ap?.u || null },
        ot:  { v: ot, a: document.getElementById('labOtrosAnio') ? document.getElementById('labOtrosAnio').value : '', m: _prevExtra.ot?.m || null, n: _prevExtra.ot?.n || null, u: _prevExtra.ot?.u || null }
    };

    _guardarHorarioLaboral();
    if (typeof _renderPastillasLaboral === 'function') _renderPastillasLaboral();
}

function cerrarCalendarioLaboral() {
    document.getElementById('modalCalendarioLaboral').style.display = 'none';
    document.body.style.overflow = '';
    window._calLaboral.turnoSeleccionado = null;
}

var _calSwipeInit = false;
function _initDeslizarCalendarioLaboral() {
    if (_calSwipeInit) return;
    var cont = document.getElementById('calLaboralContenido');
    if (!cont) return;
    _calSwipeInit = true;
    var startX = 0, startY = 0, dx = 0, dy = 0, activo = false, ignorarClickHasta = 0;
    cont.addEventListener('touchstart', function(e) {
        if (!e.touches || e.touches.length !== 1) { activo = false; return; }
        startX = e.touches[0].clientX; startY = e.touches[0].clientY;
        dx = 0; dy = 0; activo = true;
    }, { passive: true });
    cont.addEventListener('touchmove', function(e) {
        if (!activo || !e.touches || !e.touches[0]) return;
        dx = e.touches[0].clientX - startX;
        dy = e.touches[0].clientY - startY;
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            if (_labLongTimer) clearTimeout(_labLongTimer);
            if (e.cancelable) e.preventDefault();
        }
    }, { passive: false });
    function terminar() {
        if (!activo) return;
        activo = false;
        if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            ignorarClickHasta = Date.now() + 450;
            calLaboralNav(dx < 0 ? 1 : -1);
        }
        dx = 0; dy = 0;
    }
    cont.addEventListener('touchend', terminar, { passive: true });
    cont.addEventListener('touchcancel', function() { activo = false; dx = 0; dy = 0; }, { passive: true });
    cont.addEventListener('click', function(e) {
        if (Date.now() < ignorarClickHasta) { e.preventDefault(); e.stopPropagation(); }
    }, true);
}

function calLaboralNav(dir) {
    var d = new Date(window._calLaboral.anio, window._calLaboral.mes + dir, 1);
    window._calLaboral.anio = d.getFullYear();
    window._calLaboral.mes = d.getMonth();
    _renderCalendarioLaboral();
}

function abrirSelectorTurno() {
    document.getElementById('modalSelectorTurno').style.display = 'flex';
}

function cerrarSelectorTurno() {
    document.getElementById('modalSelectorTurno').style.display = 'none';
}

function seleccionarTurnoLaboral(turno) {
    window._calLaboral.turnoSeleccionado = turno;
    cerrarSelectorTurno();
    _renderCalendarioLaboral();
}

function cancelarTurnoLaboral() {
    window._calLaboral.turnoSeleccionado = null;
    _renderCalendarioLaboral();
}

function toggleDiaLaboral(dateKey) {
    var turno = window._calLaboral.turnoSeleccionado;
    if (!turno) return;
    if (window._horarioLaboral[dateKey] === turno) {
        delete window._horarioLaboral[dateKey];
    } else {
        window._horarioLaboral[dateKey] = turno;
    }
    _guardarHorarioLaboral();
    _renderCalendarioLaboral();
}

function _getNota(dateKey) {
    if (!window._horarioLaboral) return null;
    var notas = window._horarioLaboral._notas || {};
    var saved = notas[dateKey];
    if (saved === "") return null; // Eliminado explícitamente
    if (saved) return saved;

    var parts = dateKey.split('-');
    if (parts.length === 3) {
        var md = parts[1] + '-' + parts[2];
        if (_FESTIVOS_FIJOS[md]) return 'Festivo: ' + _FESTIVOS_FIJOS[md];
    }
    return null;
}

function clikDiaLaboral(dateKey) {
    if (window._calLaboral.turnoSeleccionado) {
        toggleDiaLaboral(dateKey);
        return;
    }
    var nota = _getNota(dateKey);
    if (nota) {
        mostrarBocadilloNota(dateKey, nota);
    }
}

function longPressDiaLaboral(dateKey) {
    if (window._calLaboral.turnoSeleccionado) return;
    abrirModalNotaLaboral(dateKey);
}

var _labLongTimer = null;
var _labDidLong = false;
window.labTouchStart = function(dateKey) {
    _labDidLong = false;
    if (_labLongTimer) clearTimeout(_labLongTimer);
    _labLongTimer = setTimeout(function() {
        _labDidLong = true;
        if (navigator.vibrate) navigator.vibrate(40);
        longPressDiaLaboral(dateKey);
    }, 500);
};
window.labTouchEnd = function() {
    if (_labLongTimer) clearTimeout(_labLongTimer);
};
window.labClick = function(e, dateKey) {
    e.stopPropagation();
    if (_labDidLong) return; // Se ignorará el click si ya saltó el long press
    clikDiaLaboral(dateKey);
};
window.labContextMenu = function(e) {
    e.preventDefault();
};

window.labTitleTouchStart = function() {
    if (_labLongTimer) clearTimeout(_labLongTimer);
    _labLongTimer = setTimeout(function() {
        if (navigator.vibrate) navigator.vibrate(40);
        window._calLaboral.anio = new Date().getFullYear();
        window._calLaboral.mes = new Date().getMonth();
        _renderCalendarioLaboral();
    }, 600);
};
window.labTitleTouchEnd = function() {
    if (_labLongTimer) clearTimeout(_labLongTimer);
};

var _diaActivoNota = null;
function abrirModalNotaLaboral(dateKey) {
    _diaActivoNota = dateKey;
    var nota = _getNota(dateKey) || '';
    var ta = document.getElementById('textoNotaLaboral');
    if (ta) ta.value = nota;
    var tit = document.getElementById('tituloNotaLaboral');
    if (tit) tit.textContent = nota ? 'Editar nota' : 'Añadir nota';
    var btnDel = document.getElementById('btnEliminarNotaLaboral');
    if (btnDel) btnDel.style.display = nota ? 'block' : 'none';
    var mod = document.getElementById('modalNotaLaboral');
    if (mod) mod.style.display = 'flex';
}

function cerrarModalNotaLaboral() {
    var mod = document.getElementById('modalNotaLaboral');
    if (mod) mod.style.display = 'none';
    _diaActivoNota = null;
}

function guardarNotaLaboral() {
    if (!_diaActivoNota) return;
    var ta = document.getElementById('textoNotaLaboral');
    var txt = ta ? ta.value.trim() : '';
    if (!window._horarioLaboral._notas) window._horarioLaboral._notas = {};
    if (txt) {
        window._horarioLaboral._notas[_diaActivoNota] = txt;
    } else {
        window._horarioLaboral._notas[_diaActivoNota] = "";
    }
    _guardarHorarioLaboral();
    cerrarModalNotaLaboral();
    _renderCalendarioLaboral();
}

function eliminarNotaLaboral() {
    if (!_diaActivoNota) return;
    if (!window._horarioLaboral._notas) window._horarioLaboral._notas = {};
    window._horarioLaboral._notas[_diaActivoNota] = "";
    _guardarHorarioLaboral();
    cerrarModalNotaLaboral();
    _renderCalendarioLaboral();
}

var _bocadilloTimer = null;
var _bocadilloIgnorarClickHasta = 0;
window.ocultarBocadillo = function() {
    if (Date.now() < _bocadilloIgnorarClickHasta) return;
    var b = document.getElementById('bocadilloNotaLaboral');
    if (!b || b.style.display === 'none' || b.style.opacity === '0') return;
    if (_bocadilloTimer) clearTimeout(_bocadilloTimer);
    b.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
    b.style.opacity = '0';
    b.style.transform = 'translate(-50%, calc(-50% + 20px))';
    setTimeout(function() {
        b.style.display = 'none';
        b.style.transform = 'translate(-50%, -50%)';
    }, 200);
};

var _bStartX = 0, _bStartY = 0, _bDx = 0, _bDy = 0;
window.bocadilloTouchStart = function(e) {
    if (!e.touches || !e.touches[0]) return;
    _bStartX = e.touches[0].clientX;
    _bStartY = e.touches[0].clientY;
    _bDx = 0; _bDy = 0;
    var b = document.getElementById('bocadilloNotaLaboral');
    if (b) b.style.transition = 'none';
    if (_bocadilloTimer) clearTimeout(_bocadilloTimer);
};
window.bocadilloTouchMove = function(e) {
    if (!e.touches || !e.touches[0]) return;
    _bDx = e.touches[0].clientX - _bStartX;
    _bDy = e.touches[0].clientY - _bStartY;
    if (Math.max(Math.abs(_bDx), Math.abs(_bDy)) < 8) return;
    if (e.cancelable) e.preventDefault();
    var b = document.getElementById('bocadilloNotaLaboral');
    if (!b) return;
    b.style.transform = 'translate(calc(-50% + ' + _bDx + 'px), calc(-50% + ' + _bDy + 'px))';
    b.style.opacity = String(Math.max(0.25, 1 - Math.max(Math.abs(_bDx), Math.abs(_bDy)) / 220));
};
window.bocadilloTouchEnd = function() {
    var b = document.getElementById('bocadilloNotaLaboral');
    if (!b) return;
    var distancia = Math.max(Math.abs(_bDx), Math.abs(_bDy));
    if (distancia > 10) _bocadilloIgnorarClickHasta = Date.now() + 450;
    b.style.transition = 'opacity 0.22s ease, transform 0.22s ease';
    if (distancia >= 70) {
        var salidaX = Math.abs(_bDx) >= Math.abs(_bDy) ? (_bDx < 0 ? -420 : 420) : _bDx;
        var salidaY = Math.abs(_bDy) > Math.abs(_bDx) ? (_bDy < 0 ? -420 : 420) : _bDy;
        b.style.transform = 'translate(calc(-50% + ' + salidaX + 'px), calc(-50% + ' + salidaY + 'px))';
        b.style.opacity = '0';
        setTimeout(function() {
            b.style.display = 'none';
            b.style.transform = 'translate(-50%, -50%)';
        }, 220);
    } else {
        b.style.transform = 'translate(-50%, -50%)';
        b.style.opacity = '1';
        if (_bocadilloTimer) clearTimeout(_bocadilloTimer);
        _bocadilloTimer = setTimeout(function() { window.ocultarBocadillo(); }, 3500);
    }
    _bDx = 0; _bDy = 0;
};

function mostrarBocadilloNota(dateKey, nota) {
    var b = document.getElementById('bocadilloNotaLaboral');
    var tb = document.getElementById('textoBocadilloLaboral');
    if (tb) tb.textContent = nota;
    if (b) {
        _bocadilloIgnorarClickHasta = 0;
        b.style.display = 'block';
        b.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
        b.style.transform = 'translate(-50%, -50%)';
        b.style.opacity = '0';
        setTimeout(function(){ b.style.opacity = '1'; }, 10);
        if (_bocadilloTimer) clearTimeout(_bocadilloTimer);
        _bocadilloTimer = setTimeout(function() { window.ocultarBocadillo(); }, 3500);
    }
}

function _renderCalendarioLaboral() {
    if (!window._sesionConfirmada) return;
    var mes = window._calLaboral.mes;
    var anio = window._calLaboral.anio;
    var hoy = new Date(); hoy.setHours(0,0,0,0);
    var nombresMeses = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
    var nombresDias = ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
    var primerDia = new Date(anio, mes, 1);
    var diasMes = new Date(anio, mes+1, 0).getDate();
    var offset = (primerDia.getDay() + 6) % 7;
    var diasAnterior = new Date(anio, mes, 0).getDate();
    var turnoActivo = window._calLaboral.turnoSeleccionado;
    var horario = window._horarioLaboral;

    // Construir array de 42 celdas
    var allDays = [];
    for (var s = 0; s < offset; s++) {
        allDays.push({ dia: diasAnterior - offset + s + 1, esDelMes: false, date: new Date(anio, mes-1, diasAnterior-offset+s+1) });
    }
    for (var dia = 1; dia <= diasMes; dia++) {
        allDays.push({ dia: dia, esDelMes: true, date: new Date(anio, mes, dia) });
    }
    var resto = 42 - allDays.length;
    for (var s2 = 1; s2 <= resto; s2++) {
        allDays.push({ dia: s2, esDelMes: false, date: new Date(anio, mes+1, s2) });
    }

    var rowsHTML = '';
    for (var row = 0; row < 6; row++) {
        var rowDays = allDays.slice(row*7, row*7+7);
        if (!rowDays.length) break;

        var semNum = _getWeekNumber(rowDays[0].date);

        // Color de la semana: el turno más frecuente entre los días asignados
        var counts = {};
        rowDays.forEach(function(cell) {
            var t = horario[_toDateKey(cell.date)];
            if (t) counts[t] = (counts[t] || 0) + 1;
        });
        var turnoSemana = null, maxC = 0;
        Object.keys(counts).forEach(function(k) { if (counts[k] > maxC) { maxC = counts[k]; turnoSemana = k; } });
        var semColor = turnoSemana ? _turnoColor(turnoSemana).border : '#f97316';
        var rowBorder = turnoSemana ? _turnoColor(turnoSemana).border : 'transparent';
        var rowBg = turnoSemana ? _turnoColor(turnoSemana).bg.replace('0.18','0.05') : 'transparent';

        function _getEffectiveTurno(dDate, dDateKey) {
            var t = horario[dDateKey];
            if (t) return t;
            var dmd = String(dDate.getMonth() + 1).padStart(2,'0') + '-' + String(dDate.getDate()).padStart(2,'0');
            if (_FESTIVOS_FIJOS[dmd]) return 'festivo';
            return null;
        }

        var daysHTML = rowDays.map(function(cell, i) {
            var dateKey = _toDateKey(cell.date);
            var esHoy = cell.date.getTime() === hoy.getTime();
            
            var effectiveTurno = _getEffectiveTurno(cell.date, dateKey);
            var col = effectiveTurno ? _turnoColor(effectiveTurno) : null;
            
            var dmd = String(cell.date.getMonth() + 1).padStart(2,'0') + '-' + String(cell.date.getDate()).padStart(2,'0');
            var descFestivo = _FESTIVOS_FIJOS[dmd];

            var notaStr = _getNota(dateKey);
            var tieneNota = notaStr ? true : false;
            var notaDot = tieneNota ? '<div style="position:absolute;top:3px;right:3px;width:6px;height:6px;border-radius:50%;background:#ef4444;box-shadow:0 0 4px rgba(239,68,68,0.5);"></div>' : '';

            var pEvents = 'onclick="labClick(event, \''+dateKey+'\')" ontouchstart="labTouchStart(\''+dateKey+'\')" ontouchend="labTouchEnd()" ontouchcancel="labTouchEnd()" onmousedown="labTouchStart(\''+dateKey+'\')" onmouseup="labTouchEnd()" onmouseleave="labTouchEnd()" oncontextmenu="labContextMenu(event)"';
            var btnStyle = 'user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;width:100%;height:100%;border-radius:50%;cursor:pointer;display:flex;align-items:center;justify-content:center;position:relative;z-index:1;';

            if (!col) {
                var dayBg = esHoy ? 'rgba(255,255,255,0.08)' : 'transparent';
                var txtC = !cell.esDelMes ? '#1e293b' : (esHoy ? '#f1f5f9' : '#94a3b8');
                return '<div style="flex:1;aspect-ratio:1;display:flex;align-items:center;justify-content:center;padding:2px;">'
                    + '<button '+pEvents+' style="'+btnStyle+'background:'+dayBg+';border:none;color:'+txtC+';font-size:13px;font-weight:500;">'
                    + cell.dia + notaDot + '</button></div>';
            }

            var prevTurno = i > 0 ? _getEffectiveTurno(rowDays[i-1].date, _toDateKey(rowDays[i-1].date)) : null;
            var nextTurno = i < 6 ? _getEffectiveTurno(rowDays[i+1].date, _toDateKey(rowDays[i+1].date)) : null;
            var conectaIzq = prevTurno === effectiveTurno;
            var conectaDer = nextTurno === effectiveTurno;

            var rTL = conectaIzq ? '0' : '10px';
            var rBL = conectaIzq ? '0' : '10px';
            var rTR = conectaDer ? '0' : '10px';
            var rBR = conectaDer ? '0' : '10px';
            var borderRadius = rTL+' '+rTR+' '+rBR+' '+rBL;
            var w = (conectaIzq && conectaDer) ? 'calc(100% + 4px)' : (conectaIzq || conectaDer) ? 'calc(100% + 2px)' : '100%';
            var ml = conectaIzq ? '-2px' : '0';
            var mr = conectaDer ? '-2px' : '0';
            var borderStyle = 'border:1.5px solid '+col.border+';'
                + (conectaIzq ? 'border-left:none;' : '')
                + (conectaDer ? 'border-right:none;' : '');
                
            var styleRect = btnStyle.replace('width:100%', 'width:'+w).replace('border-radius:50%', 'border-radius:'+borderRadius) 
                          + 'margin-left:'+ml+';margin-right:'+mr+';background:'+col.bg+';'+borderStyle+'color:'+col.txt+';font-size:13px;font-weight:800;';

            var titleAttr = (descFestivo && !horario[dateKey]) ? 'title="Festivo: '+descFestivo+'"' : '';

            return '<div style="flex:1;aspect-ratio:1;display:flex;align-items:center;justify-content:center;padding:2px;overflow:visible;" '+titleAttr+'>'
                + '<button '+pEvents+' style="'+styleRect+'">'
                + cell.dia 
                + (descFestivo && horario[dateKey] ? '<div style="position:absolute;bottom:3px;bottom:2px;width:4px;height:4px;border-radius:50%;background:#c084fc;"></div>' : '') 
                + notaDot
                + '</button></div>';
        }).join('');

        rowsHTML += '<div style="display:flex;align-items:center;margin-bottom:3px;padding:0 4px;">'
            + '<div style="width:32px;flex-shrink:0;text-align:center;color:'+semColor+';font-size:10px;font-weight:700;">S'+semNum+'</div>'
            + daysHTML
            + '</div>';
    }

    var turnoActiColor = turnoActivo ? _turnoColor(turnoActivo) : null;
    var turnoIndicador = turnoActivo
        ? '<div style="display:flex;align-items:center;gap:8px;background:'+turnoActiColor.bg+';border:1px solid '+turnoActiColor.border+';border-radius:10px;padding:8px 12px;margin-bottom:12px;">'
            + '<span class="material-symbols-rounded" style="color:'+turnoActiColor.txt+';font-size:16px;">'+(turnoActivo==='mañana'?'wb_sunny':turnoActivo==='tarde'?'nights_stay':turnoActivo==='vacaciones'?'beach_access':turnoActivo==='festivo'?'celebration':'more_horiz')+'</span>'
            + '<span style="color:'+turnoActiColor.txt+';font-size:12px;font-weight:700;flex:1;">Toca días para marcar: '+turnoActivo+'</span>'
            + '<button onclick="cancelarTurnoLaboral()" style="background:none;border:none;color:#64748b;cursor:pointer;padding:0;display:flex;"><span class="material-symbols-rounded" style="font-size:16px;">close</span></button>'
          + '</div>'
        : '';

    var html = '<div style="padding:0 4px;">'
        + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;padding:0 4px;">'
            + '<button onclick="calLaboralNav(-1)" style="width:36px;height:36px;border-radius:10px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);color:#60a5fa;cursor:pointer;display:flex;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="display:flex;align-items:center;justify-content:center;width:20px;height:20px;margin:auto;font-size:20px;line-height:1;text-align:center;">chevron_left</span></button>'
            + '<div onmousedown="labTitleTouchStart()" onmouseup="labTitleTouchEnd()" onmouseleave="labTitleTouchEnd()" ontouchstart="labTitleTouchStart()" ontouchend="labTitleTouchEnd()" ontouchcancel="labTitleTouchEnd()" oncontextmenu="event.preventDefault()" style="text-align:center;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;cursor:pointer;" title="Mantén pulsado para ir a hoy">'
                + '<div style="color:white;font-size:18px;font-weight:800;">'+nombresMeses[mes]+'</div>'
                + '<div style="color:#475569;font-size:13px;font-weight:600;">'+anio+'</div>'
            + '</div>'
            + '<button onclick="calLaboralNav(1)" style="width:36px;height:36px;border-radius:10px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);color:#60a5fa;cursor:pointer;display:flex;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="display:flex;align-items:center;justify-content:center;width:20px;height:20px;margin:auto;font-size:20px;line-height:1;text-align:center;">chevron_right</span></button>'
        + '</div>'
        + turnoIndicador
        + '<div style="display:flex;align-items:center;margin-bottom:6px;padding:0 4px;">'
            + '<div style="width:32px;flex-shrink:0;"></div>'
            + nombresDias.map(function(d){ return '<div style="flex:1;text-align:center;color:#475569;font-size:11px;font-weight:700;">'+d+'</div>'; }).join('')
        + '</div>'
        + rowsHTML
        + '<div style="display:flex;gap:8px;justify-content:center;margin-top:18px;margin-bottom:4px;flex-wrap:nowrap;white-space:nowrap;">'
            + '<div style="display:flex;align-items:center;gap:3px;"><div style="width:10px;height:10px;flex-shrink:0;border-radius:50%;border:1.5px solid #10b981;background:rgba(16,185,129,0.15);"></div><span style="color:#64748b;font-size:10px;font-weight:600;">Mañana</span></div>'
            + '<div style="display:flex;align-items:center;gap:3px;"><div style="width:10px;height:10px;flex-shrink:0;border-radius:50%;border:1.5px solid #3b82f6;background:rgba(59,130,246,0.15);"></div><span style="color:#64748b;font-size:10px;font-weight:600;">Tarde</span></div>'
            + '<div style="display:flex;align-items:center;gap:3px;"><div style="width:10px;height:10px;flex-shrink:0;border-radius:50%;border:1.5px solid #eab308;background:rgba(234,179,8,0.15);"></div><span style="color:#64748b;font-size:10px;font-weight:600;">Vacaciones</span></div>'
            + '<div style="display:flex;align-items:center;gap:3px;"><div style="width:10px;height:10px;flex-shrink:0;border-radius:50%;border:1.5px solid rgba(168,85,247,0.5);background:rgba(168,85,247,0.12);"></div><span style="color:#64748b;font-size:10px;font-weight:600;">Festivo</span></div>'
            + '<div style="display:flex;align-items:center;gap:3px;"><div style="width:10px;height:10px;flex-shrink:0;border-radius:50%;border:1.5px solid #ef4444;background:rgba(239,68,68,0.15);"></div><span style="color:#64748b;font-size:10px;font-weight:600;">Otros</span></div>'
        + '</div>'
    + '</div>';

    var _diasMesEl = document.getElementById('calLaboralDiasMes'); if (_diasMesEl) _diasMesEl.textContent = diasMes;
    document.getElementById('calLaboralContenido').innerHTML = html;
}

_cargarHorarioLaboral();

document.addEventListener('seniorplazapp:sesion-confirmada', function () { _cargarHorarioLaboral(); });


// ── Pastillas Calendario: icono Material Rounded / miniatura propia ──
var _PASTILLAS_LABORAL = {
    vac: { titulo:'Vacaciones', unidad:'dias', icono:'beach_access', color:'#fde047', input:'labVacaciones', anio:'labVacacionesAnio', label:'lblVacaciones' },
    ap:  { titulo:'Propios', unidad:'dias', icono:'person', color:'#d8b4fe', input:'labAsuntosPropios', anio:'labAsuntosPropiosAnio', label:'lblAsuntosPropios' },
    hc:  { titulo:'Convenio', unidad:'horas', icono:'handshake', color:'#93c5fd', input:'labHorasConvenio', anio:'labHorasConvenioAnio', label:'lblHorasConvenio' },
    ot:  { titulo:'Otros', unidad:'dias', icono:'category', color:'#fca5a5', input:'labOtros', anio:'labOtrosAnio', label:'lblOtros' }
};
function _nombrePastillaLaboral(key, d) {
    var n = d && typeof d.n === 'string' ? d.n.trim() : '';
    return n || _PASTILLAS_LABORAL[key].titulo;
}
function _unidadPastillaLaboral(key, d) {
    return (d && (d.u === 'dias' || d.u === 'horas')) ? d.u : _PASTILLAS_LABORAL[key].unidad;
}
function _textoUnidadPastillaLaboral(unidad, valor) {
    var singular = parseFloat(valor) === 1;
    if (unidad === 'horas') return singular ? 'hora' : 'horas';
    return singular ? 'día' : 'días';
}
function _escPastillaLaboral(txt) {
    return String(txt == null ? '' : txt).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function _htmlIconoPastillaLaboral(key, mini) {
    var cfg = _PASTILLAS_LABORAL[key];
    if (mini && (mini.iconoImagen || mini.imagen)) return '<img src="'+(mini.iconoImagen||mini.imagen)+'" style="width:28px;height:28px;object-fit:contain;display:block;">';
    if (mini && mini.svgData && typeof _catIconHTML === 'function') return _catIconHTML({icon:mini.icono||mini.icon||cfg.icono,color:mini.color||cfg.color,iconColor:mini.iconColor||cfg.color,svgData:mini.svgData},24);
    var icono = (mini && (mini.icono||mini.icon)) || cfg.icono;
    var color = (mini && (mini.iconColor||mini.color)) || cfg.color;
    return '<span class="material-symbols-rounded" style="color:'+color+';font-size:24px;font-variation-settings:\'FILL\' 1,\'wght\' 500,\'GRAD\' 0,\'opsz\' 24;">'+icono+'</span>';
}
function _renderPastillasLaboral() {
    var ext = (window._horarioLaboral && window._horarioLaboral._extra) || {};
    Object.keys(_PASTILLAS_LABORAL).forEach(function(key){
        var cfg=_PASTILLAS_LABORAL[key], d=ext[key]||{};
        var num=document.getElementById('pastillaNum-'+key);
        if(num){ var v=(d.v===''||d.v==null)?0:d.v; num.textContent=v; num.style.color=(parseFloat(v)===0)?'#64748b':'white'; }
        var tit=document.getElementById('pastillaTitulo-'+key); if(tit) tit.textContent=_nombrePastillaLaboral(key,d);
        var uni=document.getElementById(cfg.label); if(uni) uni.textContent=_textoUnidadPastillaLaboral(_unidadPastillaLaboral(key,d), d.v);
        var an=document.getElementById('pastillaAnio-'+key); if(an) an.textContent=d.a||window._calLaboral.anio;
        var ic=document.getElementById('pastillaIcono-'+key); if(ic) ic.innerHTML=_htmlIconoPastillaLaboral(key,d.m||null);
    });
}
function abrirEditarPastillaLaboral(key) {
    var cfg=_PASTILLAS_LABORAL[key]; if(!cfg) return;
    var ext=(window._horarioLaboral&&window._horarioLaboral._extra)||{}; var d=ext[key]||{};
    window._pastillaLaboralEditando=key;
    window._pastillaLaboralMiniatura=d.m||null;
    window._pastillaLaboralUnidad=_unidadPastillaLaboral(key,d);
    var nombreActual=_nombrePastillaLaboral(key,d);
    var viejo=document.getElementById('modalEditarPastillaLaboral'); if(viejo) viejo.remove();
    var modal=document.createElement('div'); modal.id='modalEditarPastillaLaboral';
    modal.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,0.75);z-index:10055;display:flex;align-items:center;justify-content:center;padding:18px;overscroll-behavior:contain;';
    modal.innerHTML='<div style="background:#0f172a;border:1px solid rgba(255,255,255,0.12);border-radius:24px;width:100%;max-width:340px;padding:20px;box-sizing:border-box;">'
      +'<div style="color:white;font-size:16px;font-weight:900;margin-bottom:16px;">Editar '+_escPastillaLaboral(nombreActual)+'</div>'
      +'<div style="margin-bottom:14px;"><label style="display:block;color:#64748b;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:6px;">Nombre</label>'
      +'<input id="pastillaEditNombre" type="text" maxlength="24" value="'+_escPastillaLaboral(nombreActual)+'" placeholder="'+_escPastillaLaboral(cfg.titulo)+'" style="width:100%;height:52px;box-sizing:border-box;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.12);border-radius:14px;padding:13px 14px;color:white;font-size:16px;font-weight:800;outline:none;"></div>'
      +'<div style="margin-bottom:14px;"><label style="display:block;color:#64748b;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:6px;">Unidad</label>'
      +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">'
      +'<button type="button" id="pastillaUnidadDias" onclick="_elegirUnidadPastillaLaboral(\'dias\')" style="height:44px;border-radius:14px;font-size:13px;font-weight:900;letter-spacing:0.04em;cursor:pointer;font-family:inherit;">DÍAS</button>'
      +'<button type="button" id="pastillaUnidadHoras" onclick="_elegirUnidadPastillaLaboral(\'horas\')" style="height:44px;border-radius:14px;font-size:13px;font-weight:900;letter-spacing:0.04em;cursor:pointer;font-family:inherit;">HORAS</button>'
      +'</div></div>'
      +'<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:18px;">'
      +'<div style="min-width:0;"><label id="pastillaEditCantidadLabel" style="display:block;color:#64748b;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:6px;">'+(window._pastillaLaboralUnidad==='horas'?'Horas':'Días')+'</label>'
      +'<input id="pastillaEditDias" type="number" inputmode="numeric" value="'+(d.v||'')+'" placeholder="0" style="width:100%;height:52px;box-sizing:border-box;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.12);border-radius:14px;padding:13px 6px;color:white;font-size:16px;font-weight:800;outline:none;text-align:center;"></div>'
      +'<div style="min-width:0;"><label style="display:block;color:#64748b;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:6px;text-align:left;">Año</label>'
      +'<input id="pastillaEditAnio" type="number" inputmode="numeric" value="'+(d.a||window._calLaboral.anio)+'" style="width:100%;height:52px;box-sizing:border-box;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.12);border-radius:14px;padding:13px 6px;color:white;font-size:16px;font-weight:800;outline:none;text-align:center;"></div>'
      +'<div style="min-width:0;"><label style="display:block;color:#64748b;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:6px;text-align:left;">Miniatura</label>'
      +'<div id="pastillaEditMiniatura"></div></div></div>'
      +'<div style="display:flex;gap:10px;"><button type="button" onclick="cerrarEditarPastillaLaboral()" style="flex:1;padding:13px;border-radius:14px;border:1px solid rgba(255,255,255,0.14);background:transparent;color:#94a3b8;font-size:14px;font-weight:800;cursor:pointer;">Cancelar</button>'
      +'<button type="button" onclick="guardarEditarPastillaLaboral()" style="flex:2;padding:13px;border-radius:14px;border:1px solid '+cfg.color+';background:transparent;color:'+cfg.color+';font-size:14px;font-weight:900;cursor:pointer;">Guardar</button></div></div>';
    modal.addEventListener('click',function(e){ if(e.target===modal) cerrarEditarPastillaLaboral(); });
    document.body.appendChild(modal);
    _elegirUnidadPastillaLaboral(window._pastillaLaboralUnidad);
    _renderBotonMiniaturaPastillaLaboral();
    if(document.activeElement&&document.activeElement.blur) document.activeElement.blur();
}
function _renderBotonMiniaturaPastillaLaboral() {
    var cont=document.getElementById('pastillaEditMiniatura'); if(!cont) return;
    var key=window._pastillaLaboralEditando, cfg=_PASTILLAS_LABORAL[key], mini=window._pastillaLaboralMiniatura;
    cont.innerHTML='<button type="button" title="'+(mini&&(mini.iconoImagen||mini.imagen)?'Foto propia':'Icono y color')+'" data-color-icono="'+cfg.color+'" data-bg-color="'+cfg.color+'" onclick="_abrirSelectorMiniaturaPastillaLaboral(this)" style="display:flex;align-items:center;justify-content:center;gap:6px;width:100%;height:52px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);border-radius:14px;padding:6px;cursor:pointer;box-sizing:border-box;">'
      +'<span style="width:32px;height:32px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">'+_htmlIconoPastillaLaboral(key,mini)+'</span>'
      +'<span class="material-symbols-rounded" style="color:#64748b;font-size:18px;flex-shrink:0;">edit</span></button>';
}
function _abrirSelectorMiniaturaPastillaLaboral(btn) {
    window._huchaIconPickerCallback=function(sel){
        if(sel.imagen){
            var aplicar=function(foto){ window._pastillaLaboralMiniatura=Object.assign({},window._pastillaLaboralMiniatura||{},{iconoImagen:foto}); _renderBotonMiniaturaPastillaLaboral(); };
            if(typeof _comprimirFotoRecordatorio==='function') _comprimirFotoRecordatorio(sel.imagen,aplicar); else aplicar(sel.imagen);
            return;
        }
        window._pastillaLaboralMiniatura={icono:sel.icon||_PASTILLAS_LABORAL[window._pastillaLaboralEditando].icono,color:sel.color||null,iconColor:sel.iconColor||sel.color||null,bgGradient:sel.bgGradient||null,svgData:sel.svgData||null,iconoImagen:null};
        _renderBotonMiniaturaPastillaLaboral();
    };
    if(typeof abrirSelectorIconos==='function') abrirSelectorIconos(btn);
}
function _elegirUnidadPastillaLaboral(unidad) {
    window._pastillaLaboralUnidad = (unidad === 'horas') ? 'horas' : 'dias';
    var cfg=_PASTILLAS_LABORAL[window._pastillaLaboralEditando]; if(!cfg) return;
    [['pastillaUnidadDias','dias'],['pastillaUnidadHoras','horas']].forEach(function(par){
        var btn=document.getElementById(par[0]); if(!btn) return;
        var activa = window._pastillaLaboralUnidad === par[1];
        btn.style.border='1px solid '+(activa?cfg.color:'rgba(255,255,255,0.14)');
        btn.style.background=activa?'rgba(255,255,255,0.06)':'transparent';
        btn.style.color=activa?cfg.color:'#94a3b8';
    });
    var lbl=document.getElementById('pastillaEditCantidadLabel');
    if(lbl) lbl.textContent = window._pastillaLaboralUnidad === 'horas' ? 'Horas' : 'Días';
}
function cerrarEditarPastillaLaboral(){ var m=document.getElementById('modalEditarPastillaLaboral'); if(m)m.remove(); }
function guardarEditarPastillaLaboral(){
    var key=window._pastillaLaboralEditando, cfg=_PASTILLAS_LABORAL[key]; if(!cfg) return;
    if(!window._horarioLaboral) window._horarioLaboral={};
    if(!window._horarioLaboral._extra) window._horarioLaboral._extra={};
    var dias=document.getElementById('pastillaEditDias').value;
    var anio=document.getElementById('pastillaEditAnio').value;
    var nombre=document.getElementById('pastillaEditNombre').value.trim() || cfg.titulo;
    var unidad=(window._pastillaLaboralUnidad==='horas')?'horas':'dias';
    window._horarioLaboral._extra[key]={v:dias,a:anio,m:window._pastillaLaboralMiniatura||null,n:nombre,u:unidad};
    var inp=document.getElementById(cfg.input); if(inp)inp.value=dias;
    var ain=document.getElementById(cfg.anio); if(ain)ain.value=anio;
    _guardarHorarioLaboralExtra();
    // _guardarHorarioLaboralExtra reconstruye _extra conservando m, n y u
    cerrarEditarPastillaLaboral(); _renderPastillasLaboral();
}
