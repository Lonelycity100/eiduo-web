package com.lonelycity.eiduo;

import android.annotation.TargetApi;
import android.app.Activity;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Log;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** 把页面导出的 CSV 保存到系统“下载”目录（Android 10+ 无需存储权限）。 */
final class CsvSaver {
    private static final String TAG = "EiduoCsv";
    private static final String SUBDIR = "爱多分成绩";

    private CsvSaver() {
    }

    static void save(Activity activity, String filename, String content) {
        final String safeName = sanitize(filename);
        String message;
        try {
            byte[] bytes = (content == null ? "" : content).getBytes(StandardCharsets.UTF_8);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                message = saveToDownloads(activity, safeName, bytes);
            } else {
                message = saveToAppDownloads(activity, safeName, bytes);
            }
        } catch (Exception e) {
            Log.e(TAG, "Failed to save CSV", e);
            message = "保存失败：" + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage());
        }

        final String toast = message;
        new Handler(Looper.getMainLooper()).post(() -> {
            if (!activity.isFinishing() && !activity.isDestroyed()) {
                Toast.makeText(activity.getApplicationContext(), toast, Toast.LENGTH_LONG).show();
            }
        });
    }

    private static String sanitize(String filename) {
        String name = filename == null ? "" : filename.trim();
        name = name.replaceAll("[\\\\/:*?\"<>|\\r\\n\\t]", "_");
        if (name.isEmpty()) {
            name = "爱多分成绩.csv";
        }
        if (!name.toLowerCase(Locale.ROOT).endsWith(".csv")) {
            name += ".csv";
        }
        return name;
    }

    @TargetApi(Build.VERSION_CODES.Q)
    private static String saveToDownloads(Activity activity, String name, byte[] bytes) throws IOException {
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, "text/csv");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/" + SUBDIR);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);

        Uri uri = activity.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (uri == null) {
            throw new IOException("无法在下载目录创建文件");
        }
        try {
            try (OutputStream out = activity.getContentResolver().openOutputStream(uri)) {
                if (out == null) {
                    throw new IOException("无法写入下载目录");
                }
                out.write(bytes);
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.MediaColumns.IS_PENDING, 0);
            activity.getContentResolver().update(uri, done, null, null);
        } catch (IOException e) {
            try {
                activity.getContentResolver().delete(uri, null, null);
            } catch (Exception ignored) {
                // 清理失败不影响错误提示
            }
            throw e;
        }
        return "已保存到 下载/" + SUBDIR + "/" + name;
    }

    private static String saveToAppDownloads(Activity activity, String name, byte[] bytes) throws IOException {
        File base = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (base == null) {
            base = activity.getFilesDir();
        }
        File dir = new File(base, SUBDIR);
        if (!dir.exists() && !dir.mkdirs()) {
            throw new IOException("无法创建导出目录");
        }
        File file = new File(dir, name);
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(bytes);
        }
        return "已保存到 " + file.getAbsolutePath();
    }
}
