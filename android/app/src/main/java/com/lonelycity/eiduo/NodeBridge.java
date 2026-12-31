package com.lonelycity.eiduo;

/** JNI 桥：加载 nodejs-mobile 的 libnode.so，并在当前线程启动 Node。 */
final class NodeBridge {
    static {
        System.loadLibrary("node");
        System.loadLibrary("native-lib");
    }

    private NodeBridge() {
    }

    static native int startNodeWithArguments(String[] arguments);
}
