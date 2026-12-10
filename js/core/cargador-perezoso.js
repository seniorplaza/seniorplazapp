/* Fase lazy (2026-12-10): cargador perezoso de librerias y modulos de seccion.
 *
 * Antes, el <head> cargaba de forma bloqueante jsPDF, pdf-lib, SortableJS,
 * Three.js y Lottie, y el final del body el CDN de Supabase, aunque solo se
 * usan en acciones concretas (visor 360, exportar PDF, arrastrar listas,
 * animaciones). Ahora cada una se descarga la primera vez que hace falta,
 * con la promesa cacheada: pedirla dos veces no la descarga dos veces.
 * Si la descarga falla, la promesa se olvida (se puede reintentar) y se
 * avisa con un toast sin romper la seccion que la pidio.
 *
 * pdf-lib queda en el registro pero hoy no lo usa ningun codigo (solo jsPDF
 * genera los PDF): no se descarga nunca salvo que algo lo pida en el futuro.
 * Supabase no esta aqui: supabase-sync.js ya trae su propio cargador con
 * reserva (ensureSupabaseLibrary), asi que basta retirar su <script> del
 * HTML y diferir su arranque a tiempo idle (ver supabase-sync.js).
 */
(function () {
    'use strict';

    var REGISTRO = {
        'three': {
            url: 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
            listo: function () { return typeof window.THREE !== 'undefined'; },
            nombre: 'el visor 360'
        },
        'jspdf': {
            url: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
            listo: function () { return !!(window.jspdf && window.jspdf.jsPDF); },
            nombre: 'el generador de PDF'
        },
        'pdflib': {
            url: 'https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js',
            listo: function () { return typeof window.PDFLib !== 'undefined'; },
            nombre: 'el editor de PDF'
        },
        'sortable': {
            url: 'https://cdn.jsdelivr.net/npm/sortablejs@1.15.0/Sortable.min.js',
            listo: function () { return typeof window.Sortable !== 'undefined'; },
            nombre: 'el arrastrar para reordenar'
        },
        'lottie': {
            url: 'https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie.min.js',
            listo: function () { return typeof window.lottie !== 'undefined'; },
            nombre: 'las animaciones'
        },
        /* Modulos locales que solo hacen falta en una seccion: los datos de
         * la animacion de la hipoteca (70 KB) y los de la cartera de
         * finanzas (20 KB). Se cargan al entrar en su seccion / abrir su
         * modal, no en el arranque. */
        'lottie-hipoteca': {
            url: 'js/features/vivienda/vivienda-lottie-hipoteca.js?v=20261210-lazy',
            listo: function () { return !!window._lottieHipotecaCargado; },
            nombre: 'la animacion de la hipoteca'
        },
        'lottie-cartera': {
            url: 'js/features/finanzas/finanzas-lottie-cartera-data.js?v=20261210-lazy',
            listo: function () { return typeof window._CARTERA_LOTTIE_JSON !== 'undefined'; },
            nombre: 'la animacion de la cartera'
        }
    };

    var promesas = {};

    function avisarFallo(nombreVisible) {
        var texto = 'No se pudo cargar ' + nombreVisible + '. Revisa la conexion y vuelve a intentarlo.';
        if (typeof window._mostrarToast === 'function') {
            window._mostrarToast('wifi_off', '#f87171', texto);
        } else if (window.console && console.error) {
            console.error(texto);
        }
    }

    /* Carga una libreria (o varias, en orden) y devuelve una promesa.
     * Cacheada por nombre; si ya esta presente, resuelve al momento. */
    window._cargarLibreria = function (nombre) {
        var entrada = REGISTRO[nombre];
        if (!entrada) return Promise.reject(new Error('Libreria desconocida: ' + nombre));
        if (entrada.listo()) return Promise.resolve(true);
        if (promesas[nombre]) return promesas[nombre];

        promesas[nombre] = new Promise(function (resolve, reject) {
            var script = document.createElement('script');
            script.src = entrada.url;
            script.async = true;
            script.onload = function () {
                if (entrada.listo()) {
                    resolve(true);
                } else {
                    delete promesas[nombre];
                    reject(new Error('La libreria ' + nombre + ' no quedo disponible tras cargar.'));
                }
            };
            script.onerror = function () {
                /* Olvidar la promesa: el siguiente intento vuelve a descargar. */
                delete promesas[nombre];
                reject(new Error('No se pudo descargar la libreria ' + nombre + '.'));
            };
            document.head.appendChild(script);
        });
        return promesas[nombre];
    };

    /* Ejecuta fn cuando la libreria (o lista de librerias, en orden) este
     * lista. Si falla, avisa y no ejecuta fn: la seccion sigue funcionando
     * sin esa pieza (sin arrastrar, sin animacion, etc.). */
    window._conLibreria = function (nombres, fn) {
        var lista = Array.isArray(nombres) ? nombres : [nombres];
        var cadena = Promise.resolve(true);
        lista.forEach(function (nombre) {
            cadena = cadena.then(function () { return window._cargarLibreria(nombre); });
        });
        return cadena.then(function () { fn(); }).catch(function () {
            var ultima = REGISTRO[lista[lista.length - 1]];
            avisarFallo(ultima ? ultima.nombre : 'una libreria');
        });
    };

    /* Programa fn para tiempo idle tras el primer pintado (con tope, para
     * que no se quede esperando si el hilo principal esta ocupado). */
    window._enIdle = function (fn, topeMs) {
        var tope = typeof topeMs === 'number' ? topeMs : 2000;
        if (typeof window.requestIdleCallback === 'function') {
            window.requestIdleCallback(function () { fn(); }, { timeout: tope });
        } else {
            setTimeout(fn, 300);
        }
    };

    /* Precarga segun la seccion a la que se entra (lo llama showTab).
     * Solo descarga lo que esa seccion va a usar enseguida; el resto sigue
     * cargandose bajo demanda en su punto de uso. */
    window._alEntrarSeccionLazy = function (id) {
        if (id === 'hipoteca') {
            window._conLibreria('lottie-hipoteca', function () {});
        } else if (id.indexOf('finanzas-') === 0) {
            window._conLibreria(['lottie', 'lottie-cartera'], function () {});
        } else if (id.indexOf('agenda-') === 0) {
            window._conLibreria(['sortable', 'lottie'], function () {});
        } else if (id === 'fitness-gimnasio' || id === 'fitness-nutricion' ||
                   id === 'reformas' || id === 'mis-activos' || id === 'ingresos') {
            window._conLibreria('sortable', function () {});
        }
        /* vivienda: Three.js lo pide init360Visor al inicializar el visor,
         * con su spinner; no se precarga antes de entrar. */
    };
})();
