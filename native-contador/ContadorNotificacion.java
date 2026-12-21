package __APP_ID__.contador;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Contador de recordatorio en la barra de estado, como el temporizador
 * nativo: notificación ongoing promocionada (Live Update en Android 16)
 * con cronómetro descendente que ticka el propio sistema. Un solo
 * contador, el aviso más próximo: si es un recordatorio con
 * temporizador puntual se ve desde que se crea (83 min incluido);
 * si es de calendario/recurrente, solo en su última hora. Se refresca
 * cada minuto para la barra de progreso y se retira al vencer (el
 * aviso normal lo lanza LocalNotifications), relevando al siguiente
 * aviso si lo hay. Sin servicio en primer plano.
 *
 * El paquete __APP_ID__ lo sustituye scripts/capacitor-contador-nativo.js
 * al copiar las fuentes al proyecto Android generado por Capacitor.
 */
public final class ContadorNotificacion {

    static final String PREFS = "contador_recordatorio";
    static final String KEY_TITULO = "titulo";
    static final String KEY_CUERPO = "cuerpo";
    static final String KEY_OBJETIVO = "objetivo";
    static final String KEY_DESDE_CREACION = "desde_creacion";
    static final String KEY_DURACION_MS = "duracion_ms";
    static final String KEY_INICIO = "inicio";
    static final String KEY_SIG_TITULO = "sig_titulo";
    static final String KEY_SIG_CUERPO = "sig_cuerpo";
    static final String KEY_SIG_OBJETIVO = "sig_objetivo";
    static final String KEY_SIG_DESDE_CREACION = "sig_desde_creacion";
    static final String CANAL_ID = "contador";
    static final int NOTIF_ID = 7100;
    static final int REQ_MOSTRAR = 7101;
    static final int REQ_FIN = 7102;
    static final long VENTANA_MS = 60L * 60L * 1000L;

    private ContadorNotificacion() {}

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Programa (o reprograma) el contador para el objetivo dado. */
    public static void programar(Context context, String titulo, String cuerpo, long objetivoMs,
                                 boolean desdeCreacion,
                                 String sigTitulo, String sigCuerpo, long sigObjetivoMs,
                                 boolean sigDesdeCreacion) {
        long ahora = System.currentTimeMillis();
        long objetivoAnterior = prefs(context).getLong(KEY_OBJETIVO, 0L);
        long inicioAnterior = prefs(context).getLong(KEY_INICIO, 0L);
        // Mismo objetivo reprogramado (guardados/sync): conservar el
        // inicio para que la barra de progreso no vuelva a llenarse.
        // Objetivo nuevo: el inicio es ahora si se ve desde la
        // creación, o el arranque de la ventana de última hora.
        long inicio = (objetivoAnterior == objetivoMs && inicioAnterior > 0L
                && inicioAnterior < objetivoMs)
                ? inicioAnterior
                : (desdeCreacion ? ahora : Math.max(ahora, objetivoMs - VENTANA_MS));
        prefs(context).edit()
                .putString(KEY_TITULO, titulo == null ? "Recordatorio" : titulo)
                .putString(KEY_CUERPO, cuerpo == null ? "" : cuerpo)
                .putLong(KEY_OBJETIVO, objetivoMs)
                .putBoolean(KEY_DESDE_CREACION, desdeCreacion)
                .putLong(KEY_DURACION_MS, Math.max(1000L, objetivoMs - inicio))
                .putLong(KEY_INICIO, inicio)
                .putString(KEY_SIG_TITULO, sigTitulo == null ? "" : sigTitulo)
                .putString(KEY_SIG_CUERPO, sigCuerpo == null ? "" : sigCuerpo)
                .putLong(KEY_SIG_OBJETIVO, sigObjetivoMs)
                .putBoolean(KEY_SIG_DESDE_CREACION, sigDesdeCreacion)
                .apply();
        reprogramarAlarmas(context);
    }

