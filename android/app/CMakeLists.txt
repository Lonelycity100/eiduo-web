cmake_minimum_required(VERSION 3.22.1)
project(native-lib CXX)

add_library(native-lib SHARED src/main/cpp/native-lib.cpp)

# nodejs-mobile 预编译包由 CI 解压到 app/libnode/{bin,include}
include_directories(libnode/include/node)

add_library(libnode SHARED IMPORTED)
set_target_properties(libnode PROPERTIES
        IMPORTED_LOCATION ${CMAKE_SOURCE_DIR}/libnode/bin/${ANDROID_ABI}/libnode.so)

find_library(log-lib log)

target_link_libraries(native-lib libnode ${log-lib})
target_compile_options(native-lib PRIVATE -Wall -Wextra)
# 对齐 16 KB 页大小，兼容 Android 15+ 的 16 KB 内存页设备
target_link_options(native-lib PRIVATE "-Wl,-z,max-page-size=16384")
