package com.lonelycity.eiduo;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.Socket;

public class MainActivity extends Activity {
    private static final int BG_COLOR = Color.rgb(246, 247, 251);
    private static final int TEXT_COLOR = Color.rgb(90, 100, 120);

    private WebView webView;
    private LinearLayout loadingView;
    private LinearLayout errorView;
    private TextView errorText;
    private volatile boolean destroyed = false;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(BG_COLOR);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.WHITE);
        webView.setVisibility(View.INVISIBLE);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true); // “预先计算总分”开关依赖 localStorage
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        WebView.setWebContentsDebuggingEnabled(false);
        webView.addJavascriptInterface(new JsBridge(), "EiduoAndroid");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // 只允许在本机查询服务内导航
                return !isLocalUrl(request.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (destroyed) {
                    return;
                }
                if (url != null && url.startsWith(NodeRuntime.BASE_URL)) {
                    loadingView.setVisibility(View.GONE);
                    errorView.setVisibility(View.GONE);
                    webView.setVisibility(View.VISIBLE);
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (destroyed || !request.isForMainFrame()) {
                    return;
                }
                CharSequence desc = error == null ? null : error.getDescription();
                showError("无法连接本地查询服务" + (desc == null ? "" : "：" + desc));
            }
        });
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // 加载中界面
        loadingView = new LinearLayout(this);
        loadingView.setOrientation(LinearLayout.VERTICAL);
        loadingView.setGravity(Gravity.CENTER);
        loadingView.addView(new ProgressBar(this));
        TextView loadingText = new TextView(this);
        loadingText.setText("正在启动查询服务…");
        loadingText.setTextColor(TEXT_COLOR);
        loadingText.setTextSize(14);
        LinearLayout.LayoutParams textLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        textLp.topMargin = dp(14);
        loadingView.addView(loadingText, textLp);
        root.addView(loadingView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // 启动失败界面
        errorView = new LinearLayout(this);
        errorView.setOrientation(LinearLayout.VERTICAL);
        errorView.setGravity(Gravity.CENTER);
        errorView.setPadding(dp(28), dp(28), dp(28), dp(28));
        errorView.setVisibility(View.GONE);
        errorText = new TextView(this);
        errorText.setTextColor(Color.rgb(60, 70, 90));
        errorText.setTextSize(15);
        errorText.setGravity(Gravity.CENTER);
        errorView.addView(errorText);
        Button retry = new Button(this);
        retry.setText("重试");
        LinearLayout.LayoutParams retryLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        retryLp.topMargin = dp(18);
        errorView.addView(retry, retryLp);
        retry.setOnClickListener(v -> {
            String reason = NodeRuntime.getExitReason();
            if (reason != null) {
                showError(reason);
            } else {
                errorView.setVisibility(View.GONE);
                loadingView.setVisibility(View.VISIBLE);
                waitForServerAndLoad();
            }
        });
        root.addView(errorView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        setContentView(root);
        waitForServerAndLoad();
    }

    private boolean isLocalUrl(Uri uri) {
        return uri != null
                && "http".equals(uri.getScheme())
                && NodeRuntime.HOST.equals(uri.getHost())
                && uri.getPort() == NodeRuntime.PORT;
    }

    private void showError(String message) {
        if (destroyed) {
            return;
        }
        loadingView.setVisibility(View.GONE);
        webView.setVisibility(View.INVISIBLE);
        errorText.setText(message);
        errorView.setVisibility(View.VISIBLE);
    }

    private void waitForServerAndLoad() {
        Thread thread = new Thread(() -> {
            boolean ready = false;
            long deadline = SystemClock.uptimeMillis() + 30000;
            while (!destroyed && SystemClock.uptimeMillis() < deadline) {
                if (NodeRuntime.getExitReason() != null) {
                    break;
                }
                try (Socket socket = new Socket()) {
                    socket.connect(new InetSocketAddress(NodeRuntime.HOST, NodeRuntime.PORT), 250);
                    ready = true;
                    break;
                } catch (IOException ignored) {
                    SystemClock.sleep(150);
                }
            }
            final boolean ok = ready;
            runOnUiThread(() -> {
                if (destroyed) {
                    return;
                }
                if (ok) {
                    webView.loadUrl(NodeRuntime.BASE_URL);
                } else {
                    String reason = NodeRuntime.getExitReason();
                    showError(reason != null ? reason : "查询服务启动超时，请重试或重启应用。");
                }
            });
        }, "eiduo-wait");
        thread.start();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        destroyed = true;
        if (webView != null) {
            webView.stopLoading();
            webView.setWebViewClient(new WebViewClient());
            if (webView.getParent() instanceof ViewGroup) {
                ((ViewGroup) webView.getParent()).removeView(webView);
            }
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    /** 注入到 WebView 的原生桥，app.js 导出 CSV 时会优先调用。 */
    private final class JsBridge {
        @JavascriptInterface
        public void saveCsv(String filename, String content) {
            CsvSaver.save(MainActivity.this, filename, content);
        }
    }
}
