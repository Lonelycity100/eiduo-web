'use strict';

/* ---------------- 元素与常量 ---------------- */

const $ = id => document.getElementById(id);

const ticketsInput = $('tickets');
const examIdInput = $('examId');
const clearExamBtn = $('clearExamBtn');
const modeNote = $('modeNote');
const queryBtn = $('queryBtn');
const clearBtn = $('clearBtn');
const progressEl = $('progress');
const exportBtn = $('exportBtn');
const summaryEl = $('summary');
const sortBar = $('sortBar');
const sortSelect = $('sortSelect');
const subjectField = $('subjectField');
const subjectSelect = $('subjectSelect');
const sortNote = $('sortNote');
const precomputeToggle = $('precomputeToggle');
const resultsEl = $('results');
const emptyEl = $('empty');
const emptyTitleEl = $('emptyTitle');
const emptyTextEl = $('emptyText');
const toastEl = $('toast');
const disclaimerModal = $('disclaimerModal');
const disclaimerAgreeBtn = $('disclaimerAgreeBtn');
const disclaimerDeclineBtn = $('disclaimerDeclineBtn');
const disclaimerCloseBtn = $('disclaimerCloseBtn');
const disclaimerWarn = $('disclaimerWarn');
const openDisclaimerBtn = $('openDisclaimerBtn');

const MAX_TICKETS = 50;
const CONCURRENCY = 3;
const TICKET_RE = /^\d{6,12}$/;
const EXAM_ID_RE = /^\d{1,12}$/;

const EMPTY_DEFAULT = {
    title: '还没有查询结果',
    text: '输入准考证号，查询每个人最新一次考试的总分和单科成绩。',
};

const PRECOMPUTE_KEY = 'eiduo.precomputeTotal';
const DISCLAIMER_KEY = 'eiduo.disclaimerAccepted';
const DISCLAIMER_VERSION = '1';

const state = {
    running: false,
    items: [],
    examId: '',
    precompute: false,
    elapsedMs: 0,
};

let preferredSubject = '';
let disclaimerAgreed = false;
let disclaimerReviewMode = false;
let lastFocusedBeforeModal = null;

/* ---------------- 工具 ---------------- */

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function toast(message, duration = 3000) {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toastEl.classList.remove('show'), duration);
}

function levelOf(percent) {
    if (!(percent > 0)) return null;
    if (percent >= 90) return { key: 'high', label: '优秀' };
    if (percent >= 75) return { key: 'mid', label: '良好' };
    return { key: 'low', label: '待提高' };
}

function levelColor(percent) {
    if (!(percent > 0)) return '#ff7a1a';
    if (percent >= 90) return '#16a34a';
    if (percent >= 75) return '#f59e0b';
    return '#ef4444';
}

function fmtScore(value) {
    if (value === null || value === undefined || value === '') return '—';
    const num = Number(value);
    return Number.isFinite(num) ? String(num) : String(value);
}

/* 空成绩占位（无总分、无满分、所有科目 0/0）不显示 */
function hasExamData(exam) {
    if (!exam) return false;
    if (exam.total !== null && exam.total !== undefined) return true;
    if (Number(exam.full) > 0) return true;
    if (exam.rate !== null && exam.rate !== undefined && Number(exam.rate) > 0) return true;

    const subjects = Array.isArray(exam.subjects) ? exam.subjects : [];
    return subjects.some(subject => (
        Number(subject.full) > 0 ||
        Number(subject.percent) > 0 ||
        Number(subject.score) > 0
    ));
}

/* ---------------- 预先计算总分 ---------------- */

function readPrecomputePref() {
    try {
        return localStorage.getItem(PRECOMPUTE_KEY) === '1';
    } catch {
        return false;
    }
}

function savePrecomputePref(value) {
    try {
        localStorage.setItem(PRECOMPUTE_KEY, value ? '1' : '0');
    } catch {
        /* 本地存储不可用时忽略，仅本次页面生效 */
    }
}

