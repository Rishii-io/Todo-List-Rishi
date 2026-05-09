class Taskly {
    constructor() {
        this.tasks = [];
        this.filter = 'all';
        this.category = 'all';
        this.search = '';
        this.priority = 'none';
        this.sortMode = 'newest';
        this.deleted = null;
        this.undoTimer = null;
        this.dragId = null;

        this.cache();
        this.load();
        this.loadTheme();
        this.loadStreak();
        this.bind();
        this.render();
        this.updateDate();
        this.startReminders();
    }

    /* --- DOM --- */
    cache() {
        const q = s => document.querySelector(s);
        const qa = s => document.querySelectorAll(s);
        this.q = q; this.qa = qa;

        this.form = q('#addForm');
        this.inp = q('#taskInput');
        this.list = q('#taskList');
        this.empty = q('#emptyState');
        this.emptyH = q('#emptyH');
        this.emptyP = q('#emptyP');

        this.sTotal = q('#sTotal'); this.sActive = q('#sActive');
        this.sDone = q('#sDone'); this.sOverdue = q('#sOverdue');
        this.overdueChip = q('#overdueChip');
        this.ring = q('#progressRing'); this.ringPct = q('#progressPct');

        this.filterTabs = q('#filterTabs'); this.fInd = q('#fIndicator');
        this.catBar = q('#categoryBar');
        this.prioSel = q('#prioSel');
        this.catSelect = q('#catSelect');
        this.dueToggle = q('#dueToggle'); this.remToggle = q('#remToggle');
        this.dueSec = q('#dueSection'); this.remSec = q('#remSection');
        this.dueInp = q('#dueInput'); this.remInp = q('#remInput');
        this.noteSec = q('#noteSection'); this.noteInp = q('#noteInput');
        this.noteToggle = q('#noteToggle');

        this.searchToggle = q('#searchToggle');
        this.searchBar = q('#searchBar'); this.searchInp = q('#searchInput');
        this.sortBtn = q('#sortBtn'); this.sortDrop = q('#sortDropdown');

        this.themeBtn = q('#themeToggle');

        this.footer = q('#appFt'); this.clearBtn = q('#clearDone');
        this.undoBar = q('#undoBar'); this.undoBtn = q('#undoBtn');
        this.remModal = q('#remModal'); this.remModalTxt = q('#remModalText');
        this.remModalClose = q('#remModalClose');
        this.toastWrap = q('#toastWrap');
        this.dateDisp = q('#dateDisplay');
        this.streakNum = q('#streakNum');
        this.confCanvas = q('#confettiCanvas');
    }

    /* --- Events --- */
    bind() {
        this.form.addEventListener('submit', e => { e.preventDefault(); this.addTask(); });

        this.prioSel.addEventListener('click', e => {
            const b = e.target.closest('.prio-btn');
            if (!b) return;
            this.qa('.prio-btn').forEach(x => x.classList.remove('sel'));
            b.classList.add('sel');
            this.priority = b.dataset.p;
        });

        this.dueToggle.addEventListener('click', () => this.togglePanel('due'));
        this.remToggle.addEventListener('click', () => this.togglePanel('rem'));
        this.noteToggle.addEventListener('click', () => this.togglePanel('note'));

        this.filterTabs.addEventListener('click', e => {
            if (e.target.classList.contains('ftab')) this.setFilter(e.target.dataset.f);
        });

        this.catBar.addEventListener('click', e => {
            const p = e.target.closest('.cat-pill');
            if (!p) return;
            this.qa('.cat-pill').forEach(x => x.classList.remove('active'));
            p.classList.add('active');
            this.category = p.dataset.cat;
            this.render();
        });

        this.searchToggle.addEventListener('click', () => this.toggleSearch());
        this.searchInp.addEventListener('input', () => { this.search = this.searchInp.value.toLowerCase(); this.render(); });

        this.sortBtn.addEventListener('click', e => { e.stopPropagation(); this.sortDrop.classList.toggle('open'); });
        this.sortDrop.addEventListener('click', e => {
            const o = e.target.closest('.sort-option');
            if (!o) return;
            this.qa('.sort-option').forEach(x => x.classList.remove('active'));
            o.classList.add('active');
            this.sortMode = o.dataset.sort;
            this.sortDrop.classList.remove('open');
            this.render();
            this.toast('🔀 Sorted: ' + o.textContent.trim());
        });
        document.addEventListener('click', () => this.sortDrop.classList.remove('open'));


        this.themeBtn.addEventListener('click', () => this.toggleTheme());
        this.clearBtn.addEventListener('click', () => this.clearDone());
        this.undoBtn.addEventListener('click', () => this.undo());
        this.remModalClose.addEventListener('click', () => this.remModal.classList.remove('show'));

        document.addEventListener('keydown', e => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); this.toggleSearch(); }
            if (e.key === 'Escape') {
                if (this.searchBar.classList.contains('open')) this.toggleSearch();
                if (this.remModal.classList.contains('show')) this.remModal.classList.remove('show');
            }
        });
    }

    /* --- Storage --- */
    load() { try { this.tasks = JSON.parse(localStorage.getItem('taskly2') || '[]'); } catch { this.tasks = []; } }
    save() { localStorage.setItem('taskly2', JSON.stringify(this.tasks)); }

    /* --- Theme --- */
    loadTheme() {
        const t = localStorage.getItem('taskly_theme');
        if (t) document.documentElement.setAttribute('data-theme', t);
    }
    toggleTheme() {
        const c = document.documentElement.getAttribute('data-theme');
        const n = c === 'light' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', n);
        localStorage.setItem('taskly_theme', n);
    }

    /* --- Streak --- */
    loadStreak() {
        const data = JSON.parse(localStorage.getItem('taskly_streak') || '{}');
        const today = new Date().toDateString();
        const yesterday = new Date(Date.now() - 86400000).toDateString();
        if (data.lastDay === today) {
            this.streak = data.count || 1;
        } else if (data.lastDay === yesterday) {
            this.streak = (data.count || 0) + 1;
            localStorage.setItem('taskly_streak', JSON.stringify({ lastDay: today, count: this.streak }));
        } else {
            this.streak = 1;
            localStorage.setItem('taskly_streak', JSON.stringify({ lastDay: today, count: 1 }));
        }
        this.streakNum.textContent = this.streak;
    }

    updateDate() {
        this.dateDisp.textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    }

    /* --- Panels --- */
    togglePanel(type) {
        const map = { due: [this.dueSec, this.dueToggle], rem: [this.remSec, this.remToggle], note: [this.noteSec, this.noteToggle] };
        const [sec, btn] = map[type];
        const open = sec.style.display !== 'none';
        sec.style.display = open ? 'none' : 'flex';
        if (btn.classList) btn.classList.toggle('active', !open);
        if (type === 'rem' && !open) {
            const d = new Date(); d.setHours(d.getHours() + 1);
            this.remInp.value = this.toISO(d);
        }
    }

    toggleSearch() {
        const open = this.searchBar.classList.contains('open');
        this.searchBar.classList.toggle('open', !open);
        if (!open) this.searchInp.focus();
        else { this.searchInp.value = ''; this.search = ''; this.render(); }
    }

    /* --- CRUD --- */
    addTask() {
        const text = this.inp.value.trim();
        if (!text) return;
        const task = {
            id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            text,
            done: false,
            priority: this.priority,
            category: this.catSelect.value || '',
            dueDate: this.dueInp.value || null,
            reminder: this.remInp.value ? new Date(this.remInp.value).getTime() : null,
            reminded: false,
            note: this.noteInp.value.trim() || '',
            createdAt: Date.now()
        };
        this.tasks.unshift(task);
        this.save(); this.render(); this.resetForm();
        this.toast('✅ Task added');
    }

    toggleDone(id) {
        const t = this.tasks.find(x => x.id === id);
        if (t) {
            t.done = !t.done;
            this.save(); this.render();
            if (t.done) this.checkAllDone();
        }
    }

    deleteTask(id) {
        const el = this.list.querySelector(`[data-id="${id}"]`);
        const task = this.tasks.find(x => x.id === id);
        if (!task) return;
        this.deleted = { task: { ...task }, idx: this.tasks.indexOf(task) };
        clearTimeout(this.undoTimer);
        const remove = () => { this.tasks = this.tasks.filter(x => x.id !== id); this.save(); this.render(); };
        if (el) { el.classList.add('removing'); setTimeout(remove, 300); } else remove();
        this.undoBar.classList.add('show');
        this.undoTimer = setTimeout(() => { this.undoBar.classList.remove('show'); this.deleted = null; }, 5000);
    }

    undo() {
        if (!this.deleted) return;
        this.tasks.splice(this.deleted.idx, 0, this.deleted.task);
        this.save(); this.render();
        this.undoBar.classList.remove('show');
        clearTimeout(this.undoTimer);
        this.deleted = null;
        this.toast('↩️ Restored');
    }

    editTask(id) {
        const t = this.tasks.find(x => x.id === id);
        if (!t) return;
        const el = this.list.querySelector(`[data-id="${id}"] .task-name`);
        if (!el) return;
        el.contentEditable = true; el.focus();
        const r = document.createRange(); r.selectNodeContents(el);
        const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
        const done = () => {
            el.contentEditable = false;
            const v = el.textContent.trim();
            if (v && v !== t.text) { t.text = v; this.save(); } else el.textContent = t.text;
        };
        el.addEventListener('blur', done, { once: true });
        el.addEventListener('keydown', e => {
            if (e.key === 'Enter') { e.preventDefault(); el.blur(); }
            if (e.key === 'Escape') { el.textContent = t.text; el.blur(); }
        });
    }

    clearDone() {
        this.list.querySelectorAll('.task-item.done').forEach(el => el.classList.add('removing'));
        setTimeout(() => { this.tasks = this.tasks.filter(x => !x.done); this.save(); this.render(); }, 300);
    }

    /* --- Sort --- */
    sortTasks(list) {
        const copy = [...list];
        const prioVal = { high: 3, medium: 2, low: 1, none: 0 };
        switch (this.sortMode) {
            case 'oldest': copy.sort((a, b) => a.createdAt - b.createdAt); break;
            case 'priority': copy.sort((a, b) => prioVal[b.priority || 'none'] - prioVal[a.priority || 'none']); break;
            case 'alpha': copy.sort((a, b) => a.text.localeCompare(b.text)); break;
            case 'due': copy.sort((a, b) => {
                if (!a.dueDate && !b.dueDate) return 0;
                if (!a.dueDate) return 1; if (!b.dueDate) return -1;
                return new Date(a.dueDate) - new Date(b.dueDate);
            }); break;
            default: copy.sort((a, b) => b.createdAt - a.createdAt);
        }
        return copy;
    }

    /* --- Filter --- */
    setFilter(f) {
        this.filter = f;
        this.qa('.ftab').forEach(t => t.classList.toggle('active', t.dataset.f === f));
        this.fInd.dataset.pos = f === 'all' ? 0 : f === 'active' ? 1 : 2;
        this.render();
    }

    getVisible() {
        let list = this.tasks;
        if (this.filter === 'active') list = list.filter(x => !x.done);
        if (this.filter === 'completed') list = list.filter(x => x.done);
        if (this.category !== 'all') list = list.filter(x => x.category === this.category);
        if (this.search) list = list.filter(x => x.text.toLowerCase().includes(this.search) || (x.note && x.note.toLowerCase().includes(this.search)));
        return this.sortTasks(list);
    }

    /* --- Render --- */
    render() {
        const vis = this.getVisible();
        this.list.innerHTML = '';
        vis.forEach((t, i) => this.list.appendChild(this.buildEl(t, i)));
        this.updateStats();
        this.updateEmpty(vis.length);
        this.setupDrag();
    }

    buildEl(task, idx) {
        const li = document.createElement('li');
        li.className = `task-item${task.done ? ' done' : ''}`;
        li.dataset.id = task.id;
        li.dataset.priority = task.priority || 'none';
        li.style.animationDelay = `${idx * 0.025}s`;
        li.draggable = true;

        let meta = '';
        const now = Date.now();
        if (task.dueDate && !task.done) {
            const due = new Date(task.dueDate + 'T23:59:59').getTime();
            const over = now > due;
            meta += `<span class="badge ${over ? 'b-over' : 'b-due'}">📅 ${over ? 'Overdue · ' : 'Due '}${this.fmtD(task.dueDate)}</span>`;
        }
        if (task.reminder && !task.done) {
            const past = now > task.reminder;
            meta += `<span class="badge ${past ? 'b-over' : 'b-rem'}">${past ? '⏰ Reminder passed' : '🔔 ' + this.fmtDT(task.reminder)}</span>`;
        }
        if (task.category) {
            const icons = { personal: '🏠', work: '💼', study: '📚', health: '💪', other: '📌' };
            meta += `<span class="badge b-cat">${icons[task.category] || '📁'} ${task.category}</span>`;
        }

        li.innerHTML = `
            <label class="cbox"><input type="checkbox" ${task.done ? 'checked' : ''}><span class="cbox-vis"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span></label>
            <div class="task-body">
                <div class="task-name">${this.esc(task.text)}</div>
                ${task.note ? `<div class="task-note">${this.esc(task.note)}</div>` : ''}
                ${meta ? `<div class="task-meta">${meta}</div>` : ''}
            </div>
            <div class="task-acts">
                <button class="t-act edit" title="Edit"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                <button class="t-act del" title="Delete"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
            </div>`;

        li.querySelector('input[type="checkbox"]').addEventListener('change', () => this.toggleDone(task.id));
        li.querySelector('.del').addEventListener('click', () => this.deleteTask(task.id));
        li.querySelector('.edit').addEventListener('click', () => this.editTask(task.id));
        return li;
    }

    /* --- Drag & Drop --- */
    setupDrag() {
        const items = this.list.querySelectorAll('.task-item');
        items.forEach(item => {
            item.addEventListener('dragstart', () => { this.dragId = item.dataset.id; item.classList.add('dragging'); });
            item.addEventListener('dragend', () => { item.classList.remove('dragging'); this.qa('.drag-over').forEach(x => x.classList.remove('drag-over')); });
            item.addEventListener('dragover', e => { e.preventDefault(); item.classList.add('drag-over'); });
            item.addEventListener('dragleave', () => item.classList.remove('drag-over'));
            item.addEventListener('drop', e => {
                e.preventDefault();
                item.classList.remove('drag-over');
                const fromIdx = this.tasks.findIndex(t => t.id === this.dragId);
                const toIdx = this.tasks.findIndex(t => t.id === item.dataset.id);
                if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;
                const [moved] = this.tasks.splice(fromIdx, 1);
                this.tasks.splice(toIdx, 0, moved);
                this.save(); this.render();
            });
        });
    }

    /* --- Stats --- */
    updateStats() {
        const total = this.tasks.length;
        const done = this.tasks.filter(x => x.done).length;
        const active = total - done;
        const now = Date.now();
        const overdue = this.tasks.filter(x => !x.done && x.dueDate && now > new Date(x.dueDate + 'T23:59:59').getTime()).length;

        this.sTotal.textContent = total;
        this.sActive.textContent = active;
        this.sDone.textContent = done;
        this.sOverdue.textContent = overdue;
        this.overdueChip.style.display = overdue > 0 ? '' : 'none';

        const pct = total === 0 ? 0 : Math.round((done / total) * 100);
        const circ = 2 * Math.PI * 24;
        this.ring.style.strokeDashoffset = circ - (pct / 100) * circ;
        this.ringPct.textContent = pct + '%';
        this.footer.style.display = total > 0 ? '' : 'none';
    }

    updateEmpty(n) {
        if (n === 0) {
            this.empty.classList.add('show');
            if (this.search) { this.emptyH.textContent = 'No matches'; this.emptyP.textContent = 'Try a different search term'; }
            else if (this.filter === 'completed') { this.emptyH.textContent = 'No completed tasks'; this.emptyP.textContent = 'Check off tasks to see them here'; }
            else if (this.filter === 'active') { this.emptyH.textContent = 'All done! 🎉'; this.emptyP.textContent = "You've completed everything!"; }
            else { this.emptyH.textContent = 'No tasks yet'; this.emptyP.textContent = 'Type above to add your first task'; }
        } else this.empty.classList.remove('show');
    }

    /* --- Confetti --- */
    checkAllDone() {
        if (this.tasks.length > 0 && this.tasks.every(t => t.done)) {
            this.toast('🎉 All tasks completed!');
            this.fireConfetti();
        }
    }

    fireConfetti() {
        const c = this.confCanvas;
        const ctx = c.getContext('2d');
        c.width = window.innerWidth; c.height = window.innerHeight;
        const particles = [];
        const colors = ['#8b5cf6', '#f87171', '#34d399', '#fbbf24', '#60a5fa', '#f472b6'];
        for (let i = 0; i < 120; i++) {
            particles.push({
                x: Math.random() * c.width, y: -10 - Math.random() * 200,
                w: 6 + Math.random() * 6, h: 4 + Math.random() * 4,
                vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 4,
                rot: Math.random() * 360, rv: (Math.random() - 0.5) * 8,
                color: colors[Math.floor(Math.random() * colors.length)],
                life: 1
            });
        }
        const draw = () => {
            ctx.clearRect(0, 0, c.width, c.height);
            let alive = false;
            particles.forEach(p => {
                if (p.life <= 0) return;
                alive = true;
                p.x += p.vx; p.y += p.vy; p.vy += 0.1;
                p.rot += p.rv; p.life -= 0.005;
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot * Math.PI / 180);
                ctx.globalAlpha = p.life;
                ctx.fillStyle = p.color;
                ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
                ctx.restore();
            });
            if (alive) requestAnimationFrame(draw);
            else ctx.clearRect(0, 0, c.width, c.height);
        };
        requestAnimationFrame(draw);
    }

    /* --- Export --- */
    exportTasks() {
        if (this.tasks.length === 0) { this.toast('📋 No tasks to export'); return; }
        let text = '📋 TASKLY — Task Export\n' + '='.repeat(30) + '\n\n';
        this.tasks.forEach((t, i) => {
            text += `${t.done ? '✅' : '⬜'} ${i + 1}. ${t.text}\n`;
            if (t.priority !== 'none') text += `   Priority: ${t.priority}\n`;
            if (t.category) text += `   Category: ${t.category}\n`;
            if (t.dueDate) text += `   Due: ${t.dueDate}\n`;
            if (t.note) text += `   Note: ${t.note}\n`;
            text += '\n';
        });
        text += `\nTotal: ${this.tasks.length} | Done: ${this.tasks.filter(x => x.done).length} | Active: ${this.tasks.filter(x => !x.done).length}`;

        const blob = new Blob([text], { type: 'text/plain' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'taskly-export.txt';
        a.click();
        URL.revokeObjectURL(a.href);
        this.toast('📥 Tasks exported');
    }

    /* --- Reminders --- */
    startReminders() {
        setInterval(() => this.checkRem(), 10000);
        this.checkRem();
    }

    checkRem() {
        const now = Date.now();
        this.tasks.forEach(t => {
            if (t.reminder && !t.reminded && !t.done && now >= t.reminder) {
                t.reminded = true;
                this.save();
                this.fireReminder(t);
            }
        });
    }

    fireReminder(task) {
        this.remModalTxt.textContent = task.text;
        this.remModal.classList.add('show');
        this.playBeep();
        if ('Notification' in window) {
            if (Notification.permission === 'granted') {
                new Notification('Taskly Reminder', { body: task.text });
            } else if (Notification.permission === 'default') {
                Notification.requestPermission().then(p => {
                    if (p === 'granted') new Notification('Taskly Reminder', { body: task.text });
                });
            }
        }
    }

    playBeep() {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.connect(g); g.connect(ctx.destination);
            o.frequency.value = 880; o.type = 'sine';
            g.gain.setValueAtTime(0.3, ctx.currentTime);
            g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
            o.start(ctx.currentTime); o.stop(ctx.currentTime + 0.5);
        } catch (e) {}
    }

    /* --- Form Reset --- */
    resetForm() {
        this.inp.value = '';
        this.dueInp.value = ''; this.remInp.value = ''; this.noteInp.value = '';
        this.dueSec.style.display = 'none'; this.remSec.style.display = 'none'; this.noteSec.style.display = 'none';
        this.dueToggle.classList.remove('active'); this.remToggle.classList.remove('active');
        this.priority = 'none';
        this.qa('.prio-btn').forEach(b => b.classList.remove('sel'));
        this.q('.prio-btn[data-p="none"]').classList.add('sel');
        this.catSelect.value = '';
        this.inp.focus();
    }

    /* --- Toast --- */
    toast(msg, ms = 3000) {
        const t = document.createElement('div');
        t.className = 'toast'; t.textContent = msg;
        this.toastWrap.appendChild(t);
        setTimeout(() => { t.classList.add('out'); t.addEventListener('animationend', () => t.remove()); }, ms);
    }

    /* --- Helpers --- */
    esc(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
    fmtD(ds) {
        const d = new Date(ds + 'T00:00:00');
        const t = new Date(); t.setHours(0, 0, 0, 0);
        const tm = new Date(t); tm.setDate(tm.getDate() + 1);
        if (d.getTime() === t.getTime()) return 'Today';
        if (d.getTime() === tm.getTime()) return 'Tomorrow';
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
    fmtDT(ts) {
        const d = new Date(ts);
        const today = d.toDateString() === new Date().toDateString();
        const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        return today ? 'Today ' + time : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' + time;
    }
    toISO(d) { const o = d.getTimezoneOffset(); return new Date(d.getTime() - o * 60000).toISOString().slice(0, 16); }
}

document.addEventListener('DOMContentLoaded', () => new Taskly());
