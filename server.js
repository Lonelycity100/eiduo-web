'use strict';

/**
 * 爱多分 · 准考证号查成绩
 *
 * - 准考证号同时作为登录密码，无需单独输入密码
 * - 默认只查最新一次考试；填写 examId 时查指定考试
 * - 指定考试下没有记录的准考证号会标记为 noRecord，由前端隐藏
 * - 支持批量查询（前端并发，服务端限制上游并发）
 *
 * 运行：node server.js
 * 打开：http://127.0.0.1:8787
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT || 8787);
const NO_OPEN = process.env.NO_OPEN === '1';

const UPSTREAM = 'https://www.eiduo.com/StudentReport4M';
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_BODY = 10 * 1024;
const MAX_CONCURRENT = 4;
const MAX_QUEUE = 60;
const UPSTREAM_TIMEOUT = 20000;
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
};

/* ---------------- 基础工具 ---------------- */

function send(res, status, body, headers) {
    res.writeHead(status, {
        'X-Content-Type-Options': 'nosniff',
        ...headers,
    });
    res.end(body);
}

function sendJson(res, status, data) {
    send(res, status, JSON.stringify(data), {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
    });
}

function readJson(req) {
    return new Promise((resolve, reject) => {
        let size = 0;
        const chunks = [];
        req.on('data', chunk => {
            size += chunk.length;
            if (size > MAX_BODY) {
                reject(new Error('请求内容过大'));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            try {
                const text = Buffer.concat(chunks).toString('utf8');
                const parsed = text ? JSON.parse(text) : {};
                resolve(parsed && typeof parsed === 'object' ? parsed : {});
            } catch {
                reject(new Error('请求格式不正确'));
            }
        });
        req.on('error', reject);
    });
}

/* ---------------- 并发控制 ---------------- */

let running = 0;
const waiting = [];

function schedule(task) {
    return new Promise((resolve, reject) => {
        const run = () => {
            running += 1;
            Promise.resolve()
                .then(task)
                .then(resolve, reject)
                .finally(() => {
                    running -= 1;
                    const next = waiting.shift();
                    if (next) next();
                });
        };

        if (running < MAX_CONCURRENT) run();
        else if (waiting.length < MAX_QUEUE) waiting.push(run);
        else reject(new Error('当前查询人数较多，请稍后再试'));
    });
}

/* ---------------- 爱多分接口 ---------------- */

function upstreamHeaders(extra) {
    return {
        'User-Agent': BROWSER_UA,
        Accept: 'application/json, text/plain, */*',
        ...extra,
    };
}

function extractCookie(upstreamRes) {
    const raw = upstreamRes.headers.get('set-cookie') || '';
    return raw
        .split(/,(?=\s*[^;,=]+=[^;,]+)/)
        .map(part => part.split(';')[0].trim())
        .filter(part => part.includes('='))
        .join('; ');
}

function normalizeExam(data) {
    const rate = parseFloat(data.value1);
    const full = parseFloat(data.subjectScore);
    const total = rate > 0 && full > 0 ? Math.round((rate / 100) * full * 10) / 10 : null;

    const subjects = (Array.isArray(data.result) ? data.result : []).map(subject => {
        const subRate = Number(subject.rate);
        const subScore = Number(subject.score);
        const subFull = Number(subject.subjectScore);
        let percent = null;
        if (subRate > 0) percent = Math.round(subRate * 1000) / 10;
        else if (subFull > 0 && Number.isFinite(subScore)) percent = Math.round((subScore / subFull) * 1000) / 10;

        return {
            name: subject.subjectName || '未知科目',
            score: subject.score,
            full: subject.subjectScore,
            percent,
        };
    });

    return {
        examId: data.examId || '',
        name: data.name || '',
        date: data.examTimeStr || '',
        grade: data.value || '',
        rate: Number.isFinite(rate) ? rate : null,
        full: Number.isFinite(full) ? full : null,
        total,
        subjects,
    };
}

function loginErrorMessage(data) {
    if (!data) return '登录失败，请稍后重试';
    if (data.errorCode === '500004') return '准考证号不存在，或密码不是准考证号';
    if (data.errorCode === '500003') return '该账号绑定了多个学生，暂不支持查询';
    if (data.errorInfo && data.errorInfo !== 'Access success') return data.errorInfo;
    return '登录失败，请检查准考证号';
}

/* 区分“真实成绩”与空占位：空占位通常 value1=NaN、subjectScore=0、所有科目 0/0 */
function hasExamData(exam) {
    if (exam.total !== null) return true;
    if (Number(exam.full) > 0) return true;
    if (exam.rate !== null && exam.rate > 0) return true;
    return exam.subjects.some(subject => (
        Number(subject.full) > 0 ||
        Number(subject.percent) > 0 ||
        Number(subject.score) > 0
    ));
}

async function loginStudent(ticket) {
    const loginRes = await fetch(
        `${UPSTREAM}/login4Student?loginName=${encodeURIComponent(ticket)}&password=${encodeURIComponent(ticket)}`,
        {
            headers: upstreamHeaders(),
            redirect: 'manual',
            signal: AbortSignal.timeout(UPSTREAM_TIMEOUT),
        }
    );

    let loginData;
    try {
        loginData = await loginRes.json();
    } catch {
        throw new Error('爱多分服务器返回异常，请稍后重试');
    }

    if (!loginData || loginData.errorCode !== '000000' || !loginData.result) {
        throw new Error(loginErrorMessage(loginData));
    }

    const cookie = extractCookie(loginRes);
    if (!cookie) throw new Error('登录成功但未获取到会话，请稍后重试');

    const student = loginData.result;

    return {
        student: {
            name: student.studentName || '',
            school: student.schoolName || '',
            room: student.roomName || '',
            grade: student.grade,
        },
        systemNo: student.systemNo || ticket,
        cookie,
    };
}

async function queryLatest(ticket) {
    const session = await loginStudent(ticket);

    const reportRes = await fetch(`${UPSTREAM}/eiduo/report/getRecentReport`, {
        method: 'POST',
        headers: upstreamHeaders({
            'Content-Type': 'application/x-www-form-urlencoded',
            Cookie: session.cookie,
        }),
        body: '',
        redirect: 'manual',
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT),
    });

    let reportData;
    try {
        reportData = await reportRes.json();
    } catch {
        throw new Error('读取成绩失败，请稍后重试');
    }

    if (reportData && reportData.errorCode === '-403') {
        throw new Error('登录状态异常，请稍后重试');
    }
    if (!reportData || reportData.code !== 1 || !reportData.data) {
        throw new Error('该账号暂无考试成绩');
    }

    const exam = normalizeExam(reportData.data);
    if (!hasExamData(exam)) return { noRecord: true };

    return {
        student: session.student,
        exam,
    };
}

