// Pull-to-refresh (móvil web y APK) + botón de refrescar (PC).
// Arrastrar hacia abajo estando arriba del todo muestra el indicador
// giratorio tipo Instagram/X; al soltar pasado el umbral recarga la
// página (la sync instantánea al abrir trae los cambios del otro
// dispositivo). El botón de escritorio hace lo mismo con un giro.
(function () {
    'use strict';

    var UMBRAL = 72;      // px de arrastre (ya con resistencia) para refrescar
    var TOPE = 104;       // desplazamiento visual máximo del indicador
    var ZONA_SUPERIOR = 120; // el gesto solo nace tocando cabecera/zona alta
    var refrescando = false;

    var estilo = document.createElement('style');
    estilo.textContent = [
        '@media (pointer: coarse), (max-width: 900px) {',
        '  html, body { overscroll-behavior-y: none; }',
        '}',
        '#pull-refresh-indicador {',
        '  position: fixed; left: 50%; top: calc(env(safe-area-inset-top, 0px) + 10px);',
        '  width: 44px; height: 44px; margin-left: -22px; z-index: 1000001;',
        '  border-radius: 50%; display: flex; align-items: center; justify-content: center;',
        '  background: rgba(13, 22, 40, 0.92); border: 1px solid rgba(96, 165, 250, 0.45);',
        '  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45); pointer-events: none;',
        '  opacity: 0; transform: translateY(-64px); will-change: transform, opacity;',
        '}',
        '#pull-refresh-indicador .material-symbols-rounded {',
        '  font-size: 24px; line-height: 1; color: #93c5fd; display: flex;',
        '}',
        '#pull-refresh-indicador.listo .material-symbols-rounded { color: #34d399; }',
        '#pull-refresh-indicador.girando .material-symbols-rounded {',
        '  animation: pull-refresh-giro 0.75s linear infinite;',
        '}',
        '@keyframes pull-refresh-giro { to { transform: rotate(360deg); } }',
        '.btn-refrescar-girando .material-symbols-rounded {',
        '  animation: pull-refresh-giro 0.75s linear infinite;',
        '}'
    ].join('\n');
    document.head.appendChild(estilo);

    var indicador = document.createElement('div');
    indicador.id = 'pull-refresh-indicador';
    indicador.setAttribute('aria-hidden', 'true');
    indicador.innerHTML = '<span class="material-symbols-rounded">refresh</span>';
    document.body.appendChild(indicador);
    var icono = indicador.firstChild;

    function recargar() {
        if (refrescando) return;
        refrescando = true;
        // Marca para que el service worker no encadene otra recarga al
        // activarse justo después de este refresco manual.
        try { sessionStorage.setItem('sp_refresco_manual_at', String(Date.now())); } catch (e) {}
        indicador.classList.add('girando');
        indicador.style.transition = 'transform 0.22s ease, opacity 0.22s ease';
        indicador.style.transform = 'translateY(18px)';
        indicador.style.opacity = '1';
        setTimeout(function () { window.location.reload(); }, 520);
    }

    // Botón de refrescar de la cabecera de escritorio.
    window.refrescarPagina = function (boton) {
        if (refrescando) return;
        if (boton) boton.classList.add('btn-refrescar-girando');
        recargar();
    };

    function esMovil() {
        return window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 900;
    }

    function arribaDelTodo() {
        var y = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
        return y <= 0;
    }

    // No robar el gesto a campos, modales ni contenedores con scroll propio.
    function gestoPermitido(target) {
        if (!target || !target.closest) return false;
        if (target.closest('input, textarea, select, [contenteditable="true"]')) return false;
        if (document.body.classList.contains('app-bloqueada')) return false;
        var el = target;
        while (el && el !== document.body && el !== document.documentElement) {
            var estiloEl = window.getComputedStyle(el);
            var overflowY = estiloEl.overflowY;
            if ((overflowY === 'auto' || overflowY === 'scroll') &&
                el.scrollHeight > el.clientHeight + 4) {
                return false;
            }
            el = el.parentElement;
        }
        return true;
    }

    var inicioX = 0, inicioY = 0, activo = false, tirando = false, distancia = 0;

    function pintar(d) {
        distancia = d;
        var progreso = Math.min(d / UMBRAL, 1);
        indicador.style.transition = 'none';
        indicador.style.opacity = String(Math.min(progreso * 1.4, 1));
        indicador.style.transform = 'translateY(' + (-64 + d) + 'px) scale(' + (0.72 + progreso * 0.28) + ')';
        icono.style.transform = 'rotate(' + (progreso * 300) + 'deg)';
        indicador.classList.toggle('listo', d >= UMBRAL);
    }

    function recoger() {
        indicador.classList.remove('listo');
        indicador.style.transition = 'transform 0.28s ease, opacity 0.28s ease';
        indicador.style.transform = 'translateY(-64px)';
        indicador.style.opacity = '0';
        icono.style.transform = '';
        distancia = 0;
    }

    document.addEventListener('touchstart', function (e) {
        activo = false; tirando = false;
        if (refrescando || e.touches.length !== 1 || !esMovil() || !arribaDelTodo()) return;
        // Nunca desde el contenido inferior: arrastrar tarjetas/listas
        // estando arriba del todo reiniciaba la app sin querer.
        if (e.touches[0].clientY > ZONA_SUPERIOR) return;
        if (!gestoPermitido(e.target)) return;
        inicioX = e.touches[0].clientX;
        inicioY = e.touches[0].clientY;
        activo = true;
    }, { passive: true });

    document.addEventListener('touchmove', function (e) {
        if (!activo || refrescando || e.touches.length !== 1) return;
        var dx = e.touches[0].clientX - inicioX;
        var dy = e.touches[0].clientY - inicioY;
        if (!tirando) {
            if (dy < 12) {
                if (dy < -12 || Math.abs(dx) > 24) activo = false;
                return;
            }
            if (Math.abs(dx) > dy * 0.8 || !arribaDelTodo()) { activo = false; return; }
            tirando = true;
        }
        if (!arribaDelTodo() || Math.abs(dx) > Math.max(48, dy)) { activo = false; tirando = false; recoger(); return; }
        if (dy <= 0) { pintar(0); return; }
        e.preventDefault();
        pintar(Math.min(dy * 0.52, TOPE));
    }, { passive: false });

    function terminar() {
        if (!activo) return;
        var debeRefrescar = tirando && distancia >= UMBRAL;
        activo = false; tirando = false;
        if (debeRefrescar) recargar();
        else recoger();
    }

    document.addEventListener('touchend', terminar, { passive: true });
    document.addEventListener('touchcancel', terminar, { passive: true });
})();
