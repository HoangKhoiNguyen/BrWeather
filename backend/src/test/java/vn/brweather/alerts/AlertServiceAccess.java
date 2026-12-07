package vn.brweather.alerts;

/** Test access to AlertService's package-private push step (US7.2). */
public final class AlertServiceAccess {

    private AlertServiceAccess() {
    }

    public static void notify(AlertService svc, AlertRepository.Row s, long alertId, String reason) {
        svc.notifyDevice(s, alertId, reason);
    }
}
