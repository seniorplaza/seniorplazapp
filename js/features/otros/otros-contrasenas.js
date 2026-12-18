// Otros > Contraseñas: gestor de tarjetas foto + nombre + contraseña oculta.
// Datos en agendaData.contrasenas (snapshot local + Supabase, como Compra).
(function () {
    'use strict';
    var _editId = null;
    var _fotoTmp = '';
    var _grupoTmp = 'otras';
    var _visibles = {};
    var _filtro = 'todos';
    try { var _f = localStorage.getItem('contraGrupoFiltro'); if (_f === 'trabajo' || _f === 'otras' || _f === 'general') _filtro = _f === 'general' ? 'otras' : _f; } catch (e) {}
    function grupoDe(it) { return it && it.grupo === 'trabajo' ? 'trabajo' : 'otras'; }

    function lista() {
        if (!window.agendaData) window.agendaData = { habitos: [], tareasRecurrentes: [], tareas: [] };
        if (!Array.isArray(window.agendaData.contrasenas)) window.agendaData.contrasenas = [];
        window.agendaData.contrasenas.forEach(function (it) { if (it && it.grupo !== 'trabajo') it.grupo = 'otras'; });
        return window.agendaData.contrasenas;
    }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function guardar() { if (typeof window.guardarDatos === 'function') window.guardarDatos(); }

    window.renderContrasenas = function () {
        if (!window._sesionConfirmada) return;
        var grid = document.getElementById('contrasenas-grid');
        if (!grid) return;
        var todos = lista();
        ['todos', 'trabajo', 'otras'].forEach(function (g) {
            var tab = document.getElementById('tab-contra-' + g);
            if (!tab) return;
            var activo = _filtro === g;
            tab.style.border = activo ? '1px solid rgba(148,163,184,0.3)' : '1px solid transparent';
            tab.style.background = activo ? 'linear-gradient(135deg,rgba(30,41,59,0.9) 0%,rgba(51,65,85,0.8) 100%)' : 'transparent';
            tab.style.boxShadow = activo ? '0 0 12px rgba(148,163,184,0.2)' : 'none';
            tab.style.color = activo ? 'white' : '#64748b';
        });
        var items = _filtro === 'todos' ? todos : todos.filter(function (it) { return grupoDe(it) === _filtro; });
        var total = document.getElementById('totalContrasenas');
        if (total) total.textContent = items.length;
        if (!items.length) {
            grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:36px 16px;color:#64748b;">' +
                '<span class="material-symbols-rounded" style="font-size:40px;display:block;margin-bottom:8px;">key</span>' +
                '<div style="font-weight:700;color:#94a3b8;">' + (todos.length ? 'Sin contraseñas en este grupo' : 'Sin contraseñas todavía') + '</div>' +
                '<div style="font-size:12px;margin-top:4px;">Pulsa Añadir para guardar la primera.</div></div>';
            return;
        }
        grid.innerHTML = items.map(function (it) {
            var visible = !!_visibles[it.id];
            var foto = it.foto
                ? '<img src="' + esc(it.foto) + '" alt="" style="width:52px;height:52px;border-radius:14px;object-fit:cover;flex-shrink:0;">'
                : '<div style="width:52px;height:52px;border-radius:14px;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:rgba(148,163,184,0.12);border:1px solid rgba(148,163,184,0.25);"><span class="material-symbols-rounded" style="font-size:26px;color:#94a3b8;">key</span></div>';
            return '<div data-contra-id="' + esc(it.id) + '" style="background:rgba(15,23,42,0.6);border:1px solid rgba(51,65,85,0.6);border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:10px;">' +
                '<div style="display:flex;align-items:center;gap:12px;min-width:0;">' +
                '<span class="contra-drag material-symbols-rounded" title="Arrastra para reordenar" style="color:#64748b;font-size:20px;flex-shrink:0;cursor:grab;touch-action:none;margin-left:-6px;">drag_indicator</span>' + foto +
                '<div style="flex:1;min-width:0;font-weight:800;color:#fff;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(it.nombre) + '</div>' +
                '<div style="display:flex;gap:2px;margin-left:auto;flex-shrink:0;">' +
                '<button onclick="abrirModalContrasena(\'' + it.id + '\')" title="Editar" aria-label="Editar" style="background:none;border:none;cursor:pointer;color:#94a3b8;display:flex;padding:6px;">' +
                '<span class="material-symbols-rounded" style="font-size:20px;">edit</span></button>' +
                '<button onclick="borrarContrasena(\'' + it.id + '\')" title="Borrar" aria-label="Borrar" style="background:none;border:none;cursor:pointer;color:#94a3b8;display:flex;padding:6px;">' +
                '<span class="material-symbols-rounded" style="font-size:20px;">delete</span></button></div></div>' +
                '<div style="display:flex;align-items:center;gap:6px;background:rgba(2,6,23,0.55);border:1px solid rgba(51,65,85,0.5);border-radius:12px;padding:8px 6px 8px 12px;">' +
                '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#cbd5e1;font-family:monospace;font-size:14px;letter-spacing:1px;">' +
                (visible ? esc(it.contrasena) : '••••••••') + '</span>' +
                '<button onclick="toggleVerContrasena(\'' + it.id + '\')" title="' + (visible ? 'Ocultar' : 'Ver') + '" style="background:none;border:none;cursor:pointer;color:#94a3b8;display:flex;padding:4px;">' +
                '<span class="material-symbols-rounded" style="font-size:20px;">' + (visible ? 'visibility_off' : 'visibility') + '</span></button>' +
                '<button onclick="copiarContrasena(\'' + it.id + '\')" title="Copiar" style="background:none;border:none;cursor:pointer;color:#94a3b8;display:flex;padding:4px;">' +
                '<span class="material-symbols-rounded" style="font-size:20px;">content_copy</span></button></div>' +
                '</div>';
        }).join('');
        activarDrag(grid);
    };

    function activarDrag(grid) {
        // Una sola instancia para siempre: recrearla en cada render (p. ej. al
        // cambiar de grupo) apilaba instancias si Sortable aún cargaba y el
        // arrastre se peleaba consigo mismo. Sortable lee los hijos del grid
        // en vivo, así que sirve igual para TODOS/TRABAJO/OTRAS.
        if (grid._contraSortable || grid._contraSortablePendiente) return;
        var init = function () {
            grid._contraSortablePendiente = false;
            if (!window.Sortable || grid._contraSortable) return;
            grid._contraSortable = new Sortable(grid, {
                handle: '.contra-drag', draggable: '[data-contra-id]',
                animation: 150, forceFallback: true, fallbackOnBody: true, fallbackTolerance: 0,
                onEnd: function () {
                    // Orden visible nuevo ocupando los huecos de ese grupo en la
                    // lista global; las tarjetas de otros grupos no se mueven.
                    var orden = Array.from(grid.querySelectorAll('[data-contra-id]')).map(function (el) { return el.getAttribute('data-contra-id'); });
                    var items = lista();
                    var porId = {};
                    items.forEach(function (it) { porId[it.id] = it; });
                    var cola = orden.slice();
                    window.agendaData.contrasenas = items.map(function (it) {
                        return orden.indexOf(it.id) >= 0 ? porId[cola.shift()] : it;
                    });
                    guardar();
                }
            });
        };
        if (window.Sortable) init();
        else if (typeof window._conLibreria === 'function') {
            grid._contraSortablePendiente = true;
            window._conLibreria('sortable', init);
        }
    }

    function pintarGrupoTmp() {
        ['trabajo', 'otras'].forEach(function (g) {
            var b = document.getElementById('contra-grupo-' + g);
            if (!b) return;
            var activo = _grupoTmp === g;
            b.style.border = activo ? '1px solid rgba(245,197,66,0.45)' : '1px solid transparent';
            b.style.background = activo ? 'linear-gradient(135deg,rgba(245,197,66,0.18) 0%,rgba(217,169,47,0.12) 100%)' : 'transparent';
            b.style.boxShadow = activo ? '0 0 12px rgba(245,197,66,0.18)' : 'none';
            b.style.color = activo ? '#f5c542' : '#64748b';
        });
    }
    window.elegirGrupoContra = function (g) {
        _grupoTmp = g === 'trabajo' ? 'trabajo' : 'otras';
        pintarGrupoTmp();
    };
    window.filtrarContrasenas = function (g) {
        _filtro = (g === 'trabajo' || g === 'otras') ? g : 'todos';
        try { localStorage.setItem('contraGrupoFiltro', _filtro); } catch (e) {}
        window.renderContrasenas();
    };
    window.toggleVerContrasena = function (id) {
        _visibles[id] = !_visibles[id];
        window.renderContrasenas();
    };
    window.copiarContrasena = function (id) {
        var it = lista().find(function (x) { return x.id === id; });
        if (it && navigator.clipboard) navigator.clipboard.writeText(it.contrasena || '').catch(function () {});
    };
    window.borrarContrasena = function (id) {
        var it = lista().find(function (x) { return x.id === id; });
        if (!it) return;
        window.agendaData.contrasenas = lista().filter(function (x) { return x.id !== id; });
        delete _visibles[id];
        guardar();
        window.renderContrasenas();
    };

    function pintarFotoTmp() {
        var img = document.getElementById('contraFotoPreview');
        var vacio = document.getElementById('contraFotoVacia');
        if (!img) return;
        if (_fotoTmp) { img.src = _fotoTmp; img.style.display = 'block'; if (vacio) vacio.style.display = 'none'; }
        else { img.removeAttribute('src'); img.style.display = 'none'; if (vacio) vacio.style.display = 'flex'; }
    }

    window.abrirModalContrasena = function (id) {
        _editId = id || null;
        var it = id ? lista().find(function (x) { return x.id === id; }) : null;
        _fotoTmp = it ? (it.foto || '') : '';
        document.getElementById('contraModalTitulo').textContent = it ? 'Editar contraseña' : 'Nueva contraseña';
        document.getElementById('contraNombre').value = it ? (it.nombre || '') : '';
        var campo = document.getElementById('contraValor');
        campo.value = it ? (it.contrasena || '') : '';
        campo.type = 'password';
        _grupoTmp = it ? grupoDe(it) : (_filtro === 'trabajo' ? 'trabajo' : 'otras');
        pintarGrupoTmp();
        pintarFotoTmp();
        document.getElementById('modalContrasena').style.display = 'flex';
    };
    window.cerrarModalContrasena = function () {
        document.getElementById('modalContrasena').style.display = 'none';
        _editId = null; _fotoTmp = '';
    };
    window.toggleVerContraModal = function () {
        var campo = document.getElementById('contraValor');
        campo.type = campo.type === 'password' ? 'text' : 'password';
    };
    window.fotoContrasenaSeleccionada = function (input) {
        var file = input.files && input.files[0];
        input.value = '';
        if (!file) return;
        var leer = (typeof window._leerImagenComprimida === 'function')
            ? window._leerImagenComprimida(file, 600, 0.6) : Promise.resolve(null);
        leer.then(function (dataUrl) {
            if (dataUrl) { _fotoTmp = dataUrl; pintarFotoTmp(); }
        }).catch(function () {});
    };
    window.quitarFotoContrasena = function () { _fotoTmp = ''; pintarFotoTmp(); };
    window.guardarContrasena = function () {
        var nombre = document.getElementById('contraNombre').value.trim();
        var valor = document.getElementById('contraValor').value;
        if (!nombre || !valor) return;
        var grupo = _grupoTmp === 'trabajo' ? 'trabajo' : 'otras';
        if (_editId) {
            var it = lista().find(function (x) { return x.id === _editId; });
            if (it) { it.nombre = nombre; it.contrasena = valor; it.foto = _fotoTmp; it.grupo = grupo; }
        } else {
            lista().push({
                id: 'contra-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
                nombre: nombre, contrasena: valor, foto: _fotoTmp, grupo: grupo
            });
        }
        guardar();
        window.cerrarModalContrasena();
        window.renderContrasenas();
    };

    // Al restaurar datos (nube/copia) repintar si la sección existe.
    document.addEventListener('DOMContentLoaded', function () { window.renderContrasenas(); });
    setTimeout(function () { window.renderContrasenas(); }, 1200);
})();
