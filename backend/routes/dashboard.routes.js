const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth.middleware');
const db = require('../config/database');

// Get dashboard statistics
router.get('/stats', verifyToken, async (req, res) => {
    try {
        const userId = req.user.id;
        
        // Get total calculations count
        const [subnetCount] = await db.query(
            'SELECT COUNT(*) as count FROM subnet_history WHERE user_id = ?',
            [userId]
        );
        const [conversionCount] = await db.query(
            'SELECT COUNT(*) as count FROM conversion_history WHERE user_id = ?',
            [userId]
        );
        const [calculatorCount] = await db.query(
            'SELECT COUNT(*) as count FROM calculator_history WHERE user_id = ?',
            [userId]
        );
        
        const totalCalculations = (subnetCount[0]?.count || 0) + 
                                  (conversionCount[0]?.count || 0) + 
                                  (calculatorCount[0]?.count || 0);
        
        // Get saved items (favorites/reports)
        const [savedItems] = await db.query(
            'SELECT COUNT(*) as count FROM saved_reports WHERE user_id = ?',
            [userId]
        );
        
        // Get weekly activity (last 7 days)
        const [weeklyActivity] = await db.query(
            `SELECT COUNT(*) as count FROM (
                SELECT id FROM subnet_history WHERE user_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
                UNION ALL
                SELECT id FROM conversion_history WHERE user_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
                UNION ALL
                SELECT id FROM calculator_history WHERE user_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
            ) as activity`,
            [userId, userId, userId]
        );
        
        // Activity data for chart (last 7 days)
        const activityLabels = [];
        const activityValues = [];
        
        for (let i = 6; i >= 0; i--) {
            const date = new Date();
            date.setDate(date.getDate() - i);
            const dateStr = date.toISOString().split('T')[0];
            const dayName = date.toLocaleDateString('en-US', { weekday: 'short' });
            activityLabels.push(dayName);
            
            const [count] = await db.query(
                `SELECT COUNT(*) as count FROM (
                    SELECT id FROM subnet_history WHERE user_id = ? AND DATE(created_at) = ?
                    UNION ALL
                    SELECT id FROM conversion_history WHERE user_id = ? AND DATE(created_at) = ?
                    UNION ALL
                    SELECT id FROM calculator_history WHERE user_id = ? AND DATE(created_at) = ?
                ) as day_activity`,
                [userId, dateStr, userId, dateStr, userId, dateStr]
            );
            
            activityValues.push(count[0]?.count || 0);
        }
        
        // Tool usage distribution
        const [subnetToolCount] = await db.query(
            'SELECT COUNT(*) as count FROM subnet_history WHERE user_id = ?',
            [userId]
        );
        const [conversionToolCount] = await db.query(
            'SELECT COUNT(*) as count FROM conversion_history WHERE user_id = ?',
            [userId]
        );
        const [calculatorToolCount] = await db.query(
            'SELECT COUNT(*) as count FROM calculator_history WHERE user_id = ?',
            [userId]
        );
        
        const toolLabels = ['Subnet Calculator', 'Number Converter', 'Programmer Calculator'];
        const toolValues = [
            subnetToolCount[0]?.count || 0,
            conversionToolCount[0]?.count || 0,
            calculatorToolCount[0]?.count || 0
        ];
        
        // Get recent activity (last 10 items) - FIXED: Removed 'tool' column alias
        const [recentSubnet] = await db.query(
            `SELECT 
                'subnet' as type,
                'Subnet Calculator' as tool_name,
                CONCAT(ip_address, '/', cidr) as input_data,
                CONCAT(network_address, ' (', usable_hosts, ' hosts)') as result_data,
                created_at as timestamp
            FROM subnet_history 
            WHERE user_id = ? 
            ORDER BY created_at DESC 
            LIMIT 5`,
            [userId]
        );
        
        const [recentConversion] = await db.query(
            `SELECT 
                'conversion' as type,
                'Number Converter' as tool_name,
                CONCAT(input_value, ' (', input_base, ') → ', output_value, ' (', output_base, ')') as input_data,
                output_value as result_data,
                created_at as timestamp
            FROM conversion_history 
            WHERE user_id = ? 
            ORDER BY created_at DESC 
            LIMIT 5`,
            [userId]
        );
        
        const [recentCalculator] = await db.query(
            `SELECT 
                'calculator' as type,
                'Programmer Calculator' as tool_name,
                expression as input_data,
                result as result_data,
                created_at as timestamp
            FROM calculator_history 
            WHERE user_id = ? 
            ORDER BY created_at DESC 
            LIMIT 5`,
            [userId]
        );
        
        // Combine and sort recent activities
        let recentActivity = [...recentSubnet, ...recentConversion, ...recentCalculator];
        recentActivity.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        recentActivity = recentActivity.slice(0, 10);
        
        // Add icons to activities and format for frontend
        recentActivity = recentActivity.map(activity => ({
            type: activity.type,
            tool: activity.tool_name,
            input: activity.input_data,
            result: activity.result_data,
            timestamp: activity.timestamp,
            icon: activity.type === 'subnet' ? 'network-wired' : 
                  activity.type === 'conversion' ? 'exchange-alt' : 'calculator'
        }));
        
        // Send response
        res.json({
            success: true,
            stats: {
                totalCalculations: totalCalculations,
                savedItems: savedItems[0]?.count || 0,
                weeklyActivity: weeklyActivity[0]?.count || 0,
                favoriteTools: 8
            },
            activityData: {
                labels: activityLabels,
                values: activityValues
            },
            toolsData: {
                labels: toolLabels,
                values: toolValues
            },
            recentActivity: recentActivity
        });
        
    } catch (error) {
        console.error('Dashboard stats error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Failed to load dashboard data: ' + error.message 
        });
    }
});

module.exports = router;