/**
 * Subnetify - Main Application Script
 * Handles core functionality, theme switching, and API integration
 */

// Global state
let currentUser = null;
let authToken = null;

// Initialize application
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initAuth();
    initSidebar();
    initTooltips();
    loadUserData();
});

/**
 * Theme Management
 */
function initTheme() {
    const savedTheme = localStorage.getItem('subnetify-theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    
    // Theme toggle button
    const themeToggle = document.getElementById('themeToggle');
    if (themeToggle) {
        themeToggle.addEventListener('click', toggleTheme);
    }
}

function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('subnetify-theme', newTheme);
    
    // Update API preference if logged in
    if (authToken) {
        fetch('/api/profile/theme', {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ theme: newTheme })
        }).catch(console.error);
    }
}

/**
 * Authentication Management
 */
function initAuth() {
    authToken = localStorage.getItem('subnetify-token');
    
    if (authToken) {
        verifyToken();
    }
    
    // Login form handler
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);
    }
    
    // Register form handler
    const registerForm = document.getElementById('registerForm');
    if (registerForm) {
        registerForm.addEventListener('submit', handleRegister);
    }
    
    // Logout button
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', handleLogout);
    }
}

async function handleLogin(e) {
    e.preventDefault();
    showLoading();
    
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    
    try {
        const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        
        const data = await response.json();
        
        if (data.success) {
            authToken = data.token;
            currentUser = data.user;
            localStorage.setItem('subnetify-token', authToken);
            localStorage.setItem('subnetify-user', JSON.stringify(currentUser));
            
            showToast('Login successful!', 'success');
            setTimeout(() => {
                window.location.href = '/dashboard';
            }, 1000);
        } else {
            showToast(data.message, 'error');
        }
    } catch (error) {
        showToast('Login failed. Please try again.', 'error');
    } finally {
        hideLoading();
    }
}

async function handleRegister(e) {
    e.preventDefault();
    showLoading();
    
    const username = document.getElementById('username').value;
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    const confirmPassword = document.getElementById('confirmPassword').value;
    
    if (password !== confirmPassword) {
        showToast('Passwords do not match', 'error');
        hideLoading();
        return;
    }
    
    try {
        const response = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, email, password })
        });
        
        const data = await response.json();
        
        if (data.success) {
            authToken = data.token;
            currentUser = data.user;
            localStorage.setItem('subnetify-token', authToken);
            localStorage.setItem('subnetify-user', JSON.stringify(currentUser));
            
            showToast('Registration successful!', 'success');
            setTimeout(() => {
                window.location.href = '/dashboard';
            }, 1000);
        } else {
            showToast(data.message, 'error');
        }
    } catch (error) {
        showToast('Registration failed. Please try again.', 'error');
    } finally {
        hideLoading();
    }
}

