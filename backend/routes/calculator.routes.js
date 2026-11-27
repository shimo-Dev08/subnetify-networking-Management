const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth.middleware');
const db = require('../config/database');

// Save calculation
router.post('/save', verifyToken, async (req, res) => {
    try {
        const { expression, result, mode = 'standard' } = req.body;
        
        await db.query(
            'INSERT INTO calculator_history (user_id, expression, result, mode) VALUES (?, ?, ?, ?)',
            [req.user.id, expression, result, mode]
        );
        
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Get calculation history
router.get('/history', verifyToken, async (req, res) => {
    try {
        const [history] = await db.query(
            'SELECT id, expression, result, mode, created_at FROM calculator_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
            [req.user.id]
        );
        
        res.json({ success: true, history });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Delete calculation from history
router.delete('/delete/:id', verifyToken, async (req, res) => {
    try {
        const { id } = req.params;
        
        await db.query(
            'DELETE FROM calculator_history WHERE id = ? AND user_id = ?',
            [id, req.user.id]
        );
        
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Clear all calculation history
router.delete('/clear', verifyToken, async (req, res) => {
    try {
        await db.query(
            'DELETE FROM calculator_history WHERE user_id = ?',
            [req.user.id]
        );
        
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

module.exports = router;