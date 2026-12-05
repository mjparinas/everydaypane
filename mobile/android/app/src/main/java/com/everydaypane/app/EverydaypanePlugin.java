package com.everydaypane.app;

import android.Manifest;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.browser.customtabs.CustomTabsIntent;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONException;

/**
 * The Everydaypane app's own native bridge (`window.Capacitor` › "Everydaypane", called from src/lib/nativeApp.ts):
 * the app token for widgets and the geofence, the share inbox, widget refreshes and the home geofence.
 */
@CapacitorPlugin(
    name = "Everydaypane",
    permissions = {
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }),
        @Permission(alias = "background", strings = { Manifest.permission.ACCESS_BACKGROUND_LOCATION }),
    }
)
public class EverydaypanePlugin extends Plugin {
    private static EverydaypanePlugin instance;
    /** Where the WebView should finish OAuth after the system browser returns (set by openAuthSession). */
    private String pendingAuthFinishUrl = "https://www.everydaypane.com/signin/sso-callback/";
    /** Deduplicates repeated intent delivery for the same single-use rotating_token_nonce. */
    private String lastAuthCallbackUri;

    @Override
    public void load() {
        instance = this;
    }

    /** MainActivity calls this when a share arrives while the app is open. */
    static void shareArrived() {
        if (instance != null) instance.notifyListeners("shareReceived", new JSObject());
    }

    /**
     * Deep-link return from Chrome Custom Tabs / browser. Do not rely on a pending JS PluginCall —
     * the WebView may have been backgrounded and the awaiting promise lost. Always load the HTTPS
     * SSO finish page once per callback URI.
     */
    static void authCallback(Uri uri) {
        if (instance == null) return;
        instance.handleAuthCallback(uri);
    }

