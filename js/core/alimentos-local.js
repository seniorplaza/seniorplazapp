// ── BASE DE ALIMENTOS LOCAL (carga bajo demanda) ─────────────────────────────
// El catálogo de OpenFoodFacts (137.371 alimentos) ya no viaja incrustado en
// un JS que se descarga y se ejecuta en cada arranque. Vive en
// data/alimentos-v1-parte1..4.json (4 archivos de ~2,9 MB; un único JSON de
// 11,6 MB era rechazado al subirlo al repositorio) y solo se descarga cuando
// hace falta: en la primera búsqueda de alimentos o al entrar en Nutrición
// (precarga en tiempo idle). Las 4 partes se descargan en paralelo y se
// concatenan en orden, reproduciendo el catálogo original.
// Tras descargarlo se guarda en IndexedDB con su versión, así que en visitas
// siguientes se lee de ahí sin volver a descargar los ~11,6 MB.
//
// Contrato que se mantiene para el llamante
// (js/features/nutricion/nutricion-core-modales-registros.js):
//   window._buscarAlimentosLocal(q) -> Promise con hasta 8 resultados
//   { n, m, k, p, c, g }, en el mismo orden y con el mismo criterio que antes
//   (todas las palabras de la consulta contenidas en el nombre, sin
//   distinguir mayúsculas). Si el catálogo no se puede cargar, resuelve []
//   para que el llamante use su fallback a la API de OpenFoodFacts.
(function () {
    var DB_NAME = 'SeniorPlazAlimentosDB';
    var DB_VERSION = 2;
    var STORE = 'alimentos';
    var META_STORE = 'meta';
    var CATALOGO_VERSION = 'alimentos-v1';
    var META_CLAVE = 'catalogo';

    var scriptUrl = document.currentScript && document.currentScript.src;
    var CATALOGO_URLS = [1, 2, 3, 4].map(function (parte) {
        var ruta = 'data/alimentos-v1-parte' + parte + '.json';
        return scriptUrl ? new URL('../../' + ruta, scriptUrl).href : ruta;
    });

    window._alimentosIndex = null;
    var _cargaPromise = null;
    var _generacionCarga = 0; // sube al liberar: una carga en curso no retiene el catálogo al terminar
    var _enNutricion = false;

    function abrirDB() {
        return new Promise(function (resolve, reject) {
            var req = indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = function (e) {
                var db = e.target.result;
                if (!db.objectStoreNames.contains(STORE)) {
                    var store = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
                    store.createIndex('nombre', 'n', { unique: false });
                }
                if (!db.objectStoreNames.contains(META_STORE)) {
                    db.createObjectStore(META_STORE, { keyPath: 'clave' });
                }
            };
            req.onsuccess = function (e) { resolve(e.target.result); };
            req.onerror = function (e) { reject(e.target.error); };
        });
    }

    function leerDeIndexedDB() {
        return abrirDB().then(function (db) {
            return new Promise(function (resolve) {
                var tx = db.transaction([STORE, META_STORE], 'readonly');
                var metaReq = tx.objectStore(META_STORE).get(META_CLAVE);
                metaReq.onsuccess = function () {
                    var meta = metaReq.result;
                    if (!meta || meta.version !== CATALOGO_VERSION || !meta.total) {
                        resolve(null);
                        return;
                    }
                    var todosReq = tx.objectStore(STORE).getAll();
                    todosReq.onsuccess = function () {
                        var datos = todosReq.result;
                        // getAll devuelve por clave autoincremental, es decir,
                        // en el orden original del catálogo.
                        resolve(datos && datos.length === meta.total ? datos : null);
                    };
                    todosReq.onerror = function () { resolve(null); };
                };
                metaReq.onerror = function () { resolve(null); };
                tx.onerror = function () { resolve(null); };
            });
        }).catch(function () { return null; });
    }

    function guardarEnIndexedDB(datos) {
        return abrirDB().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction([STORE, META_STORE], 'readwrite');
                var store = tx.objectStore(STORE);
                store.clear();
                datos.forEach(function (a) {
                    var copia = { n: a.n, k: a.k, p: a.p, c: a.c, g: a.g };
                    if (a.m) copia.m = a.m;
                    store.add(copia);
                });
                tx.objectStore(META_STORE).put({
                    clave: META_CLAVE,
                    version: CATALOGO_VERSION,
                    total: datos.length,
                    guardadoEn: Date.now()
                });
                tx.oncomplete = function () { resolve(); };
                tx.onerror = function (e) { reject(e.target.error); };
            });
        });
    }

    function descargarCatalogo() {
        // Las 4 partes en paralelo; Promise.all conserva el orden de
        // CATALOGO_URLS al concatenar, y si alguna parte falla rechaza todo:
        // la búsqueda resuelve [] y la siguiente reintenta la descarga.
        return Promise.all(CATALOGO_URLS.map(function (url) {
            return fetch(url).then(function (res) {
                if (!res.ok) throw new Error('Catálogo de alimentos: HTTP ' + res.status + ' en ' + url);
                return res.json();
            }).then(function (parte) {
                if (!Array.isArray(parte) || parte.length === 0) {
                    throw new Error('Parte del catálogo de alimentos vacía o no válida: ' + url);
                }
                return parte;
            });
        })).then(function (partes) {
            return partes.reduce(function (todos, parte) { return todos.concat(parte); }, []);
        });
    }

    function cargarCatalogo() {
        if (window._alimentosIndex) return Promise.resolve(window._alimentosIndex);
        if (_cargaPromise) return _cargaPromise;
        var generacion = _generacionCarga;
        _cargaPromise = leerDeIndexedDB().then(function (guardados) {
            if (guardados) return guardados;
            return descargarCatalogo().then(function (datos) {
                // Guardar en segundo plano: la búsqueda no espera a que
                // IndexedDB escriba los 137.371 registros.
                guardarEnIndexedDB(datos).then(function () {
                    console.log('Base de alimentos guardada en IndexedDB ✅');
                }).catch(function (e) {
                    console.warn('No se pudo guardar el catálogo de alimentos en IndexedDB:', e);
                });
                return datos;
            });
        }).then(function (datos) {
            // Si se liberó mientras cargaba (salió de Nutrición), la búsqueda
            // en curso recibe los datos pero no quedan retenidos en memoria.
            if (generacion === _generacionCarga) {
                window._alimentosIndex = datos;
            }
            console.log('Índice de alimentos en memoria listo ✅', datos.length);
            return datos;
        }).catch(function (e) {
            if (generacion === _generacionCarga) {
                _cargaPromise = null; // permitir reintentar en la siguiente búsqueda
            }
            throw e;
        });
        return _cargaPromise;
    }

    // Precarga opcional sin bloquear: la usa la entrada en Nutrición.
    window._precargarAlimentosLocal = function () {
        return cargarCatalogo().catch(function () { return null; });
    };

    // Búsqueda en memoria — mismo criterio y orden que la versión anterior.
    window._buscarAlimentosLocal = function (q, limite) {
        return cargarCatalogo().then(function (datos) {
            var qLow = q.toLowerCase().trim();
            var palabras = qLow.split(/\s+/).filter(Boolean);
            var resultados = [];
            var max = Math.max(1, Math.min(60, limite || 8));
            for (var i = 0; i < datos.length && resultados.length < max; i++) {
                var nombre = (datos[i].n || '').toLowerCase();
                if (palabras.every(function (p) { return nombre.includes(p); })) {
                    resultados.push(datos[i]);
                }
            }
            return resultados;
        }).catch(function () {
            return []; // el llamante cae a la API de OpenFoodFacts
        });
    };

    // Liberar el catálogo de memoria (~34 MB de heap). Queda guardado en
    // IndexedDB, así que al volver a Nutrición o buscar se recarga desde ahí
    // sin descargar nada.
    function liberarCatalogo() {
        _generacionCarga++;
        window._alimentosIndex = null;
        _cargaPromise = null;
    }
    window._liberarAlimentosLocal = liberarCatalogo;

    // Precargar en tiempo idle solo al entrar en Nutrición, para que el resto
    // de secciones no pague la descarga del catálogo.
    function precargarEnIdle() {
        if (!_enNutricion || window._alimentosIndex || _cargaPromise) return;
        if (typeof requestIdleCallback === 'function') {
            requestIdleCallback(function () { window._precargarAlimentosLocal(); }, { timeout: 3000 });
        } else {
            setTimeout(function () { window._precargarAlimentosLocal(); }, 200);
        }
    }

    if (typeof window.showTab === 'function' && !window.showTab._alimentosPrecarga) {
        var _showTabAnterior = window.showTab;
        var _showTabConPrecarga = function (id) {
            var resultado = _showTabAnterior.apply(this, arguments);
            if (id === 'fitness-nutricion') {
                _enNutricion = true;
                precargarEnIdle();
            } else {
                _enNutricion = false;
                liberarCatalogo();
            }
            return resultado;
        };
        _showTabConPrecarga._alimentosPrecarga = true;
        window.showTab = _showTabConPrecarga;
    }
    if (window.location && window.location.hash === '#fitness-nutricion') {
        _enNutricion = true;
        precargarEnIdle();
    }
})();
// ────────────────────────────────────────────────────────────────────────────
