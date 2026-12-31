<div align="center">

# 爱多分 · 准考证号查成绩

输入准考证号，批量查询**总分与单科成绩** —— 电脑浏览器、Android 手机都能用。

[![Build Android APK](https://github.com/Lonelycity100/eiduo-web/actions/workflows/android.yml/badge.svg?branch=main)](https://github.com/Lonelycity100/eiduo-web/actions/workflows/android.yml)
![Android 8.0+](https://img.shields.io/badge/Android-8.0%2B-3ddc84?logo=android&logoColor=white)
![Node.js 18+](https://img.shields.io/badge/Node.js-18%2B-339933?logo=nodejs&logoColor=white)
![零依赖](https://img.shields.io/badge/dependencies-0-ff7a1a)

[下载 Android APK](https://github.com/Lonelycity100/eiduo-web/releases/latest) · [Quick Start](#quick-start2-分钟上手) · [功能亮点](#功能亮点) · [效果预览](#效果预览) · [查询逻辑](#查询逻辑)

<img src="docs/social-preview.png" alt="爱多分 · 准考证号查成绩" width="100%">

</div>

> [!NOTE]
> **AI 生成声明**：本项目的代码、文档、截图与动图、构建和发布流程，以及上方 Social Preview 配图，均由 AI 全程生成（**DeepSeek V4.1 Flash**）。

> [!WARNING]
> **免责声明**：本项目为非官方开源工具，与爱多分官方及其关联方无关，仅供学习交流与个人成绩查询使用。请勿用于商业用途、批量抓取或侵犯他人隐私；使用本工具产生的一切后果由使用者自行承担。详见[免责声明](#免责声明)。

**免责声明弹窗**：网页版与 App 首次打开会弹出免责声明，点击 **“我已阅读并同意”** 后才能查询；之后可随时点页面底部的 **“查看免责声明”** 再次查看。

## 效果预览

| 输入准考证号 | 批量查询结果 |
| :---: | :---: |
| ![查询页](docs/images/screenshot-query.png) | ![结果页](docs/images/screenshot-results.png) |

<p align="center">
  <img src="docs/images/demo.gif" alt="演示：批量查询、预先计算总分、按总分排序" width="86%">
  <br>
  <sub>演示动图：批量查询 → 开启“预先计算总分” → 按总分由高到低排序</sub>
</p>

<p align="center">
  <img src="docs/images/screenshot-mobile.png" alt="手机端效果" width="300">
  <br>
  <sub>手机端（Android App / 窄屏浏览器）</sub>
</p>

<p align="center">
  <img src="docs/images/screenshot-disclaimer.png" alt="首次打开弹出的免责声明弹窗" width="86%">
  <br>
  <sub>免责声明弹窗：首次打开必须点击“我已阅读并同意”，之后可从页脚“查看免责声明”再次打开</sub>
</p>

> 截图与动图中的姓名、学校、班级、准考证号均为**虚构示例数据**，由本地演示服务生成，不含任何真实学生信息。

## Quick Start（2 分钟上手）

### 方式一：电脑版（下载即用）

1. 打开 [Releases · 最新构建](https://github.com/Lonelycity100/eiduo-web/releases/latest)，下载 **`eiduo-web-pc.zip`**（[直接下载](https://github.com/Lonelycity100/eiduo-web/releases/latest/download/eiduo-web-pc.zip)）。
2. 解压到任意目录；安装 [Node.js](https://nodejs.org/) 18 或更高版本（项目零依赖，**不需要** `npm install`）。
3. Windows 双击 `eiduo-web/start.bat`；macOS / Linux 在 `eiduo-web` 目录执行：

   ```bash
   node server.js
   ```

4. 浏览器会自动打开 <http://127.0.0.1:8787>；没有自动打开就手动访问。首次打开会弹出免责声明，点击 **“我已阅读并同意”** 后即可查询。按 `Ctrl+C` 停止服务。

也可以直接克隆源码运行：`git clone https://github.com/Lonelycity100/eiduo-web.git && cd eiduo-web && node server.js`。端口被占用时先设置 `PORT` 再启动：

```powershell
set PORT=8788
node server.js
```

### 方式二：手机装 APK（免电脑）

1. 打开 [Releases · 最新构建](https://github.com/Lonelycity100/eiduo-web/releases/latest)。
2. 下载并安装：
   - `eiduo-arm64-v8a.apk`：绝大多数手机（近几年机型）选这个
   - `eiduo-armeabi-v7a.apk`：较老的 32 位手机选这个
3. 打开 App，首次启动会弹出免责声明，点击 **“我已阅读并同意”** 后粘贴准考证号（每行一个），点击“查询最新成绩”。

- 首次打开需要 1–2 秒启动内嵌查询服务
- 新版本直接**覆盖安装**即可，无需卸载，本机数据与开关状态保留
- App 内导出 CSV 会保存到手机的 `下载/爱多分成绩/` 目录

### Release 文件一览

| 文件 | 适用平台 | 说明 |
| --- | --- | --- |
| `eiduo-web-pc.zip` | Windows / macOS / Linux | 电脑版压缩包，解压后双击 `start.bat` 或运行 `node server.js`（需 Node.js 18+） |
| `eiduo-arm64-v8a.apk` | Android 主流手机 | 独立安装包，免电脑，内嵌查询服务 |
| `eiduo-armeabi-v7a.apk` | Android 老款 32 位手机 | 独立安装包，免电脑，内嵌查询服务 |

## 功能亮点

| 亮点 | 说明 |
| --- | --- |
| 🎫 **准考证号即密码** | 账号和密码都用准考证号，只需粘贴号码；支持换行、空格、逗号分隔，自动去重，单次最多 50 个。 |
| 📊 **总分 + 单科一目了然** | 每张卡片展示考试名称、日期、examId、总分/满分/得分率与各科成绩；每个号码独立显示成功/失败，互不影响。 |
| 🗓️ **最新考试 / 指定考试** | 默认只查**最新一次**考试；填写考试 ID（examId）可查询指定考试。 |
| 🔀 **多种排序** | 输入顺序（默认）、准考证号由小到大、单科成绩由高到低（可选科目）、总分由高到低。 |
| 🧮 **预先计算总分** | 官方总分未出时，按已出科目自动求和并标记“已出 7/9 科”，同样参与排序、汇总和导出。 |
| 🙈 **无记录自动隐藏** | 没有该场考试记录、或接口返回空成绩占位（`NaN` / 全 `0/0`）的号码不显示卡片、不进 CSV，汇总处提示数量。 |
| 📥 **一键导出 CSV** | 按当前显示顺序导出，含考试 ID 和“官方 / 预计算”总分来源；浏览器直接下载，App 内保存到 `下载/爱多分成绩/`。 |
| 🔒 **隐私优先** | 服务只监听 `127.0.0.1`；不保存准考证号、不写日志；每个号码独立临时 Cookie，查询完即丢弃；前端 3 并发、服务端限制上游 4 并发。 |
| 📱 **免电脑 Android APK** | WebView 壳 + 内嵌 nodejs-mobile 运行原版 `server.js`，逻辑完全复用；按 ABI 拆成两个独立包，`.so` 压缩打包；GitHub Actions 自动构建并发布到 `latest` Release。 |

## 使用

1. 在“准考证号”中每行输入一个号码，例如：

   ```text
   12345678
   12345679
   12345680
   ```

2. 考试 ID 留空则查询最新一次考试；填写 examId（例如 `68201`）则查询该场考试。
3. 点击“查询最新成绩”/“查询指定考试”，或在输入框中按 `Ctrl + Enter`。
4. 在结果上方的“排序”处切换排序方式；需要看只出了部分科目的总分时，打开右侧“预先计算总分”开关；导出 CSV 会按当前排序输出成功结果。

## 查询逻辑

每个准考证号先登录（账号和密码都用准考证号）。

### 最新考试（examId 留空）

```text
POST /StudentReport4M/eiduo/report/getRecentReport
```

### 指定考试（examId 非空）

```text
GET  /StudentReport4M/eiduo/report/getReportSubMI4?systemNo=...&examId=...
```

如果该接口未返回成绩，再调用历史考试列表确认：

```text
POST /StudentReport4M/eiduo/report/getPrecedemmentReportStudent
     systemNo=&page=1&size=100
```

- 列表里没有该 examId：判定为该生没有这场考试记录，返回 `noRecord: true`，前端不显示。
- 列表里有该 examId 但仍读取失败：按错误显示。
- 网络异常、超时、非 JSON、登录失败：仍按错误显示，不会被隐藏。

接口返回包含：

- 考试名称、日期、examId
- `value1`（得分率）、`subjectScore`（满分）
- `result[]`（各科分数、单科满分、单科得分率）

总分计算：

```text
总分 = value1 / 100 * subjectScore
```

### 空成绩占位判定

部分学生没有某场考试时，`getReportSubMI4` 仍可能返回 `code=1`，但实际是空占位：`value1` 为 `"NaN"`、`subjectScore` 为 `0`、所有科目都是 `0/0`。服务端会把这类数据判定为 `noRecord: true`，和“没有该场考试记录”一样隐藏。

判定标准：没有总分、没有满分、没有得分率，且所有科目都没有满分、有效得分或得分率。至少有一科有真实分数或满分的记录仍会正常显示（例如最新成绩里个别科目有分）。

### 预先计算总分

部分考试官方只公布了部分科目（例如 `62310` 初二期末模拟（一）：顶层没有 `subjectScore` / `value1`，`gen=false`；已出科目有 `score` 和 `subjectScore`，未出科目只有科目名）。打开结果上方的“预先计算总分”开关后，前端会对**官方总分缺失、且有已出科目**的成绩做预览计算：

```text
预计算总分 = Σ 已出科目分数（有有效分数且满分 > 0 的科目）
预计算满分 = Σ 上述科目满分
预计算得分率 = 预计算总分 / 预计算满分 × 100%
```

- 官方总分已存在时，始终使用官方总分，不会被预计算覆盖
- 预计算卡片标记“预计算 · 已出 7/9 科”，未出科目芯片显示“未出”
- 按总分排序时，预计算总分与官方总分一起排序；汇总显示“其中预计算 N”
- CSV 导出最后一列“总分来源”为 `官方` 或 `预计算（已出 7/9 科）`
- 开关状态保存在浏览器 `localStorage`（`eiduo.precomputeTotal`），服务端不保存

## 本地接口

```http
POST http://127.0.0.1:8787/api/query
Content-Type: application/json

{ "ticket": "12345678" }
```

指定考试：

```json
{ "ticket": "12345678", "examId": "68201" }
```

响应：

```json
{ "ok": true, "ticket": "12345678", "student": {}, "exam": {} }
```

无该考试记录：

```json
{ "ok": true, "ticket": "12345678", "noRecord": true }
```

失败：

```json
{ "ok": false, "ticket": "12345678", "error": "..." }
```

## 为什么需要本地服务

爱多分接口的 CORS 只允许 `https://weixin.eiduo.com` 访问，纯静态网页无法跨域读取响应。本地服务负责代登录和代请求：

- 浏览器只访问 `127.0.0.1`
- 每个准考证号使用独立的临时 Cookie，不共享登录态
- 不保存准考证号，不写日志
- 查询完即丢弃 Cookie

## Android 安装包

不想开电脑时，可以直接在手机上安装独立 APK：

- 下载地址：<https://github.com/Lonelycity100/eiduo-web/releases/latest>
  - `eiduo-arm64-v8a.apk`：绝大多数手机（近几年机型）装这个
  - `eiduo-armeabi-v7a.apk`：较老的 32 位手机装这个
- 新版本直接下载后**覆盖安装**即可，不需要卸载（包名、签名密钥保持不变，`versionCode` 随构建号自动递增，本机数据与开关状态保留）
- 实现方式：Android WebView 壳 + 内嵌 `nodejs-mobile`（Node 24）运行原来的 `server.js`，前端与接口逻辑完全复用；App 内 Node 只监听 `127.0.0.1:8787`
- APK 按 ABI 拆成两个独立包，`.so` 采用压缩打包以减小体积
- App 内导出 CSV 会通过原生桥保存到手机的 `下载/爱多分成绩/` 目录；浏览器访问时仍是普通下载
- 首次打开可能需要 1–2 秒启动内嵌查询服务；从最近任务划掉后重新打开会自动重启

### 自动构建

推送到 `main` 分支或手动触发 GitHub Actions 工作流 `Build Android APK` 即可构建，流程见 `.github/workflows/android.yml`：下载固定版本的 [digidem/nodejs-mobile](https://github.com/digidem/nodejs-mobile) Android 预编译包 → 用 JDK 17 + Android SDK 35/NDK 27 编译 → 用固定签名密钥签出两个 APK → 打包电脑版 `eiduo-web-pc.zip` 并对解压后的电脑版做启动冒烟测试 → 更新 `latest` Release（两个 APK + 电脑版压缩包）。

签名密钥不入库，保存在 GitHub 仓库 Secrets 中：`ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`。本地备份在仓库目录之外的 `eiduo-signing-backup/`。

本地构建（需要 JDK 17、Android SDK 35、NDK 27，并手动准备 `android/app/libnode/` 或交给 CI）：

```powershell
cd android
./gradlew assembleRelease
```

## 文件结构

```text
eiduo-web/
├─ server.js          本地服务：静态托管 + 登录 + 最新/指定考试接口
├─ start.bat          Windows 一键启动（电脑版压缩包内同样包含）
├─ README.md
├─ public/
│  ├─ index.html      查询与结果同页（考试 ID、排序、预先计算总分控件、免责声明弹窗）
│  ├─ style.css
│  ├─ app.js          批量解析、并发查询、排序、预计算总分、无记录隐藏、CSV 导出、免责声明弹窗
│  └─ favicon.svg
├─ docs/
│  ├─ social-preview.png   Social Preview 配图（AI 生成）
│  └─ images/          README 截图与演示动图（虚构示例数据）
├─ android/           Android 壳工程（WebView + 内嵌 Node + CSV 原生保存）
│  ├─ node-project/   壳的 Node 入口（main.js，复用 server.js）
│  └─ app/            build.gradle、JNI/CMake、Java 源码、资源
└─ .github/workflows/android.yml   自动构建并发布双 ABI APK + 电脑版压缩包
```

## 免责声明

- **非官方项目**：本项目为个人开源项目，与爱多分及其运营方、关联方无任何隶属、合作或授权关系；相关商标与内容归其权利人所有。
- **使用目的**：仅供学习、交流与个人成绩查询便利使用，不得用于商业用途、恶意批量查询、数据爬取或其他违法违规用途。
- **数据来源**：成绩数据来自爱多分学生端接口，其准确性、完整性与可用性由原平台决定；因接口变更、验证码、风控或网络问题导致查询失败、数据偏差或服务中断，本项目不承担任何责任。
- **隐私保护**：准考证号属于个人敏感信息，请仅查询本人或已获得明确授权的成绩，不得查询、传播他人成绩或个人信息。
- **风险自负**：使用本工具产生的一切直接或间接后果（包括但不限于账号受限、数据偏差、设备或网络损失）均由使用者自行承担；请遵守相关法律法规及平台服务条款。
- **侵权处理**：如权利人认为本项目内容侵犯其合法权益，请联系作者，我们将及时删除或调整相关内容。

## 注意

- 登录要求账号密码一致；如果某个账号改过密码，查询会失败并提示原因。
- 仅建议在本人电脑上运行，服务只监听 `127.0.0.1`。
- 首次打开必须同意免责声明才能查询，“已同意”只记录在本机浏览器 / App 的本地存储中（不联网、不保存准考证号）；点击“不同意”不会关闭弹窗。清除浏览器数据或重装 App 后会再次弹出。
- 不要外传准考证号列表、查询结果或运行截图。
- 爱多分以后若增加验证码或风控，此方式会失效。

## 声明

- 本项目代码、文档、截图与动图、构建发布流程及 Social Preview 配图均由 AI 生成（DeepSeek V4.1 Flash）。
- README 截图与动图中的学生姓名、学校、班级、准考证号均为虚构示例数据，仅用于展示界面效果。
