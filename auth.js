(() => {
    'use strict';

    const ACCOUNTS_KEY = 'focusmate.demo.accounts.v1';
    const SESSION_KEY = 'focusmate.demo.session.v1';
    const authScreen = document.getElementById('auth-screen');
    const app = document.getElementById('app-container');
    const loginForm = document.getElementById('login-form');
    const signupForm = document.getElementById('signup-form');
    const message = document.getElementById('auth-message');
    const title = document.getElementById('auth-title');

    function readAccounts() {
        try {
            const accounts = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || '[]');
            return Array.isArray(accounts) ? accounts : [];
        } catch {
            return [];
        }
    }

    function setMessage(text, success = false) {
        message.textContent = text;
        message.classList.toggle('success', success);
    }

    function showForm(formName, feedback = '') {
        const signingUp = formName === 'signup';
        loginForm.classList.toggle('hidden', signingUp);
        signupForm.classList.toggle('hidden', !signingUp);
        document.getElementById('show-login').classList.toggle('active', !signingUp);
        document.getElementById('show-login').setAttribute('aria-selected', String(!signingUp));
        document.getElementById('show-signup').classList.toggle('active', signingUp);
        document.getElementById('show-signup').setAttribute('aria-selected', String(signingUp));
        title.textContent = signingUp ? 'Create your account' : 'Welcome back';
        document.querySelector('.auth-subtitle').textContent = signingUp
            ? 'A fresh start for your plans and progress.'
            : 'Sign in to pick up where you left off.';
        setMessage(feedback, Boolean(feedback));
    }

    function enterDashboard(account) {
        localStorage.setItem(SESSION_KEY, account.email);
        authScreen.classList.add('hidden');
        app.classList.remove('hidden');
        document.getElementById('welcome-name').textContent = `Hi, ${account.name}`;
        document.getElementById('user-initial').textContent = (account.name.trim()[0] || 'S').toUpperCase();
    }

    document.getElementById('show-login').addEventListener('click', () => showForm('login'));
    document.getElementById('show-signup').addEventListener('click', () => showForm('signup'));

    signupForm.addEventListener('submit', event => {
        event.preventDefault();
        const name = document.getElementById('signup-name').value.trim();
        const email = document.getElementById('signup-email').value.trim().toLowerCase();
        const password = document.getElementById('signup-password').value;
        const accounts = readAccounts();

        if (accounts.some(account => account.email === email)) {
            setMessage('An account with this email already exists. Sign in instead.');
            return;
        }

        const account = { name, email, password };
        accounts.push(account);
        try {
            localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
        } catch {
            setMessage('This browser could not save your demo account. Check its storage settings.');
            return;
        }
        signupForm.reset();
        showForm('login', 'Account created. Sign in with your new details.');
        document.getElementById('login-email').value = email;
        document.getElementById('login-password').focus();
    });

    loginForm.addEventListener('submit', event => {
        event.preventDefault();
        const email = document.getElementById('login-email').value.trim().toLowerCase();
        const password = document.getElementById('login-password').value;
        const account = readAccounts().find(item => item.email === email && item.password === password);
        if (!account) {
            setMessage('Those details did not match an account in this browser.');
            return;
        }
        loginForm.reset();
        setMessage('');
        enterDashboard(account);
    });

    document.getElementById('sign-out-btn').addEventListener('click', () => {
        localStorage.removeItem(SESSION_KEY);
        app.classList.add('hidden');
        authScreen.classList.remove('hidden');
        showForm('login', 'You have signed out.');
    });

    const savedEmail = localStorage.getItem(SESSION_KEY);
    const savedAccount = readAccounts().find(account => account.email === savedEmail);
    if (savedAccount) enterDashboard(savedAccount);
    else showForm('login');
})();
