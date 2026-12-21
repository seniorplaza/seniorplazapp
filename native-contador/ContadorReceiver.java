package __APP_ID__.contador;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Recibe las alarmas del contador (mostrar/refrescar, fin) y el
 * arranque del móvil para reponerlas. Al vencer retira el contador;
 * el aviso normal del recordatorio lo lanza LocalNotifications.
 */
public class ContadorReceiver extends BroadcastReceiver {

    static final String ACCION_MOSTRAR = "com.seniorplazapp.contador.MOSTRAR";
    static final String ACCION_FIN = "com.seniorplazapp.contador.FIN";

    @Override
    public void onReceive(Context context, Intent intent) {
        String accion = intent == null ? null : intent.getAction();
        if (ACCION_FIN.equals(accion)) {
            ContadorNotificacion.finalizarYRelevar(context);
        } else if (Intent.ACTION_BOOT_COMPLETED.equals(accion)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(accion)) {
            ContadorNotificacion.reprogramarAlarmas(context);
        } else {
            ContadorNotificacion.publicar(context);
        }
    }
}