/* 已出科目：有有效分数且满分大于 0（未出科目只有名称，或 0/0 占位） */
function isPublishedSubject(subject) {
    if (!subject) return false;
    const full = Number(subject.full);
    if (!Number.isFinite(full) || full <= 0) return false;
    if (subject.score === null || subject.score === undefined || subject.score === '') return false;
    return Number.isFinite(Number(subject.score));
}

/* 有效成绩：优先官方总分；开启“预先计算总分”且官方总分未出时，按已出科目求和 */
function getEffectiveExam(item) {
    const exam = item.data.exam;
    const subjects = Array.isArray(exam.subjects) ? exam.subjects : [];
    const published = subjects.filter(isPublishedSubject);

    const officialTotal = exam.total === null || exam.total === undefined || exam.total === ''
        ? NaN
        : Number(exam.total);
    const officialFull = exam.full === null || exam.full === undefined || exam.full === ''
        ? NaN
        : Number(exam.full);
    const officialRate = exam.rate === null || exam.rate === undefined || exam.rate === ''
        ? NaN
        : Number(exam.rate);

    const effective = {
        total: Number.isFinite(officialTotal) ? officialTotal : null,
        full: Number.isFinite(officialFull) ? officialFull : null,
        rate: Number.isFinite(officialRate) ? officialRate : null,
        precomputed: false,
        publishedCount: published.length,
        subjectCount: subjects.length,
    };

    if (effective.total !== null) return effective;
    if (!state.precompute || !published.length) return effective;

    let totalTenths = 0;
    let fullTenths = 0;
    published.forEach(subject => {
        totalTenths += Math.round(Number(subject.score) * 10);
        fullTenths += Math.round(Number(subject.full) * 10);
    });

    const total = totalTenths / 10;
    const full = fullTenths / 10;
    effective.total = total;
    effective.full = full;
    effective.rate = full > 0 ? Math.round((total / full) * 10000) / 100 : null;
    effective.precomputed = true;
    return effective;
}

function setEmptyContent(title, text) {
    emptyTitleEl.textContent = title;
    emptyTextEl.textContent = text;
}

function restoreDefaultEmpty() {
    setEmptyContent(EMPTY_DEFAULT.title, EMPTY_DEFAULT.text);
}

function hasSubjectOptions() {
    return Array.from(subjectSelect.options).some(option => option.value !== '');
}

function resetSubjectOptions() {
    subjectSelect.innerHTML = '';
    const option = el('option', '', '暂无科目');
    option.value = '';
    subjectSelect.append(option);
    subjectSelect.value = '';
}

/* ---------------- 输入解析 ---------------- */

function parseTickets() {
    const parts = ticketsInput.value
        .split(/[\s,，、;；]+/)
        .map(part => part.trim())
        .filter(Boolean);

    const seen = new Set();
    const valid = [];
    let invalid = 0;
    let duplicates = 0;

    for (const part of parts) {
        if (!TICKET_RE.test(part)) {
            invalid += 1;
            continue;
        }
        if (seen.has(part)) {
            duplicates += 1;
            continue;
        }
        seen.add(part);
        valid.push(part);
    }

    return { valid, invalid, duplicates };
}

/* ---------------- 结果卡片 ---------------- */

function makeLoadingCard(item) {
    const card = el('article', 'card result-card is-loading');
    card.dataset.ticket = item.ticket;

    const top = el('div', 'result-top');
    const who = el('div', 'who');
    const avatar = el('div', 'avatar skeleton');
    avatar.style.background = '#eef1f6';
    avatar.style.boxShadow = 'none';
    const whoText = el('div', 'who-text');
    const line1 = el('div', 'skeleton');
    line1.style.width = '92px';
    line1.style.height = '14px';
    const line2 = el('div', 'skeleton');
    line2.style.width = '132px';
    line2.style.height = '11px';
    line2.style.marginTop = '7px';
    whoText.append(line1, line2);
    who.append(avatar, whoText);
    top.append(who);

    const examLine = el('div', 'skeleton');
    examLine.style.width = '78%';
    examLine.style.height = '12px';
    examLine.style.marginTop = '20px';

    const scoreLine = el('div', 'skeleton');
    scoreLine.style.width = '56%';
    scoreLine.style.height = '34px';
    scoreLine.style.marginTop = '14px';

    const chips = el('div', 'chips');
    for (let i = 0; i < 4; i += 1) {
        const chip = el('div', 'skeleton');
        chip.style.height = '30px';
        chips.append(chip);
    }

    card.append(top, examLine, scoreLine, chips);
    return card;
}

