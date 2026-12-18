// Fusión segura de Cartera entre superficies.
//
// Una copia vieja (pestaña cacheada, APK atrasada, subida encolada o
// reintento tras una carrera CAS) nunca debe borrar una tarjeta que
// existe en la otra copia. La unión es por id; el único borrado que
// gana es el explícito, guardado como tombstone en
// agendaData.carteraBorradas. Compatible con copias antiguas sin
// tombstones ni updatedAt: sus tarjetas se conservan.
(function (root) {
    'use strict';
    function clon(valor) {
        return valor == null ? valor : JSON.parse(JSON.stringify(valor));
    }
    function tiempo(valor) {
        var n = Number(valor || 0);
        if (n > 0) return n;
        var f = Date.parse(valor || '');
        return isNaN(f) ? 0 : f;
    }
    function tarjetas(agenda) {
        return agenda && Array.isArray(agenda.cartera) ? agenda.cartera : [];
    }
    function borradas(agenda) {
        return agenda && Array.isArray(agenda.carteraBorradas)
            ? agenda.carteraBorradas : [];
    }
    function riqueza(tarjeta) {
        try { return JSON.stringify(tarjeta || {}).length; } catch (e) { return 0; }
    }
    function elegir(a, b, preferida) {
        if (!a) return b;
        if (!b) return a;
        var ta = tiempo(a.updatedAt), tb = tiempo(b.updatedAt);
        if (ta !== tb) return ta > tb ? a : b;
        var ra = riqueza(a), rb = riqueza(b);
        if (ra !== rb) return ra > rb ? a : b;
        return preferida === 'remota' ? b : a;
    }
    function fusionarAgendaCartera(local, remota, preferida) {
        local = local && typeof local === 'object' ? local : {};
        remota = remota && typeof remota === 'object' ? remota : {};
        var base = clon(preferida === 'remota' ? remota : local) || {};

        var tombstones = {};
        borradas(local).concat(borradas(remota)).forEach(function (t) {
            if (!t || !t.id) return;
            var cuando = tiempo(t.borradaEn);
            if (!tombstones[t.id] || cuando > tiempo(tombstones[t.id].borradaEn)) {
                tombstones[t.id] = { id: t.id, borradaEn: cuando || t.borradaEn || 0 };
            }
        });

        var porId = {};
        tarjetas(local).forEach(function (t) {
            if (t && t.id) porId[t.id] = elegir(porId[t.id], clon(t), 'local');
        });
        tarjetas(remota).forEach(function (t) {
            if (t && t.id) porId[t.id] = elegir(porId[t.id], clon(t), preferida);
        });
        // Tarjetas sin id (datos muy antiguos): conservarlas una vez
        // por contenido exacto en vez de perderlas en la fusión.
        var sinId = {}, listaSinId = [];
        tarjetas(local).concat(tarjetas(remota)).forEach(function (t) {
            if (!t || t.id) return;
            var clave = JSON.stringify(t);
            if (!sinId[clave]) { sinId[clave] = true; listaSinId.push(clon(t)); }
        });

        Object.keys(tombstones).forEach(function (id) {
            var tarjeta = porId[id];
            if (!tarjeta) return;
            // Solo sobrevive si se recreó/editó después del borrado.
            if (tiempo(tarjeta.updatedAt) <= tiempo(tombstones[id].borradaEn)) {
                delete porId[id];
            } else {
                delete tombstones[id];
            }
        });

        var ordenLocal = tiempo(local.carteraOrdenEn);
        var ordenRemoto = tiempo(remota.carteraOrdenEn);
        var ordenPreferido = ordenLocal === ordenRemoto
            ? (preferida === 'remota' ? remota : local)
            : (ordenLocal > ordenRemoto ? local : remota);
        var ordenOtro = ordenPreferido === local ? remota : local;
        var resultado = [], puestos = {};
        tarjetas(ordenPreferido).concat(tarjetas(ordenOtro)).forEach(function (t) {
            if (!t || !t.id || puestos[t.id] || !porId[t.id]) return;
            puestos[t.id] = true;
            resultado.push(porId[t.id]);
        });
        Object.keys(porId).forEach(function (id) {
            if (!puestos[id]) resultado.push(porId[id]);
        });

        base.cartera = resultado.concat(listaSinId);
        base.carteraBorradas = Object.keys(tombstones).sort().map(function (id) {
            return tombstones[id];
        });
        base.carteraOrdenEn = Math.max(ordenLocal, ordenRemoto) || 0;
        return base;
    }
    function fusionarSnapshotCartera(preferido, otro, preferida) {
        var salida = clon(preferido) || {};
        var agendaPreferida = preferida === 'remota'
            ? (otro && otro.agendaData) : salida.agendaData;
        var agendaOtra = preferida === 'remota'
            ? salida.agendaData : (otro && otro.agendaData);
        salida.agendaData = fusionarAgendaCartera(
            preferida === 'remota' ? agendaOtra : agendaPreferida,
            preferida === 'remota' ? agendaPreferida : agendaOtra,
            preferida);
        return salida;
    }
    function carteraDifiere(a, b) {
        return JSON.stringify({
            cartera: tarjetas(a), borradas: borradas(a),
            ordenEn: tiempo(a && a.carteraOrdenEn)
        }) !== JSON.stringify({
            cartera: tarjetas(b), borradas: borradas(b),
            ordenEn: tiempo(b && b.carteraOrdenEn)
        });
    }
    var api = {
        fusionarAgendaCartera: fusionarAgendaCartera,
        fusionarSnapshotCartera: fusionarSnapshotCartera,
        carteraDifiere: carteraDifiere
    };
    root._carteraFusion = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
