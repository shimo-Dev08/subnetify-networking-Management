const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { body, validationResult } = require('express-validator');
const db = require('../config/database');
const { verifyToken } = require('../middleware/auth.middleware');
const { sendVerificationEmail, sendPasswordResetEmail } = require('../utils/email');

// Validation rules
const registerValidation = [
    body('username').isLength({ min: 3, max: 50 }).withMessage('Username must be 3-50 characters'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
];

const loginValidation = [
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required')
];

// User registration
router.post('/register', registerValidation, async (req, res) => {
    try {
        // Check validation errors
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: errors.array()[0].msg
            });
        }

        const { username, email, password, full_name } = req.body;
        
        // Check if user exists
        const [existingUsers] = await db.query(
            'SELECT id FROM users WHERE email = ? OR username = ?',
            [email, username]
        );
        
        if (existingUsers.length > 0) {
            return res.status(400).json({
                success: false,
                message: 'User with this email or username already exists'
            });
        }
        
        // Hash password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        
        // Generate verification token
        const verificationToken = crypto.randomBytes(32).toString('hex');
        
        // Create user
        const [result] = await db.query(
            `INSERT INTO users (username, email, password_hash, full_name, verification_token) 
             VALUES (?, ?, ?, ?, ?)`,
            [username, email, hashedPassword, full_name || null, verificationToken]
        );
        
        // Send verification email (async, don't wait)
        sendVerificationEmail(email, verificationToken).catch(console.error);
        
        // Generate JWT
        const token = jwt.sign(
            { id: result.insertId, username, email, role: 'user' },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );
        
        // Log activity
        await db.query(
            'INSERT INTO activity_logs (user_id, action, ip_address, user_agent) VALUES (?, ?, ?, ?)',
            [result.insertId, 'register', req.ip, req.headers['user-agent']]
        );
        
        res.status(201).json({
            success: true,
            message: 'Registration successful. Please verify your email.',
            token,
            user: {
                id: result.insertId,
                username,
                email,
                full_name: full_name || null,
                role: 'user',
                email_verified: false
            }
        });
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error during registration'
        });
    }
});

// User login
router.post('/login', loginValidation, async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: errors.array()[0].msg
            });
        }

        const { email, password } = req.body;
        
        // Get user with password
        const [users] = await db.query(
            'SELECT * FROM users WHERE email = ?',
            [email]
        );
        
        if (users.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials'
            });
        }
        
        const user = users[0];
        
        // Check password
        const isValidPassword = await bcrypt.compare(password, user.password_hash);
        
        if (!isValidPassword) {
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials'
            });
        }
        
        // Check if account is active
        if (!user.is_active) {
            return res.status(401).json({
                success: false,
                message: 'Account is disabled. Please contact support.'
            });
        }
        
        // Update last login
        await db.query(
            'UPDATE users SET last_login = NOW() WHERE id = ?',
            [user.id]
        );
        
        // Log activity
        await db.query(
            'INSERT INTO activity_logs (user_id, action, ip_address, user_agent) VALUES (?, ?, ?, ?)',
            [user.id, 'login', req.ip, req.headers['user-agent']]
        );
        
        // Generate JWT
        const token = jwt.sign(
            { id: user.id, username: user.username, email: user.email, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );
        
        res.json({
            success: true,
            message: 'Login successful',
            token,
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                full_name: user.full_name,
                role: user.role,
                avatar_url: user.avatar_url,
                theme_preference: user.theme_preference,
                email_verified: user.email_verified === 1
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error during login'
        });
    }
});

// Verify token endpoint
router.get('/verify', verifyToken, async (req, res) => {
    try {
        const [users] = await db.query(
            'SELECT id, username, email, full_name, role, avatar_url, theme_preference, email_verified FROM users WHERE id = ?',
            [req.user.id]
        );
        
        if (users.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'User not found'
            });
        }
        
        res.json({
            success: true,
            user: users[0]
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// Forgot password - Check if email exists first
router.post('/forgot-password', async (req, res) => {
    try {
        const { email } = req.body;
        
        // Validate email input
        if (!email) {
            return res.status(400).json({
                success: false,
                message: 'Please enter your email address'
            });
        }
        
        // Check if email exists in database
        const [users] = await db.query(
            'SELECT id, email, username FROM users WHERE email = ?',
            [email]
        );
        
        // If email doesn't exist, return error
        if (users.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Email not found. Please check your email address or register for an account.'
            });
        }
        
        // Email exists - generate reset token
        const resetToken = crypto.randomBytes(32).toString('hex');
        const resetExpires = new Date(Date.now() + 3600000); // 1 hour
        
        await db.query(
            'UPDATE users SET reset_token = ?, reset_token_expires = ? WHERE id = ?',
            [resetToken, resetExpires, users[0].id]
        );
        
        // Send reset email
        try {
            await sendPasswordResetEmail(email, resetToken, users[0].username);
            console.log(`Password reset email sent to ${email}`);
        } catch (emailError) {
            console.error('Failed to send password reset email:', emailError);
            // Still return success to prevent email enumeration
        }
        
        res.json({
            success: true,
            message: 'Password reset link has been sent to your email address.'
        });
    } catch (error) {
        console.error('Forgot password error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error. Please try again later.'
        });
    }
});