function renderSuccessCard(item) {
    const data = item.data;
    const exam = data.exam;
    const student = data.student;
    const effective = getEffectiveExam(item);
    const pre = effective.precomputed;
    const percent = effective.rate === null ? NaN : Number(effective.rate);
    const level = pre ? null : levelOf(percent);

    const card = el('article', 'card result-card' + (level ? ` level-${level.key}` : '') + (pre ? ' is-precomputed' : ''));
    card.dataset.ticket = item.ticket;
    if (exam.examId) card.dataset.examId = exam.examId;
    if (pre) card.dataset.precomputed = '1';

    /* 头部 */
    const top = el('div', 'result-top');
    const who = el('div', 'who');
    const avatar = el('span', 'avatar', (student.name || '分').trim().charAt(0) || '分');
    const whoText = el('div', 'who-text');
    whoText.title = [student.school, student.room, item.ticket].filter(Boolean).join(' · ');
    whoText.append(
        el('strong', '', student.name || '未知学生'),
        el('small', '', [student.room, item.ticket].filter(Boolean).join(' · '))
    );
    who.append(avatar, whoText);

    if (pre) {
        const pill = el('span', 'pill pill-pre', `预计算 · ${effective.publishedCount}/${effective.subjectCount} 科`);
        pill.title = '官方总分尚未生成，按已出科目分数预先求和';
        top.append(who, pill);
    } else if (level) {
        top.append(who, el('span', `pill level-${level.key}`, level.label));
    } else {
        top.append(who);
    }

    /* 考试信息 */
    const examLine = el('p', 'exam-line');
    const meta = [];
    if (exam.date) meta.push(exam.date);
    if (exam.examId) meta.push(`考试 ID ${exam.examId}`);
    if (meta.length) examLine.append(el('span', 'exam-meta', meta.join(' · ')));
    examLine.append(el('b', '', exam.name || (item.examId ? '指定考试' : '最新考试')));

    /* 分数 */
    const scoreLine = el('div', 'score-line');
    scoreLine.append(el('span', 'big-score' + (pre ? ' is-pre' : ''),
        effective.total === null ? '—' : Number(effective.total).toFixed(1)));
    if (effective.full) scoreLine.append(el('span', 'of-score', `/ ${fmtScore(effective.full)}`));

    const rateBadge = el('span', 'rate-badge' + (pre ? ' is-pre' : level ? ` level-${level.key}` : ''),
        pre
            ? (Number.isFinite(percent) ? `${percent.toFixed(1)}%` : '—')
            : (percent > 0 ? `${percent.toFixed(1)}%` : '—'));
    scoreLine.append(rateBadge);

    card.append(top, examLine, scoreLine);

    if (pre) {
        card.append(el('p', 'pre-note',
            `官方总分未出，按已出 ${effective.publishedCount}/${effective.subjectCount} 科求和，未出科目不计入。`));
    }

    /* 单科 */
    if (exam.subjects.length) {
        const chips = el('ul', 'chips');
        exam.subjects.forEach(subject => {
            if (pre && !isPublishedSubject(subject)) {
                const chip = el('li', 'chip is-unpublished');
                chip.title = `${subject.name} 成绩未出`;
                const dot = el('span', 'chip-dot');
                dot.style.setProperty('--c', '#cbd5e1');
                chip.append(dot, el('span', 'chip-name', subject.name), el('span', 'chip-score is-unpublished', '未出'));
                chips.append(chip);
                return;
            }

            const chip = el('li', 'chip');
            chip.title = `${subject.name} ${fmtScore(subject.score)} / ${fmtScore(subject.full)}`;

            const dot = el('span', 'chip-dot');
            dot.style.setProperty('--c', levelColor(Number(subject.percent)));

            const name = el('span', 'chip-name', subject.name);
            const score = el('span', 'chip-score', fmtScore(subject.score));
            if (subject.full !== null && subject.full !== undefined) {
                score.append(el('span', 'chip-full', ` / ${fmtScore(subject.full)}`));
            }

            chip.append(dot, name, score);
            chips.append(chip);
        });
        card.append(chips);
    } else {
        card.append(el('p', 'ticket-line', '这场考试暂无单科成绩'));
    }

    return card;
}