async function handleLogout() {
    try {
        if (authToken) {
            await fetch('/api/auth/logout', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${authToken}` }
            });
        }
    } catch (error) {
        console.error('Logout error:', error);
    } finally {
        localStorage.removeItem('subnetify-token');
        localStorage.removeItem('subnetify-user');
        window.location.href = '/';
    }
}

async function verifyToken() {
    try {
        const response = await fetch('/api/auth/verify', {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        const data = await response.json();
        
        if (data.success) {
            currentUser = data.user;
            localStorage.setItem('subnetify-user', JSON.stringify(currentUser));
        } else {
            throw new Error('Invalid token');
        }
    } catch (error) {
        localStorage.removeItem('subnetify-token');
        localStorage.removeItem('subnetify-user');
        authToken = null;
        currentUser = null;
    }
}

/**
 * Subnet Calculator Functions
 */
async function calculateSubnet() {
    const ipAddress = document.getElementById('ipAddress')?.value;
    const cidr = document.getElementById('cidr')?.value;
    
    if (!ipAddress || !cidr) {
        showToast('Please enter IP address and CIDR', 'warning');
        return;
    }
    
    showLoading();
    
    try {
        const response = await fetch('/api/subnet/calculate', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ ipAddress, cidr })
        });
        
        const data = await response.json();
        
        if (data.success) {
            displaySubnetResults(data.result);
            saveToHistory('subnet', data.result);
        } else {
            showToast(data.message, 'error');
        }
    } catch (error) {
        showToast('Calculation failed', 'error');
    } finally {
        hideLoading();
    }
}

function displaySubnetResults(result) {
    const resultsDiv = document.getElementById('subnetResults');
    if (!resultsDiv) return;
    
    resultsDiv.innerHTML = `
        <div class="card animate-in">
            <h3>Network Information</h3>
            <div class="grid">
                <div class="result-item">
                    <strong>Network Address:</strong>
                    <span class="copyable" onclick="copyToClipboard('${result.network_address}')">${result.network_address}</span>
                </div>
                <div class="result-item">
                    <strong>Broadcast Address:</strong>
                    <span class="copyable" onclick="copyToClipboard('${result.broadcast_address}')">${result.broadcast_address}</span>
                </div>
                <div class="result-item">
                    <strong>Subnet Mask:</strong>
                    <span class="copyable" onclick="copyToClipboard('${result.subnet_mask}')">${result.subnet_mask}</span>
                </div>
                <div class="result-item">
                    <strong>Wildcard Mask:</strong>
                    <span class="copyable" onclick="copyToClipboard('${result.wildcard_mask}')">${result.wildcard_mask}</span>
                </div>
                <div class="result-item">
                    <strong>First Host:</strong>
                    <span class="copyable" onclick="copyToClipboard('${result.first_host}')">${result.first_host}</span>
                </div>
                <div class="result-item">
                    <strong>Last Host:</strong>
                    <span class="copyable" onclick="copyToClipboard('${result.last_host}')">${result.last_host}</span>
                </div>
                <div class="result-item">
                    <strong>Total Hosts:</strong>
                    ${result.total_hosts.toLocaleString()}
                </div>
                <div class="result-item">
                    <strong>Usable Hosts:</strong>
                    ${result.usable_hosts.toLocaleString()}
                </div>
                <div class="result-item">
                    <strong>IP Class:</strong>
                    ${result.ip_class}
                </div>
                <div class="result-item">
                    <strong>Private IP:</strong>
                    ${result.is_private ? 'Yes' : 'No'}
                </div>
            </div>
            <div class="binary-view">
                <h4>Binary Representation</h4>
                <div class="binary-ip">IP: ${result.binary_ip}</div>
                <div class="binary-mask">Mask: ${result.binary_mask}</div>
            </div>
        </div>
    `;
}

/**
 * Number System Converter
 */
function convertNumber() {
    const inputValue = document.getElementById('inputValue')?.value;
    const inputBase = document.getElementById('inputBase')?.value;
    const outputBase = document.getElementById('outputBase')?.value;
    
    if (!inputValue) {
        showToast('Please enter a value to convert', 'warning');
        return;
    }
    
    try {
        let decimalValue;
        
        // Convert from input base to decimal
        switch(inputBase) {
            case 'binary':
                decimalValue = parseInt(inputValue, 2);
                break;
            case 'decimal':
                decimalValue = parseInt(inputValue, 10);
                break;
            case 'hexadecimal':
                decimalValue = parseInt(inputValue, 16);
                break;
            case 'octal':
                decimalValue = parseInt(inputValue, 8);
                break;
        }
        
        if (isNaN(decimalValue)) {
            showToast('Invalid input for selected base', 'error');
            return;
        }
        
        // Convert from decimal to output base
        let outputValue;
        switch(outputBase) {
            case 'binary':
                outputValue = decimalValue.toString(2);
                break;
            case 'decimal':
                outputValue = decimalValue.toString(10);
                break;
            case 'hexadecimal':
                outputValue = decimalValue.toString(16).toUpperCase();
                break;
            case 'octal':
                outputValue = decimalValue.toString(8);
                break;
        }
        
        // Display result
        const resultDiv = document.getElementById('conversionResult');
        if (resultDiv) {
            resultDiv.innerHTML = `
                <div class="result-display">
                    <strong>Result:</strong>
                    <span class="copyable" onclick="copyToClipboard('${outputValue}')">${outputValue}</span>
                </div>
            `;
        }
        
        // Save to history if logged in
        if (authToken) {
            saveToHistory('conversion', {
                input: inputValue,
                inputBase: inputBase,
                output: outputValue,
                outputBase: outputBase
            });
        }
        
    } catch (error) {
        showToast('Conversion failed', 'error');
    }
}

/**
 * Programmer Calculator
 */
class Calculator {
    constructor() {
        this.currentValue = '0';
        this.previousValue = null;
        this.operation = null;
        this.mode = 'standard'; // standard, scientific, programmer
        this.base = 10; // 2, 8, 10, 16
        this.history = [];
        
        this.init();
    }
    
    init() {
        this.updateDisplay();
        this.bindEvents();
    }
    
    bindEvents() {
        // Number buttons
        document.querySelectorAll('.num-btn').forEach(btn => {
            btn.addEventListener('click', () => this.appendNumber(btn.dataset.num));
        });
        
        // Operation buttons
        document.querySelectorAll('.op-btn').forEach(btn => {
            btn.addEventListener('click', () => this.setOperation(btn.dataset.op));
        });
        
        // Equals button
        const equalsBtn = document.getElementById('equalsBtn');
        if (equalsBtn) {
            equalsBtn.addEventListener('click', () => this.calculate());
        }
        
        // Clear button
        const clearBtn = document.getElementById('clearBtn');
        if (clearBtn) {
            clearBtn.addEventListener('click', () => this.clear());
        }
        
        // Mode switcher
        const modeSelect = document.getElementById('calculatorMode');
        if (modeSelect) {
            modeSelect.addEventListener('change', (e) => this.setMode(e.target.value));
        }
        
        // Keyboard support
        document.addEventListener('keydown', (e) => this.handleKeyboard(e));
    }
    
    appendNumber(num) {
        if (this.currentValue === '0' && num !== '.') {
            this.currentValue = num;
        } else {
            this.currentValue += num;
        }
        this.updateDisplay();
    }
    
    setOperation(op) {
        if (this.previousValue !== null) {
            this.calculate();
        }
        this.operation = op;
        this.previousValue = this.parseValue(this.currentValue);
        this.currentValue = '0';
    }
    
    calculate() {
        if (this.previousValue === null || this.operation === null) return;
        
        const prev = this.previousValue;
        const current = this.parseValue(this.currentValue);
        let result;
        
        switch(this.operation) {
            case '+':
                result = prev + current;
                break;
            case '-':
                result = prev - current;
                break;
            case '*':
                result = prev * current;
                break;
            case '/':
                result = prev / current;
                break;
            case '%':
                result = prev % current;
                break;
            case '&':
                result = prev & current;
                break;
            case '|':
                result = prev | current;
                break;
            case '^':
                result = prev ^ current;
                break;
            case '<<':
                result = prev << current;
                break;
            case '>>':
                result = prev >> current;
                break;
            default:
                return;
        }
        
        // Format result based on base
        if (this.base !== 10) {
            result = result.toString(this.base).toUpperCase();
        }
        
        // Save to history
        const expression = `${this.formatValue(prev)} ${this.operation} ${this.formatValue(current)} = ${result}`;
        this.addToHistory(expression);
        
        this.currentValue = result.toString();
        this.previousValue = null;
        this.operation = null;
        this.updateDisplay();
        
        // Save to backend if logged in
        if (authToken) {
            this.saveCalculation(expression);
        }
    }
    
    parseValue(value) {
        if (this.base === 10) return parseFloat(value);
        return parseInt(value, this.base);
    }
    
    formatValue(value) {
        if (this.base === 10) return value.toString();
        return value.toString(this.base).toUpperCase();
    }
    
    updateDisplay() {
        const display = document.getElementById('calculatorDisplay');
        if (display) {
            display.value = this.currentValue;
        }
    }
    
    clear() {
        this.currentValue = '0';
        this.previousValue = null;
        this.operation = null;
        this.updateDisplay();
    }
    
    setMode(mode) {
        this.mode = mode;
        if (mode === 'programmer') {
            this.showProgrammerKeys();
        } else if (mode === 'scientific') {
            this.showScientificKeys();
        } else {
            this.showStandardKeys();
        }
    }
    
    setBase(base) {
        this.base = base;
        // Convert current value to new base
        const decimalValue = this.parseValue(this.currentValue);
        this.currentValue = decimalValue.toString(base).toUpperCase();
        this.updateDisplay();
    }
    
    showProgrammerKeys() {
        // Show bitwise operation buttons
        document.querySelectorAll('.bitwise-btn').forEach(btn => {
            btn.style.display = 'inline-block';
        });
    }
    
    showScientificKeys() {
        // Show scientific function buttons
        document.querySelectorAll('.scientific-btn').forEach(btn => {
            btn.style.display = 'inline-block';
        });
    }
    
    showStandardKeys() {
        document.querySelectorAll('.bitwise-btn, .scientific-btn').forEach(btn => {
            btn.style.display = 'none';
        });
    }
    
    addToHistory(entry) {
        this.history.unshift(entry);
        if (this.history.length > 50) this.history.pop();
        this.updateHistoryDisplay();
    }
    
    updateHistoryDisplay() {
        const historyDiv = document.getElementById('calculatorHistory');
        if (historyDiv) {
            historyDiv.innerHTML = this.history.map(entry => 
                `<div class="history-item">${entry}</div>`
            ).join('');
        }
    }
    
    async saveCalculation(expression) {
        try {
            await fetch('/api/calculator/save', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ expression })
            });
        } catch (error) {
            console.error('Failed to save calculation:', error);
        }
    }
    
    handleKeyboard(e) {
        const key = e.key;
        if (/[0-9]/.test(key)) {
            this.appendNumber(key);
        } else if (key === '+' || key === '-' || key === '*' || key === '/') {
            this.setOperation(key);
        } else if (key === 'Enter' || key === '=') {
            this.calculate();
        } else if (key === 'Escape') {
            this.clear();
        }
    }
}

// Initialize calculator when on calculator page
if (document.getElementById('calculatorApp')) {
    const calculator = new Calculator();
}

/**
 * Network Tools
 */
async function dnsLookup() {
    const domain = document.getElementById('domainName')?.value;
    if (!domain) {
        showToast('Please enter a domain name', 'warning');
        return;
    }
    
    showLoading();
    
    try {
        const response = await fetch(`/api/tools/dns-lookup?domain=${encodeURIComponent(domain)}`);
        const data = await response.json();
        
        if (data.success) {
            displayDNSResults(data.result);
        } else {
            showToast(data.message, 'error');
        }
    } catch (error) {
        showToast('DNS lookup failed', 'error');
    } finally {
        hideLoading();
    }
}

function displayDNSResults(result) {
    const resultsDiv = document.getElementById('dnsResults');
    if (!resultsDiv) return;
    
    resultsDiv.innerHTML = `
        <div class="card">
            <h3>DNS Records for ${result.domain}</h3>
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr><th>Type</th><th>Value</th></tr>
                    </thead>
                    <tbody>
                        ${result.records.map(record => `
                            <tr>
                                <td>${record.type}</td>
                                <td class="copyable" onclick="copyToClipboard('${record.value}')">${record.value}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

/**
 * Utility Functions
 */
function showToast(message, type = 'info') {
    const toastContainer = document.getElementById('toastContainer') || createToastContainer();
    
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
        <div class="toast-content">
            <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'}"></i>
            <span>${message}</span>
        </div>
    `;
    
    toastContainer.appendChild(toast);
    
    setTimeout(() => {
        toast.remove();
    }, 3000);
}

function createToastContainer() {
    const container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container';
    document.body.appendChild(container);
    return container;
}

function showLoading() {
    const loader = document.getElementById('globalLoader') || createLoader();
    loader.style.display = 'flex';
}

function hideLoading() {
    const loader = document.getElementById('globalLoader');
    if (loader) loader.style.display = 'none';
}

function createLoader() {
    const loader = document.createElement('div');
    loader.id = 'globalLoader';
    loader.className = 'global-loader';
    loader.innerHTML = '<div class="spinner"></div>';
    loader.style.display = 'none';
    document.body.appendChild(loader);
    return loader;
}

function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        showToast('Copied to clipboard!', 'success');
    }).catch(() => {
        showToast('Failed to copy', 'error');
    });
}

async function saveToHistory(type, data) {
    if (!authToken) return;
    
    try {
        await fetch('/api/history/save', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ type, data })
        });
    } catch (error) {
        console.error('Failed to save history:', error);
    }
}

