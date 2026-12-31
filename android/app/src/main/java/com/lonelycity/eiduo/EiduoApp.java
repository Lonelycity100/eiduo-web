package com.lonelycity.eiduo;

import android.app.Application;

public class EiduoApp extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        // 每个进程只启动一次内嵌 Node；进程被系统回收后重建时再次启动
        NodeRuntime.start(this);
    }
}
