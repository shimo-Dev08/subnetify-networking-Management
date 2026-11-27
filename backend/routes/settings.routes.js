const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth.middleware');
const db = require('../config/database');

// Get user settings
router.get('/get', verifyToken, async (req, res) => {
    try {
        const [rows] = await db.query(
            'SELECT theme_preference as theme, settings FROM users WHERE id = ?',
            [req.user.id]
        );
        
        const settings = rows[0]?.settings ? JSON.parse(rows[0].settings) : {};
        
        res.json({
            success: true,
            settings: {
                theme: rows[0]?.theme_preference || 'dark',
                compact_mode: settings.compact_mode || false,
                animations: settings.animations !== false,
                font_size: settings.font_size || 'medium',
                email_notifications: settings.email_notifications !== false,
                calc_notifications: settings.calc_notifications !== false,
                weekly_digest: settings.weekly_digest || false,
                save_history: settings.save_history !== false,
                share_data: settings.share_data || false
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Update user settings
router.put('/update', verifyToken, async (req, res) => {
    try {
        const settings = req.body;
        
        await db.query(
            'UPDATE users SET settings = ? WHERE id = ?',
            [JSON.stringify(settings), req.user.id]
        );
        
        res.json({ success: true, message: 'Settings updated' });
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

module.exports = router;