function loadUserData() {
    const savedUser = localStorage.getItem('subnetify-user');
    if (savedUser) {
        currentUser = JSON.parse(savedUser);
        updateUserInterface();
    }
}

function updateUserInterface() {
    // Update user info in UI
    const userNameElements = document.querySelectorAll('.user-name');
    userNameElements.forEach(el => {
        el.textContent = currentUser?.full_name || currentUser?.username;
    });
    
    const userAvatarElements = document.querySelectorAll('.user-avatar');
    userAvatarElements.forEach(el => {
        if (currentUser?.avatar_url) {
            el.src = currentUser.avatar_url;
        } else {
            el.textContent = (currentUser?.username?.[0] || 'U').toUpperCase();
        }
    });
}

function initSidebar() {
    const sidebarToggle = document.getElementById('sidebarToggle');
    const sidebar = document.querySelector('.sidebar');
    
    if (sidebarToggle && sidebar) {
        sidebarToggle.addEventListener('click', () => {
            sidebar.classList.toggle('active');
        });
    }
    
    // Set active nav link
    const currentPath = window.location.pathname;
    document.querySelectorAll('.nav-link').forEach(link => {
        if (link.getAttribute('href') === currentPath) {
            link.classList.add('active');
        }
    });
}
// Global user object
let currentUser = null;