async function studentHasExam(cookie, examId) {
    const histRes = await fetch(`${UPSTREAM}/eiduo/report/getPrecedemmentReportStudent`, {
        method: 'POST',
        headers: upstreamHeaders({
            'Content-Type': 'application/x-www-form-urlencoded',
            Cookie: cookie,
        }),
        body: 'systemNo=&page=1&size=100',
        redirect: 'manual',
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT),
    });

    let histData;
    try {
        histData = await histRes.json();
    } catch {
        throw new Error('读取考试列表失败，请稍后重试');
    }

    if (!histData || histData.code !== 1) {
        throw new Error('读取考试列表失败，请稍后重试');
    }

    const exams = Array.isArray(histData.data) ? histData.data : [];
    return exams.some(exam => exam && String(exam.examId) === String(examId));
}

async function queryExam(ticket, examId) {
    const session = await loginStudent(ticket);

    const detailRes = await fetch(
        `${UPSTREAM}/eiduo/report/getReportSubMI4?systemNo=${encodeURIComponent(session.systemNo)}&examId=${encodeURIComponent(examId)}`,
        {
            headers: upstreamHeaders({ Cookie: session.cookie }),
            redirect: 'manual',
            signal: AbortSignal.timeout(UPSTREAM_TIMEOUT),
        }
    );

    let detailData;
    try {
        detailData = await detailRes.json();
    } catch {
        throw new Error('读取该考试成绩失败，请稍后重试');
    }

    if (detailData && detailData.code === 1 && detailData.data) {
        const exam = normalizeExam(detailData.data);
        if (!hasExamData(exam)) return { noRecord: true };

        return {
            student: session.student,
            exam,
        };
    }

    if (detailData && detailData.errorCode === '-403') {
        throw new Error('登录状态异常，请稍后重试');
    }

    /* 详情接口失败时，用考试列表确认是否属于“该生没有这场考试” */
    const hasExam = await studentHasExam(session.cookie, examId);
    if (!hasExam) return { noRecord: true };

    throw new Error('读取该考试成绩失败，请稍后重试');
}

