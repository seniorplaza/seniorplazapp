(function () {
    const CONFIG = Object.freeze({
        supabaseUrl: 'https://uospeezksosukewznwkx.supabase.co',
        publishableKey: 'sb_publishable_ptqXC6LvOsOQtQOCGB4SOQ_FiSdfbMR',
        snapshotTable: 'user_snapshots',
        assetBucket: 'app-assets',
        assetPrefix: 'sbasset://',
        defaultEmail: '',
        syncDelayMs: 250,
        deviceKey: 'sp_sync_device_id_v1',
        emailKey: 'sp_sync_email_v1',
        metaKey: 'sp_sync_meta_v1',
        assetCacheKey: 'sp_sync_assets_v1',
        assetFingerprintKey: 'sp_sync_asset_fingerprints_v1',
        localDbName: 'SeniorPlazAppDB',
        localStoreName: 'datos',
        localSnapshotKey: 'seniorPlazAppData'
    });

    const NO_CHANGE = Symbol('no_change');

    let supabaseClient = null;
    let supabaseLoadPromise = null;
    let localDbPromise = null;
    let activeSession = null;
    let activeUser = null;
    let realtimeChannel = null;
    let syncTimer = null;
    let syncInFlight = false;
    let queuedSync = false;
    let queuedReason = '';
    let initialSyncRunning = false;
    let initialSyncDone = false;
    let applyingRemote = false;
    let lastSyncedHash = '';
    let lastSeenRemoteHash = '';
    let lastLocalSnapshotHash = '';
    let pendingLocalSync = false;
    let comprobandoNube = false;
    let comprobandoDesde = 0;
    let fallosRecepcion = 0;
    let recepcionNoAntesDe = 0;
    let syncLightState = 'unknown';
    let etapaSync = '';
    let reintentosRedSync = 0;
    // Preparación de subida cacheada por hash local: si un reintento
    // por fallo de red no cambió nada en local, no se repite
    // serializar/preparar partes (trabajo pesado) en cada intento.
    let _prepSubidaCache = null;
    let syncLightTimer = null;
    const SYNC_LIGHT_LABELS = {
        unknown: 'Sincronización: comprobando',
        pending: 'Sincronización: cambio local pendiente de subir',
        synced: 'Sincronización: todo sincronizado',
        remote: 'Sincronización: recibiendo cambios de otro dispositivo',
        applied: 'Sincronización: cambios recibidos y aplicados',
        error: 'Sincronización: error, revisa Copia de seguridad'
    };
    function setSyncLight(state) {
        if (!SYNC_LIGHT_LABELS[state]) state = 'unknown';
        syncLightState = state;
        clearTimeout(syncLightTimer);
        const label = SYNC_LIGHT_LABELS[state];
        document.querySelectorAll('[data-sync-light]').forEach(function (dot) {
            dot.dataset.state = state;
            dot.title = label;
            dot.setAttribute('aria-label', label);
        });
        document.querySelectorAll('[data-sync-light-button]').forEach(function (btn) {
            btn.title = 'Copia de seguridad · ' + label;
            btn.setAttribute('aria-label', 'Copia de seguridad. ' + label);
        });
        if (state === 'remote') {
            // Azul infinito prohibido: si en 75 s no se ha aplicado ni
            // ha dado error, se marca error y se reintenta la
            // comprobacion (el poll tambien sigue cada 5 s).
            syncLightTimer = setTimeout(function () {
                if (syncLightState !== 'remote') return;
                setStatus('error', 'La recepcion tarda demasiado',
                    'No hubo respuesta completa de Supabase' +
                    (etapaSync ? ' al ' + etapaSync : '') +
                    '. Reintento automatico en curso; tus datos locales estan intactos.');
                setSyncLight('error');
                if (!applyingRemote) comprobarNube('watchdog-recepcion');
            }, 75000);
        }
        if (state === 'applied') {
            syncLightTimer = setTimeout(function () {
                if (syncLightState === 'applied' && !pendingLocalSync && !syncInFlight) {
                    setSyncLight('synced');
                }
            }, 3500);
        }
    }
    // Anti-reinicios: al refrescar, la sesion se anuncia dos veces
    // (onAuthStateChange + getSession) y varios disparadores
    // (realtime/focus/pageshow/poll) pueden pedir aplicar la misma
    // nube. Sin deduplicar, cada aplicacion repinta la app entera con
    // cargarDatos() y se veia reiniciarse como 4 veces.
    let authProcesadaPara = '';
    let authEnCurso = null;
    let oauthIntercambioEnCurso = null;
    let oauthCodigoProcesado = '';
    let oauthDeepLinkRegistrado = false;
    let aplicandoHash = '';
    let ultimoHashAplicado = '';
    const uploadCache = new Map();
    let assetCachePersistente = null;
    const downloadCache = new Map();
    // Diagnostico discreto de fotos (Copia de seguridad): ultimo error
    // real del bucket/sesion, para no seguir a ciegas con huecos vacios.
    let ultimoErrorFotos = '';
    function registrarErrorFotos(contexto, error) {
        const detalle = error
            ? ((error.status ? error.status + ' ' : '') + String(error.message || error))
            : '';
        ultimoErrorFotos = contexto + (detalle ? ': ' + detalle.slice(0, 140) : '');
        const nodo = byId('cloudSyncFotosDiag');
        if (nodo) nodo.textContent = ultimoErrorFotos;
    }
    function registrarFotosOk() {
        ultimoErrorFotos = '';
        const nodo = byId('cloudSyncFotosDiag');
        if (nodo) nodo.textContent = 'Fotos: OK';
    }

    function byId(id) {
        return document.getElementById(id);
    }

    function setText(id, value) {
        const node = byId(id);
        if (node) node.textContent = value;
    }

    function show(id, visible) {
        const node = byId(id);
        if (node) node.style.display = visible ? '' : 'none';
    }

    function safeStorageGet(key, fallback) {
        try {
            const value = localStorage.getItem(key);
            return value == null ? fallback : value;
        } catch (error) {
            return fallback;
        }
    }

    function safeStorageSet(key, value) {
        try {
            localStorage.setItem(key, value);
        } catch (error) {
        }
    }

    function loadMeta() {
        try {
            return JSON.parse(safeStorageGet(CONFIG.metaKey, '{}')) || {};
        } catch (error) {
            return {};
        }
    }

    function saveMeta(patch) {
        const nextMeta = Object.assign(loadMeta(), patch || {});
        safeStorageSet(CONFIG.metaKey, JSON.stringify(nextMeta));
        return nextMeta;
    }

    // Cartera: unión por id entre copias. Una superficie vieja o una
    // subida encolada nunca borra una tarjeta de la otra; solo gana
    // el borrado explícito (tombstone carteraBorradas).
    function fusionCartera() {
        return window._carteraFusion || null;
    }
    function idsCarteraAgenda(agenda) {
        return agenda && Array.isArray(agenda.cartera)
            ? agenda.cartera.filter(function (t) { return t && t.id; })
                .map(function (t) { return t.id; })
            : [];
    }
    function metaCartera(snapshot) {
        var agenda = snapshot && snapshot.agendaData;
        return {
            lastCarteraIds: idsCarteraAgenda(agenda),
            lastCarteraBorradas: agenda && Array.isArray(agenda.carteraBorradas)
                ? agenda.carteraBorradas : []
        };
    }
    async function agendaRemotaParaFusion(remoteMeta, remoteRow) {
        if (remoteRow && remoteRow.snapshot &&
            !esManifiestoPartes(remoteRow.snapshot)) {
            return remoteRow.snapshot.agendaData || {};
        }
        var manifiesto = remoteMeta && remoteMeta.manifiesto &&
            remoteMeta.manifiesto.parts ? remoteMeta.manifiesto
            : (remoteRow && esManifiestoPartes(remoteRow.snapshot)
                ? remoteRow.snapshot.__sp_parts_v1 : null);
        if (manifiesto && manifiesto.parts && manifiesto.parts.agendaData) {
            var parte = manifiesto.parts.agendaData;
            if (cachePartesDescargadas.has(parte.path)) {
                return cachePartesDescargadas.get(parte.path) || {};
            }
            // La base confirmada de este dispositivo puede ser
            // exactamente la parte remota (hash identico) aunque la
            // agenda local ya haya cambiado: reutilizarla evita
            // descargar de Storage una parte que ya tenemos y que
            // en la red de David corta con Failed to fetch. Solo
            // vale con hash exacto verificado, nunca por fecha.
            var reutilizadaAgenda = await valorReutilizableParte(
                'agendaData', parte);
            if (reutilizadaAgenda !== undefined) {
                return reutilizadaAgenda || {};
            }
            if (parte.inl) {
                try {
                    var inline = await fetchInlinePartes();
                    var valor = await valorDesdeInline(parte, 'agendaData', inline);
                    if (valor !== undefined) return valor || {};
                } catch (e) { /* se intenta por Storage */ }
            }
            return (await descargarParte(parte, 'agendaData')) || {};
        }
        var fila = await fetchRemoteSnapshotRow({ sinResolver: true });
        if (!fila || !fila.snapshot) return null;
        if (esManifiestoPartes(fila.snapshot)) {
            return agendaRemotaParaFusion(
                { manifiesto: fila.snapshot.__sp_parts_v1 }, fila);
        }
        return fila.snapshot.agendaData || {};
    }

    // Cache persistente de assets ya verificados en el bucket: sin
    // ella, cada reapertura decodificaba, hasheaba, resubia (upsert) y
    // listaba todos los archivos grandes antes de poder sincronizar.
    // Solo se guarda una ref tras verificar el objeto (subida) o tras
    // descargarlo de verdad; nunca una ref sin comprobar.
    function cargarCacheAssets() {
        if (assetCachePersistente) return assetCachePersistente;
        try {
            const parsed = JSON.parse(safeStorageGet(CONFIG.assetCacheKey, '{}'));
            assetCachePersistente = (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
        } catch (error) {
            assetCachePersistente = {};
        }
        return assetCachePersistente;
    }
    function recordarAssetVerificado(userId, assetHash, mime, ref) {
        if (!userId || !assetHash || !ref) return;
        const cacheKey = userId + '|' + assetHash + '|' + (mime || 'application/octet-stream');
        uploadCache.set(cacheKey, ref);
        const cache = cargarCacheAssets();
        if (cache[cacheKey] === ref) return;
        cache[cacheKey] = ref;
        const claves = Object.keys(cache);
        while (claves.length > 600) delete cache[claves.shift()];
        safeStorageSet(CONFIG.assetCacheKey, JSON.stringify(cache));
    }
    function recordarRefVerificada(ref) {
        const asset = parseAssetRef(ref);
        if (!asset || !asset.path) return;
        const partes = asset.path.split('/');
        const nombre = partes[partes.length - 1] || '';
        const assetHash = nombre.replace(/\.[^.]+$/, '');
        if (partes.length >= 2 && assetHash) {
            recordarAssetVerificado(partes[0], assetHash, asset.mime, ref);
        }
    }

    function getDeviceId() {
        let deviceId = safeStorageGet(CONFIG.deviceKey, '');
        if (deviceId) return deviceId;
        if (window.crypto && typeof window.crypto.randomUUID === 'function') {
            deviceId = window.crypto.randomUUID();
        } else {
            deviceId = 'device-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
        }
        safeStorageSet(CONFIG.deviceKey, deviceId);
        return deviceId;
    }

    function formatTimestamp(value) {
        if (!value) return 'Todavia sin sincronizar';
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return 'Todavia sin sincronizar';
        return date.toLocaleString('es-ES', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    function friendlyErrorMessage(error) {
        const raw = (error && error.message) ? String(error.message) : 'Error desconocido';
        if (/user_snapshots/i.test(raw) && /does not exist|not exist|42P01/i.test(raw)) {
            return 'Falta crear la tabla cloud. Ejecuta el SQL de setup en Supabase.';
        }
        if (/app-assets/i.test(raw) && /not found|does not exist/i.test(raw)) {
            return 'Falta crear el bucket privado app-assets en Supabase.';
        }
        if (/provider is not enabled|Unsupported provider/i.test(raw)) {
            return 'Google no está activado todavía en Supabase. Puedes entrar con el código por correo.';
        }
        if (/redirect.*(not allowed|invalid)|invalid.*redirect/i.test(raw)) {
            return 'Supabase no permite todavía la dirección de retorno de Google. Puedes entrar con el código por correo.';
        }
        if (/code verifier|invalid.*code|code.*expired/i.test(raw)) {
            return 'El retorno de Google ha caducado o ya se había usado. Inténtalo otra vez o entra con código.';
        }
        if (/Invalid login credentials/i.test(raw)) {
            return 'El codigo OTP no es valido o ha caducado.';
        }
        if (/No pude cargar la libreria cloud de Supabase/i.test(raw) || /La libreria Supabase/i.test(raw)) {
            return 'No he podido cargar la libreria cloud en la web. Haz Ctrl+F5 y vuelve a probar.';
        }
        if (esErrorRedTransitorio(error)) {
            return 'No hubo conexion con Supabase (Failed to fetch)' +
                (etapaSync ? ' al ' + etapaSync : '') +
                '. Tus datos siguen guardados en este dispositivo.';
        }
        return raw;
    }

    // Un "Failed to fetch" (red momentanea, conexion cortada al
    // recargar/instalar la APK, respuesta perdida) no debe dejar la
    // sincronizacion rota: las operaciones idempotentes se reintentan
    // con espera creciente y, si aun asi falla, la subida entera se
    // reprograma sola. Antes cualquier fallo de red fuera del bloque
    // de partes (leer metadatos, archivar, confirmar la escritura)
    // abortaba la subida y solo quedaba el ERROR en pantalla.
    function esErrorRedTransitorio(error) {
        if (!error) return false;
        var texto = String(error.message || error);
        var status = Number(error.status || error.statusCode || 0);
        return /failed to fetch|networkerror|load failed|fetch failed|network request failed|timeout|timed out|aborterror|connection (reset|closed|refused)/i.test(texto) ||
            status === 0 || status === 408 || status === 429 ||
            status === 500 || status === 502 || status === 503 || status === 504;
    }
    function esperarSync(ms) {
        return new Promise(function (resolve) { setTimeout(resolve, ms); });
    }
    // Timeout duro para promesas del SDK: storage.download() y las
    // lecturas PostgREST no aceptan AbortSignal en esta version, y una
    // promesa colgada (lock de auth, conexion muerta) dejaba la
    // lucecita azul "recibiendo" para siempre sin error ni reintento.
    function conTimeoutSync(promesa, ms, etiqueta) {
        return Promise.race([promesa, new Promise(function (_, rej) {
            setTimeout(function () {
                rej(new Error('timeout ' + (etiqueta || 'sync') + ' (' + Math.round(ms / 1000) + ' s)'));
            }, ms);
        })]);
    }
    // Reintenta una llamada del SDK que devuelve {error} (o lanza).
    async function llamadaConReintentosRed(fn, intentos, timeoutMs) {
        var total = intentos || 3;
        var ultimoError = null;
        for (var i = 0; i < total; i++) {
            try {
                var resultado = timeoutMs
                    ? await conTimeoutSync(fn(), timeoutMs, etapaSync || 'red')
                    : await fn();
                if (!resultado || !resultado.error || !esErrorRedTransitorio(resultado.error)) {
                    return resultado;
                }
                ultimoError = resultado.error;
            } catch (error) {
                if (!esErrorRedTransitorio(error)) throw error;
                ultimoError = error;
            }
            if (i < total - 1) await esperarSync(1200 * Math.pow(2, i));
        }
        throw ultimoError || new Error('Failed to fetch');
    }

    function setButtonBusy(button, busy, busyLabel) {
        if (!button) return;
        if (!button.dataset.idleHtml) {
            button.dataset.idleHtml = button.innerHTML;
        }
        button.disabled = !!busy;
        button.style.opacity = busy ? '0.7' : '1';
        button.style.cursor = busy ? 'wait' : 'pointer';
        button.innerHTML = busy ? busyLabel : button.dataset.idleHtml;
    }

    function renderMeta() {
        const meta = loadMeta();
        const emailInput = byId('cloudSyncEmail');
        if (emailInput && !activeUser) emailInput.value = '';
        if (!activeUser) {
            ['enlaceSheetsPrivado','enlacePortalPrivado'].forEach(function (id) {
                const el = byId(id); if (el) el.value = '';
            });
        }
        setText('cloudSyncCurrentEmail', activeUser ? (activeUser.email || '') : '');
        setText('cloudSyncLastSync', formatTimestamp(meta.lastSyncedAt));
        setText('cloudSyncLastDevice', meta.lastDevice || 'Sin dispositivo');
        show('cloudSyncLoggedOut', !activeUser);
        show('cloudSyncLoggedIn', !!activeUser);
    }

    function setStatus(mode, title, detail) {
        const badge = byId('cloudSyncBadge');
        const icon = byId('cloudSyncStatusIcon');
        const pill = byId('cloudSyncLivePill');

        const variants = {
            auth: { badge: 'LOGIN', icon: 'mail', badgeBg: 'rgba(30,41,59,0.8)', badgeBorder: 'rgba(148,163,184,0.2)', badgeColor: '#cbd5e1', iconColor: '#93c5fd' },
            disconnected: { badge: 'LOCAL', icon: 'cloud_off', badgeBg: 'rgba(30,41,59,0.8)', badgeBorder: 'rgba(148,163,184,0.2)', badgeColor: '#cbd5e1', iconColor: '#94a3b8' },
            offline: { badge: 'OFFLINE', icon: 'cloud_off', badgeBg: 'rgba(120,53,15,0.45)', badgeBorder: 'rgba(251,191,36,0.28)', badgeColor: '#fbbf24', iconColor: '#fbbf24' },
            syncing: { badge: 'SYNC', icon: 'autorenew', badgeBg: 'rgba(30,64,175,0.32)', badgeBorder: 'rgba(96,165,250,0.32)', badgeColor: '#93c5fd', iconColor: '#93c5fd' },
            synced: { badge: 'ACTIVO', icon: 'cloud_done', badgeBg: 'rgba(6,95,70,0.35)', badgeBorder: 'rgba(16,185,129,0.3)', badgeColor: '#6ee7b7', iconColor: '#6ee7b7' },
            error: { badge: 'ERROR', icon: 'error', badgeBg: 'rgba(127,29,29,0.4)', badgeBorder: 'rgba(248,113,113,0.28)', badgeColor: '#fca5a5', iconColor: '#fca5a5' }
        };

        const variant = variants[mode] || variants.disconnected;
        if (!window._sesionConfirmada && !document.documentElement.classList.contains('sesion-comprobando')) {
            setText('sesionEstado', detail || title || 'Inicia sesión para acceder a tu espacio privado.');
        }
        setText('cloudSyncStatusText', title || 'Sincronizacion local');
        setText('cloudSyncStatusDetail', detail || 'Tus datos siguen guardandose en este dispositivo.');

        if (badge) {
            badge.textContent = variant.badge;
            badge.style.background = variant.badgeBg;
            badge.style.borderColor = variant.badgeBorder;
            badge.style.color = variant.badgeColor;
        }
        if (icon) {
            icon.textContent = variant.icon;
            icon.style.color = variant.iconColor;
            icon.style.animation = mode === 'syncing' ? 'cloudSyncSpin 1.1s linear infinite' : '';
        }
        if (pill) {
            pill.textContent = mode === 'syncing' ? 'SYNC' : 'AUTO';
            pill.style.color = mode === 'error' ? '#fca5a5' : '#93c5fd';
            pill.style.borderColor = mode === 'error' ? 'rgba(248,113,113,0.28)' : 'rgba(96,165,250,0.24)';
            pill.style.background = mode === 'error' ? 'rgba(127,29,29,0.24)' : 'rgba(30,64,175,0.14)';
        }
        if (mode === 'error') setSyncLight('error');
        else if (mode === 'offline') setSyncLight(pendingLocalSync ? 'pending' : 'error');
        else if (mode === 'auth' || mode === 'disconnected') setSyncLight('unknown');
        // 'syncing'/'synced' no fuerzan luz aqui: subir, bajar y
        // aplicado tienen estados propios y reales mas abajo.
    }

    function isOnline() {
        return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    }

    function hasUsableSnapshot(snapshot) {
        if (!snapshot || typeof snapshot !== 'object') return false;
        // Un snapshot serializado con el DOM aun sin cargar tiene claves
        // pero ningun contenido: no debe ganar a la nube ni subirse.
        var listas = ['cuentas','inversiones','ingresos','gastos','reformas','mobiliario','simulaciones','deudas'];
        for (var i = 0; i < listas.length; i++) {
            if (Array.isArray(snapshot[listas[i]]) && snapshot[listas[i]].length > 0) return true;
        }
        var agenda = snapshot.agendaData || {};
        if ((agenda.tareas && agenda.tareas.length) || (agenda.habitos && agenda.habitos.length) || (agenda.compra && agenda.compra.length)) return true;
        var finanzas = snapshot.finanzasData || {};
        if ((finanzas.operaciones && finanzas.operaciones.length) || (finanzas.categorias && finanzas.categorias.length)) return true;
        return false;
    }

    function getSnapshotStamp(snapshot, fallbackDate) {
        const snapshotStamp = snapshot && snapshot.fecha ? new Date(snapshot.fecha).getTime() : 0;
        const fallbackStamp = fallbackDate ? new Date(fallbackDate).getTime() : 0;
        return Math.max(snapshotStamp || 0, fallbackStamp || 0);
    }

    function hasSupabaseLibrary() {
        return !!(window.supabase && typeof window.supabase.createClient === 'function');
    }

    function loadRemoteScript(src) {
        return new Promise(function (resolve, reject) {
            const script = document.createElement('script');
            script.src = src;
            script.async = true;
            script.crossOrigin = 'anonymous';
            script.onload = function () {
                if (hasSupabaseLibrary()) {
                    resolve(true);
                    return;
                }
                reject(new Error('La libreria Supabase no ha quedado disponible tras cargar ' + src));
            };
            script.onerror = function () {
                reject(new Error('No pude cargar la libreria Supabase desde ' + src));
            };
            document.head.appendChild(script);
        });
    }

    async function loadSupabaseModule(src) {
        const module = await import(src);
        if (!module || typeof module.createClient !== 'function') {
            throw new Error('El modulo Supabase no expone createClient.');
        }

        window.supabase = Object.assign({}, window.supabase || {}, {
            createClient: module.createClient
        });
        return true;
    }

    async function ensureSupabaseLibrary() {
        if (hasSupabaseLibrary()) return true;
        if (supabaseLoadPromise) return supabaseLoadPromise;

        supabaseLoadPromise = (async function () {
            const scriptSources = [
                'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js',
                'https://unpkg.com/@supabase/supabase-js@2/dist/umd/supabase.js'
            ];
            const moduleSources = [
                'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm',
                'https://esm.sh/@supabase/supabase-js@2?bundle'
            ];

            for (let index = 0; index < scriptSources.length; index += 1) {
                try {
                    await loadRemoteScript(scriptSources[index]);
                    if (hasSupabaseLibrary()) return true;
                } catch (error) {
                }
            }

            for (let index = 0; index < moduleSources.length; index += 1) {
                try {
                    await loadSupabaseModule(moduleSources[index]);
                    if (hasSupabaseLibrary()) return true;
                } catch (error) {
                }
            }

            throw new Error('No pude cargar la libreria cloud de Supabase en este navegador.');
        })();

        try {
            return await supabaseLoadPromise;
        } finally {
            if (!hasSupabaseLibrary()) {
                supabaseLoadPromise = null;
            }
        }
    }

    function getSupabaseClient() {
        if (supabaseClient) return supabaseClient;
        if (!hasSupabaseLibrary()) return null;
        supabaseClient = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.publishableKey, {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                // PKCE + intercambio manual: en web controlamos cuándo
                // se limpia ?code= y en APK el código llega por deep link.
                flowType: 'pkce',
                detectSessionInUrl: false
            }
        });
        return supabaseClient;
    }

    function openLocalDb() {
        if (localDbPromise) return localDbPromise;
        localDbPromise = new Promise(function (resolve, reject) {
            const request = indexedDB.open(CONFIG.localDbName, 1);
            request.onerror = function () {
                reject(request.error);
            };
            request.onsuccess = function () {
                resolve(request.result);
            };
            request.onupgradeneeded = function (event) {
                const db = event.target.result;
                if (!db.objectStoreNames.contains(CONFIG.localStoreName)) {
                    db.createObjectStore(CONFIG.localStoreName);
                }
            };
        });
        return localDbPromise;
    }

    async function readLocalSnapshotFromDb() {
        const db = await openLocalDb();
        return new Promise(function (resolve, reject) {
            const tx = db.transaction([CONFIG.localStoreName], 'readonly');
            const store = tx.objectStore(CONFIG.localStoreName);
            const request = store.get(CONFIG.localSnapshotKey);
            request.onsuccess = function () {
                resolve(request.result || null);
            };
            request.onerror = function () {
                reject(request.error);
            };
        });
    }

    async function writeLocalSnapshotToDb(snapshot) {
        const db = await openLocalDb();
        return new Promise(function (resolve, reject) {
            const tx = db.transaction([CONFIG.localStoreName], 'readwrite');
            const store = tx.objectStore(CONFIG.localStoreName);
            const request = store.put(snapshot, CONFIG.localSnapshotKey);
            request.onsuccess = function () {
                resolve();
            };
            request.onerror = function () {
                reject(request.error);
            };
        });
    }

    async function readCurrentLocalSnapshot() {
        // El snapshot guardado, no el DOM: serializar pone fecha=ahora y
        // un DOM aun sin cargar parecia mas nuevo que la nube, asi que
        // la sync inicial no descargaba y la web quedaba vacia.
        var guardado = await readLocalSnapshotFromDb();
        if (guardado) return guardado;
        if (typeof window._serializarDatos === 'function') {
            try {
                return window._serializarDatos();
            } catch (error) {
            }
        }
        return guardado;
    }

    // Base común para la fusión tres vías: último snapshot
    // sincronizado confirmado en ESTE dispositivo. Sin base, la
    // ausencia de una entidad no distingue borrado de alta en el
    // otro lado. Se guarda en IndexedDB junto al snapshot local y
    // solo se actualiza tras subir/bajar confirmado; una base algo
    // vieja sigue siendo ancestro válido (más conflictos, no pérdida).
    function claveBaseSync() {
        return CONFIG.localSnapshotKey + 'BaseSync' +
            (activeUser ? ':' + activeUser.id : '');
    }
    async function leerBaseSync() {
        try {
            const db = await openLocalDb();
            return await new Promise(function (resolve) {
                const tx = db.transaction([CONFIG.localStoreName], 'readonly');
                const req = tx.objectStore(CONFIG.localStoreName)
                    .get(claveBaseSync());
                req.onsuccess = function () { resolve(req.result || null); };
                req.onerror = function () { resolve(null); };
            });
        } catch (e) { return null; }
    }
    function guardarBaseSync(snapshot) {
        if (!snapshot || typeof snapshot !== 'object') return;
        openLocalDb().then(function (db) {
            const tx = db.transaction([CONFIG.localStoreName], 'readwrite');
            tx.objectStore(CONFIG.localStoreName)
                .put(snapshot, claveBaseSync());
        }).catch(function () {});
    }
    function fusionSnapshot() {
        return window._snapshotFusion || null;
    }

    // ===== Fluidez al aplicar (recepción sin repintado total) =====
    // Antes, cada recepción llamaba a cargarDatos(): reconstruía TODAS
    // las secciones (cuentas, reformas con fotos, gimnasio...) aunque el
    // cambio remoto fuera una tarea y David estuviera en Mis Activos.
    // Eso, sumado a JSON.stringify del snapshot entero en la ruta de
    // recepción/re-embebido, era la fuente de tirones y ANR.
    //
    // Ahora: diff estructural por trozos (cediendo el hilo) contra el
    // snapshot guardado en DB, memoria global actualizada siempre
    // (agendaData para notificaciones, finanzasData, nutricionData...),
    // repintado solo de la sección visible si es de memoria (agenda,
    // finanzas, compra, cartera...), secciones DOM cambiadas marcadas
    // sucias para repintar al entrar, y si la visible es DOM se
    // difiere/coalesce el cargarDatos() a tiempo idle. Sin base de
    // fusión o sin snapshot previo utilizable (arranque) se repinta
    // todo como antes: la vía segura manda.
    //
    // Seguridad de datos con secciones sucias: la base de fusión
    // (_snapshotActual) NO se toca (sigue siendo el ancestro común, así
    // guardarDatos fusiona contra la DB y no pisa lo recibido) y el
    // serializador se envuelve para que las claves DOM sucias salgan
    // con el valor recibido, no con el DOM viejo, hasta repintar.
    var TODAS_LAS_SECCIONES = ['mis-activos', 'ingresos', 'hipoteca',
        'reformas', 'vivienda', 'otros', 'finanzas-cartera',
        'finanzas-categorias', 'finanzas-operaciones',
        'finanzas-estadisticas', 'analisis', 'agenda-diario',
        'agenda-habitos', 'agenda-tareas', 'agenda-compra',
        'fitness-gimnasio', 'fitness-nutricion', 'fitness-progreso'];
    // Claves cuyo contenido vive en el DOM: solo cargarDatos() las
    // reconstruye, no hay render parcial seguro para ellas.
    var CLAVE_SECCIONES_DOM = {
        cuentas: ['mis-activos'], inversiones: ['mis-activos'],
        donaciones: ['mis-activos'], titulo: ['mis-activos'],
        subtitulo: ['mis-activos'], iconoPrincipal: ['mis-activos'],
        iconoPrincipalImagen: ['mis-activos'],
        ingresos: ['ingresos'], gastos: ['ingresos'],
        hipoteca: ['hipoteca', 'analisis'],
        simulaciones: ['hipoteca', 'analisis'],
        docsBancos: ['hipoteca'],
        reformas: ['reformas'], mobiliario: ['reformas'],
        vivienda: ['vivienda'], catastro: ['vivienda'],
        archivados: ['mis-activos', 'ingresos', 'hipoteca', 'reformas'],
        iconosTitulos: ['mis-activos', 'ingresos', 'hipoteca', 'reformas'],
        gymCards: ['fitness-gimnasio', 'fitness-progreso'],
        gymSesionesHistorial: ['fitness-gimnasio', 'fitness-progreso'],
        gymArchivados: ['fitness-gimnasio', 'fitness-progreso'],
        gymTiempoSesion: ['fitness-gimnasio'],
        gymHidratacion: ['fitness-gimnasio'],
        gymReposo: ['fitness-gimnasio'],
        gymPesoUsuario: ['fitness-gimnasio']
    };
    // Claves de memoria con render por sección ya existente.
    var CLAVE_SECCIONES_MEMORIA = {
        nutricionData: ['fitness-nutricion', 'fitness-progreso'],
        vidaLaboral: ['ingresos'],
        horarioLaboral: ['agenda-diario']
    };
    var AGENDA_SUBSECCIONES = {
        habitos: ['agenda-diario', 'agenda-habitos'],
        tareasRecurrentes: ['agenda-diario', 'agenda-tareas'],
        tareas: ['agenda-diario', 'agenda-tareas'],
        diarioOrden: ['agenda-diario'],
        compra: ['agenda-compra'],
        compraSupermercados: ['agenda-compra'],
        compraGeneralFoto: ['agenda-compra'],
        compraPrecios: ['agenda-compra'],
        contrasenas: ['otros'],
        cartera: ['finanzas-cartera'],
        carteraBorradas: ['finanzas-cartera'],
        carteraOrdenEn: ['finanzas-cartera'],
        carteraVista: ['finanzas-cartera']
    };
    var FINANZAS_SUBSECCIONES = {
        categorias: ['finanzas-categorias', 'finanzas-operaciones',
            'finanzas-estadisticas', 'agenda-diario', 'agenda-habitos',
            'agenda-tareas'],
        operaciones: ['finanzas-operaciones', 'finanzas-estadisticas'],
        programados: ['finanzas-operaciones', 'finanzas-estadisticas'],
        enlacesPrivados: []
    };
    var CLAVES_SIN_REPINTADO = {
        fecha: true, version: true, __sp_fusion_v1: true,
        hubConfig: true, gymVisitado: true, activeTab: true
    };
    var seccionesSuciasDom = new Set();
    var seccionesSuciasMemoria = new Set();
    var clavesSuciasSerializar = new Set();
    var snapshotPendienteRepintado = null;
    var generacionSucias = 0;
    var repintadoProgramadoId = null;
    var repintadoProgramadoEsIdle = false;
    var repintadoEnCurso = null;
    var cargaDatosEnCurso = null;
    var cargaDatosRepetir = false;
    var aplicaEnCurso = false;
    var aplicaPendiente = null;
    var aplazamientosRepintado = 0;

    function cederHilo() {
        return new Promise(function (resolve) { setTimeout(resolve, 0); });
    }
    function ahoraMs() {
        return (window.performance && typeof performance.now === 'function')
            ? performance.now() : Date.now();
    }
    // Igualdad estructural profunda cediendo el hilo cada ~8 ms: sin
    // JSON.stringify del snapshot entero (varios MB síncronos = ANR).
    // Las cadenas grandes (data:) se comparan con === nativo, que
    // descarta por longitud antes de recorrer el contenido.
    async function igualesPorTrozos(a, b) {
        var pila = [[a, b]];
        var nodos = 0;
        var inicio = ahoraMs();
        while (pila.length) {
            var par = pila.pop();
            var x = par[0];
            var y = par[1];
            if (x === y) continue;
            if (!x || !y || typeof x !== 'object' || typeof y !== 'object') {
                return false;
            }
            var xEsArray = Array.isArray(x);
            if (xEsArray !== Array.isArray(y)) return false;
            var clavesX = Object.keys(x);
            var clavesY = Object.keys(y);
            if (clavesX.length !== clavesY.length) return false;
            for (var i = 0; i < clavesX.length; i += 1) {
                var clave = clavesX[i];
                if (!Object.prototype.hasOwnProperty.call(y, clave)) return false;
                pila.push([x[clave], y[clave]]);
            }
            nodos += 1;
            if (nodos >= 8192) {
                nodos = 0;
                if (ahoraMs() - inicio >= 8) {
                    await cederHilo();
                    inicio = ahoraMs();
                }
            }
        }
        return true;
    }
    // Claves de primer nivel que difieren (fecha no cuenta: se genera
    // en cada guardado). agendaData/finanzasData se afinan por subclave
    // para no repintar Cartera cuando solo cambió una tarea.
    async function clavesCambiadasSnapshot(previo, nuevo) {
        var resultado = {
            claves: new Set(), agendaSub: new Set(), finanzasSub: new Set()
        };
        var union = {};
        Object.keys(previo || {}).forEach(function (k) { union[k] = true; });
        Object.keys(nuevo || {}).forEach(function (k) { union[k] = true; });
        var claves = Object.keys(union);
        for (var i = 0; i < claves.length; i += 1) {
            var clave = claves[i];
            if (clave === 'fecha') continue;
            var antes = previo ? previo[clave] : undefined;
            var despues = nuevo ? nuevo[clave] : undefined;
            if (await igualesPorTrozos(antes, despues)) continue;
            resultado.claves.add(clave);
            if ((clave === 'agendaData' || clave === 'finanzasData') &&
                antes && despues && typeof antes === 'object' &&
                typeof despues === 'object' &&
                !Array.isArray(antes) && !Array.isArray(despues)) {
                var destino = clave === 'agendaData'
                    ? resultado.agendaSub : resultado.finanzasSub;
                var subUnion = {};
                Object.keys(antes).forEach(function (k) { subUnion[k] = true; });
                Object.keys(despues).forEach(function (k) { subUnion[k] = true; });
                var subClaves = Object.keys(subUnion);
                for (var j = 0; j < subClaves.length; j += 1) {
                    if (!(await igualesPorTrozos(
                        antes[subClaves[j]], despues[subClaves[j]]))) {
                        destino.add(subClaves[j]);
                    }
                }
            }
        }
        return resultado;
    }
    // JSON.stringify por trozos: mismo resultado exacto (orden de
    // claves, undefined omitido en objetos y null en arrays), pero
    // cediendo el hilo. Con normalizarHash reproduce el hash local
    // histórico (claves ordenadas, sin fecha raíz, data: por huella),
    // así los hashes guardados siguen siendo comparables.
    async function serializarJsonPorTrozos(valor, normalizarHash) {
        var trozos = [];
        var ancestros = new Set();
        var nodos = 0;
        var inicio = ahoraMs();
        // Pila de marcos: {v, clave, esRaiz, claves, idx, esArray, abierto}
        var pila = [{ v: valor, clave: '', esRaiz: true, abierto: false }];
        while (pila.length) {
            var marco = pila[pila.length - 1];
            if (!marco.abierto) {
                var v = marco.v;
                if (!normalizarHash && v && typeof v === 'object' &&
                    typeof v.toJSON === 'function') {
                    v = v.toJSON(marco.clave);
                    marco.v = v;
                }
                if (normalizarHash && isDataUrl(v)) {
                    trozos.push(JSON.stringify(stableDataUrlFingerprint(v)));
                    pila.pop();
                    continue;
                }
                if (!v || typeof v !== 'object') {
                    if (typeof v === 'bigint') {
                        throw new TypeError('Do not know how to serialize a BigInt');
                    }
                    trozos.push(JSON.stringify(v === undefined ? null : v));
                    pila.pop();
                    continue;
                }
                if (ancestros.has(v)) {
                    throw new TypeError('Converting circular structure to JSON');
                }
                ancestros.add(v);
                marco.abierto = true;
                marco.esArray = Array.isArray(v);
                marco.claves = marco.esArray ? null : Object.keys(v);
                if (normalizarHash && marco.claves) {
                    // Mismo orden que JSON.stringify del clon normalizado
                    // histórico: índices enteros numéricos primero y el
                    // resto ordenado alfabéticamente.
                    var enteras = marco.claves.filter(function (k) {
                        return /^(0|[1-9]\d*)$/.test(k) &&
                            Number(k) < 4294967295;
                    }).sort(function (x, y) { return Number(x) - Number(y); });
                    var resto = marco.claves.filter(function (k) {
                        return enteras.indexOf(k) === -1;
                    }).sort();
                    marco.claves = enteras.concat(resto);
                }
                marco.idx = 0;
                marco.primero = true;
                trozos.push(marco.esArray ? '[' : '{');
            }
            var total = marco.esArray ? marco.v.length : marco.claves.length;
            var avanzo = false;
            while (marco.idx < total) {
                var claveHijo;
                var hijo;
                if (marco.esArray) {
                    claveHijo = String(marco.idx);
                    hijo = marco.v[marco.idx];
                } else {
                    claveHijo = marco.claves[marco.idx];
                    if (normalizarHash && marco.esRaiz && claveHijo === 'fecha') {
                        marco.idx += 1;
                        continue;
                    }
                    hijo = marco.v[claveHijo];
                    if (hijo === undefined || typeof hijo === 'function' ||
                        typeof hijo === 'symbol') {
                        marco.idx += 1;
                        continue;
                    }
                }
                marco.idx += 1;
                if (!marco.primero) trozos.push(',');
                marco.primero = false;
                if (!marco.esArray) trozos.push(JSON.stringify(claveHijo) + ':');
                pila.push({
                    v: hijo, clave: claveHijo, esRaiz: false, abierto: false
                });
                avanzo = true;
                break;
            }
            if (!avanzo && marco.idx >= total) {
                trozos.push(marco.esArray ? ']' : '}');
                ancestros.delete(marco.v);
                pila.pop();
            }
            nodos += 1;
            if (nodos >= 8192) {
                nodos = 0;
                if (ahoraMs() - inicio >= 8) {
                    await cederHilo();
                    inicio = ahoraMs();
                }
            }
        }
        return trozos.join('');
    }
    // Cuenta referencias sbasset:// sin serializar: recorrer objetos
    // comprobando prefijos es órdenes de magnitud más barato que
    // stringify de varios MB, y cede el hilo igual que el diff.
    async function contarRefsSbasset(snapshot) {
        var total = 0;
        var pila = [snapshot];
        var nodos = 0;
        var inicio = ahoraMs();
        while (pila.length) {
            var actual = pila.pop();
            if (typeof actual === 'string') {
                if (actual.indexOf(CONFIG.assetPrefix) === 0) total += 1;
                continue;
            }
            if (!actual || typeof actual !== 'object') continue;
            var valores = Array.isArray(actual)
                ? actual : Object.values(actual);
            for (var i = 0; i < valores.length; i += 1) {
                if (typeof valores[i] === 'string') {
                    if (valores[i].indexOf(CONFIG.assetPrefix) === 0) total += 1;
                } else if (valores[i] && typeof valores[i] === 'object') {
                    pila.push(valores[i]);
                }
            }
            nodos += 1;
            if (nodos >= 8192) {
                nodos = 0;
                if (ahoraMs() - inicio >= 8) {
                    await cederHilo();
                    inicio = ahoraMs();
                }
            }
        }
        return total;
    }
    function seccionActivaId() {
        var main = byId('main-app');
        if (main && main.style && main.style.display === 'none') return null;
        var activa = document.querySelector('.tab-content.active');
        return activa ? activa.id : null;
    }
    // Memoria global siempre al día aunque no se repinte: es lo que
    // leen notificaciones/recordatorios y lo que serializa guardarDatos
    // para agenda/finanzas/nutrición. Espejo de las asignaciones que
    // hace cargarDatos() para estas claves.
    function actualizarMemoriaSnapshot(snapshot) {
        if (!snapshot || typeof snapshot !== 'object') return;
        if (snapshot.__sp_fusion_v1 &&
            typeof snapshot.__sp_fusion_v1 === 'object') {
            window._spFusionMeta = snapshot.__sp_fusion_v1;
        }
        if (snapshot.hubConfig &&
            typeof window._hubSetConfig === 'function') {
            try { window._hubSetConfig(snapshot.hubConfig); } catch (e) {}
        }
        if (snapshot.finanzasData) {
            if (!window.finanzasData) {
                window.finanzasData = {
                    categorias: [], operaciones: [], programados: []
                };
            }
            if (Array.isArray(snapshot.finanzasData.operaciones)) {
                window.finanzasData.operaciones =
                    snapshot.finanzasData.operaciones;
            }
            if (Array.isArray(snapshot.finanzasData.categorias)) {
                window.finanzasData.categorias =
                    snapshot.finanzasData.categorias;
            }
            if (Array.isArray(snapshot.finanzasData.programados)) {
                window.finanzasData.programados =
                    snapshot.finanzasData.programados;
            }
            if (!Array.isArray(window.finanzasData.programados)) {
                window.finanzasData.programados = [];
            }
            if (snapshot.finanzasData.enlacesPrivados &&
                typeof snapshot.finanzasData.enlacesPrivados === 'object') {
                window.finanzasData.enlacesPrivados =
                    snapshot.finanzasData.enlacesPrivados;
            }
            if (typeof window._pintarEnlacesPrivados === 'function') {
                try { window._pintarEnlacesPrivados(); } catch (e) {}
            }
        }
        if (snapshot.nutricionData) {
            if (!window.nutricionData) {
                window.nutricionData = {
                    comidas: [], registrosPeso: [],
                    objetivos: { kcal: 2000, prot: 100, carbs: 250, grasas: 65 }
                };
            }
            if (Array.isArray(snapshot.nutricionData.comidas)) {
                window.nutricionData.comidas = snapshot.nutricionData.comidas;
            }
            if (Array.isArray(snapshot.nutricionData.registrosPeso)) {
                window.nutricionData.registrosPeso =
                    snapshot.nutricionData.registrosPeso;
            }
            if (snapshot.nutricionData.objetivos) {
                window.nutricionData.objetivos =
                    snapshot.nutricionData.objetivos;
            }
            if (typeof window._nutriActualizarBadge === 'function') {
                try { window._nutriActualizarBadge(); } catch (e) {}
            }
        }
        if (snapshot.agendaData) {
            if (!window.agendaData) {
                window.agendaData = {
                    habitos: [], tareasRecurrentes: [], tareas: []
                };
            }
            var agenda = snapshot.agendaData;
            if (Array.isArray(agenda.habitos)) {
                window.agendaData.habitos = agenda.habitos;
            }
            if (Array.isArray(agenda.tareasRecurrentes)) {
                window.agendaData.tareasRecurrentes = agenda.tareasRecurrentes;
            }
            if (Array.isArray(agenda.tareas)) {
                window.agendaData.tareas = agenda.tareas;
            }
            // Fusión por id de compra/supermercados, igual que
            // cargarDatos(): una copia sin ellos no borra los locales.
            ['compra', 'compraSupermercados'].forEach(function (clave) {
                if (!Array.isArray(agenda[clave])) return;
                var porId = {};
                (window.agendaData[clave] || []).forEach(function (x) {
                    if (x && x.id) porId[x.id] = x;
                });
                agenda[clave].forEach(function (x) {
                    if (x && x.id) porId[x.id] = x;
                });
                window.agendaData[clave] = Object.values(porId);
            });
            if (typeof agenda.compraGeneralFoto === 'string') {
                window.agendaData.compraGeneralFoto = agenda.compraGeneralFoto;
            }
            if (agenda.compraPrecios &&
                typeof agenda.compraPrecios === 'object' &&
                !Array.isArray(agenda.compraPrecios)) {
                window.agendaData.compraPrecios = agenda.compraPrecios;
            }
            if (Array.isArray(agenda.contrasenas)) {
                window.agendaData.contrasenas = agenda.contrasenas;
            }
            if (Array.isArray(agenda.cartera)) {
                window.agendaData.cartera = agenda.cartera;
            }
            if (Array.isArray(agenda.carteraBorradas)) {
                window.agendaData.carteraBorradas = agenda.carteraBorradas;
            }
            if (typeof agenda.carteraOrdenEn === 'number') {
                window.agendaData.carteraOrdenEn = agenda.carteraOrdenEn;
            }
            if (['horizontal', 'vertical', 'todas']
                .indexOf(agenda.carteraVista) !== -1) {
                window.agendaData.carteraVista = agenda.carteraVista;
            }
            if (Array.isArray(agenda.diarioOrden)) {
                window.agendaData.diarioOrden = agenda.diarioOrden;
            }
        }
        if (snapshot.horarioLaboral) {
            window._horarioLaboral = snapshot.horarioLaboral;
            try {
                localStorage.setItem('horarioLaboral',
                    JSON.stringify(window._horarioLaboral));
            } catch (e) {}
        }
        if (snapshot.gymSesionesHistorial &&
            typeof snapshot.gymSesionesHistorial === 'object') {
            window._gymSesionesHistorial = snapshot.gymSesionesHistorial;
        } else if (snapshot.gymCards &&
            typeof window._gymFechaKey === 'function') {
            if (!window._gymSesionesHistorial) window._gymSesionesHistorial = {};
            var hoyGym = window._gymFechaKey(0);
            if (!window._gymSesionesHistorial[hoyGym]) {
                window._gymSesionesHistorial[hoyGym] = {};
            }
            window._gymSesionesHistorial[hoyGym].cards = snapshot.gymCards;
        }
        if (snapshot.gymArchivados &&
            typeof snapshot.gymArchivados === 'object' &&
            !Array.isArray(snapshot.gymArchivados)) {
            window._gymArchivados = snapshot.gymArchivados;
        }
        if (snapshot.vidaLaboral && window._VL && window._VL.state) {
            window._VL.state.activas =
                snapshot.vidaLaboral.activas || { 0: true };
            window._VL.state.miniaturas =
                snapshot.vidaLaboral.miniaturas || {};
            if (snapshot.vidaLaboral.iconos) {
                window._VL.state.iconos = snapshot.vidaLaboral.iconos;
            }
        }
        if (snapshot.vivienda && Array.isArray(snapshot.vivienda.rooms360) &&
            snapshot.vivienda.rooms360.length > 0) {
            window.rooms360 = snapshot.vivienda.rooms360.map(function (room) {
                return {
                    texture: null, textureData: room.textureData,
                    name: room.name || 'Sin foto',
                    lon: room.lon || 0, lat: room.lat || 0
                };
            });
            window.currentRoomIndex = 0;
            window.needsVisor360Init = true;
        }
    }
    // Render parcial de una sección de memoria con las funciones que
    // ya usa la app al entrar/cambiar datos. Devuelve si pintó.
    function renderSeccionMemoria(id) {
        var pintado = false;
        function intentar(fn) {
            if (typeof fn !== 'function') return;
            try { fn(); pintado = true; } catch (e) {}
        }
        if (id === 'agenda-diario') {
            var diarioPintado = false;
            if (typeof window.renderDiario === 'function') {
                try { window.renderDiario(); diarioPintado = true; } catch (e) {}
            }
            if (diarioPintado) {
                pintado = true;
                // renderDiario también repinta hábitos y tareas.
                seccionesSuciasMemoria.delete('agenda-habitos');
                seccionesSuciasMemoria.delete('agenda-tareas');
            }
            intentar(window._renderCalendarioLaboral);
        } else if (id === 'agenda-habitos') {
            intentar(window.renderHabitosSection);
        } else if (id === 'agenda-tareas') {
            intentar(window.renderTareasSection);
        } else if (id === 'agenda-compra') {
            intentar(window.renderCompra);
        } else if (id === 'finanzas-cartera') {
            intentar(window.renderCartera);
        } else if (id === 'otros') {
            intentar(window.renderContrasenas);
        } else if (id === 'finanzas-categorias') {
            var tipo = window._catTipoActivo || 'ALL';
            if (typeof window.filtrarCategorias === 'function') {
                intentar(function () { window.filtrarCategorias(tipo); });
            }
            if (typeof window.catSwitchTipo === 'function') {
                intentar(function () {
                    window.catSwitchTipo(null, tipo, 'nueva');
                    window.catSwitchTipo(null, tipo, 'editar');
                });
            }
        } else if (id === 'finanzas-operaciones') {
            intentar(window.renderHistorialOperaciones);
        } else if (id === 'finanzas-estadisticas') {
            intentar(window.renderEstadisticas);
        } else if (id === 'fitness-nutricion') {
            intentar(window.renderNutricion);
        } else if (id === 'fitness-progreso') {
            intentar(window._renderMapaCalorEntrenos);
        } else if (id === 'ingresos') {
            intentar(window.renderVidaLaboral);
        }
        return pintado;
    }
    function marcarSeccionesSucias(cambios, snapshot) {
        if (!cambios.claves.size) return;
        generacionSucias += 1;
        snapshotPendienteRepintado = snapshot;
        cambios.claves.forEach(function (clave) {
            if (CLAVES_SIN_REPINTADO[clave]) return;
            if (clave === 'agendaData' || clave === 'finanzasData') {
                var mapa = clave === 'agendaData'
                    ? AGENDA_SUBSECCIONES : FINANZAS_SUBSECCIONES;
                var subs = clave === 'agendaData'
                    ? cambios.agendaSub : cambios.finanzasSub;
                var conocidas = false;
                subs.forEach(function (sub) {
                    if (mapa[sub]) {
                        conocidas = true;
                        mapa[sub].forEach(function (s) {
                            seccionesSuciasMemoria.add(s);
                        });
                    }
                });
                if (!conocidas) {
                    Object.keys(mapa).forEach(function (sub) {
                        mapa[sub].forEach(function (s) {
                            seccionesSuciasMemoria.add(s);
                        });
                    });
                }
                return;
            }
            if (CLAVE_SECCIONES_MEMORIA[clave]) {
                CLAVE_SECCIONES_MEMORIA[clave].forEach(function (s) {
                    seccionesSuciasMemoria.add(s);
                });
                return;
            }
            // DOM conocida o clave desconocida (puede afectar a todo):
            // sucia hasta repintar, y el serializador usa lo recibido.
            clavesSuciasSerializar.add(clave);
            var secciones = CLAVE_SECCIONES_DOM[clave] || TODAS_LAS_SECCIONES;
            secciones.forEach(function (s) { seccionesSuciasDom.add(s); });
        });
        if (!seccionesSuciasDom.size && !seccionesSuciasMemoria.size &&
            !clavesSuciasSerializar.size) {
            snapshotPendienteRepintado = null;
        }
    }
    function limpiarSucias() {
        seccionesSuciasDom.clear();
        seccionesSuciasMemoria.clear();
        clavesSuciasSerializar.clear();
        snapshotPendienteRepintado = null;
    }
    function cancelarRepintadoProgramado() {
        if (repintadoProgramadoId === null) return;
        if (repintadoProgramadoEsIdle &&
            typeof window.cancelIdleCallback === 'function') {
            window.cancelIdleCallback(repintadoProgramadoId);
        } else {
            clearTimeout(repintadoProgramadoId);
        }
        repintadoProgramadoId = null;
        aplazamientosRepintado = 0;
    }
    // Repintado total coalescido: una sola reconstrucción aunque la
    // pidan la recepción, la entrada en sección sucia y un guardado.
    function repintarTodoDesdeDb(motivo) {
        if (repintadoEnCurso) return repintadoEnCurso;
        cancelarRepintadoProgramado();
        var activaAntes = seccionActivaId();
        var scrollY = window.scrollY || 0;
        var main = document.querySelector('main');
        var scrollMain = main ? main.scrollTop : 0;
        // cargarDatos() restaura la pestaña inicial/de sesión al final:
        // si David ya navegó, quedarse en su sección, no saltar.
        var rutaInicial = window._rutaInicialTab;
        var preservarTab = false;
        try {
            preservarTab = !!(activaAntes &&
                sessionStorage.getItem('_lastTab') === activaAntes);
        } catch (e) {}
        if (preservarTab) window._rutaInicialTab = null;
        repintadoEnCurso = (async function () {
            try {
                if (typeof window.cargarDatos === 'function') {
                    await window.cargarDatos();
                }
                if (typeof window.calculate === 'function') {
                    try { window.calculate(); } catch (e) {}
                }
                // El repintado en idle no debe robar el scroll de lectura
                // (cargarDatos/showTab suben arriba al restaurar).
                if (motivo === 'idle' && preservarTab &&
                    seccionActivaId() === activaAntes) {
                    requestAnimationFrame(function () {
                        window.scrollTo(0, scrollY);
                        var mainAhora = document.querySelector('main');
                        if (mainAhora) mainAhora.scrollTop = scrollMain;
                    });
                }
            } finally {
                if (preservarTab) window._rutaInicialTab = rutaInicial;
                repintadoEnCurso = null;
            }
        })();
        return repintadoEnCurso;
    }
    function programarRepintadoIdle() {
        if (repintadoProgramadoId !== null || repintadoEnCurso) return;
        var ejecutar = function () {
            repintadoProgramadoId = null;
            // Tecleando en la sección visible: no reconstruir bajo los
            // dedos; se reintenta en idle (tope ~9 s, luego repinta).
            var activo = document.activeElement;
            var editando = activo && (activo.tagName === 'INPUT' ||
                activo.tagName === 'TEXTAREA' ||
                activo.tagName === 'SELECT' || activo.isContentEditable) &&
                activo.closest && activo.closest('.tab-content.active');
            if (editando && aplazamientosRepintado < 6) {
                aplazamientosRepintado += 1;
                programarRepintadoIdle();
                return;
            }
            aplazamientosRepintado = 0;
            repintarTodoDesdeDb('idle');
        };
        if (typeof window.requestIdleCallback === 'function') {
            repintadoProgramadoEsIdle = true;
            repintadoProgramadoId = window.requestIdleCallback(ejecutar,
                { timeout: 1500 });
        } else {
            repintadoProgramadoEsIdle = false;
            repintadoProgramadoId = setTimeout(ejecutar, 600);
        }
    }
    function limpiarUndoConservandoBase() {
        if (typeof window._limpiarHistorialUndo !== 'function') return;
        var base = null;
        try {
            if (typeof window._undoGetSnapshotActual === 'function') {
                base = window._undoGetSnapshotActual();
            }
            window._limpiarHistorialUndo();
            // La base de fusión se conserva: es el ancestro común que
            // permite guardar sin pisar lo recibido en secciones sucias.
            if (base && typeof window._undoSetSnapshotActual === 'function') {
                window._undoSetSnapshotActual(base);
            }
        } catch (e) {}
    }
    // Hooks de navegación/carga/serialización (idempotentes). Solo
    // envuelven funciones globales existentes; no cambian su contrato.
    function instalarHooksFluidez() {
        if (typeof window.showTab === 'function' &&
            !window.showTab.__syncSuciasHook) {
            var showTabOriginal = window.showTab;
            var showTabConSucias = function (id, button, origen) {
                var destino = id;
                if (window._seccionOculta && window._seccionOculta(id)) {
                    destino = window._tabVisible
                        ? window._tabVisible(id) : 'reformas';
                }
                var resultado = showTabOriginal.apply(this, arguments);
                // Al entrar: memoria se repinta al momento; DOM sucia
                // dispara la reconstrucción ya (sin esperar a idle).
                if (seccionesSuciasDom.has(destino)) {
                    if (!cargaDatosEnCurso && !repintadoEnCurso) {
                        repintarTodoDesdeDb('entrar-seccion');
                    }
                } else if (seccionesSuciasMemoria.has(destino)) {
                    if (renderSeccionMemoria(destino)) {
                        seccionesSuciasMemoria.delete(destino);
                    }
                }
                return resultado;
            };
            showTabConSucias.__syncSuciasHook = true;
            window.showTab = showTabConSucias;
        }
        if (typeof window.cargarDatos === 'function' &&
            !window.cargarDatos.__syncCoalesceHook) {
            var cargarOriginal = window.cargarDatos;
            var cargarCoalescido = function () {
                // Deshacer trae su propio snapshot: nunca coalescerlo.
                if (cargaDatosEnCurso && !window._undoSnapshotPendiente) {
                    cargaDatosRepetir = true;
                    return cargaDatosEnCurso;
                }
                var generacionAlEmpezar = generacionSucias;
                var self = this;
                var args = arguments;
                cargaDatosEnCurso = (async function () {
                    try {
                        return await cargarOriginal.apply(self, args);
                    } finally {
                        cargaDatosEnCurso = null;
                        // DOM reconstruido desde DB: ya no hay sucias,
                        // salvo que llegara otra recepción en medio.
                        if (generacionAlEmpezar === generacionSucias) {
                            limpiarSucias();
                        }
                        if (cargaDatosRepetir) {
                            cargaDatosRepetir = false;
                            cargarCoalescido();
                        }
                    }
                })();
                return cargaDatosEnCurso;
            };
            cargarCoalescido.__syncCoalesceHook = true;
            window.cargarDatos = cargarCoalescido;
        }
        if (typeof window._serializarDatos === 'function' &&
            !window._serializarDatos.__syncSuciasHook) {
            var serializarOriginal = window._serializarDatos;
            var serializarConSucias = function () {
                var datos = serializarOriginal.apply(this, arguments);
                if (datos && clavesSuciasSerializar.size &&
                    snapshotPendienteRepintado) {
                    clavesSuciasSerializar.forEach(function (clave) {
                        if (Object.prototype.hasOwnProperty.call(
                            snapshotPendienteRepintado, clave)) {
                            datos[clave] = snapshotPendienteRepintado[clave];
                        } else {
                            delete datos[clave];
                        }
                    });
                }
                return datos;
            };
            serializarConSucias.__syncSuciasHook = true;
            window._serializarDatos = serializarConSucias;
        }
    }
    async function aplicarSnapshotLocallyInterno(snapshot, previoConocido) {
        instalarHooksFluidez();
        var base = null;
        try {
            if (typeof window._undoGetSnapshotActual === 'function') {
                base = window._undoGetSnapshotActual();
            }
        } catch (e) {}
        // Previo ya leído por el llamante (fusión) si lo hay: no se
        // vuelve a deserializar el snapshot entero desde IndexedDB.
        var previo = previoConocido || null;
        if (!previo) {
            try { previo = await readLocalSnapshotFromDb(); } catch (e) {}
        }
        var viaSegura = !!(window._sesionConfirmada && base &&
            typeof base === 'object' && Object.keys(base).length > 0 &&
            hasUsableSnapshot(previo) && hasUsableSnapshot(snapshot) &&
            typeof window.cargarDatos === 'function');
        var cambios = null;
        if (viaSegura) {
            try {
                cambios = await clavesCambiadasSnapshot(previo, snapshot);
            } catch (e) {
                viaSegura = false;
            }
        }
        await writeLocalSnapshotToDb(snapshot);
        actualizarMemoriaSnapshot(snapshot);
        if (!viaSegura) {
            // Arranque / sin base / snapshot no utilizable: como antes.
            if (typeof window.cargarDatos === 'function') {
                await repintarTodoDesdeDb('completo');
            }
            limpiarUndoConservandoBase();
        } else {
            marcarSeccionesSucias(cambios, snapshot);
            var activa = seccionActivaId();
            if (activa && seccionesSuciasMemoria.has(activa) &&
                !seccionesSuciasDom.has(activa)) {
                if (renderSeccionMemoria(activa)) {
                    seccionesSuciasMemoria.delete(activa);
                }
            }
            if (activa && seccionesSuciasDom.has(activa)) {
                programarRepintadoIdle();
            }
            limpiarUndoConservandoBase();
        }
        // Avisar a quien dependa de los datos recién aplicados (p. ej.
        // reprogramar notificaciones de agenda en la APK, que lee
        // agendaData ya actualizado en memoria). Igual que antes.
        try {
            document.dispatchEvent(
                new CustomEvent('seniorplazapp:datos-sync-aplicados'));
        } catch (error) {
        }
    }
    // Aplica coalesciendo: si llega otro snapshot mientras se aplica
    // uno, solo se procesa el último encolado (las recepciones en
    // ráfaga no reconstruyen ni difieren N veces).
    function applySnapshotLocally(snapshot, previoConocido) {
        return new Promise(function (resolve, reject) {
            if (aplicaEnCurso) {
                if (aplicaPendiente) {
                    aplicaPendiente.snapshot = snapshot;
                    aplicaPendiente.previo = previoConocido;
                    aplicaPendiente.resolvers.push(
                        { resolve: resolve, reject: reject });
                } else {
                    aplicaPendiente = {
                        snapshot: snapshot, previo: previoConocido,
                        resolvers: [{ resolve: resolve, reject: reject }]
                    };
                }
                return;
            }
            aplicaEnCurso = true;
            (async function () {
                var actual = {
                    snapshot: snapshot, previo: previoConocido,
                    resolvers: [{ resolve: resolve, reject: reject }]
                };
                while (actual) {
                    try {
                        await aplicarSnapshotLocallyInterno(actual.snapshot, actual.previo);
                        actual.resolvers.forEach(function (r) { r.resolve(); });
                    } catch (error) {
                        actual.resolvers.forEach(function (r) {
                            r.reject(error);
                        });
                    }
                    actual = aplicaPendiente;
                    aplicaPendiente = null;
                }
                aplicaEnCurso = false;
            })();
        });
    }
    window._cloudSyncFluidez = {
        seccionesSucias: function () {
            return {
                dom: Array.from(seccionesSuciasDom),
                memoria: Array.from(seccionesSuciasMemoria),
                claves: Array.from(clavesSuciasSerializar)
            };
        },
        repintarPendiente: function () {
            return repintarTodoDesdeDb('manual');
        }
    };

    async function sha256HexFromBytes(bytes) {
        if (window.crypto && window.crypto.subtle) {
            const digest = await window.crypto.subtle.digest('SHA-256', bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
            return Array.from(new Uint8Array(digest)).map(function (part) {
                return part.toString(16).padStart(2, '0');
            }).join('');
        }

        let hash = 0;
        for (let index = 0; index < bytes.length; index += 1) {
            hash = ((hash << 5) - hash + bytes[index]) | 0;
        }
        return 'fallback-' + Math.abs(hash).toString(16);
    }

    async function sha256HexFromText(text) {
        const bytes = new TextEncoder().encode(text);
        return sha256HexFromBytes(bytes);
    }

    function stableDataUrlFingerprint(value) {
        const raw = String(value || '');
        return '__dataurl__:' + raw.length + ':' + raw.slice(0, 48) + ':' + raw.slice(-32);
    }

    async function computeLocalSnapshotHash(snapshot) {
        // Mismo hash histórico, sin clonar ni stringify síncrono del
        // snapshot entero (ver serializarJsonPorTrozos).
        return sha256HexFromText(
            await serializarJsonPorTrozos(snapshot, true));
    }

    function isDataUrl(value) {
        return typeof value === 'string' && /^data:[^,]*;base64,/i.test(value);
    }

    function mimeToExtension(mime) {
        const value = String(mime || '').toLowerCase();
        if (value === 'image/jpeg') return 'jpg';
        if (value === 'image/svg+xml') return 'svg';
        if (value === 'application/pdf') return 'pdf';
        if (value === 'text/csv') return 'csv';
        const compact = value.split('/')[1] || 'bin';
        return compact.split('+')[0].replace(/[^a-z0-9]/g, '') || 'bin';
    }

    function dataUrlToParts(dataUrl) {
        const match = String(dataUrl).match(/^data:([^;,]+)(?:;[^,]*)?;base64,(.+)$/i);
        if (!match) throw new Error('Formato de archivo no compatible para la nube.');
        const mime = match[1].toLowerCase();
        const base64 = match[2];
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index += 1) {
            bytes[index] = binary.charCodeAt(index);
        }
        return {
            mime: mime,
            bytes: bytes,
            extension: mimeToExtension(mime)
        };
    }

    function arrayBufferToDataUrl(buffer, mime) {
        const bytes = new Uint8Array(buffer);
        const chunkSize = 0x8000;
        let binary = '';
        for (let index = 0; index < bytes.length; index += chunkSize) {
            binary += String.fromCharCode.apply(null, bytes.subarray(index, index + chunkSize));
        }
        return 'data:' + mime + ';base64,' + btoa(binary);
    }

    function makeAssetRef(path, mime) {
        return CONFIG.assetPrefix + encodeURIComponent(path) + '|' + encodeURIComponent(mime || 'application/octet-stream');
    }

    function parseAssetRef(ref) {
        if (typeof ref !== 'string' || ref.indexOf(CONFIG.assetPrefix) !== 0) return null;
        let resto = ref.slice(CONFIG.assetPrefix.length);
        // Referencias que pasaron por HTML/CSS pueden traer el separador
        // codificado (%7C) o doble codificacion de la ruta.
        const parts = resto.split(/\||%7C/i);
        const dec = function (v) {
            let out = String(v || '');
            for (let i = 0; i < 2; i += 1) {
                try { const d = decodeURIComponent(out); if (d === out) break; out = d; }
                catch (e) { break; }
            }
            return out;
        };
        return {
            path: dec(parts[0]).replace(/^\/+/, ''),
            mime: dec(parts[1] || 'application/octet-stream')
        };
    }

    // Sesion lista de verdad antes de pedir al bucket privado.
    // Causa de que PC/APK siguieran con fotos rotas y la web movil no:
    // cada superficie tiene su propio almacenamiento. En la web movil el
    // snapshot local ya trae las fotos re-embebidas como data: (no necesita
    // resolver nada); en PC/APK el snapshot trae referencias sbasset:// y
    // descargarlas exige sesion valida EN ESA superficie. El codigo anterior
    // devolvia activeSession tal cual aunque el access_token hubiera
    // caducado (1 h), y solo refrescaba si getSession devolvia null: con el
    // token caducado, cliente, REST y URL firmada recibian 401 en bucle y
    // quedaba el icono roto. Ahora: se comprueba expires_at, se refresca si
    // caduco o si una descarga recibe 401, y si no hay sesion se avisa.
    function sesionValida(sesion) {
        return !!(sesion && sesion.access_token &&
            (!sesion.expires_at || sesion.expires_at * 1000 > Date.now() + 30000));
    }
    let sesionComprobada = false;
    // Single-flight: todas las fotos piden sesion a la vez al pintar.
    // Sin esto, con el access_token caducado cada foto lanzaba su propio
    // refreshSession() concurrente con el mismo refresh token; Supabase
    // lo trata como reutilizacion y puede revocar la sesion entera, y
    // entonces ninguna foto sbasset vuelve a cargar (huecos vacios).
    let sesionEnCurso = null;
    let sesionForzadaEnCurso = null;
    function sesionLista(forzarRefresco) {
        if (sesionEnCurso) {
            if (!forzarRefresco) return sesionEnCurso;
            if (!sesionForzadaEnCurso) {
                sesionForzadaEnCurso = sesionEnCurso
                    .then(function () { return sesionLista(true); })
                    .finally(function () { sesionForzadaEnCurso = null; });
            }
            return sesionForzadaEnCurso;
        }
        sesionEnCurso = sesionListaInterna(forzarRefresco).finally(function () {
            sesionEnCurso = null;
        });
        return sesionEnCurso;
    }
    // Sesion guardada por supabase-js en localStorage, leida sin pasar
    // por client.auth: getSession()/refreshSession() se serializan con
    // un lock (Web Locks entre pestanas) y si ese lock queda retenido
    // por otra pestana o por el propio callback de login, toda foto
    // sbasset espera en cola y queda oculta aunque David ya inicio
    // sesion (web PC 2026-12-15, APK bien porque trae data: embebido).
    // El token guardado basta para descargar del bucket por REST.
    function sesionGuardada() {
        try {
            for (let i = 0; i < localStorage.length; i += 1) {
                const k = localStorage.key(i);
                if (!k || !/^sb-.*-auth-token$/.test(k)) continue;
                const raw = JSON.parse(localStorage.getItem(k) || 'null');
                const ses = raw && (raw.access_token ? raw : (raw.currentSession || raw.session));
                if (ses && ses.access_token) return { clave: k, sesion: ses };
            }
        } catch (e) {}
        return null;
    }
    async function refrescarPorRest(guardada) {
        const rt = guardada && guardada.sesion && guardada.sesion.refresh_token;
        if (!rt) return null;
        const resp = await fetchConTimeout(CONFIG.supabaseUrl + '/auth/v1/token?grant_type=refresh_token', {
            method: 'POST',
            headers: { apikey: CONFIG.publishableKey, 'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh_token: rt })
        }, 10000);
        if (!resp.ok) return null;
        const ses = await resp.json();
        if (!sesionValida(ses)) return null;
        try { localStorage.setItem(guardada.clave, JSON.stringify(ses)); } catch (e) {}
        return ses;
    }
    async function sesionListaInterna(forzarRefresco) {
        if (!forzarRefresco && sesionValida(activeSession)) { sesionComprobada = true; return activeSession; }
        const guardada = sesionGuardada();
        if (!forzarRefresco && guardada && sesionValida(guardada.sesion)) {
            activeSession = guardada.sesion;
            activeUser = guardada.sesion.user || activeUser;
            sesionComprobada = true; ocultarAvisoSesionFotos();
            return activeSession;
        }
        if (guardada && guardada.sesion.refresh_token) {
            try {
                const ses = await refrescarPorRest(guardada);
                if (ses) {
                    activeSession = ses; activeUser = ses.user || activeUser;
                    sesionComprobada = true; ocultarAvisoSesionFotos();
                    return activeSession;
                }
            } catch (e) { /* se intenta con el cliente */ }
        }
        await ensureSupabaseLibrary();
        const client = getSupabaseClient();
        if (!client) throw new Error('Supabase no disponible');
        const conTimeout = function (promesa, ms) {
            return Promise.race([promesa, new Promise(function (_, rej) {
                setTimeout(function () { rej(new Error('timeout sesion')); }, ms);
            })]);
        };
        if (!forzarRefresco) {
            try {
                const r = await conTimeout(client.auth.getSession(), 8000);
                if (r && r.data && sesionValida(r.data.session)) {
                    activeSession = r.data.session; activeUser = r.data.session.user || activeUser;
                    sesionComprobada = true; return activeSession;
                }
            } catch (e) { /* se intenta refrescar */ }
        }
        try {
            const r2 = await conTimeout(client.auth.refreshSession(), 8000);
            if (r2 && r2.data && sesionValida(r2.data.session)) {
                activeSession = r2.data.session; activeUser = r2.data.session.user || activeUser;
                sesionComprobada = true; ocultarAvisoSesionFotos(); return activeSession;
            }
            if (r2 && r2.error && /invalid|expired|not found|revoked/i.test(String(r2.error.message || ''))) {
                activeSession = null; activeUser = null; renderMeta();
            }
        } catch (e) { /* sin sesion o sin red */ }
        sesionComprobada = true;
        return null;
    }

    // Sin aviso visible de fotos/copia (pedido por David 2026-12-14):
    // las fotos rotas se ocultan y el resolvedor sigue reintentando.
    function mostrarAvisoFotos() {}
    function mostrarAvisoSesionFotos() {}
    function ocultarAvisoSesionFotos() {
        const aviso = document.getElementById('sbasset-login-aviso');
        if (aviso) aviso.remove();
    }

    // Transforma valores hoja (data: grandes al subir, sbasset:// al
    // bajar) con concurrencia limitada y deduplicando valores
    // repetidos. Antes el recorrido era en serie: N archivos grandes
    // eran N subidas/descargas una detras de otra en cada sync.
    async function transformarValores(snapshot, debeTransformar, transformar) {
        // Escaneo previo sin clonar: si no hay nada que transformar
        // (caso normal al subir: ningun data: grande nuevo), se evita
        // clonar el snapshot entero (~10 MB) en cada subida.
        const pilaEscaneo = [snapshot];
        let hayTransformables = false;
        while (pilaEscaneo.length && !hayTransformables) {
            const actualEscaneo = pilaEscaneo.pop();
            if (!actualEscaneo || typeof actualEscaneo !== 'object') continue;
            const valores = Array.isArray(actualEscaneo)
                ? actualEscaneo : Object.values(actualEscaneo);
            for (let i = 0; i < valores.length; i += 1) {
                if (debeTransformar(valores[i])) { hayTransformables = true; break; }
                if (valores[i] && typeof valores[i] === 'object') {
                    pilaEscaneo.push(valores[i]);
                }
            }
        }
        if (!hayTransformables) return snapshot;
        const clon = (typeof structuredClone === 'function')
            ? structuredClone(snapshot)
            : JSON.parse(JSON.stringify(snapshot));
        const tareas = [];
        const pila = [clon];
        while (pila.length) {
            const actual = pila.pop();
            if (!actual || typeof actual !== 'object') continue;
            const entradas = Array.isArray(actual)
                ? actual.map(function (v, i) { return [i, v]; })
                : Object.entries(actual);
            for (let i = 0; i < entradas.length; i += 1) {
                const clave = entradas[i][0];
                const valor = entradas[i][1];
                if (debeTransformar(valor)) {
                    tareas.push({ padre: actual, clave: clave, valor: valor });
                } else if (valor && typeof valor === 'object') {
                    pila.push(valor);
                }
            }
        }
        if (!tareas.length) return clon;
        const unicos = Array.from(new Set(tareas.map(function (t) { return t.valor; })));
        const resultados = new Map();
        let indice = 0;
        async function trabajador() {
            while (indice < unicos.length) {
                const valor = unicos[indice];
                indice += 1;
                resultados.set(valor, await transformar(valor));
            }
        }
        const trabajadores = [];
        for (let i = 0; i < Math.min(4, unicos.length); i += 1) trabajadores.push(trabajador());
        await Promise.all(trabajadores);
        tareas.forEach(function (t) { t.padre[t.clave] = resultados.get(t.valor); });
        return clon;
    }

    function huellaDataUrl(value) {
        const raw = String(value || '');
        return raw.length + ':' + raw.slice(0, 256) + ':' + raw.slice(-256);
    }
    function refPorHuella(userId, dataUrl) {
        try {
            const mapa = JSON.parse(safeStorageGet(CONFIG.assetFingerprintKey, '{}')) || {};
            return mapa[userId + '|' + huellaDataUrl(dataUrl)] || '';
        } catch (e) { return ''; }
    }
    function recordarHuella(userId, dataUrl, ref) {
        try {
            const mapa = JSON.parse(safeStorageGet(CONFIG.assetFingerprintKey, '{}')) || {};
            mapa[userId + '|' + huellaDataUrl(dataUrl)] = ref;
            const claves = Object.keys(mapa);
            while (claves.length > 600) delete mapa[claves.shift()];
            safeStorageSet(CONFIG.assetFingerprintKey, JSON.stringify(mapa));
        } catch (e) {}
    }
    // Referencia sbasset:// determinista sin depender de la cache
    // de huellas: mismo path que construye la subida
    // (userId/sha256-de-los-bytes.ext). Solo calcula, no sube nada;
    // se usa para reconocer una parte remota confirmada aunque la
    // cache local no exista (reinstalacion, limpieza, otra
    // superficie). La reutilizacion sigue exigiendo hash exacto
    // de la parte entera, asi que no puede pisar cambios web.
    async function refDeterministaDataUrl(userId, dataUrl) {
        if (!userId) return '';
        var refHuella = refPorHuella(userId, dataUrl);
        if (refHuella) return refHuella;
        try {
            var partes = dataUrlToParts(dataUrl);
            var hash = await sha256HexFromBytes(partes.bytes);
            if (!hash || hash.indexOf('fallback-') === 0) return '';
            var ref = makeAssetRef(
                userId + '/' + hash + '.' + partes.extension, partes.mime);
            recordarHuella(userId, dataUrl, ref);
            return ref;
        } catch (e) { return ''; }
    }
    async function uploadDataUrlAndGetRef(dataUrl, userId) {
        // Asset grande ya verificado en sesiones anteriores: ni
        // decodificar ni hashear megabytes otra vez en cada subida.
        const refHuella = refPorHuella(userId, dataUrl);
        if (refHuella) return refHuella;
        const parts = dataUrlToParts(dataUrl);
        const assetHash = await sha256HexFromBytes(parts.bytes);
        const cacheKey = userId + '|' + assetHash + '|' + parts.mime;
        if (uploadCache.has(cacheKey)) {
            recordarHuella(userId, dataUrl, uploadCache.get(cacheKey));
            return uploadCache.get(cacheKey);
        }
        const refPersistente = cargarCacheAssets()[cacheKey];
        if (refPersistente) {
            uploadCache.set(cacheKey, refPersistente);
            recordarHuella(userId, dataUrl, refPersistente);
            return refPersistente;
        }

        const path = userId + '/' + assetHash + '.' + parts.extension;
        const ref = makeAssetRef(path, parts.mime);

        const client = getSupabaseClient();
        const result = await llamadaConReintentosRed(function () {
            return client.storage.from(CONFIG.assetBucket).upload(path, parts.bytes, {
                contentType: parts.mime,
                cacheControl: '3600',
                upsert: true
            });
        });

        if (result.error && !/duplicate|already exists|exists/i.test(String(result.error.message || ''))) {
            throw result.error;
        }
        // Verificar que el objeto existe de verdad antes de dejar la
        // referencia en la nube: una ref a un asset no subido deja las
        // fotos vacias en el resto de superficies (APK -> web).
        const listado = await llamadaConReintentosRed(function () {
            return client.storage.from(CONFIG.assetBucket)
                .list(userId, { search: assetHash });
        });
        const existe = !listado.error && Array.isArray(listado.data) &&
            listado.data.some(function (o) { return o && o.name === assetHash + '.' + parts.extension; });
        if (!existe) {
            throw new Error('Asset no verificado en bucket ' + CONFIG.assetBucket);
        }
        recordarAssetVerificado(userId, assetHash, parts.mime, ref);
            recordarHuella(userId, dataUrl, ref);
        return ref;
    }

    const descargasEnCurso = new Map();
    function fetchConTimeout(url, opciones, ms) {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const opts = Object.assign({}, opciones || {});
        if (ctrl) {
            opts.signal = ctrl.signal;
            setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, ms || 12000);
        }
        return fetch(url, opts);
    }

    // Descarga de objetos Storage en trozos Range de 32 KB.
    // En los navegadores de David, bajar de una vez una parte de
    // ~274 KB cortaba con Failed to fetch en las tres vias antiguas,
    // aunque REST/CORS respondian. Ademas la via REST usaba
    // /object/<bucket>/ (la que usa el SDK) en vez del endpoint
    // explicito /object/authenticated/<bucket>/. Ahora cada trozo
    // se reintenta y se reanuda desde el offset ya recibido; si el
    // servidor ignora Range y devuelve 200 entero, tambien vale.
    // Compatibilidad total: las partes .gz ya guardadas no cambian.
    const TAMANO_TROZO_STORAGE = 32768;
    function rutaStorageCodificada(path) {
        return String(path || '').split('/').map(encodeURIComponent).join('/');
    }
    function parseContentRange(valor) {
        var m = /^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i.exec(String(valor || '').trim());
        if (!m) return null;
        return { inicio: Number(m[1]), fin: Number(m[2]),
            total: m[3] === '*' ? null : Number(m[3]) };
    }
    async function pedirTrozoStorage(url, headers, inicio, fin) {
        var resp = await fetchConTimeout(url, {
            headers: Object.assign({}, headers || {}, {
                Range: 'bytes=' + inicio + '-' + fin
            }),
            cache: 'no-store'
        }, 30000);
        if (resp.status === 416) {
            var cr416 = parseContentRange(
                resp.headers && resp.headers.get
                    ? (resp.headers.get('content-range') || '').replace('bytes */', 'bytes 0-0/')
                    : '');
            var e416 = new Error('Storage HTTP 416');
            e416.status = 416;
            e416.total = cr416 ? cr416.total : null;
            throw e416;
        }
        if (!resp.ok) {
            var detalle = '';
            try { detalle = (await resp.text()).slice(0, 120); } catch (e) {}
            var error = new Error('Storage HTTP ' + resp.status +
                (detalle ? ' ' + detalle : ''));
            error.status = resp.status;
            throw error;
        }
        var bytes = new Uint8Array(await resp.arrayBuffer());
        var rango = parseContentRange(resp.headers && resp.headers.get
            ? resp.headers.get('content-range') : '');
        return { bytes: bytes, status: resp.status, rango: rango };
    }
    async function crearUrlFirmadaStorage(path) {
        var sesion = await sesionLista();
        if (!sesion || !sesion.access_token) throw new Error('Sesion cloud no disponible');
        var url = CONFIG.supabaseUrl + '/storage/v1/object/sign/' +
            CONFIG.assetBucket + '/' + rutaStorageCodificada(path);
        async function firmar(token) {
            return fetchConTimeout(url, {
                method: 'POST',
                headers: { apikey: CONFIG.publishableKey,
                    Authorization: 'Bearer ' + token,
                    'Content-Type': 'application/json' },
                body: JSON.stringify({ expiresIn: 3600 }),
                cache: 'no-store'
            }, 20000);
        }
        var resp = await firmar(sesion.access_token);
        if (resp.status === 401 || resp.status === 403) {
            var renovada = await sesionLista(true);
            if (renovada && renovada.access_token &&
                renovada.access_token !== sesion.access_token) {
                resp = await firmar(renovada.access_token);
            }
        }
        if (!resp.ok) {
            var error = new Error('Storage HTTP ' + resp.status);
            error.status = resp.status;
            throw error;
        }
        var datos = await resp.json();
        var firmada = datos && (datos.signedURL || datos.signedUrl);
        if (!firmada) throw new Error('Supabase no devolvio URL firmada');
        return CONFIG.supabaseUrl + '/storage/v1' +
            (firmada.charAt(0) === '/' ? firmada : '/' + firmada);
    }
    async function descargarObjetoStorage(path, opciones) {
        var opts = opciones || {};
        var esperado = Number(opts.bytesEsperados || 0) || null;
        var trozos = [];
        var recibido = 0;
        var total = esperado;
        var urlFirmada = null;
        var ultimoError = null;
        function avisarTrozo() {
            if (typeof opts.onTrozo === 'function') {
                try { opts.onTrozo(recibido, total); } catch (e) {}
            }
        }
        async function trozoAutenticado(inicio, fin) {
            var sesion = await sesionLista();
            if (!sesion || !sesion.access_token) throw new Error('Sesion cloud no disponible');
            var url = CONFIG.supabaseUrl + '/storage/v1/object/authenticated/' +
                CONFIG.assetBucket + '/' + rutaStorageCodificada(path);
            try {
                return await pedirTrozoStorage(url, {
                    apikey: CONFIG.publishableKey,
                    Authorization: 'Bearer ' + sesion.access_token
                }, inicio, fin);
            } catch (error) {
                if (!error || (error.status !== 401 && error.status !== 403)) throw error;
                var renovada = await sesionLista(true);
                if (!renovada || !renovada.access_token ||
                    renovada.access_token === sesion.access_token) throw error;
                return pedirTrozoStorage(url, {
                    apikey: CONFIG.publishableKey,
                    Authorization: 'Bearer ' + renovada.access_token
                }, inicio, fin);
            }
        }
        // Via nativa APK: CapacitorHttp directo, sin pasar por el
        // fetch parcheado del WebView (la via que muere con Failed
        // to fetch en el GET de Storage). Range 32 KB sobre el
        // endpoint autenticado; el llamante verifica longitud y
        // hash de la parte antes de aceptarla.
        function bytesDesdeNativo(datos) {
            if (!datos) return new Uint8Array(0);
            if (datos instanceof ArrayBuffer) return new Uint8Array(datos);
            if (ArrayBuffer.isView(datos)) {
                return new Uint8Array(datos.buffer, datos.byteOffset,
                    datos.byteLength);
            }
            if (typeof datos === 'string') {
                var binario = atob(datos);
                var salida = new Uint8Array(binario.length);
                for (var i = 0; i < binario.length; i++) {
                    salida[i] = binario.charCodeAt(i);
                }
                return salida;
            }
            if (typeof datos === 'object' && datos.data) {
                return bytesDesdeNativo(datos.data);
            }
            return new Uint8Array(0);
        }
        async function trozoNativo(inicio, fin) {
            var http = pluginCapacitor('CapacitorHttp');
            if (!http || typeof http.request !== 'function') {
                throw new Error('CapacitorHttp no disponible');
            }
            var sesion = await sesionLista();
            if (!sesion || !sesion.access_token) {
                throw new Error('Sesion cloud no disponible');
            }
            var url = CONFIG.supabaseUrl +
                '/storage/v1/object/authenticated/' +
                CONFIG.assetBucket + '/' + rutaStorageCodificada(path);
            async function pedir(token) {
                var resp = await http.request({
                    url: url, method: 'GET',
                    headers: { apikey: CONFIG.publishableKey,
                        Authorization: 'Bearer ' + token,
                        Range: 'bytes=' + inicio + '-' + fin },
                    responseType: 'arraybuffer',
                    connectTimeout: 15000, readTimeout: 30000
                });
                var cabeceras = resp.headers || {};
                var rangoTexto = '';
                Object.keys(cabeceras).forEach(function (k) {
                    if (k.toLowerCase() === 'content-range') {
                        rangoTexto = cabeceras[k];
                    }
                });
                if (resp.status === 416) {
                    var cr416 = parseContentRange(
                        String(rangoTexto || '').replace(
                            'bytes */', 'bytes 0-0/'));
                    var e416 = new Error('Storage HTTP 416');
                    e416.status = 416;
                    e416.total = cr416 ? cr416.total : null;
                    throw e416;
                }
                if (resp.status < 200 || resp.status >= 300) {
                    var error = new Error('Storage HTTP ' + resp.status);
                    error.status = resp.status;
                    throw error;
                }
                return { bytes: bytesDesdeNativo(resp.data),
                    status: resp.status,
                    rango: parseContentRange(rangoTexto) };
            }
            try {
                return await pedir(sesion.access_token);
            } catch (error) {
                if (!error || (error.status !== 401 &&
                    error.status !== 403)) throw error;
                var renovada = await sesionLista(true);
                if (!renovada || !renovada.access_token ||
                    renovada.access_token === sesion.access_token) {
                    throw error;
                }
                return pedir(renovada.access_token);
            }
        }
        async function trozoFirmado(inicio, fin) {
            if (!urlFirmada) urlFirmada = await crearUrlFirmadaStorage(path);
            return pedirTrozoStorage(urlFirmada, {}, inicio, fin);
        }
        // Descarga firmada ENTERA sin Range ni cabeceras propias:
        // peticion simple, sin preflight CORS. En el WebView de la
        // APK (origen localhost) las peticiones con Range y
        // Authorization pueden morir en el preflight con Failed to
        // fetch aunque el objeto exista; la URL firmada sin
        // cabeceras es la via que no depende de eso. Se lee por
        // stream y solo se acepta si llega el total esperado.
        async function firmadoEntero() {
            if (!urlFirmada) urlFirmada = await crearUrlFirmadaStorage(path);
            var resp = await fetchConTimeout(urlFirmada, {
                cache: 'no-store', credentials: 'omit'
            }, 60000);
            if (!resp.ok) {
                var error = new Error('Storage HTTP ' + resp.status);
                error.status = resp.status;
                throw error;
            }
            if (!resp.body || !resp.body.getReader) {
                return new Uint8Array(await resp.arrayBuffer());
            }
            var lector = resp.body.getReader();
            var trozosEnteros = [];
            var recibidosEnteros = 0;
            while (true) {
                var lectura = await lector.read();
                if (lectura.done) break;
                if (lectura.value && lectura.value.length) {
                    trozosEnteros.push(lectura.value);
                    recibidosEnteros += lectura.value.length;
                }
            }
            var salidaEntera = new Uint8Array(recibidosEnteros);
            var desplazamientoEntero = 0;
            trozosEnteros.forEach(function (trozo) {
                salidaEntera.set(trozo, desplazamientoEntero);
                desplazamientoEntero += trozo.length;
            });
            return salidaEntera;
        }
        while (total === null || recibido < total) {
            var inicio = recibido;
            var fin = inicio + TAMANO_TROZO_STORAGE - 1;
            if (total !== null) fin = Math.min(fin, total - 1);
            var resultado = null;
            if (esNativoCapacitor()) {
                try {
                    resultado = await llamadaConReintentosRed(function () {
                        return trozoNativo(inicio, fin);
                    }, 3);
                } catch (errorNativo) {
                    ultimoError = errorNativo;
                    if (errorNativo && errorNativo.status === 416 &&
                        errorNativo.total !== null &&
                        inicio >= errorNativo.total) {
                        total = errorNativo.total;
                        break;
                    }
                    resultado = null;
                }
            }
            try {
                if (!resultado) {
                    resultado = await llamadaConReintentosRed(function () {
                        return trozoAutenticado(inicio, fin);
                    }, 4);
                }
            } catch (errorAutenticado) {
                ultimoError = errorAutenticado;
                if (errorAutenticado && errorAutenticado.status === 416 &&
                    errorAutenticado.total !== null &&
                    inicio >= errorAutenticado.total) {
                    total = errorAutenticado.total;
                    break;
                }
                try {
                    resultado = await llamadaConReintentosRed(function () {
                        return trozoFirmado(inicio, fin);
                    }, 3);
                } catch (errorFirmado) {
                    ultimoError = errorFirmado;
                    if (errorFirmado && errorFirmado.status === 416 &&
                        errorFirmado.total !== null &&
                        inicio >= errorFirmado.total) {
                        total = errorFirmado.total;
                        break;
                    }
                }
            }
            if (!resultado) break;
            var bytes = resultado.bytes;
            if (resultado.rango && resultado.rango.total !== null) {
                total = resultado.rango.total;
            }
            if (resultado.status === 200 && inicio > 0) {
                // El servidor ignoro Range y mando el objeto entero:
                // quedarse solo con lo que falta, sin duplicar.
                if (total === null) total = bytes.length;
                bytes = bytes.slice(inicio);
                if (!bytes.length) break;
            } else if (resultado.status === 200 && total === null) {
                total = bytes.length;
            }
            if (!bytes.length) {
                if (total !== null && recibido >= total) break;
                ultimoError = new Error('Storage devolvio un trozo vacio');
                break;
            }
            // Nunca aceptar mas alla del total conocido.
            if (total !== null && recibido + bytes.length > total) {
                bytes = bytes.slice(0, total - recibido);
            }
            trozos.push(bytes);
            recibido += bytes.length;
            avisarTrozo();
            if (total === null && bytes.length < TAMANO_TROZO_STORAGE) {
                total = recibido;
                break;
            }
        }
        if (total !== null && recibido < total) {
            // Respaldo sin Range ni cabeceras (sin preflight): la
            // URL firmada entera. Solo se acepta completa.
            try {
                var firmados = await llamadaConReintentosRed(function () {
                    return firmadoEntero();
                }, 2);
                if (firmados.length >= total) return firmados.slice(0, total);
                throw new Error('Storage devolvio el objeto incompleto');
            } catch (errorFirmadoEntero) {
                ultimoError = ultimoError || errorFirmadoEntero;
            }
            // Ultimo respaldo: SDK entero con timeout duro. Si ya
            // habia trozos, solo se usa si trae el objeto completo.
            try {
                var r = await llamadaConReintentosRed(function () {
                    return getSupabaseClient().storage.from(CONFIG.assetBucket).download(path);
                }, 2, 60000);
                if (r.error) throw r.error;
                var enteros = new Uint8Array(await r.data.arrayBuffer());
                if (enteros.length >= total) return enteros.slice(0, total);
                throw new Error('Storage devolvio el objeto incompleto');
            } catch (errorSdk) {
                throw ultimoError || errorSdk;
            }
        }
        var salida = new Uint8Array(recibido);
        var desplazamiento = 0;
        trozos.forEach(function (trozo) {
            salida.set(trozo, desplazamiento);
            desplazamiento += trozo.length;
        });
        return salida;
    }

    async function descargarPorRest(asset, token) {
        var bytes = await descargarObjetoStorage(asset.path, {});
        return arrayBufferToDataUrl(bytes.buffer.slice(
            bytes.byteOffset, bytes.byteOffset + bytes.byteLength), asset.mime);
    }
    async function downloadRefAsDataUrl(ref) {
        if (downloadCache.has(ref)) return downloadCache.get(ref);
        if (descargasEnCurso.has(ref)) return descargasEnCurso.get(ref);
        const promesa = (async function () {
            const asset = parseAssetRef(ref);
            if (!asset || !asset.path) throw new Error('Referencia de archivo cloud no valida.');
            let sesion = await sesionLista();
            if (!sesion) {
                const err = new Error('Sin sesion de Supabase en este dispositivo');
                err.code = 'SIN_SESION';
                throw err;
            }
            try {
                const url = await descargarPorRest(asset, sesion.access_token);
                downloadCache.set(ref, url);
                recordarRefVerificada(ref);
                registrarFotosOk();
                return url;
            } catch (errorFinal) {
                // Si el objeto ya no esta, olvidar la ref cacheada para
                // que la proxima subida lo resuba desde el data: local.
                if (errorFinal && (errorFinal.status === 400 ||
                    errorFinal.status === 404)) {
                    try {
                        const cache = cargarCacheAssets();
                        let cambio = false;
                        Object.keys(cache).forEach(function (k) {
                            if (cache[k] === ref) { delete cache[k]; cambio = true; }
                        });
                        if (cambio) safeStorageSet(CONFIG.assetCacheKey, JSON.stringify(cache));
                    } catch (e) {}
                }
                registrarErrorFotos('Descarga foto', errorFinal);
                throw errorFinal;
            }
        })();
        descargasEnCurso.set(ref, promesa);
        try { return await promesa; }
        finally { descargasEnCurso.delete(ref); }
    }

    async function serializeSnapshotForCloud(snapshot, userId) {
        return transformarValores(snapshot,
            function (value) { return isDataUrl(value) && value.length > 300000; },
            async function (value) {
                // Fotos/iconos pequenos viajan embebidos en el snapshot:
                // no dependen del bucket ni de la sesion para verse en
                // otra superficie. Solo lo grande (PDF, fotos pesadas)
                // se extrae al bucket, y solo si la subida se verifica;
                // si algo falla se conserva el data: tal cual, nunca se
                // deja una referencia sbasset:// a un asset inexistente.
                try {
                    return await uploadDataUrlAndGetRef(value, userId);
                } catch (error) {
                    registrarErrorFotos('Subida foto', error);
                    return value;
                }
            });
    }

    async function restoreSnapshotFromCloud(snapshot) {
        let fallos = 0;
        let total = 0;
        const restaurado = await transformarValores(snapshot,
            function (value) {
                return typeof value === 'string' && value.indexOf(CONFIG.assetPrefix) === 0;
            },
            async function (value) {
                total += 1;
                try {
                    return await downloadRefAsDataUrl(value);
                } catch (error) {
                    // Un asset que falle no debe tumbar todo el snapshot:
                    // se deja la referencia y la UI la resuelve al pintar.
                    fallos += 1;
                    registrarErrorFotos('Fotos sin resolver ' + fallos + '/' + total, error);
                    return value;
                }
            });
        if (total > 0 && fallos === 0) registrarFotosOk();
        return restaurado;
    }

    // Resuelve una referencia sbasset:// a data: URL (para fotos que
    // quedaron sin re-embebir, p. ej. compraSupermercados).
    window._resolverSbasset = async function (ref) {
        if (typeof ref !== 'string' || ref.indexOf(CONFIG.assetPrefix) !== 0) throw new Error('No es sbasset');
        // La libreria Supabase carga perezosa: sin esperarla, el cliente
        // es null y toda foto sbasset pintada antes de sincronizar
        // quedaba rota (cuentas, activos, vivienda...).
        await ensureSupabaseLibrary();
        return downloadRefAsDataUrl(ref);
    };

    // Resolucion global al pintar: cualquier <img> (o fondo/poster) cuyo
    // src sea una referencia sbasset:// sin re-embebir se resuelve desde
    // el bucket privado y se sustituye solo en el DOM. Los datos no se
    // tocan: la referencia sigue valida en local y en la nube, asi que
    // las fotos son recuperables mientras el asset exista en Supabase.
    const sbassetEnCurso = new WeakMap();
    // Pendientes conocidas: el barrido periódico solo trabaja si hay
    // candidatas, en vez de recorrer todas las <img> cada 15 s.
    const pendientesSbasset = new Set();
    const pendientesRotas = new Set();
    function resolverElementoSbasset(el) {
        if (!el || el.nodeType !== 1) return;
        const attrs = ['src', 'poster', 'href'];
        for (const attr of attrs) {
            const valor = el.getAttribute && el.getAttribute(attr);
            if (valor && valor.indexOf(CONFIG.assetPrefix) === 0) {
                if (sbassetEnCurso.get(el) === valor) return;
                sbassetEnCurso.set(el, valor);
                pendientesSbasset.add(el);
                if (el.style) el.style.visibility = 'hidden';
                window._resolverSbasset(valor).then(function (dataUrl) {
                    if (el.getAttribute(attr) === valor) el.setAttribute(attr, dataUrl);
                    if (el.dataset) delete el.dataset.fotoRota;
                    if (el.style) el.style.visibility = '';
                    pendientesSbasset.delete(el);
                    pendientesRotas.delete(el);
                }).catch(function (err) {
                    // Sin sesion/red todavia: la foto queda oculta (nunca el
                    // icono roto) y se reintenta; sin aviso visible,
                    // tambien si el fallo no es de sesion (antes quedaba en
                    // silencio reintentando cada 15 s).
                    sbassetEnCurso.delete(el);
                    if (err && err.code === 'SIN_SESION') mostrarAvisoSesionFotos();
                    else mostrarAvisoFotos('error');
                    setTimeout(function () {
                        if (el.isConnected) resolverElementoSbasset(el);
                        else pendientesSbasset.delete(el);
                    }, 15000);
                });
                return;
            }
        }
        const fondo = el.style && el.style.backgroundImage;
        if (fondo && fondo.indexOf(CONFIG.assetPrefix) !== -1) {
            const match = fondo.match(/sbasset:\/\/[^"')]+/);
            if (!match || sbassetEnCurso.get(el) === match[0]) return;
            const ref = match[0];
            sbassetEnCurso.set(el, ref);
            pendientesSbasset.add(el);
            window._resolverSbasset(ref).then(function (dataUrl) {
                el.style.backgroundImage = fondo.replace(ref, dataUrl);
                pendientesSbasset.delete(el);
            }).catch(function () {
                sbassetEnCurso.delete(el);
            });
        }
    }
    // Fotos rotas que NO son sbasset: enlaces https antiguos (Cloudinary)
    // o data: corruptos guardados en el snapshot local de este
    // dispositivo. El resolvedor sbasset no las veia y quedaba el icono
    // roto visible sin aviso (PC/APK 2026-12-14). Se ocultan igual y se
    // avisa con la accion que las recupera: bajar la copia de Supabase.
    function marcarFotoRota(el) {
        const src = el.getAttribute && el.getAttribute('src');
        if (!src || src.indexOf(CONFIG.assetPrefix) === 0) return;
        pendientesRotas.add(el);
        if (el.dataset && el.dataset.fotoRota === src) return;
        if (el.dataset) el.dataset.fotoRota = src;
        if (el.style) el.style.visibility = 'hidden';
        mostrarAvisoFotos('rota');
    }
    function revisarFotoRota(el) {
        if (!el || el.tagName !== 'IMG') return;
        const src = el.getAttribute && el.getAttribute('src');
        if (!src || src.indexOf(CONFIG.assetPrefix) === 0) return;
        if (el.complete && el.naturalWidth > 0) {
            // Foto ya cargada pero oculta por un fallo anterior con
            // otro src: mostrarla (quedaba invisible para siempre).
            if (el.dataset) delete el.dataset.fotoRota;
            if (el.style && el.style.visibility === 'hidden') el.style.visibility = '';
            pendientesRotas.delete(el);
        } else if (el.complete && el.naturalWidth === 0) {
            marcarFotoRota(el);
        }
    }
    function barrerFotosRotas(ambito, completo) {
        if (ambito === document && !completo) {
            // Sin candidatas conocidas no se recorren todas las <img>:
            // las nuevas entran por el observador/error y las rotas
            // quedan registradas en pendientesRotas.
            Array.from(pendientesRotas).forEach(function (el) {
                if (el.isConnected) revisarFotoRota(el);
                else pendientesRotas.delete(el);
            });
            return;
        }
        // Ámbito nuevo (nodo añadido) o barrido inicial completo: el
        // error pudo dispararse antes de instalar el listener y
        // complete + naturalWidth 0 lo caza.
        if (ambito.tagName === 'IMG') revisarFotoRota(ambito);
        ambito.querySelectorAll('img').forEach(revisarFotoRota);
    }
    function reintentarFotosRotas() {
        Array.from(pendientesRotas).forEach(function (el) {
            if (!el.isConnected) {
                pendientesRotas.delete(el);
                return;
            }
            const src = el.dataset && el.dataset.fotoRota;
            const intentos = parseInt(
                (el.dataset && el.dataset.fotoRotaIntentos) || '0', 10);
            if (!src || src.indexOf('https://') !== 0 || intentos >= 3) {
                // Sin reintento posible: queda oculta y deja de contar
                // como pendiente para no barrer cada 15 s para siempre.
                if (src) pendientesRotas.delete(el);
                return;
            }
            el.dataset.fotoRotaIntentos = String(intentos + 1);
            delete el.dataset.fotoRota;
            el.setAttribute('src', src + (src.indexOf('?') >= 0 ? '&' : '?') + 'r=' + Date.now());
        });
    }
    function barrerSbassets(raiz, completo) {
        const ambito = raiz && raiz.querySelectorAll ? raiz : document;
        if (ambito !== document) resolverElementoSbasset(ambito);
        ambito.querySelectorAll('img[src^="sbasset://"],video[poster^="sbasset://"],a[href^="sbasset://"],[style*="sbasset://"]')
            .forEach(resolverElementoSbasset);
        barrerFotosRotas(ambito, completo);
    }
    function hayFotosPendientes() {
        [pendientesSbasset, pendientesRotas].forEach(function (conjunto) {
            Array.from(conjunto).forEach(function (el) {
                if (!el.isConnected) conjunto.delete(el);
            });
        });
        if (pendientesSbasset.size || pendientesRotas.size) return true;
        // Query barata de existencia (para en el primer acierto) por si
        // alguna referencia entró sin pasar por el observador.
        return !!document.querySelector(
            'img[src^="sbasset://"],video[poster^="sbasset://"],' +
            'a[href^="sbasset://"],[style*="sbasset://"]');
    }
    function iniciarResolutorGlobalSbasset() {
        barrerSbassets(document, true);
        document.addEventListener('error', function (e) {
            const el = e && e.target;
            if (el && el.tagName === 'IMG') marcarFotoRota(el);
        }, true);
        document.addEventListener('load', function (e) {
            const el = e && e.target;
            const src = el && el.getAttribute && el.getAttribute('src');
            if (el && el.tagName === 'IMG' && el.naturalWidth > 0 && src) {
                if (el.dataset) delete el.dataset.fotoRota;
                if (el.style) el.style.visibility = '';
                pendientesRotas.delete(el);
            }
        }, true);
        // Observador coalescido: solo nodos/atributos que contienen
        // img/sbasset, agrupados hasta el siguiente frame/idle. Antes
        // cada mutación de style/src en cualquier sitio barría su
        // subárbol entero en mitad de la interacción.
        const colaNodos = new Set();
        const colaAtributos = new Set();
        let procesoProgramado = false;
        function procesarColaFotos() {
            procesoProgramado = false;
            const nodos = Array.from(colaNodos);
            colaNodos.clear();
            nodos.forEach(function (n) {
                if (!n.isConnected) return;
                // Si un ancestro también está en cola, su barrido ya
                // cubre este nodo.
                const cubierto = nodos.some(function (otro) {
                    return otro !== n && otro.contains && otro.contains(n);
                });
                if (!cubierto) barrerSbassets(n);
            });
            Array.from(colaAtributos).forEach(function (el) {
                colaAtributos.delete(el);
                if (!el.isConnected) return;
                resolverElementoSbasset(el);
                revisarFotoRota(el);
            });
        }
        function programarProcesoFotos() {
            if (procesoProgramado) return;
            procesoProgramado = true;
            if (typeof window.requestAnimationFrame === 'function' &&
                document.visibilityState === 'visible') {
                window.requestAnimationFrame(procesarColaFotos);
            } else if (typeof window.requestIdleCallback === 'function') {
                window.requestIdleCallback(procesarColaFotos,
                    { timeout: 500 });
            } else {
                setTimeout(procesarColaFotos, 50);
            }
        }
        const observador = new MutationObserver(function (mutaciones) {
            let hayTrabajo = false;
            for (const m of mutaciones) {
                if (m.type === 'attributes') {
                    const valor = m.target.getAttribute &&
                        m.target.getAttribute(m.attributeName);
                    const esSbasset = valor &&
                        valor.indexOf(CONFIG.assetPrefix) !== -1;
                    const esImgSrc = m.attributeName === 'src' &&
                        m.target.tagName === 'IMG';
                    if (esSbasset || esImgSrc) {
                        colaAtributos.add(m.target);
                        hayTrabajo = true;
                    }
                }
                if (m.addedNodes) {
                    m.addedNodes.forEach(function (n) {
                        if (n.nodeType !== 1) return;
                        if (n.tagName === 'IMG' || n.tagName === 'VIDEO' ||
                            n.tagName === 'A' ||
                            (n.querySelector && n.querySelector(
                                'img,video[poster^="sbasset://"],' +
                                'a[href^="sbasset://"],[style*="sbasset://"]'))) {
                            colaNodos.add(n);
                            hayTrabajo = true;
                        }
                    });
                }
            }
            if (hayTrabajo) programarProcesoFotos();
        });
        observador.observe(document.documentElement, {
            childList: true, subtree: true,
            attributes: true, attributeFilter: ['src', 'poster', 'href', 'style']
        });
        window.addEventListener('online', function () {
            if (hayFotosPendientes()) {
                barrerSbassets(document);
                reintentarFotosRotas();
            }
            reembeberSbassetsLocales();
        });
        setInterval(function () {
            if (!hayFotosPendientes()) return;
            barrerSbassets(document);
            reintentarFotosRotas();
            if (activeUser && document.querySelector('img[src^="sbasset://"]')) reembeberSbassetsLocales();
        }, 15000);
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciarResolutorGlobalSbasset);
    } else {
        iniciarResolutorGlobalSbasset();
    }

    // Re-embebido local: si el snapshot guardado en el dispositivo aun
    // contiene referencias sbasset:// (la bajada no pudo restaurarlas),
    // se descargan ahora con la sesion lista y se sustituyen por data:
    // en la copia LOCAL, repintando la UI. La nube no se toca y los
    // datos no cambian de contenido: es la misma foto, ya cargable sin
    // depender del resolvedor al pintar. Si el snapshot cambia mientras
    // se descarga (David edita), no se escribe encima: se reintentara.
    let reembebiendo = false;
    async function reembeberSbassetsLocales() {
        // Si hay una recepción aplicándose/encolada, no competir con
        // ella: el re-embebido se reintenta en el siguiente barrido.
        if (reembebiendo || applyingRemote || aplicaEnCurso ||
            aplicaPendiente || !activeUser) return;
        reembebiendo = true;
        try {
            const snapshot = await readLocalSnapshotFromDb();
            if (!hasUsableSnapshot(snapshot)) return;
            // Sin JSON.stringify del snapshot entero (antes x3): contar
            // referencias y comparar por trozos cediendo el hilo.
            const refsAntes = await contarRefsSbasset(snapshot);
            if (!refsAntes) return;
            const restaurado = await restoreSnapshotFromCloud(snapshot);
            const refsDespues = await contarRefsSbasset(restaurado);
            if (refsDespues >= refsAntes) return;
            const actual = await readLocalSnapshotFromDb();
            if (!(await igualesPorTrozos(actual, snapshot))) return;
            // Misma vía que una recepción: diff, memoria al día y
            // repintado solo de lo visible/sucio, sin cargarDatos total.
            await applySnapshotLocally(restaurado, snapshot);
            if (hayFotosPendientes()) barrerSbassets(document);
        } catch (e) {
            // Se reintenta al volver la conexion / proxima sesion.
        } finally {
            reembebiendo = false;
        }
    }

    // Descarga completa SOLO cuando de verdad hace falta aplicar,
    // archivar o confirmar un vaciado. Va por REST directo con el
    // token de sesion (sin depender del lock interno de supabase-js),
    // timeout amplio para respuestas de varios MB, no-store y
    // reintentos ante cortes de red. Antes esta lectura se hacia en
    // cada subida aunque solo hubiera que comparar el manifiesto, y
    // una respuesta grande cortada dejaba el ERROR "Failed to fetch
    // al leer la copia anterior".
    async function fetchRemoteSnapshotRow(opciones) {
        if (!activeUser) return null;
        var fila = await llamadaConReintentosRed(async function () {
            var sesion = await sesionLista();
            if (!sesion || !sesion.access_token) {
                throw new Error('Sesion cloud no disponible para leer la copia');
            }
            var url = CONFIG.supabaseUrl + '/rest/v1/' + CONFIG.snapshotTable +
                '?select=user_id,snapshot,snapshot_hash,updated_at,updated_by' +
                '&user_id=eq.' + encodeURIComponent(activeUser.id);
            var resp = await fetchConTimeout(url, {
                headers: {
                    apikey: CONFIG.publishableKey,
                    Authorization: 'Bearer ' + sesion.access_token,
                    Accept: 'application/json'
                },
                cache: 'no-store'
            }, 60000);
            if (resp.status === 401) {
                var renovada = await sesionLista(true);
                if (renovada && renovada.access_token &&
                    renovada.access_token !== sesion.access_token) {
                    resp = await fetchConTimeout(url, {
                        headers: {
                            apikey: CONFIG.publishableKey,
                            Authorization: 'Bearer ' + renovada.access_token,
                            Accept: 'application/json'
                        },
                        cache: 'no-store'
                    }, 60000);
                }
            }
            if (!resp.ok) {
                var detalle = '';
                try { detalle = (await resp.text()).slice(0, 160); } catch (e) {}
                var error = new Error('Supabase HTTP ' + resp.status +
                    (detalle ? ': ' + detalle : ''));
                error.status = resp.status;
                throw error;
            }
            var datos = await resp.json();
            return Array.isArray(datos) ? (datos[0] || null) : datos;
        });
        if (fila && !(opciones && opciones.sinResolver)) {
            fila = await resolverSnapshotFila(fila, opciones);
        }
        return fila || null;
    }

    // Lectura ligera (sin el snapshot entero) para comprobar si la
    // nube cambio al abrir/volver a la app y para subir sin descargar
    // ~10 MB: hash, fecha, dispositivo y, si la nube ya esta en
    // formato por partes, el manifiesto (partes + recuento) extraido
    // con el operador JSON de PostgREST. En formato antiguo el
    // manifiesto viene null y NO se baja la copia completa por ello.
    async function fetchRemoteMetaRow() {
        if (!activeUser) return null;
        const client = getSupabaseClient();
        const result = await llamadaConReintentosRed(function () {
            return client
                .from(CONFIG.snapshotTable)
                .select('snapshot_hash, updated_at, updated_by, manifiesto:snapshot->__sp_parts_v1')
                .eq('user_id', activeUser.id)
                .maybeSingle();
        }, 3, 15000);
        if (result.error) throw result.error;
        return result.data || null;
    }


    // ===== Historial de versiones (bucket privado app-assets) =====
    // Antes de sobrescribir la nube se archiva la version anterior en
    // <userId>/versiones/<fecha>-<hash>.json.gz . Poda drastica:
    // maximo 10 en total (5 recientes + 1 por dia de los ultimos
    // 5 dias, sin duplicar). Nunca se borra la mas reciente.
    function contarContenido(snapshot) {
        if (!snapshot || typeof snapshot !== 'object') return 0;
        var total = 0;
        ['cuentas','inversiones','ingresos','gastos','reformas','mobiliario','simulaciones','deudas'].forEach(function (k) {
            if (Array.isArray(snapshot[k])) total += snapshot[k].length;
        });
        var agenda = snapshot.agendaData || {};
        ['tareas','habitos','compra','contrasenas','cartera','compraSupermercados'].forEach(function (k) {
            if (Array.isArray(agenda[k])) total += agenda[k].length;
        });
        var fin = snapshot.finanzasData || {};
        ['operaciones','categorias'].forEach(function (k) {
            if (Array.isArray(fin[k])) total += fin[k].length;
        });
        return total;
    }
    function esVaciadoDrastico(localSnapshot, remoteSnapshot) {
        var remoto = contarContenido(remoteSnapshot);
        var local = contarContenido(localSnapshot);
        return remoto >= 20 && local < remoto * 0.5;
    }
    async function comprimirTexto(texto) {
        if (typeof CompressionStream === 'undefined') return null;
        var stream = new Blob([texto]).stream().pipeThrough(new CompressionStream('gzip'));
        return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    async function descomprimirBytes(bytes) {
        var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        return await new Response(stream).text();
    }

    // ===== Snapshot por partes (sync rapida de verdad) =====
    // Antes cada cambio, aunque fuera 1 numero, subia el snapshot
    // JSON entero (varios MB, ~12 s medidos por David). Ahora la fila
    // user_snapshots guarda un manifiesto pequeno y cada clave de
    // primer nivel vive como objeto gzip inmutable en el bucket
    // privado: <userId>/snapshot/parts/<clave>-<hash>.json.gz .
    // Solo sube la parte que cambio (cuentas, agendaData, ...); las
    // demas se reutilizan por hash. Formato antiguo (snapshot entero
    // en la fila) se sigue leyendo igual, y si las partes fallan se
    // cae al formato entero. Un cliente antiguo ve el manifiesto
    // como snapshot no usable y no aplica ni borra nada.
    const cachePartesDescargadas = new Map();
    // Inline ya construido/recibido por hash de parte: una parte que
    // no cambio no se vuelve a comprimir ni a pasar a base64 en cada
    // subida. El formato y el contenido inline no cambian.
    const cacheInlineB64 = new Map();
    function recordarInlineB64(hash, b64) {
        if (!hash || !b64) return;
        cacheInlineB64.set(hash, b64);
        while (cacheInlineB64.size > 40) {
            cacheInlineB64.delete(cacheInlineB64.keys().next().value);
        }
    }
    // Transporte inline por PostgREST: las descargas GET de Storage
    // se cortan en los navegadores/red de David (Failed to fetch en
    // partes de 109-274 KB pese a Range, URL firmada y SDK), mientras
    // que PostgREST (metadatos, manifiesto, escritura) responde y la
    // SUBIDA a Storage desde APK/PC funciona. Por eso las partes
    // pequenas viajan tambien dentro de la propia fila, en
    // snapshot.__sp_inline_v1 como gzip en base64, y el receptor las
    // lee con un select JSON ligero sin tocar Storage. Storage sigue
    // siendo la copia de las partes grandes y del historial.
    const INLINE_MAX_GZ = 786432;       // 768 KB gzip por parte (agendaData ~411 KB incluido)
    const INLINE_PRESUPUESTO_B64 = 1835008; // 1,75 MB base64 en la fila
    function bytesABase64(bytes) {
        var binario = '';
        for (var i = 0; i < bytes.length; i += 0x8000) {
            binario += String.fromCharCode.apply(null,
                bytes.subarray(i, i + 0x8000));
        }
        return btoa(binario);
    }
    function base64ABytes(b64) {
        var binario = atob(String(b64 || ''));
        var bytes = new Uint8Array(binario.length);
        for (var i = 0; i < binario.length; i++) {
            bytes[i] = binario.charCodeAt(i);
        }
        return bytes;
    }
    function esManifiestoPartes(snapshot) {
        return !!(snapshot && typeof snapshot === 'object' &&
            snapshot.__sp_parts_v1 && snapshot.__sp_parts_v1.parts);
    }
    function carpetaPartes() { return activeUser.id + '/snapshot/parts'; }
    async function prepararPartes(cloudSnapshot) {
        var claves = Object.keys(cloudSnapshot).filter(function (k) { return k !== 'fecha'; }).sort();
        var parts = {};
        var totalBytes = 0;
        // Hash de cada parte en paralelo (antes en serie: la suma de
        // todos los SHA-256 del snapshot en cada subida).
        var preparadas = [];
        for (var pi = 0; pi < claves.length; pi++) {
            var clave = claves[pi];
            var valor = cloudSnapshot[clave] === undefined ? null : cloudSnapshot[clave];
            var texto = JSON.stringify(valor);
            var hash = await sha256HexFromText(texto);
            preparadas.push({ clave: clave, hash: hash,
                bytes: new TextEncoder().encode(texto).length });
            // Ceder el hilo entre partes: preparar la subida nunca
            // debe congelar la app (ANR en Gimnasio con sync fallando).
            await esperarSync(0);
        }
        preparadas.forEach(function (preparada) {
            totalBytes += preparada.bytes;
            parts[preparada.clave] = {
                h: preparada.hash,
                path: carpetaPartes() + '/' + preparada.clave.replace(/[^a-zA-Z0-9_-]/g, '_') + '-' + preparada.hash + '.json.gz',
                bytes: preparada.bytes
            };
        });
        var compuesto = claves.map(function (k) { return k + ':' + parts[k].h; }).join('|');
        var hashTotal = await sha256HexFromText('sp-parts-v1|' + compuesto);
        return { parts: parts, hash: hashTotal, totalBytes: totalBytes };
    }
    async function subirPartesCambiadas(cloudSnapshot, info, partesPrevias) {
        var claves = Object.keys(info.parts);
        var cambiadas = claves.filter(function (k) {
            return !partesPrevias || !partesPrevias[k] || partesPrevias[k].h !== info.parts[k].h;
        });
        // Conservar el tamano gzip conocido de las partes intactas:
        // el manifiesto lo necesita para descargar por Range exacto.
        claves.forEach(function (k) {
            if (partesPrevias && partesPrevias[k] &&
                partesPrevias[k].h === info.parts[k].h && partesPrevias[k].gz) {
                info.parts[k].gz = partesPrevias[k].gz;
            }
        });
        var bytesSubidos = 0;
        var indice = 0;
        var client = getSupabaseClient();
        async function trabajador() {
            while (indice < cambiadas.length) {
                var clave = cambiadas[indice++];
                var parte = info.parts[clave];
                var valor = cloudSnapshot[clave] === undefined ? null : cloudSnapshot[clave];
                var gz = await comprimirTexto(JSON.stringify(valor));
                if (!gz) throw new Error('CompressionStream no disponible');
                parte.gz = gz.length;
                parte._gzBytes = gz;
                var r = await llamadaConReintentosRed(function () {
                    return client.storage.from(CONFIG.assetBucket)
                        .upload(parte.path, gz, { contentType: 'application/gzip', upsert: true });
                });
                if (r.error) throw r.error;
                bytesSubidos += gz.length;
            }
        }
        var trabajadores = [];
        for (var i = 0; i < Math.min(2, cambiadas.length); i++) trabajadores.push(trabajador());
        await Promise.all(trabajadores);
        if (cambiadas.length) {
            // Verificar que los objetos existen antes de apuntar el
            // manifiesto a ellos (misma regla que con las fotos).
            // Verificacion por busqueda exacta de cada parte cambiada
            // en paralelo, en vez de listar hasta 1000 objetos de la
            // carpeta en cada subida.
            await Promise.all(cambiadas.map(async function (claveCambiada) {
                var nombre = info.parts[claveCambiada].path.split('/').pop();
                var listado = await llamadaConReintentosRed(function () {
                    return client.storage.from(CONFIG.assetBucket)
                        .list(carpetaPartes(), { limit: 10, search: nombre });
                });
                if (listado.error) throw listado.error;
                var existe = (listado.data || []).some(function (o) {
                    return o && o.name === nombre;
                });
                if (!existe) throw new Error('Parte no verificada en el bucket: ' + claveCambiada);
            }));
        }
        return { cambiadas: cambiadas, bytesSubidos: bytesSubidos };
    }
    // Valor ya presente en este dispositivo que ES la parte remota:
    // base confirmada de fusion o snapshot local, verificado por
    // hash exacto de la parte. Si coincide, descargar de Storage
    // es redundante (y es la via que falla en la red de David con
    // la parte agendaData antigua, aun sin inline). Si no coincide
    // devuelve undefined y se sigue por inline/Storage como antes.
    // La parte remota es exactamente la ultima confirmada en ESTE
    // dispositivo (mismo hash en meta.lastParts): su contenido ya
    // esta incorporado en local/base aunque la representacion local
    // difiera (fotos data: frente a sbasset:// en la parte), asi que
    // el hash JSON del valor local puede no coincidir nunca con el
    // de la parte. sync-anr2 solo reutilizaba si coincidia ese hash
    // de valor, y en el caso de David no coincidia: seguia bajando
    // agendaData de Storage y muriendo con Failed to fetch.
    function parteConfirmadaSinCambios(clave, parte) {
        if (!clave || !parte || !parte.h) return false;
        var metaConfirmadas = loadMeta();
        // En sync parcial lastParts apunta a la agenda remota aun
        // sin fusionar: eso no es una parte confirmada.
        if (clave === 'agendaData' &&
            metaConfirmadas.agendaPendienteFusion &&
            metaConfirmadas.agendaPendienteFusion.h === parte.h) {
            return false;
        }
        var confirmadas = metaConfirmadas.lastParts;
        return !!(confirmadas && confirmadas[clave] &&
            confirmadas[clave].h === parte.h);
    }
    async function hashInfoPartes(info) {
        var claves = Object.keys(info.parts).sort();
        var compuesto = claves.map(function (k) {
            return k + ':' + info.parts[k].h;
        }).join('|');
        return sha256HexFromText('sp-parts-v1|' + compuesto);
    }
    // Agenda remota que no se pudo descargar para fusionar: queda
    // referenciada en el manifiesto (no se pisa con la local) y se
    // reintenta espaciado. El resto de secciones sincroniza igual.
    function agendaPendienteMeta() {
        var pendiente = loadMeta().agendaPendienteFusion;
        return pendiente && pendiente.h && pendiente.path
            ? pendiente : null;
    }
    async function valorReutilizableParte(clave, parte) {
        if (!parte || !parte.h || !parte.path) return undefined;
        if (cachePartesDescargadas.has(parte.path)) {
            return cachePartesDescargadas.get(parte.path);
        }
        if (parteConfirmadaSinCambios(clave, parte)) {
            try {
                var localConfirmado = await readCurrentLocalSnapshot();
                if (localConfirmado &&
                    Object.prototype.hasOwnProperty.call(localConfirmado, clave)) {
                    return localConfirmado[clave];
                }
            } catch (e) {}
            try {
                var baseConfirmada = await leerBaseSync();
                if (baseConfirmada &&
                    Object.prototype.hasOwnProperty.call(baseConfirmada, clave)) {
                    return baseConfirmada[clave];
                }
            } catch (e) {}
        }
        var candidatos = [];
        try {
            var base = await leerBaseSync();
            if (base && Object.prototype.hasOwnProperty.call(base, clave)) {
                candidatos.push(base[clave]);
            }
        } catch (e) {}
        try {
            var local = await readCurrentLocalSnapshot();
            if (local && Object.prototype.hasOwnProperty.call(local, clave)) {
                candidatos.push(local[clave]);
            }
        } catch (e) {}
        for (var i = 0; i < candidatos.length; i++) {
            if (await valorLocalEsParte(candidatos[i], parte)) {
                cachePartesDescargadas.set(parte.path, candidatos[i]);
                return candidatos[i];
            }
        }
        return undefined;
    }
    async function descargarParte(parte, clave) {
        if (cachePartesDescargadas.has(parte.path)) return cachePartesDescargadas.get(parte.path);
        var nombreParte = clave || String(parte.path || '').split('/').pop() || 'desconocida';
        var tamano = parte.gz || parte.bytes || 0;
        var etiquetaBase = 'descargar la parte ' + nombreParte +
            (tamano ? ' (' + Math.max(1, Math.round(tamano / 1024)) + ' KB)' : '');
        etapaSync = etiquetaBase;
        // Range de 32 KB reanudable sobre la parte .gz ya guardada:
        // compatible con partes existentes de 274 KB sin migrar nada.
        // Solo se da por buena tras descomprimir y verificar el hash.
        var bytes = await descargarObjetoStorage(parte.path, {
            bytesEsperados: parte.gz || null,
            onTrozo: function (recibido, total) {
                var trozo = Math.max(1, Math.ceil(recibido / TAMANO_TROZO_STORAGE));
                var trozos = total
                    ? Math.max(1, Math.ceil(total / TAMANO_TROZO_STORAGE)) : null;
                etapaSync = etiquetaBase + ', trozo ' + trozo +
                    (trozos ? '/' + trozos : '');
            }
        });
        etapaSync = etiquetaBase;
        var texto = await descomprimirBytes(bytes);
        var hash = await sha256HexFromText(texto);
        if (parte.h && hash !== parte.h) throw new Error('Parte corrupta (hash no coincide): ' + parte.path);
        var valor = JSON.parse(texto);
        cachePartesDescargadas.set(parte.path, valor);
        return valor;
    }
    // ¿El valor local de una clave es exactamente la parte remota?
    // Comparacion por hash de la parte; si local trae fotos grandes
    // re-embebidas como data: y la parte guarda su sbasset://, se
    // sustituyen por la ref conocida por huella antes de hashear.
    async function valorLocalEsParte(valorLocal, parte) {
        if (!parte || !parte.h) return false;
        try {
            var textoLocal = JSON.stringify(
                valorLocal === undefined ? null : valorLocal);
            if (await sha256HexFromText(textoLocal) === parte.h) return true;
            // Sin fotos data: grandes no hay ref que sustituir: no
            // clonar la parte entera en cada comprobación.
            if (textoLocal.indexOf('data:') === -1 ||
                textoLocal.length < 300000) return false;
            var clon = JSON.parse(textoLocal);
            var pila = [clon];
            var tareasRef = [];
            while (pila.length) {
                var actual = pila.pop();
                if (!actual || typeof actual !== 'object') continue;
                var entradas = Array.isArray(actual)
                    ? actual.map(function (v, i) { return [i, v]; })
                    : Object.entries(actual);
                for (var i = 0; i < entradas.length; i++) {
                    var v = entradas[i][1];
                    if (isDataUrl(v) && v.length > 300000) {
                        tareasRef.push({ padre: actual,
                            clave: entradas[i][0], valor: v });
                    } else if (v && typeof v === 'object') pila.push(v);
                }
            }
            if (!tareasRef.length || !activeUser) return false;
            var refsPorValor = new Map();
            var unicosRef = Array.from(new Set(
                tareasRef.map(function (t) { return t.valor; })));
            for (var u = 0; u < unicosRef.length; u++) {
                refsPorValor.set(unicosRef[u],
                    await refDeterministaDataUrl(activeUser.id, unicosRef[u]));
            }
            var cambio = false;
            tareasRef.forEach(function (t) {
                var ref = refsPorValor.get(t.valor);
                if (ref) { t.padre[t.clave] = ref; cambio = true; }
            });
            if (!cambio) return false;
            return await sha256HexFromText(JSON.stringify(clon)) === parte.h;
        } catch (e) { return false; }
    }
    async function resolverSnapshotFila(fila, opciones) {
        if (!fila || !esManifiestoPartes(fila.snapshot)) return fila;
        var tolerarAgenda = !(opciones && opciones.sinTolerarAgenda);
        var sinConfirmadas = !!(opciones && opciones.sinReutilizarConfirmadas);
        var manifiesto = fila.snapshot.__sp_parts_v1;
        var parts = manifiesto.parts || {};
        var claves = Object.keys(parts);
        // Reutilizar en local las partes que no cambiaron: antes se
        // exigia que TODO el snapshot local coincidiera con el ultimo
        // hash sincronizado; cualquier normalizacion al guardar
        // (fecha, fotos re-embebidas) invalidaba la reutilizacion y
        // la web descargaba TODAS las partes en serie para un cambio
        // de un numero en la APK. Ahora se verifica parte a parte.
        var reutilizables = {};
        try {
            var local = await readCurrentLocalSnapshot();
            var baseReutilizable = await leerBaseSync();
            var fuentesReutilizables = [local, baseReutilizable];
            for (var r = 0; r < claves.length; r++) {
                var kr = claves[r];
                // Parte remota identica a la ultima confirmada aqui:
                // local ya desciende de ella, no hay nada que bajar
                // aunque su JSON local no hashee como la parte.
                if (!sinConfirmadas &&
                    parteConfirmadaSinCambios(kr, parts[kr])) {
                    if (local && hasUsableSnapshot(local) &&
                        Object.prototype.hasOwnProperty.call(local, kr)) {
                        reutilizables[kr] = local[kr];
                        continue;
                    }
                    if (baseReutilizable &&
                        hasUsableSnapshot(baseReutilizable) &&
                        Object.prototype.hasOwnProperty.call(baseReutilizable, kr)) {
                        reutilizables[kr] = baseReutilizable[kr];
                        continue;
                    }
                }
                for (var f = 0; f < fuentesReutilizables.length; f++) {
                    var fuente = fuentesReutilizables[f];
                    if (fuente && hasUsableSnapshot(fuente) &&
                        Object.prototype.hasOwnProperty.call(fuente, kr) &&
                        await valorLocalEsParte(fuente[kr], parts[kr])) {
                        reutilizables[kr] = fuente[kr];
                        break;
                    }
                }
            }
        } catch (e) { reutilizables = {}; }
        var snapshot = { fecha: manifiesto.fecha || fila.updated_at || new Date().toISOString() };
        var pendientes = claves.filter(function (k) {
            return !Object.prototype.hasOwnProperty.call(reutilizables, k);
        });
        claves.forEach(function (k) {
            if (Object.prototype.hasOwnProperty.call(reutilizables, k)) {
                snapshot[k] = reutilizables[k];
                cachePartesDescargadas.set(parts[k].path, reutilizables[k]);
            }
        });
        // Primero las pendientes que viajan inline en la fila: un
        // solo select PostgREST y cero descargas Storage.
        var conInline = pendientes.filter(function (k) {
            return parts[k] && parts[k].inl;
        });
        if (conInline.length) {
            try {
                // Si la fila ya trae el inline (realtime o lectura
                // completa), no pedirlo otra vez.
                var inline = fila.snapshot.__sp_inline_v1 ||
                    await llamadaConReintentosRed(
                        function () { return fetchInlinePartes(); }, 3);
                for (var ci = 0; ci < conInline.length; ci++) {
                    var ck = conInline[ci];
                    try {
                        var valorInline = await valorDesdeInline(
                            parts[ck], ck, inline);
                        if (valorInline !== undefined) {
                            snapshot[ck] = valorInline;
                        }
                    } catch (e) { /* esa parte ira por Storage */ }
                }
                pendientes = pendientes.filter(function (k) {
                    return !Object.prototype.hasOwnProperty.call(snapshot, k);
                });
            } catch (e) {
                // Sin inline se sigue por Storage como antes.
            }
        }
        // Solo bajan las partes cambiadas, DE UNA EN UNA: con
        // concurrencia 3 y el poll reintentando cada 5 s, la web
        // movil de David saturaba su propia conexion y cada parte
        // cortaba con Failed to fetch (finanzasData si, cuentas no).
        // Las partes pequenas llegan inline por PostgREST (abajo);
        // Storage queda para las grandes, sin competencia.
        var indice = 0;
        var partesNoResueltas = {};
        async function trabajadorParte() {
            while (indice < pendientes.length) {
                var clave = pendientes[indice++];
                try {
                    snapshot[clave] = await descargarParte(parts[clave], clave);
                } catch (errorParte) {
                    // Solo agendaData puede quedar pendiente sin
                    // tumbar el resto: su parte remota se conserva
                    // referenciada en el manifiesto y se fusiona
                    // cuando la descarga responda. Cualquier otra
                    // parte sigue abortando como antes.
                    if (clave === 'agendaData' && tolerarAgenda &&
                        esErrorRedTransitorio(errorParte)) {
                        partesNoResueltas[clave] = parts[clave];
                        continue;
                    }
                    throw errorParte;
                }
            }
        }
        var trabajadores = [];
        for (var i = 0; i < Math.min(1, pendientes.length); i++) {
            trabajadores.push(trabajadorParte());
        }
        await Promise.all(trabajadores);
        return Object.assign({}, fila, {
            snapshot: snapshot,
            _parts: parts,
            _formato: 'parts',
            _contentCount: manifiesto.contentCount,
            _partesNoResueltas: Object.keys(partesNoResueltas).length
                ? partesNoResueltas : null
        });
    }
    // Elige que partes viajan inline en la fila: primero las que
    // acaban de cambiar (lo que el otro dispositivo va a pedir ya),
    // despues las demas de menor a mayor, hasta el presupuesto.
    // Asi un receptor atrasado tambien resuelve sin Storage las
    // partes pequenas que le faltan. Marca parte.inl=1 en el
    // manifiesto para que el receptor sepa que puede pedirlas.
    async function construirInline(cloudSnapshot, info, cambiadas, excluir) {
        var claves = Object.keys(info.parts).filter(function (k) {
            return !(excluir && excluir[k]);
        });
        // Una parte excluida (agenda remota conservada en sync
        // parcial) nunca lleva inline: el valor local no es el de
        // esa parte y cachearlo bajo su hash lo envenenaria.
        Object.keys(excluir || {}).forEach(function (k) {
            if (info.parts[k]) delete info.parts[k].inl;
        });
        var candidatas = [];
        var porComprimir = [];
        for (var i = 0; i < claves.length; i++) {
            var clave = claves[i];
            var parte = info.parts[clave];
            delete parte.inl;
            var cambiada = (cambiadas || []).indexOf(clave) !== -1;
            var b64Cache = cacheInlineB64.get(parte.h);
            if (b64Cache && !parte._gzBytes) {
                candidatas.push({ clave: clave, b64: b64Cache,
                    gzLength: Math.floor(b64Cache.length * 3 / 4),
                    cambiada: cambiada });
                continue;
            }
            var gz = parte._gzBytes || null;
            if (gz) {
                if (gz.length <= INLINE_MAX_GZ) {
                    candidatas.push({ clave: clave, gz: gz,
                        gzLength: gz.length, cambiada: cambiada });
                }
                continue;
            }
            if (parte.gz && parte.gz > INLINE_MAX_GZ) continue;
            if (!parte.gz && parte.bytes > 2500000) continue;
            porComprimir.push({ clave: clave, cambiada: cambiada });
        }
        // Gzip de las partes sin cache en paralelo (antes en serie:
        // todas las partes pequenas se recomprimian una tras otra en
        // cada subida aunque no hubieran cambiado).
        var indiceCompresion = 0;
        async function trabajadorCompresion() {
            while (indiceCompresion < porComprimir.length) {
                var pendiente = porComprimir[indiceCompresion++];
                var partePendiente = info.parts[pendiente.clave];
                var gzPendiente = null;
                try {
                    gzPendiente = await comprimirTexto(JSON.stringify(
                        cloudSnapshot[pendiente.clave] === undefined
                            ? null : cloudSnapshot[pendiente.clave]));
                } catch (e) { gzPendiente = null; }
                if (!gzPendiente) continue;
                partePendiente.gz = gzPendiente.length;
                if (gzPendiente.length > INLINE_MAX_GZ) continue;
                candidatas.push({ clave: pendiente.clave, gz: gzPendiente,
                    gzLength: gzPendiente.length,
                    cambiada: pendiente.cambiada });
            }
        }
        var trabajadoresCompresion = [];
        for (var t = 0; t < Math.min(4, porComprimir.length); t++) {
            trabajadoresCompresion.push(trabajadorCompresion());
        }
        await Promise.all(trabajadoresCompresion);
        // Tras las cambiadas, agendaData va antes que el resto
        // aunque sea grande: es el cajon con Cartera/Contrasenas/
        // Compra/Habitos y dejarla fuera del presupuesto perpetua
        // la dependencia del GET de Storage en cada receptor. En
        // sync parcial sigue excluida arriba (excluir), nunca con
        // inline local bajo el hash remoto.
        candidatas.sort(function (a, b) {
            if (a.cambiada !== b.cambiada) return a.cambiada ? -1 : 1;
            var agendaA = a.clave === 'agendaData' ? 0 : 1;
            var agendaB = b.clave === 'agendaData' ? 0 : 1;
            if (agendaA !== agendaB) return agendaA - agendaB;
            return a.gzLength - b.gzLength;
        });
        var inline = {};
        var usado = 0;
        candidatas.forEach(function (c) {
            var b64 = c.b64 || bytesABase64(c.gz);
            recordarInlineB64(info.parts[c.clave].h, b64);
            if (usado + b64.length > INLINE_PRESUPUESTO_B64) return;
            inline[c.clave] = b64;
            info.parts[c.clave].inl = 1;
            usado += b64.length;
        });
        claves.forEach(function (k) { delete info.parts[k]._gzBytes; });
        return inline;
    }
    function manifiestoDesdeInfo(info, cloudSnapshot, inline) {
        var salida = { __sp_parts_v1: {
            version: 1,
            fecha: cloudSnapshot.fecha || new Date().toISOString(),
            hash: info.hash,
            contentCount: contarContenido(cloudSnapshot),
            parts: info.parts
        } };
        if (inline && Object.keys(inline).length) {
            salida.__sp_inline_v1 = inline;
        }
        return salida;
    }
    // Lee las partes inline de la fila por PostgREST (la via que si
    // responde en sus navegadores) sin bajar la fila entera: el
    // operador JSON extrae solo __sp_inline_v1.
    async function fetchInlinePartes() {
        var sesion = await sesionLista();
        if (!sesion || !sesion.access_token) return null;
        var url = CONFIG.supabaseUrl + '/rest/v1/' + CONFIG.snapshotTable +
            '?select=inline:snapshot->__sp_inline_v1' +
            '&user_id=eq.' + encodeURIComponent(activeUser.id);
        async function pedir(token) {
            return fetchConTimeout(url, {
                headers: { apikey: CONFIG.publishableKey,
                    Authorization: 'Bearer ' + token,
                    Accept: 'application/json' },
                cache: 'no-store'
            }, 30000);
        }
        var resp = await pedir(sesion.access_token);
        if (resp.status === 401) {
            var renovada = await sesionLista(true);
            if (renovada && renovada.access_token &&
                renovada.access_token !== sesion.access_token) {
                resp = await pedir(renovada.access_token);
            }
        }
        if (!resp.ok) throw new Error('Supabase HTTP ' + resp.status);
        var datos = await resp.json();
        var fila = Array.isArray(datos) ? datos[0] : datos;
        return fila && fila.inline && typeof fila.inline === 'object'
            ? fila.inline : null;
    }
    async function valorDesdeInline(parte, clave, inline) {
        var b64 = inline && inline[clave];
        if (!b64) return undefined;
        etapaSync = 'recibir la parte ' + clave + ' en la fila';
        var texto = await descomprimirBytes(base64ABytes(b64));
        var hash = await sha256HexFromText(texto);
        if (parte.h && hash !== parte.h) return undefined;
        var valor = JSON.parse(texto);
        cachePartesDescargadas.set(parte.path, valor);
        recordarInlineB64(parte.h, b64);
        return valor;
    }
    async function limpiarPartesAntiguas(info) {
        // Poda best-effort en segundo plano: objetos que ya no estan
        // en el manifiesto actual y tienen mas de 24 h (gracia para
        // un dispositivo que aun este bajando el manifiesto anterior).
        try {
            var meta = loadMeta();
            if (meta.lastPartsCleanupAt && Date.now() - meta.lastPartsCleanupAt < 24 * 3600 * 1000) return;
            var client = getSupabaseClient();
            var listado = await client.storage.from(CONFIG.assetBucket)
                .list(carpetaPartes(), { limit: 1000 });
            if (listado.error) return;
            var vigentes = {};
            Object.keys(info.parts).forEach(function (k) {
                vigentes[info.parts[k].path.split('/').pop()] = true;
            });
            // Las versiones por manifiesto no copian las partes: las
            // referencian. Nunca podar una parte que una version
            // conservada todavia necesita para poder restaurarse.
            try {
                var versiones = await listarVersiones();
                for (var v = 0; v < versiones.length; v++) {
                    if (!/\.manifiesto\.json(\.gz)?$/.test(versiones[v].name)) continue;
                    var version = await descargarVersionGuardada(versiones[v].name);
                    var manifiestoVersion = manifiestoDeVersionGuardada(version);
                    if (!manifiestoVersion) continue;
                    Object.keys(manifiestoVersion.parts || {}).forEach(function (k) {
                        var parte = manifiestoVersion.parts[k];
                        if (parte && parte.path) vigentes[parte.path.split('/').pop()] = true;
                    });
                }
            } catch (e) {
                // Si no se puede comprobar que partes protegen las
                // versiones, no se poda nada en esta pasada.
                return;
            }
            var limite = Date.now() - 24 * 3600 * 1000;
            var sobran = (listado.data || []).filter(function (o) {
                if (!o || vigentes[o.name]) return false;
                var creado = o.created_at ? new Date(o.created_at).getTime() : 0;
                return creado && creado < limite;
            }).map(function (o) { return carpetaPartes() + '/' + o.name; });
            if (sobran.length) await client.storage.from(CONFIG.assetBucket).remove(sobran);
            saveMeta({ lastPartsCleanupAt: Date.now() });
        } catch (e) { /* limpieza best-effort */ }
    }

    function carpetaVersiones() { return activeUser.id + '/versiones'; }
    async function listarVersiones() {
        var client = getSupabaseClient();
        var r = await client.storage.from(CONFIG.assetBucket)
            .list(carpetaVersiones(), { limit: 200, sortBy: { column: 'name', order: 'desc' } });
        if (r.error) throw r.error;
        return (r.data || []).filter(function (o) { return o && /\.json(\.gz)?$/.test(o.name); });
    }
    function seleccionarVersionesConservar(lista) {
        var conservar = {}, dias = {};
        var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
        lista.forEach(function (o, i) {
            if (i < 5) { conservar[o.name] = true; dias[o.name.slice(0, 10)] = true; }
        });
        lista.forEach(function (o) {
            if (Object.keys(conservar).length >= 10 || conservar[o.name]) return;
            var dia = o.name.slice(0, 10);
            var fecha = new Date(dia + 'T00:00:00');
            var edadDias = Math.floor((hoy - fecha) / 86400000);
            if (!dias[dia] && edadDias >= 0 && edadDias < 5) {
                conservar[o.name] = true; dias[dia] = true;
            }
        });
        return lista.filter(function (o) { return conservar[o.name]; }).slice(0, 10);
    }
    async function podarVersiones() {
        var lista = await listarVersiones(); // desc por nombre=fecha
        var quedan = seleccionarVersionesConservar(lista);
        var nombres = {};
        quedan.forEach(function (o) { nombres[o.name] = true; });
        var sobran = lista.filter(function (o) { return !nombres[o.name]; })
            .map(function (o) { return carpetaVersiones() + '/' + o.name; });
        if (sobran.length) {
            var r = await getSupabaseClient().storage.from(CONFIG.assetBucket).remove(sobran);
            if (r && r.error) throw r.error;
        }
        return quedan;
    }
    async function subirArchivoVersion(bytes, nombre, hash, contentType) {
        var r = await llamadaConReintentosRed(function () {
            return getSupabaseClient().storage.from(CONFIG.assetBucket)
                .upload(carpetaVersiones() + '/' + nombre, bytes, {
                    contentType: contentType, upsert: false
                });
        }).catch(function (error) {
            if (/duplicate|already exists|exists/i.test(String(error && error.message || ''))) {
                return { error: null };
            }
            throw error;
        });
        if (r.error && !/duplicate|already exists|exists/i.test(String(r.error.message || ''))) throw r.error;
        // Verificar el objeto antes de dar por archivada la version:
        // sin archivo confirmado no se sobrescribe la nube.
        var listado = await llamadaConReintentosRed(function () {
            return getSupabaseClient().storage.from(CONFIG.assetBucket)
                .list(carpetaVersiones(), { limit: 200, search: nombre });
        });
        if (listado.error) throw listado.error;
        var existe = (listado.data || []).some(function (o) { return o && o.name === nombre; });
        if (!existe) throw new Error('Version archivada no verificada en el bucket');
        saveMeta({ lastVersionAt: Date.now(), lastArchivedHash: hash || '' });
        try { await podarVersiones(); } catch (e) { /* poda best-effort tras archivar */ }
        return true;
    }
    async function archivarVersion(snapshot, hash, forzar) {
        if (!activeUser || !snapshot || !hasUsableSnapshot(snapshot)) return false;
        var meta = loadMeta();
        if (hash && meta.lastArchivedHash === hash) return true;
        if (!forzar && meta.lastVersionAt && Date.now() - meta.lastVersionAt < 10 * 60 * 1000) return true;
        var texto = await serializarJsonPorTrozos(snapshot, false);
        var gz = await comprimirTexto(texto);
        var fecha = new Date().toISOString().replace(/[:.]/g, '-');
        var nombre = fecha + '-' + String(hash || 'sin-hash').slice(0, 8) + (gz ? '.json.gz' : '.json');
        var bytes = gz || new TextEncoder().encode(texto);
        return subirArchivoVersion(bytes, nombre, hash,
            gz ? 'application/gzip' : 'application/json');
    }
    // Archivo ligero de una version que ya vive por partes: se guarda
    // solo el manifiesto (referencias a objetos gzip inmutables por
    // hash), sin descargar todas las partes para volver a comprimirlas.
    // Era justo esa descarga la que moria con Failed to fetch en
    // conflicto/forzado. Al restaurar se resuelven las partes entonces.
    async function archivarManifiestoVersion(manifiesto, hash, forzar) {
        if (!activeUser || !manifiesto || !manifiesto.parts) {
            throw new Error('Manifiesto remoto no valido para archivar');
        }
        var meta = loadMeta();
        if (hash && meta.lastArchivedHash === hash) return true;
        if (!forzar && meta.lastVersionAt && Date.now() - meta.lastVersionAt < 10 * 60 * 1000) return true;
        etapaSync = 'archivar la version anterior';
        var claves = Object.keys(manifiesto.parts);
        if (!claves.length) throw new Error('Manifiesto remoto sin partes');
        for (var i = 0; i < claves.length; i++) {
            var parte = manifiesto.parts[claves[i]];
            if (!parte || !parte.h || !parte.path ||
                parte.path.indexOf(carpetaPartes() + '/') !== 0) {
                throw new Error('Parte no valida en el manifiesto: ' + claves[i]);
            }
        }
        // Comprobar (solo listado, sin descargar) que cada parte
        // referenciada existe; si falta alguna, no sobrescribir.
        var listado = await llamadaConReintentosRed(function () {
            return getSupabaseClient().storage.from(CONFIG.assetBucket)
                .list(carpetaPartes(), { limit: 1000 });
        });
        if (listado.error) throw listado.error;
        var nombres = {};
        (listado.data || []).forEach(function (o) { if (o) nombres[o.name] = true; });
        for (var j = 0; j < claves.length; j++) {
            var nombreParte = manifiesto.parts[claves[j]].path.split('/').pop();
            if (!nombres[nombreParte]) {
                throw new Error('Falta la parte ' + claves[j] + ' en la nube; no sobrescribo');
            }
        }
        var version = { __sp_version_manifest_v1: {
            version: 1,
            hash: hash || manifiesto.hash || '',
            fecha: manifiesto.fecha || new Date().toISOString(),
            contentCount: typeof manifiesto.contentCount === 'number'
                ? manifiesto.contentCount : null,
            snapshot: { __sp_parts_v1: manifiesto }
        } };
        var texto = JSON.stringify(version);
        var gz = await comprimirTexto(texto);
        var fecha = new Date().toISOString().replace(/[:.]/g, '-');
        var nombre = fecha + '-' + String(hash || manifiesto.hash || 'sin-hash').slice(0, 8) +
            '.manifiesto' + (gz ? '.json.gz' : '.json');
        var bytes = gz || new TextEncoder().encode(texto);
        return subirArchivoVersion(bytes, nombre, hash || manifiesto.hash,
            gz ? 'application/gzip' : 'application/json');
    }
    async function archivarFilaRemota(fila, hash, forzar) {
        if (!fila || !fila.snapshot) return false;
        if (esManifiestoPartes(fila.snapshot)) {
            return archivarManifiestoVersion(fila.snapshot.__sp_parts_v1,
                hash || fila.snapshot_hash, forzar);
        }
        return archivarVersion(fila.snapshot, hash || fila.snapshot_hash, forzar);
    }
    function manifiestoDeVersionGuardada(version) {
        if (!version || typeof version !== 'object') return null;
        if (version.__sp_version_manifest_v1 &&
            esManifiestoPartes(version.__sp_version_manifest_v1.snapshot)) {
            return version.__sp_version_manifest_v1.snapshot.__sp_parts_v1;
        }
        if (esManifiestoPartes(version)) return version.__sp_parts_v1;
        return null;
    }
    async function descargarVersionGuardada(nombre) {
        var bytes = await descargarObjetoStorage(
            carpetaVersiones() + '/' + nombre, {});
        var texto = /\.gz$/.test(nombre) ? await descomprimirBytes(bytes)
            : new TextDecoder().decode(bytes);
        return JSON.parse(texto);
    }
    async function restaurarVersion(nombre) {
        if (!activeUser) return;
        setStatus('syncing', 'Restaurando version...', 'Guardando primero la version actual.');
        try {
            // Archivar la actual sin descargar sus partes si ya vive
            // por manifiesto; solo formato antiguo baja completo.
            var metaActual = await fetchRemoteMetaRow();
            if (metaActual && metaActual.manifiesto && metaActual.manifiesto.parts) {
                await archivarManifiestoVersion(metaActual.manifiesto,
                    metaActual.snapshot_hash || metaActual.manifiesto.hash, true);
            } else if (metaActual) {
                var actual = await fetchRemoteSnapshotRow({ sinResolver: true });
                if (actual && actual.snapshot) {
                    await archivarFilaRemota(actual, actual.snapshot_hash, true);
                }
            }
            etapaSync = 'descargar la version elegida';
            var guardada = await descargarVersionGuardada(nombre);
            var manifiesto = manifiestoDeVersionGuardada(guardada);
            var snapshot = guardada;
            var partesRestauradas = null;
            if (manifiesto) {
                // Aqui si hacen falta los datos: resolver ahora, parte
                // a parte. Si una parte falla, no se toca la nube.
                var filaResuelta = await resolverSnapshotFila({
                    snapshot: { __sp_parts_v1: manifiesto },
                    snapshot_hash: (guardada.__sp_version_manifest_v1 &&
                        guardada.__sp_version_manifest_v1.hash) || manifiesto.hash || '',
                    updated_at: manifiesto.fecha || new Date().toISOString()
                }, { sinTolerarAgenda: true, sinReutilizarConfirmadas: true });
                snapshot = filaResuelta.snapshot;
                partesRestauradas = manifiesto.parts || null;
            }
            if (!hasUsableSnapshot(snapshot)) throw new Error('Esa version esta vacia, no la aplico.');
            var infoRestaurar = await prepararPartes(snapshot);
            var hash = infoRestaurar.hash;
            var snapshotNube = snapshot;
            try {
                etapaSync = 'subir las partes cambiadas';
                var subidaRestaurar = await subirPartesCambiadas(
                    snapshot, infoRestaurar,
                    partesRestauradas || loadMeta().lastParts || null);
                var inlineRestaurar = await construirInline(
                    snapshot, infoRestaurar, subidaRestaurar.cambiadas);
                snapshotNube = manifiestoDesdeInfo(
                    infoRestaurar, snapshot, inlineRestaurar);
            } catch (e) { snapshotNube = snapshot; }
            etapaSync = 'confirmar la restauracion';
            var up = await llamadaConReintentosRed(function () {
                return getSupabaseClient().from(CONFIG.snapshotTable).upsert({
                    user_id: activeUser.id, snapshot: snapshotNube, snapshot_hash: hash,
                    updated_by: getDeviceId(), app_version: snapshot.version || '1.0',
                    updated_at: new Date().toISOString()
                }, { onConflict: 'user_id' });
            });
            if (up.error) throw up.error;
            lastSyncedHash = ''; lastSeenRemoteHash = '';
            await applyRemoteRow({ snapshot: snapshot, snapshot_hash: hash,
                _parts: snapshotNube && snapshotNube.__sp_parts_v1
                    ? snapshotNube.__sp_parts_v1.parts : null,
                _formato: snapshotNube && snapshotNube.__sp_parts_v1 ? 'parts' : 'full',
                updated_at: new Date().toISOString(), updated_by: getDeviceId() }, 'restore-version');
            setStatus('synced', 'Version restaurada', 'La version anterior ya es la actual en todos tus dispositivos.');
        } catch (e) {
            setStatus('error', 'No pude restaurar', friendlyErrorMessage(e));
        }
    }
    async function pintarVersiones() {
        var caja = byId('cloudSyncVersiones');
        if (!caja) return;
        caja.style.display = '';
        caja.innerHTML = '<div style="color:#94a3b8;font-size:11px;">Cargando versiones...</div>';
        try {
            var lista = await podarVersiones();
            if (!lista.length) {
                caja.innerHTML = '<div style="color:#94a3b8;font-size:11px;">Todavia no hay versiones guardadas. Se crea una al sincronizar cambios.</div>';
                return;
            }
            caja.innerHTML = '<div style="color:#94a3b8;font-size:11px;font-weight:700;padding-bottom:4px;">' + lista.length + '/10 versiones guardadas (máximo 10)</div>';
            lista.slice(0, 10).forEach(function (o) {
                var fila = document.createElement('div');
                fila.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-top:1px solid rgba(255,255,255,0.06);';
                var fecha = o.name.slice(0, 10) + ' ' + o.name.slice(11, 16).replace('-', ':');
                var kb = o.metadata && o.metadata.size ? Math.round(o.metadata.size / 1024) + ' KB' : '';
                var txt = document.createElement('span');
                txt.style.cssText = 'color:#cbd5e1;font-size:11px;';
                txt.textContent = fecha + (kb ? ' · ' + kb : '');
                var btn = document.createElement('button');
                btn.textContent = 'Restaurar';
                btn.style.cssText = 'padding:5px 10px;border-radius:8px;border:1px solid rgba(167,139,250,0.4);background:rgba(139,92,246,0.14);color:#ddd6fe;font-size:11px;font-weight:700;cursor:pointer;';
                btn.onclick = function () { restaurarVersion(o.name); };
                fila.appendChild(txt); fila.appendChild(btn); caja.appendChild(fila);
            });
        } catch (e) {
            caja.innerHTML = '<div style="color:#fca5a5;font-size:11px;">No pude listar versiones: ' + friendlyErrorMessage(e) + '</div>';
        }
    }

    async function applyRemoteRow(row, reason) {
        if (!row || !row.snapshot) return;
        const hashEntrante = row.snapshot_hash || '';
        const forzado = reason === 'manual-pull' || reason === 'restore-version';
        if (!forzado && hashEntrante &&
            (hashEntrante === ultimoHashAplicado || hashEntrante === aplicandoHash)) {
            // Misma nube ya aplicada (o aplicandose): no repintar la app.
            lastSyncedHash = hashEntrante;
            lastSeenRemoteHash = hashEntrante;
            initialSyncDone = true;
            return;
        }
        if (applyingRemote) {
            // Otra aplicacion en curso con datos distintos: esperar a
            // que termine en vez de entrelazar dos repintados.
            setTimeout(function () { applyRemoteRow(row, reason); }, 800);
            return;
        }
        if (!hasUsableSnapshot(row.snapshot)) {
            var localActual = await readCurrentLocalSnapshot().catch(function () { return null; });
            if (hasUsableSnapshot(localActual)) {
                setStatus('synced', 'Sincronizacion activa', 'La nube venia vacia y no ha tocado tus datos.');
                return;
            }
        }

        clearTimeout(syncTimer);
        var pendienteAntesDeAplicar = pendingLocalSync;
        if (pendingLocalSync) {
            // Cambio local aun sin subir y llega uno remoto: el local
            // queda en el historial de versiones antes de aplicar.
            try {
                var localPendiente = await readCurrentLocalSnapshot();
                if (hasUsableSnapshot(localPendiente)) {
                    await archivarVersion(localPendiente,
                        await computeLocalSnapshotHash(localPendiente), true);
                }
            } catch (e) {}
        }
        applyingRemote = true;
        aplicandoHash = hashEntrante;
        setSyncLight('remote');
        setStatus('syncing', 'Aplicando datos remotos...', 'Descargando cambios desde Supabase.');

        try {
            etapaSync = 'aplicar los cambios recibidos';
            // Los datos se aplican y repintan YA: re-embebir assets
            // grandes (sbasset:// -> data:) no puede bloquear la
            // recepcion minutos con la lucecita azul. Si resuelven en
            // 4 s se aplican embebidos; si no, se aplica con refs (la
            // UI las resuelve al pintar) y el re-embebido sigue en
            // segundo plano.
            var promesaRestore = restoreSnapshotFromCloud(row.snapshot);
            var restoredSnapshot = await Promise.race([
                promesaRestore,
                esperarSync(4000).then(function () { return null; })
            ]);
            var restoreEnSegundoPlano = !restoredSnapshot;
            if (restoreEnSegundoPlano) restoredSnapshot = row.snapshot;
            // Fusión general al recibir (todos los apartados): lo
            // que esta superficie cambió y aún no subió no se pierde
            // aunque la recepción llegue tarde; si el fusionado
            // difiere de la nube, se re-sube. Restaurar una versión
            // elegida por David se respeta tal cual.
            var fusionPendienteSubida = false;
            var remotoParaBase = restoredSnapshot;
            var localAntes = null;
            var agendaNoResuelta = row._partesNoResueltas &&
                row._partesNoResueltas.agendaData
                ? row._partesNoResueltas.agendaData : null;
            if (agendaNoResuelta) {
                // Agenda remota no descargada: se conserva la local
                // tal cual y se aplica el resto. La parte remota
                // sigue referenciada en el manifiesto; su fusion
                // queda pendiente, nunca se pisa con la local.
                localAntes = await readCurrentLocalSnapshot();
                var baseAgendaPendiente = await leerBaseSync();
                restoredSnapshot = Object.assign({}, restoredSnapshot, {
                    agendaData: (localAntes && localAntes.agendaData) ||
                        (baseAgendaPendiente && baseAgendaPendiente.agendaData) || {}
                });
                remotoParaBase = Object.assign({}, restoredSnapshot, {
                    agendaData: (baseAgendaPendiente &&
                        baseAgendaPendiente.agendaData) ||
                        restoredSnapshot.agendaData
                });
                fusionPendienteSubida = true;
            }
            if (reason !== 'restore-version' && fusionSnapshot()) {
                if (!localAntes) localAntes = await readCurrentLocalSnapshot();
                if (hasUsableSnapshot(localAntes)) {
                    var baseSync = await leerBaseSync();
                    var fusionRecepcion = fusionSnapshot().fusionarSnapshots(
                        baseSync, localAntes, restoredSnapshot,
                        { preferida: 'remota' });
                    restoredSnapshot = fusionRecepcion.snapshot;
                    fusionPendienteSubida = fusionPendienteSubida ||
                        fusionRecepcion.difiereRemoto;
                }
            }
            await applySnapshotLocally(restoredSnapshot,
                hasUsableSnapshot(localAntes) ? localAntes : undefined);
            lastSyncedHash = row.snapshot_hash || await sha256HexFromText(await serializarJsonPorTrozos(row.snapshot, false));
            lastSeenRemoteHash = lastSyncedHash;
            ultimoHashAplicado = lastSyncedHash;
            try {
                lastLocalSnapshotHash = await computeLocalSnapshotHash(restoredSnapshot);
            } catch (error) {
            }
            initialSyncDone = true;
            saveMeta(Object.assign({
                lastSyncedAt: row.updated_at || new Date().toISOString(),
                lastDevice: row.updated_by || 'cloud',
                lastSyncedHash: lastSyncedHash,
                lastLocalHash: lastLocalSnapshotHash,
                lastRemoteContentCount: contarContenido(row.snapshot),
                lastParts: row._parts || loadMeta().lastParts || null,
                lastRemoteFormat: row._formato || 'full',
                lastPullReason: reason || 'remote',
                agendaPendienteFusion: agendaNoResuelta || null,
                agendaProximoIntento: agendaNoResuelta
                    ? Date.now() + 60000 : 0,
                agendaPendienteLocalHash: agendaNoResuelta
                    ? lastLocalSnapshotHash : ''
            }, metaCartera(restoredSnapshot)));
            guardarBaseSync(remotoParaBase);
            if (fusionPendienteSubida || pendienteAntesDeAplicar) {
                // La fusión difiere de la nube (o había un cambio
                // local pendiente): re-subirla sin limpiar el
                // pendiente. Sin esto, pushLocalSnapshot creería que
                // no hay cambios porque lastLocalSnapshotHash ya es
                // el del fusionado.
                pendingLocalSync = true;
                lastLocalSnapshotHash = '';
            } else {
                pendingLocalSync = false;
            }
            etapaSync = '';
            if (agendaNoResuelta) {
                setStatus('syncing', 'Sincronizacion parcial',
                    'El resto esta al dia; la agenda de la nube se fusionara cuando responda la descarga. Tus datos locales estan intactos.');
                setSyncLight('pending');
            } else {
                setStatus('synced', 'Sincronizacion activa', 'La nube se ha aplicado en este dispositivo.');
                setSyncLight('applied');
            }
            if (restoreEnSegundoPlano) {
                promesaRestore.then(function () { reembeberSbassetsLocales(); })
                    .catch(function () {});
                setTimeout(function () { reembeberSbassetsLocales(); }, 5000);
            }
        } catch (error) {
            // Nunca dejar la lucecita azul tras un fallo de recepcion.
            setStatus('error', 'No pude aplicar la nube',
                friendlyErrorMessage(error) + ' Reintento automatico en curso.');
            setSyncLight('error');
            lastSeenRemoteHash = '';
            setTimeout(function () { comprobarNube('reintento-recepcion'); }, 5000);
        } finally {
            renderMeta();
            setTimeout(function () {
                applyingRemote = false;
                aplicandoHash = '';
                if (pendingLocalSync) scheduleSync('pending-after-remote', 0);
            }, 700);
        }
    }

    async function pushLocalSnapshot(reason) {
        if (!activeUser || applyingRemote) return;
        if (reason === 'manual-push') reintentosRedSync = 0;
        if (!isOnline()) {
            pendingLocalSync = true;
            setStatus('offline', 'Sin internet', 'Seguimos guardando todo en local hasta recuperar conexion.');
            return;
        }
        if (syncInFlight) {
            queuedSync = true;
            queuedReason = reason || 'queued';
            return;
        }

        syncInFlight = true;
        pendingLocalSync = true;
        setSyncLight('pending');
        setStatus('syncing', 'Subiendo cambios...', 'Guardando la ultima version en Supabase.');

        try {
            if (typeof window._flushGuardadoPendiente === 'function') {
                try {
                    const volcado = window._flushGuardadoPendiente();
                    if (volcado && typeof volcado.then === 'function') await volcado;
                    else if (volcado) await new Promise(function (r) { setTimeout(r, 120); });
                } catch (e) {}
            }
            let localSnapshot = await readCurrentLocalSnapshot();
            if (!hasUsableSnapshot(localSnapshot)) {
                setStatus('auth', 'Sesion lista', 'Todavia no hay datos locales que subir.');
                initialSyncDone = true;
                return;
            }

            // Metadatos remotos en paralelo con el trabajo local
            // (hash, serializar, preparar partes): antes la lectura
            // esperaba a todo eso y sumaba su latencia al final.
            const promesaMetaRemota = fetchRemoteMetaRow();
            promesaMetaRemota.catch(function () {});
            let localHash = await computeLocalSnapshotHash(localSnapshot);
            const isForce = reason === 'manual-push';

            if (!isForce && localHash && localHash === lastLocalSnapshotHash &&
                !agendaPendienteMeta()) {
                pendingLocalSync = false;
                initialSyncDone = true;
                setStatus('synced', 'Sincronizacion activa', 'No habia cambios reales para subir.');
                setSyncLight('synced');
                return;
            }

            etapaSync = 'preparar la copia';
            let cloudSnapshot, infoPartes;
            if (_prepSubidaCache && localHash &&
                _prepSubidaCache.localHash === localHash) {
                cloudSnapshot = _prepSubidaCache.cloudSnapshot;
                infoPartes = _prepSubidaCache.infoPartes;
            } else {
                cloudSnapshot = await serializeSnapshotForCloud(localSnapshot, activeUser.id);
                infoPartes = await prepararPartes(cloudSnapshot);
                _prepSubidaCache = { localHash: localHash,
                    cloudSnapshot: cloudSnapshot, infoPartes: infoPartes };
            }
            let cloudHash = infoPartes.hash;
            let localCount = contarContenido(localSnapshot);
            let agendaParcial = null;
            let baseParcial = null;

            // Metadatos primero: antes se descargaba el snapshot remoto
            // entero (~10 MB) en CADA subida solo para comparar el hash,
            // detectar vaciados y quiza archivar. Ahora el snapshot
            // completo solo baja si hay que archivar la version
            // anterior, resolver un conflicto o confirmar un vaciado
            // drastico (o la primera vez, para conocer el tamano remoto).
            etapaSync = 'leer el estado de la nube';
            const remoteMeta = await promesaMetaRemota;
            const manifiestoRemoto = remoteMeta && remoteMeta.manifiesto &&
                remoteMeta.manifiesto.parts ? remoteMeta.manifiesto : null;
            let remoteHash = remoteMeta && remoteMeta.snapshot_hash
                ? remoteMeta.snapshot_hash
                : (manifiestoRemoto && manifiestoRemoto.hash ? manifiestoRemoto.hash : '');

            if (!isForce && remoteHash && cloudHash === remoteHash) {
                // Si una subida anterior llego a Supabase pero se perdio
                // la respuesta (Failed to fetch al confirmar), este
                // dispositivo no guardo formato/partes: se recuperan del
                // manifiesto ligero, sin bajar la copia completa.
                if (manifiestoRemoto) {
                    saveMeta({ lastParts: manifiestoRemoto.parts || null,
                        lastRemoteFormat: 'parts' });
                } else if (remoteMeta) {
                    saveMeta({ lastRemoteFormat: 'full' });
                }
                reintentosRedSync = 0;
                lastSyncedHash = remoteHash;
                lastSeenRemoteHash = remoteHash;
                lastLocalSnapshotHash = localHash;
                pendingLocalSync = false;
                initialSyncDone = true;
                saveMeta(Object.assign({
                    lastSyncedAt: remoteMeta.updated_at || new Date().toISOString(),
                    lastDevice: remoteMeta.updated_by || getDeviceId(),
                    lastSyncedHash: remoteHash,
                    lastLocalHash: localHash,
                    lastRemoteContentCount: localCount,
                    lastPushReason: reason || 'noop',
                    agendaPendienteFusion: null,
                    agendaProximoIntento: 0,
                    agendaPendienteLocalHash: ''
                }, metaCartera(localSnapshot)));
                setStatus('synced', 'Sincronizacion activa', 'No habia cambios pendientes.');
                setSyncLight('synced');
                return;
            }

            const meta = loadMeta();
            // Si esta sesion aun no cargo la base confirmada (p. ej.
            // subida tras reabrir), recuperarla de meta: sin ella la
            // nube parecia distinta y se exigia descargar/fusionar
            // la copia remota entera para subir un cambio local.
            if (!lastSyncedHash && meta.lastSyncedHash) {
                lastSyncedHash = meta.lastSyncedHash;
            }
            // Nube sin cambios de contenido desde nuestra ultima
            // sincronizacion confirmada: todas las partes remotas
            // tienen el mismo hash que las ultimas confirmadas.
            // Entonces no hay nada que fusionar ni descargar: la
            // subida local va directa con CAS sobre el hash remoto.
            if (manifiestoRemoto && meta.lastParts && remoteHash &&
                remoteHash !== lastSyncedHash) {
                var clavesRemotas = Object.keys(manifiestoRemoto.parts || {});
                var clavesConfirmadas = Object.keys(meta.lastParts || {});
                var mismasPartes = clavesRemotas.length > 0 &&
                    clavesRemotas.length === clavesConfirmadas.length &&
                    clavesRemotas.every(function (k) {
                        return meta.lastParts[k] &&
                            manifiestoRemoto.parts[k] &&
                            meta.lastParts[k].h === manifiestoRemoto.parts[k].h;
                    });
                if (mismasPartes) lastSyncedHash = remoteHash;
            }
            const knownRemoteCount = manifiestoRemoto &&
                    typeof manifiestoRemoto.contentCount === 'number'
                ? manifiestoRemoto.contentCount
                : (typeof meta.lastRemoteContentCount === 'number'
                    ? meta.lastRemoteContentCount : null);
            const conflicto = !!(remoteMeta && remoteHash && lastSyncedHash &&
                remoteHash !== lastSyncedHash);
            const agendaPendientePrevia = agendaPendienteMeta();
            if (agendaPendientePrevia && !isForce &&
                Date.now() < Number(meta.agendaProximoIntento || 0) &&
                localHash && localHash === meta.agendaPendienteLocalHash &&
                manifiestoRemoto && manifiestoRemoto.parts &&
                manifiestoRemoto.parts.agendaData &&
                manifiestoRemoto.parts.agendaData.h ===
                    agendaPendientePrevia.h) {
                // Sin cambios locales nuevos: no reintentar la
                // descarga de agenda en cada poll/guardado.
                pendingLocalSync = true;
                initialSyncDone = true;
                setStatus('syncing', 'Sincronizacion parcial',
                    'El resto esta al dia; la agenda de la nube se fusionara cuando responda la descarga. Tus datos locales estan intactos.');
                setSyncLight('pending');
                return;
            }
            const archivoToca = !!(remoteMeta && remoteHash &&
                meta.lastArchivedHash !== remoteHash &&
                (isForce || !meta.lastVersionAt ||
                    Date.now() - meta.lastVersionAt >= 10 * 60 * 1000));
            const sospechaDrastico = knownRemoteCount !== null &&
                knownRemoteCount >= 20 && localCount < knownRemoteCount * 0.5;
            // La copia completa anterior SOLO baja si hay que archivarla
            // antes de sobrescribir (forzado/conflicto) o confirmar un
            // vaciado drastico. Que falte el recuento local o el hash
            // ya no obliga a descargar varios MB en cada subida: eso
            // era el "Failed to fetch al leer la copia anterior".
            const necesitaRemotoCompleto = !!(remoteMeta &&
                (isForce || conflicto || sospechaDrastico));

            let remoteRow = null;
            let partesPrevias = manifiestoRemoto ? (manifiestoRemoto.parts || null) : null;
            if (!partesPrevias && meta.lastRemoteFormat === 'parts' && remoteHash &&
                remoteHash === lastSyncedHash && meta.lastParts) {
                partesPrevias = meta.lastParts;
            }
            if (necesitaRemotoCompleto && manifiestoRemoto) {
                // Manifiesto ligero ya leido: no hace falta bajar la
                // fila entera; las partes solo se resuelven si hay que
                // archivar la version anterior.
                remoteRow = {
                    snapshot: { __sp_parts_v1: manifiestoRemoto },
                    snapshot_hash: remoteHash,
                    updated_at: remoteMeta.updated_at,
                    updated_by: remoteMeta.updated_by
                };
                // Conflicto/forzado/vaciado con manifiesto: NO se
                // descargan las partes para archivar. Se archiva el
                // manifiesto ligero con sus referencias inmutables y
                // solo se resuelven si David restaura esa version.
            } else if (necesitaRemotoCompleto) {
                etapaSync = 'leer la copia anterior';
                remoteRow = await fetchRemoteSnapshotRow({ sinResolver: true });
                if (remoteRow && remoteRow.snapshot) {
                    remoteHash = remoteRow.snapshot_hash || remoteHash;
                    if (esManifiestoPartes(remoteRow.snapshot)) {
                        partesPrevias = remoteRow.snapshot.__sp_parts_v1.parts || null;
                    } else if (!remoteHash) {
                        remoteHash = await sha256HexFromText(await serializarJsonPorTrozos(remoteRow.snapshot, false));
                    }
                }
            }

            // Fusión general antes de subir: si la nube cambió desde
            // nuestra base (conflicto), es subida forzada o falta en
            // local algo que la última sincronización conocía, se lee
            // la copia remota completa y se fusiona tres vías. Si no
            // se puede leer, se aborta: nunca sobrescribir a ciegas.
            if (remoteMeta && fusionSnapshot()) {
                var agendaLocalPush = localSnapshot.agendaData || {};
                var idsLocalesPush = idsCarteraAgenda(agendaLocalPush);
                var borradasLocalesPush = {};
                (agendaLocalPush.carteraBorradas || []).forEach(function (t) {
                    if (t && t.id) borradasLocalesPush[t.id] = true;
                });
                var faltanConocidas = (meta.lastCarteraIds || []).some(function (id) {
                    return idsLocalesPush.indexOf(id) === -1 &&
                        !borradasLocalesPush[id];
                });
                var nubeDistinta = !!(remoteHash &&
                    remoteHash !== lastSyncedHash);
                if (isForce || conflicto || faltanConocidas || nubeDistinta ||
                    agendaPendientePrevia) {
                    etapaSync = 'fusionar con la nube';
                    var filaRemotaFusion = await fetchRemoteSnapshotRow();
                    if (!filaRemotaFusion || !filaRemotaFusion.snapshot) {
                        throw new Error('No pude leer la copia de la nube; no sobrescribo');
                    }
                    var remotoFusion = await restoreSnapshotFromCloud(
                        filaRemotaFusion.snapshot);
                    var basePush = await leerBaseSync();
                    if (filaRemotaFusion._partesNoResueltas &&
                        filaRemotaFusion._partesNoResueltas.agendaData) {
                        // Agenda remota inaccesible: no bloquear todo
                        // ni pisarla. Se fusiona el resto usando la
                        // agenda base como ancestro y el manifiesto
                        // nuevo conserva la parte remota de agenda.
                        agendaParcial =
                            filaRemotaFusion._partesNoResueltas.agendaData;
                        remotoFusion = Object.assign({}, remotoFusion, {
                            agendaData: (basePush && basePush.agendaData) ||
                                localSnapshot.agendaData || {}
                        });
                        baseParcial = Object.assign({}, remotoFusion);
                    }
                    var fusionSubida = fusionSnapshot().fusionarSnapshots(
                        basePush, localSnapshot, remotoFusion,
                        { preferida: 'local' });
                    if (fusionSubida.difiereLocal) {
                        var localAntesFusion = localSnapshot;
                        localSnapshot = fusionSubida.snapshot;
                        await applySnapshotLocally(localSnapshot,
                            localAntesFusion);
                        localHash = await computeLocalSnapshotHash(localSnapshot);
                        cloudSnapshot = await serializeSnapshotForCloud(
                            localSnapshot, activeUser.id);
                        infoPartes = await prepararPartes(cloudSnapshot);
                        _prepSubidaCache = { localHash: localHash,
                            cloudSnapshot: cloudSnapshot,
                            infoPartes: infoPartes };
                        cloudHash = infoPartes.hash;
                        localCount = contarContenido(localSnapshot);
                    }
                    guardarBaseSync(remotoFusion);
                }
            }

            const cuentaRemota = manifiestoRemoto &&
                    typeof manifiestoRemoto.contentCount === 'number'
                ? manifiestoRemoto.contentCount
                : (remoteRow && esManifiestoPartes(remoteRow.snapshot)
                    ? remoteRow.snapshot.__sp_parts_v1.contentCount : null);
            const drastico = !!((remoteRow && remoteRow.snapshot && !esManifiestoPartes(remoteRow.snapshot) &&
                esVaciadoDrastico(localSnapshot, remoteRow.snapshot)) ||
                (typeof cuentaRemota === 'number' && cuentaRemota >= 20 &&
                    localCount < cuentaRemota * 0.5));
            if (drastico && !isForce) {
                setStatus('error', 'Subida bloqueada por seguridad',
                    'Este dispositivo tiene muchos menos datos que la nube; no sobrescribo la copia buena. Trae la nube o usa Subir ahora si es intencionado.');
                initialSyncDone = true;
                return;
            }
            if (remoteRow && remoteRow.snapshot && remoteHash !== cloudHash &&
                (isForce || conflicto || drastico)) {
                try {
                    etapaSync = 'archivar la version anterior';
                    await archivarFilaRemota(remoteRow, remoteHash,
                        isForce || conflicto || drastico);
                } catch (archError) {
                    if (isForce || conflicto || drastico) throw archError;
                }
            }

            if (!agendaParcial && agendaPendientePrevia &&
                manifiestoRemoto && manifiestoRemoto.parts &&
                manifiestoRemoto.parts.agendaData &&
                manifiestoRemoto.parts.agendaData.h ===
                    agendaPendientePrevia.h &&
                remoteHash && remoteHash === lastSyncedHash) {
                // Nube sin cambios desde la sync parcial y fusion
                // no ejecutada: conservar la parte remota igual.
                agendaParcial = manifiestoRemoto.parts.agendaData;
            }
            if (agendaParcial) {
                // Sync parcial: el manifiesto nuevo apunta agenda a
                // la parte REMOTA intacta; solo suben las demas
                // secciones fusionadas. La agenda local queda
                // pendiente de fusion, nunca pisa la de la web.
                infoPartes = {
                    parts: Object.assign({}, infoPartes.parts),
                    hash: infoPartes.hash,
                    totalBytes: infoPartes.totalBytes
                };
                infoPartes.parts.agendaData = Object.assign(
                    {}, agendaParcial);
                delete infoPartes.parts.agendaData.inl;
                delete infoPartes.parts.agendaData._gzBytes;
                cloudHash = await hashInfoPartes(infoPartes);
                infoPartes.hash = cloudHash;
                _prepSubidaCache = null;
                if (remoteHash && cloudHash === remoteHash) {
                    // Nada mas que subir: solo queda fusionar agenda
                    // cuando su descarga responda.
                    pendingLocalSync = true;
                    initialSyncDone = true;
                    lastSyncedHash = remoteHash;
                    lastSeenRemoteHash = remoteHash;
                    lastLocalSnapshotHash = '';
                    if (baseParcial) guardarBaseSync(baseParcial);
                    saveMeta(Object.assign({
                        lastSyncedHash: remoteHash,
                        lastLocalHash: localHash,
                        lastParts: infoPartes.parts,
                        lastRemoteFormat: 'parts',
                        agendaPendienteFusion: agendaParcial,
                        agendaProximoIntento: Date.now() + 60000,
                        agendaPendienteLocalHash: localHash
                    }, metaCartera(localSnapshot)));
                    setStatus('syncing', 'Sincronizacion parcial',
                        'El resto esta al dia; la agenda de la nube se fusionara cuando responda la descarga. Tus datos locales estan intactos.');
                    setSyncLight('pending');
                    setTimeout(function () {
                        scheduleSync('agenda-pendiente', 0);
                    }, 60000);
                    return;
                }
            }

            const nowIso = new Date().toISOString();
            let snapshotParaNube = cloudSnapshot;
            let formatoNube = 'full';
            try {
                etapaSync = 'subir las partes cambiadas';
                var subidaPartes = await subirPartesCambiadas(
                    cloudSnapshot, infoPartes, partesPrevias);
                var inlinePartes = await construirInline(
                    cloudSnapshot, infoPartes, subidaPartes.cambiadas,
                    agendaParcial ? { agendaData: true } : null);
                snapshotParaNube = manifiestoDesdeInfo(
                    infoPartes, cloudSnapshot, inlinePartes);
                formatoNube = 'parts';
            } catch (partesError) {
                // En sync parcial nunca caer a formato entero: eso
                // pisaria la agenda remota con la local.
                if (agendaParcial) throw partesError;
                // Respaldo seguro: formato entero de siempre.
                snapshotParaNube = cloudSnapshot;
                formatoNube = 'full';
            }
            const payload = {
                user_id: activeUser.id,
                snapshot: snapshotParaNube,
                snapshot_hash: cloudHash,
                updated_by: getDeviceId(),
                app_version: localSnapshot.version || '1.0',
                updated_at: nowIso
            };

            const client = getSupabaseClient();
            let result = null;
            if (remoteMeta && remoteHash) {
                // Escritura condicionada al hash leido: si el otro
                // dispositivo escribio entre la lectura de metadatos y
                // esta subida, no se pisa su cambio a ciegas ni se
                // reintenta el mismo payload contra el hash nuevo
                // (eso hacia ganar una copia vieja de 5 tarjetas sobre
                // la nueva de 6). Se archiva la version entrante y se
                // relanza la subida desde cero, que fusiona Cartera
                // con la nube actual antes de escribir.
                var hashEsperado = remoteHash;
                for (var intentoCas = 0; intentoCas < 1 && !result; intentoCas++) {
                    etapaSync = formatoNube === 'parts'
                        ? 'confirmar el manifiesto' : 'subir la copia completa';
                    result = await llamadaConReintentosRed(function () {
                        return client
                            .from(CONFIG.snapshotTable)
                            .update(payload)
                            .eq('user_id', activeUser.id)
                            .eq('snapshot_hash', hashEsperado)
                            .select('updated_at, snapshot_hash, updated_by')
                            .single();
                    });
                    if (!result.error) break;
                    const sinFilas = result.error.code === 'PGRST116' ||
                        /no rows|0 rows/i.test(String(result.error.message || ''));
                    if (!sinFilas) throw result.error;
                    result = null;
                    etapaSync = 'leer el estado de la nube';
                    const metaCarrera = await fetchRemoteMetaRow();
                    if (!metaCarrera || !metaCarrera.snapshot_hash) {
                        throw new Error('La nube cambio durante la subida; no sobrescribo');
                    }
                    if (metaCarrera.manifiesto && metaCarrera.manifiesto.parts) {
                        await archivarManifiestoVersion(metaCarrera.manifiesto,
                            metaCarrera.snapshot_hash, true);
                    } else {
                        const actual = await fetchRemoteSnapshotRow({ sinResolver: true });
                        if (!actual || !actual.snapshot) {
                            throw new Error('La nube cambio durante la subida; no sobrescribo');
                        }
                        await archivarFilaRemota(actual,
                            actual.snapshot_hash || metaCarrera.snapshot_hash, true);
                    }
                    pendingLocalSync = true;
                    queuedSync = true;
                    queuedReason = 'fusion-total';
                    setStatus('syncing', 'Fusionando cambios...',
                        'La nube cambio durante la subida; fusiono y reintento sin pisar nada.');
                    return;
                }
            }
            if (!result) {
                etapaSync = formatoNube === 'parts'
                    ? 'confirmar el manifiesto' : 'subir la copia completa';
                result = await llamadaConReintentosRed(function () {
                    return client
                        .from(CONFIG.snapshotTable)
                        .upsert(payload, { onConflict: 'user_id' })
                        .select('updated_at, snapshot_hash, updated_by')
                        .single();
                });
                if (result.error) throw result.error;
            }

            pendingLocalSync = !!agendaParcial;
            reintentosRedSync = 0;
            etapaSync = '';
            if (!agendaParcial || baseParcial) {
                guardarBaseSync(agendaParcial && baseParcial
                    ? baseParcial : localSnapshot);
            }
            lastSyncedHash = result.data && result.data.snapshot_hash ? result.data.snapshot_hash : cloudHash;
            lastSeenRemoteHash = lastSyncedHash;
            lastLocalSnapshotHash = agendaParcial ? '' : localHash;
            initialSyncDone = true;
            saveMeta(Object.assign({
                lastSyncedAt: result.data && result.data.updated_at ? result.data.updated_at : nowIso,
                lastDevice: payload.updated_by,
                lastSyncedHash: lastSyncedHash,
                lastLocalHash: localHash,
                lastRemoteContentCount: localCount,
                lastParts: formatoNube === 'parts' ? infoPartes.parts : (meta.lastParts || null),
                lastRemoteFormat: formatoNube,
                lastPushReason: reason || 'auto',
                agendaPendienteFusion: agendaParcial || null,
                agendaProximoIntento: agendaParcial
                    ? Date.now() + 60000 : 0,
                agendaPendienteLocalHash: agendaParcial ? localHash : ''
            }, metaCartera(localSnapshot)));
            if (formatoNube === 'parts') {
                Object.keys(infoPartes.parts).forEach(function (k) {
                    // La parte remota de agenda conservada no es el
                    // valor local: no envenenar la cache con el.
                    if (agendaParcial && k === 'agendaData') return;
                    cachePartesDescargadas.set(infoPartes.parts[k].path, cloudSnapshot[k]);
                });
            }
            if (agendaParcial) {
                setStatus('syncing', 'Sincronizacion parcial',
                    'El resto ya esta en la nube; la agenda se fusionara cuando responda su descarga. Tus datos locales estan intactos.');
                setSyncLight('pending');
                setTimeout(function () {
                    scheduleSync('agenda-pendiente', 0);
                }, 60000);
            } else {
                setStatus('synced', 'Sincronizacion activa', 'Los cambios locales ya estan en la nube.');
                setSyncLight(queuedSync ? 'pending' : 'synced');
            }
            if (formatoNube === 'parts') limpiarPartesAntiguas(infoPartes);
            if (archivoToca && !agendaParcial) {
                // Historial periodico FUERA de la ruta critica: se
                // archiva en segundo plano la version recien subida
                // (ya en memoria, sin descargar la anterior). Forzado,
                // conflicto y vaciado si archivan la anterior antes.
                archivarVersion(cloudSnapshot, cloudHash, false).catch(function () {});
            }
        } catch (error) {
            pendingLocalSync = true;
            setSyncLight('error');
            if (esErrorRedTransitorio(error) && reintentosRedSync < 8) {
                reintentosRedSync += 1;
                // Backoff de verdad (30 s → 5 min): reintentar cada
                // 15-45 s repitiendo descarga/fusión saturaba la
                // conexión y el hilo (ANR). Datos locales intactos.
                var espera = Math.min(300000,
                    30000 * Math.pow(2, reintentosRedSync - 1));
                recepcionNoAntesDe = Date.now() + espera;
                setStatus('error', 'No pude subir los datos',
                    friendlyErrorMessage(error) +
                    ' Reintento automatico en ' + Math.round(espera / 1000) + ' s.');
                // scheduleSync respeta la cola y el estado pendiente.
                setTimeout(function () { scheduleSync(reason || 'auto-local', 0); }, espera);
            } else {
                setStatus('error', 'No pude subir los datos', friendlyErrorMessage(error));
            }
        } finally {
            syncInFlight = false;
            renderMeta();
            if (queuedSync) {
                const nextReason = queuedReason || 'queued';
                queuedSync = false;
                queuedReason = '';
                scheduleSync(nextReason, 250);
            }
        }
    }

    function scheduleSync(reason, delayMs) {
        pendingLocalSync = true;
        setSyncLight('pending');
        if (applyingRemote) return; // subira al terminar de aplicar
        if (!activeUser || !initialSyncDone) {
            // Cambio hecho antes de que la sync inicial termine (o sin
            // sesion aun): no se pierde, sube en cuanto este lista.
            pendingLocalSync = true;
            return;
        }
        if (!isOnline()) {
            pendingLocalSync = true;
            setStatus('offline', 'Sin internet', 'Los cambios se quedan en este dispositivo hasta volver a conectarte.');
            return;
        }
        clearTimeout(syncTimer);
        syncTimer = setTimeout(function () {
            pushLocalSnapshot(reason || 'auto-local');
        }, typeof delayMs === 'number' ? delayMs : CONFIG.syncDelayMs);
    }

    async function pullLatestRemote(reason) {
        if (!activeUser) return;
        try {
            setSyncLight('remote');
            setStatus('syncing', 'Leyendo nube...', 'Buscando la ultima version remota.');
            const row = await fetchRemoteSnapshotRow();
            if (!row || !row.snapshot) {
                setStatus('auth', 'La nube aun esta vacia', 'Sube primero una version local para inicializar Supabase.');
                return;
            }
            await applyRemoteRow(row, reason || 'manual-pull');
        } catch (error) {
            setStatus('error', 'No pude leer la nube',
                friendlyErrorMessage(error) + ' Reintento automatico en curso.');
            setSyncLight('error');
            setTimeout(function () { comprobarNube('reintento-recepcion'); }, 5000);
        }
    }

    async function runInitialSync() {
        // handleAuthState puede invocarse dos veces al arrancar
        // (onAuthStateChange + getSession): la segunda no debe reaplicar
        // la nube ni recargar la UI otra vez. La bajada manual sigue
        // disponible con pullLatestRemote.
        if (!activeUser || initialSyncRunning || initialSyncDone) return;

        initialSyncRunning = true;
        setStatus('syncing', 'Preparando sincronizacion...', 'Trayendo cambios de la nube.');

        try {
            // Metadatos primero: decidir por hashes sin descargar el
            // snapshot entero (~10 MB) al abrir. El completo solo baja
            // si de verdad hay que aplicarlo.
            const resultados = await Promise.all([
                fetchRemoteMetaRow(),
                readCurrentLocalSnapshot()
            ]);
            const remoteMeta = resultados[0];
            const localSnapshot = resultados[1];

            if (!remoteMeta) {
                initialSyncDone = true;
                if (hasUsableSnapshot(localSnapshot)) {
                    await pushLocalSnapshot('initial-cloud-empty');
                } else {
                    setStatus('auth', 'Sesion lista', 'La nube esta preparada.');
                }
                return;
            }

            let remoteRow = null;
            const obtenerRemoto = async function () {
                if (!remoteRow) remoteRow = await fetchRemoteSnapshotRow();
                return remoteRow;
            };
            const bajar = async function (motivo) {
                const row = await obtenerRemoto();
                if (row && row.snapshot) {
                    await applyRemoteRow(row, motivo);
                } else {
                    initialSyncDone = true;
                    setStatus('auth', 'Sesion lista', 'La nube esta preparada.');
                }
            };

            if (!hasUsableSnapshot(localSnapshot)) {
                await bajar('initial-remote-wins');
                return;
            }

            // Decision por hashes contra la ultima sincronizacion de
            // ESTE dispositivo, no solo por la fecha del snapshot: un
            // guardado local sin cambios reales (al abrir la app) ponia
            // fecha=ahora y parecia mas nuevo que un cambio hecho en la
            // web, asi que la APK no bajaba nada.
            const meta = loadMeta();
            if (meta.lastSyncedHash) lastSyncedHash = meta.lastSyncedHash;
            let remoteHash = remoteMeta.snapshot_hash ||
                (remoteMeta.manifiesto && remoteMeta.manifiesto.hash) || '';
            if (!remoteHash) {
                // Fila antigua sin hash ni manifiesto: hay que bajarla una vez.
                const row = await obtenerRemoto();
                if (!row || !row.snapshot) {
                    initialSyncDone = true;
                    await pushLocalSnapshot('initial-cloud-empty');
                    return;
                }
                remoteHash = await sha256HexFromText(await serializarJsonPorTrozos(row.snapshot, false));
            }
            let localHash = '';
            try { localHash = await computeLocalSnapshotHash(localSnapshot); } catch (e) {}
            const nubeCambio = meta.lastSyncedHash
                ? remoteHash !== meta.lastSyncedHash : null;
            const localCambio = meta.lastLocalHash
                ? !!(localHash && localHash !== meta.lastLocalHash)
                : null;

            const subir = async function (motivo, esConflicto) {
                // En conflicto no se marca la nube como ya sincronizada:
                // pushLocalSnapshot debe ver que cambio desde nuestra
                // base para archivar la version perdedora antes de pisarla.
                if (!esConflicto) lastSyncedHash = remoteHash;
                lastSeenRemoteHash = remoteHash;
                initialSyncDone = true;
                if (!esConflicto) saveMeta({
                    lastSyncedAt: remoteMeta.updated_at || new Date().toISOString(),
                    lastDevice: remoteMeta.updated_by || 'cloud',
                    lastSyncedHash: remoteHash,
                    lastSyncMode: 'auto'
                });
                // OJO: no preseleccionar lastLocalSnapshotHash aqui o
                // pushLocalSnapshot cree que no hay cambios y no sube.
                await pushLocalSnapshot(motivo);
            };

            if (localCambio === false && nubeCambio !== false) {
                await bajar('initial-remote-newer');
                return;
            }
            if (localCambio === true && nubeCambio === false) {
                await subir('initial-local-newer');
                return;
            }
            if (localCambio === true && nubeCambio !== false) {
                // Cambios en los dos sitios: se fusiona tres vías con
                // la base guardada (applyRemoteRow fusiona y re-sube
                // si el resultado difiere de la nube). La copia local
                // queda archivada antes por seguridad.
                try { await archivarVersion(localSnapshot, localHash, true); } catch (e) {}
                await bajar('initial-conflict-merge');
                return;
            }
            if (localCambio === null) {
                // Primera sync con esta logica (sin hash local guardado):
                // si la nube se actualizo despues de la ultima sync de
                // este dispositivo y desde otro, bajarla al abrir.
                const metaStamp = meta.lastSyncedAt ? new Date(meta.lastSyncedAt).getTime() : 0;
                const remoteStamp = remoteMeta.updated_at ? new Date(remoteMeta.updated_at).getTime() : 0;
                if (remoteMeta.updated_by && remoteMeta.updated_by !== getDeviceId() &&
                    remoteStamp > metaStamp + 1000) {
                    await bajar('initial-remote-after-last-sync');
                    return;
                }
                const localStamp = getSnapshotStamp(localSnapshot);
                if (remoteStamp >= localStamp) {
                    await bajar('initial-remote-wins');
                } else {
                    await subir('initial-local-newer');
                }
                return;
            }

            // Sin cambios en ningun sitio: ni descargar ni repintar.
            // Con agenda pendiente, la base hibrida no se pisa con
            // la local y la fusion se reintenta en la subida.
            var agendaPendienteInicial = agendaPendienteMeta();
            lastSyncedHash = remoteHash;
            lastSeenRemoteHash = remoteHash;
            lastLocalSnapshotHash = agendaPendienteInicial ? '' : localHash;
            initialSyncDone = true;
            if (!agendaPendienteInicial) guardarBaseSync(localSnapshot);
            if (agendaPendienteInicial) pendingLocalSync = true;
            saveMeta(Object.assign({
                lastSyncedAt: remoteMeta.updated_at || new Date().toISOString(),
                lastDevice: remoteMeta.updated_by || 'cloud',
                lastSyncedHash: remoteHash,
                lastLocalHash: localHash,
                lastRemoteContentCount: contarContenido(localSnapshot),
                lastSyncMode: 'auto'
            }, metaCartera(localSnapshot)));
            if (agendaPendienteInicial) {
                setStatus('syncing', 'Sincronizacion parcial',
                    'El resto esta al dia; la agenda de la nube se fusionara cuando responda la descarga. Tus datos locales estan intactos.');
            } else {
                setStatus('synced', 'Sincronizacion activa', 'Todo al dia en este dispositivo.');
            }
            setSyncLight(pendingLocalSync ? 'pending' : 'synced');
            if (pendingLocalSync) scheduleSync('pending-after-initial', 0);
        } catch (error) {
            setStatus('error', 'No pude arrancar la sincronizacion',
                friendlyErrorMessage(error) + ' Reintento automatico en curso.');
            setSyncLight('error');
            initialSyncDone = true;
            setTimeout(function () { comprobarNube('reintento-recepcion'); }, 5000);
        } finally {
            renderMeta();
            initialSyncRunning = false;
        }
    }

    async function handleRealtimePayload(payload) {
        if (!payload || !payload.new || !activeUser) return;
        const row = payload.new;
        if (!row.snapshot) return;
        if (row.updated_by && row.updated_by === getDeviceId()) return;
        if (row.snapshot_hash && row.snapshot_hash === lastSyncedHash) return;
        if (row.snapshot_hash && row.snapshot_hash === lastSeenRemoteHash) return;
        lastSeenRemoteHash = row.snapshot_hash || '';
        setSyncLight('remote');
        try {
            etapaSync = 'recibir los cambios de otro dispositivo';
            await applyRemoteRow(await resolverSnapshotFila(row), 'realtime');
        } catch (error) {
            setStatus('error', 'No pude recibir los cambios',
                friendlyErrorMessage(error) + ' Reintento automatico en curso.');
            setSyncLight('error');
            lastSeenRemoteHash = '';
            setTimeout(function () { comprobarNube('reintento-recepcion'); }, 5000);
        }
    }

    async function subscribeToRealtime() {
        const client = getSupabaseClient();
        if (!client || !activeUser) return;

        if (realtimeChannel) {
            try {
                await client.removeChannel(realtimeChannel);
            } catch (error) {
            }
            realtimeChannel = null;
        }

        try {
            if (activeSession && client.realtime && typeof client.realtime.setAuth === 'function') {
                await client.realtime.setAuth(activeSession.access_token);
            }
        } catch (error) {
        }

        realtimeChannel = client
            .channel('seniorplazapp-sync-' + activeUser.id)
            .on('postgres_changes', {
                event: '*',
                schema: 'public',
                table: CONFIG.snapshotTable,
                filter: 'user_id=eq.' + activeUser.id
            }, function (payload) {
                setTimeout(function () {
                    handleRealtimePayload(payload);
                }, 0);
            })
            .subscribe();
    }

    let intentoRefreshSesionExpirada = false;
    function sesionEsValida(session) {
        if (!session || !session.user) return false;
        const expira = Number(session.expires_at || 0);
        return !expira || expira * 1000 > Date.now() + 5000;
    }

    async function handleAuthStateInterno(event, session) {
        activeSession = session || null;
        activeUser = activeSession && activeSession.user ? activeSession.user : null;
        renderMeta();

        let mensajeSinSesion = 'Inicia sesión para acceder a tu espacio privado.';
        if (activeUser && !sesionEsValida(activeSession)) {
            // Sesión caducada pero quizá renovable: seguir en pantalla
            // neutra de carga y solo mostrar el login si renovar falla.
            mensajeSinSesion = 'Tu sesión ha caducado. Vuelve a iniciar sesión.';
            activeSession = null;
            activeUser = null;
            renderMeta();
            if (!intentoRefreshSesionExpirada) {
                intentoRefreshSesionExpirada = true;
                try {
                    const client = getSupabaseClient();
                    const renovada = client ? await client.auth.refreshSession() : null;
                    const nueva = renovada && renovada.data ? renovada.data.session : null;
                    if (sesionEsValida(nueva)) {
                        intentoRefreshSesionExpirada = false;
                        setTimeout(function () { handleAuthState('TOKEN_REFRESHED', nueva); }, 0);
                        return;
                    }
                } catch (error) {}
            }
            session = null;
        }

        if (!activeUser) {
            if (window._cerrarSesionPuerta) window._cerrarSesionPuerta(mensajeSinSesion);
            if (typeof window._cancelarNotificacionesSesion === 'function') window._cancelarNotificacionesSesion();
            initialSyncDone = false;
            lastSyncedHash = '';
            lastSeenRemoteHash = '';
            lastLocalSnapshotHash = '';
            if (realtimeChannel && supabaseClient) {
                try {
                    await supabaseClient.removeChannel(realtimeChannel);
                } catch (error) {
                }
            }
            realtimeChannel = null;
            setStatus('auth', 'Login requerido', 'Accede con tu email para activar la sincronizacion entre la app y la web.');
            return;
        }

        intentoRefreshSesionExpirada = false;
        if (window._confirmarSesionPuerta) window._confirmarSesionPuerta();
        ocultarAvisoSesionFotos();
        setStatus('syncing', 'Sesion iniciada', 'Conectando el dispositivo con Supabase...');
        // Fotos primero en el DOM (barrido), pero el re-embebido del
        // snapshot local espera a la sync inicial: hacerlo tambien
        // antes repintaba la app entera otra vez al refrescar.
        barrerSbassets(document);
        await subscribeToRealtime();
        await runInitialSync();
        reembeberSbassetsLocales();
        barrerSbassets(document);
    }

    // La sesion se anuncia dos veces al arrancar (onAuthStateChange y
    // getSession) y Supabase emite eventos extra al refrescar el token.
    // Procesar cada aviso repetia suscripcion, sync y repintados: la
    // app parecia reiniciarse varias veces tras refrescar. La misma
    // sesion ya procesada solo actualiza el token y no repite nada.
    async function handleAuthState(event, session) {
        const userId = session && session.user ? session.user.id : '';
        if (userId && userId === authProcesadaPara &&
            (authEnCurso || initialSyncRunning || initialSyncDone)) {
            activeSession = session;
            activeUser = session.user;
            if (sesionEsValida(session) && window._confirmarSesionPuerta) window._confirmarSesionPuerta();
            renderMeta();
            try {
                const client = getSupabaseClient();
                if (client && client.realtime && typeof client.realtime.setAuth === 'function' &&
                    session.access_token) {
                    await client.realtime.setAuth(session.access_token);
                }
            } catch (e) {}
            if (authEnCurso) await authEnCurso.catch(function () {});
            return;
        }
        if (userId && authProcesadaPara && userId !== authProcesadaPara) {
            initialSyncDone = false;
            lastSyncedHash = '';
            lastSeenRemoteHash = '';
            lastLocalSnapshotHash = '';
            ultimoHashAplicado = '';
        }
        authProcesadaPara = userId;
        authEnCurso = handleAuthStateInterno(event, session);
        try {
            await authEnCurso;
        } finally {
            authEnCurso = null;
        }
    }


    function esNativoCapacitor() {
        return !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
    }
    function pluginCapacitor(nombre) {
        return window.Capacitor && Capacitor.Plugins ? Capacitor.Plugins[nombre] : null;
    }
    function limpiarUrlOAuthWeb() {
        window._oauthCallbackPendiente = false;
        try {
            if (/^https?:$/.test(location.protocol)) {
                history.replaceState(history.state || {}, '', location.pathname);
            }
        } catch (e) {}
    }
    function parametrosOAuth(urlTexto) {
        try {
            const url = new URL(urlTexto);
            return {
                url: url,
                code: url.searchParams.get('code') || '',
                error: url.searchParams.get('error_description') || url.searchParams.get('error') || '',
                esGoogle: url.searchParams.get('sp_auth') === 'google'
            };
        } catch (e) { return null; }
    }
    async function cerrarNavegadorOAuth() {
        const browser = pluginCapacitor('Browser');
        if (browser && typeof browser.close === 'function') {
            try { await browser.close(); } catch (e) {}
        }
    }
    async function procesarCallbackOAuth(urlTexto, esWeb) {
        const datos = parametrosOAuth(urlTexto);
        if (!datos || (!datos.code && !datos.error)) return false;
        if (esWeb && !datos.esGoogle) return false;
        if (!esWeb) {
            const hostOk = datos.url.hostname === 'auth' && datos.url.pathname.replace(/\/+$/, '') === '/callback';
            if (!hostOk) return false;
        }
        if (datos.code && datos.code === oauthCodigoProcesado) return true;
        if (oauthIntercambioEnCurso) return oauthIntercambioEnCurso;

        oauthIntercambioEnCurso = (async function () {
            await cerrarNavegadorOAuth();
            if (datos.error) {
                if (esWeb) limpiarUrlOAuthWeb();
                if (window._cerrarSesionPuerta) {
                    window._cerrarSesionPuerta('No se pudo entrar con Google. Puedes intentarlo otra vez o usar el código por correo.');
                }
                setStatus('error', 'No pude entrar con Google', friendlyErrorMessage(new Error(datos.error)));
                return 'error';
            }
            oauthCodigoProcesado = datos.code;
            if (window._cerrarSesionPuerta) window._cerrarSesionPuerta('Completando el acceso con Google…', true);
            try {
                await ensureSupabaseLibrary();
                const client = getSupabaseClient();
                if (!client) throw new Error('Supabase no se ha cargado');
                const result = await client.auth.exchangeCodeForSession(datos.code);
                if (result.error) throw result.error;
                if (esWeb) limpiarUrlOAuthWeb();
                const session = result.data ? result.data.session : null;
                if (!sesionEsValida(session)) throw new Error('Google no devolvió una sesión válida');
                setTimeout(function () { handleAuthState('SIGNED_IN', session); }, 0);
            } catch (error) {
                oauthCodigoProcesado = '';
                if (esWeb) limpiarUrlOAuthWeb();
                if (window._cerrarSesionPuerta) {
                    window._cerrarSesionPuerta('No se pudo completar el acceso con Google. Puedes intentarlo otra vez o usar el código por correo.');
                }
                setStatus('error', 'No pude entrar con Google', friendlyErrorMessage(error));
                return 'error';
            }
            return 'ok';
        })();
        try { return await oauthIntercambioEnCurso; }
        finally { oauthIntercambioEnCurso = null; }
    }
    function registrarRetornoOAuthNativo() {
        if (!esNativoCapacitor() || oauthDeepLinkRegistrado) return;
        const app = pluginCapacitor('App');
        if (!app || typeof app.addListener !== 'function') return;
        oauthDeepLinkRegistrado = true;
        try {
            const registro = app.addListener('appUrlOpen', function (event) {
                if (event && event.url) procesarCallbackOAuth(event.url, false);
            });
            if (registro && typeof registro.catch === 'function') registro.catch(function () {});
        } catch (e) {}
        if (typeof app.getLaunchUrl === 'function') {
            app.getLaunchUrl().then(function (launch) {
                if (launch && launch.url) procesarCallbackOAuth(launch.url, false);
            }).catch(function () {});
        }
    }
    async function redirectNativoGoogle() {
        let appId = 'com.seniorplazapk.nueva';
        const app = pluginCapacitor('App');
        if (app && typeof app.getInfo === 'function') {
            try {
                const info = await app.getInfo();
                if (info && /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/i.test(info.id || '')) appId = info.id;
            } catch (e) {}
        }
        return appId + '://auth/callback';
    }
    function redirectWebGoogle() {
        const path = location.pathname || '/seniorplazapp/mis-activos';
        const limpio = /^\/seniorplazapp\/[a-z0-9-]+\/?$/i.test(path)
            ? path.replace(/\/$/, '')
            : '/seniorplazapp/mis-activos';
        return location.origin + limpio + '?sp_auth=google';
    }
    async function entrarConGoogle(button) {
        setButtonBusy(button, true, 'Abriendo Google…');
        try {
            await ensureSupabaseLibrary();
            const client = getSupabaseClient();
            if (!client) throw new Error('Supabase no se ha cargado');
            const nativo = esNativoCapacitor();
            const redirectTo = nativo ? await redirectNativoGoogle() : redirectWebGoogle();
            const result = await client.auth.signInWithOAuth({
                provider: 'google',
                options: {
                    redirectTo: redirectTo,
                    skipBrowserRedirect: nativo,
                    queryParams: { prompt: 'select_account' }
                }
            });
            if (result.error) throw result.error;
            if (nativo) {
                const browser = pluginCapacitor('Browser');
                const url = result.data && result.data.url;
                if (!browser || typeof browser.open !== 'function' || !url) {
                    throw new Error('Esta APK todavía no incluye el navegador seguro para Google. Instala la APK nueva o entra con código.');
                }
                await browser.open({ url: url });
                setStatus('auth', 'Google abierto', 'Elige tu cuenta; al terminar volverás automáticamente a seniorplazapp.');
            }
        } catch (error) {
            setStatus('error', 'No pude abrir Google', friendlyErrorMessage(error));
            if (window._cerrarSesionPuerta && !window._sesionConfirmada) {
                window._cerrarSesionPuerta('No se pudo abrir Google. Puedes intentarlo otra vez o usar el código por correo.');
            }
        } finally {
            setButtonBusy(button, false);
        }
    }

    async function sendOtp(button, origen) {
        try {
            await ensureSupabaseLibrary();
        } catch (error) {
            if (window._cerrarSesionPuerta) window._cerrarSesionPuerta('No se pudo comprobar la sesión. Inicia sesión de nuevo.');
            setStatus('error', 'Supabase no se ha cargado', friendlyErrorMessage(error));
            return;
        }

        const client = getSupabaseClient();
        if (!client) {
            setStatus('error', 'Supabase no se ha cargado', 'Revisa tu conexion y vuelve a intentarlo.');
            return;
        }

        const emailId = origen === 'sesion' ? 'sesionEmail' : 'cloudSyncEmail';
        const email = String((byId(emailId) && byId(emailId).value) || '').trim().toLowerCase();
        if (!email) {
            setStatus('error', 'Falta el email', 'Introduce tu correo electrónico para recibir el código.');
            return;
        }

        safeStorageSet(CONFIG.emailKey, email);
        setButtonBusy(button, true, 'Enviando...');
        setStatus('syncing', 'Enviando codigo OTP...', 'Revisa tu correo y escribe el codigo de 6 digitos.');

        try {
            const result = await client.auth.signInWithOtp({
                email: email,
                options: {
                    shouldCreateUser: true
                }
            });

            if (result.error) throw result.error;
            setStatus('auth', 'Codigo enviado', 'Ya puedes introducir el OTP recibido por email.');
        } catch (error) {
            setStatus('error', 'No pude enviar el codigo', friendlyErrorMessage(error));
        } finally {
            setButtonBusy(button, false);
        }
    }

    async function verifyOtp(button, origen) {
        try {
            await ensureSupabaseLibrary();
        } catch (error) {
            setStatus('error', 'Supabase no se ha cargado', friendlyErrorMessage(error));
            return;
        }

        const client = getSupabaseClient();
        if (!client) {
            setStatus('error', 'Supabase no se ha cargado', 'La libreria cloud no esta disponible ahora mismo.');
            return;
        }

        const emailId = origen === 'sesion' ? 'sesionEmail' : 'cloudSyncEmail';
        const otpId = origen === 'sesion' ? 'sesionOtp' : 'cloudSyncOtp';
        const email = String((byId(emailId) && byId(emailId).value) || '').trim().toLowerCase();
        const token = String((byId(otpId) && byId(otpId).value) || '').trim();
        if (!email || !token) {
            if (origen === 'sesion' && typeof window._sesionOtpError === 'function') window._sesionOtpError();
            setStatus('error', 'Faltan datos', 'Necesitas email y codigo OTP para iniciar sesion.');
            return;
        }

        safeStorageSet(CONFIG.emailKey, email);
        setButtonBusy(button, true, 'Entrando...');
        setStatus('syncing', 'Verificando codigo...', 'Creando la sesion segura para web y app.');

        try {
            const result = await client.auth.verifyOtp({
                email: email,
                token: token,
                type: 'email'
            });

            if (result.error) throw result.error;
            if (origen === 'sesion' && typeof window._sesionOtpExito === 'function') window._sesionOtpExito();
            if (byId(otpId)) byId(otpId).value = '';
            const sesionOtp = result.data ? result.data.session : null;
            // Fuera del lock de auth: llamar a Supabase dentro de
            // verifyOtp/onAuthStateChange puede bloquearse en cola.
            setTimeout(function () { handleAuthState('SIGNED_IN', sesionOtp); }, 0);
        } catch (error) {
            if (origen === 'sesion' && typeof window._sesionOtpError === 'function') window._sesionOtpError();
            setStatus('error', 'No pude iniciar sesion', friendlyErrorMessage(error));
        } finally {
            setButtonBusy(button, false);
        }
    }

    async function signOutCloud() {
        // Ocultar primero, sin esperar red: ningún dato personal debe
        // seguir visible mientras Supabase confirma el cierre.
        if (window._cerrarSesionPuerta) window._cerrarSesionPuerta('Cerrando sesión…', true);
        if (typeof window._cancelarNotificacionesSesion === 'function') {
            try { await window._cancelarNotificacionesSesion(); } catch (error) {}
        }
        try {
            await ensureSupabaseLibrary();
            const client = getSupabaseClient();
            if (client) await client.auth.signOut({ scope: 'local' });
        } catch (error) {
            // Aunque falle la red, la puerta ya está cerrada y la recarga
            // limpia DOM/memoria; no se borra snapshot local ni nube.
        }
        try { await handleAuthState('SIGNED_OUT', null); } catch (error) {}
        location.reload();
    }

    function hookSavePipeline() {
        instalarHooksFluidez();
        if (typeof window.guardarDatos !== 'function') return false;
        if (window.guardarDatos.__supabaseWrapped) return true;

        const originalSave = window.guardarDatos;
        const wrappedSave = function () {
            // Edición local con repintado de recepción en idle: no
            // reconstruir bajo la edición. Las secciones sucias quedan
            // marcadas y guardarDatos fusiona contra la DB recibida
            // (y repinta él si la fusión difiere de lo local).
            cancelarRepintadoProgramado();
            const result = originalSave.apply(this, arguments);
            scheduleSync('auto-local', CONFIG.syncDelayMs);
            return result;
        };

        wrappedSave.__supabaseWrapped = true;
        window.guardarDatos = wrappedSave;
        return true;
    }

    async function initSupabaseSync() {
        renderMeta();
        registrarRetornoOAuthNativo();

        try {
            await ensureSupabaseLibrary();
        } catch (error) {
            setStatus('error', 'Supabase no se ha cargado', friendlyErrorMessage(error));
            return;
        }

        const client = getSupabaseClient();
        if (!client) {
            if (window._cerrarSesionPuerta) window._cerrarSesionPuerta('No se pudo comprobar la sesión. Inicia sesión de nuevo.');
            setStatus('error', 'Supabase no se ha cargado', 'La app seguira funcionando en local hasta que haya conexion.');
            return;
        }

        hookSavePipeline();
        setStatus('auth', 'Login requerido', 'Accede con tu email para activar la sincronizacion entre movil y web.');

        client.auth.onAuthStateChange(function (event, session) {
            setTimeout(function () {
                handleAuthState(event, session);
            }, 0);
        });

        (async function () {
            hookSavePipeline();
            try {
                if (await procesarCallbackOAuth(location.href, true) === 'ok') return;
                const result = await client.auth.getSession();
                if (result.error) throw result.error;
                await handleAuthState('INITIAL_SESSION', result.data ? result.data.session : null);
            } catch (error) {
                if (window._cerrarSesionPuerta) window._cerrarSesionPuerta('No se pudo comprobar la sesión. Inicia sesión de nuevo.');
                setStatus('error', 'No pude recuperar la sesion', friendlyErrorMessage(error));
            }
        })();

        window.addEventListener('online', function () {
            if (activeUser) {
                setStatus('syncing', 'Conexion recuperada', 'Conectando con la nube...');
                if (initialSyncDone) {
                    comprobarNube('online');
                } else {
                    runInitialSync();
                }
            } else {
                setStatus('auth', 'Login requerido', 'La conexion ha vuelto. Inicia sesion para sincronizar.');
            }
        });

        window.addEventListener('offline', function () {
            setStatus('offline', 'Sin internet', 'Tus cambios siguen guardandose en este dispositivo.');
        });

        document.addEventListener('visibilitychange', function () {
            if (!document.hidden && activeUser) {
                hookSavePipeline();
                if (initialSyncDone) comprobarNube('visibility-return');
                else runInitialSync();
            } else if (document.hidden && activeUser && initialSyncDone && pendingLocalSync) {
                // Cambio hecho y app/pestana cerrada enseguida: subir ya.
                pushLocalSnapshot('visibility-hide');
            }
        });
        window.addEventListener('focus', function () {
            if (activeUser && initialSyncDone) comprobarNube('focus-return');
        });
        window.addEventListener('pageshow', function () {
            if (activeUser && initialSyncDone) comprobarNube('pageshow-return');
        });
        // Red de seguridad si realtime no entrega el cambio: lectura
        // ligera de metadatos cada 5 s con la app visible.
        setInterval(function () {
            if (!document.hidden && activeUser && initialSyncDone) {
                comprobarNube('poll');
            }
        }, 5000);
    }

    async function comprobarNube(reason) {
        if (!activeUser || applyingRemote || syncInFlight) return;
        // Tras un fallo de recepcion, esperar de verdad (10/20/40/60 s)
        // en vez de reintentar la descarga completa cada 5 s de poll:
        // ese martilleo saturaba la conexion y cada reintento cortaba.
        if (reason !== 'online' && Date.now() < recepcionNoAntesDe) return;
        if (comprobandoNube) {
            // Una comprobacion colgada no bloquea la recepcion para
            // siempre: pasados 45 s se da por muerta y se reintenta
            // (applyRemoteRow deduplica por hash si la vieja vuelve).
            if (Date.now() - comprobandoDesde < 45000) return;
            comprobandoNube = false;
        }
        comprobandoNube = true;
        comprobandoDesde = Date.now();
        try {
            etapaSync = 'comprobar si hay cambios en la nube';
            var metaRow = await fetchRemoteMetaRow();
            if (metaRow && metaRow.snapshot_hash &&
                metaRow.snapshot_hash !== lastSyncedHash &&
                metaRow.updated_by !== getDeviceId()) {
                setSyncLight('remote');
                etapaSync = 'recibir los cambios de otro dispositivo';
                var row;
                if (metaRow.manifiesto && metaRow.manifiesto.parts) {
                    // El manifiesto ligero ya trae las partes: no hace
                    // falta descargar la fila completa otra vez.
                    row = await resolverSnapshotFila({
                        snapshot: { __sp_parts_v1: metaRow.manifiesto },
                        snapshot_hash: metaRow.snapshot_hash,
                        updated_at: metaRow.updated_at,
                        updated_by: metaRow.updated_by
                    });
                } else {
                    row = await fetchRemoteSnapshotRow();
                }
                if (row && row.snapshot) {
                    await applyRemoteRow(row, reason || 'auto-check');
                    return;
                }
                throw new Error('La nube no devolvio la copia recibida');
            }
            etapaSync = '';
            fallosRecepcion = 0;
            recepcionNoAntesDe = 0;
            if (pendingLocalSync) scheduleSync(reason || 'auto-check', 0);
            else if (syncLightState === 'remote' || syncLightState === 'error') {
                setSyncLight('synced');
            }
        } catch (e) {
            // Antes este catch tragaba el error y la lucecita se
            // quedaba azul parpadeando sin actualizar ni avisar.
            fallosRecepcion += 1;
            var esperaRecepcion = Math.min(60000,
                10000 * Math.pow(2, fallosRecepcion - 1));
            recepcionNoAntesDe = Date.now() + esperaRecepcion;
            setStatus('error', 'No pude recibir los cambios',
                friendlyErrorMessage(e) + ' Reintento automatico en ' +
                Math.round(esperaRecepcion / 1000) + ' s.');
            setSyncLight('error');
            lastSeenRemoteHash = '';
        }
        finally { comprobandoNube = false; }
    }

    window.cloudSyncVerVersiones = function () {
        var caja = byId('cloudSyncVersiones');
        if (caja && caja.style.display !== 'none' && caja.innerHTML) {
            caja.style.display = 'none';
            caja.innerHTML = '';
            return;
        }
        pintarVersiones();
    };
    window._cloudSyncLightState = function () { return syncLightState; };

    window.cloudSyncEntrarConGoogle = function (button) {
        entrarConGoogle(button);
    };

    window.cloudSyncEnviarCodigo = function (button, origen) {
        sendOtp(button, origen);
    };

    window.cloudSyncVerificarCodigo = function (button, origen) {
        return verifyOtp(button, origen);
    };

    window.cloudSyncCerrarSesion = function () {
        signOutCloud();
    };

    window.cloudSyncForcePush = function (button) {
        setButtonBusy(button, true, 'Subiendo...');
        pushLocalSnapshot('manual-push').finally(function () {
            setButtonBusy(button, false);
        });
    };

    window.cloudSyncForcePull = function (button) {
        setButtonBusy(button, true, 'Bajando...');
        pullLatestRemote('manual-pull').finally(function () {
            setButtonBusy(button, false);
        });
    };

    /* Sync al abrir, sin esperar a idle ni a entrar en Copia de
       seguridad: el hook de guardado se instala ya (los cambios hechos
       mientras carga Supabase quedan en cola) y la sync inicial arranca
       en cuanto el script se ejecuta. */
    instalarHooksFluidez();
    hookSavePipeline();
    initSupabaseSync();
})();