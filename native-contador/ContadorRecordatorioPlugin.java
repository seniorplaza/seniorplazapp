package __APP_ID__.contador;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Puente JS -> nativo del contador de recordatorio.
 * Desde www: .programar({titulo, cuerpo, objetivo, desdeCreacion, siguiente...})
 * y .cancelar(). Solo se programa con sesión confirmada; al cerrar
 * sesión www llama a cancelar y no queda nada personal visible.
 */
@CapacitorPlugin(name = "ContadorRecordatorio")
public class ContadorRecordatorioPlugin extends Plugin {

    @PluginMethod
    public void programar(PluginCall call) {
        String titulo = call.getString("titulo", "Recordatorio");
        String cuerpo = call.getString("cuerpo", "");
        Long objetivo = call.getLong("objetivo");
        if (objetivo == null || objetivo <= System.currentTimeMillis()) {
            ContadorNotificacion.cancelar(getContext());
            call.resolve();
            return;
        }
        Boolean desdeCreacion = call.getBoolean("desdeCreacion", false);
        String sigTitulo = call.getString("siguienteTitulo", "");
        String sigCuerpo = call.getString("siguienteCuerpo", "");
        Long sigObjetivo = call.getLong("siguienteObjetivo");
        Boolean sigDesdeCreacion = call.getBoolean("siguienteDesdeCreacion", false);
        ContadorNotificacion.programar(getContext(), titulo, cuerpo, objetivo,
                desdeCreacion != null && desdeCreacion,
                sigTitulo, sigCuerpo,
                sigObjetivo == null ? 0L : sigObjetivo,
                sigDesdeCreacion != null && sigDesdeCreacion);
        call.resolve();
    }

    @PluginMethod
    public void cancelar(PluginCall call) {
        ContadorNotificacion.cancelar(getContext());
        call.resolve();
    }
}
