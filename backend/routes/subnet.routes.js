const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth.middleware');
const SubnetCalculator = require('../services/subnet.service');
const db = require('../config/database');

// Calculate subnet
router.post('/calculate', verifyToken, async (req, res) => {
    try {
        const { ipAddress, cidr } = req.body;
        
        if (!ipAddress || !cidr) {
            return res.status(400).json({ success: false, message: 'IP address and CIDR are required' });
        }
        
        const result = SubnetCalculator.calculateIPv4(ipAddress, parseInt(cidr));
        
        // Save to history
        await db.query(
            `INSERT INTO subnet_history (user_id, ip_address, cidr, subnet_mask, network_address, 
             broadcast_address, first_host, last_host, total_hosts, usable_hosts) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [req.user.id, ipAddress, cidr, result.subnet_mask, result.network_address, 
             result.broadcast_address, result.first_host, result.last_host, 
             result.total_hosts, result.usable_hosts]
        );
        
        res.json({ success: true, result });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// VLSM calculation
router.post('/vlsm', verifyToken, async (req, res) => {
    try {
        const { networkAddress, requirements } = req.body;
        const result = SubnetCalculator.calculateVLSM(networkAddress, requirements);
        res.json({ success: true, result });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

module.exports = router;