    private void handleAuthCallback(Uri uri) {
        if (uri == null) return;
        String raw = uri.toString();
        if (raw.equals(lastAuthCallbackUri)) return;
        lastAuthCallbackUri = raw;

        String q = uri.getEncodedQuery();
        String finish = pendingAuthFinishUrl;
        if (q != null && !q.isEmpty()) {
            finish = finish + (finish.contains("?") ? "&" : "?") + q;
        }
        final String url = finish;
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().post(() -> bridge.getWebView().loadUrl(url));
        }
    }

    @PluginMethod
    public void info(PluginCall call) {
        JSObject r = new JSObject();
        r.put("platform", "android");
        r.put("pushEnv", "production");
        PackageManager packages = getContext().getPackageManager();
        String packageName = getContext().getPackageName();
        try {
            PackageInfo info = packages.getPackageInfo(packageName, 0);
            r.put("version", info.versionName);
            r.put("versionCode", Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode);
            r.put("debug", (info.applicationInfo.flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
            String installer = Build.VERSION.SDK_INT >= 30
                ? packages.getInstallSourceInfo(packageName).getInstallingPackageName()
                : packages.getInstallerPackageName(packageName);
            r.put("installedFromPlay", "com.android.vending".equals(installer));
        } catch (PackageManager.NameNotFoundException ignored) {}
        String model = Build.MODEL == null ? "Android" : Build.MODEL;
        r.put("deviceName", model.length() > 60 ? model.substring(0, 60) : model);
        call.resolve(r);
    }

    @PluginMethod
    public void getSession(PluginCall call) {
        JSObject r = new JSObject();
        r.put("deviceId", Session.deviceId(getContext()));
        r.put("appToken", Session.appToken(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void setSession(PluginCall call) {
        String deviceId = call.getString("deviceId");
        String baseUrl = call.getString("baseUrl");
        if (deviceId == null || baseUrl == null) {
            call.reject("deviceId and baseUrl are needed");
            return;
        }
        android.content.SharedPreferences.Editor e = Session.prefs(getContext()).edit().putString("deviceId", deviceId).putString("baseUrl", baseUrl);
        String token = call.getString("appToken");
        if (token != null) e.putString("appToken", token);
        e.apply();
        TodayWidget.refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void clearSession(PluginCall call) {
        HomeGeofence.stop(getContext());
        Session.prefs(getContext()).edit().clear().apply();
        TodayWidget.refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void refreshWidgets(PluginCall call) {
        TodayWidget.refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void getSharedItems(PluginCall call) {
        getBridge().execute(() -> {
            try {
                JSObject r = new JSObject();
                r.put("items", new JSArray(ShareInbox.forPage(getContext()).toString()));
                call.resolve(r);
            } catch (JSONException e) {
                call.reject("Couldn't read what was shared");
            }
        });
    }

    @PluginMethod
    public void clearSharedItems(PluginCall call) {
        ShareInbox.clear(getContext());
        call.resolve();
    }

    // ---- Home geofence -----------------------------------------------------------------------------------------

    private String permission() {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            return getPermissionState("location") == PermissionState.DENIED ? "denied" : "prompt";
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && getPermissionState("background") != PermissionState.GRANTED) return "whenInUse";
        return "always";
    }

    private JSObject state() {
        JSObject r = new JSObject();
        r.put("permission", permission());
        r.put("active", HomeGeofence.active(getContext()));
        return r;
    }

    @PluginMethod
    public void locationState(PluginCall call) {
        call.resolve(state());
    }

    /** Foreground location first, then (Android 10+) "Allow all the time", which Android asks for on its own. */
    @PluginMethod
    public void requestLocation(PluginCall call) {
        String p = permission();
        if (p.equals("prompt")) requestPermissionForAlias("location", call, "afterForeground");
        else if (p.equals("whenInUse")) requestPermissionForAlias("background", call, "afterBackground");
        else call.resolve(state());
    }

    @PermissionCallback
    private void afterForeground(PluginCall call) {
        if (permission().equals("whenInUse")) requestPermissionForAlias("background", call, "afterBackground");
        else call.resolve(state());
    }

    @PermissionCallback
    private void afterBackground(PluginCall call) {
        call.resolve(state());
    }

    @PluginMethod
    public void startHomeGeofence(PluginCall call) {
        Double lat = call.getDouble("latitude");
        Double lon = call.getDouble("longitude");
        Double radius = call.getDouble("radius", 150.0);
        if (lat == null || lon == null) {
            call.reject("latitude and longitude are needed");
            return;
        }
        if (!permission().equals("always")) {
            call.resolve(state());
            return;
        }
        HomeGeofence.start(getContext(), lat, lon, radius == null ? 150f : radius.floatValue(), () -> call.resolve(state()));
    }

    @PluginMethod
    public void stopHomeGeofence(PluginCall call) {
        HomeGeofence.stop(getContext());
        call.resolve();
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    /**
     * Opens Google OAuth in Chrome Custom Tabs (falling back to the default browser). Resolves as
     * soon as the browser opens; the `clerk://…` deep-link return loads `/signin/sso-callback/` in
     * the WebView so a lost JS promise cannot break sign-in (Melvin, 2026-11-30).
     */
    @PluginMethod
    public void openAuthSession(PluginCall call) {
        String url = call.getString("url");
        String finishUrl = call.getString("finishUrl", "https://www.everydaypane.com/signin/sso-callback/");
        if (url == null || url.isEmpty()) {
            call.reject("url is needed");
            return;
        }
        if (finishUrl != null && !finishUrl.isEmpty()) pendingAuthFinishUrl = finishUrl;
        lastAuthCallbackUri = null;
        Uri target = Uri.parse(url);
        try {
            try {
                CustomTabsIntent customTabs = new CustomTabsIntent.Builder().setShowTitle(true).build();
                customTabs.launchUrl(getActivity(), target);
            } catch (Exception customTabsUnavailable) {
                Intent intent = new Intent(Intent.ACTION_VIEW, target);
                intent.addCategory(Intent.CATEGORY_BROWSABLE);
                getActivity().startActivity(intent);
            }
            JSObject r = new JSObject();
            r.put("opened", true);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("Couldn't open the sign-in browser");
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent == null || intent.getData() == null) return;
        Uri data = intent.getData();
        String scheme = data.getScheme();
        if ("clerk".equals(scheme) || "everydaypane".equals(scheme)) handleAuthCallback(data);
    }
}
