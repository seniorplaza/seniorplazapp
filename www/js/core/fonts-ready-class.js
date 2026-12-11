// Marca html.fonts-loaded cuando la fuente de iconos esta lista para
// mostrar los iconos (antes se ocultan por CSS y no se ve su nombre
// como texto). Si la fuente tarda o falla, a los 2,5 s se muestran
// igualmente para no dejar la app sin iconos.
(function () {
    var hecho = false;
    function listo() {
        if (hecho) return;
        hecho = true;
        document.documentElement.classList.add('fonts-loaded');
    }
    if (document.fonts && document.fonts.load) {
        document.fonts.load('24px "Material Symbols Rounded"').then(listo, listo);
        document.fonts.ready.then(listo);
    }
    setTimeout(listo, 2500);
})();
