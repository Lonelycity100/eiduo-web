package com.lonelycity.eiduo;

import android.content.Context;
import android.content.res.AssetManager;
import android.system.Os;
import android.util.Log;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * 管理内嵌 Node 运行时：
 * 1. 把 APK 资源里的 nodejs-project（server.js + public/ + main.js）解压到应用私有目录
 * 2. 设置 TMPDIR / HOME / NO_OPEN / PORT 等环境变量
 * 3. 在后台线程启动 server.js，监听 127.0.0.1:8787
 */
final class NodeRuntime {
    private static final String TAG = "EiduoRuntime";

    static final String HOST = "127.0.0.1";
    static final int PORT = 8787;
    static final String BASE_URL = "http://" + HOST + ":" + PORT + "/";

    private static final AtomicBoolean STARTED = new AtomicBoolean(false);

    /** Node 进程退出或启动失败时的原因；null 表示仍在运行 / 尚未结束。 */
    private static volatile String exitReason = null;

    private NodeRuntime() {
    }

    static String getExitReason() {
        return exitReason;
    }

    static void start(Context context) {
        if (!STARTED.compareAndSet(false, true)) {
            return;
        }
        final Context app = context.getApplicationContext();
        Thread thread = new Thread(() -> {
            try {
                File nodeDir = new File(app.getFilesDir(), "nodejs-project");
                // nodejs-project 体积很小，每次启动直接覆盖解压，保证升级后立即用上新前端
                copyAssetFolder(app.getAssets(), "nodejs-project", nodeDir);

                // 以下环境变量须在 Node 启动前设置（Node 启动时会读取）
                Os.setenv("TMPDIR", app.getCacheDir().getAbsolutePath(), true);
                Os.setenv("HOME", app.getFilesDir().getAbsolutePath(), true);
                Os.setenv("NO_OPEN", "1", true);
                Os.setenv("PORT", String.valueOf(PORT), true);

                exitReason = null;
                int code = NodeBridge.startNodeWithArguments(new String[]{
                        "node",
                        new File(nodeDir, "main.js").getAbsolutePath(),
                        String.valueOf(PORT),
                });
                exitReason = "查询服务已退出（代码 " + code + "），请重新打开应用。";
                Log.w(TAG, "Node exited with code " + code);
            } catch (Throwable t) {
                String detail = t.getMessage() == null ? t.getClass().getSimpleName() : t.getMessage();
                exitReason = "查询服务启动失败：" + detail;
                Log.e(TAG, "Failed to start embedded Node", t);
            }
        }, "eiduo-node");
        thread.start();
    }

    private static void copyAssetFolder(AssetManager assets, String from, File target) throws IOException {
        String[] children = assets.list(from);
        if (children == null) {
            children = new String[0];
        }
        if (children.length == 0) {
            File parent = target.getParentFile();
            if (parent != null && !parent.exists() && !parent.mkdirs()) {
                throw new IOException("无法创建目录 " + parent);
            }
            try (InputStream in = assets.open(from); OutputStream out = new FileOutputStream(target)) {
                byte[] buffer = new byte[8192];
                int read;
                while ((read = in.read(buffer)) > 0) {
                    out.write(buffer, 0, read);
                }
            }
            return;
        }
        if (!target.exists() && !target.mkdirs()) {
            throw new IOException("无法创建目录 " + target);
        }
        for (String child : children) {
            copyAssetFolder(assets, from + "/" + child, new File(target, child));
        }
    }
}
