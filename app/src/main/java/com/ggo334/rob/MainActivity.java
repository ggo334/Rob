package com.ggo334.rob;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Log;
import android.view.View;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Hosts the HTML5 game (assets/web) in a WebView.
 * Fixes two points that commonly break inside a plain WebView:
 *  1. Facecam (getUserMedia) — camera permission requested at runtime and every
 *     WebKit permission request is explicitly granted for VIDEO_CAPTURE.
 *  2. Game loop / input runs in JavaScript; the WebView simply supplies a
 *     fullscreen, hardware-accelerated canvas with DOM storage enabled.
 */
public class MainActivity extends Activity {

    private static final int REQ_CAMERA = 101;
    private WebView webView;

    /** Exposed to JavaScript as window.RobBridge for saving the recorded webm. */
    public static class Bridge {
        private final MainActivity activity;

        Bridge(MainActivity activity) {
            this.activity = activity;
        }

        @android.annotation.SuppressLint("JavascriptInterface")
        public void saveWebm(final byte[] data) {
            activity.runOnUiThread(() -> activity.saveRecording(data));
        }

        /** Exposed to JavaScript as window.RobBridge for email backup of the save. */
        @android.annotation.SuppressLint("JavascriptInterface")
        public void sendBackupEmail(final String json) {
            activity.runOnUiThread(() -> activity.composeBackupMail(json));
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        enterImmersive();
        setContentView(R.layout.activity_main);

        webView = findViewById(R.id.webview);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return false;
            }
        });

        // Grant camera requests coming from the page (facecam overlay).
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                boolean video = false;
                for (String r : request.getResources()) {
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) video = true;
                }
                if (video && checkSelfPermission(android.Manifest.permission.CAMERA)
                        == PackageManager.PERMISSION_GRANTED) {
                    request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                } else {
                    request.deny();
                }
            }

            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                callback.onCustomViewHidden();
            }
        });

        webView.addJavascriptInterface(new Bridge(this), "RobBridge");
        webView.loadUrl("file:///android_asset/web/index.html");

        ensureCameraPermission();
    }

    private void ensureCameraPermission() {
        if (checkSelfPermission(android.Manifest.permission.CAMERA)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{android.Manifest.permission.CAMERA}, REQ_CAMERA);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions,
                                           int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_CAMERA) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                Toast.makeText(this, "Izin kamera untuk facecam diberikan", Toast.LENGTH_SHORT).show();
                // Reload so getUserMedia resolves on the next facecam toggle.
                webView.reload();
            } else {
                Toast.makeText(this, "Izin kamera ditolak — facecam nonaktif, permainan tetap jalan",
                        Toast.LENGTH_LONG).show();
            }
        }
    }

    void saveRecording(byte[] data) {
        if (data == null || data.length == 0) return;
        String name = "rob-rekaman-" + System.currentTimeMillis() + ".webm";
        OutputStream out = null;
        try {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Video.Media.DISPLAY_NAME, name);
            values.put(MediaStore.Video.Media.MIME_TYPE, "video/webm");
            values.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/ROB");
            Uri uri = getContentResolver().insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values);
            if (uri != null) {
                out = getContentResolver().openOutputStream(uri);
                out.write(data);
                out.flush();
                Toast.makeText(this, "Rekaman disimpan ke Movies/ROB", Toast.LENGTH_LONG).show();
                return;
            }
            // Fallback: app-private files dir.
            File dir = new File(getExternalFilesDir(Environment.DIRECTORY_MOVIES), "ROB");
            dir.mkdirs();
            File f = new File(dir, name);
            out = new FileOutputStream(f);
            out.write(data);
            out.flush();
            Toast.makeText(this, "Rekaman: " + f.getAbsolutePath(), Toast.LENGTH_LONG).show();
        } catch (Exception e) {
            Log.e("ROB", "saveRecording failed", e);
            Toast.makeText(this, "Gagal menyimpan rekaman", Toast.LENGTH_SHORT).show();
        } finally {
            try { if (out != null) out.close(); } catch (Exception ignored) {}
        }
    }

    void composeBackupMail(String json) {
        String stamp = new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).format(new Date());
        File local = saveBackupFile(json, stamp);
        try {
            Intent intent = new Intent(Intent.ACTION_SENDTO);
            intent.setData(Uri.parse("mailto:"));
            intent.putExtra(Intent.EXTRA_SUBJECT, "ROB Backup " + stamp);
            String body = "Backup akun ROB Realm of Blocks — " + stamp +
                    "\nKirim simpan ini ke emailmu sendiri sebagai cadangan.";
            if (local != null) body += "\nSalinan lokal: " + local.getAbsolutePath();
            body += "\n\n" + json;
            intent.putExtra(Intent.EXTRA_TEXT, body);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            Intent chooser = Intent.createChooser(intent, "Kirim backup ROB lewat email");
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(chooser);
            Toast.makeText(this, "Pilih aplikasi email untuk mengirim backup", Toast.LENGTH_LONG).show();
        } catch (Exception e) {
            Log.e("ROB", "composeBackupMail failed", e);
            Toast.makeText(this, "Tidak ada aplikasi email yang tersedia; file cadangan tetap disimpan",
                    Toast.LENGTH_LONG).show();
        }
    }

    private File saveBackupFile(String json, String stamp) {
        OutputStream out = null;
        try {
            File dir = new File(getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS), "ROB/backup");
            dir.mkdirs();
            File f = new File(dir, "rob-backup-" + System.currentTimeMillis() + ".json");
            out = new FileOutputStream(f);
            out.write(json.getBytes("UTF-8"));
            out.flush();
            return f;
        } catch (Exception e) {
            Log.e("ROB", "saveBackupFile failed", e);
            return null;
        } finally {
            try { if (out != null) out.close(); } catch (Exception ignored) {}
        }
    }

    private void enterImmersive() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) enterImmersive();
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            moveTaskToBack(true);
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) webView.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
