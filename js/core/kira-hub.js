// Kira correteando por el hub: sprite SVG con volumen (perra pequeña
// negra de pelo rizado, hocico claro, blanco solo en las patas traseras
// bajas, cola cortada y ojos con cataratas) que trota por la parte baja
// de la pantalla de bienvenida, se gira al llegar a los extremos y de
// vez en cuando para a olfatear. Solo en el hub, animación ligera con
// transform + requestAnimationFrame, en pausa si el hub no se ve o la
// pestaña está en segundo plano. Se puede apagar con la huellita de la
// esquina inferior izquierda (localStorage, no toca el snapshot).
(function () {
    'use strict';

    var CLAVE = '_kiraHub';
    var activada = true;
    try { activada = localStorage.getItem(CLAVE) !== 'off'; } catch (e) {}
    var reducido = false;
    try { reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

    var kira = null, cuerpo = null, bocadillo = null, boton = null;
    var x = 24, dir = 1, velocidad = 58, estado = 'corre', hasta = 0;
    var ultimo = 0, raf = 0, saltando = 0;

    var SVG =
    '<svg viewBox="0 0 120 84" width="100%" height="100%" aria-hidden="true">' +
      '<defs>' +
        '<radialGradient id="kiraPelo" cx="38%" cy="30%" r="80%">' +
          '<stop offset="0%" stop-color="#4b5563"/><stop offset="45%" stop-color="#1f2937"/><stop offset="100%" stop-color="#030712"/>' +
        '</radialGradient>' +
        '<radialGradient id="kiraHocico" cx="40%" cy="35%" r="80%">' +
          '<stop offset="0%" stop-color="#e7e5e4"/><stop offset="100%" stop-color="#a8a29e"/>' +
        '</radialGradient>' +
      '</defs>' +
      '<ellipse cx="58" cy="79" rx="34" ry="4.5" fill="rgba(0,0,0,0.45)"/>' +
      // Patas lejanas (detrás del cuerpo)
      '<g class="kira-pata kira-pata-b" style="transform-origin:38px 56px"><rect x="34" y="54" width="8" height="22" rx="4" fill="#111827"/><ellipse cx="38" cy="77" rx="6" ry="3.4" fill="#f8fafc"/></g>' +
      '<g class="kira-pata kira-pata-a" style="transform-origin:82px 56px"><rect x="78" y="54" width="8" height="22" rx="4" fill="#111827"/><ellipse cx="82" cy="77" rx="6" ry="3.4" fill="#1f2937"/></g>' +
      // Cola cortada: muñón corto, nunca larga
      '<circle cx="20" cy="38" r="7" fill="url(#kiraPelo)"/><circle cx="15" cy="34" r="5" fill="url(#kiraPelo)"/>' +
      // Cuerpo con rizos (bultitos) y volumen
      '<ellipse cx="56" cy="46" rx="36" ry="20" fill="url(#kiraPelo)"/>' +
      '<circle cx="30" cy="36" r="10" fill="url(#kiraPelo)"/><circle cx="46" cy="30" r="11" fill="url(#kiraPelo)"/>' +
      '<circle cx="64" cy="30" r="11" fill="url(#kiraPelo)"/><circle cx="80" cy="36" r="10" fill="url(#kiraPelo)"/>' +
      '<circle cx="38" cy="52" r="10" fill="url(#kiraPelo)"/><circle cx="72" cy="54" r="10" fill="url(#kiraPelo)"/>' +
      '<ellipse cx="52" cy="36" rx="20" ry="7" fill="rgba(255,255,255,0.13)"/>' +
      // Patas cercanas; blanco solo en las traseras bajas
      '<g class="kira-pata kira-pata-a" style="transform-origin:32px 58px"><rect x="28" y="56" width="9" height="21" rx="4.5" fill="url(#kiraPelo)"/><ellipse cx="32" cy="78" rx="6.5" ry="3.6" fill="#f8fafc"/></g>' +
      '<g class="kira-pata kira-pata-b" style="transform-origin:88px 58px"><rect x="84" y="56" width="9" height="21" rx="4.5" fill="url(#kiraPelo)"/><ellipse cx="88" cy="78" rx="6.5" ry="3.6" fill="#111827"/></g>' +
      // Cabeza
      '<g class="kira-cabeza" style="transform-origin:88px 34px">' +
        '<circle cx="92" cy="30" r="17" fill="url(#kiraPelo)"/>' +
        '<circle cx="82" cy="18" r="9" fill="url(#kiraPelo)"/><circle cx="96" cy="15" r="9" fill="url(#kiraPelo)"/>' +
        '<ellipse class="kira-oreja" cx="80" cy="30" rx="7" ry="13" fill="#030712" style="transform-origin:80px 20px"/>' +
        // Hocico claro
        '<ellipse cx="106" cy="38" rx="11" ry="8" fill="url(#kiraHocico)"/>' +
        '<ellipse cx="114" cy="35" rx="4" ry="3.2" fill="#111827"/>' +
        '<path d="M104 44 Q110 47 114 43" stroke="#57534e" stroke-width="1.6" fill="none" stroke-linecap="round"/>' +
        '<ellipse class="kira-lengua" cx="108" cy="47" rx="4" ry="5" fill="#f472b6"/>' +
        // Ojo con cataratas: velado, azul grisáceo lechoso
        '<circle cx="98" cy="28" r="4.6" fill="#cbd5e1"/><circle cx="98" cy="28" r="4.6" fill="rgba(148,163,184,0.55)"/>' +
        '<circle cx="96.6" cy="26.4" r="1.4" fill="rgba(255,255,255,0.85)"/>' +
      '</g>' +
    '</svg>';

    function _estilos() {
        if (document.getElementById('kiraHubEstilos')) return;
        var s = document.createElement('style');
        s.id = 'kiraHubEstilos';
        s.textContent =
            '#kiraHub{position:fixed;left:0;bottom:14px;width:92px;height:64px;z-index:55;cursor:pointer;-webkit-tap-highlight-color:transparent;will-change:transform;}' +
            '@media (max-width:640px){#kiraHub{width:76px;height:53px;bottom:12px;}}' +
            '#kiraHub .kira-cuerpo{width:100%;height:100%;}' +
            '#kiraHub.corriendo .kira-cuerpo{animation:kiraRebote 0.34s ease-in-out infinite alternate;}' +
            '#kiraHub .kira-pata-a{animation:kiraPata 0.34s ease-in-out infinite alternate;}' +
            '#kiraHub .kira-pata-b{animation:kiraPata 0.34s ease-in-out infinite alternate-reverse;}' +
            '#kiraHub:not(.corriendo) .kira-pata{animation:none;}' +
            '#kiraHub .kira-oreja{animation:kiraOreja 0.34s ease-in-out infinite alternate;}' +
            '#kiraHub:not(.corriendo) .kira-oreja{animation:none;}' +
            '#kiraHub.olfateando .kira-cabeza{transform:rotate(16deg) translate(2px,5px);}' +
            '#kiraHub .kira-cabeza{transition:transform 0.35s ease;}' +
            '#kiraHub .kira-lengua{display:none;}' +
            '#kiraHub.feliz .kira-lengua{display:block;}' +
            '@keyframes kiraRebote{from{transform:translateY(0)}to{transform:translateY(-4px)}}' +
            '@keyframes kiraPata{from{transform:rotate(24deg)}to{transform:rotate(-24deg)}}' +
            '@keyframes kiraOreja{from{transform:rotate(-7deg)}to{transform:rotate(9deg)}}' +
            '#kiraBocadillo{position:absolute;left:50%;top:-26px;transform:translateX(-50%) scale(0.8);background:rgba(248,250,252,0.96);color:#0f172a;font-size:12px;font-weight:800;padding:3px 9px;border-radius:999px;opacity:0;pointer-events:none;transition:opacity 0.2s ease,transform 0.2s ease;white-space:nowrap;}' +
            '#kiraHub.feliz #kiraBocadillo{opacity:1;transform:translateX(-50%) scale(1);}' +
            '#kiraHubBtn{position:fixed;left:16px;bottom:20px;z-index:56;width:38px;height:38px;border-radius:999px;border:1px solid rgba(148,163,184,0.3);background:rgba(30,41,59,0.55);color:#94a3b8;display:none;align-items:center;justify-content:center;cursor:pointer;opacity:0.55;padding:0;}' +
            '#kiraHubBtn:hover{opacity:1;color:#e2e8f0;background:rgba(30,41,59,0.9);}' +
            '#kiraHubBtn.apagada{opacity:0.35;}' +
            '@media (prefers-reduced-motion: reduce){#kiraHub .kira-cuerpo,#kiraHub .kira-pata,#kiraHub .kira-oreja{animation:none !important;}}';
        document.head.appendChild(s);
    }

    function _enHub() {
        var w = document.getElementById('welcome-screen');
        return !!w && w.classList.contains('visible') && w.style.display !== 'none';
    }

    function _pintar() {
        var salto = 0;
        if (saltando) {
            var t = 1 - Math.max(0, (saltando - performance.now())) / 450;
            salto = -Math.sin(Math.min(1, t) * Math.PI) * 26;
            if (t >= 1) saltando = 0;
        }
        kira.style.transform = 'translate3d(' + x + 'px,' + salto + 'px,0)';
        cuerpo.style.transform = 'scaleX(' + dir + ')';
    }

    function _paso(ahora) {
        raf = 0;
        if (!activada || document.hidden || !_enHub()) { ultimo = 0; return; }
        var dt = ultimo ? Math.min(0.05, (ahora - ultimo) / 1000) : 0.016;
        ultimo = ahora;
        if (!reducido) {
            if (estado === 'corre') {
                x += dir * velocidad * dt;
                var max = window.innerWidth - kira.offsetWidth - 96; // sin tapar el circulito de editar
                if (max < 70) max = window.innerWidth - kira.offsetWidth - 12;
                if (x >= max) { x = max; dir = -1; }
                if (x <= 58) { x = 58; dir = 1; } // sin tapar la huellita
                if (ahora >= hasta) {
                    estado = 'olfatea';
                    hasta = ahora + 1600 + Math.random() * 2200;
                    kira.classList.remove('corriendo');
                    kira.classList.add('olfateando');
                }
            } else if (ahora >= hasta) {
                estado = 'corre';
                velocidad = 46 + Math.random() * 30;
                hasta = ahora + 4000 + Math.random() * 6000;
                kira.classList.add('corriendo');
                kira.classList.remove('olfateando');
                if (Math.random() < 0.35) dir = -dir;
            }
        }
        _pintar();
        raf = requestAnimationFrame(_paso);
    }

    function _arrancar() {
        if (!raf && activada && !document.hidden && _enHub()) {
            ultimo = 0;
            raf = requestAnimationFrame(_paso);
        }
    }

    function _aplicar() {
        var visible = _enHub();
        if (boton) {
            boton.style.display = visible ? 'flex' : 'none';
            boton.classList.toggle('apagada', !activada);
            boton.title = activada ? 'Esconder a Kira' : 'Que vuelva Kira';
            boton.innerHTML = '<span class="material-symbols-rounded" style="font-size:19px;">pets</span>';
        }
        if (kira) kira.style.display = (visible && activada) ? 'block' : 'none';
        if (visible && activada) _arrancar();
    }

    function _iniciar() {
        var welcome = document.getElementById('welcome-screen');
        if (!welcome || document.getElementById('kiraHub')) { _aplicar(); return; }
        _estilos();
        kira = document.createElement('div');
        kira.id = 'kiraHub';
        kira.className = 'corriendo';
        kira.title = 'Kira';
        kira.innerHTML = '<div id="kiraBocadillo">¡Guau!</div><div class="kira-cuerpo">' + SVG + '</div>';
        welcome.appendChild(kira);
        cuerpo = kira.querySelector('.kira-cuerpo');
        bocadillo = kira.querySelector('#kiraBocadillo');
        kira.addEventListener('click', function (e) {
            e.stopPropagation();
            saltando = performance.now() + 450;
            kira.classList.add('feliz');
            bocadillo.textContent = Math.random() < 0.5 ? '¡Guau!' : '♥';
            setTimeout(function () { kira.classList.remove('feliz'); }, 1100);
            if (navigator.vibrate) navigator.vibrate(20);
            _arrancar();
        });
        boton = document.createElement('button');
        boton.type = 'button';
        boton.id = 'kiraHubBtn';
        boton.addEventListener('click', function (e) {
            e.stopPropagation();
            activada = !activada;
            try { localStorage.setItem(CLAVE, activada ? 'on' : 'off'); } catch (err) {}
            _aplicar();
        });
        welcome.appendChild(boton);
        hasta = performance.now() + 5000;
        if (window.MutationObserver) {
            new MutationObserver(_aplicar).observe(welcome, { attributes: true, attributeFilter: ['style', 'class'] });
        }
        document.addEventListener('visibilitychange', _arrancar);
        _pintar();
        _aplicar();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', _iniciar);
    } else {
        _iniciar();
    }
})();
