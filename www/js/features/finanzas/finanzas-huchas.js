// Huchas: apartados ficticios de visualización dentro de Mis Activos.
// El dinero real permanece en cuentas/inversiones: aportar o retirar
// aquí NO mueve saldos, NO crea operaciones y NO suma al capital.
(function (root) {
    'use strict';

    function redondear(n) { return Math.round((Number(n) || 0) * 100) / 100; }
    function numero(v) {
        if (typeof v === 'number') return isFinite(v) ? v : 0;
        var s = String(v == null ? '' : v).trim().replace(/\s/g, '');
        if (!s) return 0;
        if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
        var n = Number(s);
        return isFinite(n) ? n : 0;
    }
    function fechaISO(d) {
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
            '-' + String(d.getDate()).padStart(2, '0');
    }
    function parseFecha(iso) {
        if (!iso) return null;
        var d = new Date(String(iso).slice(0, 10) + 'T00:00:00');
        return isNaN(d.getTime()) ? null : d;
    }
    function hoyLocal() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
    function sumarMeses(fecha, meses) {
        var d = new Date(fecha.getFullYear(), fecha.getMonth() + meses, 1);
        var ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
        d.setDate(Math.min(fecha.getDate(), ultimo));
        return d;
    }
    function mesesCompletos(desde, hasta) {
        if (!desde || !hasta || hasta < desde) return 0;
        var m = (hasta.getFullYear() - desde.getFullYear()) * 12 +
            (hasta.getMonth() - desde.getMonth());
        if (hasta.getDate() < desde.getDate()) m -= 1;
        return Math.max(0, m);
    }
    function signoMovimiento(m) { return m && m.tipo === 'retirada' ? -1 : 1; }
    function importeMovimiento(m) { return signoMovimiento(m) * Math.abs(numero(m && m.importe)); }

    function calcularHucha(hucha, movimientos, hoy) {
        hoy = hoy || hoyLocal();
        var movs = (movimientos || []).filter(function (m) {
            return m && String(m.huchaId) === String(hucha.id);
        }).slice().sort(function (a, b) {
            return String(a.fecha || '').localeCompare(String(b.fecha || '')) ||
                (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
        });
        var ahorrado = redondear(movs.reduce(function (s, m) {
            return s + importeMovimiento(m);
        }, 0));
        var inicial = redondear(movs.reduce(function (s, m) {
            return s + (m.tipo === 'inicial' ? importeMovimiento(m) : 0);
        }, 0));
        var objetivo = Math.max(0, numero(hucha.objetivo));
        var falta = redondear(Math.max(0, objetivo - ahorrado));
        var sobra = redondear(Math.max(0, ahorrado - objetivo));
        var progreso = objetivo > 0 ? (ahorrado / objetivo) * 100 : 0;
        var plan = Math.max(0, numero(hucha.planMensual));
        var inicio = parseFecha(hucha.fechaInicio) ||
            (movs.length ? parseFecha(movs[0].fecha) : null) ||
            (hucha.createdAt ? new Date(hucha.createdAt) : hoy);
        inicio.setHours(0, 0, 0, 0);

        // Ritmo real: neto sin inicial de los últimos 3 meses completos;
        // si la hucha es más joven, desde su inicio.
        var inicioVentana = new Date(hoy.getFullYear(), hoy.getMonth() - 3, 1);
        var finVentana = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
        var ritmoReal;
        if (inicio >= inicioVentana) {
            var dias = Math.max(1, Math.round((hoy - inicio) / 86400000) + 1);
            var denominador = Math.min(3, Math.max(1, Math.ceil(dias / 30.4375)));
            var netoJoven = movs.reduce(function (s, m) {
                var f = parseFecha(m.fecha);
                return s + (m.tipo !== 'inicial' && f && f >= inicio && f <= hoy
                    ? importeMovimiento(m) : 0);
            }, 0);
            ritmoReal = redondear(netoJoven / denominador);
        } else {
            var netoVentana = movs.reduce(function (s, m) {
                var f = parseFecha(m.fecha);
                return s + (m.tipo !== 'inicial' && f && f >= inicioVentana && f < finVentana
                    ? importeMovimiento(m) : 0);
            }, 0);
            ritmoReal = redondear(netoVentana / 3);
        }

        var ritmoFecha = plan > 0 ? plan : (ritmoReal > 0 ? ritmoReal : 0);
        var mesesRestantes = falta <= 0 ? 0 :
            (ritmoFecha > 0 ? Math.ceil(falta / ritmoFecha) : null);
        var fechaEstimada = falta <= 0 ? fechaISO(hoy) :
            (mesesRestantes != null ? fechaISO(sumarMeses(hoy, mesesRestantes)) : null);

        var fechaObjetivo = parseFecha(hucha.fechaObjetivo);
        var necesarioMes = null;
        if (fechaObjetivo && falta > 0) {
            var diasHasta = Math.round((fechaObjetivo - hoy) / 86400000);
            var oportunidades = diasHasta <= 0 ? 1 :
                Math.max(1, Math.ceil(diasHasta / 30.4375));
            necesarioMes = redondear(falta / oportunidades);
        } else if (fechaObjetivo && falta <= 0) {
            necesarioMes = 0;
        }

        var estado;
        if (hucha.estado === 'archivada') estado = 'archivada';
        else if (hucha.estado === 'gastada') estado = 'gastada';
        else if (objetivo > 0 && ahorrado >= objetivo) estado = 'completada';
        else estado = 'activa';
        return {
            movimientos: movs, ahorrado: ahorrado, inicial: inicial,
            objetivo: objetivo, falta: falta, sobra: sobra,
            progreso: progreso, progresoBarra: Math.max(0, Math.min(100, progreso)),
            plan: plan, ritmoReal: ritmoReal, ritmoFecha: ritmoFecha,
            mesesRestantes: mesesRestantes, fechaEstimada: fechaEstimada,
            necesarioMes: necesarioMes, estado: estado, inicio: fechaISO(inicio)
        };
    }

    // Barra de progreso: rojo al 0 % y verde del tag Completado al 100 %.
    function colorProgreso(pct) {
        var p = Math.max(0, Math.min(100, Number(pct) || 0));
        if (p >= 100) return '#34d399';
        var t = p / 100;
        return 'hsl(' + (158.11 * t).toFixed(2) + ',' +
            (85 - 20.63 * t).toFixed(2) + '%,' +
            (55 - 3.43 * t).toFixed(2) + '%)';
    }

    function desgloseFuentes(movimientos, ahorrado) {
        var mapa = {}, orden = [];
        (movimientos || []).forEach(function (m) {
            var nombre = m.activoNombre || 'Sin activo';
            var tipo = m.activoTipo || '';
            var clave = tipo + '|' + nombre.toLowerCase() + '|' +
                (m.activoId == null ? '' : m.activoId);
            if (!mapa[clave]) {
                mapa[clave] = {
                    clave: clave, nombre: nombre, tipo: tipo,
                    activoId: m.activoId == null ? null : Number(m.activoId),
                    importe: 0
                };
                orden.push(clave);
            }
            mapa[clave].importe = redondear(mapa[clave].importe + importeMovimiento(m));
        });
        return orden.map(function (k) {
            var f = mapa[k];
            f.porcentaje = ahorrado > 0 ? (f.importe / ahorrado) * 100 : 0;
            return f;
        }).filter(function (f) { return Math.abs(f.importe) >= 0.005; })
            .sort(function (a, b) { return b.importe - a.importe; });
    }

    function simularFinanciacion(precio, entrada, tin, plazoMeses, inicioIso) {
        precio = Math.max(0, numero(precio));
        entrada = Math.max(0, Math.min(precio, numero(entrada)));
        tin = Math.max(0, numero(tin));
        plazoMeses = Math.max(1, Math.round(numero(plazoMeses) || 1));
        var principal = redondear(precio - entrada);
        var i = tin / 100 / 12;
        var cuota = principal <= 0 ? 0 :
            (i > 0 ? principal * i * Math.pow(1 + i, plazoMeses) /
                (Math.pow(1 + i, plazoMeses) - 1) : principal / plazoMeses);
        cuota = redondear(cuota);
        var totalCuotas = redondear(cuota * plazoMeses);
        var intereses = redondear(Math.max(0, totalCuotas - principal));
        var inicio = parseFecha(inicioIso) || hoyLocal();
        return {
            precio: redondear(precio), entrada: redondear(entrada),
            principal: principal, tin: tin, plazoMeses: plazoMeses,
            cuota: cuota, totalCuotas: totalCuotas, intereses: intereses,
            costeTotal: redondear(entrada + totalCuotas),
            fechaFin: fechaISO(sumarMeses(inicio, plazoMeses))
        };
    }

    // ---- ahorro programado (apartado virtual mensual) ----
    function periodoDe(fecha) {
        return fecha.getFullYear() + '-' + String(fecha.getMonth() + 1).padStart(2, '0');
    }
    function fechaVencimientoAhorro(dia, ano, mes) {
        var ultimo = new Date(ano, mes + 1, 0).getDate();
        var d = dia === 'ultimo' ? ultimo : Math.min(Math.max(1, Number(dia) || 1), ultimo);
        return new Date(ano, mes, d);
    }
    function sumarPeriodo(periodo, meses) {
        var partes = String(periodo).split('-');
        var d = new Date(Number(partes[0]), Number(partes[1]) - 1 + meses, 1);
        return periodoDe(d);
    }
    function movimientoAutomaticoDe(movimientos, huchaId, periodo) {
        return (movimientos || []).find(function (m) {
            return m && String(m.huchaId) === String(huchaId) &&
                (m.periodoAutomatico === periodo ||
                 String(m.id) === 'hmov_auto_' + huchaId + '_' + periodo);
        }) || null;
    }
    // Decide qué toca hacer hoy con el ahorro programado de una hucha.
    // libreCuenta: libre actual de la cuenta fuente (saldo - apartado total).
    function evaluarAhorroProgramado(hucha, movimientos, libreCuenta, hoy) {
        hoy = hoy || hoyLocal();
        var cfg = hucha && hucha.ahorroProg;
        var calc = calcularHucha(hucha, movimientos, hoy);
        var resultado = { accion: 'nada', omitidos: [], periodo: periodoDe(hoy),
            importe: 0, fecha: null, proximaFecha: null, calc: calc };
        if (!cfg || !cfg.activo || calc.plan <= 0 || hucha.estado !== 'activa') return resultado;
        var periodos = cfg.periodos || {};
        var desde = cfg.desde || resultado.periodo;
        var cursor = desde;
        var guard = 0;
        while (cursor < resultado.periodo && guard++ < 240) {
            if (!periodos[cursor] && !movimientoAutomaticoDe(movimientos, hucha.id, cursor)) {
                resultado.omitidos.push(cursor);
            }
            cursor = sumarPeriodo(cursor, 1);
        }
        if (resultado.periodo < desde) {
            var partesDesde = desde.split('-');
            resultado.proximaFecha = fechaISO(fechaVencimientoAhorro(
                cfg.dia, Number(partesDesde[0]), Number(partesDesde[1]) - 1));
            return resultado;
        }
        var vencimiento = fechaVencimientoAhorro(cfg.dia, hoy.getFullYear(), hoy.getMonth());
        resultado.fecha = fechaISO(vencimiento);
        if (periodos[resultado.periodo] ||
            movimientoAutomaticoDe(movimientos, hucha.id, resultado.periodo)) {
            var sig = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1);
            resultado.proximaFecha = fechaISO(fechaVencimientoAhorro(cfg.dia, sig.getFullYear(), sig.getMonth()));
            return resultado;
        }
        if (hoy < vencimiento) { resultado.proximaFecha = resultado.fecha; return resultado; }
        if (calc.falta <= 0.005) { resultado.accion = 'completada'; return resultado; }
        resultado.importe = redondear(Math.min(calc.plan, calc.falta));
        if (libreCuenta != null && libreCuenta < resultado.importe - 0.005) {
            resultado.accion = 'esperar-libre';
            return resultado;
        }
        resultado.accion = 'apartar';
        return resultado;
    }
    function proximaFechaAhorro(hucha, movimientos, hoy) {
        var ev = evaluarAhorroProgramado(hucha, movimientos, null, hoy);
        if (ev.accion === 'apartar' || ev.accion === 'esperar-libre') return ev.fecha;
        return ev.proximaFecha;
    }

    var api = {
        calcularHucha: calcularHucha,
        evaluarAhorroProgramado: evaluarAhorroProgramado,
        proximaFechaAhorro: proximaFechaAhorro,
        fechaVencimientoAhorro: fechaVencimientoAhorro,
        desgloseFuentes: desgloseFuentes,
        simularFinanciacion: simularFinanciacion,
        sumarMeses: sumarMeses,
        fechaISO: fechaISO
    };
    root._huchasCalc = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof document === 'undefined') return;

    // ---------------- estado y utilidades DOM ----------------
    var detalleId = null;
    var detallePestana = 'ahorrar';
    var mostrarArchivadas = false;
    var seleccionArchivadas = {};
    var mostrarGastadas = false;
    var formHucha = null;
    var formMovimiento = null;
    var financiacion = null;
    var calCallback = null;
    var calSeleccion = '';
    var renderTimer = null;

    function datos() {
        if (!root.finanzasData) root.finanzasData = { categorias: [], operaciones: [], programados: [] };
        if (!Array.isArray(root.finanzasData.huchas)) root.finanzasData.huchas = [];
        if (!Array.isArray(root.finanzasData.huchaMovimientos)) root.finanzasData.huchaMovimientos = [];
        return root.finanzasData;
    }
    function esc(v) {
        return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function fmt(n) {
        return redondear(n).toLocaleString('es-ES', {
            minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always'
        }) + ' €';
    }
    function iconoMaterial(nombre, size, color) {
        var px = size || 20;
        return '<span class="material-symbols-rounded" style="display:block;width:' + px + 'px;height:' + px +
            'px;font-size:' + px + 'px;line-height:1;flex-shrink:0;text-align:center;' +
            (color ? 'color:' + color + ';' : '') + '">' + nombre + '</span>';
    }
    function parseImporte(v) {
        return typeof root.parseMoneyInput === 'function' ? root.parseMoneyInput(v) : numero(v);
    }
    function fmtFecha(iso) {
        var d = parseFecha(iso);
        return d ? d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Sin fecha';
    }
    function esMovilHuchas() {
        return typeof window !== 'undefined' && window.innerWidth <= 768;
    }
    function fmtFechaCorta(iso) {
        var d = parseFecha(iso);
        return d ? d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '') : '';
    }
    function fmtMes(importe) {
        var n = redondear(importe);
        return (Number.isInteger(n)
            ? n.toLocaleString('es-ES') + ' €'
            : fmt(n)) + '/mes';
    }
    function nuevoId(prefijo) {
        return prefijo + '_' + Date.now().toString(36) + '_' +
            Math.random().toString(36).slice(2, 9);
    }
    function guardar() {
        if (typeof root.guardarFinanzasData === 'function') root.guardarFinanzasData();
        else if (typeof root.guardarDatos === 'function') root.guardarDatos();
    }
    function toast(icono, color, texto) {
        if (typeof root._mostrarToast === 'function') root._mostrarToast(icono, color, texto);
    }
    function activos() {
        var lista = typeof root._getCuentasTraspaso === 'function'
            ? root._getCuentasTraspaso() : [];
        return lista.map(function (a, i) {
            return {
                indice: i, tipo: a.tipo || 'cuenta', idx: a.idx,
                nombre: a.nombre || 'Sin nombre', valor: numero(a.valor),
                thumb: a.thumb || null
            };
        });
    }
    function resolverActivo(fuente, lista) {
        lista = lista || activos();
        if (!fuente) return null;
        var nombre = String(fuente.activoNombre || fuente.nombre || '').toLowerCase();
        var tipo = fuente.activoTipo || fuente.tipo || '';
        var encontrado = lista.find(function (a) {
            return a.nombre.toLowerCase() === nombre && (!tipo || a.tipo === tipo);
        });
        if (encontrado) return encontrado;
        encontrado = lista.find(function (a) { return a.nombre.toLowerCase() === nombre; });
        if (encontrado) return encontrado;
        var idx = Number(fuente.activoId == null ? fuente.indice : fuente.activoId);
        return (isFinite(idx) && lista[idx]) ? lista[idx] : null;
    }
    function thumbActivo(activo, size) {
        if (activo && typeof root._thumbHTML === 'function') return root._thumbHTML(activo.thumb, size || 38);
        return '<span class="material-symbols-rounded" style="font-size:20px;color:#94a3b8;display:flex;align-items:center;justify-content:center;width:20px;height:20px;line-height:1;flex-shrink:0;margin:auto;">account_balance</span>';
    }
    function iconoHucha(h, size, caja) {
        var px = caja || 48;
        if (h.foto) {
            return '<div style="width:' + px + 'px;height:' + px + 'px;border-radius:' +
                Math.round(px * 0.3) + 'px;overflow:hidden;flex-shrink:0;background:rgba(30,41,59,0.9);">' +
                '<img src="' + esc(h.foto) + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block;"></div>';
        }
        var cat = {
            icon: h.icono || 'savings', color: h.color || '#ec4899',
            iconColor: h.iconColor || '#ffffff', bgGradient: h.bgGradient || null,
            svgData: h.svgData || null
        };
        var bg = typeof root._catBgCss === 'function' ? root._catBgCss(cat) : cat.color;
        var dentro = typeof root._catIconHTML === 'function'
            ? root._catIconHTML(cat, size || 24)
            : '<span class="material-symbols-rounded" style="font-size:' + (size || 24) + 'px;color:#fff;display:flex;align-items:center;justify-content:center;width:20px;height:20px;line-height:1;flex-shrink:0;margin:auto;">' + esc(cat.icon) + '</span>';
        return '<div style="width:' + px + 'px;height:' + px + 'px;border-radius:' +
            Math.round(px * 0.3) + 'px;background:' + bg +
            ';display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;">' + dentro + '</div>';
    }
    // Tag de porcentaje: gris al 0 % y luego el mismo gradiente de la
    // barra (rojo → naranja/amarillo → verde final), con fondo
    // translúcido, borde y texto del mismo color.
    function tagPorcentaje(calc) {
        var p = Math.max(0, Math.min(100, Number(calc.progreso) || 0));
        var texto, fondo, borde;
        if (p <= 0) {
            texto = '#94a3b8'; fondo = 'rgba(100,116,139,0.16)'; borde = 'rgba(100,116,139,0.55)';
        } else if (p >= 100) {
            texto = '#34d399'; fondo = 'rgba(16,185,129,0.18)'; borde = 'rgba(52,211,153,0.55)';
        } else {
            var t = p / 100;
            var hsl = (158.11 * t).toFixed(2) + ',' + (85 - 20.63 * t).toFixed(2) + '%,' +
                (55 - 3.43 * t).toFixed(2) + '%';
            texto = 'hsl(' + hsl + ')';
            fondo = 'hsla(' + hsl + ',0.16)';
            borde = 'hsla(' + hsl + ',0.55)';
        }
        return '<span style="font-size:12px;font-weight:900;color:' + texto + ';background:' + fondo +
            ';border:1px solid ' + borde + ';border-radius:999px;padding:4px 10px;white-space:nowrap;' +
            'font-variant-numeric:tabular-nums;">' +
            redondear(calc.progreso).toLocaleString('es-ES') + ' %</span>';
    }
    function chipPlan(calc) {
        var e;
        if (calc.estado === 'completada') e = ['Completado', '#34d399', 'rgba(16,185,129,0.18)'];
        else if (calc.estado === 'archivada') e = ['Archivada', '#94a3b8', 'rgba(100,116,139,0.16)'];
        else if (calc.estado === 'gastada') e = ['Gastada', '#94a3b8', 'rgba(100,116,139,0.16)'];
        else if (calc.plan > 0) e = [fmtMes(calc.plan), '#60a5fa', 'rgba(59,130,246,0.14)'];
        else e = [esMovilHuchas() ? 'Sin plan' : 'Sin plan mensual', '#94a3b8', 'rgba(100,116,139,0.16)'];
        return '<span style="font-size:11px;font-weight:800;color:' + e[1] + ';background:' + e[2] +
            ';border-radius:999px;padding:4px 9px;white-space:nowrap;">' + esc(e[0]) + '</span>';
    }
    function esHuchaActiva(h) {
        return h.estado !== 'archivada' && h.estado !== 'gastada';
    }
    function asignadoPorActivo(listaActivos) {
        var d = datos(), mapa = {};
        d.huchas.filter(esHuchaActiva).forEach(function (h) {
            var calc = calcularHucha(h, d.huchaMovimientos);
            desgloseFuentes(calc.movimientos, calc.ahorrado).forEach(function (f) {
                var activo = resolverActivo(f, listaActivos);
                var clave = activo ? 'idx:' + activo.indice : 'nombre:' + f.tipo + '|' + f.nombre.toLowerCase();
                if (!mapa[clave]) mapa[clave] = { activo: activo, nombre: f.nombre, tipo: f.tipo, importe: 0, huchas: [] };
                mapa[clave].importe = redondear(mapa[clave].importe + f.importe);
                if (f.importe > 0.005) mapa[clave].huchas.push({ hucha: h, importe: f.importe });
            });
        });
        return mapa;
    }

    function libreDeActivo(activo, asignados) {
        var a = asignados['idx:' + activo.indice];
        var apartado = a ? a.importe : 0;
        return { apartado: apartado, libre: redondear(activo.valor - apartado), detalle: a || null };
    }
    var huchasCuentaAbiertas = {};
    function decorarCuentasHuchas(listaActivos, asignados) {
        var cards = Array.prototype.slice.call(document.querySelectorAll('#listaCuentas .card-input-group'))
            .concat(Array.prototype.slice.call(document.querySelectorAll('#listaInversiones .card-input-group')));
        var activosUsados = {};
        cards.forEach(function (card, indice) {
            var viejo = card.querySelector('.hucha-cuenta-resumen');
            if (viejo) viejo.remove();
            var contornoViejo = card.querySelector('.hucha-cuenta-contorno');
            if (contornoViejo) contornoViejo.remove();
            if (card._huchaContornoObserver) { card._huchaContornoObserver.disconnect(); card._huchaContornoObserver = null; }
            card.style.overflow = '';
            // El drag fija width/height en línea sobre la tarjeta; si quedan
            // tras soltar, la tarjeta (y su contorno) se estrechan y ya no
            // ocupan todo el ancho de la lista. Igual con transform y
            // márgenes residuales, que la dejan insetada por ambos lados.
            card.style.width = '';
            card.style.height = '';
            card.style.transform = '';
            card.style.marginLeft = '';
            card.style.marginRight = '';
            card.style.maxWidth = '';
            card.classList.remove('hucha-cuenta-card');
            // El chevron va con SU cuenta, no con la posición: tras un drag
            // el orden del DOM y el de la lista pueden no coincidir en el
            // momento de redecorar, y por índice el chevron saltaba a otra
            // tarjeta. Se busca por nombre + tipo de la propia tarjeta.
            var nombreEl = card.querySelector('.cuenta-nombre-texto');
            var nombreCard = nombreEl ? String(nombreEl.textContent || '').trim().toLowerCase() : '';
            var tipoCard = card.closest && card.closest('#listaInversiones') ? 'inversion' : 'cuenta';
            var activo = null;
            for (var k = 0; k < listaActivos.length; k++) {
                var cand = listaActivos[k];
                if (activosUsados[k]) continue;
                if (String(cand.nombre || '').trim().toLowerCase() === nombreCard &&
                    String(cand.tipo || 'cuenta') === tipoCard) { activo = cand; activosUsados[k] = true; break; }
            }
            if (!activo && listaActivos[indice] && !activosUsados[indice]) {
                activo = listaActivos[indice]; activosUsados[indice] = true;
            }
            if (!activo) return;
            var info = libreDeActivo(activo, asignados);
            // Las tarjetas de inversión llevan el MISMO chevron de meseta
            // que las de bancos: al abrirlo se ve su rentabilidad y la del
            // periodo marcado. Si además tiene hucha, un solo chevron abre
            // ambos detalles, sin dos mesetas peleándose.
            var detalleInversion = tipoCard === 'inversion' &&
                root._inversionesTR && typeof root._inversionesTR.detalleTarjeta === 'function'
                ? root._inversionesTR.detalleTarjeta(activo.nombre) : '';
            var tieneHucha = info.apartado > 0.005;
            if (!tieneHucha && !detalleInversion) return;
            // La clase pasa el fondo a ::before enmascarado: la meseta se
            // recorta de verdad, sin parche oscuro sobre el degradado. El
            // contorno lo dibuja un único trazo SVG de toda la tarjeta.
            card.classList.add('hucha-cuenta-card');
            card.style.overflow = 'visible';
            // UN solo trazo: un único path recorre la tarjeta entera y al
            // pasar por abajo forma la meseta del chevron. Nada de borde
            // CSS + SVG del chevron solapados, que marcaban esa zona.
            var NS = 'http://www.w3.org/2000/svg';
            var contorno = document.createElementNS(NS, 'svg');
            contorno.setAttribute('class', 'hucha-cuenta-contorno');
            // Sin encaje centrado: el trazo debe llegar a los bordes de
            // la tarjeta, igual de ancho que las demás.
            contorno.setAttribute('preserveAspectRatio', 'none');
            contorno.setAttribute('aria-hidden', 'true');
            contorno.setAttribute('focusable', 'false');
            var trazo = document.createElementNS(NS, 'path');
            trazo.setAttribute('class', 'hucha-cuenta-contorno-trazo');
            contorno.appendChild(trazo);
            card.appendChild(contorno);
            var dibujarContorno = function () {
                var w = card.offsetWidth, h = card.offsetHeight;
                if (!w || !h) return;
                // Centro del borde de 2px: 1px del perímetro exterior.
                // Radio de la línea central 23 = 24 (1.5rem de la tarjeta)
                // menos 1, con arcos circulares como el border-radius de
                // las demás tarjetas (las Q de antes redondeaban distinto).
                var i = 1, r = 23, cx = w / 2, b = h - i;
                contorno.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
                trazo.setAttribute('d',
                    'M' + (r + i) + ' ' + i +
                    ' H' + (w - r - i) + ' A' + r + ' ' + r + ' 0 0 1 ' + (w - i) + ' ' + (r + i) +
                    ' V' + (h - r - i) + ' A' + r + ' ' + r + ' 0 0 1 ' + (w - r - i) + ' ' + b +
                    ' H' + (cx + 20) +
                    ' Q' + (cx + 15.5) + ' ' + b + ' ' + (cx + 14.5) + ' ' + (b - 4.5) +
                    ' L' + (cx + 13.2) + ' ' + (b - 8.5) +
                    ' Q' + (cx + 12.2) + ' ' + (b - 12.2) + ' ' + (cx + 8.2) + ' ' + (b - 12.2) +
                    ' H' + (cx - 8.2) +
                    ' Q' + (cx - 12.2) + ' ' + (b - 12.2) + ' ' + (cx - 13.2) + ' ' + (b - 8.5) +
                    ' L' + (cx - 14.5) + ' ' + (b - 4.5) +
                    ' Q' + (cx - 15.5) + ' ' + b + ' ' + (cx - 20) + ' ' + b +
                    ' H' + (r + i) + ' A' + r + ' ' + r + ' 0 0 1 ' + i + ' ' + (h - r - i) +
                    ' V' + (r + i) + ' A' + r + ' ' + r + ' 0 0 1 ' + (r + i) + ' ' + i + ' Z');
            };
            dibujarContorno();
            // Redibujar al siguiente frame, ya con el ancho completo de la
            // lista (tras limpiar el width en línea que dejó el drag).
            if (window.requestAnimationFrame) requestAnimationFrame(dibujarContorno);
            if (window.ResizeObserver) {
                card._huchaContornoObserver = new ResizeObserver(dibujarContorno);
                card._huchaContornoObserver.observe(card);
            }
            var pctHuchas = activo.valor > 0 ? Math.max(0, Math.min(100, info.apartado / activo.valor * 100)) : 100;
            var pctLibre = Math.max(0, 100 - pctHuchas);
            var libreNegativo = info.libre < -0.005;
            var filas = ((info.detalle && info.detalle.huchas) || []).map(function (x) {
                return '<button type="button" class="hucha-cuenta-pastilla" data-hucha-id="' + esc(x.hucha.id) + '" aria-label="Abrir detalle de ' + esc(x.hucha.nombre) + '" style="display:flex;align-items:center;gap:9px;width:100%;box-sizing:border-box;background:rgba(15,23,42,0.55);border:1px solid rgba(51,65,85,0.65);border-radius:11px;padding:9px 11px;font-size:12px;font-family:inherit;text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent;">' +
                    iconoHucha(x.hucha, 14, 26) +
                    '<span style="flex:1;min-width:0;font-weight:700;color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(x.hucha.nombre) + '</span>' +
                    '<strong style="color:#f8fafc;white-space:nowrap;">' + fmt(x.importe) + '</strong></button>';
            }).join('');
            var claveAbierta = String(activo.tipo || '') + '|' + String(activo.nombre || '').toLowerCase();
            var abierta = !!huchasCuentaAbiertas[claveAbierta];
            var div = document.createElement('div');
            div.className = 'hucha-cuenta-resumen';
            div.style.cssText = 'width:100%;box-sizing:border-box;';
            var detalle = document.createElement('div');
            detalle.className = 'hucha-cuenta-detalle';
            detalle.style.cssText = abierta ? '' : 'display:none;';
            detalle.innerHTML = (tieneHucha ?
                '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;">' +
                '<div style="background:rgba(236,72,153,0.11);border:1px solid rgba(244,114,182,0.35);border-radius:13px;padding:11px 12px;min-width:0;"><div style="font-size:10px;font-weight:800;letter-spacing:0.05em;color:#f9a8d4;">HUCHAS</div><div style="font-size:15px;font-weight:900;color:#f8fafc;margin-top:3px;white-space:nowrap;">' + fmt(info.apartado) + '</div></div>' +
                '<div style="background:' + (libreNegativo ? 'rgba(239,68,68,0.13)' : 'rgba(16,185,129,0.11)') + ';border:1px solid ' + (libreNegativo ? 'rgba(248,113,113,0.45)' : 'rgba(52,211,153,0.35)') + ';border-radius:13px;padding:11px 12px;min-width:0;"><div style="font-size:10px;font-weight:800;letter-spacing:0.05em;color:' + (libreNegativo ? '#fca5a5' : '#6ee7b7') + ';">LIBRE</div><div style="font-size:15px;font-weight:900;color:' + (libreNegativo ? '#fecaca' : '#f8fafc') + ';margin-top:3px;white-space:nowrap;">' + fmt(info.libre) + '</div></div></div>' +
                '<div style="height:8px;border-radius:999px;background:rgba(51,65,85,0.75);overflow:hidden;display:flex;margin-top:12px;"><div style="width:' + pctHuchas + '%;background:linear-gradient(90deg,#ec4899,#f472b6);"></div><div style="width:' + pctLibre + '%;background:' + (libreNegativo ? '#ef4444' : '#34d399') + ';"></div></div>' +
                (filas ? '<div style="display:flex;flex-direction:column;gap:8px;margin-top:12px;">' + filas + '</div>' : '') +
                (libreNegativo ? '<div style="margin-top:12px;color:#fecaca;font-size:12px;font-weight:800;line-height:1.45;">Estás tocando una hucha: te faltan ' + fmt(Math.abs(info.libre)) + ' de libre.</div>' : '') : '') +
                (detalleInversion
                    ? '<div style="' + (tieneHucha ? 'margin-top:16px;border-top:1px solid rgba(148,163,184,0.16);padding-top:14px;' : '') + '">' + detalleInversion + '</div>'
                    : '');
            // La pastilla de cada hucha abre su detalle, sin
            // arrastrar la tarjeta ni cerrar el desplegable.
            Array.prototype.forEach.call(detalle.querySelectorAll('.hucha-cuenta-pastilla'), function (pastilla) {
                ['pointerdown', 'touchstart', 'mousedown'].forEach(function (tipoEvento) {
                    pastilla.addEventListener(tipoEvento, function (e) { e.stopPropagation(); }, { passive: true });
                });
                pastilla.addEventListener('click', function (e) {
                    e.preventDefault();
                    e.stopPropagation();
                    abrirDetalleHucha(pastilla.getAttribute('data-hucha-id'));
                });
            });
            var chevron = document.createElement('button');
            chevron.type = 'button';
            chevron.className = 'hucha-cuenta-chevron';
            var etiquetaChevron = function (ab) {
                if (tieneHucha && detalleInversion) return ab ? 'Ocultar detalle de la inversión' : 'Mostrar detalle de la inversión';
                if (detalleInversion) return ab ? 'Ocultar rentabilidad de la inversión' : 'Mostrar rentabilidad de la inversión';
                return ab ? 'Ocultar huchas de la cuenta' : 'Mostrar huchas de la cuenta';
            };
            chevron.setAttribute('aria-label', etiquetaChevron(abierta));
            chevron.setAttribute('aria-expanded', abierta ? 'true' : 'false');
            chevron.style.cssText = 'position:absolute;left:50%;bottom:-2px;transform:translateX(-50%);z-index:3;width:60px;height:16px;padding:0;border:0;background:transparent;display:block;cursor:pointer;line-height:0;-webkit-tap-highlight-color:transparent;';
            var colorContorno = 'rgb(30,41,59)';
            // Solo el triángulo: el contorno de la meseta ya lo forma el
            // trazo único de la tarjeta, y dentro se ve el fondo de la
            // página porque la tarjeta está recortada ahí.
            chevron.innerHTML = '<svg width="60" height="16" viewBox="0 0 60 16" aria-hidden="true" focusable="false" style="display:block;overflow:visible;">' +
                '<path class="hucha-cuenta-triangulo" d="' + (abierta ? 'M24.5 15 L35.5 15 Q37 15 36.1 13.7 L31.1 10.3 Q30 9.4 28.9 10.3 L23.9 13.7 Q23 15 24.5 15 Z' : 'M24.5 8.9 L35.5 8.9 Q37 8.9 36.1 10.2 L31.1 14.1 Q30 15 28.9 14.1 L23.9 10.2 Q23 8.9 24.5 8.9 Z') + '" fill="' + colorContorno + '" stroke="' + colorContorno + '" stroke-width="1.6" stroke-linejoin="round"/></svg>';
            ['pointerdown', 'touchstart', 'mousedown'].forEach(function (tipoEvento) {
                chevron.addEventListener(tipoEvento, function (e) { e.stopPropagation(); }, { passive: true });
            });
            // Apertura/cierre suaves: se animan juntos altura, margen
            // superior Y aire inferior (16px), con la misma curva.
            // Si el aire inferior no se anima, al cerrar la altura
            // llega a 0 pero quedan 16px de padding vivos y al
            // ocultar el detalle al final todo pega un golpe de
            // 16px: sube suave, para y cierra de golpe. Animandolo
            // a la vez, el total llega a cero sin escalon. Los
            // margenes viven en la clase CSS: al terminar se limpian
            // los estilos en linea y el detalle recupera su aire
            // 14/16 en vez de quedarse pegado verticalmente.
            var animarDetalle = function (abrir) {
                var reducir = window.matchMedia &&
                    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                if (detalle._animacionChevron) {
                    clearTimeout(detalle._animacionChevron);
                    detalle._animacionChevron = null;
                }
                detalle.classList.remove('hucha-cuenta-detalle-animando');
                if (reducir) {
                    detalle.style.display = abrir ? '' : 'none';
                    detalle.style.height = '';
                    detalle.style.marginTop = '';
                    detalle.style.paddingBottom = '';
                    detalle.style.opacity = '';
                    return;
                }
                var terminar = function () {
                    detalle._animacionChevron = null;
                    // Al cerrar, ocultar ANTES de limpiar estilos: si
                    // se limpian con el detalle visible, el aire
                    // 14/16 de la clase reaparece un instante y se
                    // ve el escalon final.
                    if (!abrir) detalle.style.display = 'none';
                    detalle.classList.remove('hucha-cuenta-detalle-animando');
                    detalle.style.height = '';
                    detalle.style.marginTop = '';
                    detalle.style.paddingBottom = '';
                    detalle.style.opacity = '';
                };
                // Estado actual congelado: si se toca el chevron a
                // mitad de animacion, se parte de donde va, sin salto.
                var visible = detalle.style.display !== 'none';
                var cs = visible ? window.getComputedStyle(detalle) : null;
                var hAct = cs ? parseFloat(cs.height) || 0 : 0;
                var mAct = cs ? parseFloat(cs.marginTop) || 0 : 0;
                var pAct = cs ? parseFloat(cs.paddingBottom) || 0 : 0;
                var oAct = cs ? parseFloat(cs.opacity) : 0;
                if (abrir) {
                    detalle.style.display = '';
                    var altoFinal = detalle._altoDetalle || 0;
                    if (!visible || !altoFinal) {
                        detalle.style.height = '';
                        detalle.style.marginTop = '';
                        detalle.style.paddingBottom = '';
                        detalle.style.opacity = '';
                        altoFinal = detalle.scrollHeight;
                        detalle._altoDetalle = altoFinal;
                        hAct = 0; mAct = 0; pAct = 0; oAct = 0;
                    }
                    detalle.style.height = hAct + 'px';
                    detalle.style.marginTop = mAct + 'px';
                    detalle.style.paddingBottom = pAct + 'px';
                    detalle.style.opacity = String(oAct);
                    // Reflow: sin esto el navegador junta el estado
                    // inicial y el final y no hay transición.
                    void detalle.offsetHeight;
                    detalle.classList.add('hucha-cuenta-detalle-animando');
                    detalle.style.height = altoFinal + 'px';
                    detalle.style.marginTop = '14px';
                    detalle.style.paddingBottom = '16px';
                    detalle.style.opacity = '1';
                } else {
                    if (!detalle._altoDetalle) detalle._altoDetalle = detalle.scrollHeight;
                    detalle.style.height = hAct + 'px';
                    detalle.style.marginTop = mAct + 'px';
                    detalle.style.paddingBottom = pAct + 'px';
                    detalle.style.opacity = String(oAct);
                    void detalle.offsetHeight;
                    detalle.classList.add('hucha-cuenta-detalle-animando');
                    detalle.style.height = '0px';
                    detalle.style.marginTop = '0px';
                    detalle.style.paddingBottom = '0px';
                    detalle.style.opacity = '0';
                }
                detalle._animacionChevron = setTimeout(terminar, 380);
            };
            chevron.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                abierta = !abierta;
                huchasCuentaAbiertas[claveAbierta] = abierta;
                animarDetalle(abierta);
                chevron.setAttribute('aria-expanded', abierta ? 'true' : 'false');
                chevron.setAttribute('aria-label', etiquetaChevron(abierta));
                var triangulo = chevron.querySelector('.hucha-cuenta-triangulo');
                if (triangulo) triangulo.setAttribute('d', abierta ? 'M24.5 15 L35.5 15 Q37 15 36.1 13.7 L31.1 10.3 Q30 9.4 28.9 10.3 L23.9 13.7 Q23 15 24.5 15 Z' : 'M24.5 8.9 L35.5 8.9 Q37 8.9 36.1 10.2 L31.1 14.1 Q30 15 28.9 14.1 L23.9 10.2 Q23 8.9 24.5 8.9 Z');
            });
            div.appendChild(detalle);
            div.appendChild(chevron);
            card.appendChild(div);
        });
    }
    function estadoLibre(indices) {
        var lista = activos(), asignados = asignadoPorActivo(lista), mapa = {};
        (indices || []).forEach(function (indice) {
            if (indice == null || !lista[indice]) return;
            mapa[indice] = libreDeActivo(lista[indice], asignados).libre;
        });
        return mapa;
    }
    function retirarParaCubrirLibre(hucha, activo, cantidad) {
        var d = datos();
        d.huchaMovimientos.push({
            id: nuevoId('hmov'), huchaId: hucha.id, tipo: 'retirada',
            importe: redondear(cantidad), fecha: fechaISO(hoyLocal()),
            nota: 'Pago que tocaba la hucha',
            activoId: activo.indice, activoTipo: activo.tipo, activoNombre: activo.nombre,
            createdAt: Date.now(), updatedAt: Date.now()
        });
        hucha.updatedAt = Date.now();
        guardar(); renderHuchas();
        toast('savings', '#f472b6', 'Retirados ' + fmt(cantidad) + ' de «' + hucha.nombre + '»');
    }
    function avisarLibreNegativo(indices, antes) {
        var lista = activos(), asignados = asignadoPorActivo(lista);
        var peor = null;
        (indices || []).forEach(function (indice) {
            if (indice == null || !lista[indice]) return;
            var info = libreDeActivo(lista[indice], asignados);
            var libreAntes = antes && antes[indice] != null ? antes[indice] : null;
            if (info.libre < -0.005 && (libreAntes == null || info.libre < libreAntes - 0.005)) {
                if (!peor || info.libre < peor.info.libre) peor = { activo: lista[indice], info: info };
            }
        });
        if (!peor) return false;
        var falta = redondear(Math.abs(peor.info.libre));
        var fuentes = (peor.info.detalle && peor.info.detalle.huchas) || [];
        var botones = fuentes.map(function (x, i) {
            var cantidad = redondear(Math.min(falta, x.importe));
            return '<button type="button" data-hucha-cubrir="' + i + '" style="width:100%;min-height:44px;border:1.5px solid rgba(244,114,182,0.75);border-radius:12px;background:rgba(236,72,153,0.10);color:#fbcfe8;font-size:13px;font-weight:800;cursor:pointer;padding:10px 12px;">Retirar ' + fmt(cantidad) + ' de «' + esc(x.hucha.nombre) + '»</button>';
        }).join('');
        abrirModal(cabeceraModal('Estás tocando una hucha', '') +
            '<div style="background:rgba(239,68,68,0.10);border:1px solid rgba(248,113,113,0.40);border-radius:14px;padding:13px 15px;color:#fecaca;font-size:14px;font-weight:800;line-height:1.55;">' +
            'En <strong>' + esc(peor.activo.nombre) + '</strong> tu libre queda en ' + fmt(peor.info.libre) +
            '. Te faltan ' + fmt(falta) + '.</div>' +
            '<div style="display:flex;flex-direction:column;gap:9px;margin-top:16px;">' + botones +
            botonSecundario('hucha-libre-dejar', 'Dejar así') + '</div>', 520);
        conectarCerrar();
        document.getElementById('hucha-libre-dejar').addEventListener('click', cerrarModal);
        document.querySelectorAll('[data-hucha-cubrir]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var x = fuentes[Number(btn.getAttribute('data-hucha-cubrir'))];
                if (!x) return;
                retirarParaCubrirLibre(x.hucha, peor.activo, Math.min(falta, x.importe));
                cerrarModal();
                // Si una sola hucha no cubría todo, vuelve a avisar con el resto.
                setTimeout(function () { avisarLibreNegativo([peor.activo.indice], null); }, 60);
            });
        });
        return true;
    }

    function htmlFuentes(hucha, calc, compacto) {
        var fuentes = desgloseFuentes(calc.movimientos, calc.ahorrado);
        if (!fuentes.length) {
            return '<div style="font-size:12px;color:#64748b;">Todavía sin dinero apartado de ningún activo</div>';
        }
        var visibles = compacto ? fuentes.slice(0, 3) : fuentes;
        var html = '<div style="display:flex;flex-direction:column;gap:10px;">' +
            '<div style="font-size:11px;font-weight:800;letter-spacing:0.06em;color:#64748b;margin-bottom:2px;">DE DÓNDE SALE</div>';
        visibles.forEach(function (f) {
            var activo = resolverActivo(f);
            html += '<div style="display:flex;align-items:center;gap:11px;min-width:0;background:rgba(30,41,59,0.55);border:1px solid rgba(71,85,105,0.55);border-radius:14px;padding:10px 12px;">' +
                '<div style="width:38px;height:38px;border-radius:11px;background:rgba(15,23,42,0.75);display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;">' +
                thumbActivo(activo, 38) + '</div>' +
                '<div style="flex:1;min-width:0;font-size:13px;font-weight:700;color:#e2e8f0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' +
                esc(f.nombre) + '</div>' +
                '<div style="font-size:13px;font-weight:800;color:#f8fafc;white-space:nowrap;text-align:right;">' + fmt(f.importe) + '</div>' +
                '<div style="font-size:12px;font-weight:700;color:#94a3b8;width:68px;flex-shrink:0;text-align:right;white-space:nowrap;">' +
                redondear(f.porcentaje).toLocaleString('es-ES') + ' %</div></div>';
        });
        if (compacto && fuentes.length > 3) {
            html += '<div style="font-size:12px;color:#94a3b8;">+ ' + (fuentes.length - 3) + ' activo(s) más</div>';
        }
        return html + '</div>';
    }

    function lineaSimpleHucha(h, calc) {
        var faltaMes = calc.necesarioMes != null && calc.falta > 0
            ? 'Faltan ' + fmtMes(calc.necesarioMes) : '';
        var linea = function (texto, color, peso) {
            return '<div style="font-size:13px;line-height:1.35;color:' + color +
                ';font-weight:' + (peso || 700) + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' +
                texto + '</div>';
        };
        if (h.estado === 'gastada') return linea('Objetivo conseguido', '#94a3b8', 700);
        if (calc.falta <= 0) {
            return linea('Meta alcanzada', '#34d399', 800) +
                linea('Lista para marcar gastado', '#94a3b8', 600);
        }
        var cfg = h.ahorroProg;
        if (cfg && cfg.activo) {
            var activo = resolverActivo(cfg);
            var libre = activo ? libreDeActivo(activo, asignadoPorActivo(activos())).libre : null;
            var ev = evaluarAhorroProgramado(h, datos().huchaMovimientos, libre);
            var cuenta = cfg.activoNombre || (activo && activo.nombre) || 'tu cuenta';
            var primera = '<div style="display:flex;align-items:baseline;gap:4px;font-size:13px;line-height:1.35;color:#f9a8d4;font-weight:800;white-space:nowrap;min-width:0;">' +
                '<span style="flex-shrink:0;">Programado desde</span>' +
                '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;">' + esc(cuenta) + '</span></div>';
            if (ev.accion === 'esperar-libre') {
                return primera + linea('Pendiente · sin libre suficiente', '#fdba74', 700);
            }
            var proxima = ev.proximaFecha || ev.fecha;
            var segunda = [proxima ? 'Próximo ' + fmtFechaCorta(proxima) : '', faltaMes]
                .filter(Boolean).join(' · ');
            return primera + (segunda ? linea(esc(segunda), '#94a3b8', 600) : '');
        }
        if (cfg && cfg.desde) {
            return linea('Programado pausado', '#94a3b8', 700) +
                (faltaMes ? linea(esc(faltaMes), '#94a3b8', 600) : '');
        }
        var llegada = calc.fechaEstimada ? 'Llegas el ' + fmtFechaCorta(calc.fechaEstimada) : '';
        var detalle = [llegada, faltaMes].filter(Boolean).join(' · ');
        return linea(calc.plan > 0 ? 'Sin programado' : 'Sin plan mensual', '#94a3b8', 700) +
            (detalle ? linea(esc(detalle), '#94a3b8', 600) : '');
    }

    function tarjetaHucha(h) {
        var d = datos();
        var calc = calcularHucha(h, d.huchaMovimientos);
        var movil = esMovilHuchas();
        var fechaTexto = calc.falta <= 0 ? 'Meta alcanzada' :
            (calc.fechaEstimada ? 'Llegas el ' + fmtFecha(calc.fechaEstimada) + ' aprox.' : 'Sin plan mensual');
        var necesario = calc.necesarioMes != null && calc.falta > 0
            ? ' · Necesitas ' + fmt(calc.necesarioMes) + '/mes' : '';
        var cabecera = '<div style="display:flex;align-items:center;gap:12px;min-width:0;">' + iconoHucha(h, 25) +
            '<div style="flex:1;min-width:0;"><div style="font-size:17px;font-weight:900;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(h.nombre) + '</div>' +
            '<div style="font-size:12px;color:#94a3b8;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(h.tipo === 'viaje' ? 'Viaje' : h.tipo === 'compra' ? 'Compra' : 'Objetivo') +
            (h.fechaObjetivo ? ' · ' + fmtFecha(h.fechaObjetivo) : '') + '</div></div>' + chipPlan(calc) + '</div>';
        var botones = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' +
            '<button type="button" data-hucha-aportar="' + esc(h.id) + '" style="height:44px;border:1.5px solid rgba(71,85,105,0.9);border-radius:12px;background:transparent;color:#e2e8f0;font-size:13px;font-weight:800;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;">' +
            '<span class="material-symbols-rounded" style="font-size:19px;display:flex;align-items:center;justify-content:center;width:19px;height:19px;line-height:1;flex-shrink:0;margin:0;">add</span>Aportar</button>' +
            '<button type="button" data-hucha-detalle="' + esc(h.id) + '" style="height:44px;border:1.5px solid rgba(71,85,105,0.9);border-radius:12px;background:transparent;color:#e2e8f0;font-size:13px;font-weight:800;cursor:pointer;">Detalle</button>' +
            '</div>';
        if (movil) {
            return '<article data-hucha-card="' + esc(h.id) + '" style="background:rgba(15,23,42,0.72);border:1.5px solid rgba(51,65,85,0.9);border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:14px;cursor:pointer;min-width:0;height:auto;align-self:start;box-sizing:border-box;">' +
                cabecera +
                '<div><div style="display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0;">' +
                '<div style="font-size:24px;font-weight:900;color:#f8fafc;white-space:nowrap;">' + fmt(calc.ahorrado) + '</div>' +
                '<div style="display:flex;align-items:center;gap:7px;min-width:0;white-space:nowrap;">' +
                '<span style="font-size:13px;color:#94a3b8;">de ' + fmt(calc.objetivo) + '</span>' +
                tagPorcentaje(calc) + '</div></div>' +
                '<div style="height:8px;border-radius:999px;background:rgba(51,65,85,0.75);overflow:hidden;margin-top:10px;">' +
                '<div style="height:100%;width:' + calc.progresoBarra + '%;border-radius:999px;background:' +
                colorProgreso(calc.progresoBarra) + ';"></div></div></div>' +
                '<div style="display:flex;flex-direction:column;gap:5px;min-width:0;">' +
                lineaSimpleHucha(h, calc) + '</div>' +
                botones + '</article>';
        }
        return '<article data-hucha-card="' + esc(h.id) + '" style="background:rgba(15,23,42,0.72);border:1.5px solid rgba(51,65,85,0.9);border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:16px;cursor:pointer;min-width:0;height:auto;align-self:start;">' +
            cabecera +
            '<div><div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
            '<div style="font-size:22px;font-weight:900;color:#f8fafc;">' + fmt(calc.ahorrado) + '</div>' +
            tagPorcentaje(calc) + '</div>' +
            '<div style="font-size:13px;color:#94a3b8;">de ' + fmt(calc.objetivo) + ' · ' +
            (calc.sobra > 0 ? 'Sobran ' + fmt(calc.sobra) : 'Faltan ' + fmt(calc.falta)) + '</div>' +
            '<div style="height:10px;border-radius:999px;background:rgba(51,65,85,0.75);overflow:hidden;margin-top:9px;">' +
            '<div style="height:100%;width:' + calc.progresoBarra + '%;border-radius:999px;background:' +
            colorProgreso(calc.progresoBarra) + ';"></div></div></div>' +
            '<div style="font-size:13px;color:#cbd5e1;line-height:1.45;">' +
            (calc.plan > 0
                ? 'Plan ' + fmt(calc.plan) + '/mes · ' + esc(fechaTexto) + esc(necesario)
                : 'Sin plan mensual' + (calc.necesarioMes != null && calc.falta > 0
                    ? ' · Necesitas ' + fmt(calc.necesarioMes) + '/mes' +
                      (h.fechaObjetivo ? ' para el ' + fmtFecha(h.fechaObjetivo) : '')
                    : '')) + '</div>' +
            lineaAhorroProgramado(h, calc) +
            htmlFuentes(h, calc, true) +
            botones + '</article>';
    }

    function textoDiaAhorro(cfg) {
        return cfg.dia === 'ultimo' ? 'el último día' : 'el día ' + cfg.dia;
    }
    function lineaAhorroProgramado(h, calc) {
        var cfg = h.ahorroProg;
        if (!cfg || (!cfg.activo && !cfg.desde)) return '';
        var d = datos();
        if (!cfg.activo) {
            return '<div style="font-size:12px;color:#94a3b8;">Ahorro programado pausado</div>';
        }
        var activo = resolverActivo(cfg);
        var libre = activo ? libreDeActivo(activo, asignadoPorActivo(activos())).libre : null;
        var ev = evaluarAhorroProgramado(h, d.huchaMovimientos, libre);
        var base = 'Ahorro programado: ' + fmt(calc.plan) + ' ' + textoDiaAhorro(cfg) +
            (cfg.activoNombre ? ' desde ' + esc(cfg.activoNombre) : '');
        if (ev.accion === 'esperar-libre') {
            return '<div style="background:rgba(249,115,22,0.10);border:1px solid rgba(249,115,22,0.35);border-radius:12px;padding:9px 12px;color:#fed7aa;font-size:12px;font-weight:800;line-height:1.45;">' +
                base + '<br>Pendiente: sin libre suficiente en ' + esc(cfg.activoNombre || 'la cuenta') +
                ' (libre ' + fmt(libre) + '). Se reintenta al abrir la app.</div>';
        }
        var proxima = ev.proximaFecha || ev.fecha;
        var omitido = ev.omitidos.length ? ' · Omitido ' + ev.omitidos[ev.omitidos.length - 1] : '';
        return '<div style="font-size:12px;color:#f9a8d4;font-weight:700;">' + base +
            (proxima ? ' · Próximo ' + fmtFecha(proxima) : '') + omitido + '</div>';
    }
    var procesandoAhorro = false;
    function procesarAhorroProgramado() {
        if (procesandoAhorro || typeof document === 'undefined') return;
        var d = datos();
        var candidatas = d.huchas.filter(function (h) {
            return h.estado === 'activa' && h.ahorroProg && h.ahorroProg.activo &&
                numero(h.planMensual) > 0;
        });
        if (!candidatas.length) return;
        procesandoAhorro = true;
        try {
            var cambios = false, apartados = [], avisosLibre = [];
            candidatas.slice().sort(function (a, b) {
                return String(a.nombre).localeCompare(String(b.nombre));
            }).forEach(function (h) {
                var cfg = h.ahorroProg;
                cfg.periodos = cfg.periodos || {};
                var activo = resolverActivo(cfg);
                var libre = activo ? libreDeActivo(activo, asignadoPorActivo(activos())).libre : null;
                var ev = evaluarAhorroProgramado(h, d.huchaMovimientos, libre);
                ev.omitidos.forEach(function (periodo) {
                    cfg.periodos[periodo] = 'omitido'; cambios = true;
                });
                if (ev.accion === 'apartar' && activo) {
                    d.huchaMovimientos.push({
                        id: 'hmov_auto_' + h.id + '_' + ev.periodo,
                        huchaId: h.id, tipo: 'aportacion', importe: ev.importe,
                        fecha: ev.fecha, nota: 'Ahorro programado',
                        automatico: true, periodoAutomatico: ev.periodo,
                        activoId: activo.indice, activoTipo: activo.tipo,
                        activoNombre: activo.nombre,
                        createdAt: Date.now(), updatedAt: Date.now()
                    });
                    cfg.periodos[ev.periodo] = 'hecho';
                    h.updatedAt = Date.now(); cambios = true;
                    apartados.push(h.nombre + ' +' + fmt(ev.importe));
                    if (ev.importe >= ev.calc.falta - 0.005) cfg.activo = false;
                } else if (ev.accion === 'completada') {
                    cfg.activo = false; h.updatedAt = Date.now(); cambios = true;
                } else if (ev.accion === 'esperar-libre') {
                    avisosLibre.push({ h: h, periodo: ev.periodo, libre: libre, importe: ev.importe });
                }
            });
            if (cambios) { guardar(); renderHuchas(); }
            if (apartados.length) {
                toast('savings', '#f472b6', 'Ahorro programado: ' + apartados.join(' · '));
            }
            avisosLibre.forEach(function (a) {
                var clave = 'hucha-ahorro-aviso-' + a.h.id + '-' + a.periodo + '-' + fechaISO(hoyLocal());
                try {
                    if (localStorage.getItem(clave)) return;
                    localStorage.setItem(clave, '1');
                } catch (e) {}
                toast('warning', '#fb923c', 'Ahorro programado de «' + a.h.nombre +
                    '» pendiente: libre ' + fmt(a.libre) + ' y tocan ' + fmt(a.importe));
            });
        } finally { procesandoAhorro = false; }
    }

    function filaArchivada(h, calc) {
        var tipo = h.tipo === 'viaje' ? 'Viaje' : h.tipo === 'compra' ? 'Compra' : 'Objetivo';
        var fecha = h.archivadaEn ? new Date(h.archivadaEn).toLocaleDateString('es-ES',
            { day: 'numeric', month: 'short', year: 'numeric' }) : '';
        var marcada = !!seleccionArchivadas[h.id];
        return '<label data-hucha-archivada="' + esc(h.id) + '" style="display:flex;align-items:center;gap:12px;' +
            'background:rgba(15,23,42,0.62);border:1.5px solid ' + (marcada ? 'rgba(244,114,182,0.75)' : 'rgba(51,65,85,0.75)') +
            ';border-radius:16px;padding:12px 14px;cursor:pointer;min-width:0;">' +
            '<input type="checkbox" class="hucha-check" data-hucha-archivada-check="' + esc(h.id) + '"' +
            (marcada ? ' checked' : '') + ' aria-label="Seleccionar ' + esc(h.nombre) + '">' +
            iconoHucha(h, 18, 38) +
            '<span style="flex:1;min-width:0;">' +
            '<span style="display:block;font-size:15px;font-weight:900;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(h.nombre) + '</span>' +
            '<span style="display:block;font-size:12px;color:#94a3b8;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' +
            esc(tipo + (fecha ? ' · archivada el ' + fecha : '')) + '</span></span>' +
            '<span style="text-align:right;flex-shrink:0;">' +
            '<span style="display:block;font-size:14px;font-weight:900;color:#e2e8f0;white-space:nowrap;">' + fmt(calc.ahorrado) + '</span>' +
            '<span style="display:block;font-size:12px;color:#94a3b8;margin-top:2px;white-space:nowrap;">de ' + fmt(calc.objetivo) + '</span></span></label>';
    }
    function desarchivarSeleccionadas() {
        var d = datos();
        var elegidas = d.huchas.filter(function (h) {
            return h.estado === 'archivada' && seleccionArchivadas[h.id];
        });
        if (!elegidas.length) return;
        elegidas.forEach(function (h) {
            h.estado = 'activa'; h.archivadaEn = null; h.updatedAt = Date.now();
        });
        seleccionArchivadas = {};
        guardar(); renderHuchas();
        toast('inventory_2', '#f472b6', elegidas.length === 1 ? 'Hucha desarchivada'
            : elegidas.length + ' huchas desarchivadas');
    }

    function renderHuchas() {
        var panel = document.getElementById('huchas-panel');
        var d = datos();
        var listaActivos = activos();
        var activas = d.huchas.filter(esHuchaActiva);
        var archivadas = d.huchas.filter(function (h) { return h.estado === 'archivada'; });
        var gastadas = d.huchas.filter(function (h) { return h.estado === 'gastada'; });
        var calcs = {};
        d.huchas.forEach(function (h) { calcs[h.id] = calcularHucha(h, d.huchaMovimientos); });
        var apartado = redondear(activas
            .reduce(function (s, h) { return s + calcs[h.id].ahorrado; }, 0));
        var falta = redondear(activas.reduce(function (s, h) { return s + calcs[h.id].falta; }, 0));
        var ritmo = redondear(activas.reduce(function (s, h) { return s + calcs[h.id].plan; }, 0));
        var proximas = activas.filter(function (h) { return calcs[h.id].falta > 0; })
            .map(function (h) { return { h: h, fecha: h.fechaObjetivo || calcs[h.id].fechaEstimada }; })
            .filter(function (x) { return x.fecha; })
            .sort(function (a, b) { return a.fecha.localeCompare(b.fecha); });
        var asignados = asignadoPorActivo(listaActivos);
        decorarCuentasHuchas(listaActivos, asignados);
        if (!panel) return;
        var avisos = Object.keys(asignados).map(function (k) { return asignados[k]; })
            .filter(function (a) { return a.activo && a.importe > a.activo.valor + 0.005; });

        var movil = esMovilHuchas();
        var resumen = document.getElementById('huchas-resumen');
        if (resumen) {
            resumen.style.display = activas.length ? 'grid' : 'none';
            resumen.style.gridTemplateColumns = movil
                ? 'repeat(2,minmax(0,1fr))'
                : 'repeat(auto-fit,minmax(min(100%,150px),1fr))';
            resumen.style.gap = '12px';
            resumen.style.marginBottom = movil ? '16px' : '14px';
        }
        if (resumen && activas.length) {
            var items = [
                ['Apartado', fmt(apartado)], ['Falta', fmt(falta)],
                ['Ritmo / mes', fmt(ritmo)],
                ['Próxima meta', proximas.length ? proximas[0].h.nombre + ' · ' + fmtFecha(proximas[0].fecha) : 'Sin fecha']
            ];
            if (movil) items = items.slice(0, 2);
            resumen.innerHTML = items.map(function (it, indice) {
                var foto = indice === 3 && proximas.length
                    ? '<span style="flex-shrink:0;">' + iconoHucha(proximas[0].h, 14, 26) + '</span>' : '';
                return '<div style="background:rgba(15,23,42,0.62);border:1px solid rgba(51,65,85,0.75);border-radius:16px;padding:' +
                    (movil ? '14px 16px' : '13px 15px') + ';min-width:0;box-sizing:border-box;">' +
                    '<div style="font-size:11px;font-weight:800;letter-spacing:0.06em;color:#64748b;text-transform:uppercase;">' + it[0] + '</div>' +
                    '<div style="display:flex;align-items:center;gap:8px;margin-top:5px;min-width:0;">' + foto +
                    '<span style="font-size:' + (movil ? '18px' : '17px') + ';font-weight:900;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="' + esc(it[1]) + '">' + esc(it[1]) + '</span></div></div>';
            }).join('');
        }
        var aviso = document.getElementById('huchas-avisos');
        if (aviso) {
            var htmlAviso = '';
            avisos.forEach(function (a) {
                htmlAviso += '<div style="display:flex;gap:9px;align-items:flex-start;background:rgba(249,115,22,0.10);border:1px solid rgba(249,115,22,0.35);border-radius:14px;padding:11px 13px;color:#fed7aa;font-size:13px;line-height:1.45;margin-top:9px;">' +
                    '<span class="material-symbols-rounded" style="font-size:20px;line-height:1;flex-shrink:0;">warning</span>' +
                    '<span>Has apartado ' + fmt(a.importe) + ' de <strong>' + esc(a.nombre) + '</strong>, pero su saldo es ' + fmt(a.activo.valor) + '.</span></div>';
            });
            aviso.innerHTML = htmlAviso;
            aviso.style.display = (htmlAviso && activas.length) ? '' : 'none';
            aviso.style.marginBottom = (htmlAviso && activas.length) ? '16px' : '0';
        }
        var lista = document.getElementById('huchas-lista');
        if (lista) lista.style.gap = '16px';
        if (lista) {
            lista.innerHTML = activas.length ? activas.map(tarjetaHucha).join('') :
                '<div style="grid-column:1/-1;text-align:center;padding:28px 18px;color:#94a3b8;background:rgba(15,23,42,0.5);border:1.5px dashed rgba(71,85,105,0.8);border-radius:20px;">' +
                '<span class="material-symbols-rounded" style="display:flex;align-items:center;justify-content:center;width:38px;height:38px;margin:auto;font-size:38px;line-height:1;color:#475569;margin:0 auto;">savings</span>' +
                '<div style="font-size:15px;font-weight:800;color:#e2e8f0;margin-top:8px;">' +
                ((archivadas.length || gastadas.length) ? 'No tienes huchas activas' : 'Todavía no tienes huchas') + '</div>' +
                '<div style="font-size:13px;margin-top:4px;">' +
                ((archivadas.length || gastadas.length) ? 'Crea una nueva o mira las archivadas de arriba.'
                    : 'Crea una para un viaje o una compra y ve mes a mes cuánto te queda.') + '</div></div>';
        }
        var badgeHuchas = document.getElementById('badge-huchas');
        if (badgeHuchas) badgeHuchas.textContent = activas.length;
        var badgeArch = document.getElementById('huchas-archivadas-badge');
        if (badgeArch) {
            badgeArch.textContent = archivadas.length;
            badgeArch.style.display = archivadas.length ? '' : 'none';
        }
        var btnArch = document.getElementById('huchas-archivadas-btn');
        if (btnArch) btnArch.onclick = function () {
            mostrarArchivadas = !mostrarArchivadas; renderHuchas();
        };
        var listaArch = document.getElementById('huchas-archivadas-lista');
        if (listaArch) {
            var verArch = mostrarArchivadas && archivadas.length;
            listaArch.style.display = verArch ? '' : 'none';
            var nSel = archivadas.filter(function (h) { return seleccionArchivadas[h.id]; }).length;
            listaArch.innerHTML = verArch ?
                '<div style="display:flex;flex-direction:column;gap:8px;">' +
                archivadas.map(function (h) { return filaArchivada(h, calcs[h.id]); }).join('') +
                '<button type="button" id="huchas-desarchivar-btn"' + (nSel ? '' : ' disabled') +
                ' style="height:42px;margin-top:8px;border:1.5px solid ' +
                (nSel ? 'rgba(244,114,182,0.75)' : 'rgba(71,85,105,0.6)') +
                ';border-radius:12px;background:' + (nSel ? 'rgba(236,72,153,0.10)' : 'transparent') +
                ';color:' + (nSel ? '#fce7f3' : '#64748b') +
                ';font-size:13px;font-weight:800;cursor:' + (nSel ? 'pointer' : 'default') + ';">' +
                'Desarchivar seleccionadas (' + nSel + ')</button></div>' : '';
            listaArch.querySelectorAll('[data-hucha-archivada-check]').forEach(function (check) {
                check.addEventListener('change', function () {
                    var id = check.getAttribute('data-hucha-archivada-check');
                    if (check.checked) seleccionArchivadas[id] = true;
                    else delete seleccionArchivadas[id];
                    renderHuchas();
                });
            });
            var btnDesarch = document.getElementById('huchas-desarchivar-btn');
            if (btnDesarch) btnDesarch.addEventListener('click', desarchivarSeleccionadas);
        }
        var wrapGast = document.getElementById('huchas-gastadas-wrap');
        if (wrapGast) {
            wrapGast.style.display = gastadas.length ? '' : 'none';
            wrapGast.innerHTML = gastadas.length ?
                '<button type="button" id="huchas-toggle-gastadas" style="width:100%;height:42px;border:1.5px solid rgba(71,85,105,0.85);border-radius:12px;background:transparent;color:#cbd5e1;font-size:13px;font-weight:800;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:7px;">' +
                '<span class="material-symbols-rounded" style="font-size:19px;display:flex;align-items:center;justify-content:center;width:19px;height:19px;line-height:1;flex-shrink:0;margin:0;">inventory_2</span>' +
                (mostrarGastadas ? 'Ocultar gastadas' : 'Gastadas (' + gastadas.length + ')') + '</button>' +
                (mostrarGastadas ? '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:16px;margin-top:16px;align-items:start;">' +
                    gastadas.map(tarjetaHucha).join('') + '</div>' : '') : '';
            var toggleGast = document.getElementById('huchas-toggle-gastadas');
            if (toggleGast) toggleGast.addEventListener('click', function () {
                mostrarGastadas = !mostrarGastadas; renderHuchas();
            });
        }
        panel.querySelectorAll('[data-hucha-card]').forEach(function (card) {
            card.addEventListener('click', function () { abrirDetalleHucha(card.getAttribute('data-hucha-card')); });
        });
        panel.querySelectorAll('[data-hucha-detalle]').forEach(function (btn) {
            btn.addEventListener('click', function (e) {
                e.stopPropagation(); abrirDetalleHucha(btn.getAttribute('data-hucha-detalle'));
            });
        });
        panel.querySelectorAll('[data-hucha-aportar]').forEach(function (btn) {
            btn.addEventListener('click', function (e) {
                e.stopPropagation(); abrirMovimientoHucha(btn.getAttribute('data-hucha-aportar'), 'aportacion');
            });
        });
    }
    function programarRender() {
        clearTimeout(renderTimer);
        renderTimer = setTimeout(function () {
            procesarAhorroProgramado(); renderHuchas();
        }, 30);
    }

    // ---------------- modal genérico ----------------
    function abrirModal(html, ancho) {
        cerrarModal();
        var overlay = document.createElement('div');
        overlay.id = 'hucha-modal-overlay';
        overlay.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(2,6,23,0.78);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;overflow:hidden;padding:calc(18px + env(safe-area-inset-top,0px)) 12px calc(18px + env(safe-area-inset-bottom,0px));box-sizing:border-box;overscroll-behavior:contain;';
        overlay.innerHTML = '<div role="dialog" aria-modal="true" style="width:100%;max-width:' + (ancho || 620) +
            'px;max-height:calc(100dvh - 36px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px));overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;margin:auto;background:linear-gradient(160deg,#111c33,#0b1220);border:1.5px solid rgba(71,85,105,0.9);border-radius:24px;padding:22px 22px calc(22px + env(safe-area-inset-bottom,0px));box-sizing:border-box;box-shadow:0 24px 70px rgba(0,0,0,0.55);">' + html + '</div>';
        overlay.dataset.overflowPrevio = document.body.style.overflow || '';
        document.body.style.overflow = 'hidden';
        document.body.appendChild(overlay);
        overlay.addEventListener('click', function (e) { if (e.target === overlay) cerrarModal(); });
        return overlay;
    }
    function cerrarModal() {
        var overlay = document.getElementById('hucha-modal-overlay');
        if (overlay) {
            document.body.style.overflow = overlay.dataset.overflowPrevio || '';
            overlay.remove();
        }
        cerrarCalendarioHucha();
    }
    function cabeceraModal(titulo, subtitulo) {
        return '<div style="display:flex;align-items:flex-start;gap:12px;margin-bottom:18px;">' +
            '<div style="width:100%;flex:1;min-width:0;"><div style="font-size:21px;font-weight:900;color:#f8fafc;">' + esc(titulo) + '</div>' +
            (subtitulo ? '<div style="font-size:13px;color:#94a3b8;margin-top:3px;line-height:1.45;">' + esc(subtitulo) + '</div>' : '') + '</div>' +
            '<button type="button" id="hucha-modal-cerrar" aria-label="Cerrar" style="width:38px;height:38px;border-radius:12px;border:1.5px solid rgba(71,85,105,0.9);background:transparent;color:#e2e8f0;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;">' +
            '<span class="material-symbols-rounded" style="font-size:21px;display:flex;align-items:center;justify-content:center;width:21px;height:21px;line-height:1;flex-shrink:0;margin:auto;">close</span></button></div>';
    }
    function conectarCerrar() {
        var btn = document.getElementById('hucha-modal-cerrar');
        if (btn) btn.addEventListener('click', cerrarModal);
    }
    function estiloInput() {
        return 'width:100%;height:46px;box-sizing:border-box;border-radius:12px;border:1.5px solid rgba(71,85,105,0.95);background:rgba(15,23,42,0.78);color:#f8fafc;padding:0 13px;font-size:14px;font-weight:700;outline:none;';
    }
    function etiqueta(texto) {
        return '<label style="display:block;font-size:11px;font-weight:800;letter-spacing:0.07em;color:#94a3b8;text-transform:uppercase;margin:0 0 7px;">' + esc(texto) + '</label>';
    }
    function botonPrincipal(id, texto, icono, estiloExtra) {
        return '<button type="button" id="' + id + '" style="flex:1;min-width:0;height:46px;box-sizing:border-box;white-space:nowrap;border:1.5px solid rgba(244,114,182,0.75);border-radius:13px;background:rgba(236,72,153,0.10);color:#fce7f3;font-size:14px;font-weight:900;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:7px;' + (estiloExtra || '') + '">' +
            (icono ? '<span class="material-symbols-rounded" style="font-size:20px;display:flex;align-items:center;justify-content:center;width:20px;height:20px;line-height:1;flex-shrink:0;margin:0;">' + icono + '</span>' : '') + esc(texto) + '</button>';
    }
    function botonSecundario(id, texto, peligro, estiloExtra) {
        return '<button type="button" id="' + id + '" style="flex:1;min-width:0;height:46px;box-sizing:border-box;white-space:nowrap;border:1.5px solid ' +
            (peligro ? 'rgba(248,113,113,0.65)' : 'rgba(71,85,105,0.95)') + ';border-radius:13px;background:transparent;color:' +
            (peligro ? '#fca5a5' : '#e2e8f0') + ';font-size:14px;font-weight:800;cursor:pointer;display:flex;align-items:center;justify-content:center;' + (estiloExtra || '') + '">' + esc(texto) + '</button>';
    }

    function ajustarAnchoImporte(input) {
        if (input) input.style.width = Math.max(4, input.value.length) + 'ch';
    }

    // ---------------- calendario propio ----------------
    function asegurarCalendario() {
        var panel = document.getElementById('hucha-cal-panel');
        if (panel) return panel;
        panel = document.createElement('div');
        panel.id = 'hucha-cal-panel';
        panel.style.cssText = 'display:none;position:fixed;z-index:10100;width:min(340px,calc(100vw - 24px));background:linear-gradient(160deg,#17233d,#0b1220);border:1.5px solid rgba(71,85,105,0.95);border-radius:18px;padding:14px;box-sizing:border-box;box-shadow:0 22px 55px rgba(0,0,0,0.6);';
        panel.innerHTML =
            '<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">' +
            '<button type="button" id="hucha-cal-prev" aria-label="Mes anterior" style="width:36px;height:36px;border-radius:10px;border:1.5px solid rgba(71,85,105,0.9);background:transparent;color:#e2e8f0;cursor:pointer;display:flex;align-items:center;justify-content:center;">' +
            '<span class="material-symbols-rounded" style="font-size:20px;display:flex;align-items:center;justify-content:center;width:20px;height:20px;line-height:1;flex-shrink:0;margin:auto;">chevron_left</span></button>' +
            '<button type="button" id="hucha-cal-mes" style="flex:1;height:36px;border:none;background:transparent;color:#f8fafc;font-size:14px;font-weight:900;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:4px;"></button>' +
            '<button type="button" id="hucha-cal-next" aria-label="Mes siguiente" style="width:36px;height:36px;border-radius:10px;border:1.5px solid rgba(71,85,105,0.9);background:transparent;color:#e2e8f0;cursor:pointer;display:flex;align-items:center;justify-content:center;">' +
            '<span class="material-symbols-rounded" style="font-size:20px;display:flex;align-items:center;justify-content:center;width:20px;height:20px;line-height:1;flex-shrink:0;margin:auto;">chevron_right</span></button></div>' +
            '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:3px;text-align:center;font-size:11px;font-weight:800;color:#64748b;margin-bottom:5px;">' +
            '<span>L</span><span>M</span><span>X</span><span>J</span><span>V</span><span>S</span><span>D</span></div>' +
            '<div id="hucha-cal-grid" style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px;"></div>';
        document.body.appendChild(panel);
        document.getElementById('hucha-cal-prev').addEventListener('click', function () { moverCalendario(-1); });
        document.getElementById('hucha-cal-next').addEventListener('click', function () { moverCalendario(1); });
        document.addEventListener('click', function (e) {
            var p = document.getElementById('hucha-cal-panel');
            if (p && p.style.display !== 'none' && e.target.isConnected && !p.contains(e.target) &&
                !(e.target.closest && e.target.closest('[data-hucha-fecha-btn]'))) cerrarCalendarioHucha();
        }, true);
        return panel;
    }
    function moverCalendario(delta) {
        if (root._huchaCalVistaAnos) return;
        var actual = root._huchaCalFecha || hoyLocal();
        root._huchaCalFecha = new Date(actual.getFullYear(), actual.getMonth() + delta, 1);
        pintarCalendario();
    }
    function pintarCalendario() {
        if (typeof root._buildCalPanel !== 'function') return;
        root._buildCalPanel('hucha', 'hucha-cal-panel', 'hucha-cal-grid', 'hucha-cal-mes',
            calSeleccion || null, function (iso) {
                calSeleccion = iso;
                cerrarCalendarioHucha();
                if (calCallback) calCallback(iso);
            }, { prevBtnId: 'hucha-cal-prev', nextBtnId: 'hucha-cal-next' });
    }
    function abrirCalendarioHucha(boton, iso, callback) {
        var panel = asegurarCalendario();
        calSeleccion = iso || fechaISO(hoyLocal());
        calCallback = callback;
        var fecha = parseFecha(calSeleccion) || hoyLocal();
        root._huchaCalFecha = new Date(fecha.getFullYear(), fecha.getMonth(), 1);
        root._huchaCalVistaAnos = false;
        panel.style.display = 'block';
        pintarCalendario();
        if (typeof root._positionCalPanel === 'function') {
            root._positionCalPanel('hucha-cal-panel', boton, 'hucha-cal-grid');
        } else {
            var r = boton.getBoundingClientRect();
            panel.style.left = Math.max(12, Math.min(r.left, window.innerWidth - 352)) + 'px';
            panel.style.top = Math.min(r.bottom + 8, window.innerHeight - 380) + 'px';
        }
    }
    function cerrarCalendarioHucha() {
        var panel = document.getElementById('hucha-cal-panel');
        if (panel) panel.style.display = 'none';
    }
    function botonFecha(id, iso, textoVacio) {
        return '<button type="button" id="' + id + '" data-hucha-fecha-btn="1" style="width:100%;height:46px;box-sizing:border-box;border-radius:12px;border:1.5px solid rgba(71,85,105,0.95);background:rgba(15,23,42,0.78);color:#f8fafc;padding:0 13px;font-size:14px;font-weight:800;cursor:pointer;display:flex;align-items:center;gap:9px;text-align:left;">' +
            '<span class="material-symbols-rounded" style="font-size:20px;display:flex;align-items:center;justify-content:center;width:20px;height:20px;line-height:1;flex-shrink:0;margin:auto;color:#f472b6;">calendar_month</span>' +
            '<span style="flex:1;">' + esc(iso ? fmtFecha(iso) : (textoVacio || 'Sin fecha')) + '</span></button>';
    }

    // ---------------- selector de activo ----------------
    function htmlSelectorActivo(seleccionado, etiquetaTexto, idBtn) {
        var activo = seleccionado ? resolverActivo(seleccionado) : null;
        var nombre = seleccionado ? (seleccionado.activoNombre || seleccionado.nombre) : '';
        return etiqueta(etiquetaTexto) +
            '<button type="button" id="' + (idBtn || 'hucha-activo-btn') + '" style="width:100%;min-height:56px;box-sizing:border-box;border-radius:13px;border:1.5px solid ' +
            (seleccionado ? 'rgba(244,114,182,0.75)' : 'rgba(251,191,36,0.65)') +
            ';background:rgba(15,23,42,0.78);color:#f8fafc;padding:8px 12px;cursor:pointer;display:flex;align-items:center;gap:11px;text-align:left;">' +
            '<span style="width:38px;height:38px;border-radius:11px;background:rgba(30,41,59,0.9);display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;">' + thumbActivo(activo, 38) + '</span>' +
            '<span style="width:100%;flex:1;min-width:0;"><span style="display:block;font-size:14px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' +
            esc(seleccionado ? nombre : 'Elige de qué activo sale') + '</span>' +
            '<span style="display:block;font-size:12px;color:#94a3b8;">' +
            (activo ? 'Saldo ' + fmt(activo.valor) : 'Obligatorio para saber de dónde se aparta') +
            '</span></span>' +
            '<span class="material-symbols-rounded" style="font-size:21px;display:flex;align-items:center;justify-content:center;width:21px;height:21px;line-height:1;flex-shrink:0;margin:auto;color:#94a3b8;">expand_more</span></button>';
    }
    function elegirActivo(seleccionado, filtroIndices, callback, titulo) {
        root._huchaSelectorTitulo = titulo || '¿De qué activo sale?';
        root._huchaActivoIdx = seleccionado ? seleccionado.activoId : null;
        root._huchaSelectorFiltroIndices = filtroIndices || null;
        root._huchaActivoCallback = function (indice) {
            var activo = activos()[indice];
            if (!activo) return;
            callback({
                activoId: activo.indice, activoTipo: activo.tipo,
                activoNombre: activo.nombre
            });
        };
        if (typeof root.abrirSelectorCuenta === 'function') root.abrirSelectorCuenta('hucha');
    }

    // Foto de hucha: miniatura comprimida (máx 320px) para no inflar el
    // snapshot; si aun así pesara, la subida la extrae a sbasset:// privado.
    function comprimirFotoHucha(src, callback) {
        if (!src || src.indexOf('data:') !== 0) return callback(src || null);
        var img = new Image();
        img.onload = function () {
            try {
                var escala = Math.min(1, 320 / Math.max(img.width, img.height));
                var canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(img.width * escala));
                canvas.height = Math.max(1, Math.round(img.height * escala));
                canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
                var conAlpha = /^data:image\/(png|webp)[;,]/i.test(src);
                var salida = conAlpha ? canvas.toDataURL('image/png')
                    : canvas.toDataURL('image/jpeg', 0.72);
                callback(salida.length < src.length ? salida : src);
            } catch (e) { callback(src); }
        };
        img.onerror = function () { callback(src); };
        img.src = src;
    }

    // ---------------- crear / editar hucha ----------------
    function abrirFormularioHucha(id) {
        var d = datos();
        var existente = id ? d.huchas.find(function (h) { return String(h.id) === String(id); }) : null;
        var calc = existente ? calcularHucha(existente, d.huchaMovimientos) : null;
        formHucha = existente ? {
            id: existente.id, nombre: existente.nombre || '', tipo: existente.tipo || 'otro',
            objetivo: existente.objetivo || 0, inicial: calc.ahorrado,
            planMensual: existente.planMensual || 0,
            fechaObjetivo: existente.fechaObjetivo || '',
            icono: existente.icono || 'savings', color: existente.color || '#ec4899',
            iconColor: existente.iconColor || '#ffffff',
            bgGradient: existente.bgGradient || null, svgData: existente.svgData || null,
            foto: existente.foto || null,
            ahorro: existente.ahorroProg ? {
                activo: !!existente.ahorroProg.activo,
                dia: existente.ahorroProg.dia == null ? 1 : existente.ahorroProg.dia,
                fuente: existente.ahorroProg.activoNombre ? {
                    activoId: existente.ahorroProg.activoId,
                    activoTipo: existente.ahorroProg.activoTipo,
                    activoNombre: existente.ahorroProg.activoNombre
                } : null
            } : { activo: false, dia: 1, fuente: null },
            nota: existente.nota || '', fuenteInicial: null
        } : {
            id: null, nombre: '', tipo: 'viaje', objetivo: 0, inicial: 0,
            planMensual: 0, fechaObjetivo: '', icono: 'flight_takeoff',
            color: '#ec4899', iconColor: '#ffffff', bgGradient: null,
            svgData: null, foto: null,
            ahorro: { activo: false, dia: 1, fuente: null },
            nota: '', fuenteInicial: null
        };
        pintarFormularioHucha();
    }
    function resumenFormularioHuchaHTML() {
        var f = formHucha;
        var falta = Math.max(0, numero(f.objetivo) - numero(f.inicial));
        var plan = numero(f.planMensual);
        var meses = falta <= 0 ? 0 : (plan > 0 ? Math.ceil(falta / plan) : null);
        var fila = function (etiquetaTxt, valor) {
            return '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;white-space:nowrap;">' +
                '<span>' + etiquetaTxt + '</span><b>' + valor + '</b></div>';
        };
        if (falta <= 0) return fila('Meta alcanzada', fmt(numero(f.objetivo)));
        var html = fila('Faltan', fmt(falta));
        if (f.fechaObjetivo) {
            var dias = Math.round((parseFecha(f.fechaObjetivo) - hoyLocal()) / 86400000);
            html += '<div style="margin-top:8px;">' +
                fila('Necesitas', fmt(falta / Math.max(1, Math.ceil(dias / 30.4375))) + '/mes') + '</div>';
        }
        if (meses != null) {
            html += '<div style="margin-top:8px;">' +
                fila('Llegas el', fmtFecha(fechaISO(sumarMeses(hoyLocal(), meses))) + ' aprox.') + '</div>';
        } else {
            html += '<button type="button" id="hucha-resumen-plan-btn" style="width:100%;height:44px;margin-top:12px;border-radius:12px;border:1.5px solid rgba(244,114,182,0.9);background:rgba(236,72,153,0.14);color:#fce7f3;font-size:13px;font-weight:900;cursor:pointer;">Añadir plan mensual</button>';
        }
        return html;
    }
    function conectarBotonResumenPlan() {
        var btn = document.getElementById('hucha-resumen-plan-btn');
        if (!btn) return;
        btn.addEventListener('click', function () {
            var plan = document.getElementById('hucha-plan');
            if (!plan) return;
            plan.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setTimeout(function () { plan.focus({ preventScroll: true }); }, 350);
        });
    }
    function proximaFechaFormulario(f) {
        var hoy = hoyLocal();
        var venc = fechaVencimientoAhorro(f.ahorro.dia, hoy.getFullYear(), hoy.getMonth());
        if (venc < hoy) {
            var sig = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1);
            venc = fechaVencimientoAhorro(f.ahorro.dia, sig.getFullYear(), sig.getMonth());
        }
        return fechaISO(venc);
    }
    function htmlAhorroFormulario(f) {
        var a = f.ahorro;
        var opciones = '';
        for (var i = 1; i <= 28; i++) {
            var sel = String(a.dia) === String(i);
            opciones += '<button type="button" data-hucha-dia="' + i + '" aria-pressed="' + sel + '" style="height:40px;border-radius:10px;border:1.5px solid ' +
                (sel ? 'rgba(244,114,182,0.95)' : 'rgba(71,85,105,0.95)') + ';background:' +
                (sel ? 'rgba(236,72,153,0.16)' : 'rgba(15,23,42,0.55)') + ';color:' +
                (sel ? '#fbcfe8' : '#e2e8f0') + ';font-size:13px;font-weight:900;cursor:pointer;">' + i + '</button>';
        }
        var selUltimo = a.dia === 'ultimo';
        opciones += '<button type="button" data-hucha-dia="ultimo" aria-pressed="' + selUltimo + '" style="grid-column:1 / -1;height:40px;border-radius:10px;border:1.5px solid ' +
            (selUltimo ? 'rgba(244,114,182,0.95)' : 'rgba(71,85,105,0.95)') + ';background:' +
            (selUltimo ? 'rgba(236,72,153,0.16)' : 'rgba(15,23,42,0.55)') + ';color:' +
            (selUltimo ? '#fbcfe8' : '#e2e8f0') + ';font-size:13px;font-weight:900;cursor:pointer;">Último día</button>';
        return '<div style="margin-top:16px;background:rgba(236,72,153,0.07);border:1px solid rgba(236,72,153,0.25);border-radius:16px;padding:14px;">' +
            '<label style="display:flex;align-items:center;gap:11px;cursor:pointer;">' +
            '<input id="hucha-ahorro-activo" class="hucha-check" type="checkbox"' + (a.activo ? ' checked' : '') +
            ' style="flex-shrink:0;">' +
            '<span style="flex:1;min-width:0;"><span style="display:block;font-size:14px;font-weight:900;color:#f8fafc;">Ahorro programado</span>' +
            '<span style="display:block;font-size:12px;color:#94a3b8;">Aparta el plan mensual solo, sin tocar el saldo del banco</span></span>' +
            '<span style="font-size:12px;font-weight:900;color:' + (a.activo ? '#34d399' : '#94a3b8') + ';">' +
            (a.activo ? 'Activo' : 'Pausado') + '</span></label>' +
            '<div id="hucha-ahorro-detalle" style="display:' + (a.activo ? 'block' : 'none') + ';">' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px;margin-top:14px;">' +
            '<div style="min-width:0;position:relative;">' + etiqueta('Día del mes') +
            '<button type="button" id="hucha-ahorro-dia-btn" aria-haspopup="true" aria-expanded="false" style="' + estiloInput() + 'display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer;text-align:left;">' +
            '<span>' + (a.dia === 'ultimo' ? 'Último día' : 'Día ' + esc(a.dia)) + '</span>' +
            '<span class="material-symbols-rounded" style="font-size:20px;display:flex;align-items:center;justify-content:center;width:20px;height:20px;line-height:1;flex-shrink:0;margin:auto;">expand_more</span></button>' +
            '<div id="hucha-ahorro-dia-panel" style="display:none;margin-top:8px;background:rgba(2,6,23,0.96);border:1px solid rgba(244,114,182,0.35);border-radius:14px;padding:10px;grid-template-columns:repeat(7,1fr);gap:6px;">' + opciones + '</div></div>' +
            '<div style="min-width:0;">' + etiqueta('Próximo apartado') +
            '<div style="height:46px;display:flex;align-items:center;font-size:14px;font-weight:900;color:#f9a8d4;">' +
            esc(fmtFecha(proximaFechaFormulario(f))) + ' · ' + esc(fmt(numero(f.planMensual))) + '</div></div></div>' +
            '<div style="margin-top:12px;">' +
            htmlSelectorActivo(a.fuente, '¿De qué cuenta sale?', 'hucha-ahorro-activo-btn') + '</div>' +
            '<div style="font-size:12px;color:#94a3b8;margin-top:10px;line-height:1.45;">Si ese día no hay libre suficiente, no aparta nada y te avisa. Se reintenta al abrir la app hasta fin de mes.</div>' +
            '</div></div>';
    }
    function pintarFormularioHucha() {
        var f = formHucha, editando = !!f.id;
        var tipos = [['viaje', 'Viaje', 'flight_takeoff'], ['compra', 'Compra', 'shopping_bag'], ['otro', 'Otro', 'savings']];
        var html = cabeceraModal(editando ? 'Editar hucha' : 'Nueva hucha') +
            '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:16px;">' +
            tipos.map(function (t) {
                var activo = f.tipo === t[0];
                return '<button type="button" data-hucha-tipo="' + t[0] + '" style="height:44px;border-radius:12px;border:1.5px solid ' +
                    (activo ? 'rgba(244,114,182,0.9)' : 'rgba(71,85,105,0.95)') + ';background:' +
                    (activo ? 'rgba(236,72,153,0.14)' : 'transparent') +
                    ';color:' + (activo ? '#fbcfe8' : '#e2e8f0') + ';font-size:13px;font-weight:900;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;">' +
                    '<span class="material-symbols-rounded" style="font-size:19px;display:flex;align-items:center;justify-content:center;width:19px;height:19px;line-height:1;flex-shrink:0;margin:0;">' + t[2] + '</span>' + t[1] + '</button>';
            }).join('') + '</div>' +
            '<div style="display:flex;gap:12px;align-items:flex-end;margin-bottom:14px;">' +
            '<div>' + etiqueta('Icono / foto') + '<button type="button" id="hucha-icono-btn" data-color-icono="' + esc(f.iconColor) + '" data-bg-color="' + esc(f.color) + '" aria-label="Elegir icono o foto" style="border:none;background:transparent;padding:0;cursor:pointer;">' +
            iconoHucha(f, 25) + '</button>' +
            (f.foto ? '<button type="button" id="hucha-quitar-foto" style="display:block;border:none;background:transparent;color:#94a3b8;font-size:12px;font-weight:800;cursor:pointer;padding:6px 0 0;">Quitar foto</button>' : '') +
            '</div>' +
            '<div style="width:100%;flex:1;min-width:0;">' + etiqueta('Nombre') +
            '<input id="hucha-nombre" type="text" value="' + esc(f.nombre) + '" placeholder="Ej. Viaje a Japón" style="' + estiloInput() + '"></div></div>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px;">' +
            '<div style="min-width:0;">' + etiqueta('Objetivo') +
            '<div class="hucha-importe-box" style="display:flex;justify-content:center;align-items:center;gap:6px;"><input id="hucha-objetivo" class="importe-grande" type="text" inputmode="decimal" value="' +
            (f.objetivo ? esc(String(f.objetivo).replace('.', ',')) : '') + '" placeholder="0,00" style="flex:none;min-width:0;text-align:right;">' +
            '<span class="importe-grande-euro" style="flex-shrink:0;">€</span></div></div>' +
            '<div style="min-width:0;">' + etiqueta(editando ? 'Ya apartado' : 'Ya apartado (opcional)') +
            '<div class="hucha-importe-box" style="display:flex;justify-content:center;align-items:center;gap:6px;"><input id="hucha-inicial" class="importe-grande" type="text" inputmode="decimal" ' +
            (editando ? 'readonly ' : '') + 'value="' + (f.inicial ? esc(String(f.inicial).replace('.', ',')) : '') +
            '" placeholder="0,00" style="flex:none;min-width:0;text-align:right;' + (editando ? 'opacity:0.65;' : '') + '">' +
            '<span class="importe-grande-euro" style="flex-shrink:0;">€</span></div></div></div>' +
            '<div id="hucha-fuente-inicial-wrap" style="margin-top:14px;display:' +
            (!editando && numero(f.inicial) > 0 ? 'block' : 'none') + ';">' +
            htmlSelectorActivo(f.fuenteInicial, '¿De qué activo sale lo ya apartado?') + '</div>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px;margin-top:14px;">' +
            '<div style="min-width:0;">' + etiqueta('Plan mensual') +
            '<div class="hucha-importe-box" style="display:flex;justify-content:center;align-items:center;gap:6px;"><input id="hucha-plan" class="importe-grande" type="text" inputmode="decimal" value="' +
            (f.planMensual ? esc(String(f.planMensual).replace('.', ',')) : '') + '" placeholder="0,00" style="flex:none;min-width:0;text-align:right;">' +
            '<span class="importe-grande-euro" style="flex-shrink:0;">€</span></div></div>' +
            '<div style="min-width:0;">' + etiqueta('Fecha objetivo (opcional)') + botonFecha('hucha-fecha-objetivo-btn', f.fechaObjetivo, 'Sin fecha') +
            (f.fechaObjetivo ? '<button type="button" id="hucha-quitar-fecha" style="border:none;background:transparent;color:#94a3b8;font-size:12px;font-weight:800;cursor:pointer;padding:6px 0 0;">Quitar fecha</button>' : '') +
            '</div></div>' +
            htmlAhorroFormulario(f) +
            '<div style="margin-top:14px;">' + etiqueta('Nota (opcional)') +
            '<input id="hucha-nota" type="text" value="' + esc(f.nota) + '" placeholder="Para qué es esta hucha" style="' + estiloInput() + '"></div>' +
            '<div id="hucha-form-resumen" style="margin-top:16px;background:rgba(236,72,153,0.09);border:1px solid rgba(236,72,153,0.28);border-radius:14px;padding:14px 16px;font-size:13px;font-weight:800;color:#fbcfe8;line-height:1.45;">' +
            resumenFormularioHuchaHTML() + '</div>' +
            '<div id="hucha-form-error" style="display:none;margin-top:12px;color:#fca5a5;font-size:13px;font-weight:800;line-height:1.45;"></div>' +
            '<div style="display:flex;gap:10px;margin-top:18px;">' + botonSecundario('hucha-cancelar', 'Cancelar', false, 'flex:0 0 34%;') +
            botonPrincipal('hucha-guardar', editando ? 'Guardar cambios' : 'Crear hucha', 'savings', 'flex:1;') + '</div>';
        abrirModal(html, 640);
        conectarCerrar();
        conectarFormularioHucha();
    }
    function leerFormularioHucha() {
        var f = formHucha;
        f.nombre = document.getElementById('hucha-nombre').value.trim();
        f.objetivo = parseImporte(document.getElementById('hucha-objetivo').value);
        if (!f.id) f.inicial = parseImporte(document.getElementById('hucha-inicial').value);
        f.planMensual = parseImporte(document.getElementById('hucha-plan').value);
        f.nota = document.getElementById('hucha-nota').value.trim();
        var chk = document.getElementById('hucha-ahorro-activo');
        if (chk) f.ahorro.activo = chk.checked;
        // El día vive en formHucha; el selector propio lo actualiza al tocar.
    }
    function conectarFormularioHucha() {
        var f = formHucha;
        conectarBotonResumenPlan();
        ['hucha-objetivo', 'hucha-inicial', 'hucha-plan'].forEach(function (id) {
            var inp = document.getElementById(id);
            if (inp) inp.style.width = Math.max(4, inp.value.length) + 'ch';
        });
        document.querySelectorAll('[data-hucha-tipo]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                leerFormularioHucha(); f.tipo = btn.getAttribute('data-hucha-tipo');
                if (!f.id && !f.svgData) f.icono = f.tipo === 'viaje' ? 'flight_takeoff' : f.tipo === 'compra' ? 'shopping_bag' : 'savings';
                pintarFormularioHucha();
            });
        });
        ['hucha-nombre', 'hucha-objetivo', 'hucha-inicial', 'hucha-plan', 'hucha-nota'].forEach(function (id) {
            var input = document.getElementById(id);
            if (input) input.addEventListener('input', function () {
                if (id === 'hucha-objetivo' || id === 'hucha-inicial' || id === 'hucha-plan') input.style.width = Math.max(4, input.value.length) + 'ch';
                leerFormularioHucha();
                var wrap = document.getElementById('hucha-fuente-inicial-wrap');
                if (wrap) wrap.style.display = (!f.id && numero(f.inicial) > 0) ? 'block' : 'none';
                var resumen = document.getElementById('hucha-form-resumen');
                if (resumen) { resumen.innerHTML = resumenFormularioHuchaHTML(); conectarBotonResumenPlan(); }
            });
        });
        var iconoBtn = document.getElementById('hucha-icono-btn');
        if (iconoBtn) iconoBtn.addEventListener('click', function () {
            leerFormularioHucha();
            root._huchaIconPickerCallback = function (sel) {
                if (sel.imagen) {
                    comprimirFotoHucha(sel.imagen, function (foto) {
                        f.foto = foto; pintarFormularioHucha();
                    });
                    return;
                }
                f.foto = null;
                f.icono = sel.icon || f.icono; f.color = sel.color || f.color;
                f.iconColor = sel.iconColor || '#ffffff';
                f.bgGradient = sel.bgGradient || null; f.svgData = sel.svgData || null;
                pintarFormularioHucha();
            };
            if (typeof root.abrirSelectorIconos === 'function') {
                root.abrirSelectorIconos(iconoBtn);
            }
        });
        var quitarFoto = document.getElementById('hucha-quitar-foto');
        if (quitarFoto) quitarFoto.addEventListener('click', function () {
            leerFormularioHucha(); f.foto = null; pintarFormularioHucha();
        });
        var chkAhorro = document.getElementById('hucha-ahorro-activo');
        if (chkAhorro) chkAhorro.addEventListener('change', function () {
            leerFormularioHucha(); pintarFormularioHucha();
        });
        var diaBtn = document.getElementById('hucha-ahorro-dia-btn');
        var diaPanel = document.getElementById('hucha-ahorro-dia-panel');
        if (root._huchaDiaFuera) {
            document.removeEventListener('click', root._huchaDiaFuera, true);
            root._huchaDiaFuera = null;
        }
        if (diaBtn && diaPanel) {
            diaBtn.addEventListener('click', function (ev) {
                ev.stopPropagation();
                var abierto = diaPanel.style.display === 'grid';
                diaPanel.style.display = abierto ? 'none' : 'grid';
                diaBtn.setAttribute('aria-expanded', abierto ? 'false' : 'true');
            });
            diaPanel.addEventListener('click', function (ev) { ev.stopPropagation(); });
            diaPanel.querySelectorAll('[data-hucha-dia]').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    leerFormularioHucha();
                    var v = btn.getAttribute('data-hucha-dia');
                    f.ahorro.dia = v === 'ultimo' ? 'ultimo' : Number(v);
                    pintarFormularioHucha();
                });
            });
            root._huchaDiaFuera = function (ev) {
                var panel = document.getElementById('hucha-ahorro-dia-panel');
                var boton = document.getElementById('hucha-ahorro-dia-btn');
                if (!panel || !boton) {
                    document.removeEventListener('click', root._huchaDiaFuera, true);
                    root._huchaDiaFuera = null;
                    return;
                }
                if (!panel.contains(ev.target) && !boton.contains(ev.target)) {
                    panel.style.display = 'none';
                    boton.setAttribute('aria-expanded', 'false');
                }
            };
            document.addEventListener('click', root._huchaDiaFuera, true);
        }
        var ahorroBtn = document.getElementById('hucha-ahorro-activo-btn');
        if (ahorroBtn) ahorroBtn.addEventListener('click', function () {
            leerFormularioHucha();
            elegirActivo(f.ahorro.fuente, null, function (fuente) {
                f.ahorro.fuente = fuente; pintarFormularioHucha();
            }, '¿De qué cuenta sale el ahorro programado?');
        });
        var activoBtn = document.getElementById('hucha-activo-btn');
        if (activoBtn) activoBtn.addEventListener('click', function () {
            leerFormularioHucha();
            elegirActivo(f.fuenteInicial, null, function (fuente) {
                f.fuenteInicial = fuente; pintarFormularioHucha();
            }, '¿De qué activo sale lo ya apartado?');
        });
        var fechaBtn = document.getElementById('hucha-fecha-objetivo-btn');
        if (fechaBtn) fechaBtn.addEventListener('click', function () {
            leerFormularioHucha();
            abrirCalendarioHucha(fechaBtn, f.fechaObjetivo || fechaISO(sumarMeses(hoyLocal(), 6)), function (iso) {
                f.fechaObjetivo = iso; pintarFormularioHucha();
            });
        });
        var quitar = document.getElementById('hucha-quitar-fecha');
        if (quitar) quitar.addEventListener('click', function () {
            leerFormularioHucha(); f.fechaObjetivo = ''; pintarFormularioHucha();
        });
        document.getElementById('hucha-cancelar').addEventListener('click', cerrarModal);
        document.getElementById('hucha-guardar').addEventListener('click', guardarFormularioHucha);
    }
    function errorFormulario(texto) {
        var el = document.getElementById('hucha-form-error');
        if (el) { el.textContent = texto; el.style.display = 'block'; }
    }
    function guardarFormularioHucha() {
        leerFormularioHucha();
        var f = formHucha, d = datos(), ahora = Date.now();
        if (!f.nombre) return errorFormulario('Ponle un nombre a la hucha.');
        if (!(numero(f.objetivo) > 0)) return errorFormulario('El objetivo tiene que ser mayor que cero.');
        if (!f.id && numero(f.inicial) > 0 && !f.fuenteInicial) {
            return errorFormulario('Elige de qué activo sale lo que ya tienes apartado.');
        }
        if (f.ahorro.activo && !(numero(f.planMensual) > 0)) {
            return errorFormulario('Para el ahorro programado pon un plan mensual mayor que cero.');
        }
        if (f.ahorro.activo && !f.ahorro.fuente) {
            return errorFormulario('Elige de qué cuenta sale el ahorro programado.');
        }
        function cfgAhorro(anterior) {
            var hoy = hoyLocal();
            var venc = fechaVencimientoAhorro(f.ahorro.dia, hoy.getFullYear(), hoy.getMonth());
            var desde = venc >= hoy ? periodoDe(hoy) : sumarPeriodo(periodoDe(hoy), 1);
            var cambiado = !anterior || !anterior.activo ||
                String(anterior.dia) !== String(f.ahorro.dia) ||
                (anterior.activoNombre || '') !== (f.ahorro.fuente ? f.ahorro.fuente.activoNombre : '');
            return {
                activo: !!f.ahorro.activo, dia: f.ahorro.dia,
                activoId: f.ahorro.fuente ? f.ahorro.fuente.activoId : null,
                activoTipo: f.ahorro.fuente ? f.ahorro.fuente.activoTipo : null,
                activoNombre: f.ahorro.fuente ? f.ahorro.fuente.activoNombre : null,
                desde: (anterior && !cambiado && anterior.desde) ? anterior.desde : desde,
                periodos: (anterior && anterior.periodos) || {}
            };
        }
        if (f.id) {
            var h = d.huchas.find(function (x) { return String(x.id) === String(f.id); });
            if (!h) return;
            Object.assign(h, {
                nombre: f.nombre, tipo: f.tipo, objetivo: redondear(f.objetivo),
                planMensual: redondear(f.planMensual), fechaObjetivo: f.fechaObjetivo || '',
                icono: f.icono, color: f.color, iconColor: f.iconColor,
                bgGradient: f.bgGradient, svgData: f.svgData, foto: f.foto || null,
                ahorroProg: cfgAhorro(h.ahorroProg), nota: f.nota,
                updatedAt: ahora
            });
            guardar(); procesarAhorroProgramado(); renderHuchas(); abrirDetalleHucha(h.id);
            toast('savings', '#f472b6', 'Hucha actualizada');
            return;
        }
        var nueva = {
            id: nuevoId('hucha'), nombre: f.nombre, tipo: f.tipo,
            objetivo: redondear(f.objetivo), planMensual: redondear(f.planMensual),
            fechaObjetivo: f.fechaObjetivo || '', fechaInicio: fechaISO(hoyLocal()),
            icono: f.icono, color: f.color, iconColor: f.iconColor,
            bgGradient: f.bgGradient, svgData: f.svgData, foto: f.foto || null,
            ahorroProg: cfgAhorro(null), nota: f.nota,
            estado: 'activa', createdAt: ahora, updatedAt: ahora
        };
        d.huchas.push(nueva);
        if (numero(f.inicial) > 0) {
            d.huchaMovimientos.push({
                id: nuevoId('huchamov'), huchaId: nueva.id, tipo: 'inicial',
                importe: redondear(f.inicial), fecha: fechaISO(hoyLocal()),
                nota: 'Ya apartado al crearla',
                activoId: f.fuenteInicial.activoId, activoTipo: f.fuenteInicial.activoTipo,
                activoNombre: f.fuenteInicial.activoNombre,
                createdAt: ahora, updatedAt: ahora
            });
        }
        guardar(); procesarAhorroProgramado(); renderHuchas(); abrirDetalleHucha(nueva.id);
        toast('savings', '#f472b6', 'Hucha creada');
    }

    // ---------------- detalle ----------------
    function marcadorTemporal(h, calc) {
        var programadoActivo = !!(h.ahorroProg && h.ahorroProg.activo);
        if (!(calc.ahorrado > 0) && !(calc.plan > 0) && !programadoActivo) return '';
        var hoy = hoyLocal();
        var inicio = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
        var fin = parseFecha(h.fechaObjetivo || calc.fechaEstimada) || sumarMeses(hoy, 5);
        var finMes = new Date(fin.getFullYear(), fin.getMonth(), 1);
        if (finMes < inicio) finMes = inicio;
        var mesesTotal = (finMes.getFullYear() - inicio.getFullYear()) * 12 +
            (finMes.getMonth() - inicio.getMonth());
        var puntos = Math.min(6, mesesTotal + 1);
        var meses = [];
        for (var i = 0; i < puntos; i++) {
            var desplazamiento = puntos === 1 ? 0 :
                Math.round(i * mesesTotal / (puntos - 1));
            var fecha = new Date(inicio.getFullYear(), inicio.getMonth() + desplazamiento, 1);
            var proyectado = desplazamiento > 0;
            var acumulado = proyectado
                ? redondear(Math.min(Math.max(calc.objetivo, calc.ahorrado),
                    calc.ahorrado + Math.max(0, calc.plan || calc.ritmoReal || 0) * desplazamiento))
                : calc.ahorrado;
            meses.push({ fecha: fecha, acumulado: acumulado, proyectado: proyectado });
        }
        var maximo = Math.max.apply(null, meses.map(function (m) { return m.acumulado; }).concat([1]));
        function fmtAcumulado(n) {
            var v = redondear(n);
            return Number.isInteger(v) ? v.toLocaleString('es-ES') + ' €' : fmt(v);
        }
        return '<div style="margin-top:18px;"><div style="font-size:11px;font-weight:800;letter-spacing:0.06em;color:#64748b;margin-bottom:12px;">MARCADOR TEMPORAL</div>' +
            '<div style="position:relative;display:flex;align-items:flex-end;gap:14px;padding:0 6px;">' +
            '<div style="position:absolute;left:0;right:0;bottom:22px;border-bottom:1.5px solid rgba(71,85,105,0.8);"></div>' +
            meses.map(function (m) {
                var alto = Math.max(4, Math.round(m.acumulado / maximo * 96));
                var mes = m.fecha.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
                var etiquetaMes = mes.charAt(0).toUpperCase() + mes.slice(1) + ' ' + String(m.fecha.getFullYear()).slice(2);
                return '<div title="' + esc(m.fecha.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }) + ' · ' + fmt(m.acumulado) + (m.proyectado ? ' · previsto' : ' · apartado')) +
                    '" style="position:relative;flex:1;min-width:0;height:148px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;">' +
                    '<div style="margin-bottom:5px;font-size:11px;line-height:1;font-weight:900;white-space:nowrap;color:' +
                    (m.proyectado ? '#94a3b8' : '#f9a8d4') + ';">' + esc(fmtAcumulado(m.acumulado)) + '</div>' +
                    '<div style="width:100%;max-width:36px;height:' + alto + 'px;border-radius:8px 8px 0 0;background:' +
                    (m.proyectado
                        ? 'repeating-linear-gradient(45deg,rgba(148,163,184,0.55) 0 7px,rgba(71,85,105,0.45) 7px 14px)'
                        : 'linear-gradient(180deg,#f472b6,#db2777)') + ';"></div>' +
                    '<div style="height:22px;padding-top:7px;box-sizing:border-box;font-size:11px;line-height:1;font-weight:700;color:#94a3b8;white-space:nowrap;">' + esc(etiquetaMes) + '</div></div>';
            }).join('') + '</div>' +
            '<div style="display:flex;align-items:center;justify-content:center;gap:7px;font-size:12px;color:#94a3b8;margin-top:10px;text-align:center;">' +
            '<span style="width:14px;height:10px;border-radius:3px;background:linear-gradient(180deg,#f472b6,#db2777);display:inline-block;"></span><span>Rosa: apartado</span>' +
            '<span style="width:14px;height:10px;border-radius:3px;background:repeating-linear-gradient(45deg,rgba(148,163,184,0.55) 0 4px,rgba(71,85,105,0.45) 4px 8px);display:inline-block;margin-left:10px;"></span><span>Rayado: previsto</span></div></div>';
    }
    function historialHtml(h, calc) {
        if (!calc.movimientos.length) {
            return '<div style="color:#94a3b8;font-size:13px;padding:14px 0;">Sin movimientos todavía. Aporta el primer importe y elige de qué activo sale.</div>';
        }
        var grupos = {}, orden = [];
        calc.movimientos.slice().reverse().forEach(function (m) {
            var clave = String(m.fecha || '').slice(0, 7);
            if (!grupos[clave]) { grupos[clave] = []; orden.push(clave); }
            grupos[clave].push(m);
        });
        return orden.map(function (clave) {
            var movs = grupos[clave];
            var neto = redondear(movs.reduce(function (s, m) { return s + importeMovimiento(m); }, 0));
            var fecha = parseFecha(clave + '-01');
            var titulo = fecha ? fecha.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }) : clave;
            titulo = titulo.charAt(0).toUpperCase() + titulo.slice(1);
            return '<div style="margin-top:15px;"><div style="display:flex;justify-content:space-between;gap:10px;font-size:13px;font-weight:900;color:#e2e8f0;">' +
                '<span>' + esc(titulo) + '</span>' +
                (movs.length > 1 ? '<span style="color:' + (neto >= 0 ? '#34d399' : '#fb923c') + ';">' +
                    (neto > 0 ? '+' : '') + fmt(neto) + '</span>' : '') + '</div>' +
                movs.map(function (m) {
                    var importe = importeMovimiento(m);
                    var activo = resolverActivo(m);
                    return '<div style="display:flex;align-items:center;gap:10px;padding:12px;margin-top:10px;background:rgba(15,23,42,0.55);border:1px solid rgba(51,65,85,0.65);border-radius:14px;box-sizing:border-box;">' +
                        '<span style="width:36px;height:36px;border-radius:11px;background:rgba(30,41,59,0.85);display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;">' + thumbActivo(activo, 36) + '</span>' +
                        '<div style="width:100%;flex:1;min-width:0;"><div style="font-size:13px;font-weight:800;color:#f1f5f9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' +
                        esc(m.tipo === 'retirada' ? 'Retirada' : 'Aportación') + '</div>' +
                        '<div style="font-size:12px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' +
                        fmtFecha(m.fecha) + (m.nota ? ' · ' + esc(m.nota) : '') + '</div></div>' +
                        '<div style="font-size:14px;font-weight:900;color:' + (importe >= 0 ? '#34d399' : '#fb923c') + ';white-space:nowrap;">' +
                        (importe > 0 ? '+' : '') + fmt(importe) + '</div>' +
                        '<button type="button" data-mov-editar="' + esc(m.id) + '" aria-label="Editar movimiento" style="width:34px;height:34px;border-radius:10px;border:1.5px solid rgba(71,85,105,0.9);background:transparent;color:#cbd5e1;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;padding:0;">' +
                        '<span class="material-symbols-rounded" style="font-size:18px;display:flex;align-items:center;justify-content:center;width:18px;height:18px;line-height:1;flex-shrink:0;margin:auto;">edit</span></button>' +
                        '<button type="button" data-mov-borrar="' + esc(m.id) + '" aria-label="Borrar movimiento" style="width:34px;height:34px;border-radius:10px;border:1.5px solid rgba(248,113,113,0.55);background:transparent;color:#fca5a5;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;padding:0;">' +
                        '<span class="material-symbols-rounded" style="font-size:18px;display:flex;align-items:center;justify-content:center;width:18px;height:18px;line-height:1;flex-shrink:0;margin:auto;">delete</span></button></div>';
                }).join('') + '</div>';
        }).join('');
    }
    function abrirDetalleHucha(id) {
        var d = datos();
        var h = d.huchas.find(function (x) { return String(x.id) === String(id); });
        if (!h) return;
        detalleId = h.id;
        if (!financiacion || financiacion.huchaId !== h.id) {
            var calc0 = calcularHucha(h, d.huchaMovimientos);
            financiacion = {
                huchaId: h.id, precio: calc0.objetivo,
                entrada: Math.min(calc0.objetivo, Math.max(0, calc0.ahorrado)),
                tin: 0, plazo: 24, inicio: fechaISO(hoyLocal())
            };
        }
        pintarDetalleHucha();
    }
    function pintarDetalleHucha() {
        var d = datos();
        var h = d.huchas.find(function (x) { return String(x.id) === String(detalleId); });
        if (!h) return cerrarModal();
        var calc = calcularHucha(h, d.huchaMovimientos);
        var segmentado = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:18px;">' +
            [['ahorrar', 'Ahorrar', 'savings'], ['financiar', 'Financiar', 'credit_card']].map(function (p) {
                var activo = detallePestana === p[0];
                return '<button type="button" data-hucha-pestana="' + p[0] + '" style="height:44px;border-radius:12px;border:1.5px solid ' +
                    (activo ? 'rgba(244,114,182,0.9)' : 'rgba(71,85,105,0.95)') + ';background:' +
                    (activo ? 'rgba(236,72,153,0.14)' : 'transparent') +
                    ';color:' + (activo ? '#fbcfe8' : '#e2e8f0') + ';font-size:13px;font-weight:900;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:7px;">' +
                    '<span class="material-symbols-rounded" style="font-size:19px;display:flex;align-items:center;justify-content:center;width:19px;height:19px;line-height:1;flex-shrink:0;margin:0;">' + p[2] + '</span>' + p[1] + '</button>';
            }).join('') + '</div>';
        var cabecera = '<div style="display:flex;align-items:flex-start;gap:13px;margin-bottom:18px;">' + iconoHucha(h, 25) +
            '<div style="width:100%;flex:1;min-width:0;"><div style="font-size:22px;font-weight:900;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(h.nombre) + '</div>' +
            '<div style="font-size:13px;color:#94a3b8;margin-top:3px;">' + esc(h.nota || (h.tipo === 'viaje' ? 'Viaje' : h.tipo === 'compra' ? 'Compra' : 'Objetivo')) + '</div>' +
            (h.fechaObjetivo ? '<div style="font-size:16px;font-weight:900;color:#f472b6;margin-top:2px;">' + fmtFecha(h.fechaObjetivo) + '</div>' : '') + '</div>' + chipPlan(calc) +
            '<button type="button" id="hucha-modal-cerrar" aria-label="Cerrar" style="width:38px;height:38px;border-radius:12px;border:1.5px solid rgba(71,85,105,0.9);background:transparent;color:#e2e8f0;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;">' +
            '<span class="material-symbols-rounded" style="font-size:21px;display:flex;align-items:center;justify-content:center;width:21px;height:21px;line-height:1;flex-shrink:0;margin:auto;">close</span></button></div>';
        var contenido = detallePestana === 'financiar'
            ? htmlFinanciacion(h, calc) : htmlDetalleAhorrar(h, calc);
        abrirModal(cabecera + segmentado + contenido, 680);
        conectarCerrar();
        document.querySelectorAll('[data-hucha-pestana]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                detallePestana = btn.getAttribute('data-hucha-pestana');
                pintarDetalleHucha();
            });
        });
        if (detallePestana === 'financiar') conectarFinanciacion(h, calc);
        else conectarDetalleAhorrar(h, calc);
    }
    function htmlDetalleAhorrar(h, calc) {
        var stats = [
            ['Apartado', fmt(calc.ahorrado)], ['Objetivo', fmt(calc.objetivo)],
            ['Falta', calc.sobra > 0 ? 'Sobran ' + fmt(calc.sobra) : fmt(calc.falta)],
            ['Plan', fmt(calc.plan) + '/mes'], ['Ritmo real', fmt(calc.ritmoReal) + '/mes'],
            ['Fecha estimada', calc.fechaEstimada ? fmtFecha(calc.fechaEstimada) : 'Sin plan mensual'],
            ['Necesario', calc.necesarioMes == null ? 'Sin fecha' : fmt(calc.necesarioMes) + '/mes']
        ];
        return '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">' +
            '<div style="font-size:28px;font-weight:900;color:#f8fafc;">' + fmt(calc.ahorrado) + '</div>' +
            tagPorcentaje(calc) + '</div>' +
            '<div style="height:12px;border-radius:999px;background:rgba(51,65,85,0.8);overflow:hidden;margin-top:10px;">' +
            '<div style="height:100%;width:' + calc.progresoBarra + '%;border-radius:999px;background:' +
            colorProgreso(calc.progresoBarra) + ';"></div></div>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:9px;margin-top:16px;">' +
            stats.map(function (s) {
                return '<div style="background:rgba(15,23,42,0.62);border:1px solid rgba(51,65,85,0.75);border-radius:14px;padding:11px 12px;min-width:0;">' +
                    '<div style="font-size:11px;font-weight:800;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;">' + s[0] + '</div>' +
                    '<div style="font-size:15px;font-weight:900;color:#f8fafc;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(s[1]) + '</div></div>';
            }).join('') + '</div>' +
            (lineaAhorroProgramado(h, calc)
                ? '<div style="margin-top:16px;">' + lineaAhorroProgramado(h, calc) + '</div>' : '') +
            '<div style="margin-top:20px;">' +
            htmlFuentes(h, calc, false) + '</div>' +
            marcadorTemporal(h, calc) +
            '<div style="display:flex;gap:10px;margin-top:24px;">' +
            botonPrincipal('hucha-detalle-aportar', 'Aportar', 'add') +
            botonSecundario('hucha-detalle-retirar', 'Retirar') + '</div>' +
            '<div style="margin-top:20px;"><div style="font-size:11px;font-weight:800;letter-spacing:0.06em;color:#64748b;">HISTORIAL MES A MES</div>' +
            historialHtml(h, calc) + '</div>' +
            '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin-top:20px;">' +
            '<button type="button" id="hucha-detalle-editar" style="height:42px;border:1.5px solid rgba(71,85,105,0.95);border-radius:12px;background:transparent;color:#e2e8f0;font-size:13px;font-weight:800;cursor:pointer;padding:0;">Editar</button>' +
            (h.estado === 'activa'
                ? '<button type="button" id="hucha-detalle-archivar" style="height:42px;border:1.5px solid rgba(71,85,105,0.95);border-radius:12px;background:transparent;color:#e2e8f0;font-size:13px;font-weight:800;cursor:pointer;padding:0;">Archivar</button>'
                : '<button type="button" id="hucha-detalle-restaurar" style="height:42px;border:1.5px solid rgba(244,114,182,0.8);border-radius:12px;background:transparent;color:#fbcfe8;font-size:13px;font-weight:800;cursor:pointer;padding:0;">Reactivar</button>') +
            '<button type="button" id="hucha-detalle-borrar" style="height:42px;border:1.5px solid rgba(248,113,113,0.6);border-radius:12px;background:transparent;color:#fca5a5;font-size:13px;font-weight:800;cursor:pointer;padding:0;">Borrar</button>' +
            (h.estado === 'activa' && calc.objetivo > 0 && calc.ahorrado >= calc.objetivo
                ? '<button type="button" id="hucha-detalle-gastada" style="grid-column:1/-1;height:42px;border:1.5px solid rgba(71,85,105,0.95);border-radius:12px;background:transparent;color:#e2e8f0;font-size:13px;font-weight:800;cursor:pointer;padding:0;">Marcar gastado</button>'
                : '') + '</div>';
    }
    function conectarDetalleAhorrar(h, calc) {
        document.getElementById('hucha-detalle-aportar').addEventListener('click', function () {
            abrirMovimientoHucha(h.id, 'aportacion');
        });
        document.getElementById('hucha-detalle-retirar').addEventListener('click', function () {
            abrirMovimientoHucha(h.id, 'retirada');
        });
        document.getElementById('hucha-detalle-editar').addEventListener('click', function () {
            abrirFormularioHucha(h.id);
        });
        var archivar = document.getElementById('hucha-detalle-archivar');
        if (archivar) archivar.addEventListener('click', function () { cambiarEstadoHucha(h, 'archivada'); });
        var gastada = document.getElementById('hucha-detalle-gastada');
        if (gastada) gastada.addEventListener('click', function () { cambiarEstadoHucha(h, 'gastada'); });
        var restaurar = document.getElementById('hucha-detalle-restaurar');
        if (restaurar) restaurar.addEventListener('click', function () { cambiarEstadoHucha(h, 'activa'); });
        document.getElementById('hucha-detalle-borrar').addEventListener('click', function () {
            confirmarBorrarHucha(h);
        });
        document.querySelectorAll('[data-mov-editar]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                abrirMovimientoHucha(h.id, null, btn.getAttribute('data-mov-editar'));
            });
        });
        document.querySelectorAll('[data-mov-borrar]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                borrarMovimiento(btn.getAttribute('data-mov-borrar'));
            });
        });
    }
    function cambiarEstadoHucha(h, estado) {
        if (estado === 'gastada') {
            var calc = calcularHucha(h, datos().huchaMovimientos);
            if (!(calc.objetivo > 0 && calc.ahorrado >= calc.objetivo)) {
                toast('savings', '#f59e0b', 'Solo puedes marcar gastado al llegar a la meta');
                return false;
            }
        }
        h.estado = estado;
        h.archivadaEn = estado === 'activa' ? null : Date.now();
        h.updatedAt = Date.now();
        guardar(); renderHuchas(); pintarDetalleHucha();
        toast('inventory_2', '#f472b6', estado === 'activa' ? 'Hucha reactivada' :
            estado === 'gastada' ? 'Marcado como gastado · historial conservado' : 'Hucha archivada');
        return true;
    }
    function confirmarBorrarHucha(h) {
        var calc = calcularHucha(h, datos().huchaMovimientos);
        abrirModal(cabeceraModal('Borrar hucha',
            'Se borrará «' + h.nombre + '» y sus ' + calc.movimientos.length + ' movimiento(s).') +
            '<div style="display:flex;gap:10px;">' + botonSecundario('hucha-borrar-cancelar', 'Cancelar') +
            botonSecundario('hucha-borrar-confirmar', 'Borrar', true) + '</div>', 520);
        conectarCerrar();
        document.getElementById('hucha-borrar-cancelar').addEventListener('click', pintarDetalleHucha);
        document.getElementById('hucha-borrar-confirmar').addEventListener('click', function () {
            var d = datos();
            var copiaHucha = JSON.parse(JSON.stringify(h));
            var copiaMovs = d.huchaMovimientos.filter(function (m) {
                return String(m.huchaId) === String(h.id);
            }).map(function (m) { return JSON.parse(JSON.stringify(m)); });
            d.huchas = d.huchas.filter(function (x) { return String(x.id) !== String(h.id); });
            d.huchaMovimientos = d.huchaMovimientos.filter(function (m) {
                return String(m.huchaId) !== String(h.id);
            });
            guardar(); renderHuchas(); cerrarModal();
            mostrarDeshacer('Hucha borrada', function () {
                var dd = datos();
                dd.huchas.push(copiaHucha);
                copiaMovs.forEach(function (m) { dd.huchaMovimientos.push(m); });
                guardar(); renderHuchas(); abrirDetalleHucha(copiaHucha.id);
            });
        });
    }
    function mostrarDeshacer(texto, accion) {
        var anterior = document.getElementById('hucha-toast-deshacer');
        if (anterior) anterior.remove();
        var el = document.createElement('div');
        el.id = 'hucha-toast-deshacer';
        var fondoToast = (typeof window._toastBottomOffsetPx === 'function') ? window._toastBottomOffsetPx() : 28;
        el.style.cssText = 'position:fixed;left:50%;bottom:' + fondoToast + 'px;transform:translateX(-50%);z-index:14000;background:#111c33;border:1.5px solid rgba(71,85,105,0.95);border-radius:14px;padding:11px 16px;display:flex;align-items:center;gap:16px;box-shadow:0 18px 45px rgba(0,0,0,0.5);width:fit-content;max-width:calc(100vw - 32px);box-sizing:border-box;white-space:nowrap;touch-action:none;user-select:none;';
        el.innerHTML = '<span style="font-size:13px;font-weight:800;color:#f1f5f9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;">' + esc(texto) + '</span>' +
            '<button type="button" style="border:none;background:transparent;color:#f472b6;font-size:13px;font-weight:900;cursor:pointer;padding:4px;white-space:nowrap;flex:none;">Deshacer</button>';
        document.body.appendChild(el);
        var temporizador = setTimeout(function () { cerrarToast(0); }, 6000);
        function cerrarToast(dir, instantaneo) {
            if (el._closed) return; el._closed = true;
            clearTimeout(temporizador);
            if (instantaneo) { el.remove(); return; }
            el.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
            el.style.opacity = '0';
            el.style.transform = dir !== 0
                ? 'translateX(' + (-50 + dir * 100) + '%) translateY(0)'
                : 'translateX(-50%) translateY(60px)';
            setTimeout(function () { el.remove(); }, 300);
        }
        if (typeof window._hacerToastArrastrable === 'function') {
            window._hacerToastArrastrable(el, cerrarToast);
        }
        el.querySelector('button').addEventListener('click', function () {
            cerrarToast(0, true); accion();
        });
    }

    // ---------------- movimientos ----------------
    function abrirMovimientoHucha(huchaId, tipo, movimientoId) {
        var d = datos();
        var h = d.huchas.find(function (x) { return String(x.id) === String(huchaId); });
        if (!h) return;
        if (!movimientoId && tipo === 'aportacion' && h.estado !== 'activa') {
            toast('inventory_2', '#fb923c', 'Reactiva la hucha antes de aportar');
            abrirDetalleHucha(h.id);
            return;
        }
        var existente = movimientoId ? d.huchaMovimientos.find(function (m) {
            return String(m.id) === String(movimientoId);
        }) : null;
        formMovimiento = existente ? {
            id: existente.id, huchaId: h.id, tipo: existente.tipo,
            importe: Math.abs(numero(existente.importe)), fecha: existente.fecha || fechaISO(hoyLocal()),
            nota: existente.nota || '',
            fuente: {
                activoId: existente.activoId, activoTipo: existente.activoTipo,
                activoNombre: existente.activoNombre
            }
        } : {
            id: null, huchaId: h.id, tipo: tipo || 'aportacion', importe: 0,
            fecha: fechaISO(hoyLocal()), nota: '', fuente: null
        };
        pintarMovimientoHucha(h);
    }
    function fuentesPositivas(h) {
        var calc = calcularHucha(h, datos().huchaMovimientos);
        return desgloseFuentes(calc.movimientos, calc.ahorrado)
            .filter(function (f) { return f.importe > 0.005; });
    }
    function pintarMovimientoHucha(h) {
        var f = formMovimiento;
        var titulo = f.id ? 'Editar movimiento' :
            f.tipo === 'retirada' ? 'Retirar de la hucha' : 'Aportar a la hucha';
        var pregunta = f.tipo === 'retirada'
            ? '¿De qué activo se libera?' : '¿De qué activo sale?';
        var html = cabeceraModal(titulo, '«' + h.nombre + '»') +
            '<div>' + etiqueta('Importe') +
            '<div class="hucha-importe-box" style="display:flex;justify-content:center;align-items:center;gap:6px;"><input id="hucha-mov-importe" class="importe-grande" type="text" inputmode="decimal" value="' +
            (f.importe ? esc(String(f.importe).replace('.', ',')) : '') +
            '" placeholder="0,00" style="flex:none;min-width:0;text-align:right;"><span class="importe-grande-euro" style="flex-shrink:0;">€</span></div></div>' +
            '<div style="margin-top:15px;">' + htmlSelectorActivo(f.fuente, pregunta) + '</div>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px;margin-top:15px;">' +
            '<div style="min-width:0;">' + etiqueta('Fecha') + botonFecha('hucha-mov-fecha-btn', f.fecha) + '</div>' +
            '<div style="min-width:0;">' + etiqueta('Nota (opcional)') +
            '<input id="hucha-mov-nota" type="text" value="' + esc(f.nota) + '" placeholder="Ej. Aportación de diciembre" style="' + estiloInput() + '"></div></div>' +
            '<div id="hucha-mov-aviso" style="display:none;margin-top:15px;background:rgba(249,115,22,0.10);border:1px solid rgba(249,115,22,0.35);border-radius:14px;padding:12px 14px;font-size:13px;font-weight:800;color:#fed7aa;line-height:1.45;"></div>' +
            '<div id="hucha-mov-error" style="display:none;margin-top:12px;color:#fca5a5;font-size:13px;font-weight:800;line-height:1.45;"></div>' +
            '<div style="display:flex;gap:10px;margin-top:18px;">' + botonSecundario('hucha-mov-cancelar', 'Cancelar', false, 'flex:0 0 34%;') +
            botonPrincipal('hucha-mov-guardar', f.id ? 'Guardar movimiento' : f.tipo === 'retirada' ? 'Retirar' : 'Aportar',
                f.tipo === 'retirada' ? 'undo' : 'add', 'flex:1;') + '</div>';
        abrirModal(html, 600);
        conectarCerrar();
        conectarMovimientoHucha(h);
        actualizarAvisoMovimiento(h);
    }
    function leerMovimiento() {
        formMovimiento.importe = parseImporte(document.getElementById('hucha-mov-importe').value);
        formMovimiento.nota = document.getElementById('hucha-mov-nota').value.trim();
    }
    function avisoMovimiento(h) {
        var f = formMovimiento;
        if (!f.fuente || f.tipo === 'retirada') return '';
        var activo = resolverActivo(f.fuente);
        if (!activo) return '';
        var asignado = asignadoPorActivo(activos());
        var clave = 'idx:' + activo.indice;
        var totalAsignado = asignado[clave] ? asignado[clave].importe : 0;
        var delta = numero(f.importe);
        if (f.id) {
            var previo = datos().huchaMovimientos.find(function (m) {
                return String(m.id) === String(f.id);
            });
            if (previo) {
                var activoPrevio = resolverActivo({
                    activoId: previo.activoId, activoTipo: previo.activoTipo,
                    activoNombre: previo.activoNombre
                });
                if (activoPrevio && activoPrevio.indice === activo.indice) {
                    delta = redondear(delta - importeMovimiento(previo));
                }
            }
        }
        var nuevoTotal = redondear(totalAsignado + delta);
        if (nuevoTotal <= activo.valor + 0.005) return '';
        return 'Aviso: apartarías ' + fmt(nuevoTotal) + ' de ' + activo.nombre +
            ', más que su saldo de ' + fmt(activo.valor) + '.';
    }
    function actualizarAvisoMovimiento(h) {
        var el = document.getElementById('hucha-mov-aviso');
        if (!el) return;
        var texto = avisoMovimiento(h);
        el.textContent = texto;
        el.style.display = texto ? 'block' : 'none';
    }
    function conectarMovimientoHucha(h) {
        var f = formMovimiento;
        var importeInput = document.getElementById('hucha-mov-importe');
        ajustarAnchoImporte(importeInput);
        importeInput.addEventListener('input', function () {
            ajustarAnchoImporte(importeInput);
            leerMovimiento(); actualizarAvisoMovimiento(h);
        });
        document.getElementById('hucha-activo-btn').addEventListener('click', function () {
            leerMovimiento();
            var filtro = null;
            if (f.tipo === 'retirada' && !f.id) {
                filtro = fuentesPositivas(h).map(function (fuente) {
                    var activo = resolverActivo(fuente);
                    return activo ? activo.indice : -1;
                }).filter(function (i) { return i >= 0; });
            }
            elegirActivo(f.fuente, filtro, function (fuente) {
                f.fuente = fuente; pintarMovimientoHucha(h);
            }, f.tipo === 'retirada' ? '¿De qué activo se libera?' : '¿De qué activo sale?');
        });
        document.getElementById('hucha-mov-fecha-btn').addEventListener('click', function (e) {
            leerMovimiento();
            abrirCalendarioHucha(e.currentTarget, f.fecha, function (iso) {
                f.fecha = iso; pintarMovimientoHucha(h);
            });
        });
        document.getElementById('hucha-mov-cancelar').addEventListener('click', function () {
            abrirDetalleHucha(h.id);
        });
        document.getElementById('hucha-mov-guardar').addEventListener('click', function () {
            guardarMovimientoHucha(h);
        });
    }
    function errorMovimiento(texto) {
        var el = document.getElementById('hucha-mov-error');
        if (el) { el.textContent = texto; el.style.display = 'block'; }
    }
    function validarMovimientosResultantes(huchaId, movimientos) {
        var h = datos().huchas.find(function (x) { return String(x.id) === String(huchaId); });
        var calc = calcularHucha(h, movimientos);
        if (calc.ahorrado < -0.005) return 'La hucha quedaría en negativo.';
        var negativa = desgloseFuentes(calc.movimientos, calc.ahorrado)
            .find(function (f) { return f.importe < -0.005; });
        if (negativa) {
            return 'La fuente ' + negativa.nombre + ' quedaría en negativo (' +
                fmt(negativa.importe) + '). Elige otro activo o reduce el importe.';
        }
        return '';
    }
    function guardarMovimientoHucha(h) {
        leerMovimiento();
        var f = formMovimiento, d = datos(), ahora = Date.now();
        if (!(numero(f.importe) > 0)) return errorMovimiento('El importe tiene que ser mayor que cero.');
        if (!f.fuente) return errorMovimiento('Elige de qué activo sale o se libera este dinero.');
        var candidato = {
            id: f.id || nuevoId('huchamov'), huchaId: h.id, tipo: f.tipo,
            importe: redondear(f.importe), fecha: f.fecha, nota: f.nota,
            activoId: f.fuente.activoId, activoTipo: f.fuente.activoTipo,
            activoNombre: f.fuente.activoNombre,
            createdAt: ahora, updatedAt: ahora
        };
        if (f.id) {
            var previo = d.huchaMovimientos.find(function (m) { return String(m.id) === String(f.id); });
            if (previo && previo.automatico) {
                candidato.automatico = true;
                candidato.periodoAutomatico = previo.periodoAutomatico;
            }
        }
        var resultantes = d.huchaMovimientos.filter(function (m) {
            return String(m.id) !== String(candidato.id);
        }).concat([candidato]);
        var error = validarMovimientosResultantes(h.id, resultantes);
        if (error) return errorMovimiento(error);
        if (f.id) {
            var existente = d.huchaMovimientos.find(function (m) {
                return String(m.id) === String(f.id);
            });
            candidato.createdAt = existente.createdAt || ahora;
            Object.assign(existente, candidato);
        } else {
            d.huchaMovimientos.push(candidato);
        }
        h.updatedAt = ahora;
        guardar(); renderHuchas(); abrirDetalleHucha(h.id);
        toast(f.tipo === 'retirada' ? 'undo' : 'savings', '#f472b6',
            f.tipo === 'retirada' ? 'Retirada registrada' :
                'Aportación registrada');
    }
    function borrarMovimiento(id) {
        var d = datos();
        var mov = d.huchaMovimientos.find(function (m) { return String(m.id) === String(id); });
        if (!mov) return;
        var resultantes = d.huchaMovimientos.filter(function (m) {
            return String(m.id) !== String(id);
        });
        var error = validarMovimientosResultantes(mov.huchaId, resultantes);
        if (error) {
            toast('warning', '#fb923c', error + ' Edita antes la retirada que lo compensa.');
            return;
        }
        var copia = JSON.parse(JSON.stringify(mov));
        if (mov.automatico && mov.periodoAutomatico) {
            var huchaMov = d.huchas.find(function (x) { return String(x.id) === String(mov.huchaId); });
            if (huchaMov && huchaMov.ahorroProg) {
                huchaMov.ahorroProg.periodos = huchaMov.ahorroProg.periodos || {};
                huchaMov.ahorroProg.periodos[mov.periodoAutomatico] = 'borrado';
                huchaMov.updatedAt = Date.now();
            }
        }
        d.huchaMovimientos = resultantes;
        guardar(); renderHuchas(); pintarDetalleHucha();
        mostrarDeshacer('Movimiento borrado', function () {
            datos().huchaMovimientos.push(copia);
            guardar(); renderHuchas(); pintarDetalleHucha();
        });
    }

    // ---------------- financiación ----------------
    function htmlFinanciacion(h, calc) {
        var f = financiacion;
        var sim = simularFinanciacion(f.precio, f.entrada, f.tin, f.plazo, f.inicio);
        var mesesAhorro = calc.falta <= 0 ? 0 :
            (calc.plan > 0 ? Math.ceil(calc.falta / calc.plan) : null);
        var comparacion = mesesAhorro == null
            ? 'Ahorrando: sin plan mensual no hay fecha estimada.'
            : 'Ahorrando con tu plan: ' + mesesAhorro + ' mes(es), sin intereses. ' +
              'Financiando: pagas ' + fmt(sim.intereses) + ' de intereses.';
        return '<div style="background:rgba(251,191,36,0.08);border:1px solid rgba(251,191,36,0.30);border-radius:14px;padding:12px 14px;color:#fde68a;font-size:13px;line-height:1.45;margin-bottom:16px;">' +
            '<strong>Solo simulador</strong> · sin comisiones ni TAE</div>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px;">' +
            '<div style="min-width:0;">' + etiqueta('Precio') + '<div class="hucha-importe-box" style="display:flex;justify-content:center;align-items:center;gap:6px;">' +
            '<input id="hucha-fin-precio" class="importe-grande" type="text" inputmode="decimal" value="' + esc(String(f.precio).replace('.', ',')) + '" style="flex:none;min-width:0;text-align:right;">' +
            '<span class="importe-grande-euro" style="flex-shrink:0;">€</span></div></div>' +
            '<div style="min-width:0;">' + etiqueta('Entrada / ya apartado') + '<div class="hucha-importe-box" style="display:flex;justify-content:center;align-items:center;gap:6px;">' +
            '<input id="hucha-fin-entrada" class="importe-grande" type="text" inputmode="decimal" value="' + esc(String(f.entrada).replace('.', ',')) + '" style="flex:none;min-width:0;text-align:right;">' +
            '<span class="importe-grande-euro" style="flex-shrink:0;">€</span></div></div></div>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px;margin-top:14px;">' +
            '<div style="min-width:0;">' + etiqueta('TIN anual (%)') +
            '<input id="hucha-fin-tin" type="text" inputmode="decimal" value="' + esc(String(f.tin).replace('.', ',')) + '" style="' + estiloInput() + 'text-align:center;"></div>' +
            '<div style="min-width:0;">' + etiqueta('Plazo (meses)') +
            '<div style="display:flex;align-items:center;height:46px;border:1.5px solid rgba(71,85,105,0.95);border-radius:12px;background:rgba(15,23,42,0.78);overflow:hidden;">' +
            '<button type="button" id="hucha-fin-menos" aria-label="Un mes menos" style="width:44px;height:100%;border:none;background:transparent;color:#e2e8f0;cursor:pointer;display:flex;align-items:center;justify-content:center;">' +
            '<span class="material-symbols-rounded" style="font-size:20px;display:flex;align-items:center;justify-content:center;width:20px;height:20px;line-height:1;flex-shrink:0;margin:auto;">remove</span></button>' +
            '<div id="hucha-fin-plazo" style="flex:1;text-align:center;font-size:15px;font-weight:900;color:#f8fafc;">' + f.plazo + '</div>' +
            '<button type="button" id="hucha-fin-mas" aria-label="Un mes más" style="width:44px;height:100%;border:none;background:transparent;color:#e2e8f0;cursor:pointer;display:flex;align-items:center;justify-content:center;">' +
            '<span class="material-symbols-rounded" style="font-size:20px;display:flex;align-items:center;justify-content:center;width:20px;height:20px;line-height:1;flex-shrink:0;margin:auto;">add</span></button></div></div></div>' +
            '<div style="margin-top:14px;">' + etiqueta('Inicio (opcional)') +
            botonFecha('hucha-fin-inicio-btn', f.inicio) + '</div>' +
            '<div id="hucha-fin-resultado" style="margin-top:17px;">' + htmlResultadoFinanciacion(sim, calc, comparacion) + '</div>';
    }
    function htmlResultadoFinanciacion(sim, calc, comparacion) {
        var stats = [
            ['A financiar', fmt(sim.principal)], ['Cuota mensual', fmt(sim.cuota)],
            ['Total cuotas', fmt(sim.totalCuotas)], ['Intereses', fmt(sim.intereses)],
            ['Coste total', fmt(sim.costeTotal)], ['Fecha fin', fmtFecha(sim.fechaFin)]
        ];
        return '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:9px;">' +
            stats.map(function (s) {
                return '<div style="background:rgba(15,23,42,0.62);border:1px solid rgba(51,65,85,0.75);border-radius:14px;padding:11px 12px;min-width:0;">' +
                    '<div style="font-size:11px;font-weight:800;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;">' + s[0] + '</div>' +
                    '<div style="font-size:15px;font-weight:900;color:#f8fafc;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(s[1]) + '</div></div>';
            }).join('') + '</div>' +
            '<div style="margin-top:13px;background:rgba(236,72,153,0.09);border:1px solid rgba(236,72,153,0.28);border-radius:14px;padding:12px 14px;font-size:13px;font-weight:800;color:#fbcfe8;line-height:1.5;">' +
            esc(comparacion) + '</div>' +
            (calc.plan > 0 && sim.cuota > calc.plan
                ? '<div style="margin-top:10px;background:rgba(249,115,22,0.10);border:1px solid rgba(249,115,22,0.35);border-radius:14px;padding:12px 14px;font-size:13px;font-weight:800;color:#fed7aa;line-height:1.5;">' +
                  'Aviso: la cuota ' + fmt(sim.cuota) + ' supera tu plan mensual de ' + fmt(calc.plan) + '.</div>'
                : '');
    }
    function conectarFinanciacion(h, calc) {
        function actualizar() {
            financiacion.precio = parseImporte(document.getElementById('hucha-fin-precio').value);
            financiacion.entrada = parseImporte(document.getElementById('hucha-fin-entrada').value);
            financiacion.tin = parseImporte(document.getElementById('hucha-fin-tin').value);
            var sim = simularFinanciacion(financiacion.precio, financiacion.entrada,
                financiacion.tin, financiacion.plazo, financiacion.inicio);
            var mesesAhorro = calc.falta <= 0 ? 0 :
                (calc.plan > 0 ? Math.ceil(calc.falta / calc.plan) : null);
            var comparacion = mesesAhorro == null
                ? 'Ahorrando: sin plan mensual no hay fecha estimada.'
                : 'Ahorrando con tu plan: ' + mesesAhorro + ' mes(es), sin intereses. ' +
                  'Financiando: pagas ' + fmt(sim.intereses) + ' de intereses.';
            document.getElementById('hucha-fin-resultado').innerHTML =
                htmlResultadoFinanciacion(sim, calc, comparacion);
            document.getElementById('hucha-fin-plazo').textContent = financiacion.plazo;
        }
        ['hucha-fin-precio', 'hucha-fin-entrada'].forEach(function (id) {
            ajustarAnchoImporte(document.getElementById(id));
        });
        ['hucha-fin-precio', 'hucha-fin-entrada', 'hucha-fin-tin'].forEach(function (id) {
            document.getElementById(id).addEventListener('input', function () {
                ajustarAnchoImporte(document.getElementById(id));
                actualizar();
            });
        });
        document.getElementById('hucha-fin-menos').addEventListener('click', function () {
            financiacion.plazo = Math.max(1, financiacion.plazo - 1); actualizar();
        });
        document.getElementById('hucha-fin-mas').addEventListener('click', function () {
            financiacion.plazo = Math.min(360, financiacion.plazo + 1); actualizar();
        });
        document.getElementById('hucha-fin-inicio-btn').addEventListener('click', function (e) {
            actualizar();
            abrirCalendarioHucha(e.currentTarget, financiacion.inicio, function (iso) {
                financiacion.inicio = iso; pintarDetalleHucha();
            });
        });
    }

    // ---------------- inicio ----------------
    root.abrirNuevaHucha = function () { abrirFormularioHucha(null); };
    root.abrirDetalleHucha = abrirDetalleHucha;
    root.renderHuchas = renderHuchas;
    root._procesarAhorroProgramado = procesarAhorroProgramado;
    root._huchasEstadoLibre = estadoLibre;
    root._huchasAvisarLibre = avisarLibreNegativo;
    root._huchasDecorarCuentas = function () {
        var listaActivos = activos();
        decorarCuentasHuchas(listaActivos, asignadoPorActivo(listaActivos));
    };

    function iniciar() {
        datos();
        var btn = document.getElementById('huchas-nueva-btn');
        if (btn && !btn._huchasConectado) {
            btn._huchasConectado = true;
            btn.addEventListener('click', function () { abrirFormularioHucha(null); });
        }
        if (typeof root.calculate === 'function' && !root.calculate._huchasEnvuelto) {
            var calculateOriginal = root.calculate;
            root.calculate = function () {
                var resultado = calculateOriginal.apply(this, arguments);
                programarRender();
                return resultado;
            };
            root.calculate._huchasEnvuelto = true;
        }
        procesarAhorroProgramado();
        renderHuchas();
        setTimeout(function () { procesarAhorroProgramado(); renderHuchas(); }, 600);
        setTimeout(function () { procesarAhorroProgramado(); renderHuchas(); }, 1800);
        if (!root._huchasAhorroEscuchando) {
            root._huchasAhorroEscuchando = true;
            var eraMovilHuchas = esMovilHuchas();
            window.addEventListener('resize', function () {
                var ahoraMovil = esMovilHuchas();
                if (ahoraMovil !== eraMovilHuchas) {
                    eraMovilHuchas = ahoraMovil;
                    renderHuchas();
                }
            });
            document.addEventListener('visibilitychange', function () {
                if (!document.hidden) { procesarAhorroProgramado(); renderHuchas(); }
            });
            window.addEventListener('focus', function () {
                procesarAhorroProgramado(); renderHuchas();
            });
            setInterval(function () { procesarAhorroProgramado(); }, 60000);
        }
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciar);
    } else {
        iniciar();
    }
})(typeof window !== 'undefined' ? window : globalThis);
