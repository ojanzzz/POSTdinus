package com.tdinus.postdinus;

import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

public class MainActivity extends BridgeActivity {

    private static final String PREFS_NAME = "postdinus_prefs";
    private static final String KEY_SERVER_URL = "server_url";
    private static final String KEY_IS_DARK = "is_dark";

    private static final int COLOR_SURFACE_DARK = Color.parseColor("#0e1416");
    private static final int COLOR_SURFACE_LIGHT = Color.parseColor("#f4f8fa");

    private boolean bridgeReady = false;
    private String pendingServerUrl = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setupEdgeToEdgeInsets();
        applySystemBarTheme(getSavedIsDark());
        setupWebViewBridge();
        bridgeReady = true;

        if (pendingServerUrl != null) {
            String target = pendingServerUrl;
            pendingServerUrl = null;
            navigateToConnect(target);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleDeepLinkIntent(intent);
    }

    private void setupEdgeToEdgeInsets() {
        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);

        View content = findViewById(android.R.id.content);
        if (content == null) return;

        ViewCompat.setOnApplyWindowInsetsListener(content, (v, windowInsets) -> {
            Insets systemBars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
            int bottom = Math.max(systemBars.bottom, ime.bottom);
            v.setPadding(systemBars.left, systemBars.top, systemBars.right, bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(content);
    }

    @SuppressWarnings("deprecation")
    private void applySystemBarTheme(boolean isDark) {
        int barColor = isDark ? COLOR_SURFACE_DARK : COLOR_SURFACE_LIGHT;
        Window window = getWindow();
        View decorView = window.getDecorView();

        decorView.setBackgroundColor(barColor);
        window.setStatusBarColor(barColor);
        window.setNavigationBarColor(barColor);

        View content = findViewById(android.R.id.content);
        if (content != null) {
            content.setBackgroundColor(barColor);
        }

        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
        if (controller != null) {
            controller.setAppearanceLightStatusBars(!isDark);
            controller.setAppearanceLightNavigationBars(!isDark);
        }
    }

    private void setupWebViewBridge() {
        if (bridge == null || bridge.getWebView() == null) return;
        WebView webView = bridge.getWebView();

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        webView.getSettings().setTextZoom(100);
        webView.addJavascriptInterface(new PostdinusBridge(), "POSTdinusAndroid");
    }

    private void handleDeepLinkIntent(Intent intent) {
        if (intent == null) return;
        Uri data = intent.getData();
        if (data == null) return;
        if (!"postdinus".equalsIgnoreCase(data.getScheme()) || !"connect".equalsIgnoreCase(data.getHost())) {
            return;
        }

        String rawServer = data.getQueryParameter("server");
        String cleanServer = sanitizeServerOrigin(rawServer);
        if (cleanServer == null) return;

        saveServerUrl(cleanServer);

        if (bridgeReady && bridge != null && bridge.getWebView() != null) {
            navigateToConnect(cleanServer);
        } else {
            pendingServerUrl = cleanServer;
        }
    }

    private void navigateToConnect(String serverUrl) {
        if (bridge == null || bridge.getWebView() == null) return;
        String encoded = URLEncoder.encode(serverUrl, StandardCharsets.UTF_8);
        String connectPageUrl = "http://localhost/?server=" + encoded + "&from=qr";
        bridge.getWebView().post(() -> bridge.getWebView().loadUrl(connectPageUrl));
    }

    private String sanitizeServerOrigin(String raw) {
        if (raw == null) return null;
        String trimmed = raw.trim();
        if (trimmed.isEmpty()) return null;
        try {
            Uri uri = Uri.parse(trimmed);
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if (scheme == null || host == null || host.isEmpty()) return null;
            if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) return null;
            int port = uri.getPort();
            String portPart = port > 0 ? ":" + port : "";
            return scheme.toLowerCase() + "://" + host + portPart;
        } catch (Exception ignored) {
            return null;
        }
    }

    private void saveServerUrl(String serverUrl) {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        prefs.edit().putString(KEY_SERVER_URL, serverUrl).apply();
    }

    private String getSavedServerUrl() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        return prefs.getString(KEY_SERVER_URL, "");
    }

    private void clearSavedServerUrl() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        prefs.edit().remove(KEY_SERVER_URL).apply();
    }

    private void saveIsDark(boolean isDark) {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        prefs.edit().putBoolean(KEY_IS_DARK, isDark).apply();
    }

    private boolean getSavedIsDark() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        return prefs.getBoolean(KEY_IS_DARK, true);
    }

    public class PostdinusBridge {
        @JavascriptInterface
        public String getSavedServer() {
            return getSavedServerUrl();
        }

        @JavascriptInterface
        public void saveServer(String url) {
            String clean = sanitizeServerOrigin(url);
            if (clean != null) {
                saveServerUrl(clean);
            }
        }

        @JavascriptInterface
        public void clearServer() {
            clearSavedServerUrl();
        }

        @JavascriptInterface
        public void setSystemBarTheme(boolean isDark) {
            saveIsDark(isDark);
            runOnUiThread(() -> applySystemBarTheme(isDark));
        }
    }
}
