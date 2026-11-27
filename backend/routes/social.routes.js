const express = require('express');
const router = express.Router();
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const GitHubStrategy = require('passport-github2').Strategy;
const jwt = require('jsonwebtoken');
const db = require('../config/database');

// Check if OAuth credentials are configured
const isGoogleConfigured = process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET;
const isGitHubConfigured = process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET;

// Generate JWT token for social login
function generateToken(user) {
    return jwt.sign(
        { id: user.id, username: user.username, email: user.email, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: '7d' }
    );
}

// ============================================
// GOOGLE OAUTH STRATEGY
// ============================================
if (isGoogleConfigured) {
    passport.use(new GoogleStrategy({
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:5000/api/auth/google/callback'
    }, async (accessToken, refreshToken, profile, done) => {
        try {
            console.log('Google profile received:', profile.emails?.[0]?.value);
            
            // Get email from profile
            const email = profile.emails?.[0]?.value;
            if (!email) {
                return done(new Error('No email found from Google profile'), null);
            }
            
            // Check if user exists
            const [users] = await db.query(
                'SELECT * FROM users WHERE email = ?',
                [email]
            );
            
            let user;
            if (users.length === 0) {
                // Create new user
                const username = profile.displayName?.replace(/\s/g, '').toLowerCase() || email.split('@')[0];
                const [result] = await db.query(
                    `INSERT INTO users (username, email, full_name, avatar_url, email_verified, is_active, created_at) 
                     VALUES (?, ?, ?, ?, ?, ?, NOW())`,
                    [
                        username,
                        email,
                        profile.displayName || username,
                        profile.photos?.[0]?.value || null,
                        true, // Google emails are verified
                        true
                    ]
                );
                
                user = {
                    id: result.insertId,
                    username: username,
                    email: email,
                    full_name: profile.displayName || username,
                    avatar_url: profile.photos?.[0]?.value || null,
                    role: 'user'
                };
                console.log('New user created from Google:', user.username);
            } else {
                user = users[0];
                console.log('Existing user logged in with Google:', user.username);
            }
            
            return done(null, user);
        } catch (error) {
            console.error('Google Strategy Error:', error);
            return done(error, null);
        }
    }));
    console.log('✅ Google OAuth configured');
} else {
    console.log('⚠️ Google OAuth not configured - missing credentials');
}

// ============================================
// GITHUB OAUTH STRATEGY
// ============================================
if (isGitHubConfigured) {
    passport.use(new GitHubStrategy({
        clientID: process.env.GITHUB_CLIENT_ID,
        clientSecret: process.env.GITHUB_CLIENT_SECRET,
        callbackURL: process.env.GITHUB_CALLBACK_URL || 'http://localhost:5000/api/auth/github/callback',
        scope: ['user:email']
    }, async (accessToken, refreshToken, profile, done) => {
        try {
            console.log('GitHub profile received:', profile.username);
            
            // Get primary email
            let email = profile.emails?.[0]?.value;
            if (!email) {
                // GitHub may not provide email if private
                email = `${profile.username}@github.com`;
            }
            
            const username = profile.username;
            const fullName = profile.displayName || profile.username;
            const avatarUrl = profile.photos?.[0]?.value || null;
            
            // Check if user exists by email or username
            const [users] = await db.query(
                'SELECT * FROM users WHERE email = ? OR username = ?',
                [email, username]
            );
            
            let user;
            if (users.length === 0) {
                // Create new user
                const [result] = await db.query(
                    `INSERT INTO users (username, email, full_name, avatar_url, email_verified, is_active, created_at) 
                     VALUES (?, ?, ?, ?, ?, ?, NOW())`,
                    [
                        username,
                        email,
                        fullName,
                        avatarUrl,
                        true,
                        true
                    ]
                );
                
                user = {
                    id: result.insertId,
                    username: username,
                    email: email,
                    full_name: fullName,
                    avatar_url: avatarUrl,
                    role: 'user'
                };
                console.log('New user created from GitHub:', user.username);
            } else {
                user = users[0];
                console.log('Existing user logged in with GitHub:', user.username);
            }
            
            return done(null, user);
        } catch (error) {
            console.error('GitHub Strategy Error:', error);
            return done(error, null);
        }
    }));
    console.log('✅ GitHub OAuth configured');
} else {
    console.log('⚠️ GitHub OAuth not configured - missing credentials');
}

// ============================================
// GOOGLE OAUTH ROUTES
// ============================================
router.get('/google', (req, res, next) => {
    if (!isGoogleConfigured) {
        return res.redirect(`${process.env.FRONTEND_URL}/login?error=google_not_configured`);
    }
    passport.authenticate('google', { scope: ['profile', 'email'] })(req, res, next);
});

router.get('/google/callback',
    (req, res, next) => {
        if (!isGoogleConfigured) {
            return res.redirect(`${process.env.FRONTEND_URL}/login?error=google_not_configured`);
        }
        next();
    },
    passport.authenticate('google', { failureRedirect: '/login', session: false }),
    async (req, res) => {
        try {
            const user = req.user;
            if (!user) {
                throw new Error('No user returned from Google');
            }
            
            const token = generateToken(user);
            
            // Update last login
            await db.query(
                'UPDATE users SET last_login = NOW() WHERE id = ?',
                [user.id]
            );
            
            // Log activity
            await db.query(
                'INSERT INTO activity_logs (user_id, action, ip_address, user_agent) VALUES (?, ?, ?, ?)',
                [user.id, 'google_login', req.ip, req.headers['user-agent']]
            );
            
            console.log('✅ Google login successful for:', user.email);
            
            // Redirect to frontend with token
            res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5000'}/auth-callback?token=${token}`);
        } catch (error) {
            console.error('Google callback error:', error);
            res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5000'}/login?error=auth_failed`);
        }
    }
);

// ============================================
// GITHUB OAUTH ROUTES
// ============================================
router.get('/github', (req, res, next) => {
    if (!isGitHubConfigured) {
        return res.redirect(`${process.env.FRONTEND_URL}/login?error=github_not_configured`);
    }
    passport.authenticate('github', { scope: ['user:email'] })(req, res, next);
});

router.get('/github/callback',
    (req, res, next) => {
        if (!isGitHubConfigured) {
            return res.redirect(`${process.env.FRONTEND_URL}/login?error=github_not_configured`);
        }
        next();
    },
    passport.authenticate('github', { failureRedirect: '/login', session: false }),
    async (req, res) => {
        try {
            const user = req.user;
            if (!user) {
                throw new Error('No user returned from GitHub');
            }
            
            const token = generateToken(user);
            
            // Update last login
            await db.query(
                'UPDATE users SET last_login = NOW() WHERE id = ?',
                [user.id]
            );
            
            // Log activity
            await db.query(
                'INSERT INTO activity_logs (user_id, action, ip_address, user_agent) VALUES (?, ?, ?, ?)',
                [user.id, 'github_login', req.ip, req.headers['user-agent']]
            );
            
            console.log('✅ GitHub login successful for:', user.username);
            
            // Redirect to frontend with token
            res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5000'}/auth-callback?token=${token}`);
        } catch (error) {
            console.error('GitHub callback error:', error);
            res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5000'}/login?error=auth_failed`);
        }
    }
);

// Get current user info
router.get('/me', async (req, res) => {
    if (req.user) {
        res.json({ success: true, user: req.user });
    } else {
        res.json({ success: false, message: 'Not authenticated' });
    }
});

module.exports = router;