function renderErrorCard(item) {
    const card = el('article', 'card result-card is-error');
    card.dataset.ticket = item.ticket;

    const top = el('div', 'result-top');
    const who = el('div', 'who');
    const avatar = el('span', 'avatar', '!');
    const whoText = el('div', 'who-text');
    const sub = [`准考证号 ${item.ticket}`];
    if (item.examId) sub.push(`考试 ID ${item.examId}`);
    whoText.append(
        el('strong', '', '查询失败'),
        el('small', '', sub.join(' · '))
    );
    who.append(avatar, whoText);
    top.append(who);

    card.append(top, el('p', 'error-msg', item.error || '查询失败，请稍后重试'));
    return card;
}

/* ---------------- 排序 ---------------- */

function ticketNumber(ticket) {
    const num = Number(ticket);
    return Number.isFinite(num) ? num : Number.MAX_SAFE_INTEGER;
}

function compareTicket(a, b) {
    return ticketNumber(a.ticket) - ticketNumber(b.ticket);
}

function getSubjectScore(item, subjectName) {
    if (!subjectName || item.status !== 'ok') return null;
    const subjects = Array.isArray(item.data.exam.subjects) ? item.data.exam.subjects : [];
    const subject = subjects.find(s => String(s.name || '').trim() === subjectName);
    if (!subject) return null;
    if (subject.score === null || subject.score === undefined || subject.score === '') return null;
    const score = Number(subject.score);
    return Number.isFinite(score) ? score : null;
}

function getTotalScore(item) {
    if (item.status !== 'ok') return null;
    const total = getEffectiveExam(item).total;
    if (total === null || total === undefined || total === '') return null;
    const num = Number(total);
    return Number.isFinite(num) ? num : null;
}

function sortedItems() {
    const visible = state.items
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => item.status !== 'hidden' && item.el);

    const order = sortSelect.value;
    if (order === 'input') return visible.map(entry => entry.item);

    if (order === 'ticket') {
        return visible
            .slice()
            .sort((a, b) => compareTicket(a.item, b.item) || a.index - b.index)
            .map(entry => entry.item);
    }

    const subjectName = order === 'subject' ? subjectSelect.value : '';
    if (order === 'subject' && !subjectName) return visible.map(entry => entry.item);

    const decorated = visible.map(entry => {
        const ok = entry.item.status === 'ok';
        const key = !ok
            ? null
            : order === 'total'
                ? getTotalScore(entry.item)
                : getSubjectScore(entry.item, subjectName);

        let group;
        if (!ok) group = 2;
        else if (key === null) group = 1;
        else group = 0;

        return { ...entry, key, group };
    });

    decorated.sort((a, b) => {
        if (a.group !== b.group) return a.group - b.group;

        if (a.group === 0) {
            if (b.key !== a.key) return b.key - a.key;
            return compareTicket(a.item, b.item) || a.index - b.index;
        }
        if (a.group === 1) {
            return compareTicket(a.item, b.item) || a.index - b.index;
        }
        return a.index - b.index;
    });

    return decorated.map(entry => entry.item);
}

function applySort() {
    if (state.running) return;
    sortedItems().forEach(item => {
        if (item.el) resultsEl.append(item.el);
    });
}

function collectSubjects() {
    const names = [];
    const seen = new Set();

    state.items.forEach(item => {
        if (item.status !== 'ok') return;
        const subjects = item.data.exam.subjects;
        if (!Array.isArray(subjects)) return;

        subjects.forEach(subject => {
            const name = String(subject.name || '').trim();
            if (!name || seen.has(name)) return;
            seen.add(name);
            names.push(name);
        });
    });

    return names;
}

