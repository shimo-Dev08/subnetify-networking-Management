const express = require('express');
const router = express.Router();
const { verifyToken, isAdmin } = require('../middleware/auth.middleware');
const db = require('../config/database');

// Apply admin middleware to all routes
router.use(verifyToken, isAdmin);

// Get system statistics
router.get('/stats', async (req, res) => {
    try {
        // Total users
        const [totalUsers] = await db.query('SELECT COUNT(*) as count FROM users');
        
        // Active users today
        const [activeUsers] = await db.query(
            "SELECT COUNT(*) as count FROM users WHERE DATE(last_login) = CURDATE()"
        );
        
        // Total calculations
        const [subnetTotal] = await db.query('SELECT COUNT(*) as count FROM subnet_history');
        const [conversionTotal] = await db.query('SELECT COUNT(*) as count FROM conversion_history');
        const [calculatorTotal] = await db.query('SELECT COUNT(*) as count FROM calculator_history');
        
        const totalCalculations = subnetTotal[0].count + conversionTotal[0].count + calculatorTotal[0].count;
        
        // Server uptime (mock)
        const uptime = process.uptime();
        
        // User growth data (last 7 days)
        const userGrowth = [];
        for (let i = 6; i >= 0; i--) {
            const date = new Date();
            date.setDate(date.getDate() - i);
            const dateStr = date.toISOString().split('T')[0];
            
            const [count] = await db.query(
                'SELECT COUNT(*) as count FROM users WHERE DATE(created_at) <= ?',
                [dateStr]
            );
            
            userGrowth.push({
                date: dateStr,
                count: count[0].count
            });
        }
        
        // Tool usage data
        const [toolUsage] = await db.query(
            `SELECT 'Subnet Calculator' as tool, COUNT(*) as count FROM subnet_history
            UNION ALL
            SELECT 'Number Converter' as tool, COUNT(*) as count FROM conversion_history
            UNION ALL
            SELECT 'Programmer Calculator' as tool, COUNT(*) as count FROM calculator_history`
        );
        
        res.json({
            success: true,
            stats: {
                totalUsers: totalUsers[0].count,
                activeUsers: activeUsers[0].count,
                totalCalculations,
                uptime: Math.floor(uptime / 86400)
            },
            userGrowth: {
                labels: userGrowth.map(d => d.date),
                values: userGrowth.map(d => d.count)
            },
            toolUsage: {
                labels: toolUsage.map(t => t.tool),
                values: toolUsage.map(t => t.count)
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Get users with pagination
router.get('/users', async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const search = req.query.search || '';
        const limit = 20;
        const offset = (page - 1) * limit;
        
        let query = 'SELECT id, username, email, role, is_active, created_at, last_login FROM users';
        let countQuery = 'SELECT COUNT(*) as total FROM users';
        let params = [];
        
        if (search) {
            query += ' WHERE username LIKE ? OR email LIKE ?';
            countQuery += ' WHERE username LIKE ? OR email LIKE ?';
            params.push(`%${search}%`, `%${search}%`);
        }
        
        query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
        params.push(limit, offset);
        
        const [users] = await db.query(query, params);
        
        let total = 0;
        if (search) {
            const [countResult] = await db.query(countQuery, [`%${search}%`, `%${search}%`]);
            total = countResult[0].total;
        } else {
            const [countResult] = await db.query('SELECT COUNT(*) as total FROM users');
            total = countResult[0].total;
        }
        
        res.json({
            success: true,
            users,
            pagination: {
                currentPage: page,
                totalPages: Math.ceil(total / limit),
                totalItems: total
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Update user role
router.put('/users/:id/role', async (req, res) => {
    try {
        const { id } = req.params;
        const { role } = req.body;
        
        if (!['user', 'admin'].includes(role)) {
            return res.status(400).json({ success: false, message: 'Invalid role' });
        }
        
        await db.query('UPDATE users SET role = ? WHERE id = ?', [role, id]);
        
        // Log admin action
        await db.query(
            'INSERT INTO admin_logs (admin_id, action, target_user_id, details) VALUES (?, ?, ?, ?)',
            [req.user.id, 'update_role', id, JSON.stringify({ new_role: role })]
        );
        
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Toggle user status
router.put('/users/:id/toggle-status', async (req, res) => {
    try {
        const { id } = req.params;
        
        const [users] = await db.query('SELECT is_active FROM users WHERE id = ?', [id]);
        if (users.length === 0) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }
        
        const newStatus = !users[0].is_active;
        await db.query('UPDATE users SET is_active = ? WHERE id = ?', [newStatus, id]);
        
        // Log admin action
        await db.query(
            'INSERT INTO admin_logs (admin_id, action, target_user_id, details) VALUES (?, ?, ?, ?)',
            [req.user.id, 'toggle_status', id, JSON.stringify({ new_status: newStatus })]
        );
        
        res.json({ success: true, is_active: newStatus });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Delete user
router.delete('/users/:id', async (req, res) => {
    try {
        const { id } = req.params;
        
        if (parseInt(id) === req.user.id) {
            return res.status(400).json({ success: false, message: 'Cannot delete your own account' });
        }
        
        await db.query('DELETE FROM users WHERE id = ?', [id]);
        
        // Log admin action
        await db.query(
            'INSERT INTO admin_logs (admin_id, action, target_user_id, details) VALUES (?, ?, ?, ?)',
            [req.user.id, 'delete_user', id, JSON.stringify({ deleted: true })]
        );
        
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Get system logs
router.get('/logs', async (req, res) => {
    try {
        const { type = 'all', date = '', limit = 100 } = req.query;
        
        let query = `
            SELECT al.*, u.username 
            FROM activity_logs al
            LEFT JOIN users u ON al.user_id = u.id
            WHERE 1=1
        `;
        const params = [];
        
        if (type !== 'all') {
            query += ' AND al.action LIKE ?';
            params.push(`%${type}%`);
        }
        
        if (date) {
            query += ' AND DATE(al.created_at) = ?';
            params.push(date);
        }
        
        query += ' ORDER BY al.created_at DESC LIMIT ?';
        params.push(parseInt(limit));
        
        const [logs] = await db.query(query, params);
        
        res.json({ success: true, logs });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Get system settings
router.get('/settings', async (req, res) => {
    try {
        const [settings] = await db.query('SELECT setting_key, setting_value FROM settings');
        
        const settingsObj = {};
        settings.forEach(s => {
            settingsObj[s.setting_key] = s.setting_value;
        });
        
        res.json({ success: true, settings: settingsObj });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Update system settings
router.put('/settings', async (req, res) => {
    try {
        const settings = req.body;
        
        for (const [key, value] of Object.entries(settings)) {
            await db.query(
                'UPDATE settings SET setting_value = ? WHERE setting_key = ?',
                [value, key]
            );
        }
        
        // Log admin action
        await db.query(
            'INSERT INTO admin_logs (admin_id, action, details) VALUES (?, ?, ?)',
            [req.user.id, 'update_settings', JSON.stringify(settings)]
        );
        
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

module.exports = router;