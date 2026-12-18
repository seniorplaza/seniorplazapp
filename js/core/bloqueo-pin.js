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
                user: { id: new Uint8Array([1, 2, 3, 4]), name: 'usuario', displayName: 'Usuario' },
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


    // --- Estilo OTP (web y APK/nativo) ---
    function _estilosOtp() {
        if (document.getElementById('bloqueoOtpEstilos')) return;
        var st = document.createElement('style');
        st.id = 'bloqueoOtpEstilos';
        st.textContent =
        '.otp-fila{position:relative;display:flex;gap:8px;align-items:center;}' +
        '.otp-celda{position:relative;width:48px;height:48px;}' +
        '.otp-slot{width:48px;height:48px;border-radius:12px;border:0;background:rgba(38,38,38,.55);color:transparent;caret-color:transparent;text-align:center;font-size:18px;font-weight:600;outline:none;box-shadow:none;transition:box-shadow .25s ease;box-sizing:border-box;padding:0;font-family:inherit;}' +
        '.otp-slot:focus-visible{box-shadow:0 0 0 2px rgba(134,133,147,.5);}' +
        '.otp-fila.error .otp-slot,.otp-fila.error .otp-slot:focus-visible{box-shadow:0 0 0 2px rgba(255,59,48,.7);}' +
        '.otp-punto{position:absolute;inset:0;display:grid;place-items:center;overflow:hidden;pointer-events:none;color:#fff;font-size:18px;font-weight:600;}' +
        '.otp-punto span{display:block;animation:otp-entra .45s cubic-bezier(.34,1.56,.64,1);}' +
        '.otp-punto span.sale{animation:otp-sale .3s ease-in forwards;}' +
        '@keyframes otp-entra{from{transform:translateY(110%);}to{transform:translateY(0);}}' +
        '@keyframes otp-sale{to{transform:translateY(110%);opacity:0;}}' +
        '.otp-cursor{position:absolute;top:50%;left:0;width:2px;height:24px;border-radius:999px;background:#fff;pointer-events:none;transition:transform .35s cubic-bezier(.34,1.4,.64,1);animation:otp-parpadeo 1.1s linear infinite;}' +
        '@keyframes otp-parpadeo{0%,49%{opacity:1;}50%,100%{opacity:0;}}' +
        '.otp-anillo{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0;}' +
        '.otp-anillo rect{fill:none;stroke:#00e68a;stroke-width:2;stroke-linecap:round;stroke-dasharray:100;stroke-dashoffset:100;filter:drop-shadow(0 0 4px rgba(0,230,138,.75));will-change:stroke-dashoffset;}' +
        '.otp-fila.exito .otp-anillo{opacity:1;}' +
        '.otp-fila.exito .otp-anillo rect{animation:otp-dibuja .65s cubic-bezier(.4,0,.2,1) forwards;}' +
        '@keyframes otp-dibuja{to{stroke-dashoffset:0;}}' +
        '.otp-fila.sacude{animation:otp-shake .32s ease-out;}' +
        '@keyframes otp-shake{0%{transform:translateX(0);}25%{transform:translateX(-5px);}50%{transform:translateX(4px);}75%{transform:translateX(-2px);}100%{transform:translateX(0);}}' +
        '@media (prefers-reduced-motion: reduce){.otp-punto span,.otp-punto span.sale,.otp-cursor,.otp-fila.sacude{animation:none!important;transition:none!important;}.otp-fila.exito .otp-anillo rect{animation:none;stroke-dashoffset:0;}}';
        document.head.appendChild(st);
    }

    // --- Pantalla de bloqueo ---
    function _mostrarBloqueo() {
        if (document.getElementById('bloqueoOverlay')) return;
        desbloqueado = false;
        document.documentElement.classList.add('app-bloqueada');
        var cfg = _leer() || {};
        var usarOtp = true;
        var mostrarTeclado = _esNativo();
        _estilosOtp();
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
            (usarOtp ? '<div id="bloqueoOtp"></div>' : '<div id="bloqueoPuntos" style="display:flex;gap:12px;height:16px;"></div>') +
            '<div id="bloqueoError" style="color:#fb7185;font-size:13px;font-weight:700;min-height:18px;text-align:center;"></div>' +
            (mostrarTeclado ? '<div style="display:grid;grid-template-columns:repeat(3,72px);gap:14px;">' + teclas + '</div>' : '') +
            (_esMovil() && cfg.credId ? '<button type="button" id="bloqueoHuellaBtn" style="padding:12px 26px;border-radius:999px;border:1px solid rgba(52,211,153,0.5);background:rgba(16,185,129,0.14);color:#34d399;font-size:15px;font-weight:800;cursor:pointer;font-family:inherit;">Usar huella</button>' : '');
        document.body.appendChild(overlay);

        var pin = '';
        var puntos = overlay.querySelector('#bloqueoPuntos');
        var error = overlay.querySelector('#bloqueoError');
        function pintar() {
            if (!puntos) return;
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
            // Soltar el foco ANTES de quitar el overlay: en el WebView de
            // Android, eliminar el input enfocado (readonly en la APK)
            // deja el IME atascado y luego no abre el teclado en ningún
            // campo de la app.
            if (document.activeElement && overlay.contains(document.activeElement)) {
                document.activeElement.blur();
            }
            document.documentElement.classList.remove('app-bloqueada');
            overlay.remove();
        }
        function intentar() {
            var c = _leer() || {};
            var ahora = Date.now();
            if (c.bloqueadoHasta && ahora < c.bloqueadoHasta) {
                error.textContent = 'Espera ' + Math.ceil((c.bloqueadoHasta - ahora) / 1000) + ' s antes de reintentar';
                if (usarOtp && otpError) otpError();
                pin = ''; pintar();
                return;
            }
            _hashPin(pin, c.sal).then(function (h) {
                if (h === c.hash) {
                    c.intentos = 0; c.bloqueadoHasta = 0; _escribir(c);
                    if (usarOtp && otpExito) { otpExito(); setTimeout(desbloquear, 900); }
                    else desbloquear();
                } else {
                    c.intentos = (c.intentos || 0) + 1;
                    var espera = c.intentos >= 3 ? Math.min(300, 15 * Math.pow(2, c.intentos - 3)) : 0;
                    c.bloqueadoHasta = espera ? Date.now() + espera * 1000 : 0;
                    _escribir(c);
                    error.textContent = espera
                        ? 'PIN incorrecto. Espera ' + espera + ' s'
                        : 'PIN incorrecto';
                    if (usarOtp && otpError) otpError();
                    pin = ''; pintar();
                    if (navigator.vibrate) navigator.vibrate(120);
                }
            });
        }

        var otpExito = null, otpError = null, otpTecla = null;
        if (usarOtp) {
            var longitud = Math.min(6, Math.max(4, cfg.longitud || 4));
            var fila = document.createElement('div');
            fila.className = 'otp-fila';
            var slots = [], puntosOtp = [];
            for (var i = 0; i < longitud; i++) {
                (function (idx) {
                    var celda = document.createElement('div'); celda.className = 'otp-celda';
                    var input = document.createElement('input');
                    input.className = 'otp-slot'; input.type = 'password';
                    // En la APK manda el teclado propio: las casillas no
                    // deben recibir foco ni abrir el IME del sistema.
                    if (_esNativo()) { input.readOnly = true; input.inputMode = 'none'; input.tabIndex = -1; }
                    else input.inputMode = 'numeric';
                    input.autocomplete = idx === 0 ? 'one-time-code' : 'off';
                    input.setAttribute('aria-label', 'Dígito ' + (idx + 1) + ' de ' + longitud);
                    var anillo = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                    anillo.setAttribute('class', 'otp-anillo'); anillo.setAttribute('viewBox', '0 0 48 48');
                    anillo.innerHTML = '<rect pathLength="100" x="1" y="1" width="46" height="46" rx="11" style="animation-delay:' + (idx * 0.04) + 's"></rect>';
                    var punto = document.createElement('span'); punto.className = 'otp-punto';
                    celda.appendChild(input); celda.appendChild(anillo); celda.appendChild(punto);
                    fila.appendChild(celda); slots.push(input); puntosOtp.push(punto);
                })(i);
            }
            var cursor = document.createElement('span'); cursor.className = 'otp-cursor';
            fila.appendChild(cursor);
            overlay.querySelector('#bloqueoOtp').appendChild(fila);

            function valores() { return slots.map(function (x) { return x.value; }); }
            function primerHueco() { var v = valores(); for (var j = 0; j < longitud; j++) if (!v[j]) return j; return -1; }
            function enfocar(idx) {
                idx = Math.min(Math.max(idx, 0), longitud - 1);
                if (!_esNativo()) { slots[idx].focus(); slots[idx].select(); }
                moverCursor(idx);
            }
            function moverCursor(idx) {
                var celda = slots[idx].parentNode;
                cursor.style.display = slots[idx].value ? 'none' : 'block';
                cursor.style.transform = 'translate(' + (celda.offsetLeft + celda.offsetWidth / 2 - 1) + 'px,-50%)';
            }
            function pintarPuntos() {
                slots.forEach(function (input, idx) {
                    var hay = !!input.value, habia = !!puntosOtp[idx].firstChild && !puntosOtp[idx].firstChild.classList.contains('sale');
                    if (hay && !habia) puntosOtp[idx].innerHTML = '<span>•</span>';
                    if (!hay && habia) {
                        var sp = puntosOtp[idx].firstChild; sp.classList.add('sale');
                        setTimeout(function () { if (!slots[idx].value && sp.parentNode) sp.remove(); }, 300);
                    }
                });
                var activo = slots.indexOf(document.activeElement);
                if (activo < 0) activo = primerHueco();
                if (activo >= 0) moverCursor(activo);
            }
            function sincronizar() {
                pin = valores().join('');
                pintarPuntos();
                if (pin.length === longitud) intentar();
            }
            var temporizadorError = null;
            function limpiarError() {
                if (temporizadorError) { clearTimeout(temporizadorError); temporizadorError = null; }
                if (fila.classList.contains('error')) {
                    fila.classList.remove('error', 'sacude');
                    error.textContent = '';
                }
            }
            slots.forEach(function (input, idx) {
                input.addEventListener('focus', function () { moverCursor(idx); });
                input.addEventListener('pointerdown', function (e) {
                    if (_esNativo()) { e.preventDefault(); enfocar(Math.max(primerHueco(), 0)); return; }
                    var hueco = primerHueco();
                    if (hueco !== -1 && idx > hueco) { e.preventDefault(); enfocar(hueco); }
                });
                input.addEventListener('input', function () {
                    limpiarError();
                    var digitos = input.value.replace(/\D/g, '');
                    if (!digitos) { input.value = ''; pintarPuntos(); return; }
                    if (digitos.length > 1) { // pegado/autorrelleno
                        digitos.slice(0, longitud - idx).split('').forEach(function (d, k) { slots[idx + k].value = d; });
                        enfocar(Math.min(idx + digitos.length, longitud - 1));
                    } else {
                        input.value = digitos;
                        if (idx < longitud - 1) enfocar(idx + 1);
                    }
                    sincronizar();
                });
                input.addEventListener('keydown', function (e) {
                    if (/^\d$/.test(e.key) || e.key === 'Backspace') limpiarError();
                    if (e.key === 'Backspace') {
                        e.preventDefault();
                        if (input.value) { input.value = ''; }
                        else if (idx > 0) { slots[idx - 1].value = ''; enfocar(idx - 1); }
                        pin = valores().join(''); pintarPuntos();
                    } else if (e.key === 'ArrowLeft') { e.preventDefault(); enfocar(idx - 1); }
                    else if (e.key === 'ArrowRight') { e.preventDefault(); enfocar(idx + 1); }
                });
                input.addEventListener('paste', function (e) {
                    e.preventDefault(); limpiarError();
                    var texto = ((e.clipboardData || window.clipboardData).getData('text') || '').replace(/\D/g, '');
                    if (!texto) return;
                    texto.slice(0, longitud - idx).split('').forEach(function (d, k) { slots[idx + k].value = d; });
                    enfocar(Math.min(idx + texto.length, longitud - 1));
                    sincronizar();
                });
            });
            otpTecla = function (t) {
                limpiarError();
                if (t === '⌫') {
                    for (var j = longitud - 1; j >= 0; j--) {
                        if (slots[j].value) { slots[j].value = ''; enfocar(j); break; }
                    }
                    pin = valores().join(''); pintarPuntos();
                    return;
                }
                var hueco = primerHueco();
                if (hueco === -1) return;
                slots[hueco].value = t;
                enfocar(Math.min(hueco + 1, longitud - 1));
                sincronizar();
            };
            otpExito = function () { limpiarError(); fila.classList.add('exito'); };
            otpError = function () {
                fila.classList.add('error', 'sacude');
                temporizadorError = setTimeout(function () {
                    temporizadorError = null;
                    fila.classList.remove('sacude');
                    slots.forEach(function (x) { x.value = ''; });
                    pintarPuntos(); enfocar(0);
                }, 380);
            };
            setTimeout(function () { enfocar(0); }, 60);
        }
        overlay.querySelectorAll('[data-tecla]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var t = btn.dataset.tecla;
                if (otpTecla) { otpTecla(t); return; }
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
        if (window._sesionConfirmada && desbloqueado && ocultoDesde && Date.now() - ocultoDesde > REBLOQUEO_MS) _mostrarBloqueo();
        ocultoDesde = null;
    });

    // --- Ajustes dentro de Copia de seguridad ---
    function _pintarAjustes() {
        var caja = document.getElementById('bloqueoAjustes');
        if (!caja) return;
        var activo = _activo();
        caja.innerHTML =
            '<div style="display:flex;align-items:center;flex-wrap:nowrap;gap:10px 12px;">' +
            '<span class="material-symbols-rounded" style="color:#fb7185;font-size:22px;flex-shrink:0;width:38px;height:38px;display:flex;align-items:center;justify-content:center;border-radius:12px;background:rgba(244,63,94,0.12);border:1px solid rgba(244,63,94,0.28);box-sizing:border-box;">' + (_esMovil() ? 'fingerprint' : 'lock') + '</span>' +
            '<div style="flex:1 1 auto;min-width:0;text-align:left;"><div style="color:#fff1f2;font-size:14px;font-weight:700;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + (_esMovil() ? 'Bloqueo con huella o PIN' : 'Bloqueo con PIN') + '</div>' +
            '<div style="color:#d8a7b0;font-size:12px;line-height:1.5;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + (activo ? 'Activado en este dispositivo' : 'Pide tu PIN al abrir') + '</div></div>' +
            '<div style="display:flex;align-items:center;align-self:center;gap:8px;flex-wrap:nowrap;margin-left:auto;flex-shrink:0;">' +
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
        caja.style.cssText = 'width:100%;box-sizing:border-box;padding:16px;border-radius:14px;border:1px solid rgba(244,63,94,0.32);background:rgba(244,63,94,0.07);';
        botonExportar.parentNode.insertBefore(caja, botonExportar);
        _pintarAjustes();
    }

    // --- Rescate de teclado/foco ---
    // Si una capa queda atascada (backdrop de menú sin menú, welcome
    // oculto pero presente, app-bloqueada sin overlay) o un campo
    // editable hereda readonly/inputmode=none, el teclado no abre.
    // Se limpia sin tocar los campos que son readonly a propósito
    // (casillas OTP del bloqueo y stats de gym en móvil).
    function _limpiarCapasAtascadas() {
        if (!_activo() && !document.getElementById('bloqueoOverlay')) {
            document.documentElement.classList.remove('app-bloqueada');
        }
        var welcome = document.getElementById('welcome-screen');
        if (welcome && welcome.classList.contains('hidden')) {
            welcome.style.display = 'none';
            welcome.style.pointerEvents = 'none';
        }
        [['mobileFinanzasMenu', 'mobileFinanzasBackdrop'],
         ['mobileAgendaMenu', 'mobileAgendaBackdrop'],
         ['mobileViviendaMenu', 'mobileViviendaBackdrop'],
         ['mobileFitnessMenu', 'mobileFitnessBackdrop'],
         ['mobileOtrosMenu', 'mobileOtrosBackdrop'],
         ['mobileDropdown', 'mobileBackdrop']].forEach(function (par) {
            var menu = document.getElementById(par[0]);
            var fondo = document.getElementById(par[1]);
            if (fondo && (!menu || menu.style.display === 'none')) {
                fondo.classList.remove('active');
            }
        });
    }
    function _campoEditable(el) {
        if (!el || !el.closest) return null;
        var campo = el.closest('input, textarea, [contenteditable="true"]');
        if (!campo) return null;
        if (campo.classList && (campo.classList.contains('otp-slot') ||
            campo.classList.contains('gym-stat-inp'))) return null;
        var tipo = (campo.type || '').toLowerCase();
        if (['hidden', 'file', 'checkbox', 'radio', 'range', 'button', 'submit'].indexOf(tipo) !== -1) return null;
        return campo;
    }
    function _rescatarCampo(campo) {
        if (!campo) return;
        if (campo.readOnly) campo.readOnly = false;
        if (campo.getAttribute && campo.getAttribute('inputmode') === 'none') {
            campo.removeAttribute('inputmode');
        }
        var activo = document.activeElement;
        if (activo && activo !== campo && activo.classList &&
            activo.classList.contains('otp-slot')) activo.blur();
    }
    document.addEventListener('pointerdown', function (e) {
        _rescatarCampo(_campoEditable(e.target));
    }, true);
    document.addEventListener('focusin', function (e) {
        _rescatarCampo(_campoEditable(e.target));
    }, true);

    function _iniciar() {
        _limpiarCapasAtascadas();
        _iniciarAjustes();
        if (window._sesionConfirmada && _activo() && !desbloqueado) _mostrarBloqueo();
    }
    document.addEventListener('seniorplazapp:sesion-confirmada', _iniciar);
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', _iniciar);
    } else {
        _iniciar();
    }

    // Para pruebas en local con PIN de ejemplo.
    window._bloqueoPin = { hashPin: _hashPin, nuevaSal: _nuevaSal, activo: _activo };
})();
