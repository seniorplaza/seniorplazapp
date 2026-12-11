// Bloqueo opcional con PIN o huella al abrir (desactivado por defecto).
// - Se activa en Copia de seguridad creando un PIN de 4-6 dígitos.
// - El PIN se guarda SOLO como hash SHA-256 con sal en localStorage de
//   este dispositivo; nunca viaja en el snapshot ni a Supabase.
// - En web de escritorio solo PIN (decisión de David); en móvil web
//   huella WebAuthn + PIN de respaldo; en la APK Capacitor, huella
//   nativa con @aparajita/capacitor-biometric-auth (plugin
//   BiometricAuthNative) + PIN. Si el plugin no está (APK antigua)
//   o la huella no está disponible, PIN sin errores.
// - Intentos fallidos con espera creciente. Rebloqueo tras 5 min en
//   segundo plano. Recuperación: borrar los datos del sitio/app quita
//   el bloqueo (y la sesión local); los datos en la nube se recuperan
//   iniciando sesión de nuevo.
(function () {
    'use strict';
    var CLAVE = '_bloqueoPin';
    var REBLOQUEO_MS = 5 * 60 * 1000;
    var desbloqueado = false;
    var ocultoDesde = null;

    function _leer() {
        try { return JSON.parse(localStorage.getItem(CLAVE) || 'null'); } catch (e) { return null; }
    }
    function _escribir(cfg) {
        try {
            if (cfg) localStorage.setItem(CLAVE, JSON.stringify(cfg));
            else localStorage.removeItem(CLAVE);
        } catch (e) {}
    }
    function _activo() { var c = _leer(); return !!(c && c.hash && c.sal); }

    function _bytesHex(buf) {
        return Array.from(new Uint8Array(buf)).map(function (b) {
            return b.toString(16).padStart(2, '0');
        }).join('');
    }
    function _hashPin(pin, sal) {
        var datos = new TextEncoder().encode(sal + ':' + pin);
        return crypto.subtle.digest('SHA-256', datos).then(_bytesHex);
    }
    function _nuevaSal() {
        var a = new Uint8Array(16);
        crypto.getRandomValues(a);
        return _bytesHex(a.buffer);
    }
    function _b64(buf) {
        return btoa(String.fromCharCode.apply(null, Array.from(new Uint8Array(buf))));
    }
    function _deB64(s) {
        return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }).buffer;
    }

    function _esMovil() {
        if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) return true;
        var tactil = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
        return tactil && Math.min(window.innerWidth, window.innerHeight) <= 820;
    }

    // --- Huella: nativa en APK Capacitor, WebAuthn en móvil web ---
    function _esNativo() {
        return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    }
    function _pluginBio() {
        if (!_esNativo() || !window.Capacitor.Plugins) return null;
        return window.Capacitor.Plugins.BiometricAuthNative || null;
    }
    function _autenticarNativo() {
        var plugin = _pluginBio();
        if (!plugin || !plugin.internalAuthenticate) return Promise.reject(new Error('sin plugin'));
        return plugin.internalAuthenticate({
            reason: 'Desbloquea seniorplazapp',
            androidTitle: 'seniorplazapp',
            androidSubtitle: 'Pon tu huella para entrar',
            cancelTitle: 'Usar PIN',
            allowDeviceCredential: false
        }).then(function () { return true; });
    }
    function _huellaDisponible() {
        if (!_esMovil()) return Promise.resolve(false);
        var plugin = _pluginBio();
        if (plugin && plugin.checkBiometry) {
            return plugin.checkBiometry().then(function (r) {
                return !!(r && r.isAvailable);
            }).catch(function () { return false; });
        }
        if (_esNativo()) return Promise.resolve(false);
        if (!window.PublicKeyCredential || !navigator.credentials) return Promise.resolve(false);
        if (!PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) return Promise.resolve(false);
        return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(function () { return false; });
    }
    function _registrarHuella() {
        if (_pluginBio()) {
            // En nativo no hay registro: la huella ya está en el sistema.
            // Se comprueba una vez y se guarda el marcador 'nativa'.
            return _autenticarNativo().then(function () { return 'nativa'; });
        }
        var reto = new Uint8Array(32);
        crypto.getRandomValues(reto);
        return navigator.credentials.create({
            publicKey: {
                challenge: reto,
                rp: { name: 'seniorplazapp', id: location.hostname },
                user: { id: new Uint8Array([1, 2, 3, 4]), name: 'david', displayName: 'David' },
                pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
                authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
                timeout: 60000
            }
        }).then(function (cred) { return cred ? _b64(cred.rawId) : null; });
    }
    function _verificarHuella(credIdB64) {
        if (_pluginBio()) return _autenticarNativo();
        if (_esNativo()) return Promise.reject(new Error('sin plugin'));
        var reto = new Uint8Array(32);
        crypto.getRandomValues(reto);
        return navigator.credentials.get({
            publicKey: {
                challenge: reto,
                rpId: location.hostname,
                allowCredentials: [{ type: 'public-key', id: _deB64(credIdB64) }],
                userVerification: 'required',
                timeout: 60000
            }
        }).then(function (cred) { return !!cred; });
    }

    // --- Pantalla de bloqueo ---
    function _mostrarBloqueo() {
        if (document.getElementById('bloqueoOverlay')) return;
        desbloqueado = false;
        document.documentElement.classList.add('app-bloqueada');
        var cfg = _leer() || {};
        var overlay = document.createElement('div');
        overlay.id = 'bloqueoOverlay';
        overlay.style.cssText = 'position:fixed;inset:0;z-index:999999;background:linear-gradient(to bottom,#0a0f1e,#0f172a,#1e293b);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:28px;box-sizing:border-box;font-family:"Plus Jakarta Sans",sans-serif;';
        var teclas = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map(function (t) {
            return t === '' ? '<span></span>'
                : '<button type="button" data-tecla="' + t + '" style="width:72px;height:72px;border-radius:50%;border:1px solid rgba(148,163,184,0.25);background:rgba(30,41,59,0.7);color:#f1f5f9;font-size:26px;font-weight:700;cursor:pointer;font-family:Manrope,sans-serif;">' + t + '</button>';
        }).join('');
        overlay.innerHTML =
            '<div style="color:#f8fafc;font-size:22px;font-weight:800;">seniorplazapp</div>' +
            '<span class="material-symbols-rounded" style="font-size:64px;color:#34d399;">' + (_esMovil() && cfg.credId ? 'fingerprint' : 'lock') + '</span>' +
            '<div style="color:#cbd5e1;font-size:16px;font-weight:600;text-align:center;">' + (_esMovil() && cfg.credId ? 'Pon tu huella para entrar<br><span style="color:#64748b;font-size:13px;">o entra con tu PIN</span>' : 'Introduce tu PIN') + '</div>' +
            '<div id="bloqueoPuntos" style="display:flex;gap:12px;height:16px;"></div>' +
            '<div id="bloqueoError" style="color:#fb7185;font-size:13px;font-weight:700;min-height:18px;text-align:center;"></div>' +
            '<div style="display:grid;grid-template-columns:repeat(3,72px);gap:14px;">' + teclas + '</div>' +
            (_esMovil() && cfg.credId ? '<button type="button" id="bloqueoHuellaBtn" style="padding:12px 26px;border-radius:999px;border:1px solid rgba(52,211,153,0.5);background:rgba(16,185,129,0.14);color:#34d399;font-size:15px;font-weight:800;cursor:pointer;font-family:inherit;">Usar huella</button>' : '');
        document.body.appendChild(overlay);

        var pin = '';
        var puntos = overlay.querySelector('#bloqueoPuntos');
        var error = overlay.querySelector('#bloqueoError');
        function pintar() {
            puntos.innerHTML = '';
            var n = Math.max(pin.length, 4);
            for (var i = 0; i < n; i++) {
                var p = document.createElement('span');
                p.style.cssText = 'width:14px;height:14px;border-radius:50%;border:2px solid #475569;background:' + (i < pin.length ? '#34d399' : 'transparent') + ';';
                puntos.appendChild(p);
            }
        }
        pintar();
        function desbloquear() {
            desbloqueado = true;
            document.documentElement.classList.remove('app-bloqueada');
            overlay.remove();
        }
        function intentar() {
            var c = _leer() || {};
            var ahora = Date.now();
            if (c.bloqueadoHasta && ahora < c.bloqueadoHasta) {
                error.textContent = 'Espera ' + Math.ceil((c.bloqueadoHasta - ahora) / 1000) + ' s antes de reintentar';
                pin = ''; pintar();
                return;
            }
            _hashPin(pin, c.sal).then(function (h) {
                if (h === c.hash) {
                    c.intentos = 0; c.bloqueadoHasta = 0; _escribir(c);
                    desbloquear();
                } else {
                    c.intentos = (c.intentos || 0) + 1;
                    var espera = c.intentos >= 3 ? Math.min(300, 15 * Math.pow(2, c.intentos - 3)) : 0;
                    c.bloqueadoHasta = espera ? Date.now() + espera * 1000 : 0;
                    _escribir(c);
                    error.textContent = espera
                        ? 'PIN incorrecto. Espera ' + espera + ' s'
                        : 'PIN incorrecto';
                    pin = ''; pintar();
                    if (navigator.vibrate) navigator.vibrate(120);
                }
            });
        }
        overlay.querySelectorAll('[data-tecla]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var t = btn.dataset.tecla;
                error.textContent = '';
                if (t === '⌫') pin = pin.slice(0, -1);
                else if (pin.length < 6) pin += t;
                pintar();
                var c = _leer() || {};
                if (pin.length >= 4 && pin.length === (c.longitud || 4)) intentar();
                else if (pin.length === 6) intentar();
            });
        });
        var btnHuella = overlay.querySelector('#bloqueoHuellaBtn');
        if (btnHuella) {
            var probarHuella = function () {
                _verificarHuella(cfg.credId).then(function (ok) {
                    if (ok) desbloquear();
                    else error.textContent = 'Huella no reconocida, usa tu PIN';
                }).catch(function () {
                    error.textContent = 'La huella no está disponible aquí, usa tu PIN';
                });
            };
            btnHuella.addEventListener('click', probarHuella);
            setTimeout(probarHuella, 400);
        }
    }

    document.addEventListener('visibilitychange', function () {
        if (!_activo()) return;
        if (document.hidden) { ocultoDesde = Date.now(); return; }
        if (desbloqueado && ocultoDesde && Date.now() - ocultoDesde > REBLOQUEO_MS) _mostrarBloqueo();
        ocultoDesde = null;
    });

    // --- Ajustes dentro de Copia de seguridad ---
    function _pintarAjustes() {
        var caja = document.getElementById('bloqueoAjustes');
        if (!caja) return;
        var activo = _activo();
        caja.innerHTML =
            '<div style="display:flex;align-items:center;flex-wrap:wrap;gap:10px 14px;">' +
            '<span class="material-symbols-rounded" style="color:#fb7185;font-size:22px;flex-shrink:0;width:38px;height:38px;display:flex;align-items:center;justify-content:center;border-radius:12px;background:rgba(244,63,94,0.12);border:1px solid rgba(244,63,94,0.28);box-sizing:border-box;">' + (_esMovil() ? 'fingerprint' : 'lock') + '</span>' +
            '<div style="flex:1 1 200px;min-width:0;text-align:left;"><div style="color:#fff1f2;font-size:14px;font-weight:700;line-height:1.35;white-space:nowrap;">' + (_esMovil() ? 'Bloqueo con huella o PIN' : 'Bloqueo con PIN') + '</div>' +
            '<div style="color:#d8a7b0;font-size:12px;line-height:1.5;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + (activo ? 'Activado en este dispositivo' : 'Pide tu PIN al abrir') + '</div></div>' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-left:auto;">' +
            (activo && _esMovil() && !(_leer() || {}).credId ? '<button type="button" id="bloqueoHuellaActivarBtn" style="padding:9px 14px;border-radius:999px;border:1px solid rgba(251,113,133,0.45);background:transparent;color:#fecdd3;font-size:13px;font-weight:800;cursor:pointer;font-family:inherit;white-space:nowrap;">Activar huella</button>' : '') +
            (activo ? '<button type="button" id="bloqueoCambiarBtn" style="padding:9px 14px;border-radius:999px;border:1px solid rgba(251,113,133,0.45);background:transparent;color:#fecdd3;font-size:13px;font-weight:800;cursor:pointer;font-family:inherit;white-space:nowrap;">Cambiar PIN</button>' : '') +
            '<button type="button" id="bloqueoToggleBtn" style="padding:9px 16px;border-radius:999px;border:1px solid rgba(244,63,94,0.55);background:rgba(244,63,94,0.16);color:#fb7185;font-size:13px;font-weight:800;cursor:pointer;font-family:inherit;white-space:nowrap;">' + (activo ? 'Desactivar' : 'Activar') + '</button></div></div>' +
            '<div id="bloqueoForm" style="display:none;margin-top:14px;text-align:left;"></div>';
        caja.querySelector('#bloqueoToggleBtn').addEventListener('click', function () {
            _mostrarForm(caja, activo ? 'desactivar' : 'activar');
        });
        var btnHuellaActivar = caja.querySelector('#bloqueoHuellaActivarBtn');
        if (btnHuellaActivar) btnHuellaActivar.addEventListener('click', function () {
            btnHuellaActivar.disabled = true;
            _huellaDisponible().then(function (ok) {
                if (!ok) { alert('La huella no está disponible en este dispositivo o en esta versión de la app.'); btnHuellaActivar.disabled = false; return; }
                return _registrarHuella().then(function (credId) {
                    var cfg = _leer() || {};
                    if (credId) { cfg.credId = credId; _escribir(cfg); }
                    _pintarAjustes();
                });
            }).catch(function () {
                alert('No se pudo activar la huella. Puedes seguir entrando con tu PIN.');
                btnHuellaActivar.disabled = false;
            });
        });
        var btnCambiar = caja.querySelector('#bloqueoCambiarBtn');
        if (btnCambiar) btnCambiar.addEventListener('click', function () { _mostrarForm(caja, 'cambiar'); });
    }
    function _mostrarForm(caja, modo) {
        var form = caja.querySelector('#bloqueoForm');
        form.style.display = 'block';
        var campo = function (id, etiqueta) {
            return '<label style="display:block;color:#94a3b8;font-size:12px;font-weight:700;margin:10px 0 5px;">' + etiqueta + '</label>' +
                '<input id="' + id + '" type="password" inputmode="numeric" autocomplete="off" maxlength="6" style="width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid rgba(148,163,184,0.3);background:rgba(15,23,42,0.7);color:#f1f5f9;font-size:18px;letter-spacing:6px;text-align:center;">';
        };
        form.innerHTML =
            (modo === 'activar'
                ? '<div style="color:#94a3b8;font-size:12px;line-height:1.55;">Crea un PIN de 4 a 6 dígitos. Solo se guarda en este dispositivo (como huella digital del PIN, nunca el PIN). Si lo olvidas, borrar los datos del sitio o de la app quita el bloqueo, pero también cierra la sesión local: tus datos de la nube se recuperan iniciando sesión de nuevo.</div>' +
                  campo('bloqueoPinNuevo', 'PIN nuevo') + campo('bloqueoPinRepite', 'Repite el PIN')
                : modo === 'cambiar'
                    ? campo('bloqueoPinActual', 'Tu PIN actual') + campo('bloqueoPinNuevo', 'PIN nuevo') + campo('bloqueoPinRepite', 'Repite el PIN nuevo')
                    : campo('bloqueoPinActual', 'Tu PIN actual')) +
            '<div id="bloqueoFormError" style="color:#fb7185;font-size:12.5px;font-weight:700;min-height:17px;margin-top:8px;"></div>' +
            '<button type="button" id="bloqueoConfirmarBtn" style="width:100%;padding:13px;border-radius:14px;border:1px solid rgba(244,63,94,0.55);background:rgba(244,63,94,0.16);color:#fb7185;font-size:14px;font-weight:800;cursor:pointer;font-family:inherit;">' +
            (modo === 'activar' ? 'Activar bloqueo' : modo === 'cambiar' ? 'Cambiar PIN' : 'Desactivar bloqueo') + '</button>';
        form.querySelector('#bloqueoConfirmarBtn').addEventListener('click', function () {
            var error = form.querySelector('#bloqueoFormError');
            if (modo === 'activar') {
                var pin = form.querySelector('#bloqueoPinNuevo').value.trim();
                var repite = form.querySelector('#bloqueoPinRepite').value.trim();
                if (!/^\d{4,6}$/.test(pin)) { error.textContent = 'El PIN debe tener de 4 a 6 dígitos.'; return; }
                if (pin !== repite) { error.textContent = 'Los dos PIN no coinciden.'; return; }
                var sal = _nuevaSal();
                _hashPin(pin, sal).then(function (hash) {
                    var cfg = { sal: sal, hash: hash, longitud: pin.length, intentos: 0, bloqueadoHasta: 0, credId: null };
                    _escribir(cfg);
                    desbloqueado = true;
                    _huellaDisponible().then(function (ok) {
                        if (!ok) { _pintarAjustes(); return; }
                        if (!confirm('¿Quieres desbloquear también con tu huella en este dispositivo?')) { _pintarAjustes(); return; }
                        _registrarHuella().then(function (credId) {
                            if (credId) { cfg.credId = credId; _escribir(cfg); }
                            _pintarAjustes();
                        }).catch(function () { _pintarAjustes(); });
                    });
                });
            } else {
                var actual = form.querySelector('#bloqueoPinActual').value.trim();
                var cfg = _leer() || {};
                _hashPin(actual, cfg.sal || '').then(function (h) {
                    if (h !== cfg.hash) { error.textContent = 'Ese no es tu PIN actual.'; return; }
                    if (modo === 'desactivar') { _escribir(null); _pintarAjustes(); return; }
                    var pin = form.querySelector('#bloqueoPinNuevo').value.trim();
                    var repite = form.querySelector('#bloqueoPinRepite').value.trim();
                    if (!/^\d{4,6}$/.test(pin)) { error.textContent = 'El PIN debe tener de 4 a 6 dígitos.'; return; }
                    if (pin !== repite) { error.textContent = 'Los dos PIN no coinciden.'; return; }
                    var sal = _nuevaSal();
                    _hashPin(pin, sal).then(function (hash) {
                        cfg.sal = sal; cfg.hash = hash; cfg.longitud = pin.length;
                        cfg.intentos = 0; cfg.bloqueadoHasta = 0;
                        _escribir(cfg);
                        _pintarAjustes();
                    });
                });
            }
        });
    }
    function _iniciarAjustes() {
        if (document.getElementById('bloqueoAjustes')) return;
        var botonExportar = document.querySelector('button[onclick*="exportarDatos"]');
        if (!botonExportar || !botonExportar.parentNode) return;
        var caja = document.createElement('div');
        caja.id = 'bloqueoAjustes';
        caja.style.cssText = 'width:100%;box-sizing:border-box;padding:16px;border-radius:14px;border:1px solid rgba(244,63,94,0.32);background:rgba(244,63,94,0.07);margin-bottom:12px;';
        botonExportar.parentNode.insertBefore(caja, botonExportar);
        _pintarAjustes();
    }

    function _iniciar() {
        _iniciarAjustes();
        if (_activo() && !desbloqueado) _mostrarBloqueo();
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', _iniciar);
    } else {
        _iniciar();
    }

    // Para pruebas en local con PIN de ejemplo.
    window._bloqueoPin = { hashPin: _hashPin, nuevaSal: _nuevaSal, activo: _activo };
})();