// Load user data from server
async function loadUserData() {
    const token = localStorage.getItem('subnetify-token');
    if (!token) {
        // Not logged in, redirect to login
        if (!window.location.pathname.includes('/login') && 
            !window.location.pathname.includes('/register') &&
            !window.location.pathname.includes('/forgot-password') &&
            !window.location.pathname.includes('/reset-password')) {
            window.location.href = '/login';
        }
        return;
    }
    
    try {
        const response = await fetch('/api/auth/verify', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success && data.user) {
            currentUser = data.user;
            
            // Save to localStorage for quick access
            localStorage.setItem('subnetify-user', JSON.stringify(data.user));
            
            // Update all user-related elements
            updateUserInterface(data.user);
        } else {
            // Token invalid, clear storage and redirect
            localStorage.removeItem('subnetify-token');
            localStorage.removeItem('subnetify-user');
            if (!window.location.pathname.includes('/login')) {
                window.location.href = '/login';
            }
        }
    } catch (error) {
        console.error('Failed to load user data:', error);
        // Try to load from localStorage as fallback
        loadUserFromLocalStorage();
    }
}

// Load user from localStorage (faster, for initial render)
function loadUserFromLocalStorage() {
    const userStr = localStorage.getItem('subnetify-user');
    if (userStr) {
        try {
            const user = JSON.parse(userStr);
            currentUser = user;
            updateUserInterface(user);
            return true;
        } catch (e) {
            return false;
        }
    }
    return false;
}