function refreshSubjectOptions() {
    const names = collectSubjects();
    const previous = preferredSubject || subjectSelect.value;

    subjectSelect.innerHTML = '';
    if (!names.length) {
        const option = el('option', '', '暂无科目');
        option.value = '';
        subjectSelect.append(option);
        subjectSelect.value = '';
    } else {
        names.forEach(name => {
            const option = el('option', '', name);
            option.value = name;
            subjectSelect.append(option);
        });
        const chosen = names.includes(previous) ? previous : names[0];
        subjectSelect.value = chosen;
        preferredSubject = chosen;
    }

    updateSortControls();
}

function updateSortControls() {
    const mode = sortSelect.value;
    const hasSubjects = hasSubjectOptions();

    sortBar.hidden = !state.items.some(item => item.status !== 'hidden');
    subjectField.hidden = mode !== 'subject';
    sortSelect.disabled = state.running || !state.items.length;
    subjectSelect.disabled = state.running || mode !== 'subject' || !hasSubjects;

    if (mode === 'subject') {
        sortNote.textContent = hasSubjects
            ? '没有该科成绩或失败的卡片排在最后'
            : '本次结果没有可排序的单科成绩';
    } else if (mode === 'total') {
        sortNote.textContent = state.precompute
            ? '预计算总分与官方总分一起排序，失败卡片排在最后'
            : '失败卡片排在最后';
    } else {
        sortNote.textContent = '';
    }
}

/* ---------------- 查询流程 ---------------- */

function updateModeUi() {
    const examId = examIdInput.value.trim();
    const active = examId.length > 0;

    modeNote.textContent = active
        ? `将查询指定考试 ID：${examId}`
        : '留空则查询最新一次考试';
    modeNote.classList.toggle('is-specific', active);
    clearExamBtn.hidden = !active;
    queryBtn.textContent = state.running
        ? '查询中…'
        : (active ? '查询指定考试' : '查询最新成绩');
}

function updateExportState() {
    const hasSuccess = state.items.some(item => item.status === 'ok');
    exportBtn.disabled = state.running || !hasSuccess;
}

function setControls(running) {
    state.running = running;
    queryBtn.disabled = running;
    clearBtn.disabled = running;
    ticketsInput.disabled = running;
    examIdInput.disabled = running;
    clearExamBtn.disabled = running;
    precomputeToggle.disabled = running;
    updateModeUi();
    updateSortControls();
    updateExportState();
}

function updateProgress(done, total) {
    progressEl.hidden = false;
    progressEl.textContent = `已完成 ${done} / ${total}`;
}

async function queryOne(item) {
    try {
        const payload = { ticket: item.ticket };
        if (item.examId) payload.examId = item.examId;

        const res = await fetch('/api/query', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });

        let data = null;
        try {
            data = await res.json();
        } catch {
            /* 非 JSON 响应 */
        }

        if (!res.ok || !data || !data.ok) {
            throw new Error((data && data.error) || `查询失败（${res.status}）`);
        }

        if (data.noRecord || !hasExamData(data.exam)) {
            item.status = 'hidden';
            if (item.el) {
                item.el.remove();
                item.el = null;
            }
            return;
        }

        item.status = 'ok';
        item.data = data;
    } catch (err) {
        item.status = 'error';
        if (err && err.name === 'TypeError') {
            item.networkError = true;
            item.error = '无法连接本地服务：请双击 start.bat 启动，并保持窗口打开，然后刷新页面';
        } else {
            item.error = (err && err.message) || '查询失败，请稍后重试';
        }
    }

    const nextEl = item.status === 'ok' ? renderSuccessCard(item) : renderErrorCard(item);
    item.el.replaceWith(nextEl);
    item.el = nextEl;
}

function renderSummary(elapsedMs) {
    state.elapsedMs = Number.isFinite(elapsedMs) ? elapsedMs : 0;

    const total = state.items.length;
    const ok = state.items.filter(item => item.status === 'ok').length;
    const hidden = state.items.filter(item => item.status === 'hidden').length;
    const bad = total - ok - hidden;
    const pre = state.items.filter(item => item.status === 'ok' && getEffectiveExam(item).precomputed).length;

    const parts = [];
    if (state.examId) parts.push(`考试 ID <b>${state.examId}</b>`);
    parts.push(`共 <b>${total}</b> 个准考证号`);
    parts.push(`成功 <b class="ok">${ok}</b>`);
    if (pre > 0) parts.push(`其中预计算 <b class="pre">${pre}</b>`);
    if (state.examId || hidden > 0) parts.push(`无记录 <b class="miss">${hidden}</b>（不显示）`);
    parts.push(`失败 <b class="bad">${bad}</b>`);
    parts.push(`用时 <b>${(state.elapsedMs / 1000).toFixed(1)}s</b>`);

    summaryEl.innerHTML = parts.join(' <span class="dot">·</span> ');
    summaryEl.hidden = false;
}

