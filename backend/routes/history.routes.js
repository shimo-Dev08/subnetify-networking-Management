const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth.middleware');
const db = require('../config/database');

// Get user history
router.get('/list', verifyToken, async (req, res) => {
    try {
        const { type, dateRange, search, page = 1 } = req.query;
        const limit = 20;
        const offset = (page - 1) * limit;
        
        let query = `
            SELECT 'subnet' as type, id, created_at, 
                   JSON_OBJECT('ip_address', ip_address, 'cidr', cidr, 
                              'network_address', network_address, 
                              'broadcast_address', broadcast_address, 
                              'usable_hosts', usable_hosts) as data
            FROM subnet_history WHERE user_id = ?
            UNION ALL
            SELECT 'conversion' as type, id, created_at,
                   JSON_OBJECT('input', input_value, 'input_base', input_base,
                              'output', output_value, 'output_base', output_base) as data
            FROM conversion_history WHERE user_id = ?
            UNION ALL
            SELECT 'calculator' as type, id, created_at,
                   JSON_OBJECT('expression', expression, 'result', result) as data
            FROM calculator_history WHERE user_id = ?
            ORDER BY created_at DESC
            LIMIT ? OFFSET ?
        `;
        
        const [history] = await db.query(query, [req.user.id, req.user.id, req.user.id, limit, offset]);
        
        // Get total counts
        const [counts] = await db.query(`
            SELECT 
                (SELECT COUNT(*) FROM subnet_history WHERE user_id = ?) as subnet,
                (SELECT COUNT(*) FROM conversion_history WHERE user_id = ?) as conversion,
                (SELECT COUNT(*) FROM calculator_history WHERE user_id = ?) as calculator,
                (SELECT COUNT(*) FROM subnet_history WHERE user_id = ?) +
                (SELECT COUNT(*) FROM conversion_history WHERE user_id = ?) +
                (SELECT COUNT(*) FROM calculator_history WHERE user_id = ?) as total
        `, [req.user.id, req.user.id, req.user.id, req.user.id, req.user.id, req.user.id]);
        
        res.json({
            success: true,
            history,
            stats: counts[0],
            pagination: { currentPage: parseInt(page), totalPages: Math.ceil(counts[0].total / limit) }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Delete history item
router.delete('/delete/:id', verifyToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { type } = req.query;
        
        let table;
        switch(type) {
            case 'subnet': table = 'subnet_history'; break;
            case 'conversion': table = 'conversion_history'; break;
            case 'calculator': table = 'calculator_history'; break;
            default: return res.status(400).json({ success: false, message: 'Invalid type' });
        }
        
        await db.query(`DELETE FROM ${table} WHERE id = ? AND user_id = ?`, [id, req.user.id]);
        res.json({ success: true, message: 'Deleted successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Clear all history
router.delete('/clear', verifyToken, async (req, res) => {
    try {
        await db.query('DELETE FROM subnet_history WHERE user_id = ?', [req.user.id]);
        await db.query('DELETE FROM conversion_history WHERE user_id = ?', [req.user.id]);
        await db.query('DELETE FROM calculator_history WHERE user_id = ?', [req.user.id]);
        res.json({ success: true, message: 'All history cleared' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

module.exports = router;