    /** Al vencer el aviso actual, releva al siguiente si sigue futuro. */
    static void finalizarYRelevar(Context context) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(NOTIF_ID);
        SharedPreferences p = prefs(context);
        long sigObjetivo = p.getLong(KEY_SIG_OBJETIVO, 0L);
        if (sigObjetivo > System.currentTimeMillis()) {
            programar(context,
                    p.getString(KEY_SIG_TITULO, "Recordatorio"),
                    p.getString(KEY_SIG_CUERPO, ""),
                    sigObjetivo,
                    p.getBoolean(KEY_SIG_DESDE_CREACION, false),
                    "", "", 0L, false);
        } else {
            cancelar(context);
        }
    }

    /** Cancela contador, alarmas y notificación visible. */
    public static void cancelar(Context context) {
        prefs(context).edit().clear().apply();
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            am.cancel(pendingIntent(context, ContadorReceiver.ACCION_MOSTRAR, REQ_MOSTRAR));
            am.cancel(pendingIntent(context, ContadorReceiver.ACCION_FIN, REQ_FIN));
        }
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(NOTIF_ID);
    }

    /** Repone las alarmas desde preferencias (arranque, reinicio del móvil). */
    static void reprogramarAlarmas(Context context) {
        long objetivo = prefs(context).getLong(KEY_OBJETIVO, 0L);
        long ahora = System.currentTimeMillis();
        if (objetivo <= ahora) {
            cancelar(context);
            return;
        }
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        boolean desdeCreacion = prefs(context).getBoolean(KEY_DESDE_CREACION, false);
        long mostrarEn = desdeCreacion ? ahora : Math.max(ahora, objetivo - VENTANA_MS);
        programarAlarma(am, mostrarEn, pendingIntent(context, ContadorReceiver.ACCION_MOSTRAR, REQ_MOSTRAR));
        programarAlarma(am, objetivo, pendingIntent(context, ContadorReceiver.ACCION_FIN, REQ_FIN));
        if (desdeCreacion || ahora >= objetivo - VENTANA_MS) {
            publicar(context);
        } else {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(NOTIF_ID);
        }
    }

    private static void programarAlarma(AlarmManager am, long cuando, PendingIntent pi) {
        boolean exacta = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
        if (exacta) {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cuando, pi);
        } else {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cuando, pi);
        }
    }

    private static PendingIntent pendingIntent(Context context, String accion, int requestCode) {
        Intent intent = new Intent(context, ContadorReceiver.class).setAction(accion);
        return PendingIntent.getBroadcast(
                context, requestCode, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Restante legible: «52 s», «2 min», «1 h 23 min». */
    static String formatoRestante(long restanteMs) {
        long seg = Math.max(0L, (restanteMs + 999L) / 1000L);
        if (seg < 60L) return seg + " s";
        long min = (seg + 59L) / 60L;
        if (min < 60L) return min + " min";
        long horas = min / 60L;
        long restoMin = min % 60L;
        return restoMin == 0L ? horas + " h" : horas + " h " + restoMin + " min";
    }

    /** Publica/actualiza la notificación con la cuenta atrás. */
    static void publicar(Context context) {
        SharedPreferences p = prefs(context);
        long objetivo = p.getLong(KEY_OBJETIVO, 0L);
        long ahora = System.currentTimeMillis();
        if (objetivo <= ahora) {
            finalizarYRelevar(context);
            return;
        }
        long duracionMs = Math.max(1000L, p.getLong(KEY_DURACION_MS, Math.max(1000L, objetivo - ahora)));
        String titulo = p.getString(KEY_TITULO, "Recordatorio");
        String cuerpo = p.getString(KEY_CUERPO, "");
        String hora = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date(objetivo));
        long restanteMs = objetivo - ahora;
        String texto = "Faltan " + formatoRestante(restanteMs) + " · te avisaré a las " + hora;
        if (cuerpo != null && !cuerpo.trim().isEmpty()
                && !cuerpo.trim().equalsIgnoreCase(titulo == null ? "" : titulo.trim())) {
            texto = cuerpo.trim() + " · faltan " + formatoRestante(restanteMs)
                    + " · te avisaré a las " + hora;
        }

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel canal = new NotificationChannel(
                    CANAL_ID, "Contador de recordatorio", NotificationManager.IMPORTANCE_DEFAULT);
            canal.setDescription("Cuenta atrás del próximo recordatorio en la barra de estado");
            canal.setSound(null, null);
            canal.enableVibration(false);
            canal.setShowBadge(false);
            nm.createNotificationChannel(canal);
        }

        int icono = context.getResources().getIdentifier(
                "ic_notif_logo", "drawable", context.getPackageName());
        if (icono == 0) icono = android.R.drawable.ic_dialog_info;

        Intent abrir = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        PendingIntent contentIntent = null;
        if (abrir != null) {
            abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            contentIntent = PendingIntent.getActivity(
                    context, 7103, abrir,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        }

        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(context, CANAL_ID)
                : new Notification.Builder(context);
        builder.setSmallIcon(icono)
                .setColor(0xFF60A5FA)
                .setContentTitle(titulo)
                .setContentText(texto)
                .setOngoing(true)
                .setTimeoutAfter(restanteMs)
                .setAutoCancel(false)
                .setOnlyAlertOnce(true)
                .setShowWhen(true)
                .setWhen(objetivo)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
                .setCategory(Notification.CATEGORY_REMINDER)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setProgress((int) (duracionMs / 1000L),
                        (int) Math.min(duracionMs / 1000L, Math.max(0L, restanteMs / 1000L)), false);
        if (contentIntent != null) builder.setContentIntent(contentIntent);
        if (Build.VERSION.SDK_INT >= 36) {
            // Live Update: pastilla con la cuenta atrás en la barra de
            // estado y tarjeta destacada en sombra/pantalla de bloqueo.
            // setRequestPromotedOngoing es API 36.1 y compilamos con
            // SDK 36: se pide la promoción con la clave de extras
            // documentada, que produce el mismo resultado.
            Bundle extras = new Bundle();
            extras.putBoolean("android.requestPromotedOngoing", true);
            builder.addExtras(extras);
            // Sin setShortCriticalText a propósito: ese texto estático
            // pisa el cronómetro del chip y la pastilla se quedaba
            // fija (0:52 sin bajar). Sin él, Android ticka la cuenta
            // atrás en tiempo real junto al logo SP.
        }
        nm.notify(NOTIF_ID, builder.build());

        // Refresco para barra de progreso y texto «faltan»; el
        // cronómetro de la pastilla lo ticka el sistema solo. En el
        // último minuto se refresca cada 5 s para ir a la par.
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am != null && restanteMs > 5000L) {
            long intervalo = restanteMs > 120000L ? 60000L : 5000L;
            programarAlarma(am, ahora + Math.min(intervalo, restanteMs),
                    pendingIntent(context, ContadorReceiver.ACCION_MOSTRAR, REQ_MOSTRAR));
        }
    }
}
