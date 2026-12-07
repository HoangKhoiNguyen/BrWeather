package vn.brweather.controller;

import java.util.List;

import vn.brweather.alerts.AlertModels;

/** Test helper: exposes DeviceController's package-private validation to tests in other packages. */
public final class DeviceControllerAccess {

    private DeviceControllerAccess() {
    }

    public static void validate(List<AlertModels.Subscription> body) {
        DeviceController.validate(body);
    }
}