function resetResults() {
    state.items = [];
    state.examId = '';
    state.elapsedMs = 0;
    resultsEl.innerHTML = '';
    summaryEl.innerHTML = '';
    summaryEl.hidden = true;
    progressEl.hidden = true;
    restoreDefaultEmpty();
    emptyEl.hidden = false;
    resetSubjectOptions();
    updateSortControls();
    updateExportState();
}

async function startQuery() {
    if (state.running) return;
    if (!disclaimerAgreed || !disclaimerModal.hidden) return;

    const examId = examIdInput.value.trim();
    if (examId && !EXAM_ID_RE.test(examId)) {
        toast('考试 ID 应为 1-12 位数字，例如 60966');
        examIdInput.focus();
        examIdInput.select();
        return;
    }

    const parsed = parseTickets();
    if (!parsed.valid.length) {
        toast(parsed.invalid ? '没有可查询的准考证号，请检查格式' : '请先输入准考证号');
        ticketsInput.focus();
        return;
    }

    const notes = [];
    if (parsed.invalid) notes.push(`已忽略 ${parsed.invalid} 个格式不正确的号码`);
    if (parsed.duplicates) notes.push(`已去重 ${parsed.duplicates} 个重复号码`);

    let tickets = parsed.valid;
    if (tickets.length > MAX_TICKETS) {
        notes.push(`单次最多查询 ${MAX_TICKETS} 个，已截取前 ${MAX_TICKETS} 个`);
        tickets = tickets.slice(0, MAX_TICKETS);
    }
    if (notes.length) toast(notes.join('；'), 4000);

    state.examId = examId;
    state.items = tickets.map(ticket => ({
        ticket,
        examId,
        status: 'pending',
        data: null,
        error: null,
        networkError: false,
        el: null,
    }));

    resultsEl.innerHTML = '';
    summaryEl.hidden = true;
    emptyEl.hidden = true;
    restoreDefaultEmpty();
    state.items.forEach(item => {
        item.el = makeLoadingCard(item);
        resultsEl.append(item.el);
    });

    setControls(true);
    updateProgress(0, state.items.length);

    const startedAt = performance.now();
    let cursor = 0;
    let done = 0;

    async function worker() {
        while (true) {
            const index = cursor;
            cursor += 1;
            if (index >= state.items.length) return;

            await queryOne(state.items[index]);
            done += 1;
            updateProgress(done, state.items.length);
        }
    }

    const workers = Array.from(
        { length: Math.min(CONCURRENCY, state.items.length) },
        () => worker()
    );

    await Promise.all(workers);

    setControls(false);
    refreshSubjectOptions();
    applySort();
    progressEl.hidden = true;
    renderSummary(performance.now() - startedAt);

    const visibleCount = state.items.filter(item => item.status !== 'hidden').length;
    if (visibleCount === 0) {
        if (state.examId) {
            setEmptyContent(
                '没有查到该考试记录',
                `没有准考证号在考试 ID ${state.examId} 下查到成绩记录，请确认考试 ID 是否正确（例如 60966）。`
            );
        } else {
            setEmptyContent(
                '没有查到有效成绩',
                '输入的准考证号都没有可显示的成绩记录（成绩为空）。'
            );
        }
        emptyEl.hidden = false;
    }

    const okCount = state.items.filter(item => item.status === 'ok').length;
    const hiddenItems = state.items.filter(item => item.status === 'hidden');
    const badItems = state.items.filter(item => item.status !== 'ok' && item.status !== 'hidden');
    const hiddenCount = hiddenItems.length;
    const badCount = badItems.length;

    if (hiddenCount > 0 && okCount === 0 && badCount === 0) {
        toast(
            state.examId
                ? `考试 ID ${state.examId} 下没有查到记录，请确认考试 ID 是否正确`
                : '没有查到可显示的成绩记录',
            6000
        );
    } else if (badCount === state.items.length) {
        const offline = badItems.every(item => item.networkError);
        toast(
            offline
                ? '本地服务未启动：请双击 start.bat，保持黑色窗口打开，然后刷新页面'
                : '所有号码都查询失败，请检查后重试',
            6000
        );
    } else if (badCount > 0 && hiddenCount > 0) {
        toast(`查询完成，${badCount} 个失败，${hiddenCount} 个无记录未显示`, 4500);
    } else if (badCount > 0) {
        toast(`查询完成，${badCount} 个号码失败`);
    } else if (hiddenCount > 0) {
        toast(
            state.examId
                ? `查询完成，${hiddenCount} 个号码在该考试下无记录，未显示`
                : `查询完成，${hiddenCount} 个号码没有可显示的成绩，未显示`,
            4500
        );
    }
}