// Update UI with user data
function updateUserInterface(user) {
    // Update dropdown name and email
    const userDropdownName = document.getElementById('userDropdownName');
    const userDropdownEmail = document.getElementById('userDropdownEmail');
    const welcomeUserName = document.getElementById('userName');
    const userAvatar = document.getElementById('userAvatar');
    
    if (userDropdownName) {
        userDropdownName.textContent = user.full_name || user.username;
    }
    
    if (userDropdownEmail) {
        userDropdownEmail.textContent = user.email;
    }
    
    if (welcomeUserName) {
        welcomeUserName.textContent = user.full_name || user.username;
    }
    
    // Update avatar
    if (userAvatar) {
        if (user.avatar_url) {
            userAvatar.style.backgroundImage = `url(${user.avatar_url})`;
            userAvatar.style.backgroundSize = 'cover';
            userAvatar.style.backgroundPosition = 'center';
            userAvatar.textContent = '';
        } else {
            userAvatar.textContent = (user.username?.[0] || 'U').toUpperCase();
        }
    }
}

// Logout function
async function logout() {
    const token = localStorage.getItem('subnetify-token');
    
    if (token) {
        try {
            await fetch('/api/auth/logout', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
        } catch (error) {
            console.error('Logout error:', error);
        }
    }
    
    // Clear storage
    localStorage.removeItem('subnetify-token');
    localStorage.removeItem('subnetify-user');
    currentUser = null;
    
    // Show toast and redirect
    showToast('Logged out successfully', 'success');
    setTimeout(() => {
        window.location.href = '/login';
    }, 1000);
}

// Initialize user menu on page load
document.addEventListener('DOMContentLoaded', () => {
    // First try localStorage for immediate display
    loadUserFromLocalStorage();
    // Then fetch from server for latest data
    loadUserData();
    
    // Setup logout button
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', (e) => {
            e.preventDefault();
            logout();
        });
    }
});

