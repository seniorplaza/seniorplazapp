
window._editTareaId   = null;
window._editTareaTipo = null;
window._editTareaFrecSel  = 'todos_dias';
window._editTareaDiasSel  = [];
window._editTareaCadaXDias = 2;
window._editTareaVecesPeriodo = 3;
window._editTareaVecesPeriodoPer = 'semana';
window._editTareaSubitems = [];
window._editRecordatorioTimerMinutes = null;
window._editRecordatorioTimerTargetAt = '';
window._editRecordatorioTimerSegundos = 0;
window._editRecordatorioTimerSegundosInicial = 0;
window._editRecordatorioRuedas = null;

function _editRecordatorioBuildData(minutes) {
    if (typeof _agendaBuildReminderTimerData === 'function') return _agendaBuildReminderTimerData(minutes);
    var mins = Math.max(1, parseInt(minutes, 10) || 0);
    if (!mins) return null;
    var target = new Date(Date.now() + mins * 60000);
    var pad = function(v) { return String(v).padStart(2, '0'); };
    return {
        minutes: mins,
        targetAt: target.toISOString(),
        fecha: target.getFullYear() + '-' + pad(target.getMonth() + 1) + '-' + pad(target.getDate()),
        hora: pad(target.getHours()) + ':' + pad(target.getMinutes())
    };
}

function _editRecordatorioFmtTarget(targetAt) {
    if (typeof _agendaFormatReminderTimer === 'function') return _agendaFormatReminderTimer(targetAt);
    var target = new Date(targetAt);
    if (isNaN(target.getTime())) return '';
    var diffMs = target.getTime() - Date.now();
    if (diffMs <= 0) return 'Vencido';
    var totalMinutes = Math.ceil(diffMs / 60000);
    if (totalMinutes < 60) return 'En ' + totalMinutes + ' min';
    var hours = Math.floor(totalMinutes / 60);
    var mins = totalMinutes % 60;
    return 'En ' + hours + ' h' + (mins ? ' ' + mins + ' min' : '');
}

function _editRecordatorioDataFromTarget(targetAt, minutesFallback) {
    var target = targetAt ? new Date(targetAt) : null;
    if (!target || isNaN(target.getTime())) return null;
    var mins = Math.max(1, parseInt(minutesFallback, 10) || Math.ceil((target.getTime() - Date.now()) / 60000) || 1);
    var pad = function(v) { return String(v).padStart(2, '0'); };
    return {
        minutes: mins,
        targetAt: target.toISOString(),
        fecha: target.getFullYear() + '-' + pad(target.getMonth() + 1) + '-' + pad(target.getDate()),
        hora: pad(target.getHours()) + ':' + pad(target.getMinutes())
    };
}

