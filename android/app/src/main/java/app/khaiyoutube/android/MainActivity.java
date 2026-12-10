package app.khaiyoutube.android;

import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.os.ResultReceiver;
import android.util.Rational;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import org.json.JSONException;
import org.json.JSONObject;

import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Collections;
import java.util.Locale;

public final class MainActivity extends Activity {
    private static final String HOST = "app.khaiyoutube.android";
    private static final String ORIGIN = "https://" + HOST;
    private static final int PICK_FILE = 8;
    private static final int DARK_BACKGROUND = Color.rgb(23, 20, 17);
    private static final int LIGHT_BACKGROUND = Color.rgb(250, 247, 241);

    private FrameLayout root;
    private WebView webView;
    private CredentialManager credentials;
    private CancellationSignal credentialRequest;
    private ValueCallback<Uri[]> fileChoice;
    private View fullscreen;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private boolean enteringPip;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        credentials = CredentialManager.create(this);
        root = new FrameLayout(this);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                int types = WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout();
                if (fullscreen == null) types |= WindowInsets.Type.ime();
                var safe = insets.getInsets(types);
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return insets;
            });
        }
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::navigateBack);
        }

        WebViewAssetLoader assets = new WebViewAssetLoader.Builder()
            .setDomain(HOST)
            .addPathHandler("/app/", new WebViewAssetLoader.AssetsPathHandler(this))
            .build();
        webView = new WebView(this);
        applyAppearance(false);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assets.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                Uri url = request.getUrl();
                if ("https".equals(url.getScheme()) && HOST.equals(url.getHost())
                        && "/app/index.html".equals(url.getPath())) return false;
                if ("https".equals(url.getScheme())) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, url));
                    } catch (ActivityNotFoundException ignored) {
                        // The app can continue if the device has no external browser.
                    }
                }
                return true;
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileChoice != null) fileChoice.onReceiveValue(null);
                fileChoice = callback;
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("text/plain");
                try {
                    startActivityForResult(pick, PICK_FILE);
                } catch (ActivityNotFoundException ignored) {
                    fileChoice.onReceiveValue(null);
                    fileChoice = null;
                }
                return true;
            }

            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (fullscreen != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                fullscreen = view;
                fullscreenCallback = callback;
                webView.setVisibility(View.INVISIBLE);
                root.addView(view, new FrameLayout.LayoutParams(-1, -1));
            }

            @Override
            public void onHideCustomView() {
                hideFullscreen();
            }
        });
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(webView, "KhaiIdentity", Collections.singleton(ORIGIN),
                (view, message, sourceOrigin, mainFrame, reply) -> {
                    if (mainFrame && ORIGIN.equals(sourceOrigin.toString())) receiveIdentity(message.getData(), reply);
                });
            WebViewCompat.addWebMessageListener(webView, "KhaiMedia", Collections.singleton(ORIGIN),
                (view, message, sourceOrigin, mainFrame, reply) -> {
                    if (mainFrame && ORIGIN.equals(sourceOrigin.toString())) receiveMedia(message.getData(), reply);
                });
            WebViewCompat.addWebMessageListener(webView, "KhaiAppearance", Collections.singleton(ORIGIN),
                (view, message, sourceOrigin, mainFrame, reply) -> {
                    if (!mainFrame || !ORIGIN.equals(sourceOrigin.toString())) return;
                    String theme = message.getData();
                    if ("light".equals(theme) || "dark".equals(theme)) applyAppearance("light".equals(theme));
                });
        }
        root.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        webView.loadUrl(ORIGIN + "/app/index.html");
    }

    @SuppressWarnings("deprecation")
    private void applyAppearance(boolean light) {
        int background = light ? LIGHT_BACKGROUND : DARK_BACKGROUND;
        root.setBackgroundColor(background);
        webView.setBackgroundColor(background);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                bars.setSystemBarsAppearance(light ? mask : 0, mask);
            }
        } else {
            getWindow().setStatusBarColor(background);
            getWindow().setNavigationBarColor(background);
            View decor = getWindow().getDecorView();
            int mask = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            int flags = decor.getSystemUiVisibility() & ~mask;
            decor.setSystemUiVisibility(light ? flags | mask : flags);
        }
    }

    private void receiveMedia(String data, JavaScriptReplyProxy reply) {
        if (data == null) return;
        int session = 0;
        try {
            JSONObject message = new JSONObject(data);
            session = message.optInt("session");
            String action = message.optString("action");
            if ("pip".equals(action)) {
                reply.postMessage("{\"type\":\"pip\",\"open\":" + enterVideoPip(message) + "}");
                return;
            }
            Intent service = new Intent(this, BackgroundPlaybackService.class);
            if ("stop".equals(action)) {
                stopService(service);
                replyBackground(reply, session, false, "Đã dừng phát nền.");
                return;
            }
            if (!"start".equals(action)) return;
            Uri url = Uri.parse(message.getString("url"));
            if (!"https".equals(url.getScheme()) || url.getHost() == null || url.getUserInfo() != null
                    || !url.toString().matches("(?i)^https://[^/]+/[^?#]+\\.(mp4|webm|ogv|ogg|m4v|mov)(?:[?#].*)?$")) {
                replyBackground(reply, session, false, "Phát nền cần đường dẫn HTTPS của tệp video.");
                return;
            }
            long time = (long) (Math.max(0, message.optDouble("time", 0)) * 1000);
            startForegroundService(service.setAction(BackgroundPlaybackService.START)
                .setData(url).putExtra("title", message.optString("title", "Khai-Youtube"))
                .putExtra("time", time)
                .putExtra(BackgroundPlaybackService.RECEIVER, backgroundReceiver(reply, session)));
        } catch (JSONException | RuntimeException ignored) {
            replyBackground(reply, session, false, "Thiết bị chưa mở được phát nền cho video này.");
        }
    }

    private boolean enterVideoPip(JSONObject message) {
        if (isFinishing() || fullscreen != null ||
                !getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) return false;
        int width = message.optInt("width");
        int height = message.optInt("height");
        double ratio = width > 0 && height > 0 ? (double) width / height : 16.0 / 9;
        Rational aspect = new Rational((int) Math.round(Math.max(0.42, Math.min(ratio, 2.38)) * 1000), 1000);
        enteringPip = true;
        try {
            if (enterPictureInPictureMode(new PictureInPictureParams.Builder().setAspectRatio(aspect).build())) return true;
        } catch (IllegalStateException | IllegalArgumentException ignored) {
            // Some devices disable PiP for the app or the current screen.
        }
        enteringPip = false;
        return false;
    }

    private static ResultReceiver backgroundReceiver(JavaScriptReplyProxy reply, int session) {
        return new ResultReceiver(new Handler(Looper.getMainLooper())) {
            @Override protected void onReceiveResult(int code, Bundle data) {
                boolean started = code == BackgroundPlaybackService.PLAYING;
                String text = started ? "Có thể khóa màn hình. Điều khiển phát từ thông báo Android." :
                    code == BackgroundPlaybackService.FAILED ? "Android không phát nền được nguồn video này." : "Đã dừng phát nền.";
                replyBackground(reply, session, started, text);
            }
        };
    }

    private static void replyBackground(JavaScriptReplyProxy reply, int session, boolean started, String text) {
        try {
            reply.postMessage(new JSONObject().put("type", "background").put("session", session)
                .put("started", started).put("message", text).toString());
        } catch (JSONException | RuntimeException ignored) {
            // The media service can outlive the WebView.
        }
    }

    private void receiveIdentity(String data, JavaScriptReplyProxy reply) {
        if (data == null) return;
        try {
            JSONObject message = new JSONObject(data);
            String action = message.getString("action");
            if ("signin".equals(action)) {
                String client = message.getString("client");
                String nonce = message.getString("nonce");
                if (client.matches("[A-Za-z0-9_-]+\\.apps\\.googleusercontent\\.com") && nonce.matches("[a-f0-9]{48}")) {
                    signIn(client, nonce, reply);
                }
            } else if ("config".equals(action)) {
                reply.postMessage(new JSONObject()
                    .put("packageName", getPackageName())
                    .put("sha1", signingSha1()).toString());
            } else if ("signout".equals(action)) {
                credentials.clearCredentialStateAsync(new ClearCredentialStateRequest(), null, getMainExecutor(),
                    new CredentialManagerCallback<Void, ClearCredentialException>() {
                        @Override public void onResult(Void unused) {}
                        @Override public void onError(ClearCredentialException error) {}
                    });
            }
        } catch (JSONException ignored) {
            // Messages originate from the bundled app. Ignore invalid payloads.
        }
    }

    @SuppressWarnings("deprecation")
    private String signingSha1() {
        try {
            PackageManager manager = getPackageManager();
            Signature[] signatures;
            if (Build.VERSION.SDK_INT >= 28) {
                var info = manager.getPackageInfo(getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
                signatures = info.signingInfo == null ? null : info.signingInfo.getApkContentsSigners();
            } else {
                signatures = manager.getPackageInfo(getPackageName(), PackageManager.GET_SIGNATURES).signatures;
            }
            if (signatures == null || signatures.length == 0) return "";
            byte[] digest = MessageDigest.getInstance("SHA-1").digest(signatures[0].toByteArray());
            StringBuilder fingerprint = new StringBuilder();
            for (byte value : digest) {
                if (fingerprint.length() > 0) fingerprint.append(':');
                fingerprint.append(String.format(Locale.ROOT, "%02X", value & 0xff));
            }
            return fingerprint.toString();
        } catch (PackageManager.NameNotFoundException | NoSuchAlgorithmException ignored) {
            return "";
        }
    }

    private void signIn(String client, String nonce, JavaScriptReplyProxy reply) {
        if (credentialRequest != null) credentialRequest.cancel();
        credentialRequest = new CancellationSignal();
        GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(client).setNonce(nonce).build();
        GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
        credentials.getCredentialAsync(this, request, credentialRequest, getMainExecutor(),
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(GetCredentialResponse response) {
                    if (response.getCredential() instanceof CustomCredential credential
                            && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                        try {
                            String token = GoogleIdTokenCredential.createFrom(credential.getData()).getIdToken();
                            reply(reply, nonce, "token", token);
                            return;
                        } catch (IllegalArgumentException ignored) {
                            // The provider returned a credential that could not be decoded.
                        }
                    }
                    reply(reply, nonce, "message", "Google không trả về thông tin đăng nhập hợp lệ.");
                }

                @Override
                public void onError(GetCredentialException error) {
                    String text = error instanceof GetCredentialCancellationException
                        ? "Bạn đã đóng cửa sổ đăng nhập."
                        : "Chưa đăng nhập được. Hãy kiểm tra Google Play Services, tài khoản Google và cấu hình OAuth Android.";
                    reply(reply, nonce, "message", text);
                }
            });
    }

    private void reply(JavaScriptReplyProxy proxy, String nonce, String key, String value) {
        if (isDestroyed()) return;
        proxy.postMessage("{\"nonce\":" + JSONObject.quote(nonce) + ",\"" + key + "\":" + JSONObject.quote(value) + "}");
    }

    private void hideFullscreen() {
        if (fullscreen == null) return;
        root.removeView(fullscreen);
        fullscreen = null;
        webView.setVisibility(View.VISIBLE);
        fullscreenCallback.onCustomViewHidden();
        fullscreenCallback = null;
    }

    private void navigateBack() {
        if (fullscreen != null) {
            hideFullscreen();
            return;
        }
        webView.evaluateJavascript("Boolean(window.khaiBack && window.khaiBack())",
            handled -> { if (!"true".equals(handled)) finish(); });
    }

    @Override
    public void onBackPressed() {
        navigateBack();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == PICK_FILE && fileChoice != null) {
            fileChoice.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            fileChoice = null;
        }
    }

    @Override
    protected void onPause() {
        if (!enteringPip && !isInPictureInPictureMode()) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onStop() {
        webView.evaluateJavascript("document.querySelector('#player-frame video')?.pause()", null);
        webView.onPause();
        super.onStop();
    }

    @Override
    public void onPictureInPictureModeChanged(boolean active, Configuration config) {
        super.onPictureInPictureModeChanged(active, config);
        enteringPip = false;
        webView.evaluateJavascript("document.documentElement.classList.toggle('native-pip', " + active + ")", null);
    }

    @Override
    protected void onResume() {
        super.onResume();
        webView.onResume();
    }

    @Override
    protected void onDestroy() {
        if (credentialRequest != null) credentialRequest.cancel();
        if (fileChoice != null) fileChoice.onReceiveValue(null);
        hideFullscreen();
        root.removeView(webView);
        webView.destroy();
        super.onDestroy();
    }
}
