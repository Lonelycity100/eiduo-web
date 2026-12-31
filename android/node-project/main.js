'use strict';

/**
 * Android 壳的 Node 入口：
 * 复用仓库根目录的 server.js，不修改业务逻辑。
 * NO_OPEN=1 禁止 server.js 尝试打开浏览器；端口以参数传入，默认 8787。
 */
process.env.NO_OPEN = '1';
if (process.argv[2]) process.env.PORT = process.argv[2];

require('./server.js');