function _renderEditRecordatorioTimerUI() {
    var chips = document.getElementById('editRecordatorioTimerChips');
    var summary = document.getElementById('editRecordatorioTimerSummary');
    var presets = [10, 30, 60, 120];
    var segundos = window._editRecordatorioTimerSegundos || 0;
    if (chips) {
        // Chips construidos una sola vez: antes se reescribía el
        // innerHTML en cada cambio de valor de las ruedas al deslizar.
        if (!chips._timerChips) {
            chips.innerHTML = presets.map(function (mins) {
                return '<button type="button" data-edit-timer-chip="' + mins + '" onclick="editRecordatorioSetTimer(' + mins + ')" style="height:34px;padding:0 12px;border-radius:999px;border:1px solid rgba(71,85,105,0.45);background:rgba(15,23,42,0.72);color:#94a3b8;font-size:12px;font-weight:700;cursor:pointer;box-shadow:none;">' + (mins >= 60 ? (mins / 60) + ' hora' + (mins > 60 ? 's' : '') : mins + ' min') + '</button>';
            }).join('');
            chips._timerChips = chips.querySelectorAll('[data-edit-timer-chip]');
        }
        chips._timerChips.forEach(function (chip) {
            var mins = parseInt(chip.getAttribute('data-edit-timer-chip') || '0', 10);
            var active = mins * 60 === segundos;
            if (chip._timerActivo === active) return;
            chip._timerActivo = active;
            chip.style.borderColor = active ? 'rgba(34,211,238,0.7)' : 'rgba(71,85,105,0.45)';
            chip.style.background = active ? 'rgba(34,211,238,0.14)' : 'rgba(15,23,42,0.72)';
            chip.style.color = active ? '#67e8f9' : '#94a3b8';
            chip.style.boxShadow = active ? '0 0 0 3px rgba(34,211,238,0.12)' : 'none';
        });
    }
    if (summary) {
        var texto, color;
        if (segundos > 0 && typeof _agendaBuildReminderTimerDataSegundos === 'function') {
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

function editRecordatorioSetTimer(minutes) {
    var segundos = Math.max(0, (parseInt(minutes, 10) || 0) * 60);
    window._editRecordatorioTimerSegundos = segundos;
    window._editRecordatorioTimerMinutes = segundos ? Math.round(segundos / 60) : null;
    window._editRecordatorioTimerTargetAt = '';
    if (window._editRecordatorioRuedas) window._editRecordatorioRuedas.setSegundos(segundos, true);
    _renderEditRecordatorioTimerUI();
}

function editRecordatorioClearTimer() {
    window._editRecordatorioTimerMinutes = null;
    window._editRecordatorioTimerTargetAt = '';
    window._editRecordatorioTimerSegundos = 0;
    window._editRecordatorioCustomAplicado = null;
    var custom = document.getElementById('editRecordatorioTimerCustom');
    if (custom) custom.value = '';
    if (window._editRecordatorioRuedas) window._editRecordatorioRuedas.setSegundos(0, true);
    _renderEditRecordatorioTimerUI();
}

// Botón Aplicar del campo Minutos: fija el timer y lo enseña en el
// resumen. Antes esta función no existía y Aplicar no hacía nada.
function editRecordatorioAplicarTimerCustom() {
    var custom = document.getElementById('editRecordatorioTimerCustom');
    var minutos = custom ? parseInt(custom.value, 10) : 0;
    if (!minutos || minutos < 1) {
        if (typeof _mostrarToast === 'function') _mostrarToast('warning', '#f59e0b', 'Pon los minutos del timer');
        return false;
    }
    minutos = Math.min(10080, minutos);
    if (custom) custom.value = String(minutos);
    window._editRecordatorioCustomAplicado = minutos;
    editRecordatorioSetTimer(minutos);
    return true;
}

function _editTareaAddSubitem() {
    const input = document.getElementById('editTareaSubitemInput');
    if (!input || !input.value.trim()) return;
    window._editTareaSubitems.push({ texto: input.value.trim(), completado: false });
    input.value = '';
    _editTareaRenderSubitems();
}

function _editTareaRenderSubitems() {
    const list = document.getElementById('editTareaSubitemList');
    if (!list) return;
    list.innerHTML = window._editTareaSubitems.map((it, i) => `
        <div data-idx="${i}" style="display:flex;align-items:center;gap:8px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.07);border-radius:10px;padding:10px 12px;">
            <span class="edit-subitem-drag material-symbols-rounded" style="color:#475569;font-size:16px;flex-shrink:0;cursor:grab;touch-action:none;">drag_indicator</span>
            <span style="color:#e2e8f0;font-size:13px;flex:1;">${it.texto}</span>
            <button onclick="_editTareaDeleteSubitem(${i})" style="background:none;border:none;color:#64748b;cursor:pointer;padding:0;display:flex;">
                <span class="material-symbols-rounded" style="font-size:18px;">delete</span>
            </button>
        </div>`).join('');
    if (list._sortable) { list._sortable.destroy(); list._sortable = null; }
    const _initSubitemSortable = () => {
        list._sortable = new Sortable(list, {
            handle: '.edit-subitem-drag',
            animation: 150,
            ghostClass: 'subitem-sortable-ghost',
            chosenClass: 'subitem-sortable-chosen',
            dragClass: 'subitem-sortable-drag',
            forceFallback: true,
            fallbackClass: 'subitem-sortable-fallback',
            scroll: true,
            scrollSensitivity: 60,
            scrollSpeed: 10,
            onEnd: function(evt) {
                if (evt.oldIndex === evt.newIndex) return;
                const moved = window._editTareaSubitems.splice(evt.oldIndex, 1)[0];
                window._editTareaSubitems.splice(evt.newIndex, 0, moved);
                Array.from(list.children).forEach((el, i) => el.dataset.idx = i);
            }
        });
    };
    if (window.Sortable) {
        _initSubitemSortable();
    } else {
        const _s = document.createElement('script');
        _s.src = 'https://cdn.jsdelivr.net/npm/sortablejs@1.15.0/Sortable.min.js';
        _s.onload = _initSubitemSortable;
        document.head.appendChild(_s);
    }
}

function _editTareaDeleteSubitem(i) {
    window._editTareaSubitems.splice(i, 1);
    _editTareaRenderSubitems();
}

function abrirEditarTarea(id, tipo) {
    const arr = tipo === 'tarea' ? (window.agendaData.tareas||[]) : (window.agendaData.tareasRecurrentes||[]);
    const item = arr.find(x => x.id === id);
    if (!item) return;

    window._editTareaId   = id;
    window._editTareaTipo = tipo;
    window._editTareaFrecSel  = item.frecuencia || 'todos_dias';
    window._editTareaDiasSel  = [...(item.diasSemana||[])];

    const esRecurrente = tipo === 'tareaRecurrente';
    const esRecordatorio = tipo === 'tarea' && !!item.esRecordatorio;
    const color = esRecurrente ? '#60a5fa' : '#f59e0b';
    const subitemsWrap = document.getElementById('editTareaSubitemsWrap');
    const recordatoriosWrap = document.getElementById('editTareaRecordatoriosWrap');
    const recordatorioTimerWrap = document.getElementById('editRecordatorioTimerWrap');
    const categoriaWrap = document.getElementById('editTareaCatContainer');
    document.getElementById('editTareaTituloHeader').textContent = esRecurrente ? 'Editar tarea recurrente' : (esRecordatorio ? 'Editar recordatorio' : 'Editar tarea');
    document.getElementById('editTareaNombre').value = item.nombre || '';
    const _etd = document.getElementById('editTareaDesc'); _etd.value = item.nota || item.desc || ''; setTimeout(()=>{ _etd.style.height='auto'; _etd.style.height=_etd.scrollHeight+'px'; },0);
    window._editTareaSubitems = esRecordatorio ? [] : (item.subitems || []).map(s => ({ ...s }));
    _editTareaRenderSubitems();
    window._editTareaRecs = esRecordatorio ? [] : [...(item.recordatorios || (item.hora ? [item.hora] : []))];
    window._editTareaHora = '';
    _editRenderRecList('tarea');
    _editActualizarHoraDisp('tarea');
    window._editTareaCatObj = item.categoria || null;
    window._editTareaCatId = item.categoriaId || _editResolveCatId(item.categoria) || null;
    window._editTareaEtiqueta = item.etiqueta || null;
    if (categoriaWrap) categoriaWrap.style.display = 'block';
    var _catLabel = categoriaWrap ? categoriaWrap.querySelector('label') : null;
    if (_catLabel) _catLabel.textContent = esRecordatorio ? 'Miniatura' : 'Categoría';
    if (esRecordatorio) {
        // Miniatura propia (icono+color o foto), sin selector de categorías.
        window._editRecordatorioMiniatura = _miniaturaRecordatorioNormalizar(item.categoria);
        if (categoriaWrap) {
            categoriaWrap.innerHTML = (_catLabel ? _catLabel.outerHTML : '') +
                '<div id="editRecordatorioMiniatura"></div>';
            _renderBotonMiniaturaRecordatorio(
                document.getElementById('editRecordatorioMiniatura'),
                window._editRecordatorioMiniatura, 'editar');
        }
    } else {
        _editRenderCatDropdown('tarea');
    }
    if (subitemsWrap) subitemsWrap.style.display = esRecordatorio ? 'none' : 'block';
    if (recordatoriosWrap) recordatoriosWrap.style.display = esRecordatorio ? 'none' : 'block';
    if (recordatorioTimerWrap) recordatorioTimerWrap.style.display = esRecordatorio ? 'block' : 'none';
    document.getElementById('editTareaFechaWrap').style.display = esRecordatorio ? 'none' : 'block';
    if (esRecordatorio) {
        const recList = document.getElementById('editTareaRecList');
        if (recList) recList.innerHTML = '';
        var targetAt = item.timerTargetAt || ((item.fecha && item.hora) ? (item.fecha + 'T' + item.hora + ':00') : '');
        var targetDate = targetAt ? new Date(targetAt) : null;
        var segundosRestantes = targetDate && !isNaN(targetDate.getTime()) && targetDate.getTime() > Date.now()
            ? Math.round((targetDate.getTime() - Date.now()) / 1000)
            : Math.max(0, parseInt(item.timerSeconds, 10) || ((parseInt(item.timerMinutes, 10) || 0) * 60));
        window._editRecordatorioTimerMinutes = segundosRestantes > 0 ? Math.round(segundosRestantes / 60) : null;
        window._editRecordatorioTimerTargetAt = segundosRestantes > 0 && targetDate && targetDate.getTime() > Date.now() ? targetDate.toISOString() : '';
        window._editRecordatorioTimerSegundos = segundosRestantes;
        window._editRecordatorioTimerSegundosInicial = segundosRestantes;
        window._editRecordatorioRuedas = (typeof _crearRuedasTimer === 'function')
            ? _crearRuedasTimer(document.getElementById('editRecordatorioRuedas'), segundosRestantes,
                function (segundos) {
                    window._editRecordatorioTimerSegundos = segundos;
                    window._editRecordatorioTimerMinutes = segundos ? Math.round(segundos / 60) : null;
                    _renderEditRecordatorioTimerUI();
                })
            : null;
        var _customIn = document.getElementById('editRecordatorioTimerCustom');
        if (_customIn) _customIn.value = segundosRestantes > 0 ? String(Math.round(segundosRestantes / 60)) : '';
        window._editRecordatorioCustomAplicado = segundosRestantes > 0 ? Math.round(segundosRestantes / 60) : null;
        _renderEditRecordatorioTimerUI();
    }
    if (!esRecordatorio) {
        document.getElementById('editTareaFecha').value = item.fecha || '';
        const fmt = item.fecha ? new Date(item.fecha + 'T00:00:00').toLocaleDateString('es-ES', {day:'numeric',month:'short',year:'numeric'}) : 'Sin fecha';
        document.getElementById('editTareaFechaDisp').textContent = fmt;
    }
    document.getElementById('editTareaFrecWrap').style.display = esRecurrente ? 'block' : 'none';
    if (esRecurrente) { _renderEditTareaFrecGrid(); _renderEditTareaDiasSemana(); }
    document.getElementById('editTareaDiasSemanaWrap').style.display = esRecurrente && window._editTareaFrecSel === 'dias_semana' ? 'block' : 'none';
    if (esRecurrente) {
        window._editTareaCadaXDias = item.cadaXDias || 2;
        window._editTareaVecesPeriodo = item.vecesPeriodo || 3;
        window._editTareaVecesPeriodoPer = item.vecesPeriodoPer || 'semana';
        _renderEditTareaFrecDetalle();
    } else {
        const detailWrap = document.getElementById('editTareaFrecDetalleWrap');
        const detail = document.getElementById('editTareaFrecDetalle');
        if (detailWrap) detailWrap.style.display = 'none';
        if (detail) detail.innerHTML = '';
    }

    // Recordatorio: ruedas primero y nombre/descripción debajo, como
    // al añadir. Para tarea/recurrente se restaura el orden de siempre.
    var _nombreWrap = document.getElementById('editTareaNombreWrap');
    var _descLabel = document.getElementById('editTareaDescLabel');
    if (_descLabel) _descLabel.innerHTML = (esRecordatorio ? 'Descripción' : 'Nota')
        + ' <span style="color:#475569;font-weight:400;">(opcional)</span>';
    if (recordatorioTimerWrap && _nombreWrap && _nombreWrap.parentNode) {
        if (esRecordatorio) {
            _nombreWrap.parentNode.insertBefore(recordatorioTimerWrap, _nombreWrap);
        } else {
            var _guardarBtn = document.getElementById('editTareaGuardarBtn');
            if (_guardarBtn && _guardarBtn.parentNode === _nombreWrap.parentNode) {
                _nombreWrap.parentNode.insertBefore(recordatorioTimerWrap, _guardarBtn);
            }
        }
    }
    document.getElementById('modalEditarTarea').style.display = 'flex';
    // Sin autofocus: el teclado solo sale si David pulsa un campo.
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}

function cerrarEditarTarea() {
    document.getElementById('modalEditarTarea').style.display = 'none';
    window._editTareaId = null;
    window._editTareaTipo = null;
}

function _renderEditTareaFrecGrid() {
    const opciones = [
        { v:'todos_dias',    label:'Todos los días', icon:'event' },
        { v:'dias_semana',   label:'Días semana',    icon:'view_week' },
        { v:'cada_x_dias',   label:'Cada X días',    icon:'autorenew' },
        { v:'veces_periodo', label:'X veces/período',icon:'repeat' },
    ];
    const sel   = window._editTareaFrecSel;
    const color = '#60a5fa';
    document.getElementById('editTareaFrecGrid').innerHTML = opciones.map(o => `
        <button onclick="editTareaSelFrec('${o.v}')" style="display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:12px;border:1.5px solid ${sel===o.v?color:'rgba(255,255,255,0.08)'};background:${sel===o.v?'rgba(96,165,250,0.12)':'transparent'};color:${sel===o.v?color:'#64748b'};cursor:pointer;font-size:12px;font-weight:${sel===o.v?'700':'500'};">
            <span class="material-symbols-rounded" style="font-size:16px;">${o.icon}</span>${o.label}
        </button>`).join('');
    document.getElementById('editTareaDiasSemanaWrap').style.display = sel === 'dias_semana' ? 'block' : 'none';
}

function editTareaSelFrec(v) {
    window._editTareaFrecSel = v;
    _renderEditTareaFrecGrid();
    _renderEditTareaDiasSemana();
    _renderEditTareaFrecDetalle();
}

function _renderEditTareaFrecDetalle() {
    const wrap = document.getElementById('editTareaFrecDetalleWrap');
    const detalle = document.getElementById('editTareaFrecDetalle');
    if (!wrap || !detalle) return;
    const frec = window._editTareaFrecSel;
    if (frec === 'cada_x_dias') {
        wrap.style.display = 'block';
        detalle.innerHTML = `<div style="display:flex;align-items:center;gap:10px;"><span style="color:#94a3b8;font-size:13px;">Cada</span><input type="number" id="editTareaCadaXDias" min="2" max="365" value="${window._editTareaCadaXDias || 2}" oninput="window._editTareaCadaXDias=Math.max(2, +this.value || 2)" style="width:72px;background:#1e293b;border:1px solid rgba(59,130,246,0.3);border-radius:10px;color:#f1f5f9;font-size:15px;font-weight:700;padding:10px;outline:none;text-align:center;"><span style="color:#94a3b8;font-size:13px;">días</span></div>`;
    } else if (frec === 'veces_periodo') {
        wrap.style.display = 'block';
        detalle.innerHTML = `<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;"><input type="number" id="editTareaVecesPeriodo" min="1" max="30" value="${window._editTareaVecesPeriodo || 3}" oninput="window._editTareaVecesPeriodo=Math.max(1, +this.value || 1)" style="width:64px;background:#1e293b;border:1px solid rgba(59,130,246,0.3);border-radius:10px;color:#f1f5f9;font-size:15px;font-weight:700;padding:10px;outline:none;text-align:center;"><span style="color:#94a3b8;font-size:13px;">veces por</span><div class="agenda-period-chip-row">${['semana','mes','anio'].map(per => `<button type="button" onclick="editTareaSetVecesPeriodoPer('${per}')" class="agenda-period-chip ${(window._editTareaVecesPeriodoPer||'semana')===per?'is-active':''}">${per === 'anio' ? 'año' : per}</button>`).join('')}</div></div>`;
    } else {
        wrap.style.display = 'none';
        detalle.innerHTML = '';
    }
}

function editTareaSetVecesPeriodoPer(v) {
    window._editTareaVecesPeriodoPer = v;
    _renderEditTareaFrecDetalle();
}

function _renderEditTareaDiasSemana() {
    const dias  = ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
    const sel   = window._editTareaDiasSel;
    const color = '#60a5fa';
    document.getElementById('editTareaDiasSemana').innerHTML = dias.map((d,i) => `
        <button onclick="editTareaToggleDia(${i})" style="width:40px;height:40px;border-radius:50%;border:1.5px solid ${sel.includes(i)?color:'rgba(255,255,255,0.1)'};background:${sel.includes(i)?'rgba(96,165,250,0.15)':'transparent'};color:${sel.includes(i)?color:'#64748b'};cursor:pointer;font-size:12px;font-weight:700;">${d}</button>`).join('');
}

function editTareaToggleDia(i) {
    const idx = window._editTareaDiasSel.indexOf(i);
    if (idx >= 0) window._editTareaDiasSel.splice(idx,1); else window._editTareaDiasSel.push(i);
    _renderEditTareaDiasSemana();
}

function guardarEditarTarea() {
    const id   = window._editTareaId;
    const tipo = window._editTareaTipo;
    if (!id || !tipo) return;

    const arr  = tipo === 'tarea' ? (window.agendaData.tareas||[]) : (window.agendaData.tareasRecurrentes||[]);
    const item = arr.find(x => x.id === id);
    if (!item) return;

    if (tipo === 'tareaRecurrente' && window._editTareaFrecSel === 'dias_semana' && !(window._editTareaDiasSel || []).length) {
        if (typeof _mostrarToast === 'function') _mostrarToast('warning', '#f59e0b', 'Marca al menos un día de la semana');
        return;
    }

    var _nombreVal = document.getElementById('editTareaNombre').value.trim();
    if (item.esRecordatorio && !_nombreVal) {
        var _nombreInput = document.getElementById('editTareaNombre');
        _nombreInput.style.borderColor = '#ef4444';
        setTimeout(function () { _nombreInput.style.borderColor = 'rgba(59,130,246,0.25)'; }, 1200);
        if (typeof _mostrarToast === 'function') _mostrarToast('error', '#ef4444', 'Pon un nombre al recordatorio');
        return;
    }
    item.nombre = _nombreVal || item.nombre;
    const notaVal = document.getElementById('editTareaDesc').value.trim();
    item.nota = notaVal;
    item.desc = notaVal;
    if (item.esRecordatorio) {
        // Si escribió minutos y guardó sin pulsar Aplicar, se aplican
        // igual: nunca guardar «sin aviso» con minutos escritos.
        var _customPend = document.getElementById('editRecordatorioTimerCustom');
        var _customMins = _customPend ? parseInt(_customPend.value, 10) : 0;
        if (_customMins > 0 && _customMins !== window._editRecordatorioCustomAplicado
                && _customMins * 60 !== (window._editRecordatorioTimerSegundos || 0)) {
            editRecordatorioAplicarTimerCustom();
        }
        // Lo que marquen las ruedas H:M:S es el temporizador. Si no
        // se han tocado, se conserva el objetivo original exacto.
        var segundosRuedas = window._editRecordatorioRuedas
            ? window._editRecordatorioRuedas.getSegundos()
            : (window._editRecordatorioTimerSegundos || 0);
        window._editRecordatorioTimerSegundos = segundosRuedas;
        if (segundosRuedas > 0 && segundosRuedas !== window._editRecordatorioTimerSegundosInicial) {
            window._editRecordatorioTimerTargetAt = '';
        }
        delete item.subitems;
        delete item.etiqueta;
        // Miniatura propia elegida (icono+color o foto); nunca categoría.
        item.categoriaId = null;
        item.categoria = _miniaturaRecordatorioNormalizar(
            window._editRecordatorioMiniatura || item.categoria);
        var timerData = null;
        if (window._editRecordatorioTimerTargetAt) {
            timerData = _editRecordatorioDataFromTarget(window._editRecordatorioTimerTargetAt, window._editRecordatorioTimerMinutes || 1);
            if (timerData) timerData.seconds = window._editRecordatorioTimerSegundos || timerData.minutes * 60;
        } else if ((window._editRecordatorioTimerSegundos || 0) > 0
                && typeof _agendaBuildReminderTimerDataSegundos === 'function') {
            timerData = _agendaBuildReminderTimerDataSegundos(window._editRecordatorioTimerSegundos);
        }
        if (timerData) {
            // Reactivar un vencido/aceptado: sin desmarcar completada,
            // notificaciones y pastilla SP lo siguen saltando.
            item.completada = false;
            if (item.estado === 'completada') item.estado = 'pendiente';
            item.fecha = timerData.fecha;
            item.hora = timerData.hora;
            item.recordatorios = [timerData.hora];
            item.timerTargetAt = timerData.targetAt;
            item.timerMinutes = timerData.minutes;
            item.timerSeconds = timerData.seconds;
        } else {
            delete item.fecha;
            delete item.hora;
            delete item.recordatorios;
            delete item.timerTargetAt;
            delete item.timerMinutes;
            delete item.timerSeconds;
        }
    } else {
        item.subitems = window._editTareaSubitems.length ? window._editTareaSubitems : undefined;
    }

    if (!item.esRecordatorio) {
        item.recordatorios = [...(window._editTareaRecs || [])];
        item.hora = item.recordatorios[0] || '';
    }
    if (!item.esRecordatorio && window._editTareaCatId) {
        const cats = (window.finanzasData && window.finanzasData.categorias) || [];
        const cat = cats.find(c => c.id === window._editTareaCatId);
        if (cat) { item.categoriaId = cat.id; item.categoria = { icono: cat.icon, color: cat.color, nombre: cat.name, svgData: cat.svgData || null }; }
    }
    if (!item.esRecordatorio && window._editTareaEtiqueta !== undefined) item.etiqueta = window._editTareaEtiqueta;

    if (!item.esRecordatorio) {
        const fechaVal = document.getElementById('editTareaFecha').value;
        if (fechaVal) item.fecha = fechaVal;
    }

    if (tipo === 'tareaRecurrente') {
        item.frecuencia = window._editTareaFrecSel;
        item.diasSemana = window._editTareaFrecSel === 'dias_semana' ? [...window._editTareaDiasSel] : [];
        item.cadaXDias = window._editTareaFrecSel === 'cada_x_dias' ? Math.max(2, Number(window._editTareaCadaXDias) || 2) : null;
        item.vecesPeriodo = window._editTareaFrecSel === 'veces_periodo' ? Math.max(1, Number(window._editTareaVecesPeriodo) || 1) : null;
        item.vecesPeriodoPer = window._editTareaFrecSel === 'veces_periodo' ? (window._editTareaVecesPeriodoPer || 'semana') : null;
    }

    guardarAgendaData();
    cerrarEditarTarea();
    if (typeof renderDiario === 'function') renderDiario();
    if (typeof renderTareasSection === 'function') renderTareasSection();
    if (typeof _mostrarToast === 'function') {
        var mensaje = 'Cambios guardados';
        if (item.esRecordatorio) {
            if (item.timerTargetAt && new Date(item.timerTargetAt).getTime() > Date.now()) {
                var objetivo = new Date(item.timerTargetAt);
                var hoy = new Date();
                var mismoDia = objetivo.getFullYear() === hoy.getFullYear() && objetivo.getMonth() === hoy.getMonth() && objetivo.getDate() === hoy.getDate();
                mensaje = 'Recordatorio guardado · aviso ' + (mismoDia ? 'a las ' : 'el ' + String(objetivo.getDate()).padStart(2, '0') + '/' + String(objetivo.getMonth() + 1).padStart(2, '0') + ' a las ') + (item.hora || '');
            } else {
                mensaje = 'Recordatorio guardado sin aviso';
            }
        }
        _mostrarToast('check_circle','#10b981', mensaje);
    }
}

