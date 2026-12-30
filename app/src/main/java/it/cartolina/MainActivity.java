package it.cartolina;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.os.*;
import android.provider.*;
import android.util.Base64;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.*;
import org.json.JSONArray;

public class MainActivity extends Activity {
  static final String HOST = "app.local";
  WebView web;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    web = new WebView(this);
    web.setFitsSystemWindows(true);
    setContentView(web);
    web.getSettings().setJavaScriptEnabled(true);
    web.getSettings().setUserAgentString(web.getSettings().getUserAgentString() + " Cartolina/1.0");
    web.setWebChromeClient(new WebChromeClient());
    web.addJavascriptInterface(this, "Android");
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (!HOST.equals(u.getHost())) return null;
        String p = u.getPath().substring(1);
        try {
          if (p.startsWith("foto/"))
            return new WebResourceResponse("application/octet-stream", null, new FileInputStream(new File(getCacheDir(), u.getLastPathSegment())));
          String type = p.endsWith(".js") ? "text/javascript" : p.endsWith(".png") ? "image/png" : p.endsWith(".html") ? "text/html" : "application/json";
          return new WebResourceResponse(type, "utf-8", getAssets().open(p));
        } catch (IOException e) { return null; }
      }
    });
    web.loadUrl("https://" + HOST + "/index.html");
    String read = Build.VERSION.SDK_INT >= 33 ? Manifest.permission.READ_MEDIA_IMAGES : Manifest.permission.READ_EXTERNAL_STORAGE;
    requestPermissions(new String[]{read, Manifest.permission.ACCESS_MEDIA_LOCATION}, 1);
  }

  @JavascriptInterface public void pick() {
    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
        .putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "application/zip"})
        .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
    startActivityForResult(i, 2);
  }

  @Override protected void onActivityResult(int code, int result, Intent data) {
    if (code != 2 || result != RESULT_OK || data == null) return;
    List<Uri> uris = new ArrayList<>();
    ClipData c = data.getClipData();
    if (c != null) for (int i = 0; i < c.getItemCount(); i++) uris.add(c.getItemAt(i).getUri());
    else uris.add(data.getData());
    new Thread(() -> {
      JSONArray list = new JSONArray();
      int n = 0;
      for (Uri u : uris) {
        String file = System.currentTimeMillis() + "_" + n++;
        try (InputStream in = original(u); OutputStream out = new FileOutputStream(new File(getCacheDir(), file))) {
          byte[] buf = new byte[65536];
          for (int k; (k = in.read(buf)) > 0; ) out.write(buf, 0, k);
          list.put(new JSONArray().put("https://" + HOST + "/foto/" + file).put(name(u)));
        } catch (Exception e) { toast("Non riesco a leggere una foto"); }
      }
      runOnUiThread(() -> web.evaluateJavascript("fromAndroid(" + list + ")", null));
    }).start();
  }

  // chiede ad Android il file originale, con la posizione
  InputStream original(Uri u) throws IOException {
    try {
      Uri media = null;
      if ("com.android.providers.media.documents".equals(u.getAuthority())) {
        String[] id = DocumentsContract.getDocumentId(u).split(":");
        if (id[0].equals("image")) media = ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, Long.parseLong(id[1]));
      }
      if (media == null) media = MediaStore.getMediaUri(this, u);
      return getContentResolver().openInputStream(MediaStore.setRequireOriginal(media));
    } catch (Exception e) {
      return getContentResolver().openInputStream(u);
    }
  }

  String name(Uri u) {
    try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
      return c != null && c.moveToFirst() ? c.getString(0) : "foto.jpg";
    }
  }

  @JavascriptInterface public void save(String base64, String name) {
    ContentValues v = new ContentValues();
    v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
    v.put(MediaStore.MediaColumns.MIME_TYPE, "image/jpeg");
    v.put(MediaStore.MediaColumns.RELATIVE_PATH, "Pictures/Cartolina");
    try {
      Uri u = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
      try (OutputStream out = getContentResolver().openOutputStream(u)) { out.write(Base64.decode(base64, Base64.DEFAULT)); }
      toast("Salvata in Pictures/Cartolina");
    } catch (Exception e) { toast("Salvataggio non riuscito"); }
  }

  void toast(String s) { runOnUiThread(() -> Toast.makeText(this, s, Toast.LENGTH_SHORT).show()); }
}
