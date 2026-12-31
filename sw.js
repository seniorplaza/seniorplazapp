// Service worker de seniorplazapp: caché versionada del app shell.
//
// Estrategia:
// - Navegación / index.html: network-first (siempre la última versión
//   publicada; la caché solo entra si no hay red).
// - JS/CSS propios con ?v= : cache-first (la URL cambia al publicar,
//   así que nunca se sirve código viejo con la misma URL).
// - Imágenes de Cloudinary: cache-first, como hasta ahora.
// - Nunca se cachea: datos del usuario, Supabase, subidas (POST),
//   el catálogo de alimentos (data/, ya vive en IndexedDB), ni
//   respuestas de otros orígenes.
// - Solo GET. En la APK Capacitor los archivos ya son locales; si el
//   WebView no soporta service workers, el registro falla en silencio.
//
// MANTENIMIENTO al publicar: si cambia un JS/CSS, subir su ?v= en
// index.html Y en la lista SHELL de abajo (o subir VERSION, que limpia
// la caché entera). La lista sale de los src/href de index.html.
const VERSION = '20261231-recordatorio-miniatura-propia1';
const CACHE_SHELL = 'seniorplaz-shell-' + VERSION;
const CACHE_IMG = 'seniorplaz-img-v1';
const CLOUDINARY_ORIGIN = 'https://res.cloudinary.com';
const SHELL = [
    './',
    'index.html',
    'manifest.json',
    'js/core/app-bootstrap-globals.js?v=20261231-lista-encabezados1',
    'js/core/cargador-perezoso.js?v=20261210-lazy',
    'css/core/material-symbols-local.css?v=20261213-iconos2',
    'css/core/material-font-and-mobile-tweaks.css?v=20261230-scroll-dia1',
    'js/core/fonts-ready-class.js?v=20261213-iconos2',
    'css/core/app-base-and-gym.css?v=20261231-recordatorio-miniatura-propia1',
    'css/tailwind-precompilado.css?v=20261210-tailwind',
    'js/core/embed-view-toggle.js?v=20261210-cache1',
    'js/core/subtitle-responsive.js?v=20261212-cabecera-texto',
    'css/features/vivienda/vivienda-panorama-spinner.css?v=20261210-cache1',
    'js/features/vivienda/vivienda-panorama-360.js?v=20261210-lazy',
    'js/features/finanzas/operaciones-intervalo-swipe-longpress.js?v=20261210-cache1',
    'js/features/finanzas/estadisticas-intervalo-swipe.js?v=20261210-cache1',
    'js/features/agenda/diario-intervalo-swipe.js?v=20261210-cache1',
    'js/features/agenda/diario-intervalo-label-init.js?v=20261210-cache1',
    'js/features/agenda/tareas-intervalo-swipe.js?v=20261210-cache1',
    'js/features/agenda/tareas-intervalo-label-init.js?v=20261210-cache1',
    'js/features/fitness/fitness-intervalo-swipe.js?v=20261210-cache1',
    'js/features/fitness/fitness-intervalo-longpress-reset.js?v=20261210-cache1',
    'js/features/fitness/fitness-fecha-hoy-init.js?v=20261210-cache1',
    'js/features/nutricion/nutricion-chips-init.js?v=20261210-cache1',
    'css/features/nutricion/nutricion-edit-modal-responsive.css?v=20261210-cache1',
    'css/features/nutricion/nutricion-modal-mobile-hide-close.css?v=20261210-cache1',
    'js/core/cartera-fusion.js?v=20261218-cartera-fusion1',
    'js/core/snapshot-fusion.js?v=20261230-scroll-dia1',
    'js/core/app-main-interacciones.js?v=20261231-recordatorio-miniatura-propia1',
    'js/features/otros/otros-contrasenas.js?v=20261218-privacidad-sesion1',
    'js/features/finanzas/finanzas-cartera.js?v=20261222-cartera-chip-cuadrado1',
    'js/features/finanzas/inversiones-tiempo-real.js?v=20261231-recordatorio-miniatura-propia1',
    'js/features/fitness/fitness-progreso-mapa-calor.js?v=20261217-cartera-reverso2',
    'js/features/agenda/compra.js?v=20261231-recordatorio-miniatura-propia1',
    'js/core/background-particles-canvas.js?v=20261211-degradado',
    'js/core/welcome-screen-carruseles.js?v=20261231-lista-encabezados1',
    'js/core/hub-fijo.js?v=20261227-hub-drag1',
    'js/core/kira-hub.js?v=20261211-kirarig',
    'js/core/bloqueo-pin.js?v=20261218-privacidad-sesion1',
    'css/features/finanzas/finanzas-categorias-operaciones.css?v=20261210-cache1',
    'js/features/finanzas/finanzas-core-operaciones.js?v=20261231-recordatorio-miniatura-propia1',
    'js/features/finanzas/finanzas-huchas.js?v=20261231-recordatorio-miniatura-propia1',
    'css/core/modal-importes-inputs.css?v=20261231-recordatorio-miniatura-propia1',
    'js/core/operaciones-intervalo-inicializador.js?v=20261210-cache1',
    'css/core/operaciones-filtro-accordion.css?v=20261210-cache1',
    'js/core/operaciones-filtro-accordion.js?v=20261210-cache1',
    'js/features/finanzas/finanzas-filtro-operaciones-modal.js?v=20261230-scroll-dia1',
    'css/features/nutricion/nutricion-backup-y-carrusel.css?v=20261217-sync-sin-toast1',
    'js/features/nutricion/nutricion-core-modales-registros.js?v=20261218-logo-redondo2',
    'js/features/agenda/agenda-core-flujos.js?v=20261231-recordatorio-miniatura-propia1',
    'css/features/agenda/habitos-estadisticas-modal.css?v=20261210-cache1',
    'js/features/agenda/habitos-estadisticas-calendario.js?v=20261210-cache1',
    'js/features/agenda/agenda-calendario-selector.js?v=20261230-scroll-dia1',
    'js/features/agenda/agenda-edicion-tarea-modal.js?v=20261231-recordatorio-miniatura-propia1',
    'js/features/agenda/agenda-edicion-timepicker-categoria.js?v=20261228-degradado-sin-contorno1',
    'js/core/medallas-carrusel-interacciones.js?v=20261210-cache1',
    'js/core/gym-miniatura-selector.js?v=20261210-cache1',
    'js/features/agenda/diario-longpress-gestos.js?v=20261231-recordatorio-miniatura-propia1',
    'js/features/agenda/agenda-intervalo-sync.js?v=20261210-cache1',
    'js/features/finanzas/mobile-swipe-close-modals-extended.js?v=20261210-cache1',
    'js/features/finanzas/mobile-swipe-close-modals-finanzas.js?v=20261210-cache1',
    'js/features/finanzas/finanzas-categoria-estadisticas-modal.js?v=20261231-sesion-tarjeta1',
    'js/core/cloudinary-lazy-loading.js?v=20261210-cache1',
    'js/core/alimentos-local.js?v=20261213-secciones',
    'js/features/nutricion/nutricion-filterbar-sync.js?v=20261210-cache1',
    'js/core/notifications-agenda.js?v=20261231-programados-7h1',
    'js/core/supabase-sync.js?v=20261222-noop-apertura1',
    'js/features/horario/horario-laboral.js?v=20261218-privacidad-sesion1',
    'js/features/sockets/tuya-sockets.js?v=20261210-cache1',
    'js/core/scroll-seccion.js?v=20261213-scroll-seccion1',
    'js/core/pull-refresh.js?v=20261218-pull-arriba-cartera-compacta1'
];

