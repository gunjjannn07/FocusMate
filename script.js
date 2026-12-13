(() => {
    'use strict';

    const STORAGE_KEY = 'focusmate.tasks.v1';
    const navLinks = [...document.querySelectorAll('.nav-link[data-page]')];
    const pages = [...document.querySelectorAll('.page')];
    const pageHeading = document.getElementById('page-heading');
    const dateElement = document.getElementById('current-date');
    const taskForm = document.getElementById('task-form');
    const taskInput = document.getElementById('task-input');
    const taskPriority = document.getElementById('task-priority');
    const taskDate = document.getElementById('task-date');
    const taskList = document.getElementById('task-list');
    const timerDisplay = document.getElementById('timer');
    const timerMessage = document.getElementById('timer-message');

    const headings = {
        dashboard: 'Your Dashboard',
        tasks: 'My Tasks',
        focus: 'Focus Room',
        progress: 'My Progress',
        motivation: 'A Little Motivation'
    };

    const messages = {
        focus: 'One thing at a time. You\'ve got this.',
        short: 'Take a breath. You\'re doing well.',
        long: 'Enjoy a longer rest. You earned it.'
    };

    let tasks = loadTasks();
    let editingTaskId = null;
    let timerDuration = 25 * 60;
    let timerRemaining = timerDuration;
    let timerDeadline = null;
    let timerInterval = null;
    let timerMode = 'focus';
    let timerAudioContext = null;

    function loadTasks() {
        try {
            const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
            return Array.isArray(saved) ? saved.filter(task =>
                task && typeof task.id === 'string' && typeof task.title === 'string'
            ) : [];
        } catch (error) {
            console.warn('FocusMate could not read saved tasks.', error);
            return [];
        }
    }

    function saveTasks() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
        } catch (error) {
            console.warn('FocusMate could not save tasks in this browser.', error);
        }
    }

    function localDateString(date = new Date()) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    function showPage(pageId) {
        if (!headings[pageId]) return;
        pages.forEach(page => page.classList.toggle('active', page.id === pageId));
        navLinks.forEach(link => {
            const active = link.dataset.page === pageId;
            link.classList.toggle('active', active);
            if (active) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        });
        pageHeading.textContent = headings[pageId];
        history.replaceState(null, '', `#${pageId}`);
    }

    function updateDate() {
        dateElement.textContent = new Intl.DateTimeFormat(undefined, {
            weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
        }).format(new Date());
    }

    function createTaskElement(task) {
        const item = document.createElement('article');
        item.className = `task-item${task.completed ? ' completed' : ''}`;
        item.dataset.id = task.id;

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = Boolean(task.completed);
        checkbox.setAttribute('aria-label', `${task.completed ? 'Mark incomplete' : 'Complete'}: ${task.title}`);
        checkbox.dataset.action = 'toggle';

        const info = document.createElement('div');
        info.className = 'task-info';
        const title = document.createElement('div');
        title.className = 'task-title';
        title.textContent = task.title;
        const dueDate = document.createElement('div');
        dueDate.className = 'task-date';
        const parsedDate = new Date(`${task.date}T00:00:00`);
        dueDate.textContent = Number.isNaN(parsedDate.getTime())
            ? 'No due date'
            : `Due ${new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(parsedDate)}`;
        info.append(title, dueDate);

        const priority = document.createElement('span');
        const safePriority = ['Low', 'Medium', 'High'].includes(task.priority) ? task.priority : 'Medium';
        priority.className = `priority ${safePriority}`;
        priority.textContent = safePriority;

        const actions = document.createElement('div');
        actions.className = 'task-actions';
        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.dataset.action = 'edit';
        editButton.textContent = 'Edit';
        editButton.setAttribute('aria-label', `Edit ${task.title}`);
        const deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.dataset.action = 'delete';
        deleteButton.textContent = 'Delete';
        deleteButton.setAttribute('aria-label', `Delete ${task.title}`);
        actions.append(editButton, deleteButton);

        item.append(checkbox, info, priority, actions);
        return item;
    }

    function updateDashboard() {
        const total = tasks.length;
        const completed = tasks.filter(task => task.completed).length;
        const pending = total - completed;
        const percent = total ? Math.round((completed / total) * 100) : 0;

        document.getElementById('total-tasks').textContent = total;
        document.getElementById('completed-tasks').textContent = completed;
        document.getElementById('pending-tasks').textContent = pending;
        document.getElementById('productivity').textContent = `${percent}%`;
        document.getElementById('dashboard-progress').style.width = `${percent}%`;
        document.getElementById('dashboard-progress-text').textContent = `${percent}% completed`;
        document.getElementById('all-count').textContent = total;
        document.getElementById('done-count').textContent = completed;
        document.getElementById('remaining-count').textContent = pending;
        document.getElementById('progress-total').textContent = total;
        document.getElementById('progress-completed').textContent = completed;
        document.getElementById('progress-pending').textContent = pending;
        document.getElementById('progress-percentage').textContent = `${percent}%`;
        document.getElementById('progress-circle').style.background =
            `conic-gradient(#8065bd ${percent * 3.6}deg, #eee9f3 ${percent * 3.6}deg)`;
        document.getElementById('progress-message').textContent = total === 0
            ? 'Your journey starts here.'
            : percent === 100 ? 'Wonderful work. You did it!' : 'Every step forward counts.';
    }

    function renderTasks() {
        taskList.replaceChildren();
        if (!tasks.length) {
            const empty = document.createElement('div');
            empty.className = 'empty-state';
            const sparkle = document.createElement('span');
            sparkle.textContent = '✦';
            const title = document.createElement('h3');
            title.textContent = 'Your list is waiting!';
            const text = document.createElement('p');
            text.textContent = 'Add your first task and make today count.';
            empty.append(sparkle, title, text);
            taskList.append(empty);
        } else {
            tasks.slice().sort((a, b) => Number(a.completed) - Number(b.completed)
                || (a.date || '').localeCompare(b.date || '')
                || a.createdAt - b.createdAt)
                .forEach(task => taskList.append(createTaskElement(task)));
        }
        updateDashboard();
    }

    function openTaskForm(task = null) {
        editingTaskId = task ? task.id : null;
        taskForm.classList.remove('hidden');
        taskInput.value = task ? task.title : '';
        taskPriority.value = task ? task.priority : 'Medium';
        taskDate.value = task ? task.date : localDateString();
        document.getElementById('save-task-btn').textContent = task ? 'Update task' : 'Save task';
        taskInput.focus();
    }

    function closeTaskForm() {
        taskForm.reset();
        taskForm.classList.add('hidden');
        editingTaskId = null;
        document.getElementById('save-task-btn').textContent = 'Save task';
    }

    function handleTaskAction(event) {
        const control = event.target.closest('[data-action]');
        const item = control && control.closest('.task-item');
        if (!control || !item) return;
        const task = tasks.find(entry => entry.id === item.dataset.id);
        if (!task) return;

        if (control.dataset.action === 'toggle') task.completed = control.checked;
        if (control.dataset.action === 'edit') openTaskForm(task);
        if (control.dataset.action === 'delete') {
            tasks = tasks.filter(entry => entry.id !== task.id);
            if (editingTaskId === task.id) closeTaskForm();
        }
        saveTasks();
        renderTasks();
    }

    function formatTimer(seconds) {
        const minutes = Math.floor(seconds / 60);
        const remainder = seconds % 60;
        return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
    }

    function paintTimer() {
        timerDisplay.textContent = formatTimer(timerRemaining);
    }

    function stopTimer() {
        if (timerInterval !== null) window.clearInterval(timerInterval);
        timerInterval = null;
        timerDeadline = null;
    }

    function requestTimerNotifications() {
        if (!('Notification' in window) || Notification.permission !== 'default') return;
        Notification.requestPermission().catch(() => {
            // The timer still works if this browser does not allow notifications.
        });
    }

    function notifyTimerFinished() {
        const focusFinished = timerMode === 'focus';
        const title = focusFinished ? 'Focus time is up' : 'Break time is over';
        const body = focusFinished
            ? 'Focus time is up! Nice work. Take a short break, then come back refreshed.'
            : 'Break time is up. Take a breath and get back to work—you have got this!';

        timerMessage.textContent = body;
        const oldReminder = document.getElementById('timer-reminder');
        if (oldReminder) {
            window.clearTimeout(oldReminder.dismissTimer);
            oldReminder.remove();
        }

        const reminder = document.createElement('aside');
        reminder.id = 'timer-reminder';
        reminder.className = `timer-reminder ${focusFinished ? 'focus-finished' : 'break-finished'}`;
        reminder.setAttribute('role', 'status');
        reminder.setAttribute('aria-live', 'polite');

        const icon = document.createElement('span');
        icon.className = 'timer-reminder-icon';
        icon.textContent = focusFinished ? '✦' : '☕';
        icon.setAttribute('aria-hidden', 'true');

        const content = document.createElement('div');
        content.className = 'timer-reminder-content';
        const label = document.createElement('span');
        label.className = 'timer-reminder-label';
        label.textContent = 'FOCUSMATE · A GENTLE REMINDER';
        const heading = document.createElement('h2');
        heading.textContent = title;
        const reminderText = document.createElement('p');
        reminderText.textContent = body;
        content.append(label, heading, reminderText);

        const closeButton = document.createElement('button');
        closeButton.type = 'button';
        closeButton.className = 'timer-reminder-close';
        closeButton.setAttribute('aria-label', 'Dismiss reminder');
        closeButton.textContent = '×';
        closeButton.addEventListener('click', () => reminder.remove());

        reminder.append(icon, content, closeButton);
        document.body.append(reminder);
        reminder.dismissTimer = window.setTimeout(() => {
            reminder.classList.add('timer-reminder-leaving');
            window.setTimeout(() => reminder.remove(), 300);
        }, 12000);

        if ('Notification' in window && Notification.permission === 'granted') {
            try {
                new Notification(`✦ ${title}`, {
    body,
    icon: "focusmate-icon.svg",
    badge: "focusmate-icon.svg",
    tag: `focusmate-timer-${Date.now()}`,
    renotify: true
});

            } catch (error) {
                console.warn('FocusMate could not show a browser notification.', error);
            }
        }
        playTimerChime();
    }

    function prepareTimerAudio() {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        try {
            if (!timerAudioContext) timerAudioContext = new AudioContextClass();
            if (timerAudioContext.state === 'suspended') timerAudioContext.resume();
        } catch (error) {
            console.warn('FocusMate could not enable timer sound.', error);
        }
    }

    function playTimerChime() {
        if (!timerAudioContext || timerAudioContext.state !== 'running') return;
        const startAt = timerAudioContext.currentTime;
        [0, 0.4].forEach((offset, index) => {
            const oscillator = timerAudioContext.createOscillator();
            const volume = timerAudioContext.createGain();
            const noteStart = startAt + offset;
            oscillator.type = 'sine';
            oscillator.frequency.value = [659, 880][index];
            volume.gain.setValueAtTime(0.0001, noteStart);
            volume.gain.exponentialRampToValueAtTime(0.055, noteStart + 0.05);
            volume.gain.exponentialRampToValueAtTime(0.0001, noteStart + 0.38);
            oscillator.connect(volume);
            volume.connect(timerAudioContext.destination);
            oscillator.start(noteStart);
            oscillator.stop(noteStart + 0.4);
        });
    }

    function tickTimer() {
        timerRemaining = Math.max(0, Math.ceil((timerDeadline - Date.now()) / 1000));
        paintTimer();
        if (timerRemaining === 0) {
            stopTimer();
            notifyTimerFinished();
            document.getElementById('start-timer').textContent = 'Start again';
        }
    }

    function startTimer() {
        if (timerInterval !== null) return;
        requestTimerNotifications();
        prepareTimerAudio();
        if (timerRemaining === 0) timerRemaining = timerDuration;
        timerDeadline = Date.now() + timerRemaining * 1000;
        timerMessage.textContent = 'You are doing great. Keep going.';
        document.getElementById('start-timer').textContent = 'Resume session';
        tickTimer();
        timerInterval = window.setInterval(tickTimer, 250);
    }

    function setTimerMode(button) {
        stopTimer();
        timerMode = Number(button.dataset.minutes) === 25 ? 'focus'
            : Number(button.dataset.minutes) === 5 ? 'short' : 'long';
        timerDuration = Number(button.dataset.minutes) * 60;
        timerRemaining = timerDuration;
        document.querySelectorAll('.mode-btn').forEach(mode => mode.classList.toggle('active', mode === button));
        timerMessage.textContent = messages[timerMode];
        document.getElementById('start-timer').textContent = 'Start session';
        paintTimer();
    }

    navLinks.forEach(link => link.addEventListener('click', () => showPage(link.dataset.page)));
    document.querySelectorAll('[data-go]').forEach(button => button.addEventListener('click', () => showPage(button.dataset.go)));
    document.getElementById('add-task-btn').addEventListener('click', () => openTaskForm());
    document.getElementById('cancel-task-btn').addEventListener('click', closeTaskForm);
    taskForm.addEventListener('submit', event => {
        event.preventDefault();
        const title = taskInput.value.trim();
        if (!title) {
            taskInput.focus();
            return;
        }
        if (editingTaskId) {
            const task = tasks.find(entry => entry.id === editingTaskId);
            if (task) Object.assign(task, { title, priority: taskPriority.value, date: taskDate.value });
        } else {
            tasks.push({
                id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
                title,
                priority: taskPriority.value,
                date: taskDate.value,
                completed: false,
                createdAt: Date.now()
            });
        }
        saveTasks();
        renderTasks();
        closeTaskForm();
    });
    taskList.addEventListener('click', handleTaskAction);
    taskList.addEventListener('change', event => {
        if (event.target.matches('[data-action="toggle"]')) handleTaskAction(event);
    });

    document.querySelectorAll('.mode-btn').forEach(button => button.addEventListener('click', () => setTimerMode(button)));
    document.getElementById('start-timer').addEventListener('click', startTimer);
    document.getElementById('pause-timer').addEventListener('click', () => {
        if (timerInterval === null) return;
        tickTimer();
        if (timerRemaining > 0) {
            stopTimer();
            timerMessage.textContent = 'Session paused. Resume when you are ready.';
            document.getElementById('start-timer').textContent = 'Resume session';
        }
    });
    document.getElementById('reset-timer').addEventListener('click', () => {
        stopTimer();
        timerRemaining = timerDuration;
        timerMessage.textContent = messages[timerMode];
        document.getElementById('start-timer').textContent = 'Start session';
        paintTimer();
    });

    updateDate();
    renderTasks();
    paintTimer();
    const initialPage = location.hash.slice(1);
    showPage(headings[initialPage] ? initialPage : 'dashboard');
})();
