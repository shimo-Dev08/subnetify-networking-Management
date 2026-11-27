const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const { verifyToken } = require('../middleware/auth.middleware');
const db = require('../config/database');

// Configure multer for avatar upload
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/avatars/');
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, req.user.id + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
    fileFilter: (req, file, cb) => {
        const allowedTypes = /jpeg|jpg|png|gif/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        
        if (mimetype && extname) {
            return cb(null, true);
        } else {
            cb(new Error('Only image files are allowed'));
        }
    }
});

// Get user profile
router.get('/me', verifyToken, async (req, res) => {
    try {
        const [users] = await db.query(
            `SELECT id, username, email, full_name, avatar_url, role, 
                    created_at, last_login, theme_preference 
             FROM users WHERE id = ?`,
            [req.user.id]
        );
        
        if (users.length === 0) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }
        
        // Get user stats
        const [subnetCount] = await db.query(
            'SELECT COUNT(*) as count FROM subnet_history WHERE user_id = ?',
            [req.user.id]
        );
        const [conversionCount] = await db.query(
            'SELECT COUNT(*) as count FROM conversion_history WHERE user_id = ?',
            [req.user.id]
        );
        const [calculatorCount] = await db.query(
            'SELECT COUNT(*) as count FROM calculator_history WHERE user_id = ?',
            [req.user.id]
        );
        const [savedCount] = await db.query(
            'SELECT COUNT(*) as count FROM saved_reports WHERE user_id = ?',
            [req.user.id]
        );
        
        const user = users[0];
        user.stats = {
            totalCalculations: subnetCount[0].count + conversionCount[0].count + calculatorCount[0].count,
            subnetCalculations: subnetCount[0].count,
            conversionCalculations: conversionCount[0].count,
            calculatorCalculations: calculatorCount[0].count,
            savedItems: savedCount[0].count
        };
        
        res.json({ success: true, user });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Update profile
router.put('/update', verifyToken, async (req, res) => {
    try {
        const { full_name, bio } = req.body;
        
        await db.query(
            'UPDATE users SET full_name = ?, bio = ? WHERE id = ?',
            [full_name || null, bio || null, req.user.id]
        );
        
        res.json({ success: true, message: 'Profile updated successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Change password
router.post('/change-password', verifyToken, async (req, res) => {
    try {
        const { current_password, new_password } = req.body;
        
        // Get current user
        const [users] = await db.query(
            'SELECT password_hash FROM users WHERE id = ?',
            [req.user.id]
        );
        
        if (users.length === 0) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }
        
        // Verify current password
        const isValid = await bcrypt.compare(current_password, users[0].password_hash);
        if (!isValid) {
            return res.status(401).json({ success: false, message: 'Current password is incorrect' });
        }
        
        // Hash new password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(new_password, salt);
        
        // Update password
        await db.query(
            'UPDATE users SET password_hash = ? WHERE id = ?',
            [hashedPassword, req.user.id]
        );
        
        res.json({ success: true, message: 'Password changed successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Upload avatar
router.post('/avatar', verifyToken, upload.single('avatar'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, message: 'No file uploaded' });
        }
        
        const avatarUrl = `/uploads/avatars/${req.file.filename}`;
        
        await db.query(
            'UPDATE users SET avatar_url = ? WHERE id = ?',
            [avatarUrl, req.user.id]
        );
        
        res.json({ success: true, avatarUrl });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Update theme preference
router.put('/theme', verifyToken, async (req, res) => {
    try {
        const { theme } = req.body;
        
        await db.query(
            'UPDATE users SET theme_preference = ? WHERE id = ?',
            [theme, req.user.id]
        );
        
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Export user data
router.get('/export-data', verifyToken, async (req, res) => {
    try {
        // Get user data
        const [user] = await db.query(
            'SELECT id, username, email, full_name, created_at FROM users WHERE id = ?',
            [req.user.id]
        );
        
        // Get history data
        const [subnetHistory] = await db.query(
            'SELECT * FROM subnet_history WHERE user_id = ?',
            [req.user.id]
        );
        const [conversionHistory] = await db.query(
            'SELECT * FROM conversion_history WHERE user_id = ?',
            [req.user.id]
        );
        const [calculatorHistory] = await db.query(
            'SELECT * FROM calculator_history WHERE user_id = ?',
            [req.user.id]
        );
        
        const exportData = {
            user: user[0],
            export_date: new Date().toISOString(),
            data: {
                subnet_calculations: subnetHistory,
                conversions: conversionHistory,
                calculator_operations: calculatorHistory
            }
        };
        
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename=subnetify-export-${Date.now()}.json`);
        res.json(exportData);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Delete account
router.delete('/delete-account', verifyToken, async (req, res) => {
    try {
        const { password } = req.body;
        
        // Verify password
        const [users] = await db.query(
            'SELECT password_hash FROM users WHERE id = ?',
            [req.user.id]
        );
        
        const isValid = await bcrypt.compare(password, users[0].password_hash);
        if (!isValid) {
            return res.status(401).json({ success: false, message: 'Invalid password' });
        }
        
        // Delete all user data (cascading delete will handle related tables)
        await db.query('DELETE FROM users WHERE id = ?', [req.user.id]);
        
        res.json({ success: true, message: 'Account deleted successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

module.exports = router;