// Fusión segura de TODO el snapshot de seniorplazapp.
//
// Problema que resuelve: dos superficies (web PC, web móvil, APK,
// pestaña cacheada) editan copias del mismo snapshot completo. Antes
// ganaba una copia entera y la otra perdía cambios (así desapareció
// una tarjeta de Cartera dos veces). Ahora la fusión es de tres vías
// con base (el último estado sincronizado conocido):
//
//   fusionar(base, local, remoto)
//
// - Colecciones de entidades: unión por id (o identidad natural en
//   tarjetas DOM sin id: cuentas, ingresos, reformas...). Lo que solo
//   existe en un lado se conserva; lo editado en un lado gana a lo
//   intacto del otro; lo editado en ambos se fusiona campo a campo y,
//   si el mismo campo cambió en ambos, gana el updatedAt más nuevo
//   (y si no hay, el lado preferido; el perdedor queda en el
//   historial de versiones que archiva la sincronización).
// - Borrados: solo gana el borrado explícito o el inferido contra la
//   base (estaba en base, ya no está en un lado y el otro no lo tocó).
//   La simple ausencia en una copia vieja NUNCA borra. Los borrados
//   viajan como tombstones en snapshot.__sp_fusion_v1.borrados y,
//   para Cartera, también en agendaData.carteraBorradas (compat).
//   Una entidad recreada/editada después del tombstone sobrevive.
// - Objetos/mapas (horario, precios, enlaces, hub, historial gym):
//   fusión recursiva clave a clave con la misma lógica tres vías.
// - Arrays de primitivos (orden del hub, imágenes, tags): conjunto
//   tres vías con orden del lado que lo cambió.
// - Escalares cambiados en ambos: updatedAt de la entidad o lado
//   preferido; se registra el conflicto, nunca se inventa un valor.
// - Saldos de cuentas/inversiones: delta tres vías
//   (local + remoto - base) para que las operaciones recuperadas de
//   ambos lados muevan el saldo exactamente una vez. Sin base, se
//   corrige sumando el efecto de las operaciones que la fusión
//   recupera y que el lado preferido no tenía.
// - Sin base (primera sincronización, copia antigua): unión sin
//   borrados inferidos; solo tombstones explícitos borran.
//
// Compatible con copias antiguas sin updatedAt ni tombstones: sus
// entidades se conservan. No conoce secretos ni red: solo datos.
(function (root) {
    'use strict';

    var META_KEY = '__sp_fusion_v1';
    var AUSENTE = { __sp_ausente: true };

    function esObjeto(v) {
        return !!v && typeof v === 'object' && !Array.isArray(v);
    }
    function clon(v) {
        if (v === AUSENTE || v == null || typeof v !== 'object') return v;
        return JSON.parse(JSON.stringify(v));
    }
    function tiempo(v) {
        if (typeof v === 'number' && isFinite(v)) return v;
        var n = Number(v || 0);
        if (n > 0) return n;
        var f = Date.parse(v || '');
        return isNaN(f) ? 0 : f;
    }
    function huellaTexto(s) {
        // FNV-1a: identidad corta para data URLs enormes sin guardar
        // la cadena entera como clave de tombstone.
        var h = 0x811c9dc5;
        for (var i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = (h * 0x01000193) >>> 0;
        }
        return s.length + ':' + h.toString(36);
    }
    function textoEstable(v) {
        if (v === AUSENTE) return '\u0000ausente';
        if (v === undefined) return '\u0000undefined';
        if (v === null || typeof v !== 'object') return JSON.stringify(v);
        if (Array.isArray(v)) {
            return '[' + v.map(textoEstable).join(',') + ']';
        }
        var claves = Object.keys(v).filter(function (k) {
            return v[k] !== undefined;
        }).sort();
        return '{' + claves.map(function (k) {
            return JSON.stringify(k) + ':' + textoEstable(v[k]);
        }).join(',') + '}';
    }
    function iguales(a, b) {
        if (a === b) return true;
        if (a === AUSENTE || b === AUSENTE) return false;
        if ((a === 'true' && b === true) || (a === true && b === 'true') ||
            (a === 'false' && b === false) || (a === false && b === 'false')) {
            return true;
        }
        if (typeof a !== typeof b) {
            // 1 y "1" en saldos/valores DOM son el mismo dato.
            if ((typeof a === 'number' || typeof a === 'string') &&
                (typeof b === 'number' || typeof b === 'string') &&
                a !== '' && b !== '' && Number(a) === Number(b) &&
                isFinite(Number(a))) return true;
            return false;
        }
        if (!a || !b || typeof a !== 'object') return false;
        return textoEstable(a) === textoEstable(b);
    }
    function sinMeta(snapshot) {
        if (!esObjeto(snapshot)) return snapshot;
        var copia = {};
        Object.keys(snapshot).forEach(function (k) {
            if (k !== META_KEY && k !== 'fecha') copia[k] = snapshot[k];
        });
        return copia;
    }
    function difiere(a, b) {
        return !iguales(sinMeta(a || {}), sinMeta(b || {}));
    }

    // ---------- identidad de entidades ----------
    function normNombre(v) {
        return String(v == null ? '' : v).trim().toLowerCase()
            .replace(/\s+/g, ' ');
    }
    function identidadNatural(path, item) {
        var cola = path.split('.').pop();
        if (item.hash) return 'hash:' + item.hash;
        if (cola === 'cuentas' || cola === 'inversiones') {
            return 'nombre:' + normNombre(item.nombre);
        }
        if (cola === 'ingresos' || cola === 'gastos') {
            return 'nombre:' + normNombre(item.nombre) + '|' +
                (item.tipo || '') + '|' + (item.frecuencia || '');
        }
        if (cola === 'reformas' || cola === 'mobiliario') {
            return 'nombre:' + normNombre(item.nombre) + '|' +
                (item.tipoReforma || cola);
        }
        if (cola === 'simulaciones') {
            return 'banco:' + normNombre(item.banco);
        }
        if (item.nombre != null && (item.data != null || item.url != null) &&
            /pdf|docs/i.test(path)) {
            var fuente = String(item.data || item.url || '');
            return 'pdf:' + normNombre(item.nombre) + '|' +
                (fuente ? huellaTexto(fuente) : '');
        }
        if (item.nombre != null && item.tipo != null &&
            /archivados/.test(path)) {
            return 'arch:' + item.tipo + '|' + normNombre(item.nombre || item.banco);
        }
        if (item.name != null && item.textureData != null) {
            return 'room:' + normNombre(item.name);
        }
        if (item.nombre != null && /gym|historial|cards/i.test(path)) {
            return 'gym:' + normNombre(item.nombre);
        }
        if (item.fecha != null && item.peso != null) {
            return 'peso:' + item.fecha;
        }
        if (item.fecha != null && item.saldo != null) {
            return 'saldo:' + item.fecha;
        }
        if (item.nombre != null) return 'nombre:' + normNombre(item.nombre);
        if (item.name != null) return 'name:' + normNombre(item.name);
        if (item.titulo != null) return 'titulo:' + normNombre(item.titulo);
        return 'contenido:' + huellaTexto(textoEstable(item));
    }
    function identidad(path, item) {
        if (!esObjeto(item)) return null;
        if (item.id != null && item.id !== '') return 'id:' + String(item.id);
        return identidadNatural(path, item);
    }
    // Mapa identidad -> entidad, deduplicando dentro de la propia
    // copia (gana la de updatedAt mayor / más completa). Las
    // identidades naturales repetidas (dos cuentas con el mismo
    // nombre) se distinguen por orden de aparición.
    function mapaEntidades(path, lista) {
        var mapa = {}, orden = [], conteo = {};
        (Array.isArray(lista) ? lista : []).forEach(function (item) {
            if (!esObjeto(item)) return;
            var id = identidad(path, item);
            if (conteo[id]) {
                // Duplicado exacto de id: quedarse con el mejor.
                if (id.indexOf('id:') === 0 || id.indexOf('hash:') === 0) {
                    var previo = mapa[id];
                    if (tiempo(item.updatedAt) > tiempo(previo.updatedAt) ||
                        (tiempo(item.updatedAt) === tiempo(previo.updatedAt) &&
                         textoEstable(item).length > textoEstable(previo).length)) {
                        mapa[id] = item;
                    }
                    return;
                }
                conteo[id] += 1;
                id = id + '#' + conteo[id];
            } else {
                conteo[id] = 1;
            }
            mapa[id] = item;
            orden.push(id);
        });
        return { mapa: mapa, orden: orden };
    }

    // ---------- tombstones ----------
    function metaDe(snapshot) {
        var m = snapshot && snapshot[META_KEY];
        return esObjeto(m) ? m : {};
    }
    function borradosDe(snapshot) {
        var b = metaDe(snapshot).borrados;
        return esObjeto(b) ? b : {};
    }
    function fusionarBorrados(local, remoto) {
        var salida = {};
        [borradosDe(local), borradosDe(remoto)].forEach(function (fuente) {
            Object.keys(fuente).forEach(function (path) {
                if (!esObjeto(fuente[path])) return;
                if (!salida[path]) salida[path] = {};
                Object.keys(fuente[path]).forEach(function (id) {
                    var cuando = tiempo(fuente[path][id]);
                    if (!salida[path][id] || cuando > salida[path][id]) {
                        salida[path][id] = cuando;
                    }
                });
            });
        });
        // Compatibilidad Cartera: sus tombstones viven también en
        // agendaData.carteraBorradas.
        [local, remoto].forEach(function (snap) {
            var agenda = snap && snap.agendaData;
            var lista = agenda && Array.isArray(agenda.carteraBorradas)
                ? agenda.carteraBorradas : [];
            lista.forEach(function (t) {
                if (!t || t.id == null) return;
                var path = 'agendaData.cartera';
                if (!salida[path]) salida[path] = {};
                var id = 'id:' + String(t.id);
                var cuando = tiempo(t.borradaEn);
                if (!salida[path][id] || cuando > salida[path][id]) {
                    salida[path][id] = cuando;
                }
            });
        });
        return salida;
    }

    // ---------- fusión recursiva ----------
    function elegirConflicto(local, remoto, ctx, path) {
        ctx.conflictos.push(path);
        return ctx.preferida === 'remota' ? clon(remoto) : clon(local);
    }

    function fusionarValor(base, local, remoto, path, ctx) {
        if (iguales(local, remoto)) return clon(local);
        // Objetos y arrays siempre recursivos: el atajo "base igual a
        // un lado" dejaría que una copia atrasada borrara entidades
        // o claves que nunca tuvo.
        var compuesto = (esObjeto(local) && esObjeto(remoto)) ||
            (Array.isArray(local) && Array.isArray(remoto));
        if (!compuesto && base !== AUSENTE && iguales(base, local)) {
            return clon(remoto);
        }
        if (!compuesto && base !== AUSENTE && iguales(base, remoto)) {
            return clon(local);
        }

        // Módulo null (no cargó en esa superficie) = sin opinión,
        // nunca "borró todo el apartado".
        if (local === null && (esObjeto(remoto) || Array.isArray(remoto))) {
            return clon(remoto);
        }
        if (remoto === null && (esObjeto(local) || Array.isArray(local))) {
            return clon(local);
        }
        var baseObj = esObjeto(base) ? base : null;
        if (esObjeto(local) && esObjeto(remoto)) {
            return fusionarObjeto(baseObj, local, remoto, path, ctx);
        }
        if (Array.isArray(local) && Array.isArray(remoto)) {
            return fusionarArray(
                Array.isArray(base) ? base : null, local, remoto, path, ctx);
        }
        if (local === AUSENTE || remoto === AUSENTE) {
            // Borrado en un lado, editado en el otro (si el otro no lo
            // hubiera tocado, ya habría ganado arriba): conservar la
            // edición, no perder datos.
            return clon(local === AUSENTE ? remoto : local);
        }
        // Escalares (o cambio de tipo) cambiados en ambos lados.
        return elegirConflicto(local, remoto, ctx, path);
    }

    function fusionarObjeto(base, local, remoto, path, ctx) {
        // Precios aprendidos: manda el más reciente.
        if (typeof local.actualizado === 'number' &&
            typeof remoto.actualizado === 'number' &&
            local.actualizado !== remoto.actualizado &&
            'precio' in local && 'precio' in remoto) {
            return clon(local.actualizado > remoto.actualizado ? local : remoto);
        }
        var salida = {};
        var claves = {};
        [base || {}, local, remoto].forEach(function (obj) {
            Object.keys(obj).forEach(function (k) { claves[k] = true; });
        });
        // updatedAt de la entidad decide campos en conflicto.
        var tLocal = tiempo(local.updatedAt), tRemoto = tiempo(remoto.updatedAt);
        var ctxEntidad = ctx;
        if (tLocal !== tRemoto) {
            ctxEntidad = Object.assign({}, ctx, {
                preferida: tLocal > tRemoto ? 'local' : 'remota'
            });
        }
        Object.keys(claves).forEach(function (k) {
            if (path === '' && (k === META_KEY || k === 'fecha')) return;
            var vBase = base && k in base ? base[k] : AUSENTE;
            var vLocal = k in local ? local[k] : AUSENTE;
            var vRemoto = k in remoto ? remoto[k] : AUSENTE;
            var valor;
            var tombClave = ctx.borrados[path] &&
                tiempo(ctx.borrados[path][k]) > 0;
            if (vBase !== AUSENTE && !tombClave &&
                ((vLocal === AUSENTE && ctx.metaLocal &&
                  iguales(vBase, vRemoto)) ||
                 (vRemoto === AUSENTE && ctx.metaRemoto &&
                  iguales(vBase, vLocal)))) {
                // Clave ausente en una copia nueva sin tombstone:
                // copia atrasada, no borrado. Se conserva.
                valor = clon(vBase);
            } else {
                valor = fusionarValor(
                    vBase, vLocal, vRemoto, path ? path + '.' + k : k, ctxEntidad);
            }
            if (valor !== AUSENTE && valor !== undefined) salida[k] = valor;
        });
        var tMax = Math.max(tLocal, tRemoto);
        if (tMax > 0 && (local.updatedAt != null || remoto.updatedAt != null)) {
            salida.updatedAt = tMax;
        }
        return salida;
    }

    function esArrayEntidades(lista) {
        return lista.length > 0 && lista.every(esObjeto);
    }

    function fusionarArray(base, local, remoto, path, ctx) {
        var entidades = esArrayEntidades(local) || esArrayEntidades(remoto) ||
            (base && esArrayEntidades(base));
        if (!entidades) return fusionarPrimitivos(base, local, remoto, path, ctx);
        return fusionarEntidades(base, local, remoto, path, ctx);
    }

    function fusionarPrimitivos(base, local, remoto, path, ctx) {
        // Conjunto tres vías con multiplicidad: lo añadido en un lado
        // entra, lo borrado en un lado (y no tocado en el otro) sale.
        function conteo(lista) {
            var m = {};
            (lista || []).forEach(function (v) {
                var k = typeof v + ':' + String(v && v.length > 200
                    ? huellaTexto(String(v)) : v);
                if (!m[k]) m[k] = { valor: v, n: 0 };
                m[k].n += 1;
            });
            return m;
        }
        var cBase = conteo(base), cLocal = conteo(local), cRemoto = conteo(remoto);
        if (base) {
            // Un lado solo pierde elementos (subconjunto de la base),
            // el otro está intacto, y el que pierde es app nueva sin
            // tombstones de esos elementos: copia atrasada.
            var tomb = (ctx.borrados && ctx.borrados[path]) || {};
            var soloPierde = function (cLado, cOtro, conMeta) {
                if (!conMeta) return false;
                var pierde = false;
                for (var k in cBase) {
                    var nL = cLado[k] ? cLado[k].n : 0;
                    var nO = cOtro[k] ? cOtro[k].n : 0;
                    if (nO !== cBase[k].n) return false;
                    if (nL < cBase[k].n) {
                        if (tiempo(tomb[k]) > 0) return false;
                        pierde = true;
                    }
                    if (nL > cBase[k].n) return false;
                }
                for (var k2 in cLado) if (!cBase[k2]) return false;
                return pierde;
            };
            if (soloPierde(cLocal, cRemoto, ctx.metaLocal) ||
                soloPierde(cRemoto, cLocal, ctx.metaRemoto)) {
                return clon(base);
            }
        }
        var claves = {};
        [cBase, cLocal, cRemoto].forEach(function (c) {
            Object.keys(c).forEach(function (k) { claves[k] = true; });
        });
        var resultado = {}, total = 0;
        Object.keys(claves).forEach(function (k) {
            var nBase = cBase[k] ? cBase[k].n : 0;
            var nLocal = cLocal[k] ? cLocal[k].n : 0;
            var nRemoto = cRemoto[k] ? cRemoto[k].n : 0;
            var n = base
                ? Math.max(0, nLocal + nRemoto - nBase)
                : Math.max(nLocal, nRemoto);
            if (n > 0) {
                resultado[k] = {
                    valor: (cLocal[k] || cRemoto[k] || cBase[k]).valor, n: n
                };
                total += n;
            }
        });
        // Orden: el del lado que lo cambió respecto a la base; si
        // ambos, el preferido. Las novedades del otro lado se añaden
        // en su orden relativo.
        function ordenDe(lista) {
            return (lista || []).map(function (v) {
                return typeof v + ':' + String(v && v.length > 200
                    ? huellaTexto(String(v)) : v);
            }).join('\u0001');
        }
        var ordenLocalCambio = !base || ordenDe(local) !== ordenDe(base);
        var ordenRemotoCambio = !base || ordenDe(remoto) !== ordenDe(base);
        var primero = local, segundo = remoto;
        if (ordenRemotoCambio && !ordenLocalCambio) {
            primero = remoto; segundo = local;
        } else if (ordenLocalCambio && ordenRemotoCambio &&
                   ctx.preferida === 'remota') {
            primero = remoto; segundo = local;
        }
        var salida = [], puestos = {};
        [primero, segundo].forEach(function (lista) {
            (lista || []).forEach(function (v) {
                var k = typeof v + ':' + String(v && v.length > 200
                    ? huellaTexto(String(v)) : v);
                if (!resultado[k]) return;
                puestos[k] = (puestos[k] || 0) + 1;
                if (puestos[k] <= resultado[k].n) salida.push(clon(v));
            });
        });
        return salida;
    }

    function fusionarEntidades(base, local, remoto, path, ctx) {
        var mBase = base ? mapaEntidades(path, base) : { mapa: {}, orden: [] };
        var mLocal = mapaEntidades(path, local);
        var mRemoto = mapaEntidades(path, remoto);
        var tombstones = (ctx.borrados && ctx.borrados[path]) || {};
        var ids = {};
        [mBase, mLocal, mRemoto].forEach(function (m) {
            m.orden.forEach(function (id) { ids[id] = true; });
        });

        var resultado = {};
        Object.keys(ids).forEach(function (id) {
            var enBase = mBase.mapa[id];
            var enLocal = mLocal.mapa[id];
            var enRemoto = mRemoto.mapa[id];
            var tombstone = tiempo(tombstones[id]);

            if (enLocal && enRemoto) {
                if (iguales(enLocal, enRemoto)) {
                    resultado[id] = clon(enLocal);
                } else if (enBase && iguales(enBase, enLocal)) {
                    resultado[id] = clon(enRemoto);
                } else if (enBase && iguales(enBase, enRemoto)) {
                    resultado[id] = clon(enLocal);
                } else if (enBase) {
                    resultado[id] = fusionarObjeto(
                        enBase, enLocal, enRemoto, path + '[' + id + ']', ctx);
                } else {
                    // Sin base y distinta en ambos: gana updatedAt;
                    // empate, la más completa; empate, la preferida.
                    var tL = tiempo(enLocal.updatedAt);
                    var tR = tiempo(enRemoto.updatedAt);
                    if (tL !== tR) {
                        resultado[id] = clon(tL > tR ? enLocal : enRemoto);
                    } else {
                        var rL = textoEstable(enLocal).length;
                        var rR = textoEstable(enRemoto).length;
                        resultado[id] = clon(rL === rR
                            ? (ctx.preferida === 'remota' ? enRemoto : enLocal)
                            : (rL > rR ? enLocal : enRemoto));
                    }
                    ctx.conflictos.push(path + '[' + id + ']');
                }
            } else if (enLocal || enRemoto) {
                var presente = enLocal || enRemoto;
                if (enBase) {
                    // Estaba en base y falta en un lado. Es borrado
                    // real si hay tombstone, o si el lado que falta
                    // es una copia antigua sin meta (sus borrados no
                    // dejaban tombstone). Si el lado que falta es de
                    // la app nueva y no hay tombstone, es una copia
                    // atrasada que nunca tuvo la entidad (pestaña
                    // cacheada que guardó encima): se conserva.
                    // Si el otro lado lo editó, también se conserva.
                    var faltaEnLocal = !enLocal;
                    var ladoConMeta = faltaEnLocal ? ctx.metaLocal : ctx.metaRemoto;
                    if (!iguales(enBase, presente) || tombstone > 0 ||
                        !ladoConMeta) {
                        if (!iguales(enBase, presente) ||
                            (tombstone === 0 && ladoConMeta)) {
                            resultado[id] = clon(presente);
                        }
                    } else {
                        resultado[id] = clon(presente);
                    }
                } else {
                    resultado[id] = clon(presente);
                }
            }
            // Tombstone explícito: borra salvo recreación posterior.
            if (resultado[id] && tombstone > 0 &&
                tiempo(resultado[id].updatedAt) <= tombstone) {
                delete resultado[id];
            } else if (resultado[id] && tombstone > 0 && ctx.borrados[path]) {
                delete ctx.borrados[path][id];
            }
        });

        // Orden: lado que lo cambió; Cartera manda su carteraOrdenEn.
        var ordenPrimero = mLocal.orden, ordenSegundo = mRemoto.orden;
        if (path === 'agendaData.cartera' && ctx.ordenCartera) {
            if (ctx.ordenCartera === 'remota') {
                ordenPrimero = mRemoto.orden; ordenSegundo = mLocal.orden;
            }
        } else if (base) {
            var oBase = mBase.orden.join('\u0001');
            var cambioLocal = mLocal.orden.join('\u0001') !== oBase;
            var cambioRemoto = mRemoto.orden.join('\u0001') !== oBase;
            if ((cambioRemoto && !cambioLocal) ||
                (cambioLocal && cambioRemoto && ctx.preferida === 'remota')) {
                ordenPrimero = mRemoto.orden; ordenSegundo = mLocal.orden;
            }
        } else if (ctx.preferida === 'remota') {
            ordenPrimero = mRemoto.orden; ordenSegundo = mLocal.orden;
        }
        var salida = [], puestos = {};
        ordenPrimero.concat(ordenSegundo).forEach(function (id) {
            if (!resultado[id] || puestos[id]) return;
            puestos[id] = true;
            salida.push(resultado[id]);
        });
        Object.keys(resultado).forEach(function (id) {
            if (!puestos[id]) salida.push(resultado[id]);
        });
        return salida;
    }

    // ---------- saldos derivados de operaciones ----------
    function numero(v) {
        if (typeof v === 'number') return isFinite(v) ? v : 0;
        // Saldos guardados como texto es-ES («10.258,74»): quitar el
        // separador de miles antes de pasar la coma decimal a punto,
        // si no Number da NaN y el saldo se convertía a cero al fusionar.
        var s = String(v == null ? 0 : v).trim().replace(/\s/g, '').replace(/€/g, '');
        if (s.indexOf(',') !== -1) s = s.replace(/\./g, '').replace(',', '.');
        else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
        var n = Number(s);
        return isFinite(n) ? n : 0;
    }
    // Efecto de una operación sobre las cuentas combinadas
    // (cuentas + inversiones, mismo índice que usa la app).
    function efectosOperacion(op, nombres) {
        var efectos = [];
        if (!esObjeto(op)) return efectos;
        var importe = Math.abs(numero(op.amount));
        function indice(idx, nombre) {
            if (nombre) {
                var porNombre = nombres.indexOf(nombre);
                if (porNombre !== -1) return porNombre;
            }
            var n = Number(idx);
            return (idx != null && isFinite(n) && n >= 0 && n < nombres.length)
                ? n : -1;
        }
        if (op.type === 'TRANSFER') {
            var origen = indice(op.accountId, op.fromAccountName);
            var destino = indice(
                op.destAccountId != null ? op.destAccountId : op.toAccountId,
                op.toAccountName);
            if (origen !== -1) efectos.push({ indice: origen, delta: -importe });
            if (destino !== -1) efectos.push({ indice: destino, delta: importe });
        } else if (op.type === 'ADJUST') {
            var diff = Number(op.adjustDiff);
            var delta = (isFinite(diff) && diff !== 0)
                ? diff : importe; // antiguos sin adjustDiff: subían
            var idxA = indice(op.accountId, op.accountName);
            if (idxA !== -1) efectos.push({ indice: idxA, delta: delta });
        } else if (op.type === 'INCOME' || op.type === 'EXPENSE') {
            var idx = indice(op.accountId, op.accountName);
            if (idx !== -1) {
                efectos.push({
                    indice: idx,
                    delta: op.type === 'INCOME' ? importe : -importe
                });
            }
        }
        return efectos;
    }
    function cuentasCombinadas(snapshot) {
        var cuentas = snapshot && Array.isArray(snapshot.cuentas)
            ? snapshot.cuentas : [];
        var inversiones = snapshot && Array.isArray(snapshot.inversiones)
            ? snapshot.inversiones : [];
        return cuentas.concat(inversiones);
    }
    function operacionesDe(snapshot) {
        var fin = snapshot && snapshot.finanzasData;
        return fin && Array.isArray(fin.operaciones) ? fin.operaciones : [];
    }
    function redondear(n) {
        return Math.round(n * 100) / 100;
    }
    // Con base: delta tres vías por cuenta (cada lado ya aplicó sus
    // operaciones a su saldo; la suma de deltas las aplica una vez).
    // Sin base: al saldo del lado preferido se le suma el efecto de
    // las operaciones recuperadas que ese lado no tenía, y se le
    // resta el de las que la fusión eliminó por tombstone.
    function deltaOperacionesEntre(desde, hasta, nombres) {
        var opsDesde = {}, opsHasta = {}, deltas = {};
        operacionesDe(desde).forEach(function (op) {
            if (op && op.id != null) opsDesde[String(op.id)] = op;
        });
        operacionesDe(hasta).forEach(function (op) {
            if (op && op.id != null) opsHasta[String(op.id)] = op;
        });
        Object.keys(opsHasta).forEach(function (id) {
            if (opsDesde[id]) return;
            efectosOperacion(opsHasta[id], nombres).forEach(function (e) {
                deltas[e.indice] = (deltas[e.indice] || 0) + e.delta;
            });
        });
        Object.keys(opsDesde).forEach(function (id) {
            if (opsHasta[id]) return;
            efectosOperacion(opsDesde[id], nombres).forEach(function (e) {
                deltas[e.indice] = (deltas[e.indice] || 0) - e.delta;
            });
        });
        return deltas;
    }
    function corregirSaldos(base, local, remoto, fusionado, preferida, conflictos) {
        var combinadas = cuentasCombinadas(fusionado);
        if (!combinadas.length) return fusionado;
        var nombres = combinadas.map(function (c) { return c && c.nombre; });
        function mapaSaldos(snapshot) {
            var mapa = {};
            cuentasCombinadas(snapshot).forEach(function (c) {
                if (c) mapa['nombre:' + normNombre(c.nombre)] = numero(c.valor);
            });
            return mapa;
        }
        if (base) {
            var sBase = mapaSaldos(base), sLocal = mapaSaldos(local);
            var sRemoto = mapaSaldos(remoto);
            combinadas.forEach(function (cuenta) {
                if (!cuenta) return;
                var clave = 'nombre:' + normNombre(cuenta.nombre);
                if (!(clave in sBase) || !(clave in sLocal) ||
                    !(clave in sRemoto)) return;
                if (sLocal[clave] !== sBase[clave] &&
                    sRemoto[clave] !== sBase[clave] &&
                    sLocal[clave] !== sRemoto[clave]) {
                    cuenta.valor = redondear(
                        sLocal[clave] + sRemoto[clave] - sBase[clave]);
                }
            });
            // Guarda saldo cero: un cero sin operación que lo explique
            // no borra un saldo no nulo conocido (parser/copia vieja).
            var dLocal = deltaOperacionesEntre(base, local, nombres);
            var dRemoto = deltaOperacionesEntre(base, remoto, nombres);
            var dFusion = deltaOperacionesEntre(base, fusionado, nombres);
            combinadas.forEach(function (cuenta, indice) {
                if (!cuenta || numero(cuenta.valor) !== 0) return;
                var clave = 'nombre:' + normNombre(cuenta.nombre);
                if (!(clave in sBase) || !(clave in sLocal) ||
                    !(clave in sRemoto)) return;
                var candidato = sLocal[clave] !== 0 ? sLocal[clave]
                    : (sRemoto[clave] !== 0 ? sRemoto[clave] : sBase[clave]);
                if (!candidato) return;
                function explica(delta) {
                    return Math.abs((delta[indice] || 0) + sBase[clave]) < 0.005;
                }
                if (explica(dLocal) || explica(dRemoto) || explica(dFusion)) return;
                cuenta.valor = candidato;
                if (Array.isArray(conflictos)) {
                    conflictos.push('saldo-cero-sin-operacion:' + cuenta.nombre);
                }
            });
            return fusionado;
        }
        var preferido = preferida === 'remota' ? remoto : local;
        // Partir del saldo del lado preferido: el de la entidad
        // fusionada sin base es arbitrario.
        var saldosPreferido = mapaSaldos(preferido);
        combinadas.forEach(function (cuenta) {
            if (!cuenta) return;
            var clave = 'nombre:' + normNombre(cuenta.nombre);
            if (clave in saldosPreferido) cuenta.valor = saldosPreferido[clave];
        });
        var opsPreferido = {};
        operacionesDe(preferido).forEach(function (op) {
            if (op && op.id != null) opsPreferido[String(op.id)] = op;
        });
        var opsFusionadas = {};
        operacionesDe(fusionado).forEach(function (op) {
            if (op && op.id != null) opsFusionadas[String(op.id)] = op;
        });
        var deltas = {};
        Object.keys(opsFusionadas).forEach(function (id) {
            if (opsPreferido[id]) return;
            efectosOperacion(opsFusionadas[id], nombres).forEach(function (e) {
                deltas[e.indice] = (deltas[e.indice] || 0) + e.delta;
            });
        });
        Object.keys(opsPreferido).forEach(function (id) {
            if (opsFusionadas[id]) return;
            efectosOperacion(opsPreferido[id], nombres).forEach(function (e) {
                deltas[e.indice] = (deltas[e.indice] || 0) - e.delta;
            });
        });
        Object.keys(deltas).forEach(function (idx) {
            var cuenta = combinadas[Number(idx)];
            if (cuenta && deltas[idx]) {
                cuenta.valor = redondear(numero(cuenta.valor) + deltas[idx]);
            }
        });
        var otro = preferida === 'remota' ? local : remoto;
        var saldosOtro = mapaSaldos(otro);
        combinadas.forEach(function (cuenta, indice) {
            if (!cuenta || numero(cuenta.valor) !== 0) return;
            var clave = 'nombre:' + normNombre(cuenta.nombre);
            if (saldosPreferido[clave] !== 0 || !saldosOtro[clave]) return;
            if (Math.abs((deltas[indice] || 0) + saldosOtro[clave]) < 0.005) return;
            cuenta.valor = saldosOtro[clave];
            if (Array.isArray(conflictos)) {
                conflictos.push('saldo-cero-sin-operacion:' + cuenta.nombre);
            }
        });
        return fusionado;
    }

    // ---------- API principal ----------
    function fusionarSnapshots(base, local, remoto, opciones) {
        opciones = opciones || {};
        var preferida = opciones.preferida === 'remota' ? 'remota' : 'local';
        var ahora = opciones.ahora || Date.now();
        local = esObjeto(local) ? local : {};
        remoto = esObjeto(remoto) ? remoto : {};
        base = esObjeto(base) ? base : null;

        var borrados = fusionarBorrados(local, remoto);
        var ordenLocal = tiempo(local.agendaData &&
            local.agendaData.carteraOrdenEn);
        var ordenRemoto = tiempo(remoto.agendaData &&
            remoto.agendaData.carteraOrdenEn);
        var ctx = {
            preferida: preferida,
            metaLocal: esObjeto(local[META_KEY]),
            metaRemoto: esObjeto(remoto[META_KEY]),
            conflictos: [],
            borrados: borrados,
            ordenCartera: ordenLocal === ordenRemoto ? null
                : (ordenLocal > ordenRemoto ? 'local' : 'remota')
        };
        var fusionado = fusionarObjeto(base, local, remoto, '', ctx);
        fusionado = corregirSaldos(base, local, remoto, fusionado, preferida, ctx.conflictos);

        // Cartera: mantener su lista de tombstones en sincronía.
        if (esObjeto(fusionado.agendaData)) {
            var agenda = fusionado.agendaData;
            var tombCartera = borrados['agendaData.cartera'] || {};
            agenda.carteraBorradas = Object.keys(tombCartera)
                .filter(function (id) { return id.indexOf('id:') === 0; })
                .sort()
                .map(function (id) {
                    return {
                        id: id.slice(3),
                        borradaEn: tombCartera[id]
                    };
                });
            agenda.carteraOrdenEn = Math.max(ordenLocal, ordenRemoto) || 0;
        }
        postProcesar(base, local, remoto, fusionado, preferida, borrados, ahora);
        fusionado.fecha = new Date(ahora).toISOString();
        fusionado[META_KEY] = { version: 1, borrados: borrados };
        return {
            snapshot: fusionado,
            conflictos: ctx.conflictos,
            difiereLocal: difiere(fusionado, local),
            difiereRemoto: difiere(fusionado, remoto)
        };
    }

    // Al guardar en local: sellar updatedAt en entidades cambiadas
    // respecto al estado anterior de ESTA superficie e inferir
    // tombstones de lo que desapareció. Así un borrado hecho en
    // cualquier apartado viaja y no resucita, sin tocar cada botón
    // de eliminar de la app.
    function prepararParaGuardar(anterior, actual, ahora) {
        ahora = ahora || Date.now();
        if (!esObjeto(actual)) return actual;
        // Guardado de arranque/carga sin cambios reales: devolver el
        // estado anterior tal cual (fecha incluida). Serializar el DOM
        // recien cargado ponia fecha=ahora y cualquier normalizacion
        // parecia una edicion, sellando updatedAt y disparando una
        // subida naranja al abrir sin tocar nada.
        if (esObjeto(anterior) && !difiere(anterior, actual)) {
            return clon(anterior);
        }
        var salida = clon(actual);
        var borrados = fusionarBorrados(anterior || {}, salida);
        // Entidad presente pese a su tombstone en la propia copia:
        // recreada (o deshecho el borrado) en esta superficie.
        // Sellarla ahora para que sobreviva a la fusión.
        (function recorrer(valor, path) {
            if (Array.isArray(valor)) {
                if (esArrayEntidades(valor)) {
                    valor.forEach(function (item) {
                        var id = identidad(path, item);
                        var tomb = borrados[path] && tiempo(borrados[path][id]);
                        if (tomb && tiempo(item.updatedAt) <= tomb) {
                            item.updatedAt = ahora;
                            delete borrados[path][id];
                        }
                    });
                }
                valor.forEach(function (v) { recorrer(v, path); });
            } else if (esObjeto(valor)) {
                Object.keys(valor).forEach(function (k) {
                    if (path === '' && k === META_KEY) return;
                    recorrer(valor[k], path ? path + '.' + k : k);
                });
            }
        })(salida, '');
        if (esObjeto(anterior)) {
            sellarCambios(anterior, salida, '', ahora, borrados);
        }
        if (esObjeto(salida.agendaData)) {
            var tombCartera = borrados['agendaData.cartera'] || {};
            var lista = Array.isArray(salida.agendaData.carteraBorradas)
                ? salida.agendaData.carteraBorradas.slice() : [];
            var conocidos = {};
            lista.forEach(function (t) {
                if (t && t.id != null) conocidos[String(t.id)] = true;
            });
            Object.keys(tombCartera).forEach(function (id) {
                if (id.indexOf('id:') === 0 && !conocidos[id.slice(3)]) {
                    lista.push({ id: id.slice(3), borradaEn: tombCartera[id] });
                }
            });
            salida.agendaData.carteraBorradas = lista;
        }
        salida[META_KEY] = { version: 1, borrados: borrados };
        return salida;
    }
    function sellarCambios(anterior, actual, path, ahora, borrados) {
        if (Array.isArray(anterior) && Array.isArray(actual)) {
            if (!(esArrayEntidades(anterior) || esArrayEntidades(actual))) {
                // Primitivos borrados: tombstone por valor.
                var presentes = {};
                actual.forEach(function (v) {
                    var k = typeof v + ':' + String(v && v.length > 200
                        ? huellaTexto(String(v)) : v);
                    presentes[k] = (presentes[k] || 0) + 1;
                });
                anterior.forEach(function (v) {
                    var k = typeof v + ':' + String(v && v.length > 200
                        ? huellaTexto(String(v)) : v);
                    if (presentes[k] > 0) { presentes[k] -= 1; return; }
                    if (!borrados[path]) borrados[path] = {};
                    if (!borrados[path][k]) borrados[path][k] = ahora;
                });
                return;
            }
            var mAnt = mapaEntidades(path, anterior);
            var mAct = mapaEntidades(path, actual);
            mAnt.orden.forEach(function (id) {
                if (!mAct.mapa[id]) {
                    if (!borrados[path]) borrados[path] = {};
                    if (!borrados[path][id]) borrados[path][id] = ahora;
                }
            });
            actual.forEach(function (item) {
                if (!esObjeto(item)) return;
                var id = identidad(path, item);
                // localizar su pareja con la misma regla de duplicados
                var pareja = mAnt.mapa[id];
                if (!pareja) {
                    item.updatedAt = Math.max(tiempo(item.updatedAt), ahora);
                    if (borrados[path]) delete borrados[path][id];
                } else if (!igualesSinUpdatedAt(pareja, item)) {
                    item.updatedAt = Math.max(tiempo(item.updatedAt), ahora);
                    sellarCambios(pareja, item, path + '[' + id + ']', ahora, borrados);
                }
            });
            return;
        }
        if (esObjeto(anterior) && esObjeto(actual)) {
            Object.keys(anterior).forEach(function (k) {
                if (path === '' && (k === META_KEY || k === 'fecha')) return;
                if (!(k in actual)) {
                    if (!borrados[path]) borrados[path] = {};
                    if (!borrados[path][k]) borrados[path][k] = ahora;
                }
            });
            Object.keys(actual).forEach(function (k) {
                if (path === '' && (k === META_KEY || k === 'fecha')) return;
                if (k in anterior) {
                    sellarCambios(anterior[k], actual[k],
                        path ? path + '.' + k : k, ahora, borrados);
                }
            });
        }
    }
    function igualesSinUpdatedAt(a, b) {
        if (!esObjeto(a) || !esObjeto(b)) return iguales(a, b);
        var ca = {}, cb = {};
        Object.keys(a).forEach(function (k) {
            if (k !== 'updatedAt') ca[k] = a[k];
        });
        Object.keys(b).forEach(function (k) {
            if (k !== 'updatedAt') cb[k] = b[k];
        });
        return iguales(ca, cb);
    }

    // Reglas que un motor genérico no puede ver: referencias por
    // índice, movimientos entre colecciones y derivados.
    function postProcesar(base, local, remoto, fusionado, preferida, borrados, ahora) {
        var fin = fusionado.finanzasData;
        // Programado ya ejecutado (existe su operación) no resucita:
        // resucitarlo sería doble cargo.
        if (esObjeto(fin) && Array.isArray(fin.programados) &&
            Array.isArray(fin.operaciones)) {
            var ejecutados = {};
            fin.operaciones.forEach(function (op) {
                if (op && op.fromScheduled != null) {
                    ejecutados[String(op.fromScheduled)] = true;
                }
            });
            fin.programados = fin.programados.filter(function (prog) {
                if (prog && ejecutados[String(prog.id)]) {
                    if (!borrados['finanzasData.programados']) {
                        borrados['finanzasData.programados'] = {};
                    }
                    borrados['finanzasData.programados']['id:' + prog.id] = ahora;
                    return false;
                }
                return true;
            });
        }
        // Compra: superId que ya no existe -> general.
        var agenda = fusionado.agendaData;
        if (esObjeto(agenda) && Array.isArray(agenda.compra)) {
            var supers = { general: true };
            (agenda.compraSupermercados || []).forEach(function (sp) {
                if (sp && sp.id != null) supers[String(sp.id)] = true;
            });
            agenda.compra.forEach(function (item) {
                if (item && item.superId != null &&
                    !supers[String(item.superId)]) item.superId = 'general';
            });
        }
        // Archivados vs activas: archivar es mover, no copiar. Si la
        // misma tarjeta quedó en ambas, manda la archivada (el
        // desarchivado real deja tombstone y ya salió de archivados).
        if (esObjeto(fusionado.archivados)) {
            var listas = {
                listaCuentas: 'cuentas', listaInversiones: 'inversiones',
                listaIngresos: 'ingresos', listaGastos: 'gastos',
                listaSimulaciones: 'simulaciones',
                listaReformas: 'reformas', listaMobiliario: 'reformas'
            };
            Object.keys(listas).forEach(function (listaId) {
                var archivadas = fusionado.archivados[listaId];
                var activas = fusionado[listas[listaId]];
                if (!Array.isArray(archivadas) || !Array.isArray(activas)) return;
                var idsArch = {};
                archivadas.forEach(function (item) {
                    idsArch[identidad(listas[listaId], item)] = true;
                });
                fusionado[listas[listaId]] = activas.filter(function (item) {
                    return !idsArch[identidad(listas[listaId], item)];
                });
            });
        }
        // Simulaciones: una sola seleccionada.
        if (Array.isArray(fusionado.simulaciones)) {
            var seleccionadas = fusionado.simulaciones.filter(function (sim) {
                return sim && sim.seleccionada;
            });
            if (seleccionadas.length > 1) {
                var ladoPref = preferida === 'remota' ? remoto : local;
                var bancoPref = null;
                (ladoPref.simulaciones || []).forEach(function (sim) {
                    if (sim && sim.seleccionada) bancoPref = sim.banco;
                });
                var yaUna = false;
                fusionado.simulaciones.forEach(function (sim) {
                    if (!sim || !sim.seleccionada) return;
                    if (!yaUna && (bancoPref == null || sim.banco === bancoPref)) {
                        yaUna = true;
                    } else {
                        sim.seleccionada = false;
                    }
                });
                if (!yaUna && seleccionadas[0]) seleccionadas[0].seleccionada = true;
            }
        }
        // Operaciones: accountId es índice; remapear por nombre del
        // lado del que vino cada operación si el orden fusionado
        // difiere del de ese lado.
        if (esObjeto(fin) && Array.isArray(fin.operaciones)) {
            var nombresFusionados = cuentasCombinadas(fusionado)
                .map(function (c) { return c && c.nombre; });
            function nombresDe(snap) {
                return cuentasCombinadas(snap || {})
                    .map(function (c) { return c && c.nombre; });
            }
            var idsLocal = {}, idsRemoto = {};
            operacionesDe(local).forEach(function (op) {
                if (op && op.id != null) idsLocal[String(op.id)] = true;
            });
            operacionesDe(remoto).forEach(function (op) {
                if (op && op.id != null) idsRemoto[String(op.id)] = true;
            });
            fin.operaciones.forEach(function (op) {
                if (!op) return;
                var origen = idsLocal[String(op.id)] && !idsRemoto[String(op.id)]
                    ? local : (idsRemoto[String(op.id)] &&
                        !idsLocal[String(op.id)] ? remoto : null);
                var nombresOrigen = origen ? nombresDe(origen) : nombresFusionados;
                [['accountId', op.accountName || op.fromAccountName],
                 ['toAccountId', op.toAccountName],
                 ['destAccountId', op.toAccountName]].forEach(function (par) {
                    var campo = par[0], nombre = par[1];
                    if (op[campo] == null && !nombre) return;
                    var nombreReal = nombre ||
                        nombresOrigen[Number(op[campo])];
                    if (!nombreReal) return;
                    var idx = nombresFusionados.indexOf(nombreReal);
                    if (idx !== -1) op[campo] = idx;
                });
            });
        }
        // Gym: gymCards/stats de hoy son derivados del historial.
        if (esObjeto(fusionado.gymSesionesHistorial)) {
            var hoy = new Date(ahora);
            var claveHoy = hoy.getFullYear() + '-' +
                String(hoy.getMonth() + 1).padStart(2, '0') + '-' +
                String(hoy.getDate()).padStart(2, '0');
            var diaHoy = fusionado.gymSesionesHistorial[claveHoy];
            if (esObjeto(diaHoy)) {
                if (esObjeto(diaHoy.cards)) fusionado.gymCards = clon(diaHoy.cards);
                if (typeof diaHoy.tiempo === 'number') {
                    fusionado.gymTiempoSesion = diaHoy.tiempo;
                }
                if (typeof diaHoy.hidratacion === 'number') {
                    fusionado.gymHidratacion = diaHoy.hidratacion;
                }
                if (typeof diaHoy.reposo === 'number') {
                    fusionado.gymReposo = diaHoy.reposo;
                }
            }
        }
    }

    var api = {
        META_KEY: META_KEY,
        fusionarSnapshots: fusionarSnapshots,
        prepararParaGuardar: prepararParaGuardar,
        efectosOperacion: efectosOperacion,
        corregirSaldos: corregirSaldos,
        identidad: identidad,
        difiere: difiere,
        iguales: iguales
    };
    root._snapshotFusion = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