// Verify token endpoint - Make sure this returns complete user data
router.get('/verify', verifyToken, async (req, res) => {
    try {
        const [users] = await db.query(
            'SELECT id, username, email, full_name, role, avatar_url, theme_preference, email_verified, created_at FROM users WHERE id = ?',
            [req.user.id]
        );
        
        if (users.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'User not found'
            });
        }
        
        res.json({
            success: true,
            user: {
                id: users[0].id,
                username: users[0].username,
                email: users[0].email,
                full_name: users[0].full_name,
                role: users[0].role,
                avatar_url: users[0].avatar_url,
                theme_preference: users[0].theme_preference,
                email_verified: users[0].email_verified === 1,
                created_at: users[0].created_at
            }
        });
    } catch (error) {
        console.error('Verify error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});
// Reset password
router.post('/reset-password', async (req, res) => {
    try {
        const { token, newPassword } = req.body;
        
        const [users] = await db.query(
            'SELECT id FROM users WHERE reset_token = ? AND reset_token_expires > NOW()',
            [token]
        );
        
        if (users.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid or expired reset token'
            });
        }
        
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(newPassword, salt);
        
        await db.query(
            'UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expires = NULL WHERE id = ?',
            [hashedPassword, users[0].id]
        );
        
        res.json({
            success: true,
            message: 'Password has been reset successfully'
        });
    } catch (error) {
        console.error('Reset password error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// Verify email
router.get('/verify-email/:token', async (req, res) => {
    try {
        const { token } = req.params;
        
        const [result] = await db.query(
            'UPDATE users SET email_verified = TRUE, verification_token = NULL WHERE verification_token = ?',
            [token]
        );
        
        if (result.affectedRows === 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid verification token'
            });
        }
        
        res.json({
            success: true,
            message: 'Email verified successfully'
        });
    } catch (error) {
        console.error('Email verification error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// Resend verification email
router.post('/resend-verification', async (req, res) => {
    try {
        const { email } = req.body;
        
        const [users] = await db.query(
            'SELECT id, email, verification_token FROM users WHERE email = ? AND email_verified = FALSE',
            [email]
        );
        
        if (users.length > 0) {
            const verificationToken = users[0].verification_token || crypto.randomBytes(32).toString('hex');
            
            if (!users[0].verification_token) {
                await db.query(
                    'UPDATE users SET verification_token = ? WHERE id = ?',
                    [verificationToken, users[0].id]
                );
            }
            
            await sendVerificationEmail(email, verificationToken);
        }
        
        res.json({
            success: true,
            message: 'If your email is not verified, a new verification link has been sent.'
        });
    } catch (error) {
        console.error('Resend verification error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// Logout
router.post('/logout', verifyToken, async (req, res) => {
    try {
        await db.query(
            'INSERT INTO activity_logs (user_id, action, ip_address) VALUES (?, ?, ?)',
            [req.user.id, 'logout', req.ip]
        );
        
        res.json({
            success: true,
            message: 'Logged out successfully'
        });
    } catch (error) {
        console.error('Logout error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// Change password (authenticated)
router.post('/change-password', verifyToken, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        
        const [users] = await db.query(
            'SELECT password_hash FROM users WHERE id = ?',
            [req.user.id]
        );
        
        const isValid = await bcrypt.compare(currentPassword, users[0].password_hash);
        if (!isValid) {
            return res.status(401).json({
                success: false,
                message: 'Current password is incorrect'
            });
        }
        
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(newPassword, salt);
        
        await db.query(
            'UPDATE users SET password_hash = ? WHERE id = ?',
            [hashedPassword, req.user.id]
        );
        
        res.json({
            success: true,
            message: 'Password changed successfully'
        });
    } catch (error) {
        console.error('Change password error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

module.exports = router;