/* ---------------- 导出 CSV ---------------- */

function csvCell(value) {
    const text = String(value == null ? '' : value);
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

exportBtn.addEventListener('click', () => {
    const okItems = sortedItems().filter(item => item.status === 'ok');
    if (!okItems.length) return;

    const rows = [[
        '准考证号', '姓名', '学校', '班级', '考试ID', '考试', '日期',
        '总分', '满分', '得分率', '科目', '分数', '科目满分', '科目得分率', '总分来源',
    ]];

    okItems.forEach(item => {
        const { student, exam } = item.data;
        const effective = getEffectiveExam(item);
        const source = effective.precomputed
            ? `预计算（已出 ${effective.publishedCount}/${effective.subjectCount} 科）`
            : '官方';
        const base = [
            item.ticket,
            student.name,
            student.school,
            student.room,
            exam.examId || '',
            exam.name,
            exam.date,
            effective.total === null ? '' : Number(effective.total).toFixed(1),
            effective.full ?? '',
            effective.rate === null ? '' : `${Number(effective.rate).toFixed(2)}%`,
        ];

        if (!exam.subjects.length) {
            rows.push([...base, '', '', '', '', source]);
            return;
        }

        exam.subjects.forEach(subject => {
            const shown = !effective.precomputed || isPublishedSubject(subject);
            rows.push([
                ...base,
                subject.name,
                shown ? subject.score : '',
                shown ? (subject.full ?? '') : '',
                shown && subject.percent !== null ? `${Number(subject.percent).toFixed(2)}%` : '',
                source,
            ]);
        });
    });

    const csv = '\ufeff' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
    const now = new Date();
    const stamp = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0'),
        String(now.getHours()).padStart(2, '0'),
        String(now.getMinutes()).padStart(2, '0'),
    ].join('');
    const prefix = state.examId ? `爱多分成绩-${state.examId}` : '爱多分最新成绩';
    const filename = `${prefix}-${stamp}.csv`;

    // Android App 内通过原生桥保存到“下载”目录；普通浏览器仍走 Blob 下载
    if (window.EiduoAndroid && typeof window.EiduoAndroid.saveCsv === 'function') {
        window.EiduoAndroid.saveCsv(filename, csv);
        return;
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
});

/* ---------------- 事件 ---------------- */

queryBtn.addEventListener('click', startQuery);

clearBtn.addEventListener('click', () => {
    if (state.running) return;
    ticketsInput.value = '';
    resetResults();
    ticketsInput.focus();
});

clearExamBtn.addEventListener('click', () => {
    if (state.running) return;
    examIdInput.value = '';
    updateModeUi();
    examIdInput.focus();
});

examIdInput.addEventListener('input', updateModeUi);

examIdInput.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        startQuery();
    }
});

ticketsInput.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        startQuery();
    }
});

sortSelect.addEventListener('change', () => {
    updateSortControls();
    applySort();
});

subjectSelect.addEventListener('change', () => {
    preferredSubject = subjectSelect.value;
    applySort();
});

