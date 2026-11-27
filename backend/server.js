const express = require('express');
const session = require('express-session');
const passport = require('passport');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const dotenv = require('dotenv');
const fs = require('fs');

// REMOVE THESE LINES - They belong in social.routes.js
// const GoogleStrategy = require('passport-google-oauth20').Strategy;
// const GitHubStrategy = require('passport-github2').Strategy;



dotenv.config();

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, 'uploads');
const avatarsDir = path.join(uploadsDir, 'avatars');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
if (!fs.existsSync(avatarsDir)) fs.mkdirSync(avatarsDir, { recursive: true });

const app = express();

// Session middleware (required for Passport)
app.use(session({
    secret: process.env.SESSION_SECRET || 'your-session-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: process.env.NODE_ENV === 'production',
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
}));

// Initialize Passport
app.use(passport.initialize());
app.use(passport.session());

// Serialize user for session
passport.serializeUser((user, done) => {
    done(null, user);
});

passport.deserializeUser((obj, done) => {
    done(null, obj);
});

// REMOVE THE ENTIRE GOOGLE OAUTH STRATEGY SECTION (lines 50-80)
// REMOVE THE ENTIRE GITHUB OAUTH STRATEGY SECTION (lines 82-108)
// These should ONLY be in social.routes.js

// Security middleware
app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
}));

// CORS configuration
app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5000',
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));

// Rate limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: { success: false, message: 'Too many requests, please try again later.' }
});
app.use('/api/', limiter);

// Body parsing middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static files
app.use(express.static(path.join(__dirname, '../frontend')));
app.use('/css', express.static(path.join(__dirname, '../frontend/css')));
app.use('/js', express.static(path.join(__dirname, '../frontend/js')));
app.use('/assets', express.static(path.join(__dirname, '../frontend/assets')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Import routes
const authRoutes = require('./routes/auth.routes');
const subnetRoutes = require('./routes/subnet.routes');
const converterRoutes = require('./routes/converter.routes');
const calculatorRoutes = require('./routes/calculator.routes');
const toolsRoutes = require('./routes/tools.routes');
const historyRoutes = require('./routes/history.routes');
const adminRoutes = require('./routes/admin.routes');
const profileRoutes = require('./routes/profile.routes');
const settingsRoutes = require('./routes/settings.routes');
const contactRoutes = require('./routes/contact.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const socialRoutes = require('./routes/social.routes');

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/auth', socialRoutes);
app.use('/api/subnet', subnetRoutes);
app.use('/api/converter', converterRoutes);
app.use('/api/calculator', calculatorRoutes);
app.use('/api/tools', toolsRoutes);
app.use('/api/history', historyRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/dashboard', dashboardRoutes);

// API documentation endpoint
app.get('/api/docs', (req, res) => {
    res.json({
        name: 'Subnetify API',
        version: '2.0.0',
        endpoints: {
            auth: {
                register: 'POST /api/auth/register',
                login: 'POST /api/auth/login',
                google: 'GET /api/auth/google',
                github: 'GET /api/auth/github',
                verify: 'GET /api/auth/verify'
            }
        }
    });
});
// In server.js, update the pages array
const pages = ['', 'index', 'login', 'register', 'dashboard', 'subnet-calculator', 'converter', 'calculator', 'tools', 'history', 'profile', 'settings', 'admin', 'forgot-password', 'reset-password', 'verify-email', 'resend-verification', 'terms', 'privacy', 'contact', 'changelog', 'auth-callback', '404', '500', 'maintenance'];
pages.forEach(page => {
    const pageName = page === '' ? 'index' : page;
    const filePath = path.join(__dirname, `../frontend/pages/${pageName}.html`);
    
    app.get(`/${page === '' ? '' : page}`, (req, res) => {
        if (fs.existsSync(filePath)) {
            res.sendFile(filePath);
        } else {
            res.status(404).sendFile(path.join(__dirname, '../frontend/pages/404.html'));
        }
    });
});

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime()
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).sendFile(path.join(__dirname, '../frontend/pages/404.html'));
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Server error:', err.stack);
    res.status(500).sendFile(path.join(__dirname, '../frontend/pages/500.html'));
});

// Start server
const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => {
    console.log(`
    ╔══════════════════════════════════════════════════════════╗
    ║                                                          ║
    ║   🚀 Subnetify Server is running!                       ║
    ║                                                          ║
    ║   📍 URL: http://localhost:${PORT}                         ║
    ║   🏥 Health: http://localhost:${PORT}/health              ║
    ║   📚 API Docs: http://localhost:${PORT}/api/docs          ║
    ║                                                          ║
    ║   🔐 Social Login:                                       ║
    ║   • Google OAuth 2.0                                    ║
    ║   • GitHub OAuth                                        ║
    ║                                                          ║
    ╚══════════════════════════════════════════════════════════╝
    `);
});

module.exports = app;