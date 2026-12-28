package com.tdinus.postdinus;

import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

public class MainActivity extends BridgeActivity {

    private static final String PREFS_NAME = "postdinus_prefs";
    private static final String KEY_SERVER_URL = "server_url";

    private boolean bridgeReady = false;
    private String pendingServerUrl = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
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

    private void setupWebViewBridge() {
        if (bridge == null || bridge.getWebView() == null) return;
        WebView webView = bridge.getWebView();

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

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
    }
}