function rerenderSuccessCards() {
    state.items.forEach(item => {
        if (item.status !== 'ok') return;
        const next = renderSuccessCard(item);
        if (item.el) item.el.replaceWith(next);
        else resultsEl.append(next);
        item.el = next;
    });
}

precomputeToggle.addEventListener('change', () => {
    state.precompute = precomputeToggle.checked;
    savePrecomputePref(state.precompute);
    if (state.running) return;

    if (!state.items.length) return;

    rerenderSuccessCards();
    updateSortControls();
    if (!summaryEl.hidden) renderSummary(state.elapsedMs);
    applySort();

    const preCount = state.items.filter(item => item.status === 'ok' && getEffectiveExam(item).precomputed).length;
    if (state.precompute) {
        toast(preCount > 0
            ? `已开启预先计算总分：${preCount} 人的总分按已出科目预计算`
            : '已开启预先计算总分：官方总分未出时，按已出科目求和', 4000);
    } else {
        toast('已关闭预先计算总分，恢复显示官方总分');
    }
});

/* ---------------- 免责声明弹窗 ---------------- */

function hasAcceptedDisclaimer() {
    try {
        return localStorage.getItem(DISCLAIMER_KEY) === DISCLAIMER_VERSION;
    } catch {
        return false;
    }
}

function saveDisclaimerAccepted() {
    try {
        localStorage.setItem(DISCLAIMER_KEY, DISCLAIMER_VERSION);
    } catch {
        /* 本地存储不可用时仅本次页面生效 */
    }
}

function modalFocusables() {
    return Array.from(disclaimerModal.querySelectorAll('button'))
        .filter(button => !button.hidden && !button.disabled);
}

function openDisclaimer(review) {
    disclaimerReviewMode = !!review;
    const active = document.activeElement;
    lastFocusedBeforeModal = active instanceof HTMLElement && active !== document.body
        ? active
        : (disclaimerReviewMode ? openDisclaimerBtn : null);
    disclaimerWarn.hidden = true;
    disclaimerAgreeBtn.hidden = disclaimerReviewMode;
    disclaimerDeclineBtn.hidden = disclaimerReviewMode;
    disclaimerCloseBtn.hidden = !disclaimerReviewMode;
    disclaimerModal.hidden = false;
    document.body.classList.add('modal-open');
    (disclaimerReviewMode ? disclaimerCloseBtn : disclaimerAgreeBtn).focus();
}

function closeDisclaimer() {
    if (!disclaimerReviewMode) return;
    disclaimerModal.hidden = true;
    document.body.classList.remove('modal-open');
    if (lastFocusedBeforeModal && document.contains(lastFocusedBeforeModal)) {
        lastFocusedBeforeModal.focus();
    }
    lastFocusedBeforeModal = null;
}

disclaimerAgreeBtn.addEventListener('click', () => {
    disclaimerAgreed = true;
    saveDisclaimerAccepted();
    disclaimerReviewMode = true;
    closeDisclaimer();
});

disclaimerDeclineBtn.addEventListener('click', () => {
    disclaimerWarn.hidden = false;
    disclaimerWarn.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
});

disclaimerCloseBtn.addEventListener('click', closeDisclaimer);

openDisclaimerBtn.addEventListener('click', () => openDisclaimer(true));

disclaimerModal.addEventListener('click', event => {
    if (event.target === disclaimerModal) closeDisclaimer();
});

disclaimerModal.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
        event.preventDefault();
        closeDisclaimer();
        return;
    }
    if (event.key !== 'Tab') return;

    const focusables = modalFocusables();
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;

    if (event.shiftKey) {
        if (active === first || !disclaimerModal.contains(active)) {
            event.preventDefault();
            last.focus();
        }
    } else if (active === last || !disclaimerModal.contains(active)) {
        event.preventDefault();
        first.focus();
    }
});

/* 初始化 */
disclaimerAgreed = hasAcceptedDisclaimer();
if (!disclaimerAgreed) openDisclaimer(false);
state.precompute = readPrecomputePref();
precomputeToggle.checked = state.precompute;
resetSubjectOptions();
updateModeUi();
updateSortControls();
updateExportState();
