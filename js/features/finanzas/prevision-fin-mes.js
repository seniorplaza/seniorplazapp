// Previsión de fin de mes: «si sigues así, cerrarás el mes con X €».
// Estimación honesta = saldo actual de tus cuentas
//   + pagos/ingresos programados que quedan este mes
//   - ritmo de gasto diario de este mes x días que quedan.
// El ritmo usa solo gastos reales ya registrados (sin los que vienen de
// programados, para no contarlos dos veces: los futuros ya van aparte).
(function () {
    'use strict';

    function _fmt(v) {
        return v.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
    }
    function _parse(v) {
        if (typeof parseMoneyInput === 'function') return parseMoneyInput(v) || 0;
        return parseFloat(String(v || '').replace(/\./g, '').replace(',', '.')) || 0;
    }

    function calcular(saldoCuentas, operaciones, programados, ahora) {
        ahora = ahora || new Date();
        var inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
        var finMes = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0);
        var diasMes = finMes.getDate();
        var diaActual = ahora.getDate();
        var diasRestantes = diasMes - diaActual;
        var gastoMes = 0;
        (operaciones || []).forEach(function (op) {
            if (op.type !== 'EXPENSE' || op.fromScheduled) return;
            var f = new Date(op.date);
            if (isNaN(f) || f < inicioMes || f > ahora) return;
            gastoMes += Math.abs(Number(op.amount) || 0);
        });
        var ritmoDiario = diaActual > 0 ? gastoMes / diaActual : 0;
        var programadoNeto = 0;
        var numProgramados = 0;
        (programados || []).forEach(function (p) {
            var f = new Date(String(p.scheduledDate || '') + 'T12:00:00');
            if (isNaN(f)) return;
            // Solo pendientes de este mes (los vencidos ya se ejecutaron
            // como operación y están en el saldo).
            var hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
            if (f <= hoy || f > new Date(finMes.getFullYear(), finMes.getMonth(), finMes.getDate(), 23, 59)) return;
            var importe = Math.abs(Number(p.amount) || 0);
            programadoNeto += p.type === 'INCOME' ? importe : -importe;
            numProgramados++;
        });
        var gastoEstimadoRestante = ritmoDiario * diasRestantes;
        return {
            saldoCuentas: saldoCuentas,
            gastoMes: gastoMes,
            ritmoDiario: ritmoDiario,
            diasRestantes: diasRestantes,
            programadoNeto: programadoNeto,
            numProgramados: numProgramados,
            gastoEstimadoRestante: gastoEstimadoRestante,
            prevision: saldoCuentas + programadoNeto - gastoEstimadoRestante
        };
    }

    function _saldoCuentas() {
        var total = 0;
        document.querySelectorAll('#listaCuentas .cuenta-saldo-input').forEach(function (inp) {
            total += _parse(inp.value);
        });
        return total;
    }

    function _pintar() {
        var seccion = document.getElementById('ingresos');
        if (!seccion) return;
        var caja = document.getElementById('previsionFinMes');
        if (!caja) {
            caja = document.createElement('div');
            caja.id = 'previsionFinMes';
            caja.style.cssText = 'margin-bottom:24px;background:linear-gradient(160deg,rgba(30,41,59,0.85),rgba(15,23,42,0.9));border:1px solid rgba(52,211,153,0.25);border-radius:20px;padding:20px;';
            seccion.insertBefore(caja, seccion.firstElementChild);
        }
        var datos = window.finanzasData || {};
        var r = calcular(_saldoCuentas(), datos.operaciones || [], datos.programados || [], new Date());
        var color = r.prevision >= 0 ? '#34d399' : '#fb7185';
        var mes = new Date().toLocaleDateString('es-ES', { month: 'long' });
        caja.innerHTML =
            '<div style="display:flex;align-items:center;gap:9px;margin-bottom:8px;">' +
            '<span class="material-symbols-rounded" style="color:#34d399;font-size:21px;">event_upcoming</span>' +
            '<span style="color:#f1f5f9;font-size:15px;font-weight:800;">Previsión de fin de mes</span></div>' +
            '<div style="color:#94a3b8;font-size:13.5px;">Si sigues así, cerrarás ' + mes + ' con</div>' +
            '<div style="font-family:Manrope,sans-serif;font-weight:800;font-size:34px;color:' + color + ';margin:2px 0 10px;">' + _fmt(r.prevision) + '</div>' +
            '<div style="color:#94a3b8;font-size:12.5px;line-height:1.65;">' +
            'Saldo en cuentas <strong style="color:#e2e8f0;">' + _fmt(r.saldoCuentas) + '</strong>' +
            (r.numProgramados ? ' · programados que quedan <strong style="color:#e2e8f0;">' + (r.programadoNeto >= 0 ? '+' : '') + _fmt(r.programadoNeto) + '</strong> (' + r.numProgramados + ')' : ' · sin pagos programados este mes') +
            ' · gasto estimado de los ' + r.diasRestantes + ' días que quedan <strong style="color:#e2e8f0;">-' + _fmt(r.gastoEstimadoRestante) + '</strong>' +
            ' (a tu ritmo de ' + _fmt(r.ritmoDiario) + '/día este mes).<br>' +
            '<span style="color:#64748b;">Es una estimación: cambia con cada gasto o ingreso que registres.</span></div>';
    }

    function _iniciar() {
        _pintar();
        // Repintar al entrar en la sección y periódicamente mientras se ve.
        setInterval(function () {
            var seccion = document.getElementById('ingresos');
            if (seccion && seccion.classList.contains('active')) _pintar();
        }, 4000);
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { setTimeout(_iniciar, 800); });
    } else {
        setTimeout(_iniciar, 800);
    }

    window._previsionFinMes = { calcular: calcular };
})();
