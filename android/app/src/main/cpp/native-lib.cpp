#include <jni.h>
#include <android/log.h>
#include <pthread.h>
#include <unistd.h>

#include <cstdlib>
#include <cstring>

#include "node.h"

namespace {

constexpr const char* kTag = "EiduoNode";

int g_stdout_pipe[2] = {-1, -1};
int g_stderr_pipe[2] = {-1, -1};

void* forwardStdout(void*) {
    char buf[2048];
    ssize_t n;
    while ((n = read(g_stdout_pipe[0], buf, sizeof(buf) - 1)) > 0) {
        if (buf[n - 1] == '\n' || buf[n - 1] == '\r') {
            --n;
        }
        buf[n] = '\0';
        __android_log_write(ANDROID_LOG_INFO, kTag, buf);
    }
    return nullptr;
}

void* forwardStderr(void*) {
    char buf[2048];
    ssize_t n;
    while ((n = read(g_stderr_pipe[0], buf, sizeof(buf) - 1)) > 0) {
        if (buf[n - 1] == '\n' || buf[n - 1] == '\r') {
            --n;
        }
        buf[n] = '\0';
        __android_log_write(ANDROID_LOG_ERROR, kTag, buf);
    }
    return nullptr;
}

// 把 Node 的 stdout / stderr 重定向到 logcat，方便排查启动问题
void redirectNodeLogs() {
    setvbuf(stdout, nullptr, _IONBF, 0);
    if (pipe(g_stdout_pipe) == 0 && dup2(g_stdout_pipe[1], STDOUT_FILENO) >= 0) {
        pthread_t thread;
        if (pthread_create(&thread, nullptr, forwardStdout, nullptr) == 0) {
            pthread_detach(thread);
        }
    }

    setvbuf(stderr, nullptr, _IONBF, 0);
    if (pipe(g_stderr_pipe) == 0 && dup2(g_stderr_pipe[1], STDERR_FILENO) >= 0) {
        pthread_t thread;
        if (pthread_create(&thread, nullptr, forwardStderr, nullptr) == 0) {
            pthread_detach(thread);
        }
    }
}

}  // namespace

// 对应 com.lonelycity.eiduo.NodeBridge.startNodeWithArguments(String[])
extern "C" JNIEXPORT jint JNICALL
Java_com_lonelycity_eiduo_NodeBridge_startNodeWithArguments(
        JNIEnv* env, jclass /* clazz */, jobjectArray arguments) {
    const jsize count = env->GetArrayLength(arguments);
    if (count <= 0) {
        return -1;
    }

    size_t total = 0;
    for (jsize i = 0; i < count; ++i) {
        jstring arg = static_cast<jstring>(env->GetObjectArrayElement(arguments, i));
        if (arg == nullptr) {
            return -1;
        }
        const char* utf = env->GetStringUTFChars(arg, nullptr);
        if (utf == nullptr) {
            env->DeleteLocalRef(arg);
            return -1;
        }
        total += std::strlen(utf) + 1;
        env->ReleaseStringUTFChars(arg, utf);
        env->DeleteLocalRef(arg);
    }

    // libuv 要求 argv 位于连续内存
    char* buffer = static_cast<char*>(std::calloc(total, 1));
    char** argv = static_cast<char**>(std::calloc(static_cast<size_t>(count), sizeof(char*)));
    if (buffer == nullptr || argv == nullptr) {
        std::free(buffer);
        std::free(argv);
        return -1;
    }

    char* cursor = buffer;
    for (jsize i = 0; i < count; ++i) {
        jstring arg = static_cast<jstring>(env->GetObjectArrayElement(arguments, i));
        if (arg == nullptr) {
            std::free(argv);
            std::free(buffer);
            return -1;
        }
        const char* utf = env->GetStringUTFChars(arg, nullptr);
        if (utf == nullptr) {
            env->DeleteLocalRef(arg);
            std::free(argv);
            std::free(buffer);
            return -1;
        }
        const size_t len = std::strlen(utf);
        std::memcpy(cursor, utf, len);
        argv[i] = cursor;
        cursor += len + 1;
        env->ReleaseStringUTFChars(arg, utf);
        env->DeleteLocalRef(arg);
    }

    redirectNodeLogs();

    // 阻塞直到 Node 事件循环退出
    const int result = node::Start(static_cast<int>(count), argv);

    std::free(argv);
    std::free(buffer);
    return result;
}