self.addEventListener('install', function (event) {
    event.waitUntil(
        caches.open(CACHE_SHELL)
            .then(function (cache) {
                // Uno a uno: si un asset falla, el resto se cachea igual.
                return Promise.allSettled(SHELL.map(function (url) { return cache.add(url); }));
            })
            .then(function () { return self.skipWaiting(); })
    );
});

self.addEventListener('activate', function (event) {
    event.waitUntil(
        caches.keys()
            .then(function (nombres) {
                return Promise.all(nombres
                    .filter(function (n) { return n !== CACHE_SHELL && n !== CACHE_IMG; })
                    .map(function (n) { return caches.delete(n); }));
            })
            .then(function () { return self.clients.claim(); })
    );
});

self.addEventListener('notificationclick', function (e) { e.notification.close(); });

function guardarSiOk(cache, request, response) {
    if (response && response.status === 200) {
        cache.put(request, response.clone());
    }
    return response;
}

self.addEventListener('fetch', function (event) {
    const request = event.request;
    if (request.method !== 'GET') return;
    if (request.headers && request.headers.get && request.headers.get('range')) return;

    const url = new URL(request.url);

    // Imágenes de Cloudinary: cache-first (comportamiento anterior).
    if (request.url.startsWith(CLOUDINARY_ORIGIN)) {
        event.respondWith(
            caches.open(CACHE_IMG).then(function (cache) {
                return cache.match(request).then(function (cached) {
                    if (cached) return cached;
                    return fetch(request)
                        .then(function (response) { return guardarSiOk(cache, request, response); })
                        .catch(function () { return cached || new Response('', { status: 503 }); });
                });
            })
        );
        return;
    }

    // Todo lo demás de otros orígenes (Supabase, fuentes, APIs): red
    // directa, sin tocar la caché.
    if (url.origin !== self.location.origin) return;

    const path = url.pathname;
    // Catálogo de alimentos y el propio SW: nunca a la caché del shell.
    if (path.indexOf('/data/') >= 0 || path.endsWith('/sw.js')) return;

    const esRutaApartado = /^\/seniorplazapp\/(mis-activos|seniorplazapp|ingresos|reformas|cartera|categorias|contrasenas|operaciones|estadisticas|diario|habitos|tareas|compra|gimnasio|nutricion|progreso)\/?$/.test(path);
    if (request.mode === 'navigate' && esRutaApartado) {
        // Network-first también en rutas limpias: servir index.html
        // cache-first aquí dejaba la sesión con el shell anterior
        // (logo cuadrado) aunque producción ya tuviera el nuevo.
        event.respondWith(
            fetch('/seniorplazapp/index.html', { cache: 'no-store' })
                .then(function (response) {
                    return caches.open(CACHE_SHELL).then(function (cache) {
                        return guardarSiOk(cache, 'index.html', response);
                    });
                })
                .catch(function () {
                    return caches.match('index.html', { cacheName: CACHE_SHELL })
                        .then(function (cached) {
                            return cached || new Response('', { status: 503 });
                        });
                })
        );
        return;
    }

    const esNavegacion = request.mode === 'navigate'
        || path.endsWith('/') || path.endsWith('/index.html');
    if (esNavegacion) {
        // Network-first: tras publicar se ve lo nuevo al recargar.
        event.respondWith(
            fetch(request)
                .then(function (response) {
                    return caches.open(CACHE_SHELL).then(function (cache) {
                        return guardarSiOk(cache, 'index.html', response);
                    });
                })
                .catch(function () {
                    return caches.match('index.html', { cacheName: CACHE_SHELL })
                        .then(function (cached) {
                            return cached || new Response('', { status: 503 });
                        });
                })
        );
        return;
    }

    if (/\.(js|css|json|png|svg|ico)$/i.test(path)) {
        // Cache-first: JS/CSS llevan ?v= en la URL.
        event.respondWith(
            caches.open(CACHE_SHELL).then(function (cache) {
                return cache.match(request).then(function (cached) {
                    if (cached) return cached;
                    return fetch(request)
                        .then(function (response) { return guardarSiOk(cache, request, response); });
                });
            })
        );
    }
});