// Load user data and update user menu dynamically
async function loadUserData() {
    const token = localStorage.getItem('subnetify-token');
    if (!token) {
        window.location.href = '/login';
        return;
    }
    
    try {
        const response = await fetch('/api/auth/verify', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success && data.user) {
            // Update user dropdown name and email
            const userNameSpan = document.getElementById('userDropdownName');
            const userEmailSpan = document.getElementById('userDropdownEmail');
            const userAvatar = document.getElementById('userAvatar');
            const welcomeUserName = document.getElementById('userName'); // For dashboard welcome message
            
            if (userNameSpan) {
                userNameSpan.textContent = data.user.full_name || data.user.username;
            }
            
            if (userEmailSpan) {
                userEmailSpan.textContent = data.user.email;
            }
            
            if (welcomeUserName) {
                welcomeUserName.textContent = data.user.full_name || data.user.username;
            }
            
            // Update avatar
            if (userAvatar) {
                if (data.user.avatar_url) {
                    userAvatar.style.backgroundImage = `url(${data.user.avatar_url})`;
                    userAvatar.style.backgroundSize = 'cover';
                    userAvatar.style.backgroundPosition = 'center';
                    userAvatar.textContent = '';
                } else {
                    userAvatar.textContent = (data.user.username?.[0] || 'U').toUpperCase();
                }
            }
        } else {
            // Token invalid, redirect to login
            localStorage.removeItem('subnetify-token');
            localStorage.removeItem('subnetify-user');
            window.location.href = '/login';
        }
    } catch (error) {
        console.error('Failed to load user data:', error);
        showToast('Failed to load user data', 'error');
    }
}

// Alternative: Load from localStorage if available (faster)
function loadUserFromLocalStorage() {
    const userStr = localStorage.getItem('subnetify-user');
    if (userStr) {
        try {
            const user = JSON.parse(userStr);
            const userNameSpan = document.getElementById('userDropdownName');
            const userEmailSpan = document.getElementById('userDropdownEmail');
            const userAvatar = document.getElementById('userAvatar');
            
            if (userNameSpan) {
                userNameSpan.textContent = user.full_name || user.username;
            }
            
            if (userEmailSpan) {
                userEmailSpan.textContent = user.email;
            }
            
            if (userAvatar) {
                if (user.avatar_url) {
                    userAvatar.style.backgroundImage = `url(${user.avatar_url})`;
                    userAvatar.style.backgroundSize = 'cover';
                    userAvatar.style.backgroundPosition = 'center';
                    userAvatar.textContent = '';
                } else {
                    userAvatar.textContent = (user.username?.[0] || 'U').toUpperCase();
                }
            }
            return true;
        } catch (e) {
            return false;
        }
    }
    return false;
}

// Initialize user menu
function initUserMenu() {
    // First try to load from localStorage for speed
    const loaded = loadUserFromLocalStorage();
    
    // Then verify with server to ensure data is up to date
    loadUserData();
}

// Call this when page loads
document.addEventListener('DOMContentLoaded', () => {
    initUserMenu();
});

function initTooltips() {
    // Simple tooltip implementation
    document.querySelectorAll('[data-tooltip]').forEach(element => {
        element.addEventListener('mouseenter', (e) => {
            const tooltip = document.createElement('div');
            tooltip.className = 'tooltip';
            tooltip.textContent = element.dataset.tooltip;
            document.body.appendChild(tooltip);
            
            const rect = element.getBoundingClientRect();
            tooltip.style.top = `${rect.top - tooltip.offsetHeight - 5}px`;
            tooltip.style.left = `${rect.left + (rect.width / 2) - (tooltip.offsetWidth / 2)}px`;
            
            element.addEventListener('mouseleave', () => {
                tooltip.remove();
            }, { once: true });
        });
    });
}

// Export functions for global use
window.calculateSubnet = calculateSubnet;
window.convertNumber = convertNumber;
window.dnsLookup = dnsLookup;
window.copyToClipboard = copyToClipboard;