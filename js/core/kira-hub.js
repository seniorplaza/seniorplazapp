// Kira correteando por el hub, articulada por piezas (rig SVG animado de
// forma continua con requestAnimationFrame, sin sprites): cuerpo con volumen,
// 4 patas articuladas (muslo + caña + pata) con ciclo de trote en diagonales,
// cabeza, orejas, cola cortita y lengua. Perra pequeña negra de pelo rizado,
// hocico claro, ojos normales brillantes, blanco solo en las patas traseras
// bajas. Corriendo lleva la lengua metida; al pararse la saca y jadea.
// Se da la vuelta al cambiar de dirección (nunca camina marcha atrás) y de
// vez en cuando para a olfatear. Manteniendo pulsada la huellita sale un menú:
// lanzar una pelota (va a por ella y la trae), darle de comer (va al cuenco
// y come) y esconderla/mostrarla. Solo en el hub, en pausa si el hub no se
// ve o la pestaña está en segundo plano, y respeta prefers-reduced-motion.
(function () {
    'use strict';

    var CLAVE = '_kiraHub';
    var activada = true;
    try { activada = localStorage.getItem(CLAVE) !== 'off'; } catch (e) {}
    var reducido = false;
    try { reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

    var kira = null, giro = null, bocadillo = null, boton = null, menu = null;
    var pelota = null, cuenco = null, partes = {};
    var x = 80, dir = 1, velocidad = 62;
    var estado = 'corre', hasta = 0, destino = null;
    var ultimo = 0, raf = 0, saltando = 0;
    var fase = 0, trote = 0, lengua = 0, cabeza = 0, tiempo = 0;
    var pelotaEstado = null, cuencoX = 0;

    function _pata(id, xPos, trasera, lejana) {
        var tono = lejana ? 'url(#kiraPeloLejos)' : 'url(#kiraPelo)';
        var muslo = trasera
            ? '<ellipse cx="-1" cy="7" rx="9" ry="12" fill="' + tono + '"/>'
            : '<path d="M-7,-3 C-7,5 -5,12 -4,17 L4,17 C5,11 7,4 7,-3 C3,-7 -3,-7 -7,-3 Z" fill="' + tono + '"/>';
        var blanco = trasera
            ? '<path d="M-3.4,7 L3.4,7 L3,14 Q3,17 0,17 Q-3,17 -3,14 Z" fill="url(#kiraBlanco)"/>'
            : '';
        return '<g class="kp" data-pata="' + id + '" data-x="' + xPos + '">' + muslo +
            '<g class="kp-baja" transform="translate(0,16)">' +
            '<path d="M-4,-1 L4,-1 L3,14 Q3,17 0,17 Q-3,17 -3,14 Z" fill="' + tono + '"/>' + blanco +
            '<ellipse cx="2.5" cy="17.5" rx="6" ry="3.4" fill="' + (trasera ? 'url(#kiraBlanco)' : tono) + '"/>' +
            '</g><circle cx="0" cy="-2" r="7.5" fill="' + tono + '"/></g>';
    }

    function _svg() {
        var rizos = '';
        var puntos = [[40,46,9],[52,39,10],[66,36,10],[80,37,10],[93,41,9],[102,50,9],
                      [100,66,9],[88,74,9],[72,77,9],[56,75,9],[44,68,9],[37,57,9]];
        for (var i = 0; i < puntos.length; i++) {
            rizos += '<circle cx="' + puntos[i][0] + '" cy="' + puntos[i][1] + '" r="' + puntos[i][2] + '" fill="url(#kiraPelo)"/>';
        }
        var rizosCabeza = '';
        var pc = [[98,32,8],[108,25,9],[120,27,8],[128,35,7],[96,44,8],[102,55,7]];
        for (var j = 0; j < pc.length; j++) {
            rizosCabeza += '<circle cx="' + pc[j][0] + '" cy="' + pc[j][1] + '" r="' + pc[j][2] + '" fill="url(#kiraPelo)"/>';
        }
        return '<svg viewBox="0 0 160 118" width="100%" height="100%" aria-label="Kira" role="img">' +
            '<defs>' +
            '<radialGradient id="kiraPelo" cx="35%" cy="25%" r="85%">' +
            '<stop offset="0%" stop-color="#565d6e"/><stop offset="45%" stop-color="#2b2f3a"/><stop offset="100%" stop-color="#14161d"/></radialGradient>' +
            '<radialGradient id="kiraPeloLejos" cx="35%" cy="25%" r="85%">' +
            '<stop offset="0%" stop-color="#333845"/><stop offset="100%" stop-color="#0e1015"/></radialGradient>' +
            '<radialGradient id="kiraHocico" cx="40%" cy="30%" r="80%">' +
            '<stop offset="0%" stop-color="#f2e9dc"/><stop offset="100%" stop-color="#c9bba6"/></radialGradient>' +
            '<linearGradient id="kiraBlanco" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0%" stop-color="#e8e4da"/><stop offset="100%" stop-color="#f7f4ec"/></linearGradient>' +
            '<linearGradient id="kiraLengua" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0%" stop-color="#f28ba8"/><stop offset="100%" stop-color="#e05d82"/></linearGradient>' +
            '</defs>' +
            '<ellipse class="k-sombra" cx="78" cy="109" rx="44" ry="6" fill="rgba(0,0,0,0.4)"/>' +
            '<g class="k-todo">' +
            '<g class="k-cola"><path d="M38,50 C28,44 24,34 28,26 C31,20 39,21 41,28 C43,36 43,44 44,50 Z" fill="url(#kiraPelo)"/></g>' +
            _pata('traseraLejos', 44, true, true) +
            _pata('delanteraLejos', 92, false, true) +
            '<ellipse cx="72" cy="57" rx="40" ry="22" fill="url(#kiraPelo)"/>' + rizos +
            '<ellipse cx="64" cy="43" rx="22" ry="6" fill="rgba(255,255,255,0.05)"/>' +
            '<g class="k-cabeza">' + rizosCabeza +
            '<ellipse cx="112" cy="42" rx="20" ry="18" fill="url(#kiraPelo)"/>' +
            '<g class="k-oreja"><ellipse cx="99" cy="43" rx="8" ry="16" fill="url(#kiraPeloLejos)"/>' +
            '<circle cx="94" cy="34" r="5" fill="url(#kiraPeloLejos)"/><circle cx="93" cy="46" r="5" fill="url(#kiraPeloLejos)"/><circle cx="97" cy="56" r="5" fill="url(#kiraPeloLejos)"/></g>' +
            '<ellipse cx="128" cy="50" rx="13" ry="9" fill="url(#kiraHocico)"/>' +
            '<g class="k-lengua"><path d="M124,54 Q124,68 129,68 Q134,68 134,54 Q129,57 124,54 Z" fill="url(#kiraLengua)"/>' +
            '<path d="M129,57 L129,65" stroke="rgba(160,40,70,0.45)" stroke-width="1.4" stroke-linecap="round"/></g>' +
            '<path d="M121,54 Q129,58 137,53" fill="none" stroke="#3a332a" stroke-width="1.8" stroke-linecap="round"/>' +
            '<ellipse cx="139" cy="46" rx="5" ry="4" fill="#101014"/>' +
            '<ellipse cx="137.5" cy="44.5" rx="1.6" ry="1.1" fill="rgba(255,255,255,0.55)"/>' +
            '<circle cx="118" cy="38" r="3.4" fill="#0b0b0f"/>' +
            '<circle cx="119.2" cy="36.8" r="1.2" fill="#ffffff"/>' +
            '</g>' +
            _pata('trasera', 50, true, false) +
            _pata('delantera', 98, false, false) +
            '</g></svg>';
    }

    function _estilos() {
        if (document.getElementById('kiraHubEstilos')) return;
        var s = document.createElement('style');
        s.id = 'kiraHubEstilos';
        s.textContent =
            '#kiraHub{position:fixed;left:0;bottom:8px;width:118px;height:87px;z-index:55;cursor:pointer;-webkit-tap-highlight-color:transparent;will-change:transform;}' +
            '@media (max-width:640px){#kiraHub{width:100px;height:74px;bottom:6px;}}' +
            '#kiraHub .kira-giro{width:100%;height:100%;transition:transform 0.45s cubic-bezier(0.34,1.3,0.5,1);}' +
            '#kiraHub svg{display:block;overflow:visible;}' +
            '#kiraBocadillo{position:absolute;left:50%;top:-22px;transform:translateX(-50%) scale(0.8);background:rgba(248,250,252,0.96);color:#0f172a;font-size:12px;font-weight:800;padding:3px 9px;border-radius:999px;opacity:0;pointer-events:none;transition:opacity 0.2s ease,transform 0.2s ease;white-space:nowrap;z-index:2;}' +
            '#kiraHub.feliz #kiraBocadillo{opacity:1;transform:translateX(-50%) scale(1);}' +
            '#kiraHubBtn{position:fixed;left:16px;bottom:20px;z-index:57;width:38px;height:38px;border-radius:999px;border:1px solid rgba(148,163,184,0.3);background:rgba(30,41,59,0.55);color:#94a3b8;display:none;align-items:center;justify-content:center;cursor:pointer;opacity:0.55;padding:0;-webkit-tap-highlight-color:transparent;touch-action:none;user-select:none;-webkit-user-select:none;}' +
            '#kiraHubBtn:hover{opacity:1;color:#e2e8f0;background:rgba(30,41,59,0.9);}' +
            '#kiraHubBtn.apagada{opacity:0.35;}' +
            '#kiraMenu{position:fixed;left:14px;bottom:66px;z-index:58;display:none;flex-direction:column;gap:2px;background:rgba(15,23,42,0.96);border:1px solid rgba(148,163,184,0.35);border-radius:14px;padding:6px;box-shadow:0 12px 32px rgba(0,0,0,0.5);}' +
            '#kiraMenu button{display:flex;align-items:center;gap:8px;background:none;border:none;color:#e2e8f0;font:600 13px inherit;padding:8px 12px;border-radius:9px;cursor:pointer;text-align:left;white-space:nowrap;}' +
            '#kiraMenu button:hover{background:rgba(59,130,246,0.25);}' +
            '#kiraPelota{position:fixed;left:0;bottom:14px;width:22px;height:22px;border-radius:999px;z-index:54;display:none;pointer-events:none;' +
            'background:radial-gradient(circle at 32% 28%,#fde68a,#f59e0b 55%,#b45309);box-shadow:inset -3px -4px 6px rgba(0,0,0,0.35),0 4px 8px rgba(0,0,0,0.4);}' +
            '#kiraPelota::after{content:"";position:absolute;inset:3px;border-radius:999px;border:2px solid rgba(255,255,255,0.65);border-left-color:transparent;border-right-color:transparent;transform:rotate(24deg);}' +
            '#kiraCuenco{position:fixed;left:0;bottom:8px;width:52px;height:26px;z-index:54;display:none;pointer-events:none;}' +
            '#kiraCuenco .comida{position:absolute;left:7px;top:0;width:38px;height:13px;border-radius:999px;background:radial-gradient(circle at 40% 35%,#d97706,#92400e 70%);}' +
            '#kiraCuenco .cuenco{position:absolute;left:0;top:8px;width:52px;height:18px;border-radius:6px 6px 26px 26px;background:linear-gradient(180deg,#38bdf8,#0369a1);box-shadow:0 4px 8px rgba(0,0,0,0.4);}' +
            '@media (prefers-reduced-motion: reduce){#kiraHub .kira-giro{transition:none;}}';
        document.head.appendChild(s);
    }

    function _enHub() {
        var w = document.getElementById('welcome-screen');
        return !!w && w.classList.contains('visible') && w.style.display !== 'none';
    }

    function _limites() {
        var max = window.innerWidth - kira.offsetWidth - 96;
        if (max < 90) max = window.innerWidth - kira.offsetWidth - 12;
        return { min: 58, max: Math.max(70, max) };
    }

    function _girar(nuevaDir, ahora) {
        if (nuevaDir === dir) return;
        dir = nuevaDir;
        giro.style.transform = 'scaleX(' + dir + ')';
        if (estado === 'corre' || estado === 'va') {
            estado = 'gira';
            hasta = ahora + 420;
        }
    }

    function _irA(objetivo, ahora, nuevoEstado) {
        destino = objetivo;
        estado = nuevoEstado || 'va';
        var nuevaDir = objetivo >= x ? 1 : -1;
        if (nuevaDir !== dir) {
            dir = nuevaDir;
            giro.style.transform = 'scaleX(' + dir + ')';
            estado = 'giraVa';
            hasta = ahora + 420;
        }
    }

    function _lanzarPelota(ahora) {
        if (!activada) { activada = true; try { localStorage.setItem(CLAVE, 'on'); } catch (e) {} _aplicar(); }
        var lim = _limites();
        var destinoX = lim.min + 40 + Math.random() * Math.max(60, lim.max - lim.min - 40);
        pelotaEstado = {
            fase: 'vuela', t: 0, dur: 0.85,
            x0: 30, x1: destinoX, y: 0, x: 30
        };
        pelota.style.display = 'block';
        estado = 'esperaPelota';
        hasta = ahora + 900;
        _arrancar();
    }

    function _darDeComer(ahora) {
        if (!activada) { activada = true; try { localStorage.setItem(CLAVE, 'on'); } catch (e) {} _aplicar(); }
        var lim = _limites();
        cuencoX = lim.min + 30 + Math.random() * Math.max(60, lim.max - lim.min - 30);
        cuenco.style.left = cuencoX + 'px';
        cuenco.style.display = 'block';
        _irA(cuencoX - 78, ahora, 'vaComida');
        _arrancar();
    }

    function _pose(dt) {
        var corriendo = (estado === 'corre' || estado === 'va' || estado === 'vaComida' ||
                         estado === 'buscaPelota' || estado === 'vuelvePelota');
        var objetivoTrote = corriendo && !reducido ? 1 : 0;
        trote += (objetivoTrote - trote) * Math.min(1, dt * 7);
        if (trote > 0.01) fase += dt * (4 + velocidad * 0.085) * trote;

        var alegre = (estado === 'juega' || estado === 'come' || saltando);
        var objetivoLengua = (!corriendo && estado !== 'gira' && estado !== 'giraVa') ? 1 : 0;
        lengua += (objetivoLengua - lengua) * Math.min(1, dt * 4);
        var jadeo = lengua * (0.82 + 0.18 * Math.sin(tiempo * 11));

        var objetivoCabeza = 0;
        if (estado === 'olfatea') objetivoCabeza = 16;
        else if (estado === 'come') objetivoCabeza = 24 + Math.sin(tiempo * 7) * 4;
        else if (estado === 'buscaPelota' || estado === 'vuelvePelota') objetivoCabeza = 6;
        cabeza += (objetivoCabeza - cabeza) * Math.min(1, dt * 5);

        var rebote = -Math.abs(Math.sin(fase)) * 3.2 * trote;
        var balanceo = Math.sin(fase) * 1.7 * trote;
        partes.todo.setAttribute('transform',
            'translate(0 ' + rebote.toFixed(2) + ') rotate(' + balanceo.toFixed(2) + ' 72 58)');
        partes.sombra.setAttribute('rx', (44 - Math.abs(rebote) * 1.6).toFixed(1));

        var patas = [
            { el: partes.delantera, baja: partes.delanteraBaja, f: 0, trasera: false },
            { el: partes.traseraLejos, baja: partes.traseraLejosBaja, f: 0, trasera: true },
            { el: partes.delanteraLejos, baja: partes.delanteraLejosBaja, f: Math.PI, trasera: false },
            { el: partes.trasera, baja: partes.traseraBaja, f: Math.PI, trasera: true }
        ];
        for (var i = 0; i < patas.length; i++) {
            var p = fase + patas[i].f;
            var amplitud = patas[i].trasera ? 30 : 27;
            var arriba = -Math.sin(p) * amplitud * trote;
            var flexion = Math.pow(Math.max(0, Math.sin(p - 0.7)), 1.4) * (patas[i].trasera ? 40 : 50) * trote;
            var xPata = patas[i].el.getAttribute('data-x');
            var yPata = patas[i].trasera ? 70 : 72;
            patas[i].el.setAttribute('transform',
                'translate(' + xPata + ' ' + yPata + ') rotate(' + arriba.toFixed(2) + ')');
            patas[i].baja.setAttribute('transform',
                'translate(0 16) rotate(' + flexion.toFixed(2) + ')');
        }

        var cabeceo = cabeza + Math.sin(fase + 0.6) * 2.2 * trote;
        partes.cabeza.setAttribute('transform', 'rotate(' + cabeceo.toFixed(2) + ' 104 48)');
        var oreja = Math.sin(fase - 0.9) * 9 * trote + Math.sin(tiempo * 2.2) * 2;
        partes.oreja.setAttribute('transform', 'rotate(' + oreja.toFixed(2) + ' 100 30)');
        var cola = Math.sin(tiempo * (alegre ? 13 : 6)) * (alegre ? 16 : 9);
        partes.cola.setAttribute('transform', 'rotate(' + cola.toFixed(2) + ' 40 50)');
        partes.lengua.setAttribute('transform',
            'translate(129 54) scale(1 ' + Math.max(0.02, jadeo).toFixed(3) + ') translate(-129 -54)');
        partes.lengua.style.opacity = lengua > 0.04 ? '1' : '0';
    }

    function _pintar() {
        var salto = 0;
        if (saltando) {
            var t = 1 - Math.max(0, (saltando - performance.now())) / 450;
            salto = -Math.sin(Math.min(1, t) * Math.PI) * 26;
            if (t >= 1) saltando = 0;
        }
        kira.style.transform = 'translate3d(' + x + 'px,' + salto + 'px,0)';
        if (pelotaEstado && pelotaEstado.fase === 'boca') {
            var bocaX = x + (dir > 0 ? kira.offsetWidth - 16 : -6);
            pelota.style.transform = 'translate3d(' + bocaX + 'px,-34px,0)';
        }
    }

    function _paso(ahora) {
        raf = 0;
        if (!activada || document.hidden || !_enHub()) { ultimo = 0; return; }
        var dt = ultimo ? Math.min(0.05, (ahora - ultimo) / 1000) : 0.016;
        ultimo = ahora;
        tiempo += dt;
        var lim = _limites();

        if (!reducido) {
            if (pelotaEstado && pelotaEstado.fase === 'vuela') {
                pelotaEstado.t += dt / pelotaEstado.dur;
                var tp = Math.min(1, pelotaEstado.t);
                pelotaEstado.x = pelotaEstado.x0 + (pelotaEstado.x1 - pelotaEstado.x0) * tp;
                var altura = Math.sin(tp * Math.PI) * 150 + Math.abs(Math.sin(tp * Math.PI * 3)) * 14 * (1 - tp);
                pelota.style.transform = 'translate3d(' + pelotaEstado.x + 'px,' + (-altura) + 'px,0) rotate(' + (tp * 540) + 'deg)';
                if (tp >= 1) {
                    pelotaEstado.fase = 'suelo';
                    pelota.style.transform = 'translate3d(' + pelotaEstado.x + 'px,0,0)';
                    velocidad = 150;
                    _irA(Math.max(lim.min, Math.min(lim.max, pelotaEstado.x - 72)), ahora, 'buscaPelota');
                }
            }

            if (estado === 'corre') {
                x += dir * velocidad * dt;
                if (x >= lim.max) { x = lim.max; _girar(-1, ahora); }
                else if (x <= lim.min) { x = lim.min; _girar(1, ahora); }
                else if (ahora >= hasta) {
                    estado = 'olfatea';
                    hasta = ahora + 1800 + Math.random() * 2200;
                }
            } else if (estado === 'va' || estado === 'vaComida' || estado === 'buscaPelota' || estado === 'vuelvePelota') {
                var paso = velocidad * dt;
                if (Math.abs(destino - x) <= paso) {
                    x = destino;
                    if (estado === 'vaComida') { estado = 'come'; hasta = ahora + 4200; }
                    else if (estado === 'buscaPelota') {
                        pelotaEstado.fase = 'boca';
                        estado = 'juega'; hasta = ahora + 900;
                        saltando = ahora + 450;
                    } else if (estado === 'vuelvePelota') {
                        estado = 'juega'; hasta = ahora + 1600;
                        if (pelotaEstado) {
                            pelotaEstado.fase = 'suelo';
                            pelotaEstado.x = x + (dir > 0 ? kira.offsetWidth + 4 : -26);
                            pelota.style.transform = 'translate3d(' + pelotaEstado.x + 'px,0,0)';
                        }
                        kira.classList.add('feliz');
                        bocadillo.textContent = '¡Guau!';
                        setTimeout(function () { kira.classList.remove('feliz'); }, 1200);
                    } else { estado = 'olfatea'; hasta = ahora + 1500; }
                } else {
                    x += (destino > x ? paso : -paso);
                }
            } else if (ahora >= hasta) {
                if (estado === 'giraVa') {
                    estado = destino === null ? 'corre' : (pelotaEstado && pelotaEstado.fase === 'suelo' ? 'buscaPelota' : (cuenco.style.display === 'block' ? 'vaComida' : 'va'));
                    if (estado === 'corre') hasta = ahora + 4000 + Math.random() * 6000;
                } else if (estado === 'come') {
                    cuenco.style.display = 'none';
                    estado = 'olfatea'; hasta = ahora + 2200;
                } else if (estado === 'juega') {
                    if (pelotaEstado && pelotaEstado.fase === 'boca') {
                        velocidad = 130;
                        _irA(lim.min + 30, ahora, 'vuelvePelota');
                    } else {
                        pelota.style.display = 'none';
                        pelotaEstado = null;
                        estado = 'olfatea'; hasta = ahora + 2000;
                    }
                } else if (estado === 'esperaPelota') {
                    hasta = ahora + 300;
                } else if (estado === 'olfatea' && Math.random() < 0.4) {
                    _girar(-dir, ahora);
                    estado = 'gira';
                    hasta = ahora + 420;
                } else {
                    estado = 'corre';
                    velocidad = 50 + Math.random() * 32;
                    hasta = ahora + 4000 + Math.random() * 6000;
                }
            }
        }
        _pose(dt);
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
            boton.title = 'Kira: toca para esconderla, mantén pulsado para opciones';
            boton.innerHTML = '<span class="material-symbols-rounded" style="font-size:19px;">pets</span>';
        }
        if (kira) kira.style.display = (visible && activada) ? 'block' : 'none';
        if (!visible && menu) menu.style.display = 'none';
        if (visible && activada) _arrancar();
    }

    function _cerrarMenu() { if (menu) menu.style.display = 'none'; }

    function _iniciar() {
        var welcome = document.getElementById('welcome-screen');
        if (!welcome || document.getElementById('kiraHub')) { _aplicar(); return; }
        _estilos();
        kira = document.createElement('div');
        kira.id = 'kiraHub';
        kira.title = 'Kira';
        kira.innerHTML = '<div id="kiraBocadillo">¡Guau!</div>' +
            '<div class="kira-giro">' + _svg() + '</div>';
        welcome.appendChild(kira);
        giro = kira.querySelector('.kira-giro');
        bocadillo = kira.querySelector('#kiraBocadillo');
        partes.todo = kira.querySelector('.k-todo');
        partes.sombra = kira.querySelector('.k-sombra');
        partes.cabeza = kira.querySelector('.k-cabeza');
        partes.oreja = kira.querySelector('.k-oreja');
        partes.cola = kira.querySelector('.k-cola');
        partes.lengua = kira.querySelector('.k-lengua');
        ['delantera', 'delanteraLejos', 'trasera', 'traseraLejos'].forEach(function (nombre) {
            partes[nombre] = kira.querySelector('[data-pata="' + nombre + '"]');
            partes[nombre + 'Baja'] = partes[nombre].querySelector('.kp-baja');
        });
        kira.addEventListener('click', function (e) {
            e.stopPropagation();
            saltando = performance.now() + 450;
            kira.classList.add('feliz');
            bocadillo.textContent = Math.random() < 0.5 ? '¡Guau!' : '♥';
            setTimeout(function () { kira.classList.remove('feliz'); }, 1100);
            if (navigator.vibrate) navigator.vibrate(20);
            _arrancar();
        });

        pelota = document.createElement('div');
        pelota.id = 'kiraPelota';
        welcome.appendChild(pelota);
        cuenco = document.createElement('div');
        cuenco.id = 'kiraCuenco';
        cuenco.innerHTML = '<div class="comida"></div><div class="cuenco"></div>';
        welcome.appendChild(cuenco);

        menu = document.createElement('div');
        menu.id = 'kiraMenu';
        menu.innerHTML =
            '<button type="button" data-accion="pelota">🎾 Lanzar pelota</button>' +
            '<button type="button" data-accion="comida">🍖 Darle de comer</button>' +
            '<button type="button" data-accion="ocultar">🐾 Esconder a Kira</button>';
        welcome.appendChild(menu);
        menu.addEventListener('click', function (e) {
            e.stopPropagation();
            var btn = e.target.closest('button');
            var accion = btn && btn.dataset.accion;
            _cerrarMenu();
            var ahora = performance.now();
            if (accion === 'pelota') _lanzarPelota(ahora);
            else if (accion === 'comida') _darDeComer(ahora);
            else if (accion === 'ocultar') {
                activada = false;
                try { localStorage.setItem(CLAVE, 'off'); } catch (err) {}
                _aplicar();
            }
        });
        document.addEventListener('click', function (e) {
            if (menu && boton && !menu.contains(e.target) && e.target !== boton && !boton.contains(e.target)) _cerrarMenu();
        });

        boton = document.createElement('button');
        boton.type = 'button';
        boton.id = 'kiraHubBtn';
        var pulsadoEn = 0, menuAbierto = false, temporizador = 0;
        boton.addEventListener('pointerdown', function (e) {
            e.stopPropagation();
            pulsadoEn = performance.now();
            menuAbierto = false;
            temporizador = setTimeout(function () {
                menuAbierto = true;
                menu.style.display = 'flex';
                if (navigator.vibrate) navigator.vibrate(15);
            }, 450);
        });
        boton.addEventListener('pointerup', function (e) {
            e.stopPropagation();
            clearTimeout(temporizador);
            if (!menuAbierto && performance.now() - pulsadoEn < 450) {
                activada = !activada;
                try { localStorage.setItem(CLAVE, activada ? 'on' : 'off'); } catch (err) {}
                _aplicar();
            }
        });
        boton.addEventListener('pointerleave', function () { clearTimeout(temporizador); });
        boton.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        welcome.appendChild(boton);
        hasta = performance.now() + 5000;
        if (window.MutationObserver) {
            new MutationObserver(_aplicar).observe(welcome, { attributes: true, attributeFilter: ['style', 'class'] });
        }
        document.addEventListener('visibilitychange', _arrancar);
        _pose(0.016);
        _pintar();
        _aplicar();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', _iniciar);
    } else {
        _iniciar();
    }
})();
