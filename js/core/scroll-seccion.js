/* Al entrar en una seccion, siempre arriba del todo.
 * showTab ya hace scrollTo(0,0), pero el render asincrono posterior
 * (datos, lazy, imagenes) y el scroll anchoring de Chrome/Android
 * desplazaban la vista un poco. Este guard repone el 0 durante unos
 * frames tras el cambio de seccion, salvo que el usuario toque. */
(function () {
    'use strict';
    try {
        var st = document.createElement('style');
        st.textContent = 'html,body{overflow-anchor:none !important;}';
        (document.head || document.documentElement).appendChild(st);
    } catch (e) {}

    var generacion = 0;
    function arriba() {
        try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); }
        catch (e) { window.scrollTo(0, 0); }
        if (document.documentElement) document.documentElement.scrollTop = 0;
        if (document.body) document.body.scrollTop = 0;
        var main = document.querySelector('main');
        if (main) main.scrollTop = 0;
    }
    function vigilar() {
        var gen = ++generacion;
        arriba();
        requestAnimationFrame(function () {
            if (gen !== generacion) return;
            arriba();
            requestAnimationFrame(function () { if (gen === generacion) arriba(); });
        });
        [60, 150, 350].forEach(function (ms) {
            setTimeout(function () { if (gen === generacion) arriba(); }, ms);
        });
    }
    // Si el usuario toca/scrollea, dejar de imponer el 0.
    ['touchstart', 'wheel', 'keydown'].forEach(function (ev) {
        window.addEventListener(ev, function () { generacion++; }, { passive: true, capture: true });
    });

    function observar() {
        var tabs = document.querySelectorAll('.tab-content');
        if (!tabs.length || typeof MutationObserver !== 'function') return;
        var activa = document.querySelector('.tab-content.active');
        var ultimoId = activa ? activa.id : null;
        var obs = new MutationObserver(function () {
            var ahora = document.querySelector('.tab-content.active');
            var id = ahora ? ahora.id : null;
            if (id && id !== ultimoId) { ultimoId = id; vigilar(); }
        });
        tabs.forEach(function (t) { obs.observe(t, { attributes: true, attributeFilter: ['class'] }); });
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { observar(); vigilar(); });
    } else {
        observar();
    }
    window.addEventListener('load', vigilar);
})();
