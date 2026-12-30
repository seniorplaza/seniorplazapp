    // Arranque siempre arriba del todo (2026-12-12): sin esto el WebView
    // de la APK restauraba la posicion anterior y abria a mitad de seccion.
    try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
    window.addEventListener('load', function () { window.scrollTo(0, 0); });
    document.addEventListener('DOMContentLoaded', function () { window.scrollTo(0, 0); });


    // Secciones no usadas, ocultas de forma reversible (2026-12-10):
    // Hipoteca, Visor 360 (vivienda), Analisis Final y el bloque Ayuda
    // Familiar (Donacion CyL), subseccion de Mis Activos sin pestana
    // propia. No se borra DOM, scripts ni datos (calculate/serializacion
    // dependen de ellos); solo se ocultan la seccion/bloque y sus accesos
    // y se redirige su navegacion a una seccion visible segura (Reformas;
    // Ayuda Familiar a Mis Activos, su seccion madre). Para reactivar una
    // seccion: poner su flag a false aqui.
    window.SECCIONES_OCULTAS = { hipoteca: true, vivienda: true, analisis: true, 'ayuda-familiar': true };
    window._destinoSeccionOculta = { 'ayuda-familiar': 'mis-activos' };
    window._seccionOculta = function (id) {
        return !!(window.SECCIONES_OCULTAS && window.SECCIONES_OCULTAS[id]);
    };
    window._tabVisible = function (id) {
        return window._seccionOculta(id) ? (window._destinoSeccionOculta[id] || 'reformas') : id;
    };
    (function _aplicarSeccionesOcultas() {
        var selectores = [];
        Object.keys(window.SECCIONES_OCULTAS).forEach(function (id) {
            if (!window.SECCIONES_OCULTAS[id]) return;
            selectores.push('#' + id);
            selectores.push('button[onclick*="(\'' + id + '\'"]');
            // Nota "+ donaciones" del Resumen Total de Mis Activos.
            if (id === 'ayuda-familiar') selectores.push('#ayuda-familiar-nota-resumen');
        });
        if (selectores.length) {
            var style = document.createElement('style');
            style.id = 'secciones-ocultas';
            style.textContent = selectores.join(',\n') + ' { display: none !important; }\n'
                + '@media print {\n' + selectores.join(',\n') + ' { display: none !important; }\n}';
            (document.head || document.documentElement).appendChild(style);
        }
        // Sesion/hash anteriores apuntando a una seccion oculta -> destino seguro.
        try {
            var _lastTab = sessionStorage.getItem('_lastTab');
            if (window._seccionOculta(_lastTab)) {
                sessionStorage.setItem('_lastTab', window._tabVisible(_lastTab));
            }
        } catch (e) {}
        try {
            var hashId = (window.location.hash || '').replace(/^#/, '');
            if (window._seccionOculta(hashId)) {
                // El hash lo reescribe al destino seguro el arranque de showTab.
                try { sessionStorage.setItem('_lastTab', window._tabVisible(hashId)); } catch (e) {}
            }
        } catch (e) {}
    })();

    function _localDateStr(d) { const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),dd=String(d.getDate()).padStart(2,'0'); return `${y}-${m}-${dd}`; }

    (function _initVibrationBridge() {
        if (window.__vibrationBridgeInit) return;
        window.__vibrationBridgeInit = true;

        function normalizePattern(pattern) {
            if (Array.isArray(pattern)) return pattern.map(function(n){ return Number(n) || 0; });
            if (typeof pattern === 'number') return [Number(pattern) || 0];
            return [20];
        }

        function nativeVibrate(pattern) {
            try {
                var bridge = window.AndroidNotificador;
                if (!bridge) return false;
                var p = normalizePattern(pattern);
                if (typeof bridge.vibrarPatron === 'function') {
                    bridge.vibrarPatron(JSON.stringify(p));
                    return true;
                }
                if (typeof bridge.vibrar === 'function') {
                    bridge.vibrar(Math.max(1, Number(p[0]) || 20));
                    return true;
                }
            } catch (e) {}
            return false;
        }

        var originalVibrate = null;
        try {
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                originalVibrate = navigator.vibrate.bind(navigator);
            }
        } catch (e) {}

        function vibrateBridge(pattern) {
            var ok = false;
            if (originalVibrate) {
                try { ok = !!originalVibrate(pattern); } catch (e) { ok = false; }
            }
            if (ok) return true;
            return nativeVibrate(pattern);
        }

        window._appVibrate = vibrateBridge;

        try {
            if (typeof Navigator !== 'undefined' && Navigator.prototype) {
                Navigator.prototype.vibrate = function(pattern) {
                    return vibrateBridge(pattern);
                };
            }
        } catch (e) {}

        try {
            if (typeof navigator !== 'undefined') {
                navigator.vibrate = function(pattern) {
                    return vibrateBridge(pattern);
                };
            }
        } catch (e) {}
    })();
    function toggleFinanzasDropdown(button) {
        const dropdown = document.getElementById('finanzasDropdown');
        const isOpen = dropdown.classList.contains('show');
        
        if (isOpen) {
            cerrarFinanzasDropdown();
        } else {
            const rect = button.getBoundingClientRect();
            dropdown.style.position = 'fixed';
            dropdown.style.top = (rect.bottom + 8) + 'px';
            dropdown.style.left = (rect.left + rect.width / 2) + 'px';
            dropdown.style.transform = 'translateX(-50%)';
            dropdown.style.zIndex = '10002';

            dropdown.classList.add('show');
            const backdrop = document.getElementById('mobileBackdrop');
            if (backdrop) backdrop.classList.add('active');
            setTimeout(() => {
                document.addEventListener('click', cerrarFinanzasDropdownOutside);
            }, 0);
        }
    }
    
    function cerrarFinanzasDropdown() {
        const dropdown = document.getElementById('finanzasDropdown');
        dropdown.classList.remove('show');
        document.removeEventListener('click', cerrarFinanzasDropdownOutside);
        const backdrop = document.getElementById('mobileBackdrop');
        if (backdrop) backdrop.classList.remove('active');
    }
    
    function cerrarFinanzasDropdownOutside(e) {
        const dropdown = document.getElementById('finanzasDropdown');
        const button = e.target.closest('[onclick*="toggleFinanzasDropdown"]');
        if (!dropdown.contains(e.target) && !button) {
            cerrarFinanzasDropdown();
        }
    }
    function toggleViviendaDropdown(button) {
        const dropdown = document.getElementById('viviendaDropdown');
        const isOpen = dropdown.classList.contains('show');
        if (isOpen) {
            cerrarViviendaDropdown();
        } else {
            const rect = button.getBoundingClientRect();
            dropdown.style.position = 'fixed';
            dropdown.style.top = (rect.bottom + 8) + 'px';
            dropdown.style.left = (rect.left + rect.width / 2) + 'px';
            dropdown.style.transform = 'translateX(-50%)';
            dropdown.style.zIndex = '10002';
            dropdown.classList.add('show');
            const backdrop = document.getElementById('mobileBackdrop');
            if (backdrop) backdrop.classList.add('active');
            setTimeout(() => {
                document.addEventListener('click', cerrarViviendaDropdownOutside);
            }, 0);
        }
    }

    function cerrarViviendaDropdown() {
        const dropdown = document.getElementById('viviendaDropdown');
        dropdown.classList.remove('show');
        document.removeEventListener('click', cerrarViviendaDropdownOutside);
        const backdrop = document.getElementById('mobileBackdrop');
        if (backdrop) backdrop.classList.remove('active');
    }

    function cerrarViviendaDropdownOutside(e) {
        const dropdown = document.getElementById('viviendaDropdown');
        const button = e.target.closest('[onclick*="toggleViviendaDropdown"]');
        if (!dropdown.contains(e.target) && !button) {
            cerrarViviendaDropdown();
        }
    }

    function toggleAgendaDropdown(button) {
        const dropdown = document.getElementById('agendaDropdown');
        const isOpen = dropdown.classList.contains('show');
        if (isOpen) {
            cerrarAgendaDropdown();
        } else {
            cerrarFinanzasDropdown && cerrarFinanzasDropdown();
            cerrarViviendaDropdown && cerrarViviendaDropdown();
            if (typeof cerrarOtrosDropdown === 'function') cerrarOtrosDropdown();
            const rect = button.getBoundingClientRect();
            dropdown.style.position = 'fixed';
            dropdown.style.top = (rect.bottom + 8) + 'px';
            dropdown.style.left = (rect.left + rect.width / 2) + 'px';
            dropdown.style.transform = 'translateX(-50%)';
            dropdown.style.zIndex = '10002';
            dropdown.classList.add('show');
            const backdrop = document.getElementById('mobileBackdrop');
            if (backdrop) backdrop.classList.add('active');
            setTimeout(() => {
                document.addEventListener('click', cerrarAgendaDropdownOutside);
            }, 0);
        }
    }

    function cerrarAgendaDropdown() {
        const dropdown = document.getElementById('agendaDropdown');
        if (!dropdown) return;
        dropdown.classList.remove('show');
        document.removeEventListener('click', cerrarAgendaDropdownOutside);
        const backdrop = document.getElementById('mobileBackdrop');
        if (backdrop) backdrop.classList.remove('active');
    }

    function cerrarAgendaDropdownOutside(e) {
        const dropdown = document.getElementById('agendaDropdown');
        const button = e.target.closest('[onclick*="toggleAgendaDropdown"]');
        if (!dropdown.contains(e.target) && !button) {
            cerrarAgendaDropdown();
        }
    }
    function toggleFitnessDropdown(button) {
        const dropdown = document.getElementById('fitnessDropdown');
        const isOpen = dropdown.classList.contains('show');
        if (isOpen) {
            cerrarFitnessDropdown();
        } else {
            cerrarFinanzasDropdown && cerrarFinanzasDropdown();
            cerrarViviendaDropdown && cerrarViviendaDropdown();
            cerrarAgendaDropdown && cerrarAgendaDropdown();
            if (typeof cerrarOtrosDropdown === 'function') cerrarOtrosDropdown();
            const rect = button.getBoundingClientRect();
            dropdown.style.position = 'fixed';
            dropdown.style.top = (rect.bottom + 8) + 'px';
            dropdown.style.left = (rect.left + rect.width / 2) + 'px';
            dropdown.style.transform = 'translateX(-50%)';
            dropdown.style.zIndex = '10002';
            dropdown.classList.add('show');
            const backdrop = document.getElementById('mobileBackdrop');
            if (backdrop) backdrop.classList.add('active');
            setTimeout(() => {
                document.addEventListener('click', cerrarFitnessDropdownOutside);
            }, 0);
        }
    }

    function cerrarFitnessDropdown() {
        const dropdown = document.getElementById('fitnessDropdown');
        if (!dropdown) return;
        dropdown.classList.remove('show');
        document.removeEventListener('click', cerrarFitnessDropdownOutside);
        const backdrop = document.getElementById('mobileBackdrop');
        if (backdrop) backdrop.classList.remove('active');
    }

    function cerrarFitnessDropdownOutside(e) {
        const dropdown = document.getElementById('fitnessDropdown');
        const button = e.target.closest('[onclick*="toggleFitnessDropdown"]');
        if (!dropdown.contains(e.target) && !button) {
            cerrarFitnessDropdown();
        }
    }

    function toggleOtrosDropdown(button) {
        const dropdown = document.getElementById('otrosDropdown');
        if (!dropdown) return;
        if (dropdown.classList.contains('show')) { cerrarOtrosDropdown(); return; }
        cerrarFinanzasDropdown && cerrarFinanzasDropdown();
        cerrarViviendaDropdown && cerrarViviendaDropdown();
        cerrarAgendaDropdown && cerrarAgendaDropdown();
        cerrarFitnessDropdown && cerrarFitnessDropdown();
        const rect = button.getBoundingClientRect();
        dropdown.style.position = 'fixed';
        dropdown.style.top = (rect.bottom + 8) + 'px';
        dropdown.style.left = (rect.left + rect.width / 2) + 'px';
        dropdown.style.transform = 'translateX(-50%)';
        dropdown.style.zIndex = '10002';
        dropdown.classList.add('show');
        const backdrop = document.getElementById('mobileBackdrop');
        if (backdrop) backdrop.classList.add('active');
        setTimeout(() => { document.addEventListener('click', cerrarOtrosDropdownOutside); }, 0);
    }
    function cerrarOtrosDropdown() {
        const dropdown = document.getElementById('otrosDropdown');
        if (!dropdown) return;
        dropdown.classList.remove('show');
        document.removeEventListener('click', cerrarOtrosDropdownOutside);
        const backdrop = document.getElementById('mobileBackdrop');
        if (backdrop) backdrop.classList.remove('active');
    }
    function cerrarOtrosDropdownOutside(e) {
        const dropdown = document.getElementById('otrosDropdown');
        const button = e.target.closest('[onclick*="toggleOtrosDropdown"]');
        if (dropdown && !dropdown.contains(e.target) && !button) cerrarOtrosDropdown();
    }
    
    if (!window.nutricionData) {
        window.nutricionData = { comidas: [], registrosPeso: [], objetivos: { kcal: 2000, prot: 100, carbs: 250, grasas: 65 } };
    }
    if (!window.nutricionData.objetivos) {
        window.nutricionData.objetivos = { kcal: 2000, prot: 100, carbs: 250, grasas: 65 };
    }
    if (!window.finanzasData) {
        window.finanzasData = {
            categorias: [],
            operaciones: [],
            programados: [],
            huchas: [],
            huchaMovimientos: [],
            cuentaActiva: null,
            categoriaSeleccionada: null,
            tipoOperacionActual: 'EXPENSE',
            filtroTemporal: 'mes'
        };
    }
    
    function cargarFinanzasData() {
        if (!window._sesionConfirmada) return;
        if (Array.isArray(window.finanzasData.categorias) && window.finanzasData.categorias.length > 0) return;
        if (Array.isArray(window.finanzasData.operaciones) && window.finanzasData.operaciones.length > 0) return;
        try {
            const saved = localStorage.getItem('finanzasData');
            if (saved) {
                const data = JSON.parse(saved);
                if (Array.isArray(data.categorias)) window.finanzasData.categorias = data.categorias;
                if (Array.isArray(data.operaciones)) window.finanzasData.operaciones = data.operaciones;
                if (Array.isArray(data.programados)) window.finanzasData.programados = data.programados;
                if (Array.isArray(data.huchas)) window.finanzasData.huchas = data.huchas;
                if (Array.isArray(data.huchaMovimientos)) window.finanzasData.huchaMovimientos = data.huchaMovimientos;
                if (typeof guardarDatos === 'function') guardarDatos();
                try { localStorage.removeItem('finanzasData'); } catch(e) {}
            } else {
                if (!Array.isArray(window.finanzasData.operaciones)) window.finanzasData.operaciones = [];
                if (!Array.isArray(window.finanzasData.categorias)) window.finanzasData.categorias = [];
            }
        } catch(e) {
        }
    }
    
    function guardarFinanzasData() {
        if (typeof guardarDatos === 'function') {
            guardarDatos();
        } else {
            try {
                localStorage.setItem('finanzasData', JSON.stringify({
                    categorias: window.finanzasData.categorias,
                    operaciones: window.finanzasData.operaciones,
                    programados: window.finanzasData.programados || [],
                    huchas: window.finanzasData.huchas || [],
                    huchaMovimientos: window.finanzasData.huchaMovimientos || []
                }));
            } catch (e) {}
        }
    }
    if (!window.agendaData) {
        window.agendaData = { habitos: [], tareasRecurrentes: [], tareas: [] };
    }
    function cargarAgendaData() {
        if (!window._sesionConfirmada) return;
        const a = window.agendaData;
        if ((a.habitos && a.habitos.length > 0) || (a.tareas && a.tareas.length > 0) || (a.tareasRecurrentes && a.tareasRecurrentes.length > 0)) return;
        try {
            const s = localStorage.getItem('agendaData');
            if (s) {
                const d = JSON.parse(s);
                window.agendaData = Object.assign({ habitos:[], tareasRecurrentes:[], tareas:[] }, d);
                if (typeof guardarDatos === 'function') guardarDatos();
                try { localStorage.removeItem('agendaData'); } catch(e) {}
            }
        } catch(e) {}
    }
    function guardarAgendaData() {
        if (typeof guardarDatos === 'function') {
            guardarDatos();
        } else {
            try { localStorage.setItem('agendaData', JSON.stringify(window.agendaData)); } catch(e) {}
        }
    }
    window.guardarAgendaData = guardarAgendaData;
    window.cargarAgendaData = cargarAgendaData;
    window._modalAddGastoModo = 'euro';

    function _setModalAddGastoCamposVisibles(visible) {
        const modal = document.getElementById('modalAddGasto');
        if (!modal) return;
        modal.querySelectorAll('[data-euro-campo]').forEach(el => {
            if (visible) {
                if (el.id === 'modalGastoCuentaSection') el.style.display = window._modalGastoDesdeOperaciones ? 'block' : 'none';
                else if (el.id === 'modalSubtagSection') { /* se maneja internamente */ }
                else if (el.id === 'modalGastoFrecSection') el.style.display = window._modalGastoDesdeOperaciones ? 'none' : 'block';
                else el.style.display = '';
            } else {
                if (el.id === 'modalSubtagSection') { /* nunca ocultar desde aquí */ }
                else el.style.display = 'none';
            }
        });
    }

    function toggleModalAddGastoModo(modo) {
        if (!modo) modo = window._modalAddGastoModo === 'euro' ? 'book' : 'euro';
        window._modalAddGastoModo = modo;
        const btnEuro = document.getElementById('modalAddGastoModoEuro');
        const btnBook = document.getElementById('modalAddGastoModoBook');
        const titulo = document.getElementById('modalAddGastoTitulo');
        const actDiv = document.getElementById('modalAddGastoActividadDiv');
        if (btnEuro) {
            btnEuro.style.background = modo === 'euro' ? 'rgba(59,130,246,0.9)' : 'transparent';
            btnEuro.style.boxShadow = modo === 'euro' ? '0 2px 8px rgba(59,130,246,0.35)' : 'none';
            btnEuro.querySelector('span').style.color = modo === 'euro' ? '#fff' : '#475569';
        }
        if (btnBook) {
            btnBook.style.background = modo === 'book' ? 'rgba(59,130,246,0.9)' : 'transparent';
            btnBook.style.boxShadow = modo === 'book' ? '0 2px 8px rgba(59,130,246,0.35)' : 'none';
            btnBook.querySelector('span').style.color = modo === 'book' ? '#fff' : '#475569';
        }

        if (modo === 'book') {
            if (titulo) titulo.textContent = 'Nueva Actividad';
            _setModalAddGastoCamposVisibles(false);
            renderModalCategorias(window._modalGastoTipo);
            const actContainer = document.getElementById('modalAddGastoActividadDiv');
            if (actContainer) {
                actContainer.style.display = 'block';
                actContainer.innerHTML = `
                <p style="color:#94a3b8;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 12px 0;">Selecciona el tipo</p>
                <div style="display:flex;flex-direction:column;gap:10px;">
                    <button onclick="actIniciarDesdeModal('habito')" style="display:flex;align-items:center;gap:12px;width:100%;background:rgba(16,185,129,0.08);border:1.5px solid rgba(16,185,129,0.25);border-radius:14px;padding:14px 16px;cursor:pointer;">
                        <div style="width:38px;height:38px;border-radius:11px;background:rgba(16,185,129,0.15);display:flex;align-items:center;justify-content:center;flex-shrink:0;"><span class="material-symbols-rounded" style="color:#10b981;font-size:20px;">repeat</span></div>
                        <div style="text-align:left;"><div style="color:white;font-size:14px;font-weight:700;">Hábito</div><div style="color:#64748b;font-size:12px;">Seguimiento continuo de un comportamiento</div></div>
                        <span class="material-symbols-rounded" style="color:#334155;font-size:18px;margin-left:auto;">chevron_right</span>
                    </button>
                    <button onclick="actIniciarDesdeModal('tareaRecurrente')" style="display:flex;align-items:center;gap:12px;width:100%;background:rgba(59,130,246,0.08);border:1.5px solid rgba(59,130,246,0.25);border-radius:14px;padding:14px 16px;cursor:pointer;">
                        <div style="width:38px;height:38px;border-radius:11px;background:rgba(59,130,246,0.15);display:flex;align-items:center;justify-content:center;flex-shrink:0;"><span class="material-symbols-rounded" style="color:#60a5fa;font-size:20px;">event_repeat</span></div>
                        <div style="text-align:left;"><div style="color:white;font-size:14px;font-weight:700;">Tarea Recurrente</div><div style="color:#64748b;font-size:12px;">Tarea que se repite según una programación</div></div>
                        <span class="material-symbols-rounded" style="color:#334155;font-size:18px;margin-left:auto;">chevron_right</span>
                    </button>
                    <button onclick="actIniciarDesdeModal('tarea')" style="display:flex;align-items:center;gap:12px;width:100%;background:rgba(245,158,11,0.08);border:1.5px solid rgba(245,158,11,0.25);border-radius:14px;padding:14px 16px;cursor:pointer;">
                        <div style="width:38px;height:38px;border-radius:11px;background:rgba(245,158,11,0.15);display:flex;align-items:center;justify-content:center;flex-shrink:0;"><span class="material-symbols-rounded" style="color:#f59e0b;font-size:20px;">task_alt</span></div>
                        <div style="text-align:left;"><div style="color:white;font-size:14px;font-weight:700;">Tarea</div><div style="color:#64748b;font-size:12px;">Una tarea puntual con fecha y hora</div></div>
                        <span class="material-symbols-rounded" style="color:#334155;font-size:18px;margin-left:auto;">chevron_right</span>
                    </button>
                </div>`;
            }
        } else {
            const isIncome = window._modalGastoTipo === 'INCOME';
            if (titulo) titulo.textContent = isIncome ? 'Nuevo Ingreso' : 'Nuevo Gasto';
            _setModalAddGastoCamposVisibles(true);
            if (actDiv) actDiv.style.display = 'none';
            renderModalCategorias(window._modalGastoTipo);
        }
    }

    function actIniciarDesdeModal(tipo) {
        const catId = window._modalGastoCatSeleccionada;
        const cat = catId && window.finanzasData ? window.finanzasData.categorias.find(c => c.id === catId) : null;
        const catInfo = cat ? { icono: cat.icon, color: cat.color, nombre: cat.name } : {};
        document.getElementById('modalAddGasto').style.display = 'none';

        window._actState = {
            tipo,
            subtipo: null,
            paso: 0,
            pasos: tipo === 'tarea' ? ['definicion'] : ['evaluacion', 'definicion', 'frecuencia', 'cuando'],
            datos: { categoria: catInfo }
        };
        abrirModalActividadConEstado();
    }
    cargarAgendaData();
    document.addEventListener('seniorplazapp:sesion-confirmada', function () {
        cargarAgendaData();
        if (typeof cargarFinanzasData === 'function') cargarFinanzasData();
    });
        (function() {
            function blockCtx(e) {
                var t = e.target ? e.target.tagName.toLowerCase() : '';
                var el = e.target;
                if (t === 'input' || t === 'textarea') return;
                while (el) {
                    if (el.classList && (el.classList.contains('dropdown-content') || 
                        el.classList.contains('dropdown-menu') ||
                        el.classList.contains('dropdown-trigger'))) {
                        return;
                    }
                    el = el.parentElement;
                }
                
                e.preventDefault();
                return false;
            }
            document.addEventListener('contextmenu', blockCtx, true);
            window.addEventListener('contextmenu', blockCtx, true);
            document.addEventListener('selectstart', function(e) {
                var t = e.target ? e.target.tagName.toLowerCase() : '';
                var el = e.target;
                if (t === 'input' || t === 'textarea') return;
                while (el) {
                    if (el.classList && (el.classList.contains('dropdown-content') || 
                        el.classList.contains('dropdown-menu') ||
                        el.classList.contains('dropdown-trigger'))) {
                        return;
                    }
                    el = el.parentElement;
                }
                
                e.preventDefault();
            }, true);
            var _lp = null;
            document.addEventListener('touchstart', function(e) {
                var el = e.target;
                var tag = el ? el.tagName.toLowerCase() : '';
                if (tag === 'input' || tag === 'textarea') return;
                _lp = setTimeout(function() { _lp = null; }, 500);
            }, { passive: true });

            document.addEventListener('touchend', function() {
                if (_lp) { clearTimeout(_lp); _lp = null; }
            }, { passive: true });
        })();
    

    // Altura real de la cabecera móvil para el scroll (2026-12-30):
    // main se separa con esta variable y no con 93px a ojo.
    (function _medirCabeceraMovil() {
        function medir() {
            var h = document.getElementById('mobileHeader');
            if (h && h.offsetHeight > 0) {
                document.documentElement.style.setProperty('--cabecera-movil-h', h.offsetHeight + 'px');
            }
        }
        function medirPronto() {
            medir();
            if (window.requestAnimationFrame) requestAnimationFrame(medir);
            setTimeout(medir, 60);
            setTimeout(medir, 250);
        }
        document.addEventListener('DOMContentLoaded', medirPronto);
        window.addEventListener('load', medirPronto);
        window.addEventListener('resize', medir);
        window.addEventListener('orientationchange', function () { setTimeout(medir, 60); });
        document.addEventListener('seniorplazapp:sesion-confirmada', medirPronto);
        document.addEventListener('visibilitychange', function () {
            if (!document.hidden) medirPronto();
        });
        if (window.ResizeObserver) {
            var observador = new ResizeObserver(medir);
            var cabecera = document.getElementById('mobileHeader');
            if (cabecera) observador.observe(cabecera);
            else document.addEventListener('DOMContentLoaded', function () {
                var h = document.getElementById('mobileHeader');
                if (h) observador.observe(h);
                medirPronto();
            });
        }
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(medir).catch(function () {});
    })();