/* ---------------- 接口路由 ---------------- */

async function handleQuery(req, res) {
    let body;
    try {
        body = await readJson(req);
    } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
    }

    const ticket = String(body.ticket ?? '').trim();
    const examId = String(body.examId ?? '').trim();

    if (!/^\d{6,12}$/.test(ticket)) {
        return sendJson(res, 400, { ok: false, error: '准考证号应为 6-12 位数字' });
    }
    if (examId && !/^\d{1,12}$/.test(examId)) {
        return sendJson(res, 400, { ok: false, error: '考试 ID 应为 1-12 位数字' });
    }

    try {
        const result = await schedule(() => (
            examId ? queryExam(ticket, examId) : queryLatest(ticket)
        ));

        if (result.noRecord) {
            return sendJson(res, 200, { ok: true, ticket, noRecord: true });
        }

        return sendJson(res, 200, { ok: true, ticket, ...result });
    } catch (err) {
        return sendJson(res, 200, {
            ok: false,
            ticket,
            error: (err && err.message) || '查询失败，请稍后重试',
        });
    }
}

/* ---------------- 静态文件 ---------------- */

const STATIC_FILES = new Set(['/index.html', '/style.css', '/app.js', '/favicon.svg']);

function serveStatic(req, res, pathname) {
    const name = pathname === '/' ? '/index.html' : pathname;
    if (!STATIC_FILES.has(name)) {
        return send(res, 404, 'Not Found', { 'Content-Type': 'text/plain; charset=utf-8' });
    }

    const file = path.join(PUBLIC_DIR, name);
    fs.readFile(file, (err, buffer) => {
        if (err) {
            return send(res, 404, 'Not Found', { 'Content-Type': 'text/plain; charset=utf-8' });
        }
        const ext = path.extname(file).toLowerCase();
        send(res, 200, buffer, {
            'Content-Type': MIME[ext] || 'application/octet-stream',
            'Cache-Control': 'no-store',
        });
    });
}

/* ---------------- 服务器 ---------------- */

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || HOST}`);

    try {
        if (url.pathname === '/api/query') {
            if (req.method !== 'POST') {
                return sendJson(res, 405, { ok: false, error: '请求方法不正确' });
            }
            return await handleQuery(req, res);
        }

        if (url.pathname.startsWith('/api/')) {
            return sendJson(res, 404, { ok: false, error: '接口不存在' });
        }

        if (req.method !== 'GET') {
            return send(res, 405, 'Method Not Allowed', { 'Content-Type': 'text/plain; charset=utf-8' });
        }

        return serveStatic(req, res, url.pathname);
    } catch (err) {
        console.error('[server]', err && err.message ? err.message : err);
        if (!res.headersSent) {
            sendJson(res, 500, { ok: false, error: '服务器内部错误' });
        } else {
            res.end();
        }
    }
});

server.on('error', err => {
    if (err.code === 'EADDRINUSE') {
        console.error(`端口 ${PORT} 已被占用。可以换一个端口运行：`);
        console.error('  set PORT=8788 && node server.js');
    } else {
        console.error('[server]', err);
    }
    process.exit(1);
});

server.listen(PORT, HOST, () => {
    const url = `http://${HOST}:${PORT}`;
    console.log(`爱多分成绩查询已启动：${url}`);
    console.log('按 Ctrl+C 停止服务。');

    if (!NO_OPEN) {
        if (process.platform === 'win32') {
            exec(`start "" "${url}"`, err => {
                if (err) console.log(`请手动在浏览器打开：${url}`);
            });
        } else if (process.platform === 'darwin') {
            exec(`open "${url}"`);
        }
    }
});
